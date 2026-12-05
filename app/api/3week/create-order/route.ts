import { NextResponse } from "next/server";

/**
 * 기존 즉시결제 주문 API — 무료 사전신청 전환 후 비활성화.
 * 결제는 /api/3week/pay/start (결제 안내 받은 신청건)만 허용.
 */
export async function POST() {
  console.warn("[3주과정API] create-order 차단: 무료 사전신청 흐름으로 전환됨");
  return NextResponse.json(
    {
      success: false,
      error:
        "즉시 결제는 더 이상 지원하지 않습니다. 무료 사전 신청(/3week) 후 일정·대관 확인이 되면 결제 안내를 드립니다.",
      code: "IMMEDIATE_PAY_DISABLED",
    },
    { status: 410 },
  );
}
