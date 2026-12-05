import { NextRequest, NextResponse } from "next/server";
import { startInvitedPayment } from "@/lib/three-week/payments";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const applicationId = String(body.applicationId || "").trim();
    if (!applicationId) {
      return NextResponse.json(
        { success: false, error: "applicationId가 필요합니다." },
        { status: 400 },
      );
    }
    const result = await startInvitedPayment(applicationId);
    if (!result.ok) {
      const status =
        result.code === "PAYMENTS_DISABLED" || result.code === "TOSS_CONFIG"
          ? 503
          : 400;
      return NextResponse.json(
        { success: false, error: result.error, code: result.code },
        { status },
      );
    }
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("[3주과정API] 결제시작 예외:", error);
    return NextResponse.json(
      { success: false, error: "결제를 시작할 수 없습니다." },
      { status: 500 },
    );
  }
}
