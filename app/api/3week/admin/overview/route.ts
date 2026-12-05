import { NextRequest, NextResponse } from "next/server";
import { requireThreeWeekAdmin } from "@/lib/three-week/admin-auth";
import { getThreeWeekDb } from "@/lib/three-week/db";
import { listMatchBuckets } from "@/lib/three-week/matching";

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
      { success: false, error: db.error, code: db.code },
      { status: 503 },
    );
  }

  const [appsRes, coursesRes, refundsRes, eventsRes, outboxRes, matches] =
    await Promise.all([
      db.client
        .from("tw3_applications")
        .select(
          "id,order_number,status,coach,center,customer_name,customer_phone,paid_at,payment_deadline_at,refund_deadline_at,schedule_flexibility,proposed_week1_date,proposed_confirmed_at,course_id,sheet_sync_error,created_at",
        )
        .order("created_at", { ascending: false })
        .limit(200),
      db.client
        .from("tw3_courses")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      db.client
        .from("tw3_refunds")
        .select("*,tw3_applications(order_number,customer_name,status)")
        .order("created_at", { ascending: false })
        .limit(100),
      db.client
        .from("tw3_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      db.client
        .from("tw3_sheet_outbox")
        .select("*")
        .in("status", ["pending", "failed", "processing"])
        .order("created_at", { ascending: false })
        .limit(50),
      listMatchBuckets(),
    ]);

  console.log("[3주과정관리자] 개요 조회:", auth.email);

  return NextResponse.json({
    success: true,
    email: auth.email,
    applications: appsRes.data || [],
    courses: coursesRes.data || [],
    refunds: refundsRes.data || [],
    events: eventsRes.data || [],
    sheetOutbox: outboxRes.data || [],
    matches: matches.ok ? matches.buckets : [],
    matchError: matches.ok ? null : matches.error,
  });
}
