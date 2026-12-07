import { getUserDisputes } from "@/lib/actions/disputes";
import UserDisputesList from "@/components/disputes/UserDisputesList";
import DisputesPageHeader from "@/components/disputes/DisputesPageHeader";

export const dynamic = "force-dynamic";

export default async function WorkerDisputesPage() {
  const disputes = await getUserDisputes();
  return (
    <div className="space-y-6 pb-20">
      <DisputesPageHeader role="worker" />
      <UserDisputesList disputes={disputes as any[]} role="worker" />
    </div>
  );
}
