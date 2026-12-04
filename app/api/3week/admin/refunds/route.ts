import { NextRequest, NextResponse } from "next/server";
import { requireThreeWeekAdmin } from "@/lib/three-week/admin-auth";
import {
  enqueueDueRefunds,
  processDueRefunds,
  processRefund,
} from "@/lib/three-week/refunds";
import { getThreeWeekDb } from "@/lib/three-week/db";

export async function GET(request: NextRequest) {
  const auth = await requireThreeWeekAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }
  const db = getThreeWeekDb();
  if (!db.ok) {
    return NextResponse.json(
      { success: false, error: db.error },
      { status: 503 },
    );
  }
  const { data } = await db.client
    .from("tw3_refunds")
    .select("*,tw3_applications(order_number,customer_name,paid_at,refund_deadline_at,status)")
    .order("created_at", { ascending: false })
    .limit(200);
  return NextResponse.json({ success: true, refunds: data || [] });
}

export async function POST(request: NextRequest) {
  const auth = await requireThreeWeekAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "");

  console.log("[3주과정관리자] 환불 액션:", { action, actor: auth.email });

  if (action === "enqueue") {
    const result = await enqueueDueRefunds();
    return NextResponse.json({ success: result.ok, ...result });
  }
  if (action === "process-all") {
    const result = await processDueRefunds(auth.email);
    return NextResponse.json({ success: result.ok, ...result });
  }
  if (action === "process-one") {
    const result = await processRefund({
      applicationId: String(body.applicationId || ""),
      actor: auth.email,
      forceRetry: Boolean(body.forceRetry),
    });
    return NextResponse.json({ success: result.ok, ...result });
  }
  if (action === "ack-failed") {
    const db = getThreeWeekDb();
    if (!db.ok) {
      return NextResponse.json(
        { success: false, error: db.error },
        { status: 503 },
      );
    }
    const { error } = await db.client
      .from("tw3_refunds")
      .update({
        operator_note: String(body.note || "운영자 확인"),
        operator_acked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("application_id", String(body.applicationId || ""));
    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 400 },
      );
    }
    return NextResponse.json({ success: true });
  }

  return NextResponse.json(
    { success: false, error: "unknown action" },
    { status: 400 },
  );
}
