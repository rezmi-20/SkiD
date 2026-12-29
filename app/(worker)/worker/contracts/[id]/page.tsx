import { getContractForSigning } from "@/lib/actions/contracts";
import ContractDetails from "@/components/ContractDetails";
import MoneyTimelineCard from "@/components/uiux/MoneyTimelineCard";
import { auth } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { getContractSetupStatus } from "@/lib/actions/contract-setup";
import { DEMO_CONTRACT_DATA } from "@/lib/mock-contract";

export const dynamic = "force-dynamic";

export default async function WorkerContractDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();
  const { id } = await params;
  const query = searchParams ? await searchParams : {};
  const initialHashQuery = typeof query.hash === "string" ? query.hash : null;
  const isDevDemo = id === "demo" && process.env.NODE_ENV !== "production";

  if (!session?.user?.id && !isDevDemo) {
    redirect("/login");
  }

  if (isDevDemo) {
    return (
      <ContractDetails
        contract={DEMO_CONTRACT_DATA}
        userId={session?.user?.id || "worker-demo"}
        initialHashQuery={initialHashQuery}
      />
    );
  }

  const userId = session!.user!.id;
  const setup = await getContractSetupStatus(userId, `/worker/contracts/${id}`);
  if (!setup.completed) {
    redirect(setup.setupHref);
  }

  const contract = await getContractForSigning(id).catch(() => null);
  if (!contract) {
    notFound();
  }

  return (
    <>
      <MoneyTimelineCard status={(contract as any)?.payment_status || (contract as any)?.job_status || (contract as any)?.status} />
      <ContractDetails contract={contract} userId={userId} initialHashQuery={initialHashQuery} />
    </>
  );
}
