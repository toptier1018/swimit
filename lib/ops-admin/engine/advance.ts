import "server-only";
import type { OpsApplication } from "@/lib/ops-admin/source-data";

/** 월별 사전예약 — 시트 A2 FILTER 규칙 */
export function buildAdvanceRoster(params: {
  applications: OpsApplication[];
  /** YYYY-MM */
  month: string;
  center?: string;
}) {
  const month = params.month;
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new Error("대상 월은 YYYY-MM 형식이어야 합니다.");
  }
  const monthNum = String(Number(month.slice(5, 7)));
  const label = `${monthNum}월 사전신청`;

  const cancelledOrders = new Set(
    params.applications
      .filter((a) => a.source === "ops" && a.confirmedStatus.replace(/\s/g, "") === "취소")
      .map((a) => a.orderNumber),
  );

  const rows = [];
  const seenPhoneCenterStroke = new Set<string>();

  for (const a of params.applications) {
    // 원본 신청 기준: 예약상태=사전예약 & 날짜 월 일치
    // 운영만 있는 VIP는 사전예약 대상 아님
    if (a.source === "vip") continue;
    if (a.reservationStatus.replace(/\s/g, "") !== "사전예약") continue;
    if (a.date.slice(0, 7) !== month) continue;
    if (!a.phone) continue;
    if (cancelledOrders.has(a.orderNumber)) continue;
    if (params.center && a.center.trim() !== params.center.trim()) continue;

    const stroke = a.classActual || a.classRaw;
    const uniq = `${a.phone}|${a.center}|${stroke}`;
    if (seenPhoneCenterStroke.has(uniq)) continue;
    seenPhoneCenterStroke.add(uniq);

    rows.push({
      phone: a.phone,
      name: a.name,
      applyLabel: label,
      month,
      center: a.center,
      stroke,
      orderNumber: a.orderNumber,
    });
  }

  const byCenter = new Map<string, number>();
  const byStroke = new Map<string, number>();
  const customers = new Set(rows.map((r) => r.phone));
  for (const r of rows) {
    byCenter.set(r.center, (byCenter.get(r.center) || 0) + 1);
    byStroke.set(r.stroke || "(없음)", (byStroke.get(r.stroke || "(없음)") || 0) + 1);
  }

  return {
    rows,
    summary: {
      applicationCount: rows.length,
      customerCount: customers.size,
      byCenter: [...byCenter.entries()].map(([center, count]) => ({
        center,
        count,
      })),
      byStroke: [...byStroke.entries()].map(([stroke, count]) => ({
        stroke,
        count,
      })),
      note: "신청 건수와 고객 수(전화 기준)를 구분합니다. 여러 센터·영법 신청은 각각 유지합니다.",
    },
  };
}
