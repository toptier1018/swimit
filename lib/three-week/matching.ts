import "server-only";
import {
  THREE_WEEK_CAPACITY,
  THREE_WEEK_MIN_OPEN,
} from "@/lib/three-week/constants";
import { getThreeWeekDb, logThreeWeekEvent } from "@/lib/three-week/db";
import { enqueueThreeWeekSheetSync } from "@/lib/three-week/sheet-sync";

export type MatchBucket = {
  coach: string;
  center: string;
  week1: string;
  week2: string;
  week3: string;
  paidCount: number;
  applications: {
    id: string;
    orderNumber: string;
    name: string;
    phone: string;
    paidAt: string | null;
    refundDeadlineAt: string | null;
  }[];
  canApprovePreview: boolean;
};

export async function listMatchBuckets(): Promise<
  | { ok: true; buckets: MatchBucket[] }
  | { ok: false; error: string; code?: string }
> {
  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false, error: db.error, code: db.code };

  const { data: apps, error } = await db.client
    .from("tw3_applications")
    .select(
      "id,order_number,customer_name,customer_phone,coach,center,paid_at,refund_deadline_at,status,tw3_application_slots(week1_date,week2_date,week3_date)",
    )
    .eq("status", "paid_waiting");

  if (error) {
    return { ok: false, error: error.message, code: "QUERY" };
  }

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
          paidCount: 0,
          applications: [],
          canApprovePreview: false,
        };
        map.set(key, bucket);
      }
      // 한 고객이 여러 슬롯에 있어도 버킷 안에서는 1회만
      if (!bucket.applications.some((a) => a.id === app.id)) {
        bucket.applications.push({
          id: app.id,
          orderNumber: app.order_number,
          name: app.customer_name,
          phone: app.customer_phone,
          paidAt: app.paid_at,
          refundDeadlineAt: app.refund_deadline_at,
        });
        bucket.paidCount = bucket.applications.length;
      }
    }
  }

  const buckets = [...map.values()]
    .map((b) => ({
      ...b,
      canApprovePreview:
        b.paidCount >= THREE_WEEK_MIN_OPEN &&
        b.paidCount <= THREE_WEEK_CAPACITY,
    }))
    .sort((a, b) => b.paidCount - a.paidCount || a.week1.localeCompare(b.week1));

  return { ok: true, buckets };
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
      error: `배정 인원은 ${THREE_WEEK_MIN_OPEN}~${THREE_WEEK_CAPACITY}명이어야 합니다.`,
      code: "ASSIGN_COUNT_INVALID",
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
  console.log("[3주과정승인] 개설 확정:", {
    courseId,
    members: params.applicationIds.length,
    actor: params.actor,
  });

  for (const id of params.applicationIds) {
    await enqueueThreeWeekSheetSync({
      eventType: "course_assigned",
      applicationId: id,
      courseId,
    });
  }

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
    .eq("status", "paid_waiting");

  if (error) return { ok: false as const, error: error.message };

  await logThreeWeekEvent({
    actor: params.actor,
    action: "open_failed",
    detail: { applicationIds: params.applicationIds, reason: params.reason },
  });

  return { ok: true as const };
}
