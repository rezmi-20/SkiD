"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-authorization";
import { writeGovernanceAudit } from "@/lib/actions/governance";
import { isJobStatus } from "@/lib/job-workflow";
import { sanitizeText } from "@/lib/sanitize";

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function createAdminJob(input: {
  clientId: string;
  workerId?: string | null;
  title: string;
  description?: string;
  location?: string;
  budget?: number | null;
  status?: string;
}) {
  const admin = await requireAdminPermission("reports.read");

  if (!isUuid(input.clientId)) {
    return { success: false, error: "Select a valid client account." };
  }
  const workerId = input.workerId?.trim() ? input.workerId.trim() : null;
  if (workerId && !isUuid(workerId)) {
    return { success: false, error: "Selected worker identifier is invalid." };
  }

  const title = sanitizeText(input.title || "").trim();
  if (title.length < 3 || title.length > 200) {
    return { success: false, error: "Job title must be between 3 and 200 characters." };
  }

  const status = input.status && isJobStatus(input.status) ? input.status : "pending";
  const budget = input.budget != null && Number.isFinite(Number(input.budget)) && Number(input.budget) >= 0
    ? Math.round(Number(input.budget))
    : null;
  const description = input.description ? sanitizeText(input.description).trim() : null;
  const location = input.location ? sanitizeText(input.location).trim() : null;

  try {
    const clientRows = await sql`SELECT id, role FROM users WHERE id = ${input.clientId} AND role = 'client' LIMIT 1`;
    if (clientRows.length === 0) {
      return { success: false, error: "Selected client account was not found." };
    }
    if (workerId) {
      const workerRows = await sql`SELECT id, role FROM users WHERE id = ${workerId} AND role = 'worker' LIMIT 1`;
      if (workerRows.length === 0) {
        return { success: false, error: "Selected worker account was not found." };
      }
    }

    const inserted = await sql`
      INSERT INTO jobs (client_id, worker_id, title, description, location, budget, status)
      VALUES (${input.clientId}, ${workerId}, ${title}, ${description}, ${location}, ${budget}, ${status})
      RETURNING id, title, status, budget, location, description, created_at
    `;
    const job = inserted[0];

    await writeGovernanceAudit({
      actorType: "admin",
      adminEmployeeId: admin.id,
      adminRole: admin.role,
      action: "admin_job_created",
      module: "jobs",
      targetType: "job",
      targetId: String(job.id),
      newState: { title, status, budget, clientId: input.clientId, workerId },
      reason: "Created by administrator",
    });

    revalidatePath("/admin/jobs");
    revalidatePath("/admin/dashboard");
    return {
      success: true,
      job: {
        id: String(job.id),
        title: String(job.title),
        status: String(job.status),
        budget: job.budget != null ? Number(job.budget) : null,
        location: job.location ? String(job.location) : null,
        description: job.description ? String(job.description) : null,
        createdAt: job.created_at ? new Date(job.created_at).toISOString() : new Date().toISOString(),
      },
    };
  } catch (err) {
    console.error("[ADMIN_JOB_CREATE_ERROR]", err);
    return { success: false, error: "Failed to create job record." };
  }
}

export async function updateAdminJob(
  jobId: string,
  input: {
    title?: string;
    description?: string | null;
    location?: string | null;
    budget?: number | null;
    status?: string;
    workerId?: string | null;
  },
) {
  const admin = await requireAdminPermission("reports.read");
  if (!isUuid(jobId)) {
    return { success: false, error: "Invalid job ID." };
  }

  try {
    const existingRows = await sql`
      SELECT id, title, status, budget, location, description, worker_id
      FROM jobs
      WHERE id = ${jobId}
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (!existing) {
      return { success: false, error: "Job not found." };
    }

    const nextTitle = input.title !== undefined ? sanitizeText(input.title).trim() : String(existing.title);
    if (nextTitle.length < 3 || nextTitle.length > 200) {
      return { success: false, error: "Job title must be between 3 and 200 characters." };
    }

    const nextStatus = input.status !== undefined ? input.status : String(existing.status);
    if (!isJobStatus(nextStatus)) {
      return { success: false, error: "Invalid job status." };
    }

    const nextBudget = input.budget !== undefined
      ? (input.budget != null && Number.isFinite(Number(input.budget)) && Number(input.budget) >= 0
          ? Math.round(Number(input.budget))
          : null)
      : existing.budget;

    const nextDescription = input.description !== undefined
      ? (input.description ? sanitizeText(input.description).trim() : null)
      : existing.description;

    const nextLocation = input.location !== undefined
      ? (input.location ? sanitizeText(input.location).trim() : null)
      : existing.location;

    const nextWorkerId = input.workerId !== undefined
      ? (input.workerId && input.workerId.trim() ? input.workerId.trim() : null)
      : existing.worker_id;

    if (nextWorkerId && !isUuid(nextWorkerId)) {
      return { success: false, error: "Invalid worker ID." };
    }
    if (nextWorkerId) {
      const workerCheck = await sql`SELECT id FROM users WHERE id = ${nextWorkerId} AND role = 'worker' LIMIT 1`;
      if (workerCheck.length === 0) {
        return { success: false, error: "Assigned worker account not found." };
      }
    }

    await sql`
      UPDATE jobs
      SET title = ${nextTitle},
          description = ${nextDescription},
          location = ${nextLocation},
          budget = ${nextBudget},
          status = ${nextStatus},
          worker_id = ${nextWorkerId},
          updated_at = NOW()
      WHERE id = ${jobId}
    `;

    await writeGovernanceAudit({
      actorType: "admin",
      adminEmployeeId: admin.id,
      adminRole: admin.role,
      action: "admin_job_updated",
      module: "jobs",
      targetType: "job",
      targetId: jobId,
      previousState: {
        title: existing.title,
        status: existing.status,
        budget: existing.budget,
        workerId: existing.worker_id,
      },
      newState: {
        title: nextTitle,
        status: nextStatus,
        budget: nextBudget,
        workerId: nextWorkerId,
      },
      reason: "Updated by administrator",
    });

    revalidatePath("/admin/jobs");
    revalidatePath("/admin/dashboard");
    return {
      success: true,
      job: {
        id: jobId,
        title: nextTitle,
        status: nextStatus,
        budget: nextBudget != null ? Number(nextBudget) : null,
        location: nextLocation ? String(nextLocation) : null,
        description: nextDescription ? String(nextDescription) : null,
        workerId: nextWorkerId ? String(nextWorkerId) : null,
      },
    };
  } catch (err) {
    console.error("[ADMIN_JOB_UPDATE_ERROR]", err);
    return { success: false, error: "Failed to update job." };
  }
}

export async function deleteAdminJob(jobId: string) {
  const admin = await requireAdminPermission("reports.read");
  if (!isUuid(jobId)) {
    return { success: false, error: "Invalid job ID." };
  }

  try {
    const existingRows = await sql`SELECT id, title, status FROM jobs WHERE id = ${jobId} LIMIT 1`;
    const existing = existingRows[0];
    if (!existing) {
      return { success: false, error: "Job not found." };
    }

    const blockers = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM contracts WHERE job_id = ${jobId}) AS contracts,
        (SELECT COUNT(*)::int FROM payments WHERE job_id = ${jobId}) AS payments,
        (SELECT COUNT(*)::int FROM disputes WHERE job_id = ${jobId}) AS disputes,
        (SELECT COUNT(*)::int FROM ratings WHERE job_id = ${jobId}) AS ratings
    `;
    const b = blockers[0] || {};
    const blockingLabels = Object.entries(b)
      .filter(([, count]) => Number(count) > 0)
      .map(([name, count]) => `${count} ${name}`);

    if (blockingLabels.length > 0) {
      return {
        success: false,
        error: `Cannot delete this job because it has linked records (${blockingLabels.join(", ")}). Update its status to "cancelled" instead.`,
      };
    }

    await sql.transaction([
      sql`DELETE FROM support_tickets WHERE related_job_id = ${jobId}`,
      sql`DELETE FROM jobs WHERE id = ${jobId}`,
    ]);

    await writeGovernanceAudit({
      actorType: "admin",
      adminEmployeeId: admin.id,
      adminRole: admin.role,
      action: "admin_job_deleted",
      module: "jobs",
      targetType: "job",
      targetId: jobId,
      previousState: { title: existing.title, status: existing.status },
      reason: "Deleted by administrator",
    });

    revalidatePath("/admin/jobs");
    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (err) {
    console.error("[ADMIN_JOB_DELETE_ERROR]", err);
    return { success: false, error: "Failed to delete job." };
  }
}
