import "server-only";
import {
  THREE_WEEK_CAPACITY,
  THREE_WEEK_MIN_OPEN,
  THREE_WEEK_SESSION_TIME,
} from "@/lib/three-week/constants";
import { getThreeWeekDb, logThreeWeekEvent } from "@/lib/three-week/db";
import { enqueueThreeWeekSheetSync } from "@/lib/three-week/sheet-sync";
import { isValidSlotTriplet } from "@/lib/three-week/schedule-options";

export type MatchBucket = {
  coach: string;
  center: string;
  week1: string;
  week2: string;
  week3: string;
  applicantCount: number;
  paidCount: number;
  canReview: boolean;
  canApprovePreview: boolean;
  applications: {
    id: string;
    orderNumber: string;
    name: string;
    phone: string;
    status: string;
    flexibility: string | null;
    paidAt: string | null;
    paymentDeadlineAt: string | null;
    refundDeadlineAt: string | null;
    proposedWeek1: string | null;
    proposedConfirmedAt: string | null;
  }[];
};

function addDaysIso(week1: string, days: number): string {
  const d1 = new Date(`${week1}T00:00:00`);
  const d2 = new Date(d1);
  d2.setDate(d2.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d2.getFullYear()}-${pad(d2.getMonth() + 1)}-${pad(d2.getDate())}`;
}

const ACTIVE_APPLICANT = new Set([
  "pre_applied",
  "under_review",
  "payment_invited",
  "pending_payment",
  "paid_waiting",
]);

export async function listMatchBuckets(): Promise<
  | { ok: true; buckets: MatchBucket[] }
  | { ok: false; error: string; code?: string }
> {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false, error: db.error, code: db.code };

  const { data: apps, error } = await db.client
    .from("tw3_applications")
    .select(
      "id,order_number,customer_name,customer_phone,coach,center,paid_at,payment_deadline_at,refund_deadline_at,status,schedule_flexibility,proposed_week1_date,proposed_confirmed_at,tw3_application_slots(week1_date,week2_date,week3_date)",
    )
    .in("status", [...ACTIVE_APPLICANT]);

  if (error) return { ok: false, error: error.message, code: "QUERY" };

  const map = new Map<string, MatchBucket>();

  for (const app of apps || []) {
    const slots = (app as any).tw3_application_slots || [];
    for (const slot of slots) {
      const key = `${app.coach}|${app.center}|${slot.week1_date}`;
      let bucket = map.get(key);
      if (!bucket) {
        bucket = {
          coach: app.coach,
          center: app.center,
          week1: slot.week1_date,
          week2: slot.week2_date,
          week3: slot.week3_date,
          applicantCount: 0,
          paidCount: 0,
          canReview: false,
          canApprovePreview: false,
          applications: [],
        };
        map.set(key, bucket);
      }
      if (!bucket.applications.some((a) => a.id === app.id)) {
        bucket.applications.push({
          id: app.id,
          orderNumber: app.order_number,
          name: app.customer_name,
          phone: app.customer_phone,
          status: app.status,
          flexibility: app.schedule_flexibility,
          paidAt: app.paid_at,
          paymentDeadlineAt: app.payment_deadline_at,
          refundDeadlineAt: app.refund_deadline_at,
          proposedWeek1: app.proposed_week1_date,
          proposedConfirmedAt: app.proposed_confirmed_at,
        });
      }
    }
  }

  const buckets = [...map.values()]
    .map((b) => {
      const applicantCount = b.applications.length;
      const paidCount = b.applications.filter(
        (a) => a.status === "paid_waiting" || a.status === "assigned",
      ).length;
      return {
        ...b,
        applicantCount,
        paidCount,
        canReview: applicantCount >= THREE_WEEK_MIN_OPEN,
        canApprovePreview:
          paidCount >= THREE_WEEK_MIN_OPEN && paidCount <= THREE_WEEK_CAPACITY,
      };
    })
    .sort(
      (a, b) =>
        b.paidCount - a.paidCount ||
        b.applicantCount - a.applicantCount ||
        a.week1.localeCompare(b.week1),
    );

  return { ok: true, buckets };
}

/** 운영자: 선택 일정으로 결제 안내 (고객이 선택한 슬롯이어야 함) */
export async function invitePayment(params: {
  applicationIds: string[];
  week1: string;
  paymentDeadlineAt: string;
  actor: string;
}) {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false as const, error: db.error, code: db.code };

  const week2 = addDaysIso(params.week1, 7);
  const week3 = addDaysIso(params.week1, 14);
  if (!isValidSlotTriplet(params.week1, week2, week3)) {
    return { ok: false as const, error: "유효하지 않은 3주 일정입니다." };
  }
  const deadline = new Date(params.paymentDeadlineAt);
  if (Number.isNaN(deadline.getTime()) || deadline.getTime() <= Date.now()) {
    return { ok: false as const, error: "결제 마감일을 올바르게 설정해 주세요." };
  }

  let invited = 0;
  for (const id of params.applicationIds) {
    const { data: app } = await db.client
      .from("tw3_applications")
      .select("id,status")
      .eq("id", id)
      .maybeSingle();
    if (!app) continue;
    if (!["pre_applied", "under_review", "payment_invited"].includes(app.status)) {
      continue;
    }

    const { data: slot } = await db.client
      .from("tw3_application_slots")
      .select("id")
      .eq("application_id", id)
      .eq("week1_date", params.week1)
      .maybeSingle();
    if (!slot) {
      // 선택하지 않은 일정은 결제 안내 금지 — 먼저 제안/재확인 필요
      continue;
    }

    const { error } = await db.client
      .from("tw3_applications")
      .update({
        status: "payment_invited",
        payment_invited_at: new Date().toISOString(),
        payment_deadline_at: deadline.toISOString(),
        invited_week1_date: params.week1,
        invited_week2_date: week2,
        invited_week3_date: week3,
        proposed_week1_date: null,
        proposed_week2_date: null,
        proposed_week3_date: null,
        proposed_confirmed_at: null,
        proposed_rejected_at: null,
        refund_policy: "payment_deadline",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (!error) {
      invited += 1;
      await enqueueThreeWeekSheetSync({
        eventType: "payment_invited",
        applicationId: id,
      });
    }
  }

  await logThreeWeekEvent({
    actor: params.actor,
    action: "payment_invited",
    detail: {
      week1: params.week1,
      deadline: deadline.toISOString(),
      invited,
      applicationIds: params.applicationIds,
      session: THREE_WEEK_SESSION_TIME,
    },
  });

  console.log("[3주과정관리] 결제 안내:", { invited, week1: params.week1 });
  return { ok: true as const, invited, week1: params.week1, week2, week3 };
}

/** 운영자: 고객이 선택하지 않은 다른 3주 일정 제안 (자동 배정 금지) */
export async function proposeAlternateSchedule(params: {
  applicationIds: string[];
  week1: string;
  actor: string;
}) {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false as const, error: db.error };

  const week2 = addDaysIso(params.week1, 7);
  const week3 = addDaysIso(params.week1, 14);
  if (!isValidSlotTriplet(params.week1, week2, week3)) {
    return { ok: false as const, error: "유효하지 않은 3주 일정입니다." };
  }

  let proposed = 0;
  for (const id of params.applicationIds) {
    const { data: app } = await db.client
      .from("tw3_applications")
      .select("id,status,schedule_flexibility")
      .eq("id", id)
      .maybeSingle();
    if (!app) continue;
    if (app.schedule_flexibility !== "other_ok") continue;
    if (!["pre_applied", "under_review", "payment_invited"].includes(app.status)) {
      continue;
    }

    const { error } = await db.client
      .from("tw3_applications")
      .update({
        status: "under_review",
        proposed_week1_date: params.week1,
        proposed_week2_date: week2,
        proposed_week3_date: week3,
        proposed_confirmed_at: null,
        proposed_rejected_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (!error) {
      proposed += 1;
      await enqueueThreeWeekSheetSync({
        eventType: "schedule_proposed",
        applicationId: id,
      });
    }
  }

  await logThreeWeekEvent({
    actor: params.actor,
    action: "schedule_proposed",
    detail: { week1: params.week1, proposed, applicationIds: params.applicationIds },
  });
  return { ok: true as const, proposed, week1: params.week1, week2, week3 };
}

/** 고객: 제안 일정 전체 참여 가능 재확인 */
export async function respondProposedSchedule(params: {
  applicationId: string;
  phone: string;
  accept: boolean;
}) {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false as const, error: db.error };

  const phone = String(params.phone || "").replace(/\D/g, "");
  const { data: app } = await db.client
    .from("tw3_applications")
    .select("*")
    .eq("id", params.applicationId)
    .maybeSingle();
  if (!app || String(app.customer_phone) !== phone) {
    return { ok: false as const, error: "신청을 찾을 수 없습니다." };
  }
  if (!app.proposed_week1_date) {
    return { ok: false as const, error: "확인할 제안 일정이 없습니다." };
  }

  if (!params.accept) {
    await db.client
      .from("tw3_applications")
      .update({
        proposed_rejected_at: new Date().toISOString(),
        proposed_week1_date: null,
        proposed_week2_date: null,
        proposed_week3_date: null,
        status: "pre_applied",
        updated_at: new Date().toISOString(),
      })
      .eq("id", app.id);
    return { ok: true as const, accepted: false };
  }

  // 제안 일정을 고객 선택 슬롯에 추가한 뒤, 결제 안내는 운영자가 별도 실행
  await db.client.from("tw3_application_slots").upsert(
    {
      application_id: app.id,
      week1_date: app.proposed_week1_date,
      week2_date: app.proposed_week2_date,
      week3_date: app.proposed_week3_date,
    },
    { onConflict: "application_id,week1_date" },
  );

  await db.client
    .from("tw3_applications")
    .update({
      proposed_confirmed_at: new Date().toISOString(),
      invited_week1_date: app.proposed_week1_date,
      invited_week2_date: app.proposed_week2_date,
      invited_week3_date: app.proposed_week3_date,
      status: "under_review",
      updated_at: new Date().toISOString(),
    })
    .eq("id", app.id);

  await logThreeWeekEvent({
    actor: phone,
    action: "proposal_accepted",
    entityType: "application",
    entityId: app.id,
    detail: { week1: app.proposed_week1_date },
  });

  return {
    ok: true as const,
    accepted: true,
    week1: app.proposed_week1_date,
    week2: app.proposed_week2_date,
    week3: app.proposed_week3_date,
  };
}

export async function approveCourse(params: {
  coach: string;
  center: string;
  week1: string;
  applicationIds: string[];
  coachConfirmed: boolean;
  venueWeek1Confirmed: boolean;
  venueWeek2Confirmed: boolean;
  venueWeek3Confirmed: boolean;
  actor: string;
}): Promise<{ ok: true; courseId: string } | { ok: false; error: string; code?: string }> {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false, error: db.error, code: db.code };

  if (
    !params.coachConfirmed ||
    !params.venueWeek1Confirmed ||
    !params.venueWeek2Confirmed ||
    !params.venueWeek3Confirmed
  ) {
    return {
      ok: false,
      error: "코치 가능 여부와 1·2·3주차 대관 확인이 모두 필요합니다.",
      code: "CONFIRMATIONS_INCOMPLETE",
    };
  }

  if (
    params.applicationIds.length < THREE_WEEK_MIN_OPEN ||
    params.applicationIds.length > THREE_WEEK_CAPACITY
  ) {
    return {
      ok: false,
      error: `배정 인원은 실제 결제자 ${THREE_WEEK_MIN_OPEN}~${THREE_WEEK_CAPACITY}명이어야 합니다.`,
      code: "ASSIGN_COUNT_INVALID",
    };
  }

  // 결제 완료자만 승인 가능
  const { data: paidRows, error: paidErr } = await db.client
    .from("tw3_applications")
    .select("id,status")
    .in("id", params.applicationIds);
  if (paidErr) return { ok: false, error: paidErr.message };
  const allPaid = (paidRows || []).every(
    (r: { status: string }) => r.status === "paid_waiting",
  );
  if (!allPaid || (paidRows || []).length !== params.applicationIds.length) {
    return {
      ok: false,
      error: "개설 확정은 실제 결제 완료(개설 대기) 상태인 고객만 가능합니다.",
      code: "NOT_PAID",
    };
  }

  const { data, error } = await db.client.rpc("tw3_approve_course", {
    p_coach: params.coach,
    p_center: params.center,
    p_week1: params.week1,
    p_application_ids: params.applicationIds,
    p_coach_confirmed: params.coachConfirmed,
    p_venue_w1: params.venueWeek1Confirmed,
    p_venue_w2: params.venueWeek2Confirmed,
    p_venue_w3: params.venueWeek3Confirmed,
    p_actor: params.actor,
  });

  if (error) {
    console.error("[3주과정승인] RPC 실패:", error.message);
    return { ok: false, error: error.message, code: "RPC" };
  }

  const courseId = String((data as any)?.courseId || "");
  for (const id of params.applicationIds) {
    await enqueueThreeWeekSheetSync({
      eventType: "course_assigned",
      applicationId: id,
      courseId,
    });
  }
  console.log("[3주과정승인] 개설 확정:", {
    courseId,
    members: params.applicationIds.length,
  });
  return { ok: true, courseId };
}

export async function markOpenFailed(params: {
  applicationIds: string[];
  reason: string;
  actor: string;
}) {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false as const, error: db.error };

  const { error } = await db.client
    .from("tw3_applications")
    .update({
      status: "open_failed",
      updated_at: new Date().toISOString(),
    })
    .in("id", params.applicationIds)
    .in("status", ["paid_waiting", "payment_invited", "pending_payment"]);

  if (error) return { ok: false as const, error: error.message };

  await logThreeWeekEvent({
    actor: params.actor,
    action: "open_failed",
    detail: { applicationIds: params.applicationIds, reason: params.reason },
  });
  return { ok: true as const };
}
