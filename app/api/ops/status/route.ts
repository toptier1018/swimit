import { NextRequest, NextResponse } from "next/server";
import { requireOpsAdmin } from "@/lib/ops-admin/auth";
import { updateOpsStatusByOrderNumber } from "@/lib/ops-admin/status-update";

export async function POST(request: NextRequest) {
  const auth = await requireOpsAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => ({}));
  const orderNumber = String(body.orderNumber || "").trim();
  const patch = body.patch || {};

  if (!orderNumber) {
    return NextResponse.json(
      { success: false, error: "신청번호가 필요합니다." },
      { status: 400 },
    );
  }

  try {
    console.log("[운영관리API] 상태 변경 요청:", {
      actor: auth.email,
      orderNumber,
      patch,
    });
    const result = await updateOpsStatusByOrderNumber({
      orderNumber,
      patch,
      actor: auth.email,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (e: any) {
    console.error("[운영관리API] 상태 변경 실패:", e?.message || e);
    return NextResponse.json(
      { success: false, error: e?.message || "상태 변경 실패" },
      { status: 502 },
    );
  }
}
