/**
 * 4주 정규반 결제 (/regular-pay)
 * - 결제 페이지에서 바로 등록 · 금액 고정 390,000원 · 기간 제한 없음
 * - 결제 승인 후 「스윔잇 수강자」시트 + 「4주 과정 신청자」탭에 업로드
 */
import "server-only";
import {
  appendRowToGoogleSheet,
  getSheetOrderNumbers,
  updateCardPaymentSheetStatusByOrderNumber,
} from "@/lib/google-sheets";
import { formatNotionDateForSheet } from "@/lib/notion-sheet-sync";
import { upsertRegularClassApplicantRow } from "@/lib/regular-class-applicant-sheet";

export const REGULAR_CLASS_AMOUNT = 390_000;
export const REGULAR_CLASS_ORDER_NAME = "스윔잇 4주 정규반";
export const REGULAR_CLASS_SHEET_LABEL = "4주 정규반";
export const REGULAR_CLASS_REGION = "4주 정규반";

export const REGULAR_SWIMMING_EXPERIENCE_OPTIONS = [
  "3개월 미만",
  "6개월~1년",
  "1년~3년",
  "3년 이상",
] as const;

export const REGULAR_PAIN_AREA_OPTIONS = [
  "어깨",
  "허리",
  "무릎",
  "목",
  "없음",
] as const;

export type RegularClassEnrollment = {
  name: string;
  phone: string;
  swimmingExperience: string;
  painAreas: string[];
  resolution: string;
  orderNumber?: string;
};

function normalizePhoneDigits(value: string): string {
  return String(value || "").replace(/\D/g, "");
}

function formatPhoneForSheet(digits: string): string {
  const d = normalizePhoneDigits(digits);
  if (d.length === 11) {
    return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  }
  return d;
}

export function validateRegularClassEnrollment(
  input: Partial<RegularClassEnrollment> | null | undefined,
):
  | { ok: true; data: RegularClassEnrollment }
  | { ok: false; error: string } {
  const name = String(input?.name || "").trim();
  const phoneDigits = normalizePhoneDigits(String(input?.phone || ""));
  const swimmingExperience = String(input?.swimmingExperience || "").trim();
  const resolution = String(input?.resolution || "").trim();
  const painAreas = Array.isArray(input?.painAreas)
    ? input!.painAreas.map((v) => String(v || "").trim()).filter(Boolean)
    : [];

  if (!name || name.length < 2) {
    return { ok: false, error: "성함을 입력해 주세요." };
  }
  if (phoneDigits.length < 10 || phoneDigits.length > 11) {
    return { ok: false, error: "휴대폰 번호를 정확히 입력해 주세요." };
  }
  if (
    !REGULAR_SWIMMING_EXPERIENCE_OPTIONS.includes(
      swimmingExperience as (typeof REGULAR_SWIMMING_EXPERIENCE_OPTIONS)[number],
    )
  ) {
    return { ok: false, error: "수영 경력을 선택해 주세요." };
  }
  if (painAreas.length === 0) {
    return { ok: false, error: "통증 부위를 선택해 주세요." };
  }
  const invalidPain = painAreas.some(
    (area) =>
      !REGULAR_PAIN_AREA_OPTIONS.includes(
        area as (typeof REGULAR_PAIN_AREA_OPTIONS)[number],
      ),
  );
  if (invalidPain) {
    return { ok: false, error: "통증 부위 선택이 올바르지 않습니다." };
  }
  if (!resolution || resolution.length < 2) {
    return { ok: false, error: "나의 각오를 입력해 주세요." };
  }

  return {
    ok: true,
    data: {
      name,
      phone: phoneDigits,
      swimmingExperience,
      painAreas,
      resolution,
      orderNumber: String(input?.orderNumber || "").trim() || undefined,
    },
  };
}

/** 시트 신청번호 = 토스 orderId = 화면 주문번호 (동일 WC-REG-…) */
export function createRegularClassOrderIds() {
  const orderNumber = `WC-REG-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  return { tossOrderId: orderNumber, orderNumber };
}

export function isRegularClassOrderId(orderId: string): boolean {
  return /^WC-REG-\d+-\d+$/.test(String(orderId || "").trim());
}

async function confirmTossPayment(params: {
  paymentKey: string;
  tossOrderId: string;
  amount: number;
}): Promise<
  | { success: true; alreadyProcessed?: boolean; payment: Record<string, unknown> }
  | { success: false; error: string; code?: string }
> {
  const secretKey = process.env.TOSS_SECRET_KEY;
  if (!secretKey) {
    console.error("[정규반결제] TOSS_SECRET_KEY 미설정");
    return { success: false, error: "결제 서버 설정 오류입니다.", code: "CONFIG" };
  }

  const encoded = Buffer.from(`${secretKey}:`).toString("base64");
  const tossRes = await fetch(
    "https://api.tosspayments.com/v1/payments/confirm",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${encoded}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `regular-${params.tossOrderId}`,
      },
      body: JSON.stringify({
        paymentKey: params.paymentKey,
        orderId: params.tossOrderId,
        amount: params.amount,
      }),
    },
  );
  const tossData = (await tossRes.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;

  if (!tossRes.ok) {
    const code = String(tossData?.code || "");
    const message = String(tossData?.message || "결제 승인에 실패했습니다.");
    console.error("[정규반결제] 토스 승인 실패:", {
      code,
      message,
      tossOrderId: params.tossOrderId,
    });

    if (
      code === "ALREADY_PROCESSED_PAYMENT" ||
      message.includes("이미 처리")
    ) {
      const lookup = await fetch(
        `https://api.tosspayments.com/v1/payments/${encodeURIComponent(params.paymentKey)}`,
        { headers: { Authorization: `Basic ${encoded}` } },
      );
      const looked = (await lookup.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (
        lookup.ok &&
        looked &&
        String(looked.status) === "DONE" &&
        String(looked.orderId) === params.tossOrderId &&
        Number(looked.totalAmount) === params.amount
      ) {
        console.log("[정규반결제] 이미 승인된 결제 — 멱등 통과:", params.tossOrderId);
        return { success: true, alreadyProcessed: true, payment: looked };
      }
    }

    return {
      success: false,
      error: message,
      code: code || "TOSS_CONFIRM_FAILED",
    };
  }

  if (String(tossData?.orderId) !== params.tossOrderId) {
    console.error("[정규반결제] 승인 응답 orderId 불일치:", {
      expected: params.tossOrderId,
      got: tossData?.orderId,
    });
    return {
      success: false,
      error: "결제 주문 정보가 일치하지 않습니다.",
      code: "ORDER_MISMATCH",
    };
  }

  return {
    success: true,
    payment: tossData || {},
  };
}

export async function confirmRegularClassPayment(input: {
  paymentKey: string;
  tossOrderId: string;
  enrollment: Partial<RegularClassEnrollment>;
}): Promise<
  | {
      success: true;
      orderNumber: string;
      amount: number;
      customerName: string;
      alreadyConfirmed?: boolean;
      sheetSkippedDuplicate?: boolean;
    }
  | { success: false; error: string; code?: string }
> {
  const paymentKey = String(input.paymentKey || "").trim();
  const tossOrderId = String(input.tossOrderId || "").trim();

  console.log("[정규반결제] 승인·등록 시작:", {
    tossOrderId,
    paymentKeyPrefix: paymentKey ? `${paymentKey.slice(0, 10)}…` : "",
  });

  if (!paymentKey || !isRegularClassOrderId(tossOrderId)) {
    return {
      success: false,
      error: "결제 정보가 올바르지 않습니다.",
      code: "BAD_REQUEST",
    };
  }

  const validated = validateRegularClassEnrollment(input.enrollment);
  if (!validated.ok) {
    return { success: false, error: validated.error, code: "INVALID_FORM" };
  }

  // 시트 신청번호 = 토스 orderId (WC-REG-…)
  const orderNumber = tossOrderId;
  if (
    validated.data.orderNumber &&
    validated.data.orderNumber !== orderNumber
  ) {
    console.warn("[정규반결제] enrollment 주문번호 불일치 — 토스 orderId 사용:", {
      enrollmentOrder: validated.data.orderNumber,
      tossOrderId,
    });
  }

  const confirm = await confirmTossPayment({
    paymentKey,
    tossOrderId,
    amount: REGULAR_CLASS_AMOUNT,
  });
  if (!confirm.success) {
    return confirm;
  }

  const existing = await getSheetOrderNumbers();
  if (existing.success && existing.orderNumbers.has(orderNumber)) {
    console.log("[정규반결제] 시트에 이미 있음 — 중복 스킵:", orderNumber);
    return {
      success: true,
      orderNumber,
      amount: REGULAR_CLASS_AMOUNT,
      customerName: validated.data.name,
      alreadyConfirmed: true,
      sheetSkippedDuplicate: true,
    };
  }

  const receivedAt = formatNotionDateForSheet(new Date().toISOString());
  const append = await appendRowToGoogleSheet({
    접수일시: receivedAt,
    신청번호: orderNumber,
    이름: validated.data.name,
    전화번호: formatPhoneForSheet(validated.data.phone),
    이메일: "",
    성별: "",
    거주지역: "",
    수영경력: validated.data.swimmingExperience,
    통증부위: validated.data.painAreas.join(", "),
    해결문제: validated.data.resolution,
    클래스: REGULAR_CLASS_SHEET_LABEL,
    회차: "",
    레인: "미배정",
    날짜: "",
    특강지역: REGULAR_CLASS_REGION,
    예약상태: "결제완료",
    링크: `regular-pay:${orderNumber}`,
    유입경로: "regular-pay",
    source: "regular-pay",
  });

  if (!append.success) {
    console.error("[정규반결제] 시트 저장 실패:", append.error);
    return {
      success: false,
      error:
        "결제는 완료됐지만 수강 등록 저장에 실패했습니다. 고객센터에 주문번호를 알려 주세요.",
      code: "SHEET_APPEND_FAILED",
    };
  }

  const statusUpdate = await updateCardPaymentSheetStatusByOrderNumber({
    orderNumber,
    reservationStatus: "결제완료",
    confirmedStatus: "예약확정",
    paymentStatus: "입금완료",
  });
  if (!statusUpdate.success) {
    console.warn("[정규반결제] 시트 상태 갱신 실패(행은 저장됨):", {
      orderNumber,
      error: statusUpdate.error,
    });
  }

  const applicantSheet = await upsertRegularClassApplicantRow({
    receivedAt,
    orderNumber,
    name: validated.data.name,
    phone: validated.data.phone,
    swimmingExperience: validated.data.swimmingExperience,
    painAreas: validated.data.painAreas.join(", "),
    resolution: validated.data.resolution,
    amount: REGULAR_CLASS_AMOUNT,
    reservationStatus: "결제완료",
    confirmedStatus: "예약확정",
    paymentStatus: "입금완료",
    note: REGULAR_CLASS_ORDER_NAME,
  });
  if (!applicantSheet.success) {
    // 전용 탭 실패해도 결제·운영시트는 이미 성공이므로 경고만
    console.warn("[정규반결제] 4주 과정 신청자 탭 저장 실패:", {
      orderNumber,
      error: applicantSheet.error,
    });
  } else {
    console.log("[정규반결제] 4주 과정 신청자 탭 저장:", {
      orderNumber,
      action: applicantSheet.action,
    });
  }

  console.log("[정규반결제] 승인·등록 완료:", {
    tossOrderId,
    orderNumber,
    name: validated.data.name,
    amount: REGULAR_CLASS_AMOUNT,
  });

  return {
    success: true,
    orderNumber,
    amount: REGULAR_CLASS_AMOUNT,
    customerName: validated.data.name,
    alreadyConfirmed: Boolean(confirm.alreadyProcessed),
  };
}
