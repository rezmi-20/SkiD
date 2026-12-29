import { notFound } from "next/navigation";
import { getUserSupportTicketDetails } from "@/lib/actions/support";
import UserSupportDetails from "@/components/support/UserSupportDetails";
import { DEMO_SUPPORT_TICKET } from "@/lib/mock-support";

export const dynamic = "force-dynamic";

export default async function ClientSupportDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "demo" && process.env.NODE_ENV !== "production") {
    return (
      <div className="mx-auto max-w-4xl">
        <UserSupportDetails data={DEMO_SUPPORT_TICKET} role="client" isDemoMode={true} />
      </div>
    );
  }

  const data = await getUserSupportTicketDetails(id).catch(() => null);
  if (!data) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl">
      <UserSupportDetails data={data} role="client" isDemoMode={false} />
    </div>
  );
}
