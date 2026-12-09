import "server-only";
import { THREE_WEEK_AMOUNT, THREE_WEEK_ORDER_PREFIX } from "@/lib/three-week/constants";
import { getThreeWeekDb, logThreeWeekEvent } from "@/lib/three-week/db";
import {
  formatThreeWeekSlotsForSheet,
  upsertThreeWeekPrebookRow,
} from "@/lib/three-week/prebook-applicant-sheet";
import { enqueueThreeWeekSheetSync } from "@/lib/three-week/sheet-sync";
import {
  validateThreeWeekApplication,
  type ThreeWeekApplicationInput,
} from "@/lib/three-week/validate";
import { formatNotionDateForSheet } from "@/lib/notion-sheet-sync";

export function createThreeWeekAppOrderNumber() {
  return `${THREE_WEEK_ORDER_PREFIX}-APP-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export function applicationsEnabled(): boolean {
  // 무료 신청은 DB만 있으면 열림 (결제는 별도)
  return process.env.THREE_WEEK_APPLICATIONS_ENABLED !== "false";
}

export async function createFreePreApplication(
  input: ThreeWeekApplicationInput,
): Promise<
  | {
      ok: true;
      applicationId: string;
      orderNumber: string;
      status: "pre_applied";
      amount: number;
    }
  | { ok: false; error: string; code?: string }
> {
  if (!applicationsEnabled()) {
    return {
      ok: false,
      error: "사전 신청이 잠시 중단되었습니다.",
      code: "APPLICATIONS_DISABLED",
    };
  }

  const db = getThreeWeekDb();
  if (!db.ok) return { ok: false, error: db.error, code: db.code };

  const validated = validateThreeWeekApplication(input);
  if (!validated.ok) return { ok: false, error: validated.error, code: "INVALID" };

  const orderNumber = createThreeWeekAppOrderNumber();
  const nowIso = new Date().toISOString();

  const { data: app, error } = await db.client
    .from("tw3_applications")
    .insert({
      order_number: orderNumber,
      toss_order_id: null,
      coach: validated.data.coach,
      center: validated.data.centerLabel,
      customer_name: validated.data.name,
      customer_phone: validated.data.phone,
      amount: THREE_WEEK_AMOUNT,
      status: "pre_applied",
      schedule_flexibility: validated.data.scheduleFlexibility,
      refund_policy: "payment_deadline",
      privacy_agreed_at: nowIso,
      terms_agreed_at: nowIso,
    })
    .select("id")
    .single();

  if (error || !app?.id) {
    console.error("[3주과정신청] insert 실패:", error?.message);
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
    console.error("[3주과정신청] 슬롯 실패:", slotError.message);
    await db.client.from("tw3_applications").delete().eq("id", app.id);
    return { ok: false, error: "일정 저장에 실패했습니다.", code: "DB_SLOT" };
  }

  await logThreeWeekEvent({
    actor: validated.data.phone,
    action: "pre_applied",
    entityType: "application",
    entityId: app.id,
    detail: {
      orderNumber,
      coach: validated.data.coach,
      center: validated.data.centerLabel,
      slots: slotRows.length,
      flexibility: validated.data.scheduleFlexibility,
    },
  });

  try {
    await enqueueThreeWeekSheetSync({
      eventType: "pre_applied",
      applicationId: app.id,
    });
  } catch (e) {
    console.error("[3주과정신청] 시트 큐 실패:", e);
  }

  // 메인 스프레드시트 「정규 과정 사전 예약자」탭에도 바로 기록
  try {
    const prebook = await upsertThreeWeekPrebookRow({
      receivedAt: formatNotionDateForSheet(nowIso),
      orderNumber,
      name: validated.data.name,
      phone: validated.data.phone,
      coach: validated.data.coach,
      center: validated.data.centerLabel,
      slotsText: formatThreeWeekSlotsForSheet(validated.data.slots),
      flexibility: validated.data.scheduleFlexibility,
      status: "사전신청완료·개설검토중",
      amount: THREE_WEEK_AMOUNT,
      note: " /3week 무료 사전신청",
    });
    if (!prebook.success) {
      console.warn("[3주과정신청] 정규 과정 사전 예약자 탭 저장 실패:", {
        orderNumber,
        error: prebook.error,
      });
    } else {
      console.log("[3주과정신청] 정규 과정 사전 예약자 탭 저장:", {
        orderNumber,
        action: prebook.action,
      });
    }
  } catch (e) {
    console.error("[3주과정신청] 정규 과정 사전 예약자 탭 예외:", e);
  }

  console.log("[3주과정신청] 무료 사전신청 완료:", {
    orderNumber,
    applicationId: app.id,
  });

  return {
    ok: true,
    applicationId: app.id,
    orderNumber,
    status: "pre_applied",
    amount: THREE_WEEK_AMOUNT,
  };
}
