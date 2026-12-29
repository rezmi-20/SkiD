"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import DireSkillLogo from "@/components/shell/DireSkillLogo";

type SocialProfileState = {
  completed?: boolean;
  route?: string | null;
  email?: string;
  name?: string;
  avatarUrl?: string;
};

export default function CompleteProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<SocialProfileState | null>(null);
  const [error, setError] = useState("");
  const [isChecking, setIsChecking] = useState(true);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/social-profile", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Sign in with Google first to continue registration.");
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        if (data.completed && data.route) {
          router.replace(data.route);
          return;
        }
        setProfile(data);
        setIsChecking(false);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Could not load your Google session.");
          setIsChecking(false);
        }
      });
    return () => {
      active = false;
    };
  }, [router]);

  const handleSwitchAccount = async () => {
    setIsSwitchingAccount(true);
    try {
      await fetch("/api/auth/social-profile", { method: "DELETE", credentials: "include" }).catch(() => undefined);
      const { authClient } = await import("@/lib/auth/client");
      await authClient.signOut().catch(() => undefined);
      await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" }).catch(() => undefined);
    } finally {
      window.location.href = "/login?logout=1";
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090b] px-6 py-10 text-white font-inter">
      <main className="mx-auto flex min-h-[calc(100dvh-80px)] w-full max-w-[480px] flex-col justify-center">
        <div className="mb-8 flex justify-center">
          <DireSkillLogo variant="light" iconSize={44} showWordmark={true} />
        </div>

        <div className="mb-6 text-center">
          <p className="text-xs font-black uppercase tracking-[0.22em] text-green-400">
            Account Connected
          </p>
          <h1 className="mt-2.5 text-3xl font-extrabold tracking-tight">
            Choose Your Account Type
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Finish setting up your DireSkill profile — your verified email and name will be pre-filled automatically.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm font-semibold text-red-300">
            {error}
          </div>
        )}

        {isChecking ? (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/80 p-8 text-center text-sm text-zinc-400">
            Checking your Google session...
          </div>
        ) : profile?.email ? (
          <div className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-950/80 p-6 shadow-2xl">
            <div className="flex items-center gap-3.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3.5">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name || "Google profile"}
                  className="h-12 w-12 rounded-full border border-green-400/50 object-cover shrink-0"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-400/15 text-sm font-bold text-green-400 shrink-0">
                  {(profile.name || profile.email).slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{profile.name || "Google User"}</p>
                <p className="truncate text-xs text-zinc-400">{profile.email}</p>
              </div>
              <span className="rounded-full border border-green-400/30 bg-green-400/10 px-2.5 py-0.5 text-[10px] font-bold text-green-400 shrink-0">
                Verified
              </span>
            </div>

            <div className="grid gap-3 pt-1">
              <Link
                href="/register/client?provider=google"
                className="group rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition-all hover:border-green-400/60 hover:bg-zinc-900"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-white group-hover:text-green-400 transition-colors">
                      Register as a Client
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Hire verified artisans, sign contracts, and pay safely.
                    </p>
                  </div>
                  <span className="text-lg font-bold text-zinc-500 group-hover:text-green-400">&rarr;</span>
                </div>
              </Link>

              <Link
                href="/register/worker?provider=google"
                className="group rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition-all hover:border-green-400/60 hover:bg-zinc-900"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-white group-hover:text-green-400 transition-colors">
                      Register as a Skilled Worker
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Submit Fayda ID, trade skills, and optional certificates to start earning.
                    </p>
                  </div>
                  <span className="text-lg font-bold text-zinc-500 group-hover:text-green-400">&rarr;</span>
                </div>
              </Link>
            </div>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={handleSwitchAccount}
                disabled={isSwitchingAccount}
                className="text-xs font-semibold text-zinc-400 hover:text-white underline underline-offset-4 transition disabled:opacity-60 cursor-pointer"
              >
                {isSwitchingAccount ? "Clearing session..." : "Use a different email or cancel"}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/80 p-6 text-center space-y-4">
            <p className="text-sm text-zinc-400">No active Google session was found.</p>
            <Link
              href="/login"
              className="inline-flex h-11 items-center justify-center rounded-full bg-green-400 px-6 text-sm font-bold text-black hover:bg-green-500 transition"
            >
              Return to Sign In
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
