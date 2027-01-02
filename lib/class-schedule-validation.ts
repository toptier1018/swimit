/**
 * 신청·결제 공통 일정 검증 (클라이언트·서버 공용)
 * 수업 날짜는 CLASS_SCHEDULES에 등록된 값만 쓴다. 현재 연도를 붙이거나 연도를 추측하지 않는다.
 */
import {
  ARCHIVED_CLASS_SCHEDULES,
  CLASS_SCHEDULES,
  LEGACY_SHEET_CLASSES,
  buildSheetScheduleLink,
  getEnrollmentKeyYear,
  matchesSpecialClassOption,
  parseEnrollmentKeyLabel,
  toClassScheduleIsoDate,
  type ArchivedClassSchedule,
  type ClassScheduleItem,
} from "@/lib/class-schedule-data";
import { isCancelledClass } from "@/lib/cancelled-classes";

export type ScheduleErrorCode =
  | "SCHEDULE_NOT_FOUND"
  | "SCHEDULE_MISMATCH"
  | "SCHEDULE_DATE_MISMATCH"
  | "SCHEDULE_IN_PAST"
  | "SCHEDULE_INVALID_CLASS"
  | "SCHEDULE_INVALID_DATE"
  | "CLASS_CANCELLED";

export type ScheduleError = {
  ok: false;
  code: ScheduleErrorCode;
  /** 고객 안내 문구 */
  error: string;
  /** 관리자용 상세 */
  detail: string;
};

export type ResolvedSchedule = {
  ok: true;
  scheduleId: number;
  /** YYYY-MM-DD */
  classDate: string;
  center: string;
  session: string;
  className: string;
  lane: string;
  link: string;
  archived: boolean;
};

export type ScheduleCheck = ResolvedSchedule | ScheduleError;

const CUSTOMER_MESSAGES: Record<ScheduleErrorCode, string> = {
  SCHEDULE_NOT_FOUND: "신청할 수 있는 일정을 찾지 못했습니다. 새로고침 후 일정을 다시 선택해 주세요.",
  SCHEDULE_MISMATCH: "선택한 일정 정보가 서로 다릅니다. 새로고침 후 일정을 다시 선택해 주세요.",
  SCHEDULE_DATE_MISMATCH: "신청한 날짜가 등록된 수업 날짜와 다릅니다. 새로고침 후 일정을 다시 선택해 주세요.",
  SCHEDULE_IN_PAST: "이미 지난 수업은 신청할 수 없습니다.",
  SCHEDULE_INVALID_CLASS: "이 일정에서 신청할 수 없는 클래스입니다. 새로고침 후 다시 선택해 주세요.",
  SCHEDULE_INVALID_DATE: "수업 날짜를 확인할 수 없습니다. 고객센터(@스윔잇)로 문의해 주세요.",
  CLASS_CANCELLED: "이 수업은 신규 신청이 마감되었습니다.",
};

export function scheduleError(code: ScheduleErrorCode, detail: string): ScheduleError {
  return fail(code, detail);
}

function fail(code: ScheduleErrorCode, detail: string): ScheduleError {
  console.warn("[일정검증] 오류 감지:", { code, detail });
  return { ok: false, code, error: CUSTOMER_MESSAGES[code], detail };
}

const pad = (n: number | string) => String(n).padStart(2, "0");

export function isValidIsoDate(value: unknown): value is string {
  const s = String(value ?? "");
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** 한국 시간 기준 YYYY-MM-DD */
export function toKstIsoDate(at: Date | number = Date.now()): string {
  const ms = typeof at === "number" ? at : at.getTime();
  return new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 시트 날짜(일련번호·문자열) → YYYY-MM-DD. 연도가 없으면 빈 문자열. */
export function normalizeScheduleDate(value: unknown): string {
  const raw = String(value ?? "").replace(/[\u200b']/g, "").trim();
  if (!raw) return "";
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const serial = Math.floor(Number(raw));
    if (serial < 20000 || serial > 90000) return "";
    return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
  }
  const m =
    raw.match(/^(\d{4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})(?!\d)/) ||
    raw.match(/^(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (!m) return "";
  const iso = `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  return isValidIsoDate(iso) ? iso : "";
}

/** 신청 키 → 시트 회차·클래스. 알 수 없는 형식이면 null. */
export function parseEnrollmentClass(classKey: string): {
  session: string;
  className: string;
  lane: string;
  legacy: boolean;
} | null {
  const key = String(classKey || "").trim();
  const diagnosis = key.match(/^\[[^\]]+\]\s+(\d+부)\s*(?:저항\s*)?진단(?:\s*프로그램)?$/);
  if (diagnosis) {
    return { session: diagnosis[1], className: "진단", lane: "미배정", legacy: !/부\s*진단$/.test(key) || /저항/.test(key) };
  }
  const special = key.match(/^\[[^\]]+\]\s+(\d+부)\s*(특강|저항제로)\s+(자유형|평영|접영|배영|턴|스타트|스타트·턴\s*연결|훈련)$/);
  if (special) {
    const isStart = special[3].startsWith("스타트");
    return {
      session: isStart ? "1부" : special[1],
      className: isStart ? "스타트" : special[3],
      lane: "미배정",
      legacy: special[2] !== "특강" || (isStart && (special[1] !== "1부" || special[3] !== "스타트")),
    };
  }
  const lane = key.match(/^\[[^\]]+\]\s+(\d+부)\s*특강\s+(\d+레인)\s+(.+)$/);
  if (lane) {
    const title = lane[3].trim();
    return {
      session: lane[1],
      className: title.match(/자유형|평영|접영/)?.[0] || title,
      lane: lane[2],
      legacy: true,
    };
  }
  return null;
}

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function findByKey<T extends ArchivedClassSchedule>(list: T[], classKey: string): T[] {
  const parsed = parseEnrollmentKeyLabel(classKey);
  if (!parsed) return [];
  const year = getEnrollmentKeyYear(parsed);
  return list.filter(
    (item) =>
      item.year === year &&
      item.locationCode === parsed.locationCode &&
      item.month === parsed.month &&
      (item.dateNum === parsed.dateNum || Boolean(item.aliasDateNums?.includes(parsed.dateNum))),
  );
}

function build(
  schedule: ArchivedClassSchedule,
  cls: { session: string; className: string; lane: string },
  archived: boolean,
): ResolvedSchedule {
  const classDate = toClassScheduleIsoDate(schedule);
  return {
    ok: true,
    scheduleId: schedule.id,
    classDate,
    center: schedule.location,
    session: cls.session,
    className: cls.className,
    lane: cls.lane,
    link: buildSheetScheduleLink({ session: cls.session, lane: cls.lane, isoDate: classDate }),
    archived,
  };
}

function isOfferedOnSchedule(schedule: ClassScheduleItem, classKey: string, cls: { session: string; className: string }) {
  if (["스타트", "훈련", "턴", "배영"].includes(cls.className)) {
    return cls.session === "1부" && [schedule.specialClass, schedule.addonSpecialClass].some((s) => matchesSpecialClassOption(classKey, s));
  }
  if (cls.session !== "1부") {
    return schedule.scheduleSummaryLines.some((line) => line.includes(cls.session));
  }
  return true;
}

export type ScheduleInput = {
  classKey: string;
  scheduleId?: unknown;
  classDate?: unknown;
};

/** 신규 신청·결제 전 검증. 등록된 일정과 일치하고 신청일 이후여야 통과한다. */
export function validateNewBooking(input: ScheduleInput & { now?: Date | number }): ScheduleCheck {
  const classKey = String(input.classKey || "").trim();
  if (isCancelledClass(classKey)) {
    console.warn("[일정검증] 모집 마감 클래스 신규 신청 차단:", classKey);
    return fail("CLASS_CANCELLED", `모집 마감 클래스: ${classKey}`);
  }
  if (/은평/.test(classKey) && /1\/16/.test(classKey) && /평영/.test(classKey)) {
    console.log("[모집재개] 은평 1/16 평영 신규 신청 검증:", classKey);
  }
  const byKey = findByKey<ClassScheduleItem>(CLASS_SCHEDULES, classKey);
  let schedule = byKey.length === 1 ? byKey[0] : undefined;

  if (hasValue(input.scheduleId)) {
    const byId = CLASS_SCHEDULES.filter((item) => String(item.id) === String(input.scheduleId).trim());
    if (byId.length !== 1) {
      return fail("SCHEDULE_NOT_FOUND", `등록되지 않은 일정 ID ${String(input.scheduleId)} (${classKey})`);
    }
    if (!schedule || schedule.id !== byId[0].id) {
      return fail("SCHEDULE_MISMATCH", `일정 ID ${byId[0].id}와 신청 클래스 ${classKey}가 다름`);
    }
    schedule = byId[0];
  }
  if (!schedule) return fail("SCHEDULE_NOT_FOUND", `등록되지 않은 일정: ${classKey || "(빈 값)"}`);

  const classDate = toClassScheduleIsoDate(schedule);
  if (!isValidIsoDate(classDate)) return fail("SCHEDULE_INVALID_DATE", `일정 ID ${schedule.id}의 날짜 오류: ${classDate}`);
  if (hasValue(input.classDate) && String(input.classDate).trim() !== classDate) {
    return fail("SCHEDULE_DATE_MISMATCH", `신청 날짜 ${String(input.classDate)} ≠ 등록 날짜 ${classDate} (일정 ID ${schedule.id})`);
  }
  const today = toKstIsoDate(input.now ?? Date.now());
  if (classDate < today) return fail("SCHEDULE_IN_PAST", `수업일 ${classDate}이 신청일 ${today}보다 이전 (일정 ID ${schedule.id})`);

  const cls = parseEnrollmentClass(classKey);
  if (!cls || cls.legacy || !isOfferedOnSchedule(schedule, classKey, cls)) {
    return fail("SCHEDULE_INVALID_CLASS", `일정 ID ${schedule.id}에서 운영하지 않는 클래스: ${classKey}`);
  }
  return build(schedule, cls, false);
}

/**
 * 이미 접수·결제된 기록의 일정 확인.
 * 취소되어 보관된 일정도 찾는다. 저장된 ID·날짜가 있으면 그것과 일치해야 한다.
 */
export function resolveRecordedSchedule(input: ScheduleInput & { appliedOn?: string }): ScheduleCheck {
  const classKey = String(input.classKey || "").trim();
  const active = findByKey<ArchivedClassSchedule>(CLASS_SCHEDULES, classKey);
  const candidates = active.length ? active : findByKey(ARCHIVED_CLASS_SCHEDULES, classKey);
  if (candidates.length !== 1) return fail("SCHEDULE_NOT_FOUND", `등록되지 않은 일정: ${classKey || "(빈 값)"}`);
  const schedule = candidates[0];
  const classDate = toClassScheduleIsoDate(schedule);
  if (hasValue(input.scheduleId) && String(input.scheduleId).trim() !== String(schedule.id)) {
    return fail("SCHEDULE_MISMATCH", `저장된 일정 ID ${String(input.scheduleId)}와 신청 클래스 ${classKey}가 다름`);
  }
  if (hasValue(input.classDate) && String(input.classDate).trim() !== classDate) {
    return fail("SCHEDULE_DATE_MISMATCH", `저장된 날짜 ${String(input.classDate)} ≠ 등록 날짜 ${classDate} (일정 ID ${schedule.id})`);
  }
  if (input.appliedOn && isValidIsoDate(input.appliedOn) && classDate < input.appliedOn) {
    return fail("SCHEDULE_IN_PAST", `수업일 ${classDate}이 신청일 ${input.appliedOn}보다 이전 (${classKey})`);
  }
  const cls = parseEnrollmentClass(classKey);
  if (!cls) return fail("SCHEDULE_INVALID_CLASS", `클래스 형식을 알 수 없음: ${classKey}`);
  return build(schedule, cls, active.length === 0);
}

/** 시트에 저장된 날짜·센터로 등록 일정을 찾는다. */
export function findScheduleByDateAndCenter(classDate: string, center: string, includeArchived = true) {
  const c = String(center || "").trim();
  const list: ArchivedClassSchedule[] = includeArchived
    ? [...CLASS_SCHEDULES, ...ARCHIVED_CLASS_SCHEDULES]
    : CLASS_SCHEDULES;
  return list.find((item) => item.location === c && toClassScheduleIsoDate(item) === classDate) ?? null;
}

/** 시트 행 기반 결제 전 검증 (사전예약 결제 등) */
export function validateSheetRowForPayment(input: {
  classDate: unknown;
  center: string;
  now?: Date | number;
}): { ok: true; scheduleId: number; classDate: string; center: string } | ScheduleError {
  const classDate = normalizeScheduleDate(input.classDate);
  if (!classDate) return fail("SCHEDULE_INVALID_DATE", `연도가 포함된 수업 날짜가 아님: ${String(input.classDate || "(빈 값)")}`);
  const today = toKstIsoDate(input.now ?? Date.now());
  if (classDate < today) return fail("SCHEDULE_IN_PAST", `수업일 ${classDate}이 결제일 ${today}보다 이전`);
  const schedule = findScheduleByDateAndCenter(classDate, input.center, false);
  if (!schedule) return fail("SCHEDULE_NOT_FOUND", `등록되지 않은 일정: ${classDate} ${input.center}`);
  return { ok: true, scheduleId: schedule.id, classDate, center: schedule.location };
}

/** 날짜 없이 저장하는 4주 정규반 */
export function isUndatedRegularClass(orderNumber: string, center: string): boolean {
  return String(orderNumber || "").startsWith("WC-REG-") || String(center || "").trim() === "4주 정규반";
}

/** 이미 저장된 시트 행의 일정 오류 검사. 정상이면 null. */
export function inspectStoredSchedule(input: {
  orderNumber?: string;
  receivedAt?: unknown;
  classDate: unknown;
  center: string;
}): ScheduleError | null {
  if (isUndatedRegularClass(input.orderNumber || "", input.center) && !hasValue(input.classDate)) return null;
  const classDate = normalizeScheduleDate(input.classDate);
  if (!classDate) return fail("SCHEDULE_INVALID_DATE", `수업 날짜가 비어 있거나 연도가 없음: ${String(input.classDate || "(빈 값)")}`);
  // 일정 목록 도입 전후의 과거 기록은 기존 정상 데이터로 둔다.
  if (LEGACY_SHEET_CLASSES.some((l) => l.classDate === classDate && l.center === String(input.center || "").trim())) return null;
  const received = normalizeScheduleDate(input.receivedAt);
  if (received && classDate < received) {
    return fail("SCHEDULE_IN_PAST", `수업일 ${classDate}이 신청일 ${received}보다 이전`);
  }
  if (!findScheduleByDateAndCenter(classDate, input.center)) {
    return fail("SCHEDULE_NOT_FOUND", `등록되지 않은 일정: ${classDate} ${input.center}`);
  }
  return null;
}

/** 운영 시트 정원키 수식과 같은 형식 */
export function buildCapacityKey(r: { classDate: string; session: string; className: string; center: string }) {
  return `${r.classDate}-${r.session}-${r.className}-${r.center}`;
}
