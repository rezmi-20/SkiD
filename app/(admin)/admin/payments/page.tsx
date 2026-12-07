import AdminPaymentReportsContent from "@/components/AdminPaymentReportsContent";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { getAdminPaymentReport } from "@/lib/actions/admin-payments";

export const metadata = {
  title: "Payments & Payouts | DireSkill Admin",
  description: "Manage Chapa payments, platform commission releases, and payouts.",
};

export default async function PaymentsPage() {
  const auth = await authorizeAdminPermissionPage("payment_cases.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  const report = await getAdminPaymentReport();
  return <AdminPaymentReportsContent report={report} />;
}
