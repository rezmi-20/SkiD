import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  ChapaApiError,
  isChapaKeyRotationError,
  listChapaBanks,
  normalizeChapaBankList,
} from "@/lib/chapa";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role !== "worker") {
      return NextResponse.json(
        { success: false, error: "Only signed-in workers can retrieve payout bank details." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    console.info("[CHAPA_LIST_BANKS_REQUEST]");
    const result = await listChapaBanks();
    const banks = normalizeChapaBankList(Array.isArray(result.data) ? result.data : []);

    return NextResponse.json({
      success: true,
      banks,
      message: result.message ?? "Banks fetched successfully.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[CHAPA_LIST_BANKS_ERROR]", error instanceof Error ? error.name : "UnknownError");

    if (error instanceof ChapaApiError) {
      if (isChapaKeyRotationError(error.message, error.status)) {
        return NextResponse.json(
          {
            success: false,
            code: "CHAPA_KEY_ROTATION_REQUIRED",
            error: "Chapa API key rotation is required on the server (CHAPA_SECRET_KEY) before loading banks and mobile wallets.",
          },
          { status: 502, headers: { "Cache-Control": "no-store" } },
        );
      }

      return NextResponse.json(
        {
          success: false,
          code: "CHAPA_UPSTREAM_ERROR",
          error: error.message || "Unable to retrieve bank information right now.",
        },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { success: false, error: "Unable to retrieve bank information right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
