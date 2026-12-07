import { getEligibleDisputeJobs } from "@/lib/actions/disputes";
import DisputeCreateForm from "@/components/disputes/DisputeCreateForm";
import DisputeNewHeader from "@/components/disputes/DisputeNewHeader";

export const dynamic = "force-dynamic";

export default async function NewWorkerDisputePage({
  searchParams,
}: {
  searchParams?: Promise<{ jobId?: string }>;
}) {
  const jobs = await getEligibleDisputeJobs();
  const { jobId } = (await searchParams) || {};

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-20">
      <DisputeNewHeader role="worker" />
      <DisputeCreateForm jobs={jobs as any[]} role="worker" initialJobId={jobId} />
    </div>
  );
}
