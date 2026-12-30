import { getUserSupportTickets } from "@/lib/actions/support";
import UserSupportList from "@/components/support/UserSupportList";
import SupportPageHeader from "@/components/support/SupportPageHeader";
import SupportBotAssistant from "@/components/support/SupportBotAssistant";

export const dynamic = "force-dynamic";

export default async function ClientSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const params = await searchParams;
  const tickets = await getUserSupportTickets(params.q || "", params.status || "all");

  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-300">
      <SupportPageHeader role="client" query={params.q || ""} status={params.status || "all"} />
      <SupportBotAssistant role="client" />
      <UserSupportList tickets={tickets as any[]} role="client" />
    </div>
  );
}
