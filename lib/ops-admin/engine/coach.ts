import "server-only";
import { formatReadableDate } from "@/lib/ops-admin/dates";
import {
  isConfirmedPaid,
  type OpsApplication,
} from "@/lib/ops-admin/source-data";

function compactClass(s: string) {
  return String(s || "").replace(/\s/g, "");
}

/** 코치용 명단 — 날짜·타임·클래스 매칭 + 예약확정·입금완료 (+VIP 포함 유니버스) */
export function buildCoachRoster(params: {
  applications: OpsApplication[];
  date: string;
  session: string;
  className: string;
  center?: string;
}) {
  const wantClass = compactClass(params.className);
  const rows = params.applications
    .filter((a) => {
      if (a.date !== params.date) return false;
      if (a.session.trim() !== params.session.trim()) return false;
      if (params.center && a.center.trim() !== params.center.trim()) return false;
      if (!isConfirmedPaid(a)) return false;
      const cls = compactClass(a.classActual || a.classRaw);
      if (!wantClass) return true;
      return cls.includes(wantClass) || wantClass.includes(cls);
    })
    .map((a) => ({
      name: a.name,
      gender: a.gender,
      experience: a.experience,
      pain: a.pain,
      goal: a.goal,
      coach: "미배정",
      date: a.date,
      dateLabel: formatReadableDate(a.date),
      session: a.session,
      className: a.classActual || a.classRaw,
      center: a.center,
      orderNumber: a.orderNumber,
      source: a.source,
    }));

  return {
    rows,
    summary: {
      rowCount: rows.length,
      note: "코치 배정 근거가 시트에 없어 모두 '미배정'입니다. 결제·전화는 코치 화면에서 제외합니다.",
    },
  };
}
