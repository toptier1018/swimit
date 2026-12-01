import { NextRequest, NextResponse } from "next/server";
import { confirmRegularClassPayment } from "@/lib/regular-class-pay";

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

    console.log("[정규반결제API] 승인 요청:", {
      tossOrderId,
      paymentKeyPrefix: paymentKey ? `${paymentKey.slice(0, 10)}…` : "",
    });

    const result = await confirmRegularClassPayment({
      paymentKey,
      tossOrderId,
      enrollment: {
        name: body?.enrollment?.name ?? body?.name,
        phone: body?.enrollment?.phone ?? body?.phone,
        swimmingExperience:
          body?.enrollment?.swimmingExperience ?? body?.swimmingExperience,
        painAreas: body?.enrollment?.painAreas ?? body?.painAreas,
        resolution: body?.enrollment?.resolution ?? body?.resolution,
        orderNumber: body?.enrollment?.orderNumber ?? body?.orderNumber,
      },
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error, code: result.code },
        { status: result.code === "INVALID_FORM" ? 400 : 400 },
      );
    }

    return NextResponse.json({
      success: true,
      orderNumber: result.orderNumber,
      amount: result.amount,
      customerName: result.customerName,
      alreadyConfirmed: Boolean(result.alreadyConfirmed),
      sheetSkippedDuplicate: Boolean(result.sheetSkippedDuplicate),
    });
  } catch (error) {
    console.error("[정규반결제API] 승인 예외:", error);
    return NextResponse.json(
      { success: false, error: "결제 승인 중 오류가 발생했습니다." },
      { status: 500 },
    );
  }
}
