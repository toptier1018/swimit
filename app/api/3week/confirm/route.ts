import { NextRequest, NextResponse } from "next/server";
import { confirmThreeWeekPayment } from "@/lib/three-week/payments";
import { processThreeWeekSheetOutbox } from "@/lib/three-week/sheet-sync";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const paymentKey =
      typeof body.paymentKey === "string" ? body.paymentKey.trim() : "";
    const tossOrderId =
      typeof body.tossOrderId === "string"
        ? body.tossOrderId.trim()
        : typeof body.orderId === "string"
          ? body.orderId.trim()
          : "";

    console.log("[3주과정API] 결제 승인 요청:", {
      tossOrderId,
      paymentKeyPrefix: paymentKey ? `${paymentKey.slice(0, 10)}…` : "",
    });

    const result = await confirmThreeWeekPayment({ paymentKey, tossOrderId });
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error, code: result.code },
        { status: 400 },
      );
    }

    // 시트 반영 시도(실패해도 결제 성공 응답 유지)
    try {
      await processThreeWeekSheetOutbox(5);
    } catch (e) {
      console.error("[3주과정API] 시트 동기화 예외(결제는 유지):", e);
    }

    return NextResponse.json({
      success: true,
      orderNumber: result.orderNumber,
      amount: result.amount,
      customerName: result.customerName,
      status: result.status,
      alreadyConfirmed: Boolean(result.alreadyConfirmed),
      message: "결제 완료 · 개설 대기",
    });
  } catch (error) {
    console.error("[3주과정API] 결제 승인 예외:", error);
    return NextResponse.json(
      { success: false, error: "결제 승인 중 오류가 발생했습니다." },
      { status: 500 },
    );
  }
}
