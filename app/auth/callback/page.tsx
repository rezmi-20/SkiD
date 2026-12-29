import Link from "next/link";
import { auth } from "@/lib/auth";
import { isAuthSessionUnavailableError } from "@/lib/auth/session-cookie";
import { sql } from "@/lib/db";
import { getUserNeedsOnboarding } from "@/lib/onboarding";
import { getWorkerAccessRoute } from "@/lib/worker-routing";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams?: Promise<{ intent?: string }>;
}) {
  try {
    const resolvedSearchParams = searchParams ? await searchParams : {};
    const intent =
      resolvedSearchParams?.intent === "client" || resolvedSearchParams?.intent === "worker"
        ? resolvedSearchParams.intent
        : null;

    const cookieStore = await cookies();
    const hasAuthCookies = cookieStore.getAll().some((cookie) => cookie.name.includes("neon-auth"));
    const session = await auth();

    if (!session?.user) {
      if (hasAuthCookies) {
        return (
          <div className="min-h-[100dvh] bg-[#09090b] text-white flex items-center justify-center p-6">
            <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-950 p-7 text-center space-y-4 shadow-2xl">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 font-bold text-lg">
                !
              </div>
              <h1 className="text-xl font-bold tracking-tight">Google Sign-In Did Not Finish</h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Google verification returned, but the browser session expired or was interrupted before initialization.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <Link
                  href="/login?logout=1"
                  className="flex-1 inline-flex items-center justify-center rounded-full bg-green-400 hover:bg-green-300 text-black font-bold text-sm py-2.5 px-4 transition"
                >
                  Try Google Sign-In Again
                </Link>
                <Link
                  href="/register/client?logout=1"
                  className="flex-1 inline-flex items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white font-semibold text-sm py-2.5 px-4 transition"
                >
                  Register with Email
                </Link>
              </div>
            </div>
          </div>
        );
      }

      redirect("/login?error=no_session");
    }

    if ((session.user as any).isSuspended) {
      redirect("/login?error=suspended");
    }

    const role = (session.user as any).role;

    if (role === "worker") {
      const workerRows = await sql`
        SELECT
          u.is_suspended,
          wp.is_verified,
          wp.verification_status,
          (
            wp.fayda_doc_url IS NOT NULL
            AND length(wp.fayda_doc_url) > 0
            AND wp.fin_last4 IS NOT NULL
            AND length(wp.fin_last4) = 4
            AND wp.fin_encrypted IS NOT NULL
            AND length(wp.fin_encrypted) > 0
          ) AS identity_complete
        FROM users u
        LEFT JOIN worker_profiles wp ON wp.user_id = u.id
        WHERE u.id = ${session.user.id}
        LIMIT 1
      `;

      const worker = workerRows[0];
      const targetRoute = getWorkerAccessRoute({
        role,
        isSuspended: worker?.is_suspended ?? false,
        isVerified: Boolean(worker?.is_verified && worker?.identity_complete),
        verificationStatus:
          worker?.identity_complete === false && worker?.verification_status === "approved"
            ? "incomplete"
            : worker?.verification_status ?? null,
        identityComplete: worker?.identity_complete ?? null,
      });
      const needsOnboarding = await getUserNeedsOnboarding(session.user.id);
      redirect(
        needsOnboarding
          ? `${targetRoute}${targetRoute.includes("?") ? "&" : "?"}onboarding=1`
          : targetRoute
      );
    }

    if (role === "client") {
      const needsOnboarding = await getUserNeedsOnboarding(session.user.id);
      redirect(needsOnboarding ? "/client/dashboard?onboarding=1" : "/client/dashboard");
    }

    // Any existing non-public role (or unknown non-default role) must never enter public registration
    if (role && role !== "user") {
      redirect("/login?logout=1");
    }

    if (intent === "client") {
      redirect("/register/client?provider=google");
    }
    if (intent === "worker") {
      redirect("/register/worker?provider=google");
    }

    redirect("/complete-profile");
  } catch (error: any) {
    if (isRedirectError(error)) {
      throw error;
    }

    if (isAuthSessionUnavailableError(error)) {
      return (
        <div className="min-h-screen bg-background p-6 text-on-background">
          Authentication is temporarily unavailable. Please refresh this page in a moment.
        </div>
      );
    }

    console.error("[CALLBACK] Error:", error.message);
    redirect("/login?error=callback_error");
  }
}
