import { authorizeAdminPermissionPage, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { getAdminReviewsForModeration } from "@/lib/actions/reviews";
import { AdminReviewsModerationClient } from "@/components/admin/AdminReviewsModerationClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reviews & Reputation Moderation | DireSkill Admin",
  description: "Inspect and moderate bidirectional client and worker job reviews.",
};

export default async function AdminReviewsPage() {
  const auth = await authorizeAdminPermissionPage("reviews.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const admin = auth.admin;
  const canModerate = hasAdminPermission(admin, "reviews.moderate");
  const reviews = await getAdminReviewsForModeration();

  return <AdminReviewsModerationClient initialReviews={reviews} canModerate={canModerate} />;
}
