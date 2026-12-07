import { notFound, redirect } from "next/navigation";
import {
  addMisconductNote,
  getMisconductReviewDetails,
  resolveMisconductReview,
} from "@/lib/actions/governance";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { AdminMisconductDetailClient } from "@/components/admin/governance/AdminMisconductDetailClient";

export const dynamic = "force-dynamic";

export default async function MisconductReviewDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await authorizeAdminPermissionPage("admin_misconduct.review");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const { id } = await params;
  const data = await getMisconductReviewDetails(id);
  if (!data) notFound();
  const { review, events } = data;

  async function note(formData: FormData) {
    "use server";
    const result = await addMisconductNote(
      id,
      String(formData.get("note") || ""),
      String(formData.get("status") || "") as any
    );
    if (!result.success) throw new Error(result.error);
    redirect(`/admin/misconduct/${id}`);
  }

  async function resolve(formData: FormData) {
    "use server";
    const result = await resolveMisconductReview(
      id,
      String(formData.get("outcome") || "") as any,
      String(formData.get("reason") || "")
    );
    if (!result.success) throw new Error(result.error);
    redirect(`/admin/misconduct/${id}`);
  }

  return (
    <AdminMisconductDetailClient
      review={review}
      events={events}
      noteAction={note}
      resolveAction={resolve}
    />
  );
}
