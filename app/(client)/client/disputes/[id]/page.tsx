import { notFound } from "next/navigation";
import { getUserDisputeDetails } from "@/lib/actions/disputes";
import UserDisputeDetails from "@/components/disputes/UserDisputeDetails";
import { MOCK_DISPUTE_SCENARIOS } from "@/lib/mock-dispute";

export const dynamic = "force-dynamic";

export default async function ClientDisputeDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "demo" && process.env.NODE_ENV !== "production") {
    return (
      <div className="mx-auto max-w-4xl">
        <UserDisputeDetails data={MOCK_DISPUTE_SCENARIOS.under_review.data} role="client" isDemoMode={true} />
      </div>
    );
  }

  const data = await getUserDisputeDetails(id).catch(() => null);
  if (!data) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl">
      <UserDisputeDetails data={data} role="client" isDemoMode={false} />
    </div>
  );
}
