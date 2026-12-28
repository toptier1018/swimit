/**
 * 저항 진단(어항샷) 신규 예약 종료 — 수업일 기준 2027-01-01 이후 차단
 * 신청일이 아니라 실제 수업 날짜(CLASS_SCHEDULES / enrollment key) 기준.
 * 기존 2026 데이터·환불·조회는 유지한다. (클라이언트·서버 공용)
 * 예외: 일정에 diagnosisStation(4영법 저항진단소)이 있으면 접수한다.
 */
import {
  isDiagnosisEnrollmentKey,
  resolveClassScheduleFromEnrollmentKey,
  toClassScheduleIsoDate,
  type ClassScheduleItem,
} from "@/lib/class-schedule-data";

/** 이 날짜(포함)부터 진단 신규 예약·결제 불가 */
export const DIAGNOSIS_NEW_BOOKING_CUTOFF_ISO = "2027-01-01";

export const DIAGNOSIS_NEW_BOOKING_BLOCKED_MESSAGE =
  "2027년 1월부터 저항 진단 프로그램(어항샷) 신규 예약을 받지 않습니다.";

export function isDiagnosisClassName(className: string): boolean {
  const name = String(className || "").trim();
  if (!name) return false;
  return isDiagnosisEnrollmentKey(name) || /진단/.test(name);
}

export function isIsoOnOrAfterDiagnosisCutoff(isoDate: string): boolean {
  const iso = String(isoDate || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return iso >= DIAGNOSIS_NEW_BOOKING_CUTOFF_ISO;
}

export function isDiagnosisNewBookingBlockedForSchedule(
  schedule?: Pick<
    ClassScheduleItem,
    "year" | "month" | "dateNum" | "diagnosisStation"
  > | null,
): boolean {
  if (!schedule) return false;
  if (schedule.diagnosisStation) return false;
  return isIsoOnOrAfterDiagnosisCutoff(toClassScheduleIsoDate(schedule));
}

/**
 * enrollment key / 클래스명으로 진단 신규 예약 차단 여부.
 * 일정 정본을 찾지 못한 진단 키도 안전하게 차단(2027 이후 가정).
 */
export function isDiagnosisNewBookingBlockedForClassName(
  className: string,
): boolean {
  if (!isDiagnosisClassName(className)) return false;
  const resolved = resolveClassScheduleFromEnrollmentKey(className);
  if (!resolved?.schedule) {
    console.warn("[진단종료] 일정 매핑 실패 — 진단 신규 예약 차단:", className);
    return true;
  }
  const blocked = isDiagnosisNewBookingBlockedForSchedule(resolved.schedule);
  if (blocked) {
    console.log("[진단종료] 수업일 기준 신규 예약 차단:", {
      className,
      isoDate: resolved.isoDate,
      cutoff: DIAGNOSIS_NEW_BOOKING_CUTOFF_ISO,
    });
  }
  return blocked;
}

export function assertDiagnosisNewBookingAllowed(className: string):
  | { ok: true }
  | { ok: false; error: string; code: "DIAGNOSIS_ENDED" } {
  if (!isDiagnosisNewBookingBlockedForClassName(className)) {
    return { ok: true };
  }
  return {
    ok: false,
    error: DIAGNOSIS_NEW_BOOKING_BLOCKED_MESSAGE,
    code: "DIAGNOSIS_ENDED",
  };
}
