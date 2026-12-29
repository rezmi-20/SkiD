import { auth } from "@/lib/auth";
import { isAuthSessionUnavailableError } from "@/lib/auth/session-cookie";
import { redirect } from "next/navigation";
import AppShell from "@/components/shell/AppShell";
import { getContractSetupStatus } from "@/lib/actions/contract-setup";
import { getUserNeedsOnboarding } from "@/lib/onboarding";

export default async function WorkerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let session;
  try {
    session = await auth();
  } catch (error) {
    if (isAuthSessionUnavailableError(error)) {
      return (
        <div className="min-h-screen bg-background p-6 text-on-background">
          Authentication is temporarily unavailable. Please refresh this page in a moment.
        </div>
      );
    }
    throw error;
  }

  if ((session?.user as any)?.isSuspended) {
    redirect("/login?error=suspended");
  }

  if (!session || session.user.role !== "worker") {
    redirect("/login");
  }

  let contractSetup = { completed: true, setupHref: "/worker/contract-setup" };
  let needsOnboarding = false;
  try {
    [contractSetup, needsOnboarding] = await Promise.all([
      getContractSetupStatus(session.user.id),
      getUserNeedsOnboarding(session.user.id),
    ]);
  } catch (error) {
    if (!isAuthSessionUnavailableError(error)) {
      throw error;
    }
  }

  return (
    <AppShell
      role="worker"
      userEmail={session.user.email}
      needsOnboarding={needsOnboarding}
      contractSetupComplete={contractSetup.completed}
      contractSetupHref={contractSetup.setupHref}
    >
      {children}
    </AppShell>
  );
}
