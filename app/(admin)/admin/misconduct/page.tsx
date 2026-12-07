import { getMisconductReviews, getMisuseIndicators } from "@/lib/actions/governance";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import MisconductReviewManager from "@/components/governance/MisconductReviewManager";

export const dynamic = "force-dynamic";

export default async function MisconductReviewsPage() {
  const auth = await authorizeAdminPermissionPage("admin_misconduct.review");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  const [reviews, indicators] = await Promise.all([
    getMisconductReviews(),
    getMisuseIndicators(),
  ]);

  return (
    <MisconductReviewManager
      indicators={indicators as any[]}
      reviews={reviews as any[]}
    />
  );
}
