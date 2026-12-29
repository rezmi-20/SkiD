"use server";

import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { isSuperAdmin } from "@/lib/config";
import { revalidatePath } from "next/cache";
import { getClientIdentityColumns } from "@/lib/client-verification";
import { getWorkerIdentityColumns } from "@/lib/worker-verification-server";
import { toWorkerDisplayStatus } from "@/lib/worker-verification";
import { archiveIncompleteUserWithVerificationHistory, hardDeleteUserAcrossAuthAndApp, purgeIncompleteNeonAuthUser, purgeUnverifiedSignupByEmailOrPhone } from "@/lib/auth/account-cleanup";
import { hashCredentialPassword } from "@/lib/auth/credential-password";
import { sanitizeText } from "@/lib/sanitize";
import { TEXT_ONLY_NAME_REGEX, sanitizeTextOnlyInput } from "@/lib/input-validation";
import {
  assertCanModifyAdminAccount,
  requireAdminPermission,
  type AdminRole,
} from "@/lib/admin-authorization";

// ─── Guard ────────────────────────────────────────────────────────────────────
async function requireSuperAdmin() {
  return requireAdminPermission("admin_accounts.read");
}

async function writeAdminAudit(adminId: string, action: string, details: Record<string, unknown>) {
  try {
    await sql`
      INSERT INTO audit_logs (admin_employee_id, action, details)
      VALUES (${adminId}, ${action}, ${JSON.stringify(details)})
    `;
  } catch (error) {
    console.warn("[SA_AUDIT_WARN]", error);
  }
}

async function isLastActiveSuperAdmin(targetAdminId: string) {
  const rows = await sql`
    SELECT
      id,
      admin_role,
      admin_status,
      admin_activation_required
    FROM admin_employees
    WHERE admin_role = 'super_admin'
      AND admin_status = 'active'
      AND admin_activation_required = false
  `;
  return rows.length <= 1 && rows.some((row: any) => String(row.id) === String(targetAdminId));
}

// ─── Fetch All Users ──────────────────────────────────────────────────────────
export async function getAllUsers() {
  await requireSuperAdmin();
  const [clientColumns, workerColumns] = await Promise.all([
    getClientIdentityColumns(),
    getWorkerIdentityColumns(),
  ]);
  const workerIdentityCompleteSql =
    workerColumns.has("fayda_doc_url") && workerColumns.has("fin_last4") && workerColumns.has("fin_encrypted")
      ? `(
          wp.fayda_doc_url IS NOT NULL
          AND length(wp.fayda_doc_url) > 0
          AND wp.fin_last4 IS NOT NULL
          AND length(wp.fin_last4) = 4
          AND wp.fin_encrypted IS NOT NULL
          AND length(wp.fin_encrypted) > 0
        )`
      : "false";

  const rows = await sql.query(`
    SELECT
      u.id,
      u.email,
      u.phone,
      u.role,
      u.is_suspended AS "isSuspended",
      u.created_at AS "createdAt",
      u.admin_role AS "adminRole",
      u.admin_status AS "adminStatus",
      u.admin_activation_required AS "adminActivationRequired",
      u.admin_username AS "adminUsername",
      u.admin_full_name AS "adminFullName",
      u.admin_created_at AS "adminCreatedAt",
      creator.email AS "adminCreatedByEmail",
      COALESCE(nu."emailVerified", true) AS "emailVerified",
      ${workerColumns.has("is_verified") ? "wp.is_verified" : "NULL"} AS "workerIsVerified",
      ${workerColumns.has("verification_status") ? "wp.verification_status" : "NULL"} AS "workerVerificationStatus",
      ${workerIdentityCompleteSql} AS "workerIdentityComplete",
      ${clientColumns.has("is_verified") ? "cp.is_verified" : "NULL"} AS "clientIsVerified",
      ${clientColumns.has("verification_status") ? "cp.verification_status" : "NULL"} AS "clientVerificationStatus",
      COALESCE(wp.full_name, cp.full_name) AS "fullName",
      COALESCE(wp.avatar_url, cp.avatar_url) AS "avatarUrl"
    FROM users u
    LEFT JOIN neon_auth.user nu ON nu.id = u.id
    LEFT JOIN users creator ON u.admin_created_by = creator.id
    LEFT JOIN worker_profiles wp ON u.id = wp.user_id AND u.role = 'worker'
    LEFT JOIN client_profiles cp ON u.id = cp.user_id AND u.role = 'client'
    WHERE u.email NOT LIKE 'archived-%@direskill.invalid'
    ORDER BY u.created_at DESC
  `, []);

  const publicUsers = (rows || []).map((r: any) => {
    const role = r.role as "client" | "worker" | "admin";
    const workerIdentityComplete = role === "worker" ? Boolean(r.workerIdentityComplete) : true;
    return {
      id: r.id as string,
      email: r.email as string,
      phone: (r.phone ?? null) as string | null,
      role,
      isSuspended: r.isSuspended as boolean,
      emailVerified: Boolean(r.emailVerified),
      isIncompleteAuth: false,
      authProviders: null as string | null,
      workerIsVerified: role === "worker" ? Boolean(r.workerIsVerified && workerIdentityComplete) : null,
      workerVerificationStatus: role === "worker"
        ? toWorkerDisplayStatus(r.workerVerificationStatus, r.workerIsVerified, r.isSuspended, workerIdentityComplete)
        : null,
      clientIsVerified: (r.clientIsVerified ?? null) as boolean | null,
      clientVerificationStatus: (r.clientVerificationStatus ?? null) as string | null,
      createdAt: String(r.createdAt),
      fullName: (r.adminFullName ?? r.fullName ?? null) as string | null,
      avatarUrl: (r.avatarUrl ?? null) as string | null,
      adminRole: (r.adminRole ?? null) as string | null,
      adminStatus: (r.adminStatus ?? null) as string | null,
      adminActivationRequired: (r.adminActivationRequired ?? null) as boolean | null,
      adminUsername: (r.adminUsername ?? null) as string | null,
      adminFullName: (r.adminFullName ?? null) as string | null,
      adminCreatedByEmail: (r.adminCreatedByEmail ?? null) as string | null,
      adminCreatedAt: r.adminCreatedAt ? String(r.adminCreatedAt) : null,
    };
  });

  // Also include incomplete / abandoned auth-only accounts (e.g. Google OAuth or aborted signup)
  // that exist in `neon_auth.user` with no matching `public.users` row so Super Admin can inspect and clean them up.
  const orphanAuthRows = await sql`
    SELECT
      nu.id,
      nu.email,
      nu.name,
      nu."emailVerified" AS "emailVerified",
      nu."createdAt" AS "createdAt",
      (
        SELECT string_agg(a."providerId", ', ')
        FROM neon_auth.account a
        WHERE a."userId" = nu.id
      ) AS "authProviders"
    FROM neon_auth.user nu
    LEFT JOIN users u ON u.id = nu.id OR lower(u.email) = lower(nu.email)
    LEFT JOIN admin_employees ae ON lower(ae.work_email) = lower(nu.email)
    WHERE u.id IS NULL
      AND ae.id IS NULL
      AND nu.email NOT LIKE 'archived-%@direskill.invalid'
    ORDER BY nu."createdAt" DESC
  `;

  const incompleteAuthUsers = (orphanAuthRows || []).map((r: any) => ({
    id: String(r.id),
    email: String(r.email),
    phone: null as string | null,
    role: "client" as const,
    isSuspended: false,
    emailVerified: Boolean(r.emailVerified),
    isIncompleteAuth: true,
    authProviders: (r.authProviders ?? null) as string | null,
    workerIsVerified: null,
    workerVerificationStatus: null,
    clientIsVerified: false,
    clientVerificationStatus: "incomplete_auth",
    createdAt: String(r.createdAt),
    fullName: (r.name ?? null) as string | null,
    avatarUrl: null,
    adminRole: null,
    adminStatus: null,
    adminActivationRequired: null,
    adminUsername: null,
    adminFullName: null,
    adminCreatedByEmail: null,
    adminCreatedAt: null,
  }));

  const employeeRows = await sql`
    WITH latest_reset_request AS (
      SELECT DISTINCT ON (admin_employee_id)
        admin_employee_id,
        created_at AS requested_at,
        details->>'reason' AS reason
      FROM audit_logs
      WHERE action = 'admin_password_reset_requested'
        AND admin_employee_id IS NOT NULL
      ORDER BY admin_employee_id, created_at DESC
    ),
    latest_reset_completion AS (
      SELECT
        COALESCE(NULLIF(details->>'targetAdminEmployeeId', '')::uuid, admin_employee_id) AS target_id,
        MAX(created_at) AS completed_at
      FROM audit_logs
      WHERE action IN ('admin_employee_password_reset', 'admin_account_activated')
      GROUP BY COALESCE(NULLIF(details->>'targetAdminEmployeeId', '')::uuid, admin_employee_id)
    )
    SELECT
      ae.id,
      ae.admin_employee_id,
      ae.work_email,
      ae.phone,
      ae.full_name,
      ae.department,
      ae.admin_role,
      ae.admin_status,
      ae.admin_activation_required,
      ae.admin_identity_reference,
      ae.created_at,
      creator.work_email AS created_by_email,
      CASE
        WHEN lrr.requested_at IS NOT NULL
          AND (lrc.completed_at IS NULL OR lrr.requested_at > lrc.completed_at)
        THEN lrr.requested_at
        ELSE NULL
      END AS pending_reset_requested_at,
      CASE
        WHEN lrr.requested_at IS NOT NULL
          AND (lrc.completed_at IS NULL OR lrr.requested_at > lrc.completed_at)
        THEN lrr.reason
        ELSE NULL
      END AS pending_reset_reason
    FROM admin_employees ae
    LEFT JOIN admin_employees creator ON ae.created_by = creator.id
    LEFT JOIN latest_reset_request lrr ON lrr.admin_employee_id = ae.id
    LEFT JOIN latest_reset_completion lrc ON lrc.target_id = ae.id
    WHERE NOT (ae.admin_status = 'revoked' AND ae.work_email LIKE 'archived-%@direskill.invalid')
    ORDER BY ae.created_at DESC
  `;

  const adminEmployees = (employeeRows || []).map((r: any) => ({
    id: r.id as string,
    email: r.work_email as string,
    phone: (r.phone ?? null) as string | null,
    role: "admin" as const,
    isSuspended: r.admin_status === "suspended" || r.admin_status === "revoked",
    workerIsVerified: null,
    workerVerificationStatus: null,
    clientIsVerified: null,
    clientVerificationStatus: null,
    createdAt: String(r.created_at),
    fullName: (r.full_name ?? null) as string | null,
    avatarUrl: null,
    adminRole: (r.admin_role ?? null) as string | null,
    adminStatus: (r.admin_status ?? null) as string | null,
    adminActivationRequired: (r.admin_activation_required ?? null) as boolean | null,
    adminEmployeeId: (r.admin_employee_id ?? null) as string | null,
    adminIdentityReference: (r.admin_identity_reference ?? null) as string | null,
    adminFullName: (r.full_name ?? null) as string | null,
    adminCreatedByEmail: (r.created_by_email ?? null) as string | null,
    adminCreatedAt: String(r.created_at),
    pendingResetRequestedAt: r.pending_reset_requested_at ? String(r.pending_reset_requested_at) : null,
    pendingResetReason: (r.pending_reset_reason ?? null) as string | null,
  }));

  return [...adminEmployees, ...incompleteAuthUsers, ...publicUsers];
}

// ─── Suspend / Unsuspend ──────────────────────────────────────────────────────
export async function setSuspendedStatus(userId: string, isSuspended: boolean) {
  const admin = await requireAdminPermission(isSuspended ? "admin_accounts.suspend" : "admin_accounts.reactivate");

  try {
    assertCanModifyAdminAccount(admin, userId, isSuspended ? "suspend" : "reactivate");

    const employeeRows = await sql`
      SELECT id, admin_employee_id, admin_role, admin_status, admin_activation_required
      FROM admin_employees
      WHERE id = ${userId}
      LIMIT 1
    `;
    if (employeeRows.length > 0) {
      if (isSuspended && employeeRows[0].admin_role === "super_admin") {
        if (await isLastActiveSuperAdmin(userId)) {
          return {
            success: false,
            error: "Cannot suspend or deactivate the last remaining active super admin.",
          };
        }
        return { success: false, error: "Owner super admin accounts cannot be suspended here." };
      }
      const rows = await sql`
        UPDATE admin_employees
        SET
          admin_status = CASE
            WHEN ${isSuspended} THEN 'suspended'
            WHEN admin_activation_required THEN 'activation_required'
            ELSE 'active'
          END,
          session_version = session_version + 1,
          updated_at = NOW()
        WHERE id = ${userId}
        RETURNING id, admin_employee_id, admin_role, admin_status
      `;

      await writeAdminAudit(admin.id, "admin_employee_suspension_changed", {
        targetAdminEmployeeId: userId,
        targetEmployeeId: rows[0].admin_employee_id,
        targetRole: rows[0].admin_role,
        adminStatus: rows[0].admin_status,
        isSuspended,
        timestamp: new Date().toISOString(),
      });

      revalidatePath("/admin/users");
      revalidatePath("/admin/dashboard");
      return { success: true };
    }

    const rows = await sql`
      UPDATE users
      SET
        is_suspended = ${isSuspended},
        admin_status = CASE
          WHEN role = 'admin' THEN ${isSuspended ? "suspended" : "active"}
          ELSE admin_status
        END,
        admin_updated_at = CASE
          WHEN role = 'admin' THEN NOW()
          ELSE admin_updated_at
        END
      WHERE id = ${userId}
      RETURNING id, email, role, is_suspended
    `;

    if (rows.length === 0) {
      return { success: false, error: "User not found." };
    }

    await writeAdminAudit(admin.id, "admin_user_suspension_changed", {
      targetUserId: userId,
      targetRole: rows[0].role,
      isSuspended,
      timestamp: new Date().toISOString(),
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/clients");
    revalidatePath(`/admin/clients/${userId}/verify`);
    revalidatePath("/admin/workers");
    revalidatePath("/admin/verify");
    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (err) {
    console.error("[SA_SUSPEND_ERROR]", err);
    return { success: false, error: "Failed to update suspension status." };
  }
}

// ─── Promote / Demote Role ────────────────────────────────────────────────────
export async function setUserRole(userId: string, role: "client" | "worker" | "admin") {
  const admin = await requireAdminPermission("admin_accounts.assign_role");
  if (role === "admin") {
    return {
      success: false,
      error: "Administrator employee accounts are created separately by the super admin. Public users cannot be promoted directly.",
    };
  }

  try {
    assertCanModifyAdminAccount(admin, userId, "assign_role");

    const targetRows = await sql`
      SELECT
        u.role,
        u.email,
        EXISTS (
          SELECT 1 FROM worker_profiles wp WHERE wp.user_id = u.id
        ) AS "hasWorkerProfile",
        EXISTS (
          SELECT 1 FROM client_profiles cp WHERE cp.user_id = u.id
        ) AS "hasClientProfile"
      FROM users u
      WHERE u.id = ${userId}
      LIMIT 1
    `;

    if (targetRows.length === 0) {
      const orphanAuth = await sql`
        SELECT id, email
        FROM neon_auth.user
        WHERE id = ${userId}
        LIMIT 1
      `;
      if (orphanAuth.length === 0) {
        return { success: false, error: "User not found." };
      }
      const orphanEmail = String(orphanAuth[0].email || "").trim().toLowerCase();
      if (isSuperAdmin(orphanEmail)) {
        return { success: false, error: "The configured super admin account cannot be deleted." };
      }
      await sql.transaction([
        sql`DELETE FROM neon_auth.session WHERE "userId" = ${userId}`,
        sql`DELETE FROM neon_auth.account WHERE "userId" = ${userId}`,
        ...(orphanEmail
          ? [sql`DELETE FROM neon_auth.verification WHERE lower(identifier) = ${orphanEmail}`]
          : []),
        sql`DELETE FROM neon_auth.user WHERE id = ${userId}`,
      ]);
      await writeAdminAudit(admin.id, "admin_incomplete_auth_deleted", {
        targetUserId: userId,
        targetEmail: orphanEmail,
        timestamp: new Date().toISOString(),
      });
      revalidatePath("/admin/users");
      return { success: true };
    }

    const currentRole = targetRows[0].role as "client" | "worker" | "admin";
    const targetEmail = String(targetRows[0].email || "");
    if (isSuperAdmin(targetEmail)) {
      return { success: false, error: "The configured super admin account must remain an admin." };
    }

    const hasWorkerProfile = Boolean(targetRows[0].hasWorkerProfile);
    const hasClientProfile = Boolean(targetRows[0].hasClientProfile);

    const nextRole =
      currentRole === "admin"
        ? hasWorkerProfile
          ? "worker"
          : hasClientProfile
            ? "client"
            : "client"
        : role;

    await sql`
      UPDATE users
      SET
        role = ${nextRole},
        admin_role = CASE WHEN ${nextRole} = 'admin' THEN COALESCE(admin_role, 'user_support_admin') ELSE NULL END,
        admin_status = CASE WHEN ${nextRole} = 'admin' THEN COALESCE(admin_status, 'active') ELSE NULL END,
        admin_activation_required = CASE WHEN ${nextRole} = 'admin' THEN admin_activation_required ELSE false END,
        admin_created_at = CASE WHEN ${nextRole} = 'admin' THEN COALESCE(admin_created_at, NOW()) ELSE NULL END,
        admin_created_by = CASE WHEN ${nextRole} = 'admin' THEN COALESCE(admin_created_by, ${admin.id}) ELSE NULL END,
        admin_updated_at = CASE WHEN ${nextRole} = 'admin' THEN NOW() ELSE NULL END
      WHERE id = ${userId}
    `;

    await writeAdminAudit(admin.id, "admin_user_role_changed", {
      targetUserId: userId,
      oldRole: currentRole,
      requestedRole: role,
      newRole: nextRole,
      timestamp: new Date().toISOString(),
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/workers");
    revalidatePath("/admin/verify");
    return { success: true, role: nextRole };
  } catch (err) {
    console.error("[SA_ROLE_ERROR]", err);
    return { success: false, error: "Failed to update user role." };
  }
}

export async function setAdminAccountRole(userId: string, adminRole: AdminRole) {
  const admin = await requireAdminPermission("admin_accounts.assign_role");
  assertCanModifyAdminAccount(admin, userId, "assign_role");

  const rows = await sql`
    SELECT id, admin_employee_id, admin_role, admin_status, admin_activation_required
    FROM admin_employees
    WHERE id = ${userId}
    LIMIT 1
  `;
  const target = rows[0];
  if (!target) {
    return { success: false, error: "Administrator employee account not found." };
  }

  if (target.admin_role === "super_admin" && adminRole !== "super_admin") {
    if (await isLastActiveSuperAdmin(userId)) {
      return {
        success: false,
        error: "Cannot change the role of the last remaining active super admin.",
      };
    }
  }

  if (target.admin_role === "super_admin" || adminRole === "super_admin") {
    return {
      success: false,
      error: "Super admin role transitions must use the dedicated owner conversion governance flow.",
    };
  }

  await sql`
    UPDATE admin_employees
    SET admin_role = ${adminRole},
        session_version = session_version + 1,
        updated_at = NOW()
    WHERE id = ${userId}
  `;

  await writeAdminAudit(admin.id, "admin_employee_role_changed", {
    targetAdminEmployeeId: userId,
    targetEmployeeId: target.admin_employee_id,
    oldRole: target.admin_role,
    newRole: adminRole,
    timestamp: new Date().toISOString(),
  });

  revalidatePath("/admin/users");
  return { success: true };
}

// ─── Create Admin Account ─────────────────────────────────────────────────────
export async function createAdminAccount(data: {
  email: string;
  password: string;
  fullName: string;
  adminRole?: AdminRole;
}) {
  await requireAdminPermission("admin_accounts.create");
  void data;
  return {
    success: false,
    error: "Use the secure administrator creation flow with offline identity confirmation.",
  };
}

// ─── Delete User (Hard Delete) ────────────────────────────────────────────────
export async function deleteUser(userId: string) {
  const admin = await requireAdminPermission("admin_accounts.suspend");

  if (userId === admin.id) {
    return { success: false, error: "You cannot delete your own super admin account." };
  }

  try {
    const employeeRows = await sql`
      SELECT id, admin_employee_id, admin_role
      FROM admin_employees
      WHERE id = ${userId}
      LIMIT 1
    `;
    if (employeeRows.length > 0) {
      return {
        success: false,
        error: "Administrator employee accounts are not deleted from public user management. Suspend or reset the employee account instead.",
      };
    }

    const targetRows = await sql`
      SELECT u.id, u.email, u.role, COALESCE(nu."emailVerified", true) AS email_verified
      FROM users u
      LEFT JOIN neon_auth.user nu ON nu.id = u.id
      WHERE u.id = ${userId}
      LIMIT 1
    `;

    if (targetRows.length === 0) {
      const orphanAuth = await sql`
        SELECT id, email
        FROM neon_auth.user
        WHERE id = ${userId}
        LIMIT 1
      `;
      if (orphanAuth.length === 0) {
        return { success: false, error: "User not found." };
      }
      const orphanEmail = String(orphanAuth[0].email || "").trim().toLowerCase();
      if (isSuperAdmin(orphanEmail)) {
        return { success: false, error: "The configured super admin account cannot be deleted." };
      }
      await sql.transaction([
        sql`DELETE FROM neon_auth.session WHERE "userId" = ${userId}`,
        sql`DELETE FROM neon_auth.account WHERE "userId" = ${userId}`,
        ...(orphanEmail
          ? [sql`DELETE FROM neon_auth.verification WHERE lower(identifier) = ${orphanEmail}`]
          : []),
        sql`DELETE FROM neon_auth.user WHERE id = ${userId}`,
      ]);
      await writeAdminAudit(admin.id, "admin_incomplete_auth_deleted", {
        targetUserId: userId,
        targetEmail: orphanEmail,
        timestamp: new Date().toISOString(),
      });
      revalidatePath("/admin/users");
      return { success: true };
    }

    if (isSuperAdmin(targetRows[0].email)) {
      return { success: false, error: "The configured super admin account cannot be deleted." };
    }

    const isEmailVerified = Boolean(targetRows[0].email_verified);
    const blockerRows = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM jobs WHERE client_id = ${userId} OR worker_id = ${userId}) AS jobs,
        (SELECT COUNT(*)::int FROM contract_signatures WHERE user_id = ${userId}) AS signatures,
        (SELECT COUNT(*)::int FROM ratings WHERE rater_id = ${userId} OR rated_id = ${userId}) AS ratings,
        (
          SELECT COUNT(*)::int
          FROM conversations c
          WHERE (c.client_id = ${userId} OR c.worker_id = ${userId})
            AND EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id)
        ) AS conversations,
        (SELECT COUNT(*)::int FROM messages WHERE sender_id = ${userId}) AS messages,
        (SELECT COUNT(*)::int FROM disputes WHERE client_id = ${userId} OR worker_id = ${userId} OR opened_by = ${userId}) AS disputes,
        (SELECT COUNT(*)::int FROM appeals WHERE appellant_user_id = ${userId}) AS appeals,
        CASE
          WHEN ${isEmailVerified}
          THEN (SELECT COUNT(*)::int FROM verification_events WHERE account_user_id = ${userId})
          ELSE 0
        END AS verification_events
    `;
    const blockers = blockerRows[0] || {};
    const blockingLabels = Object.entries(blockers)
      .filter(([, value]) => Number(value) > 0)
      .map(([key, value]) => `${value} ${key}`);

    if (blockingLabels.length > 0) {
      return {
        success: false,
        error: `This account has business records (${blockingLabels.join(", ")}). Suspend it instead of deleting so legal and payment history remains intact.`,
      };
    }

    const eventCountRows = await sql`
      SELECT COUNT(*)::int AS cnt FROM verification_events WHERE account_user_id = ${userId}
    `;
    const hasAppendOnlyEvents = Number(eventCountRows[0]?.cnt || 0) > 0;

    if (hasAppendOnlyEvents) {
      await archiveIncompleteUserWithVerificationHistory({
        userId,
        email: targetRows[0].email,
      });
    } else {
      await hardDeleteUserAcrossAuthAndApp({
        userId,
        email: targetRows[0].email,
      });
    }

    await writeAdminAudit(admin.id, "admin_user_deleted", {
      targetUserId: userId,
      targetRole: targetRows[0].role,
      timestamp: new Date().toISOString(),
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/clients");
    revalidatePath("/admin/workers");
    revalidatePath("/admin/verify");
    return { success: true };
  } catch (err) {
    console.error("[SA_DELETE_ERROR]", err);
    return { success: false, error: "Failed to delete user. Suspend the account if it has related platform records." };
  }
}

// ─── Update Public User (Name, Phone, Role) ──────────────────────────────────
export async function updatePublicUserAccount(
  userId: string,
  input: {
    fullName?: string;
    phone?: string | null;
    role?: "client" | "worker";
  },
) {
  const admin = await requireAdminPermission("admin_accounts.assign_role");

  try {
    assertCanModifyAdminAccount(admin, userId, "assign_role");

    const existingRows = await sql`
      SELECT id, email, phone, role
      FROM users
      WHERE id = ${userId}
      LIMIT 1
    `;
    const target = existingRows[0];
    if (!target) {
      return { success: false, error: "User record not found." };
    }
    if (target.role === "admin" || isSuperAdmin(target.email)) {
      return { success: false, error: "Admin accounts cannot be modified through public user editing." };
    }

    const nextRole = input.role || (target.role as "client" | "worker");
    const cleanName = input.fullName !== undefined ? sanitizeTextOnlyInput(sanitizeText(input.fullName), 120).trim() : null;
    if (cleanName !== null && (cleanName.length < 2 || !TEXT_ONLY_NAME_REGEX.test(cleanName))) {
      return { success: false, error: "Full name must contain letters only (at least 2 characters)." };
    }

    let nextPhone: string | null = target.phone;
    if (input.phone !== undefined) {
      const digits = (input.phone || "").replace(/\D/g, "");
      const normalizedPhone = digits.length === 10 && digits.startsWith("0") ? digits.slice(1) : digits;
      if (normalizedPhone && !/^\d{9}$/.test(normalizedPhone)) {
        return { success: false, error: "Phone must be 9 Ethiopian digits (or leave blank)." };
      }
      if (normalizedPhone) {
        const dupPhone = await sql`
          SELECT id FROM users
          WHERE id <> ${userId}
            AND (phone = ${normalizedPhone} OR phone = ${`0${normalizedPhone}`})
          LIMIT 1
        `;
        if (dupPhone.length > 0) {
          return { success: false, error: "Another account already uses this phone number." };
        }
      }
      nextPhone = normalizedPhone || null;
    }

    await sql`
      UPDATE users
      SET role = ${nextRole},
          phone = ${nextPhone}
      WHERE id = ${userId}
    `;

    if (nextRole === "worker") {
      const existingWp = await sql`SELECT user_id FROM worker_profiles WHERE user_id = ${userId} LIMIT 1`;
      if (existingWp.length > 0 && cleanName !== null) {
        await sql`UPDATE worker_profiles SET full_name = ${cleanName} WHERE user_id = ${userId}`;
      } else if (existingWp.length === 0) {
        await sql`
          INSERT INTO worker_profiles (user_id, full_name, is_verified, verification_status)
          VALUES (${userId}, ${cleanName || String(target.email).split("@")[0]}, false, 'pending')
        `;
      }
    } else if (nextRole === "client") {
      const existingCp = await sql`SELECT user_id FROM client_profiles WHERE user_id = ${userId} LIMIT 1`;
      if (existingCp.length > 0 && cleanName !== null) {
        await sql`UPDATE client_profiles SET full_name = ${cleanName} WHERE user_id = ${userId}`;
      } else if (existingCp.length === 0) {
        await sql`
          INSERT INTO client_profiles (user_id, full_name, is_verified, verification_status)
          VALUES (${userId}, ${cleanName || String(target.email).split("@")[0]}, false, 'not_started')
        `;
      }
    }

    await writeAdminAudit(admin.id, "admin_user_updated", {
      targetUserId: userId,
      previousRole: target.role,
      newRole: nextRole,
      updatedName: Boolean(cleanName),
      updatedPhone: input.phone !== undefined,
      timestamp: new Date().toISOString(),
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/clients");
    revalidatePath("/admin/workers");
    return {
      success: true,
      user: {
        id: userId,
        fullName: cleanName,
        phone: nextPhone,
        role: nextRole,
      },
    };
  } catch (err) {
    console.error("[SA_UPDATE_USER_ERROR]", err);
    return { success: false, error: "Failed to update user details." };
  }
}

// ─── Create Public User (Client / Worker) by Super Admin ──────────────────────
export async function createPublicUserByAdmin(input: {
  email: string;
  fullName: string;
  phone: string;
  password: string;
  role: "client" | "worker";
}) {
  const admin = await requireAdminPermission("admin_accounts.create");

  const email = input.email.trim().toLowerCase();
  const fullName = sanitizeTextOnlyInput(sanitizeText(input.fullName || ""), 120).trim();
  const digits = (input.phone || "").replace(/\D/g, "");
  const normalizedPhone = digits.length === 10 && digits.startsWith("0") ? digits.slice(1) : digits;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, error: "Enter a valid email address." };
  }
  if (fullName.length < 2 || !TEXT_ONLY_NAME_REGEX.test(fullName)) {
    return { success: false, error: "Full name must contain letters only (at least 2 characters)." };
  }
  if (!/^\d{9}$/.test(normalizedPhone)) {
    return { success: false, error: "Phone must be 9 Ethiopian digits (e.g. 911223344)." };
  }
  if (!input.password || input.password.length < 8) {
    return { success: false, error: "Password must be at least 8 characters." };
  }

  try {
    await purgeUnverifiedSignupByEmailOrPhone({ email, phone: normalizedPhone });
    await purgeIncompleteNeonAuthUser({ email, allowSocialOnlyWithoutAppUser: true });

    const dupEmail = await sql`SELECT id FROM users WHERE lower(email) = ${email} LIMIT 1`;
    if (dupEmail.length > 0) {
      return { success: false, error: "An account with this email already exists." };
    }
    const dupPhone = await sql`
      SELECT id FROM users WHERE phone = ${normalizedPhone} OR phone = ${`0${normalizedPhone}`} LIMIT 1
    `;
    if (dupPhone.length > 0) {
      return { success: false, error: "An account with this phone number already exists." };
    }
    const dupNeon = await sql`SELECT id FROM neon_auth.user WHERE lower(email) = ${email} LIMIT 1`;
    if (dupNeon.length > 0) {
      return { success: false, error: "A verified auth record already exists with this email." };
    }

    const userId = randomUUID();
    const accountId = randomUUID();
    const hashedPassword = hashCredentialPassword(input.password);

    await sql.transaction([
      sql`
        INSERT INTO neon_auth.user (id, name, email, "emailVerified", "createdAt", "updatedAt", role, banned)
        VALUES (${userId}, ${fullName}, ${email}, true, NOW(), NOW(), 'user', false)
      `,
      sql`
        INSERT INTO neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
        VALUES (${accountId}, ${userId}, 'credential', ${userId}, ${hashedPassword}, NOW(), NOW())
      `,
      sql`
        INSERT INTO users (id, email, password_hash, role, phone)
        VALUES (${userId}, ${email}, 'managed_by_neon_auth', ${input.role}, ${normalizedPhone})
      `,
      input.role === "worker"
        ? sql`
            INSERT INTO worker_profiles (user_id, full_name, is_verified, verification_status)
            VALUES (${userId}, ${fullName}, false, 'pending')
          `
        : sql`
            INSERT INTO client_profiles (user_id, full_name, is_verified, verification_status)
            VALUES (${userId}, ${fullName}, false, 'not_started')
          `,
    ]);

    await writeAdminAudit(admin.id, "admin_public_user_created", {
      targetUserId: userId,
      role: input.role,
      timestamp: new Date().toISOString(),
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/clients");
    revalidatePath("/admin/workers");

    return {
      success: true,
      user: {
        id: userId,
        email,
        phone: normalizedPhone,
        role: input.role,
        isSuspended: false,
        emailVerified: true,
        isIncompleteAuth: false,
        authProviders: "credential",
        workerIsVerified: input.role === "worker" ? false : null,
        workerVerificationStatus: input.role === "worker" ? "pending" : null,
        clientIsVerified: input.role === "client" ? false : null,
        clientVerificationStatus: input.role === "client" ? "not_started" : null,
        createdAt: new Date().toISOString(),
        fullName,
        avatarUrl: null,
        adminRole: null,
        adminStatus: null,
        adminActivationRequired: null,
        adminUsername: null,
        adminFullName: null,
        adminCreatedByEmail: null,
        adminCreatedAt: null,
      },
    };
  } catch (err) {
    console.error("[SA_CREATE_PUBLIC_USER_ERROR]", err);
    return { success: false, error: "Failed to create user account." };
  }
}
