import { NextRequest, NextResponse } from "next/server";
import { createFreePreApplication } from "@/lib/three-week/applications";
import { processThreeWeekSheetOutbox } from "@/lib/three-week/sheet-sync";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    console.log("[3주과정API] 무료 사전신청:", {
      coach: body?.coach,
      centerId: body?.centerId,
      slots: Array.isArray(body?.slotWeek1Dates)
        ? body.slotWeek1Dates.length
        : 0,
      flexibility: body?.scheduleFlexibility,
    });

    const result = await createFreePreApplication({
      coach: body?.coach,
      centerId: body?.centerId,
      slotWeek1Dates: body?.slotWeek1Dates,
      scheduleFlexibility: body?.scheduleFlexibility,
      name: body?.name,
      phone: body?.phone,
      privacyAgreed: Boolean(body?.privacyAgreed),
      termsAgreed: Boolean(body?.termsAgreed),
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error, code: result.code },
        { status: 400 },
      );
    }

    try {
      await processThreeWeekSheetOutbox(5);
    } catch (e) {
      console.error("[3주과정API] 신청 후 시트 동기화 실패:", e);
    }

    return NextResponse.json({
      success: true,
      applicationId: result.applicationId,
      orderNumber: result.orderNumber,
      status: result.status,
      amount: result.amount,
      message: "사전 신청 완료 · 개설 검토 중",
    });
  } catch (error) {
    console.error("[3주과정API] 사전신청 예외:", error);
    return NextResponse.json(
      { success: false, error: "신청을 저장하지 못했습니다." },
      { status: 500 },
    );
  }
}
