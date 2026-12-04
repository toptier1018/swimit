import { NextRequest, NextResponse } from "next/server";
import { createThreeWeekPendingApplication } from "@/lib/three-week/payments";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    console.log("[3주과정API] 주문 생성 요청:", {
      coach: body?.coach,
      centerId: body?.centerId,
      slots: Array.isArray(body?.slotWeek1Dates)
        ? body.slotWeek1Dates.length
        : 0,
    });

    const result = await createThreeWeekPendingApplication({
      coach: body?.coach,
      centerId: body?.centerId,
      slotWeek1Dates: body?.slotWeek1Dates,
      name: body?.name,
      phone: body?.phone,
      privacyAgreed: Boolean(body?.privacyAgreed),
      termsAgreed: Boolean(body?.termsAgreed),
    });

    if (!result.ok) {
      const status =
        result.code === "PAYMENTS_DISABLED" ||
        result.code === "WRONG_PROJECT" ||
        result.code === "DB_NOT_CONFIGURED" ||
        result.code === "LIVE_BLOCKED"
          ? 503
          : 400;
      return NextResponse.json(
        { success: false, error: result.error, code: result.code },
        { status },
      );
    }

    return NextResponse.json({
      success: true,
      ...result,
      customerName: body?.name,
      customerPhone: String(body?.phone || "").replace(/\D/g, ""),
    });
  } catch (error) {
    console.error("[3주과정API] 주문 생성 예외:", error);
    return NextResponse.json(
      { success: false, error: "주문을 생성하지 못했습니다." },
      { status: 500 },
    );
  }
}
