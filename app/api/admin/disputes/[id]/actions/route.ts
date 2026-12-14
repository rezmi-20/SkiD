import { NextRequest, NextResponse } from "next/server";
import {
  addInternalDisputeNote,
  claimDispute,
  declareDisputeConflict,
  requestDisputeResponse,
  resolveDispute,
  updateDisputeCategory,
} from "@/lib/actions/disputes";
import {
  approveFinancialAction,
  executeApprovedRelease,
  placePaymentHold,
  proposeFinancialAction,
  rejectFinancialAction,
} from "@/lib/actions/dispute-financial-actions";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || typeof body.type !== "string") {
      return NextResponse.json({ error: "Invalid action request." }, { status: 400 });
    }

    switch (body.type) {
      case "claim": {
        const result = await claimDispute(id, String(body.reason || ""));
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Unable to claim dispute." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true });
      }
      case "conflict": {
        const result = await declareDisputeConflict(id, String(body.reason || ""));
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Unable to record conflict." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true, redirectTo: "/admin/disputes" });
      }
      case "requestInfo": {
        const target = String(body.target || "") as "client" | "worker";
        const instruction = String(body.instruction || "");
        const dueAt = body.dueAt ? String(body.dueAt) : null;
        const result = await requestDisputeResponse(id, target, instruction, dueAt);
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Unable to request information." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true });
      }
      case "addNote": {
        const result = await addInternalDisputeNote(id, String(body.note || ""));
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Unable to add note." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true });
      }
      case "resolve": {
        const decision = String(body.decision || "") as any;
        const reason = String(body.reason || "");
        const operationalOutcome = body.operationalOutcome ? String(body.operationalOutcome) : null;
        const result = await resolveDispute(id, decision, reason, operationalOutcome);
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Unable to resolve dispute." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true, result });
      }
      case "holdPayment": {
        const result = await placePaymentHold(id, String(body.reason || ""));
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Payment hold failed." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true });
      }
      case "proposeFinancial": {
        const action = String(body.action || "") as any;
        const amount = Number(body.amount || 0) || null;
        const reason = String(body.reason || "");
        const result = await proposeFinancialAction(id, action, reason, amount);
        if (!result.success) {
          return NextResponse.json({ error: (result as any).error || "Failed to propose financial action." }, { status: (result as any).status || 400 });
        }
        return NextResponse.json({ success: true });
      }
      case "approveFinancial": {
        const result = await approveFinancialAction(String(body.actionId || ""));
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Approval failed." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true });
      }
      case "rejectFinancial": {
        const result = await rejectFinancialAction(String(body.actionId || ""), String(body.reason || ""));
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Rejection failed." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true });
      }
      case "executeRelease": {
        const result = await executeApprovedRelease(String(body.actionId || ""));
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Execution failed." }, { status: result.status || 400 });
        }
        return NextResponse.json({ success: true });
      }
      case "reclassify": {
        const result = await updateDisputeCategory(id, String(body.category || ""));
        if (!result.success) {
          return NextResponse.json({ error: result.error || "Unable to reclassify dispute." }, { status: 400 });
        }
        return NextResponse.json({ success: true });
      }
      default:
        return NextResponse.json({ error: "Unsupported dispute action." }, { status: 400 });
    }
  } catch (err: any) {
    console.error("[ADMIN_DISPUTE_ACTIONS_API_ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Failed to process dispute action." },
      { status: err?.status && Number.isInteger(err.status) ? err.status : 500 }
    );
  }
}
