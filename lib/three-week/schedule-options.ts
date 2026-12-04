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
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function formatKo(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  return `${y}년 ${m}월 ${d}일 (${weekdays[dt.getDay()]})`;
}

/** 오늘 이후 일요일부터 N개의 연속 3주(일·일·일) 희망 일정 후보 */
export function buildThreeWeekSlotOptions(
  count = 12,
  from: Date = new Date(),
): ThreeWeekSlotOption[] {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  // 다음 일요일(오늘이 일요일이면 다음 주부터 — 준비 시간 확보)
  const day = start.getDay();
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
