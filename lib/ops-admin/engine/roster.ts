import "server-only";
import { formatReadableDate } from "@/lib/ops-admin/dates";
import {
  isConfirmedPaid,
  type OpsApplication,
} from "@/lib/ops-admin/source-data";

export type RosterRow = {
  phone: string;
  name: string;
  dateLabel: string;
  center: string;
  className: string;
  session: string;
  date: string;
  orderNumber: string;
  lastNotify: string;
  source: string;
};

function sortKey(a: RosterRow) {
  return `${a.date}|${a.session}|${a.className}|${a.name}`;
}

/** 확정 수강자: R=예약확정 & S=입금완료 & 센터 (& 선택 날짜) */
export function buildConfirmedRoster(params: {
  applications: OpsApplication[];
  center: string;
  date?: string;
}): RosterRow[] {
  const rows = params.applications
    .filter((a) => {
      if (!params.center || a.center.trim() !== params.center.trim()) return false;
      if (params.date && a.date !== params.date) return false;
      return isConfirmedPaid(a) && Boolean(a.classActual || a.classRaw);
    })
    .map((a) => ({
      phone: a.phone,
      name: a.name,
      dateLabel: formatReadableDate(a.date),
      center: a.center,
      className: a.classActual || a.classRaw,
      session: a.session,
      date: a.date,
      orderNumber: a.orderNumber,
      lastNotify: a.lastNotify,
      source: a.source,
    }));
  rows.sort((a, b) => sortKey(a).localeCompare(sortKey(b), "ko"));
  return rows;
}

/** 예약확정 알림톡 대상: 확정+입금 + T 빈칸 */
export function buildConfirmAlimtalkTargets(params: {
  applications: OpsApplication[];
  center: string;
  date?: string;
}): RosterRow[] {
  return buildConfirmedRoster(params).filter(
    (r) => !String(r.lastNotify || "").trim(),
  );
}

/** 예약대기 알림톡 (목동 수식 기준 일반화) */
export function buildWaitlistAlimtalkTargets(params: {
  applications: OpsApplication[];
  center: string;
  date?: string;
}): Array<RosterRow & { paymentStatus: string; confirmedStatus: string }> {
  const blockedPay = /^(미입금|입금완료|환불완료)$/;
  const rows = params.applications
    .filter((a) => {
      if (a.center.trim() !== params.center.trim()) return false;
      if (params.date && a.date !== params.date) return false;
      if (a.confirmedStatus.replace(/\s/g, "") !== "예약대기") return false;
      if (a.lastNotify.replace(/\s/g, "") === "예약대기발송") return false;
      if (blockedPay.test(a.paymentStatus.replace(/\s/g, ""))) return false;
      return true;
    })
    .map((a) => ({
      phone: a.phone,
      name: a.name,
      dateLabel: formatReadableDate(a.date),
      center: a.center,
      className: a.classActual || a.classRaw,
      session: a.session,
      date: a.date,
      orderNumber: a.orderNumber,
      lastNotify: a.lastNotify,
      source: a.source,
      paymentStatus: a.paymentStatus,
      confirmedStatus: a.confirmedStatus,
    }));
  rows.sort((a, b) => sortKey(a).localeCompare(sortKey(b), "ko"));
  return rows;
}

export function countByClass(rows: RosterRow[]) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = r.className || "(없음)";
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()].map(([className, count]) => ({ className, count }));
}
