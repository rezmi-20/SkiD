import AdminPaymentReportsContent from "@/components/AdminPaymentReportsContent";
import { authorizeAdminPermissionPage, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { getAdminPaymentReport } from "@/lib/actions/admin-payments";

export const metadata = {
  title: "Payments & Verifications | DireSkill Admin",
  description: "Verify failed/pending Chapa transactions, review payment receipts, and track payouts.",
};

export default async function PaymentsPage() {
  const auth = await authorizeAdminPermissionPage("payment_cases.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  const report = await getAdminPaymentReport();
  const canReviewPayments = hasAdminPermission(auth.admin, "payment_cases.review");
  return <AdminPaymentReportsContent report={report} canReviewPayments={canReviewPayments} />;
}
