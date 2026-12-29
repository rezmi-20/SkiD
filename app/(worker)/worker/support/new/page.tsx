import { getUserSupportRecords } from "@/lib/actions/support";
import SupportCreateForm from "@/components/support/SupportCreateForm";
import SupportNewHeader from "@/components/support/SupportNewHeader";
import AiAssistPanel from "@/components/ai/AiAssistPanel";

export const dynamic = "force-dynamic";

export default async function NewWorkerSupportTicketPage() {
  const { jobs, contracts } = await getUserSupportRecords();

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-20">
      <SupportNewHeader role="worker" />
      <AiAssistPanel mode="support" />
      <SupportCreateForm role="worker" jobs={jobs as any[]} contracts={contracts as any[]} />
    </div>
  );
}
