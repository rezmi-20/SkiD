import { getUserAppeals } from "@/lib/actions/governance";
import UserAppealsList from "@/components/governance/UserAppealsList";
import AppealsPageHeader from "@/components/governance/AppealsPageHeader";

export const dynamic = "force-dynamic";

export default async function WorkerAppealsPage() {
  const appeals = await getUserAppeals();
  return (
    <div className="space-y-6 pb-20">
      <AppealsPageHeader role="worker" />
      <UserAppealsList appeals={appeals as any[]} role="worker" />
    </div>
  );
}
