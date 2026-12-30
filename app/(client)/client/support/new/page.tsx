import { getUserSupportRecords } from "@/lib/actions/support";
import SupportCreateForm from "@/components/support/SupportCreateForm";
import SupportNewHeader from "@/components/support/SupportNewHeader";
import SupportBotAssistant from "@/components/support/SupportBotAssistant";

export const dynamic = "force-dynamic";

export default async function NewClientSupportTicketPage() {
  const { jobs, contracts } = await getUserSupportRecords();

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-20">
      <SupportNewHeader role="client" />
      <SupportBotAssistant role="client" showEscalateLink={false} />
      <SupportCreateForm role="client" jobs={jobs as any[]} contracts={contracts as any[]} />
    </div>
  );
}
