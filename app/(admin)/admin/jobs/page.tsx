import { sql } from "@/lib/db";
import { JobsQueueClient } from "@/components/admin/JobsQueueClient";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const auth = await authorizeAdminPermissionPage("reports.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  // Fetch all jobs (LEFT JOIN so missing profiles never hide jobs) plus client/worker options for CRUD
  const [jobsData, clientsOptions, workersOptions] = await Promise.all([
    sql`
      SELECT
        j.id,
        j.title,
        j.description,
        j.location,
        j.status,
        j.budget,
        j.client_id AS "clientId",
        j.worker_id AS "workerId",
        j.created_at AS "createdAt",
        COALESCE(cp.full_name, cu.email, 'Unknown Client') AS "clientName",
        COALESCE(wp.full_name, wu.email) AS "workerName"
      FROM jobs j
      LEFT JOIN users cu ON j.client_id = cu.id
      LEFT JOIN client_profiles cp ON j.client_id = cp.user_id
      LEFT JOIN users wu ON j.worker_id = wu.id
      LEFT JOIN worker_profiles wp ON j.worker_id = wp.user_id
      ORDER BY j.created_at DESC
    `,
    sql`
      SELECT u.id, COALESCE(cp.full_name, u.email) AS name, u.email
      FROM users u
      LEFT JOIN client_profiles cp ON cp.user_id = u.id
      WHERE u.role = 'client' AND u.email NOT LIKE 'archived-%@direskill.invalid'
      ORDER BY name ASC
    `,
    sql`
      SELECT u.id, COALESCE(wp.full_name, u.email) AS name, u.email
      FROM users u
      LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      WHERE u.role = 'worker' AND u.email NOT LIKE 'archived-%@direskill.invalid'
      ORDER BY name ASC
    `,
  ]);

  // Map to matching schema types
  const formattedJobs = (jobsData || []).map((j: any) => ({
    id: String(j.id),
    title: String(j.title || "Untitled Job"),
    description: j.description ? String(j.description) : null,
    location: j.location ? String(j.location) : null,
    clientId: j.clientId ? String(j.clientId) : "",
    workerId: j.workerId ? String(j.workerId) : null,
    clientName: String(j.clientName || "Unknown Client"),
    workerName: j.workerName ? String(j.workerName) : null,
    budget: j.budget != null ? Number(j.budget) : null,
    status: String(j.status || "pending"),
    createdAt: j.createdAt ? new Date(j.createdAt).toISOString() : "",
  }));

  return (
    <JobsQueueClient
      initialJobs={formattedJobs}
      clients={(clientsOptions || []).map((c: any) => ({ id: String(c.id), name: String(c.name || c.email), email: String(c.email) }))}
      workers={(workersOptions || []).map((w: any) => ({ id: String(w.id), name: String(w.name || w.email), email: String(w.email) }))}
    />
  );
}
