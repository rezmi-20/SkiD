import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { completeUserOnboarding, getUserNeedsOnboarding } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ needsOnboarding: false }, { status: 401 });
  }
  const needsOnboarding = await getUserNeedsOnboarding(session.user.id);
  return NextResponse.json({ needsOnboarding });
}

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await completeUserOnboarding(session.user.id);
  return NextResponse.json({ ok: true, needsOnboarding: false });
}
