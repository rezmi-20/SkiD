import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getAdminPrincipal, hasAdminPermission } from "@/lib/admin-authorization";

export const dynamic = "force-dynamic";

interface GlobalSearchMatch {
  id: string;
  title: string;
  subtitle: string;
  category: "Users" | "Clients" | "Workers" | "Jobs" | "Contracts" | "Disputes" | "Support";
  href: string;
}

export async function GET(req: NextRequest) {
  const admin = await getAdminPrincipal();
  if (!admin || admin.status !== "active") {
    return NextResponse.json({ error: "Active administrator access is required." }, { status: 403 });
  }

  const rawQ = (req.nextUrl.searchParams.get("q") || "").trim();
  if (rawQ.length < 2) {
    return NextResponse.json({ results: [] });
  }
  const q = `%${rawQ.slice(0, 100)}%`;

  const results: GlobalSearchMatch[] = [];
  const tasks: Promise<void>[] = [];

  if (hasAdminPermission(admin, "admin_accounts.read")) {
    tasks.push(
      (async () => {
        const rows = await sql`
          SELECT u.id, u.email, u.role, u.phone, COALESCE(cp.full_name, wp.full_name, u.email) AS full_name
          FROM users u
          LEFT JOIN client_profiles cp ON cp.user_id = u.id
          LEFT JOIN worker_profiles wp ON wp.user_id = u.id
          WHERE u.email NOT LIKE 'archived-%@direskill.invalid'
            AND (u.email ILIKE ${q} OR COALESCE(u.phone, '') ILIKE ${q} OR COALESCE(cp.full_name, '') ILIKE ${q} OR COALESCE(wp.full_name, '') ILIKE ${q})
          ORDER BY u.created_at DESC
          LIMIT 5
        `;
        for (const r of rows) {
          results.push({
            id: `user-${r.id}`,
            title: String(r.full_name || r.email),
            subtitle: `${r.role} • ${r.email}${r.phone ? ` • ${r.phone}` : ""}`,
            category: "Users",
            href: "/admin/users",
          });
        }

        const orphans = await sql`
          SELECT nu.id, nu.email, nu.name, nu."emailVerified" AS email_verified
          FROM neon_auth.user nu
          LEFT JOIN users u ON u.id = nu.id OR lower(u.email) = lower(nu.email)
          WHERE u.id IS NULL
            AND nu.email NOT LIKE 'archived-%@direskill.invalid'
            AND (nu.email ILIKE ${q} OR COALESCE(nu.name, '') ILIKE ${q})
          LIMIT 4
        `;
        for (const o of orphans) {
          results.push({
            id: `orphan-${o.id}`,
            title: String(o.name || o.email),
            subtitle: `Incomplete Auth (${o.email_verified ? "Verified" : "Unverified"}) • ${o.email}`,
            category: "Users",
            href: "/admin/users",
          });
        }
      })(),
    );
  }

  if (hasAdminPermission(admin, "verification.read") || hasAdminPermission(admin, "users.read_limited")) {
    tasks.push(
      (async () => {
        const clientRows = await sql`
          SELECT u.id, u.email, COALESCE(cp.full_name, u.email) AS full_name, COALESCE(nu."emailVerified", true) AS email_verified
          FROM users u
          LEFT JOIN client_profiles cp ON cp.user_id = u.id
          LEFT JOIN neon_auth.user nu ON nu.id = u.id
          WHERE u.role = 'client'
            AND u.email NOT LIKE 'archived-%@direskill.invalid'
            AND (u.email ILIKE ${q} OR COALESCE(u.phone, '') ILIKE ${q} OR COALESCE(cp.full_name, '') ILIKE ${q})
          ORDER BY u.created_at DESC
          LIMIT 5
        `;
        for (const c of clientRows) {
          results.push({
            id: `client-${c.id}`,
            title: String(c.full_name || c.email),
            subtitle: `Client • ${c.email}${c.email_verified ? "" : " (Email Unverified)"}`,
            category: "Clients",
            href: `/admin/clients/${c.id}`,
          });
        }

        const workerRows = await sql`
          SELECT u.id, u.email, COALESCE(wp.full_name, u.email) AS full_name, wp.district
          FROM users u
          LEFT JOIN worker_profiles wp ON wp.user_id = u.id
          WHERE u.role = 'worker'
            AND u.email NOT LIKE 'archived-%@direskill.invalid'
            AND (u.email ILIKE ${q} OR COALESCE(u.phone, '') ILIKE ${q} OR COALESCE(wp.full_name, '') ILIKE ${q} OR COALESCE(wp.district, '') ILIKE ${q})
          ORDER BY u.created_at DESC
          LIMIT 5
        `;
        for (const w of workerRows) {
          results.push({
            id: `worker-${w.id}`,
            title: String(w.full_name || w.email),
            subtitle: `Worker • ${w.email}${w.district ? ` • ${w.district}` : ""}`,
            category: "Workers",
            href: `/admin/workers/${w.id}`,
          });
        }
      })(),
    );
  }

  if (hasAdminPermission(admin, "reports.read")) {
    tasks.push(
      (async () => {
        const jobRows = await sql`
          SELECT j.id, j.title, j.status, j.budget, COALESCE(cp.full_name, cu.email, 'Client') AS client_name
          FROM jobs j
          LEFT JOIN users cu ON cu.id = j.client_id
          LEFT JOIN client_profiles cp ON cp.user_id = j.client_id
          WHERE j.title ILIKE ${q} OR j.id::text ILIKE ${q} OR COALESCE(cp.full_name, '') ILIKE ${q} OR COALESCE(cu.email, '') ILIKE ${q}
          ORDER BY j.created_at DESC
          LIMIT 5
        `;
        for (const j of jobRows) {
          results.push({
            id: `job-${j.id}`,
            title: String(j.title),
            subtitle: `Job (${j.status}) • ${j.client_name}${j.budget ? ` • ETB ${Number(j.budget).toLocaleString()}` : ""}`,
            category: "Jobs",
            href: "/admin/jobs",
          });
        }

        const contractRows = await sql`
          SELECT c.id, c.status, c.payment_amount, j.title AS job_title
          FROM contracts c
          LEFT JOIN jobs j ON j.id = c.job_id
          WHERE c.id::text ILIKE ${q} OR COALESCE(j.title, '') ILIKE ${q} OR COALESCE(c.document_hash, '') ILIKE ${q}
          ORDER BY c.created_at DESC
          LIMIT 4
        `;
        for (const c of contractRows) {
          results.push({
            id: `contract-${c.id}`,
            title: String(c.job_title || `Contract #${String(c.id).slice(0, 8)}`),
            subtitle: `Contract (${c.status}) • ETB ${Number(c.payment_amount || 0).toLocaleString()}`,
            category: "Contracts",
            href: "/admin/contracts",
          });
        }
      })(),
    );
  }

  if (hasAdminPermission(admin, "disputes.read")) {
    tasks.push(
      (async () => {
        const disputeRows = await sql`
          SELECT d.id, d.title, d.description, d.status, j.title AS job_title
          FROM disputes d
          LEFT JOIN jobs j ON j.id = d.job_id
          WHERE d.id::text ILIKE ${q}
             OR COALESCE(d.title, '') ILIKE ${q}
             OR COALESCE(d.description, '') ILIKE ${q}
             OR COALESCE(j.title, '') ILIKE ${q}
          ORDER BY d.created_at DESC
          LIMIT 4
        `;
        for (const d of disputeRows) {
          results.push({
            id: `dispute-${d.id}`,
            title: String(d.title || d.job_title || `Dispute #${String(d.id).slice(0, 8)}`),
            subtitle: `Dispute (${d.status}) • ${String(d.description || d.job_title || "").slice(0, 50)}`,
            category: "Disputes",
            href: `/admin/disputes/${d.id}`,
          });
        }
      })(),
    );
  }

  if (hasAdminPermission(admin, "support.read")) {
    tasks.push(
      (async () => {
        const ticketRows = await sql`
          SELECT id, subject, status
          FROM support_tickets
          WHERE id::text ILIKE ${q} OR COALESCE(subject, '') ILIKE ${q}
          ORDER BY created_at DESC
          LIMIT 4
        `;
        for (const s of ticketRows) {
          results.push({
            id: `support-${s.id}`,
            title: String(s.subject || `Ticket #${String(s.id).slice(0, 8)}`),
            subtitle: `Support (${s.status})`,
            category: "Support",
            href: `/admin/support/${s.id}`,
          });
        }
      })(),
    );
  }

  await Promise.all(tasks);
  return NextResponse.json({ results: results.slice(0, 20) });
}
