import { NextRequest, NextResponse } from "next/server";
import { requireOpsAdmin } from "@/lib/ops-admin/auth";
import { auditSchedules, reprocessSchedule } from "@/lib/schedule-recovery";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireOpsAdmin(request);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  try {
    return NextResponse.json({ success: true, ...(await auditSchedules()) });
  } catch (e) {
    console.error("[일정점검] 실패:", e);
    return NextResponse.json({ success: false, error: "일정 오류를 불러오지 못했습니다." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireOpsAdmin(request);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  const body = await request.json().catch(() => ({}));
  const orderNumber = String(body.orderNumber || "").trim();
  if (!orderNumber) return NextResponse.json({ success: false, error: "신청번호가 필요합니다." }, { status: 400 });
  try {
    console.log("[일정재처리] 요청:", orderNumber);
    return NextResponse.json({ success: true, ...(await reprocessSchedule(orderNumber)) });
  } catch (e) {
    const error = e instanceof Error ? e.message : "재처리에 실패했습니다.";
    console.error("[일정재처리] 실패:", { orderNumber, error });
    return NextResponse.json({ success: false, error }, { status: 409 });
  }
}
