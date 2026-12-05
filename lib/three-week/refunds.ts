import "server-only";
import { getThreeWeekTossConfig } from "@/lib/three-week/payments";
import { getThreeWeekDb, logThreeWeekEvent } from "@/lib/three-week/db";
import { enqueueThreeWeekSheetSync } from "@/lib/three-week/sheet-sync";

async function cancelTossPayment(params: {
  paymentKey: string;
  idempotencyKey: string;
  secretKey: string;
  reason: string;
}): Promise<
  | { ok: true; result: Record<string, unknown> }
  | { ok: false; error: string; result?: Record<string, unknown> }
> {
  const encoded = Buffer.from(`${params.secretKey}:`).toString("base64");
  const res = await fetch(
    `https://api.tosspayments.com/v1/payments/${encodeURIComponent(params.paymentKey)}/cancel`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${encoded}`,
        "Content-Type": "application/json",
        "Idempotency-Key": params.idempotencyKey,
      },
      body: JSON.stringify({ cancelReason: params.reason }),
    },
  );
  const result = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = String(result.code || "");
    // 이미 취소된 경우 성공으로 간주하되 결과를 기록
    if (code === "ALREADY_CANCELED_PAYMENT") {
      return { ok: true, result };
    }
    return {
      ok: false,
      error: String(result.message || "Toss 취소 실패"),
      result,
    };
  }
  // Toss 실제 상태 확인 — status CANCELLED 등
  const status = String(result.status || "");
  if (status && status !== "CANCELED" && status !== "PARTIAL_CANCELED") {
    // 일부 응답은 cancels 배열만 있을 수 있음
    const cancels = result.cancels;
    if (!Array.isArray(cancels) || cancels.length === 0) {
      return {
        ok: false,
        error: `Toss 취소 상태 미확인: ${status || "unknown"}`,
        result,
      };
    }
  }
  return { ok: true, result };
}

/** 개설실패·마감일/60일 경과 결제건을 refunds 테이블에 생성 (기존 즉시결제 60일 규칙 보존) */
export async function enqueueDueRefunds() {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false as const, error: db.error, code: db.code };

  const nowMs = Date.now();
  const { data: candidates, error } = await db.client
    .from("tw3_applications")
    .select(
      "id,order_number,status,refund_deadline_at,payment_deadline_at,refund_policy,paid_at",
    )
    .in("status", ["paid_waiting", "open_failed", "refund_needed", "refund_failed"]);

  if (error) return { ok: false as const, error: error.message };

  const due = (candidates || []).filter((app: {
    status: string;
    refund_deadline_at: string | null;
    payment_deadline_at: string | null;
    refund_policy: string | null;
    paid_at: string | null;
  }) => {
    if (app.status === "open_failed" || app.status === "refund_needed" || app.status === "refund_failed") {
      return true;
    }
    if (app.status !== "paid_waiting" || !app.paid_at) return false;
    if (app.refund_policy === "legacy_60_days") {
      if (!app.refund_deadline_at) return false;
      return new Date(app.refund_deadline_at).getTime() <= nowMs;
    }
    // payment_deadline 정책
    if (!app.payment_deadline_at) return false;
    return new Date(app.payment_deadline_at).getTime() <= nowMs;
  });

  let created = 0;
  for (const app of due) {
    const reason =
      app.status === "open_failed"
        ? "개설 실패로 전액 환불"
        : app.refund_policy === "legacy_60_days"
          ? "결제일부터 60일 이내 미개설로 전액 환불"
          : "결제 마감일까지 개설 조건 미충족으로 전액 환불";

    const idempotencyKey = `tw3-refund-${app.id}`;
    const { error: upsertError } = await db.client.from("tw3_refunds").upsert(
      {
        application_id: app.id,
        status: "needed",
        reason,
        idempotency_key: idempotencyKey,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "application_id", ignoreDuplicates: true },
    );

    if (!upsertError) {
      created += 1;
      await db.client
        .from("tw3_applications")
        .update({
          status: "refund_needed",
          updated_at: new Date().toISOString(),
        })
        .eq("id", app.id)
        .in("status", ["paid_waiting", "open_failed"]);
    }
  }

  console.log("[3주과정환불] 대상 큐:", { scanned: due.length, created });
  return { ok: true as const, scanned: due.length, created };
}

export async function processRefund(params: {
  applicationId: string;
  actor: string;
  forceRetry?: boolean;
}) {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false as const, error: db.error, code: db.code };

  const toss = getThreeWeekTossConfig();
  if (!toss.ok) return { ok: false as const, error: toss.error, code: toss.code };

  const { data: app } = await db.client
    .from("tw3_applications")
    .select("*")
    .eq("id", params.applicationId)
    .maybeSingle();
  if (!app) return { ok: false as const, error: "신청을 찾을 수 없습니다." };
  if (!app.payment_key) {
    return { ok: false as const, error: "paymentKey가 없어 취소할 수 없습니다." };
  }
  if (app.status === "assigned") {
    return { ok: false as const, error: "이미 개설 배정된 건은 자동 환불 대상이 아닙니다." };
  }
  if (app.status === "refunded") {
    return { ok: true as const, already: true };
  }

  const { data: refund } = await db.client
    .from("tw3_refunds")
    .select("*")
    .eq("application_id", params.applicationId)
    .maybeSingle();

  if (!refund) {
    return { ok: false as const, error: "환불 대기열이 없습니다. 먼저 대상을 생성하세요." };
  }
  if (refund.status === "succeeded") {
    return { ok: true as const, already: true };
  }
  if (refund.status === "processing" && !params.forceRetry) {
    return { ok: false as const, error: "이미 환불 처리 중입니다.", code: "IN_FLIGHT" };
  }

  // processing 잠금
  const { data: locked, error: lockError } = await db.client
    .from("tw3_refunds")
    .update({
      status: "processing",
      attempt_count: Number(refund.attempt_count || 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", refund.id)
    .in("status", params.forceRetry ? ["needed", "failed", "processing"] : ["needed", "failed"])
    .select("*")
    .maybeSingle();

  if (lockError || !locked) {
    return { ok: false as const, error: "환불 잠금 실패(중복 실행 방지)", code: "LOCK" };
  }

  await db.client
    .from("tw3_applications")
    .update({ status: "refund_processing", updated_at: new Date().toISOString() })
    .eq("id", app.id);

  const canceled = await cancelTossPayment({
    paymentKey: app.payment_key,
    idempotencyKey: refund.idempotency_key,
    secretKey: toss.secretKey,
    reason: refund.reason || "3주 과정 전액 환불",
  });

  if (!canceled.ok) {
    await db.client
      .from("tw3_refunds")
      .update({
        status: "failed",
        last_error: canceled.error,
        toss_cancel_result: canceled.result || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", refund.id);
    await db.client
      .from("tw3_applications")
      .update({ status: "refund_failed", updated_at: new Date().toISOString() })
      .eq("id", app.id);
    await logThreeWeekEvent({
      actor: params.actor,
      action: "refund_failed",
      entityType: "application",
      entityId: app.id,
      detail: { error: canceled.error },
    });
    console.error("[3주과정환불] 실패:", canceled.error);
    return { ok: false as const, error: canceled.error, code: "TOSS_CANCEL" };
  }

  await db.client
    .from("tw3_refunds")
    .update({
      status: "succeeded",
      toss_cancel_payment_key: app.payment_key,
      toss_cancel_result: canceled.result,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", refund.id);

  await db.client
    .from("tw3_applications")
    .update({ status: "refunded", updated_at: new Date().toISOString() })
    .eq("id", app.id);

  await logThreeWeekEvent({
    actor: params.actor,
    action: "refund_succeeded",
    entityType: "application",
    entityId: app.id,
  });
  await enqueueThreeWeekSheetSync({
    eventType: "refund_succeeded",
    applicationId: app.id,
  });

  console.log("[3주과정환불] 완료:", app.order_number);
  return { ok: true as const };
}

export async function processDueRefunds(actor = "cron") {
  const queued = await enqueueDueRefunds();
  if (!queued.ok) return queued;

  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false as const, error: db.error };

  const { data: needed } = await db.client
    .from("tw3_refunds")
    .select("application_id")
    .in("status", ["needed", "failed"])
    .order("created_at", { ascending: true })
    .limit(20);

  const results = [];
  for (const row of needed || []) {
    results.push(
      await processRefund({
        applicationId: row.application_id,
        actor,
        forceRetry: true,
      }),
    );
  }
  return { ok: true as const, queued, results };
}
