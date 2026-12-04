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

export type { ThreeWeekApplicationInput };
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
    console.error("[3주과정결제] 라이브 키 차단 — 테스트 키 또는 허용 플래그 필요");
    return {
      ok: false,
      error:
        "3주 과정 결제는 테스트 환경 키가 필요합니다. 라이브 결제는 아직 열리지 않았습니다.",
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

export async function createThreeWeekPendingApplication(
  input: ThreeWeekApplicationInput,
): Promise<
  | {
      ok: true;
      orderNumber: string;
      tossOrderId: string;
      amount: number;
      clientKey: string;
      orderName: string;
    }
  | { ok: false; error: string; code?: string }
> {
  if (!paymentsEnabled()) {
    return {
      ok: false,
      error:
        "3주 과정 사전결제가 아직 열리지 않았습니다. 데이터베이스·시트·테스트 결제 연결 후 오픈됩니다.",
      code: "PAYMENTS_DISABLED",
    };
  }

  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false, error: db.error, code: db.code };

  const toss = getThreeWeekTossConfig();
  if (!toss.ok) return { ok: false, error: toss.error, code: toss.code };

  const validated = validateThreeWeekApplication(input);
  if (!validated.ok) return { ok: false, error: validated.error, code: "INVALID" };

  const { tossOrderId, orderNumber } = createThreeWeekOrderIds();
  const nowIso = new Date().toISOString();

  const { data: app, error } = await db.client
    .from("tw3_applications")
    .insert({
      order_number: orderNumber,
      toss_order_id: tossOrderId,
      coach: validated.data.coach,
      center: validated.data.centerLabel,
      customer_name: validated.data.name,
      customer_phone: validated.data.phone,
      amount: THREE_WEEK_AMOUNT,
      status: "pending_payment",
      privacy_agreed_at: nowIso,
      terms_agreed_at: nowIso,
    })
    .select("id")
    .single();

  if (error || !app?.id) {
    console.error("[3주과정결제] 신청 insert 실패:", error?.message);
    return { ok: false, error: "신청을 저장하지 못했습니다.", code: "DB_INSERT" };
  }

  const slotRows = validated.data.slots.map((s) => ({
    application_id: app.id,
    week1_date: s.week1,
    week2_date: s.week2,
    week3_date: s.week3,
  }));
  const { error: slotError } = await db.client
    .from("tw3_application_slots")
    .insert(slotRows);
  if (slotError) {
    console.error("[3주과정결제] 슬롯 insert 실패:", slotError.message);
    await db.client.from("tw3_applications").delete().eq("id", app.id);
    return { ok: false, error: "일정 저장에 실패했습니다.", code: "DB_SLOT" };
  }

  await logThreeWeekEvent({
    actor: validated.data.phone,
    action: "order_created",
    entityType: "application",
    entityId: app.id,
    detail: { orderNumber, coach: validated.data.coach, slots: slotRows.length },
  });

  console.log("[3주과정결제] 주문 생성:", {
    orderNumber,
    amount: THREE_WEEK_AMOUNT,
    tossMode: toss.mode,
  });

  return {
    ok: true,
    orderNumber,
    tossOrderId,
    amount: THREE_WEEK_AMOUNT,
    clientKey: toss.clientKey,
    orderName: THREE_WEEK_ORDER_NAME,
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
    // 이미 승인된 결제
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
    console.log("[3주과정결제] 이미 처리된 주문:", {
      orderNumber: app.order_number,
      status: app.status,
    });
    return {
      success: true,
      orderNumber: app.order_number,
      amount: app.amount,
      customerName: app.customer_name,
      alreadyConfirmed: true,
      status: app.status,
    };
  }

  if (app.status !== "pending_payment") {
    return {
      success: false,
      error: "결제할 수 없는 주문 상태입니다.",
      code: "BAD_STATUS",
    };
  }

  if (Number(app.amount) !== THREE_WEEK_AMOUNT) {
    return { success: false, error: "결제 금액이 올바르지 않습니다.", code: "AMOUNT" };
  }

  const confirmed = await confirmTossPayment({
    paymentKey,
    tossOrderId,
    amount: THREE_WEEK_AMOUNT,
    secretKey: toss.secretKey,
  });
  if (!confirmed.success) {
    return confirmed;
  }

  const paidAt = new Date();
  const deadline = new Date(paidAt);
  deadline.setDate(deadline.getDate() + THREE_WEEK_REFUND_DAYS);

  const { data: updated, error: updError } = await db.client
    .from("tw3_applications")
    .update({
      status: "paid_waiting",
      payment_key: paymentKey,
      paid_at: paidAt.toISOString(),
      refund_deadline_at: deadline.toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", app.id)
    .eq("status", "pending_payment")
    .select("*")
    .maybeSingle();

  if (updError) {
    console.error("[3주과정결제] 상태 갱신 실패 — Toss는 승인됨:", updError.message);
  }

  const finalApp = updated || {
    ...app,
    status: "paid_waiting",
    order_number: app.order_number,
    amount: app.amount,
    customer_name: app.customer_name,
  };

  await logThreeWeekEvent({
    actor: app.customer_phone,
    action: "payment_confirmed",
    entityType: "application",
    entityId: app.id,
    detail: {
      orderNumber: app.order_number,
      alreadyProcessed: confirmed.alreadyProcessed || false,
    },
  });

  // 시트 동기화는 실패해도 결제 상태 유지
  try {
    await enqueueThreeWeekSheetSync({
      eventType: "payment_paid_waiting",
      applicationId: app.id,
    });
  } catch (e) {
    console.error("[3주과정결제] 시트 큐 등록 실패:", e);
  }

  console.log("[3주과정결제] 결제 완료 · 개설 대기:", {
    orderNumber: finalApp.order_number,
  });

  return {
    success: true,
    orderNumber: finalApp.order_number,
    amount: THREE_WEEK_AMOUNT,
    customerName: finalApp.customer_name,
    alreadyConfirmed: Boolean(confirmed.alreadyProcessed),
    status: "paid_waiting",
  };
}
