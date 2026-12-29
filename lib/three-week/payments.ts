import "server-only";
import {
  THREE_WEEK_AMOUNT,
  THREE_WEEK_ORDER_NAME,
  THREE_WEEK_ORDER_PREFIX,
  THREE_WEEK_REFUND_DAYS,
} from "@/lib/three-week/constants";
import { getThreeWeekDb, logThreeWeekEvent } from "@/lib/three-week/db";
import { enqueueThreeWeekSheetSync } from "@/lib/three-week/sheet-sync";
import {
  isThreeWeekOrderId,
  validateThreeWeekApplication,
  type ThreeWeekApplicationInput,
} from "@/lib/three-week/validate";

import { scheduleError, type ScheduleError } from "@/lib/class-schedule-validation";
import { isTossPaymentAlreadyDone, recordScheduleError } from "@/lib/schedule-error-log";
import { checkThreeWeekPaymentSchedule } from "@/lib/three-week/schedule-options";

export type { ThreeWeekApplicationInput };

/** 결제 안내된 일정이 신청 일정과 같고 지나지 않았는지 확인 */
async function checkInvitedSchedule(client: any, app: any): Promise<ScheduleError | null> {
  if (app.refund_policy === "legacy_60_days" && !app.invited_week1_date) return null;
  const { data: slots, error } = await client
    .from("tw3_application_slots")
    .select("week1_date")
    .eq("application_id", app.id);
  if (error) return scheduleError("SCHEDULE_INVALID_DATE", `3주 일정 조회 실패: ${error.message}`);
  const problem = checkThreeWeekPaymentSchedule({
    week1: app.invited_week1_date,
    week2: app.invited_week2_date,
    week3: app.invited_week3_date,
    slotWeek1Dates: (slots || []).map((s: any) => String(s.week1_date)),
  });
  if (problem) return scheduleError(problem.code, problem.detail);
  console.log("[일정검증] 3주 과정 결제 통과:", { orderNumber: app.order_number, week1: app.invited_week1_date });
  return null;
}
export { validateThreeWeekApplication, isThreeWeekOrderId };

export function createThreeWeekOrderIds() {
  const orderNumber = `${THREE_WEEK_ORDER_PREFIX}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  return { tossOrderId: orderNumber, orderNumber };
}

/** 테스트 키만 기본 허용. 라이브는 명시 플래그 필요 */
export function getThreeWeekTossConfig():
  | { ok: true; clientKey: string; secretKey: string; mode: "test" | "live" }
  | { ok: false; error: string; code: string } {
  const clientKey =
    process.env.THREE_WEEK_TOSS_CLIENT_KEY ||
    process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ||
    process.env.TOSS_CLIENT_KEY ||
    "";
  const secretKey =
    process.env.THREE_WEEK_TOSS_SECRET_KEY || process.env.TOSS_SECRET_KEY || "";

  if (!clientKey || !secretKey) {
    return {
      ok: false,
      error: "결제 키가 설정되지 않았습니다.",
      code: "TOSS_CONFIG",
    };
  }

  const isTest =
    clientKey.startsWith("test_") || secretKey.startsWith("test_");
  const allowLive = process.env.THREE_WEEK_ALLOW_LIVE_PAYMENTS === "true";

  if (!isTest && !allowLive) {
    console.error("[3주과정결제] 라이브 키 차단");
    return {
      ok: false,
      error: "3주 과정 결제는 테스트 환경 키가 필요합니다.",
      code: "LIVE_BLOCKED",
    };
  }

  if (
    (clientKey.startsWith("test_") && !secretKey.startsWith("test_")) ||
    (secretKey.startsWith("test_") && !clientKey.startsWith("test_"))
  ) {
    return {
      ok: false,
      error: "Toss 클라이언트/시크릿 키 환경이 일치하지 않습니다.",
      code: "TOSS_MISMATCH",
    };
  }

  return {
    ok: true,
    clientKey,
    secretKey,
    mode: isTest ? "test" : "live",
  };
}

export function paymentsEnabled(): boolean {
  return process.env.THREE_WEEK_PAYMENTS_ENABLED === "true";
}

/** 결제 안내된 신청건만 Toss 결제 시작 */
export async function startInvitedPayment(applicationId: string): Promise<
  | {
      ok: true;
      orderNumber: string;
      tossOrderId: string;
      amount: number;
      clientKey: string;
      orderName: string;
      customerName: string;
      customerPhone: string;
      paymentDeadlineAt: string | null;
    }
  | { ok: false; error: string; code?: string }
> {
  if (!paymentsEnabled()) {
    return {
      ok: false,
      error: "결제 기능이 아직 열리지 않았습니다.",
      code: "PAYMENTS_DISABLED",
    };
  }
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false, error: db.error, code: db.code };
  const toss = getThreeWeekTossConfig();
  if (!toss.ok) return { ok: false, error: toss.error, code: toss.code };

  const { data: app, error } = await db.client
    .from("tw3_applications")
    .select("*")
    .eq("id", applicationId)
    .maybeSingle();
  if (error || !app) {
    return { ok: false, error: "신청을 찾을 수 없습니다.", code: "NOT_FOUND" };
  }
  if (app.status !== "payment_invited" && app.status !== "pending_payment") {
    return {
      ok: false,
      error: "아직 결제 안내 대상이 아닙니다.",
      code: "NOT_INVITED",
    };
  }
  if (
    app.payment_deadline_at &&
    new Date(app.payment_deadline_at).getTime() < Date.now()
  ) {
    return {
      ok: false,
      error: "결제 마감일이 지났습니다. 운영자에게 문의해 주세요.",
      code: "DEADLINE",
    };
  }
  // 변경 일정 제안이 있으면 고객 재확인 필수
  if (app.proposed_week1_date && !app.proposed_confirmed_at) {
    return {
      ok: false,
      error: "제안된 새 일정의 참여 가능 여부를 먼저 확인해 주세요.",
      code: "PROPOSAL_PENDING",
    };
  }

  const scheduleProblem = await checkInvitedSchedule(db.client, app);
  if (scheduleProblem) {
    await recordScheduleError({ kind: "차단", source: "3주 과정 결제", error: scheduleProblem, orderNumber: app.order_number, classKey: app.center, classDate: app.invited_week1_date });
    return { ok: false, error: scheduleProblem.error, code: scheduleProblem.code };
  }

  let tossOrderId = app.toss_order_id as string | null;
  if (!tossOrderId) {
    tossOrderId = createThreeWeekOrderIds().tossOrderId;
    const { error: updErr } = await db.client
      .from("tw3_applications")
      .update({
        toss_order_id: tossOrderId,
        status: "pending_payment",
        updated_at: new Date().toISOString(),
      })
      .eq("id", app.id)
      .in("status", ["payment_invited", "pending_payment"]);
    if (updErr) {
      return { ok: false, error: "결제 주문 생성에 실패했습니다.", code: "DB" };
    }
  }

  console.log("[3주과정결제] 안내 결제 시작:", {
    applicationId,
    tossOrderId,
    mode: toss.mode,
  });

  return {
    ok: true,
    orderNumber: app.order_number,
    tossOrderId,
    amount: THREE_WEEK_AMOUNT,
    clientKey: toss.clientKey,
    orderName: THREE_WEEK_ORDER_NAME,
    customerName: app.customer_name,
    customerPhone: app.customer_phone,
    paymentDeadlineAt: app.payment_deadline_at || null,
  };
}

async function confirmTossPayment(params: {
  paymentKey: string;
  tossOrderId: string;
  amount: number;
  secretKey: string;
}): Promise<
  | { success: true; alreadyProcessed?: boolean; payment: Record<string, unknown> }
  | { success: false; error: string; code?: string }
> {
  const encoded = Buffer.from(`${params.secretKey}:`).toString("base64");
  const tossRes = await fetch(
    "https://api.tosspayments.com/v1/payments/confirm",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${encoded}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `tw3-confirm-${params.tossOrderId}`,
      },
      body: JSON.stringify({
        paymentKey: params.paymentKey,
        orderId: params.tossOrderId,
        amount: params.amount,
      }),
    },
  );
  const payment = (await tossRes.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!tossRes.ok) {
    const code = String(payment.code || "");
    if (code === "ALREADY_PROCESSED_PAYMENT") {
      return { success: true, alreadyProcessed: true, payment };
    }
    console.error("[3주과정결제] Toss 승인 실패:", payment);
    return {
      success: false,
      error: String(payment.message || "결제 승인에 실패했습니다."),
      code,
    };
  }
  return { success: true, payment };
}

export async function confirmThreeWeekPayment(params: {
  paymentKey: string;
  tossOrderId: string;
}): Promise<
  | {
      success: true;
      orderNumber: string;
      amount: number;
      customerName: string;
      alreadyConfirmed?: boolean;
      status: string;
    }
  | { success: false; error: string; code?: string }
> {
  const paymentKey = String(params.paymentKey || "").trim();
  const tossOrderId = String(params.tossOrderId || "").trim();
  if (!paymentKey || !tossOrderId || !isThreeWeekOrderId(tossOrderId)) {
    return { success: false, error: "결제 정보가 올바르지 않습니다.", code: "INVALID" };
  }

  const db = getThreeWeekDb();
  if (!db.ok) return { success: false, error: db.error, code: db.code };
  const toss = getThreeWeekTossConfig();
  if (!toss.ok) return { success: false, error: toss.error, code: toss.code };

  const { data: app, error } = await db.client
    .from("tw3_applications")
    .select("*")
    .eq("toss_order_id", tossOrderId)
    .maybeSingle();
  if (error || !app) {
    return { success: false, error: "주문을 찾을 수 없습니다.", code: "NOT_FOUND" };
  }

  if (
    app.status === "paid_waiting" ||
    app.status === "assigned" ||
    app.status === "refunded"
  ) {
    return {
      success: true,
      orderNumber: app.order_number,
      amount: app.amount,
      customerName: app.customer_name,
      alreadyConfirmed: true,
      status: app.status,
    };
  }

  if (!["pending_payment", "payment_invited"].includes(app.status)) {
    return {
      success: false,
      error: "결제할 수 없는 주문 상태입니다.",
      code: "BAD_STATUS",
    };
  }

  const scheduleProblem = await checkInvitedSchedule(db.client, app);
  if (scheduleProblem) {
    const alreadyPaid = await isTossPaymentAlreadyDone(paymentKey, tossOrderId, toss.secretKey);
    await recordScheduleError({ kind: alreadyPaid ? "결제후오류" : "차단", source: "3주 과정 결제 승인", error: scheduleProblem, orderNumber: app.order_number, classKey: app.center, classDate: app.invited_week1_date });
    if (!alreadyPaid) return { success: false, error: scheduleProblem.error, code: scheduleProblem.code };
  }

  const confirmed = await confirmTossPayment({
    paymentKey,
    tossOrderId,
    amount: THREE_WEEK_AMOUNT,
    secretKey: toss.secretKey,
  });
  if (!confirmed.success) return confirmed;

  const paidAt = new Date();
  // 기존 즉시결제(legacy)만 60일. 신규 결제안내는 마감일 정책.
  const isLegacy = app.refund_policy === "legacy_60_days";
  const deadline = isLegacy
    ? (() => {
        const d = new Date(paidAt);
        d.setDate(d.getDate() + THREE_WEEK_REFUND_DAYS);
        return d.toISOString();
      })()
    : app.payment_deadline_at || null;

  const { data: updated, error: updError } = await db.client
    .from("tw3_applications")
    .update({
      status: "paid_waiting",
      payment_key: paymentKey,
      paid_at: paidAt.toISOString(),
      refund_deadline_at: deadline,
      refund_policy: isLegacy ? "legacy_60_days" : "payment_deadline",
      updated_at: new Date().toISOString(),
    })
    .eq("id", app.id)
    .in("status", ["pending_payment", "payment_invited"])
    .select("*")
    .maybeSingle();

  if (updError) {
    console.error("[3주과정결제] 상태 갱신 실패 — Toss는 승인됨:", updError.message);
  }

  const finalApp = updated || app;
  await logThreeWeekEvent({
    actor: app.customer_phone,
    action: "payment_confirmed",
    entityType: "application",
    entityId: app.id,
    detail: { orderNumber: app.order_number },
  });
  try {
    await enqueueThreeWeekSheetSync({
      eventType: "payment_paid_waiting",
      applicationId: app.id,
    });
  } catch (e) {
    console.error("[3주과정결제] 시트 큐 실패:", e);
  }

  console.log("[3주과정결제] 결제 완료 · 개설 대기:", finalApp.order_number);
  return {
    success: true,
    orderNumber: finalApp.order_number,
    amount: THREE_WEEK_AMOUNT,
    customerName: finalApp.customer_name,
    alreadyConfirmed: Boolean(confirmed.alreadyProcessed),
    status: "paid_waiting",
  };
}
