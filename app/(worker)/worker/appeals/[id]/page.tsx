import { notFound } from "next/navigation";
import { getUserAppealDetails } from "@/lib/actions/governance";
import UserAppealDetails from "@/components/governance/UserAppealDetails";
import { DEMO_APPEAL_DATA } from "@/lib/mock-appeal";

export const dynamic = "force-dynamic";

export default async function WorkerAppealDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "demo" && process.env.NODE_ENV !== "production") {
    return <UserAppealDetails data={DEMO_APPEAL_DATA} role="worker" isDemoMode={true} />;
  }

  const details = await getUserAppealDetails(id).catch(() => null);
  if (!details) {
    notFound();
  }

  return <UserAppealDetails data={details} role="worker" isDemoMode={false} />;
}
