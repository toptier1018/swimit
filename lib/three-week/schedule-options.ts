import { THREE_WEEK_SESSION_TIME } from "@/lib/three-week/constants";

export type ThreeWeekSlotOption = {
  /** week1 ISO date YYYY-MM-DD — unique key */
  id: string;
  week1: string;
  week2: string;
  week3: string;
  label: string;
  timeLabel: string;
};

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86400000);
}

function formatKo(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  return `${y}년 ${m}월 ${d}일 (${weekdays[dt.getUTCDay()]})`;
}

/** 오늘 이후 일요일부터 N개의 연속 3주(일·일·일) 희망 일정 후보 */
export function buildThreeWeekSlotOptions(
  count = 12,
  from: Date = new Date(),
): ThreeWeekSlotOption[] {
  // 서버 시간대와 무관하게 한국 날짜 기준
  const start = new Date(`${toIsoDate(new Date(from.getTime() + 9 * 3600000))}T00:00:00Z`);
  // 다음 일요일(오늘이 일요일이면 다음 주부터 — 준비 시간 확보)
  const day = start.getUTCDay();
  const daysUntilSunday = day === 0 ? 7 : 7 - day;
  let sunday = addDays(start, daysUntilSunday);

  const options: ThreeWeekSlotOption[] = [];
  for (let i = 0; i < count; i += 1) {
    const week1 = toIsoDate(sunday);
    const week2 = toIsoDate(addDays(sunday, 7));
    const week3 = toIsoDate(addDays(sunday, 14));
    options.push({
      id: week1,
      week1,
      week2,
      week3,
      label: `${formatKo(week1)} · ${formatKo(week2)} · ${formatKo(week3)}`,
      timeLabel: `매회 ${THREE_WEEK_SESSION_TIME}`,
    });
    sunday = addDays(sunday, 7);
  }
  return options;
}

export function isValidSlotTriplet(
  week1: string,
  week2: string,
  week3: string,
): boolean {
  const options = buildThreeWeekSlotOptions(24);
  return options.some(
    (o) => o.week1 === week1 && o.week2 === week2 && o.week3 === week3,
  );
}

/** 결제 전 3주 일정 검증. 정상이면 null. */
export function checkThreeWeekPaymentSchedule(input: {
  week1?: string | null;
  week2?: string | null;
  week3?: string | null;
  slotWeek1Dates: string[];
  now?: Date;
}): { code: "SCHEDULE_NOT_FOUND" | "SCHEDULE_DATE_MISMATCH" | "SCHEDULE_IN_PAST" | "SCHEDULE_INVALID_DATE"; detail: string } | null {
  const week1 = String(input.week1 || "");
  if (!week1) return { code: "SCHEDULE_NOT_FOUND", detail: "결제 안내된 3주 일정이 없음" };
  const start = new Date(`${week1}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week1) || Number.isNaN(start.getTime()) || toIsoDate(start) !== week1) {
    return { code: "SCHEDULE_INVALID_DATE", detail: `3주 일정 날짜 오류: ${week1}` };
  }
  if (!input.slotWeek1Dates.includes(week1)) {
    return { code: "SCHEDULE_DATE_MISMATCH", detail: `결제 일정 ${week1}이 신청한 일정에 없음` };
  }
  if (
    (input.week2 && input.week2 !== toIsoDate(addDays(start, 7))) ||
    (input.week3 && input.week3 !== toIsoDate(addDays(start, 14)))
  ) {
    return { code: "SCHEDULE_DATE_MISMATCH", detail: `3주 일정이 연속되지 않음: ${week1}, ${input.week2}, ${input.week3}` };
  }
  const today = toIsoDate(new Date((input.now ?? new Date()).getTime() + 9 * 3600000));
  if (week1 < today) return { code: "SCHEDULE_IN_PAST", detail: `3주 과정 시작일 ${week1}이 결제일 ${today}보다 이전` };
  return null;
}
