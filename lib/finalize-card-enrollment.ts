import { randomUUID } from "crypto";
import {
  findCardOrderByTossOrderId,
  updatePaymentInNotion,
} from "@/app/actions/notion";
import {
  appendRowToGoogleSheet,
  getSheetOrderNumbers,
} from "@/lib/google-sheets";
import {
  parseCardPendingStatus,
  toNotionCardStatusFields,
  type CardPendingMeta,
} from "@/lib/toss-card-order-meta";
import {
  normalizeScheduleDate,
  resolveRecordedSchedule,
  toKstIsoDate,
} from "@/lib/class-schedule-validation";
import { recordScheduleError } from "@/lib/schedule-error-log";
import { resolveClassBasePaymentAmount } from "@/lib/class-payment-amount";
import { resolveDecemberOpenBenefit } from "@/lib/december-reservation";
import { resolveJanuaryOpenBenefit } from "@/lib/january-reservation";
import { resolveNovemberOpenBenefit } from "@/lib/november-reservation";
import {
  isContentConsentVersion,
  parseContentConsent,
  type ResistanceContentConsent,
} from "@/lib/resistance-content-consent";

/** 같은 서버 인스턴스에서 웹훅+success가 겹치면 한 줄로 줄임 */
const sheetWriteInFlight = new Map<string, Promise<void>>();

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type FinalizeEnrollmentInput = {
  orderId: string;
  paymentKey?: string;
  /** success 경로: sessionStorage. 웹훅: null → Notion에서 복구 */
  enrollment?: {
    sheetTimestamp?: string;
    paymentStartedAt?: string;
    form?: {
      name?: string;
      phone?: string;
      email?: string;
      gender?: string;
      location?: string;
      swimmingExperience?: string;
      painAreas?: string[] | string;
      message?: string;
    };
    selectedClassName?: string;
    timeSlot?: string;
    sessionLabel?: string;
    lane?: string;
    classSheetLabel?: string;
    classDate?: string;
    region?: string;
    traffic?: Record<string, string>;
    contentConsent?: ResistanceContentConsent | null;
  } | null;
  /** 웹훅에서 CARD_PENDING → DONE 승격 허용 */
  allowMarkDoneFromWebhook?: boolean;
  approvedAt?: string;
};

export type FinalizeEnrollmentResult = {
  success: boolean;
  paymentApproved?: boolean;
  enrollSaved?: boolean;
  notionOk?: boolean;
  sheetOk?: boolean;
  sheetSkippedDuplicate?: boolean;
  notionSkipped?: boolean;
  markedDoneFromPending?: boolean;
  orderId: string;
  orderNumber?: string;
  paymentKey?: string;
  amount?: number;
  customerName?: string;
  phone?: string;
  location?: string;
  className?: string;
  classDate?: string;
  session?: string;
  scheduleId?: number;
  scheduleError?: string;
  error?: string;
  code?: string;
  recoveryHint?: {
    message: string;
    orderId: string;
    orderNumber: string;
    paymentKey: string;
    amount: number;
  } | null;
};

/** 현재 create-class-test-order: CLASS-{uuid} / 구버전 CLASS-TEST- */
export function isSwimmitClassCardOrderId(orderId: string): boolean {
  const id = String(orderId || "").trim();
  return id.startsWith("CLASS-");
}

function painAreasToString(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "string") return value;
  return "";
}

function genderToSheet(gender: string): string {
  if (gender === "male" || gender === "남성") return "남성";
  if (gender === "female" || gender === "여성") return "여성";
  return gender || "";
}

function sessionFromTimeSlot(timeSlot: string): string {
  const matched = timeSlot.match(/\d+부/);
  return matched?.[0] ?? timeSlot;
}

/** 시트「클래스」열 저장값 — 화면 표시명과 분리 (장거리 집중반 → 자유형 등) */
function classSheetLabelFromSelected(selectedClass: string): string {
  const raw = String(selectedClass || "").trim();
  if (/진단/.test(raw)) return "진단";
  // 스타트·턴 연결 특강 → 시트 저장값 `스타트` (화면 표시명과 분리)
  if (
    /특강\s*스타트$/.test(raw) ||
    raw.includes("스타트·턴") ||
    raw === "스타트"
  ) {
    return "스타트";
  }
  if (/턴 2시간|특강 턴/.test(raw)) return "턴 2시간 집중반";
  if (/배영 2시간|특강 배영/.test(raw)) return "배영 2시간 집중반";
  // 「자유형 장거리 집중반」→「자유형」
  const stroke = raw.match(/^(자유형|평영|접영)/)?.[1]
    || raw.match(/특강\s+(자유형|평영|접영)/)?.[1]
    || raw.match(/(자유형|평영|접영|턴|배영)/)?.[1];
  if (stroke) {
    console.log("[카드후처리] 시트 클래스명 정규화:", {
      from: raw,
      to: stroke,
    });
    return stroke;
  }
  return raw;
}

async function persistCardMeta(params: {
  pageId: string;
  meta: CardPendingMeta;
  selectedClass: string;
  timeSlot: string;
  region: string;
  paymentStartedAt?: string;
  traffic?: Record<string, string>;
  /** true면 이미 저장된 시트/알림 잠금을 덮어쓰지 않음 */
  preserveLocks?: boolean;
}) {
  let meta = params.meta;
  if (params.preserveLocks) {
    const latest = await findCardOrderByTossOrderId(meta.tossOrderId);
    const latestMeta = parseCardPendingStatus(latest.cardMetaRaw);
    if (latestMeta) {
      if (latestMeta.sheetWrite === "SHEET_WRITTEN") {
        meta = {
          ...meta,
          sheetWrite: "SHEET_WRITTEN",
          sheetWriteClaim: latestMeta.sheetWriteClaim,
          sheetWriteAt: latestMeta.sheetWriteAt,
        };
      } else if (!meta.sheetWrite && latestMeta.sheetWrite) {
        meta = {
          ...meta,
          sheetWrite: latestMeta.sheetWrite,
          sheetWriteClaim: latestMeta.sheetWriteClaim,
          sheetWriteAt: latestMeta.sheetWriteAt,
        };
      }
      if (latestMeta.adminNotify === "ADMIN_NOTIFIED") {
        meta = {
          ...meta,
          adminNotify: "ADMIN_NOTIFIED",
          adminNotifyAt: latestMeta.adminNotifyAt,
        };
      } else if (!meta.adminNotify && latestMeta.adminNotify) {
        meta = {
          ...meta,
          adminNotify: latestMeta.adminNotify,
          adminNotifyAt: latestMeta.adminNotifyAt,
        };
      }
      if (latestMeta.customerAlimtalk === "CA_NOTIFIED") {
        meta = {
          ...meta,
          customerAlimtalk: "CA_NOTIFIED",
          customerAlimtalkAt: latestMeta.customerAlimtalkAt,
        };
      } else if (!meta.customerAlimtalk && latestMeta.customerAlimtalk) {
        meta = {
          ...meta,
          customerAlimtalk: latestMeta.customerAlimtalk,
          customerAlimtalkAt: latestMeta.customerAlimtalkAt,
        };
      }
    }
  }

  return updatePaymentInNotion({
    pageId: params.pageId,
    ...toNotionCardStatusFields(meta),
    orderNumber: meta.orderNumber,
    selectedClass: params.selectedClass,
    timeSlot: params.timeSlot,
    region: params.region,
    paymentStartedAt: params.paymentStartedAt,
    traffic: params.traffic,
  });
}

/**
 * 웹훅·success가 동시에 돌 때 시트에 한 줄만 넣기
 * - 노션에 쓰기 클레임을 남기고, 마지막 클레임만 append
 * - 시트에 이미 신청번호가 있으면 skip
 */
async function claimSheetWrite(params: {
  orderId: string;
  pageId: string;
  meta: CardPendingMeta;
  selectedClass: string;
  timeSlot: string;
  region: string;
}): Promise<{ action: "write" | "skip"; meta: CardPendingMeta; reason: string }> {
  let meta = params.meta;

  if (meta.sheetWrite === "SHEET_WRITTEN") {
    return { action: "skip", meta, reason: "already_written" };
  }

  const existing = await getSheetOrderNumbers();
  if (existing.success && existing.orderNumbers.has(meta.orderNumber)) {
    const written: CardPendingMeta = {
      ...meta,
      sheetWrite: "SHEET_WRITTEN",
    };
    await persistCardMeta({
      ...params,
      meta: written,
    });
    console.log("[카드후처리] 시트에 이미 있음 — 중복 스킵:", meta.orderNumber);
    return { action: "skip", meta: written, reason: "sheet_has_order" };
  }

  const claim = randomUUID();
  const writing: CardPendingMeta = {
    ...meta,
    sheetWrite: "SHEET_WRITING",
    sheetWriteClaim: claim,
    sheetWriteAt: new Date().toISOString(),
  };
  await persistCardMeta({
    ...params,
    meta: writing,
  });
  console.log("[카드후처리] 시트 쓰기 클레임:", {
    orderNumber: meta.orderNumber,
    claimPrefix: `${claim.slice(0, 8)}…`,
  });

  await sleep(300);

  const latest = await findCardOrderByTossOrderId(params.orderId);
  const latestMeta = parseCardPendingStatus(latest.cardMetaRaw);
  if (latestMeta?.sheetWrite === "SHEET_WRITTEN") {
    return { action: "skip", meta: latestMeta, reason: "lost_to_written" };
  }
  if (
    latestMeta?.sheetWrite === "SHEET_WRITING" &&
    latestMeta.sheetWriteClaim &&
    latestMeta.sheetWriteClaim !== claim
  ) {
    console.log("[카드후처리] 시트 클레임 패배 — 스킵:", meta.orderNumber);
    return {
      action: "skip",
      meta: latestMeta,
      reason: "lost_claim",
    };
  }

  const existingAgain = await getSheetOrderNumbers();
  if (
    existingAgain.success &&
    existingAgain.orderNumbers.has(meta.orderNumber)
  ) {
    const written: CardPendingMeta = {
      ...(latestMeta || writing),
      sheetWrite: "SHEET_WRITTEN",
    };
    await persistCardMeta({
      ...params,
      meta: written,
    });
    console.log("[카드후처리] 재확인 시 시트에 있음 — 스킵:", meta.orderNumber);
    return { action: "skip", meta: written, reason: "sheet_has_order_retry" };
  }

  return { action: "write", meta: latestMeta || writing, reason: "claimed" };
}

/**
 * Confirm 이후(또는 웹훅 DONE) Notion/시트 멱등 후처리
 * success·webhook 공통
 */
export async function finalizeCardEnrollmentCore(
  input: FinalizeEnrollmentInput,
): Promise<FinalizeEnrollmentResult> {
  const orderId = String(input.orderId || "").trim();
  const paymentKey = String(input.paymentKey || "").trim();

  console.log("[카드후처리] 코어 시작:", {
    orderId,
    paymentKeyPrefix: paymentKey ? `${paymentKey.slice(0, 10)}…` : "",
    hasEnrollment: Boolean(input.enrollment),
    allowMarkDoneFromWebhook: Boolean(input.allowMarkDoneFromWebhook),
  });

  if (!orderId) {
    return { success: false, orderId: "", error: "orderId가 필요합니다." };
  }

  const found = await findCardOrderByTossOrderId(orderId);
  if (!found.success || !found.pageId || !found.cardMetaRaw) {
    return {
      success: false,
      orderId,
      paymentKey,
      error:
        "결제 승인 후 주문을 찾지 못했습니다. 고객센터에 주문번호를 알려 주세요.",
      code: "ORDER_NOT_FOUND",
    };
  }

  let meta = parseCardPendingStatus(found.cardMetaRaw);
  if (!meta || meta.tossOrderId !== orderId) {
    return {
      success: false,
      orderId,
      paymentKey,
      error: "주문 메타 정보가 올바르지 않습니다.",
      code: "ORDER_META_INVALID",
    };
  }

  let markedDoneFromPending = false;

  // 웹훅: Toss DONE인데 Notion이 아직 PENDING이면 승격
  if (
    meta.status === "CARD_PENDING" &&
    input.allowMarkDoneFromWebhook &&
    paymentKey
  ) {
    const doneMeta: CardPendingMeta = {
      ...meta,
      status: "CARD_DONE",
      paymentKey,
    };
    const mark = await persistCardMeta({
      pageId: found.pageId,
      meta: doneMeta,
      selectedClass: found.selectedClass || meta.tossOrderId,
      timeSlot: found.timeSlot || "",
      region: found.region || "",
      preserveLocks: true,
    });
    if (!mark.success) {
      console.error("[카드후처리] PENDING→DONE 승격 실패:", mark.error);
      return {
        success: false,
        orderId,
        paymentKey,
        amount: meta.amount,
        orderNumber: meta.orderNumber,
        error: "Notion 결제완료 표시에 실패했습니다.",
        code: "MARK_DONE_FAILED",
      };
    }
    meta = doneMeta;
    markedDoneFromPending = true;
    console.log("[카드후처리] 웹훅으로 CARD_DONE 승격:", orderId);
  }

  if (meta.status !== "CARD_DONE") {
    console.warn("[카드후처리] CARD_DONE 아님:", meta.status);
    return {
      success: false,
      orderId,
      paymentKey,
      orderNumber: meta.orderNumber,
      amount: meta.amount,
      error: "아직 결제 승인이 완료되지 않았습니다.",
      code: "NOT_CONFIRMED",
    };
  }

  const orderNumber = meta.orderNumber;
  const enrollment = input.enrollment;
  const applicant = found.applicant;

  const customerName =
    enrollment?.form?.name?.trim() || applicant?.name || "";
  const phone =
    enrollment?.form?.phone?.trim() || applicant?.phone || "";
  const email =
    enrollment?.form?.email?.trim() || applicant?.email || "";
  const genderRaw =
    enrollment?.form?.gender?.trim() || applicant?.gender || "";
  const location =
    enrollment?.form?.location?.trim() ||
    applicant?.location ||
    found.region ||
    "";
  const swimmingExperience =
    enrollment?.form?.swimmingExperience?.trim() ||
    applicant?.swimmingExperience ||
    "";
  const painAreas = painAreasToString(
    enrollment?.form?.painAreas ?? applicant?.painAreas ?? "",
  );
  const message =
    enrollment?.form?.message?.trim() || applicant?.message || "";
  // 주문 생성 때 서버가 검증해 Notion에 저장한 클래스가 기준이다.
  const storedClassName = (found.selectedClass || "").trim();
  const clientClassName = enrollment?.selectedClassName?.trim() || "";
  const selectedClassName =
    storedClassName && storedClassName !== meta.tossOrderId
      ? storedClassName
      : clientClassName || storedClassName;
  if (clientClassName && clientClassName !== selectedClassName) {
    console.warn("[카드후처리] 브라우저 클래스가 주문과 다름 — 주문 값 사용:", { orderNumber, clientClassName, selectedClassName });
  }
  const timeSlot =
    found.timeSlot || enrollment?.timeSlot?.trim() || "";
  const region =
    found.region || enrollment?.region?.trim() || location || "";
  const appliedMs = Date.parse(found.paymentStartedAt || input.approvedAt || "");
  const scheduleCheck = resolveRecordedSchedule({
    classKey: selectedClassName,
    scheduleId: meta.scheduleId,
    classDate: meta.scheduleDate,
    appliedOn: Number.isFinite(appliedMs)
      ? toKstIsoDate(appliedMs)
      : normalizeScheduleDate(enrollment?.sheetTimestamp),
  });
  // 결제는 이미 끝났으므로 행은 저장한다. 일정을 확정하지 못하면 날짜를 비우고 오류를 남긴다.
  const classSheetLabel = scheduleCheck.ok
    ? scheduleCheck.className
    : classSheetLabelFromSelected(selectedClassName);
  const sessionLabel = scheduleCheck.ok
    ? scheduleCheck.session
    : sessionFromTimeSlot(timeSlot);
  const lane = scheduleCheck.ok ? scheduleCheck.lane : "미배정";
  const classDate = scheduleCheck.ok ? scheduleCheck.classDate : "";
  const sheetRegion = scheduleCheck.ok ? scheduleCheck.center : region;
  const sheetLink = scheduleCheck.ok ? scheduleCheck.link : "";
  console.log("[카드후처리] 시트 일정 확정:", {
    orderNumber,
    scheduleId: scheduleCheck.ok ? scheduleCheck.scheduleId : null,
    classDate,
    classSheetLabel,
    sessionLabel,
    lane,
    sheetRegion,
    sheetLink,
  });
  if (!scheduleCheck.ok) {
    await recordScheduleError({
      kind: "결제후오류",
      source: "카드결제",
      error: scheduleCheck,
      orderNumber,
      classKey: selectedClassName,
      scheduleId: meta.scheduleId,
      classDate: meta.scheduleDate || enrollment?.classDate,
    });
  }
  const sheetTimestamp =
    enrollment?.sheetTimestamp?.trim() ||
    new Date().toISOString().replace("T", " ").slice(0, 19);
  const traffic = enrollment?.traffic || {};
  const contentConsent: ResistanceContentConsent | null =
    parseContentConsent(enrollment?.contentConsent) ??
    (meta.contentConsent &&
    meta.contentConsentAt &&
    isContentConsentVersion(meta.contentConsentVersion)
      ? {
          agreed: true,
          agreedAt: meta.contentConsentAt,
          version: meta.contentConsentVersion,
          className: selectedClassName || found.selectedClass || "",
        }
      : null);

  let notionOk = true;
  let sheetOk = true;
  let sheetSkippedDuplicate = false;
  let notionSkipped = false;

  meta = {
    ...meta,
    status: "CARD_DONE",
    paymentKey: paymentKey || meta.paymentKey,
  };

  if (selectedClassName) {
    const mark = await persistCardMeta({
      pageId: found.pageId,
      meta,
      selectedClass: selectedClassName,
      timeSlot: timeSlot || found.timeSlot || "",
      region: sheetRegion || region || found.region || "",
      paymentStartedAt: enrollment?.paymentStartedAt,
      traffic: Object.keys(traffic).length ? traffic : undefined,
      preserveLocks: true,
    });
    if (!mark.success) {
      notionOk = false;
      console.error("[카드후처리] Notion 보강 실패:", mark.error);
    } else {
      console.log("[카드후처리] Notion 보강/유지 완료:", orderNumber);
    }
  } else {
    notionSkipped = true;
    console.log("[카드후처리] 클래스명 없음 — Notion 보강 스킵");
  }

  if (customerName && phone) {
    const runSheetWrite = async () => {
      if (!meta) {
        sheetOk = false;
        console.error("[카드후처리] 시트 저장 불가 — meta 없음:", orderNumber);
        return;
      }
      const sheetMeta = meta;
      const claim = await claimSheetWrite({
        orderId,
        pageId: found.pageId,
        meta: sheetMeta,
        selectedClass:
          selectedClassName ||
          found.selectedClass ||
          sheetMeta.tossOrderId ||
          orderId,
        timeSlot: timeSlot || found.timeSlot || "",
        region: sheetRegion || region || found.region || "",
      });
      if (claim.meta) meta = claim.meta;

      if (claim.action === "skip") {
        sheetSkippedDuplicate = true;
        sheetOk = true;
        console.log("[카드후처리] 시트 중복 스킵:", {
          orderNumber,
          reason: claim.reason,
        });
        return;
      }

      const enrollmentKeyForBenefit =
        selectedClassName || found.selectedClass || "";
      const baseAmount =
        resolveClassBasePaymentAmount(enrollmentKeyForBenefit) ?? null;
      const openBenefit =
        baseAmount != null
          ? (resolveNovemberOpenBenefit(enrollmentKeyForBenefit, baseAmount) ??
            resolveDecemberOpenBenefit(enrollmentKeyForBenefit, baseAmount) ??
            resolveJanuaryOpenBenefit(enrollmentKeyForBenefit, baseAmount))
          : null;
      if (openBenefit) {
        console.log("[카드후처리] 오픈 혜택 시트 기록:", {
          orderNumber,
          className: enrollmentKeyForBenefit,
          ...openBenefit,
        });
      }

      const sheetResult = await appendRowToGoogleSheet({
        접수일시: sheetTimestamp,
        신청번호: orderNumber,
        이름: customerName,
        전화번호: "'" + phone.replace(/-/g, ""),
        이메일: email,
        성별: genderToSheet(genderRaw),
        거주지역: location,
        수영경력: swimmingExperience,
        통증부위: painAreas,
        해결문제: message,
        클래스: classSheetLabel,
        회차: sessionLabel,
        레인: lane,
        날짜: classDate,
        특강지역: sheetRegion,
        예약상태: "결제완료",
        링크: sheetLink,
        ...(scheduleCheck.ok ? { scheduleId: scheduleCheck.scheduleId, scheduleDate: classDate } : {}),
        유입경로: traffic["유입경로"] || "",
        video: traffic.video || "",
        source: traffic.source || "",
        utm_source: traffic.utm_source || "",
        utm_medium: traffic.utm_medium || "",
        utm_campaign: traffic.utm_campaign || "",
        contentConsent,
        ...(openBenefit
          ? {
              예약혜택: openBenefit.benefitName,
              할인전금액: openBenefit.originalAmount,
              예약할인액: openBenefit.discountAmount,
              할인후예정금액: openBenefit.expectedAmount,
              혜택확정일시: openBenefit.reservedAt,
            }
          : {}),
      });
      if (!sheetResult.success) {
        sheetOk = false;
        console.error("[카드후처리] 시트 저장 실패:", sheetResult.error);
        return;
      }

      const written: CardPendingMeta = {
        ...(meta ?? sheetMeta),
        sheetWrite: "SHEET_WRITTEN",
      };
      const markWritten = await persistCardMeta({
        pageId: found.pageId,
        meta: written,
        selectedClass:
          selectedClassName ||
          found.selectedClass ||
          written.tossOrderId ||
          orderId,
        timeSlot: timeSlot || found.timeSlot || "",
        region: sheetRegion || region || found.region || "",
      });
      if (!markWritten.success) {
        console.error(
          "[카드후처리] 시트는 저장됐지만 WRITTEN 표시 실패:",
          markWritten.error,
        );
      } else {
        meta = written;
      }
      console.log("[카드후처리] 시트 저장 완료:", orderNumber);
    };

    const prev = sheetWriteInFlight.get(orderNumber) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    sheetWriteInFlight.set(
      orderNumber,
      prev.then(() => gate),
    );
    await prev;
    try {
      console.log("[카드후처리] 시트 쓰기 시작:", orderNumber);
      await runSheetWrite();
    } finally {
      release();
    }
  } else {
    console.warn("[카드후처리] 이름/전화 부족 — 시트 저장 스킵", {
      orderId,
      orderNumber,
    });
    sheetOk = false;
  }

  const enrollSaved = notionOk && (sheetOk || sheetSkippedDuplicate);

  return {
    success: true,
    paymentApproved: true,
    enrollSaved,
    notionOk,
    sheetOk,
    sheetSkippedDuplicate,
    notionSkipped,
    markedDoneFromPending,
    orderId,
    orderNumber,
    paymentKey: paymentKey || meta.paymentKey || "",
    amount: meta.amount,
    customerName,
    phone,
    location: sheetRegion || region || location,
    className: selectedClassName,
    classDate,
    session: sessionLabel,
    scheduleId: scheduleCheck.ok ? scheduleCheck.scheduleId : undefined,
    scheduleError: scheduleCheck.ok ? undefined : scheduleCheck.detail,
    recoveryHint: enrollSaved
      ? null
      : {
          message:
            "결제는 승인됐지만 신청 저장에 문제가 있을 수 있습니다. 주문번호를 보관해 주세요.",
          orderId,
          orderNumber,
          paymentKey: paymentKey || meta.paymentKey || "",
          amount: meta.amount,
        },
  };
}
