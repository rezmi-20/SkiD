import { getContractForSigning } from "@/lib/actions/contracts";
import ContractDetails from "@/components/ContractDetails";
import MoneyTimelineCard from "@/components/uiux/MoneyTimelineCard";
import { auth } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import AppShell from "@/components/shell/AppShell";
import { getContractSetupStatus } from "@/lib/actions/contract-setup";

export default async function ContractDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if ((session.user as any).isSuspended) {
    redirect("/login?error=suspended");
  }

  const { id } = await params;
  const query = searchParams ? await searchParams : {};
  const initialHashQuery = typeof query.hash === "string" ? query.hash : null;
  const setup = await getContractSetupStatus(session.user.id, `/contracts/${id}`);
  if (!setup.completed) {
    redirect(setup.setupHref);
  }

  const contract = await getContractForSigning(id);

  if (!contract) {
    notFound();
  }

  return (
    <AppShell
      role={session.user.role as "client" | "worker"}
      userEmail={session.user.email}
      contractSetupComplete={setup.completed}
      contractSetupHref={setup.setupHref}
    >
      <MoneyTimelineCard status={(contract as any)?.payment_status || (contract as any)?.job_status || (contract as any)?.status} />
      <ContractDetails contract={contract} userId={session.user.id} initialHashQuery={initialHashQuery} />
    </AppShell>
  );
}
