import { notFound, redirect } from "next/navigation";
import { getAppealDetails, reviewAppeal } from "@/lib/actions/governance";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { AdminAppealReviewClient } from "@/components/admin/governance/AdminAppealReviewClient";

export const dynamic = "force-dynamic";

export default async function AdminAppealDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await authorizeAdminPermissionPage("appeals.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const { id } = await params;
  const data = await getAppealDetails(id);
  if (!data) notFound();
  const { appeal, events, audit } = data;

  async function resolve(formData: FormData) {
    "use server";
    const result = await reviewAppeal(id, String(formData.get("outcome") || "") as any, String(formData.get("reason") || ""));
    if (!result.success) throw new Error(result.error);
    redirect(`/admin/appeals/${id}`);
  }

  return (
    <AdminAppealReviewClient
      appeal={appeal}
      events={events}
      audit={audit}
      resolveAction={resolve}
    />
  );
}
