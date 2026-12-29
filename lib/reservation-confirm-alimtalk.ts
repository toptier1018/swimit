import "server-only";

import {
  AlimtalkTemplateError,
  resolveAlimtalkTemplateSelection,
  type AlimtalkProgram,
  type AlimtalkTemplateKind,
  type AlimtalkTemplateSelection,
} from "@/lib/alimtalk-templates";
import { normalizeScheduleDate, resolveRecordedSchedule } from "@/lib/class-schedule-validation";

/** /api/schedules center 와 동일한 센터 표기 */
const CENTER_BY_LABEL: Record<string, string> = {
  서초: "서울 서초 인근",
  김포: "경기 김포 · 아스타스포츠센터",
  화성: "경기 화성 · 와이풀앤와이에스씨",
  목동: "서울 목동 · 목동스포츠센터",
  은평: "서울 은평구 · 삼정스포츠 수영장",
  인천: "인천 청라 · 청라스카이스위밍",
  청라: "인천 청라 · 청라스카이스위밍",
  동탄: "경기 동탄 · 스윔스튜디오제이",
  샤크베이: "경기 동탄 · 샤크베이 1호점",
  부산: "부산 · 조이풀스윔",
  강남: "강남 · 와이키키 링크&스윔",
  중구: "서울 중구 · 스포빌키즈쿠아",
  송파: "서울 송파 · 헬스보이짐",
  대구: "대구 · 올스위머 상인점",
};

/**
 * 특강용 승인 템플릿 본문 (Aligo 등록 문구와 동일)
 * #{…} 만 실제 예약 값으로 치환한다.
 */
export const SPECIAL_RESERVATION_ALIMTALK_TEMPLATE = `🎉 스윔잇 특강 예약 확정 안내

반갑습니다, #{고객명} 회원님!
‘저항 없는 수영’ 스윔잇 특강에 합류하신 것을 환영합니다.

📅 특강일
👉 #{특강일}

📌 예약 확정 클래스
👉 #{장소}
👉 #{클래스명} #{타임}

#{고객명} 회원님께서
오직 수영에만 집중하실 수 있도록
스윔잇이 현장 준비를 모두 마쳤습니다.

━━━━━━━━━━━━━━
📢 필독 가이드 꼭 확인 (중요)
✨ 아래 체크 포인트를 꼭 확인해주세요.
━━━━━━━━━━━━━━

✔ 클래스별 배정 레인 및 클래스 시간
✔ 특강 장소 및 오시는 길
✔ 필수 준비물 체크
✔ 수영장 입장 방법`;

/**
 * 진단용 승인 템플릿 본문 (Aligo UL_0794 등 진단 전용 문구)
 * 특강 문구와 분리 관리.
 */
export const DIAGNOSIS_RESERVATION_ALIMTALK_TEMPLATE = `🎉 스윔잇 진단 예약 확정 안내

반갑습니다, #{고객명} 회원님!
‘저항 없는 수영’ 스윔잇 진단 프로그램에
합류하신 것을 환영합니다.

📅 진단일
👉 #{특강일}

📌 예약 확정 프로그램
👉 #{장소}
👉 #{클래스명} #{타임}

#{고객명} 회원님께서
오직 수영에만 집중하실 수 있도록
스윔잇이 현장 준비를 모두 마쳤습니다.

━━━━━━━━━━━━━━
📢 필독 가이드 꼭 확인 (중요)
✨ 아래 체크 포인트를 꼭 확인해주세요.
━━━━━━━━━━━━━━

✔ 배정 레인 및 시간
✔ 장소 및 오시는 길
✔ 수영장 입장 방법`;

export type ReservationAlimtalkFields = {
  center: string;
  program: AlimtalkProgram;
  className: string;
  session: string;
  /** YYYY-MM-DD 원본 (있으면) */
  date?: string;
  /** "2026년 10월 11일" */
  classDateLabel: string;
  customerName: string;
  customerPhone: string;
};

export type SendCardPaymentReservationAlimtalkInput = {
  orderId: string;
  customerName: string;
  customerPhone: string;
  /** Notion/시트 지역 — schedules center 전체명 권장 */
  region?: string;
  /** enrollment key 예: [은평 9/13] 1부 특강 자유형 */
  selectedClass?: string;
  /** YYYY-MM-DD 권장 */
  classDate?: string;
  timeSlot?: string;
  pageId?: string;
};

export type SendCardPaymentReservationAlimtalkResult =
  | {
      success: true;
      templateCode: string;
      center: string;
      program: AlimtalkProgram;
      messageId?: string;
    }
  | {
      success: false;
      error: string;
      skipped?: boolean;
      templateCode?: string;
      center?: string;
      program?: AlimtalkProgram;
    };

/**
 * #{특강일} → "2026년 10월 11일"
 * Google Sheets 일련번호는 절대 그대로 보내지 않는다.
 */
export function formatAlimtalkClassDateLabel(input: {
  classDate?: string;
  selectedClass?: string;
}): string {
  const raw = String(input.classDate || "").trim();

  if (/^\d{4}년\s*\d{1,2}월\s*\d{1,2}일$/.test(raw)) {
    return raw.replace(/\s+/g, " ");
  }

  // 날짜가 없으면 등록된 일정에서만 찾는다. 연도를 추측하지 않는다.
  let iso = normalizeScheduleDate(raw);
  if (!raw && input.selectedClass) {
    const resolved = resolveRecordedSchedule({ classKey: input.selectedClass });
    if (resolved.ok) iso = resolved.classDate;
  }
  if (iso) {
    const [y, m, d] = iso.split("-");
    return `${y}년 ${Number(m)}월 ${Number(d)}일`;
  }

  throw new AlimtalkTemplateError(
    `알림톡 특강일 형식 오류: classDate="${raw}", selectedClass="${input.selectedClass || ""}"`,
  );
}

/**
 * orderId 기준 카드결제 주문 필드 → 알림톡 치환용 값
 * (웹훅에서 Notion/enrollment 조회 결과를 넘김)
 */
export function resolveReservationAlimtalkFields(
  input: SendCardPaymentReservationAlimtalkInput,
): ReservationAlimtalkFields {
  const selectedClass = String(input.selectedClass || "").trim();
  const region = String(input.region || "").trim();

  const diagnosisMatch = selectedClass.match(
    /^\[([^\]]+)\]\s+(\d+부)\s*(?:저항\s*)?진단(?:\s*프로그램)?$/,
  );
  const specialMatch = selectedClass.match(
    /^\[([^\]]+)\]\s+(\d+부)\s*특강\s+(자유형|평영|접영|배영|스타트|훈련)/,
  );

  let program: AlimtalkProgram = "특강";
  let session = "";
  let className = "";
  let label = "";

  if (diagnosisMatch) {
    program = "진단";
    label = diagnosisMatch[1].trim();
    session = diagnosisMatch[2];
    className = "진단";
  } else if (specialMatch) {
    program = "특강";
    label = specialMatch[1].trim();
    session = specialMatch[2];
    className = specialMatch[3];
  } else if (/(?:저항\s*)?진단/.test(selectedClass)) {
    program = "진단";
    className = "진단";
    session =
      selectedClass.match(/(\d+부)/)?.[1] ||
      String(input.timeSlot || "").match(/(\d+부)/)?.[1] ||
      "1부";
  } else {
    program = "특강";
    className =
      selectedClass.match(/(자유형|평영|접영|배영|스타트)/)?.[1] ||
      selectedClass ||
      "특강";
    session =
      selectedClass.match(/(\d+부)/)?.[1] ||
      String(input.timeSlot || "").match(/(\d+부)/)?.[1] ||
      "1부";
  }

  session = session.match(/^(\d+부)/)?.[1] || "1부";

  let center = "";
  const recorded = !input.classDate && selectedClass ? resolveRecordedSchedule({ classKey: selectedClass }) : null;
  if (recorded?.ok) {
    center = recorded.center;
  } else if (region && region.includes("·")) {
    center = region;
  } else if (label) {
    const regionCode = label.replace(/\s+(?:\d{4}\/)?\d{1,2}\/\d{1,2}$/, "").trim();
    if (regionCode.includes("샤크베이")) {
      center = CENTER_BY_LABEL["샤크베이"];
    } else {
      center = CENTER_BY_LABEL[regionCode] || "";
    }
  }
  if (!center && region) {
    const hit = Object.values(CENTER_BY_LABEL).find(
      (c) => c === region || region.includes(c) || c.includes(region),
    );
    center = hit || region;
  }

  const classDateLabel = formatAlimtalkClassDateLabel({
    classDate: input.classDate,
    selectedClass,
  });

  const customerName = String(input.customerName || "").trim();
  const customerPhone = String(input.customerPhone || "")
    .replace(/-/g, "")
    .trim();

  if (!customerName || !customerPhone) {
    throw new AlimtalkTemplateError(
      "알림톡 발송 중단: 고객명 또는 전화번호가 없습니다.",
    );
  }
  if (!center) {
    throw new AlimtalkTemplateError(
      `알림톡 발송 중단: 센터를 확인하지 못했습니다. region="${region}", selectedClass="${selectedClass}"`,
    );
  }

  const dateRaw = String(input.classDate || "").trim();

  return {
    center,
    program,
    className,
    session,
    date: dateRaw || undefined,
    classDateLabel,
    customerName,
    customerPhone,
  };
}

/**
 * tpl_code 에 맞는 승인 문구 선택.
 * - diagnosis 전용 코드 → 진단 문구
 * - special / special fallback → 특강 승인 문구
 *   (진단 주문이라도 "진단 문구 + 특강 tpl_code" 조합 금지)
 */
export function getReservationAlimtalkTemplateBody(
  messageKind: AlimtalkTemplateKind,
): { kind: AlimtalkTemplateKind; body: string } {
  if (messageKind === "diagnosis") {
    return {
      kind: "diagnosis",
      body: DIAGNOSIS_RESERVATION_ALIMTALK_TEMPLATE,
    };
  }
  return {
    kind: "special",
    body: SPECIAL_RESERVATION_ALIMTALK_TEMPLATE,
  };
}

function fillAlimtalkPlaceholders(
  templateBody: string,
  fields: ReservationAlimtalkFields,
): string {
  // 특강 승인 템플릿의 #{클래스명} 은 자유형/평영/접영뿐 아니라
  // fallback 진단 주문의 "진단" 문자열도 동일 자리에 들어가며 구조상 호환됨.
  const message = templateBody
    .replace(/#\{고객명\}/g, fields.customerName)
    .replace(/#\{특강일\}/g, fields.classDateLabel)
    .replace(/#\{장소\}/g, fields.center)
    .replace(/#\{클래스명\}/g, fields.className)
    .replace(/#\{타임\}/g, fields.session);

  const leftover = message.match(/#\{[^}]+\}/g);
  if (leftover?.length) {
    throw new AlimtalkTemplateError(
      `알림톡 message_1 치환 미완료: ${leftover.join(", ")}`,
    );
  }

  if (!message.trim()) {
    throw new AlimtalkTemplateError(
      "알림톡 message_1 생성 실패: 본문이 비어 있습니다.",
    );
  }

  return message;
}

/**
 * 실제 고객/예약 정보로 #{…} 를 모두 치환한 최종 message_1 생성
 * selection.messageKind 기준으로 승인 문구를 고른다 (tpl_code 와 일치).
 */
export function buildAligoReservationMessage(
  fields: ReservationAlimtalkFields,
  selection: AlimtalkTemplateSelection,
): {
  message: string;
  templateKind: AlimtalkTemplateKind;
  fallbackToSpecial: boolean;
} {
  const { kind, body: templateBody } = getReservationAlimtalkTemplateBody(
    selection.messageKind,
  );
  const message = fillAlimtalkPlaceholders(templateBody, fields);

  return {
    message,
    templateKind: kind,
    fallbackToSpecial: selection.fallbackToSpecial,
  };
}

function getAligoEnv() {
  const apikey = process.env.ALIGO_API_KEY?.trim() || "";
  const userid = process.env.ALIGO_USER_ID?.trim() || "";
  const senderkey = process.env.ALIGO_SENDER_KEY?.trim() || "";
  const sender = process.env.ALIGO_SENDER?.trim() || "";
  return { apikey, userid, senderkey, sender };
}

/** 승인 템플릿 제목 — messageKind 기준 (token/list API 미사용) */
function getAligoSubject(messageKind: AlimtalkTemplateKind): string {
  return messageKind === "diagnosis"
    ? "스윔잇 진단 예약 확정 안내"
    : "스윔잇 특강 예약 확정 안내";
}

/**
 * @deprecated 카드결제 예약확정은 NHN Cloud 로 전환됨.
 * Aligo API는 호출하지 않고 sendReservationConfirmationAlimtalk 로 위임한다.
 */
export async function sendCardPaymentReservationAlimtalk(
  input: SendCardPaymentReservationAlimtalkInput,
): Promise<SendCardPaymentReservationAlimtalkResult> {
  const { sendReservationConfirmationAlimtalk } = await import(
    "@/lib/nhn-reservation-confirm-alimtalk"
  );
  const result = await sendReservationConfirmationAlimtalk({
    orderId: input.orderId,
    customerName: input.customerName,
    phone: input.customerPhone,
    classDate: input.classDate,
    region: input.region,
    center: input.region,
    selectedClass: input.selectedClass,
    className: input.selectedClass,
    timeSlot: input.timeSlot,
    session: input.timeSlot,
  });

  if (result.success) {
    return {
      success: true,
      templateCode: result.templateCode,
      center: result.center,
      program: result.program,
      messageId: result.requestId,
    };
  }
  return {
    success: false,
    error: result.error,
    templateCode: result.templateCode,
    center: result.center,
    program: result.program,
  };
}

/** @deprecated 카드결제 전용 함수명으로 사용하세요 */
export const sendReservationConfirmAlimtalk =
  sendCardPaymentReservationAlimtalk;
