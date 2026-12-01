import { NextRequest, NextResponse } from "next/server";
import {
  createRegularClassOrderIds,
  REGULAR_CLASS_AMOUNT,
  REGULAR_CLASS_ORDER_NAME,
  validateRegularClassEnrollment,
} from "@/lib/regular-class-pay";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const validated = validateRegularClassEnrollment({
      name: body?.name,
      phone: body?.phone,
      swimmingExperience: body?.swimmingExperience,
      painAreas: body?.painAreas,
      resolution: body?.resolution,
    });

    if (!validated.ok) {
      console.warn("[정규반결제API] 주문 생성 — 폼 검증 실패:", validated.error);
      return NextResponse.json(
        { success: false, error: validated.error, code: "INVALID_FORM" },
        { status: 400 },
      );
    }

    const clientKey = process.env.TOSS_CLIENT_KEY ?? "";
    if (!clientKey) {
      console.error("[정규반결제API] TOSS_CLIENT_KEY 미설정");
      return NextResponse.json(
        { success: false, error: "결제 서버 설정 오류입니다.", code: "CONFIG" },
        { status: 500 },
      );
    }

    const { tossOrderId, orderNumber } = createRegularClassOrderIds();
    console.log("[정규반결제API] 주문 생성:", {
      tossOrderId,
      orderNumber,
      name: validated.data.name,
      amount: REGULAR_CLASS_AMOUNT,
    });

    return NextResponse.json({
      success: true,
      tossOrderId,
      orderNumber,
      amount: REGULAR_CLASS_AMOUNT,
      orderName: REGULAR_CLASS_ORDER_NAME,
      clientKey,
      customerName: validated.data.name,
      customerPhone: validated.data.phone,
    });
  } catch (error) {
    console.error("[정규반결제API] 주문 생성 예외:", error);
    return NextResponse.json(
      { success: false, error: "주문을 생성하지 못했습니다." },
      { status: 500 },
    );
  }
}
