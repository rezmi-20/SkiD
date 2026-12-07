import { getEligibleDisputeJobs } from "@/lib/actions/disputes";
import DisputeCreateForm from "@/components/disputes/DisputeCreateForm";
import DisputeNewHeader from "@/components/disputes/DisputeNewHeader";

export const dynamic = "force-dynamic";

export default async function NewClientDisputePage() {
  const jobs = await getEligibleDisputeJobs();
  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-20">
      <DisputeNewHeader role="client" />
      <DisputeCreateForm jobs={jobs as any[]} role="client" />
    </div>
  );
}
