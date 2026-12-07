import "server-only";
import { OPS_SHEETS } from "@/lib/ops-admin/constants";
import { formatReadableDate, normalizeMonthKey } from "@/lib/ops-admin/dates";
import { buildAdvanceRoster } from "@/lib/ops-admin/engine/advance";
import { buildCoachRoster } from "@/lib/ops-admin/engine/coach";
import {
  buildProfitReport,
  parseProfitSheetInputs,
} from "@/lib/ops-admin/engine/profit";
import {
  buildConfirmAlimtalkTargets,
  buildConfirmedRoster,
  buildWaitlistAlimtalkTargets,
  countByClass,
} from "@/lib/ops-admin/engine/roster";
import { getOpsCenterSheetMaps } from "@/lib/ops-admin/mapping";
import {
  clearOpsSheetCache,
  readOpsSheetValues,
} from "@/lib/ops-admin/sheets-client";
import { loadApplicantUniverse } from "@/lib/ops-admin/source-data";

export type OpsFilters = {
  center?: string;
  dateFrom?: string;
  dateTo?: string;
  date?: string;
  month?: string;
  program?: string;
  stroke?: string;
  session?: string;
  className?: string;
  reservationStatus?: string;
  paymentStatus?: string;
  lastNotify?: string;
  q?: string;
  coach?: string;
  alimtalkSheet?: string;
  alimtalkKind?: "confirm" | "waitlist" | "sent" | "failed";
  includeCenterTotal?: boolean;
  force?: boolean;
};

function matchesCenter(value: string, center?: string) {
  if (!center) return true;
  const v = value.replace(/\s*합계\s*$/, "").trim();
  return v === center || value.includes(center) || center.includes(v);
}

function inDateRange(iso: string, from?: string, to?: string) {
  if (!iso) return !from && !to;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

function textSearch(haystack: string, q?: string) {
  if (!q) return true;
  const needle = q.replace(/\s/g, "").toLowerCase();
  return haystack.replace(/\s/g, "").toLowerCase().includes(needle);
}

function money(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "";
  return `${Math.round(n).toLocaleString("ko-KR")}원`;
}

function pct(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "";
  return `${(n * 100).toFixed(1)}%`;
}

/** 손익 — 시트 입력칸 + 엔진 재계산 (계산값 읽기만 하지 않음) */
export async function queryProfit(filters: OpsFilters) {
  const [{ applications, fetchedAt, cached }, profitSheet] = await Promise.all([
    loadApplicantUniverse(filters.force),
    readOpsSheetValues({
      sheetName: OPS_SHEETS.profit,
      force: filters.force,
    }),
  ]);

  const inputs = parseProfitSheetInputs(profitSheet.values);
  const wantCenterTotal =
    filters.includeCenterTotal || filters.program === "센터합계";

  let computed = buildProfitReport({
    inputs,
    applications,
    includeCenterTotal: true,
  });

  computed = computed.filter((row) => {
    if (wantCenterTotal) {
      if (row.rowType !== "center_total") return false;
    } else if (row.rowType === "center_total") {
      return false;
    }
    if (
      filters.program &&
      filters.program !== "all" &&
      filters.program !== "센터합계" &&
      row.program !== filters.program
    ) {
      return false;
    }
    if (!matchesCenter(row.center, filters.center)) return false;
    if (filters.month && row.month !== filters.month) return false;
    if (!inDateRange(row.date, filters.dateFrom, filters.dateTo)) return false;
    return true;
  });

  const rows = computed.map((r) => ({
    rowType: r.rowType,
    date: r.date,
    dateLabel: formatReadableDate(r.date),
    month: r.month,
    center: r.center,
    program: r.program,
    headcount: r.headcount,
    freeInvites: r.freeInvites,
    paidCount: r.paidCount,
    price: r.price,
    sales: money(r.sales),
    salesNum: r.sales,
    laborCost: money(r.laborCost),
    rentTotal: money(r.rentTotal),
    otherCost: money(r.otherCost),
    totalCost: money(r.totalCost),
    totalCostNum: r.totalCost,
    netProfit: r.netProfit == null ? r.status : money(r.netProfit),
    netProfitNum: r.netProfit,
    marginRate: pct(r.marginRate),
    fillRate: pct(r.fillRate),
    breakEven: r.breakEven == null ? "" : String(r.breakEven),
    breakEvenBasis: r.breakEvenBasis,
    status: r.status,
    maxCapacity: r.maxCapacity,
    rentRule: r.rentRule,
  }));

  const summary = {
    rowCount: rows.length,
    salesSum: rows.reduce((a, r) => a + (r.salesNum || 0), 0),
    costSum: rows.reduce((a, r) => a + (r.totalCostNum || 0), 0),
    profitSum: rows.reduce(
      (a, r) => a + (typeof r.netProfitNum === "number" ? r.netProfitNum : 0),
      0,
    ),
    paidHeadcountSum: rows.reduce((a, r) => a + (Number(r.paidCount) || 0), 0),
    paidHeadcountBasis: "수강 건수(프로그램 행 기준, 고유 고객 수 아님)",
    basis: wantCenterTotal
      ? "센터 합계 행만 (프로그램 행 제외)"
      : "프로그램 행만 (센터 합계 행 제외)",
    engine: "lib/ops-admin/engine/profit",
  };

  console.log("[운영엔진] 손익 조회:", {
    rows: rows.length,
    salesSum: summary.salesSum,
  });

  return {
    section: "profit" as const,
    columns: [
      "dateLabel",
      "month",
      "center",
      "program",
      "headcount",
      "freeInvites",
      "paidCount",
      "sales",
      "laborCost",
      "rentTotal",
      "totalCost",
      "netProfit",
      "fillRate",
      "breakEven",
      "breakEvenBasis",
      "status",
    ],
    columnLabels: {
      dateLabel: "수업일",
      month: "월",
      center: "센터",
      program: "프로그램",
      headcount: "현재수강인원",
      freeInvites: "무료초대",
      paidCount: "실구매인원",
      sales: "매출",
      laborCost: "인건비",
      rentTotal: "대관총비용",
      totalCost: "총비용",
      netProfit: "순이익",
      fillRate: "모집률",
      breakEven: "손익분기점",
      breakEvenBasis: "분기점 기준",
      status: "손익상태",
    },
    rows,
    summary,
    fetchedAt,
    cached: cached && profitSheet.cached,
    note: "시트 계산값을 그대로 읽지 않고, 입력칸(시급·대관·무료초대 등)과 확정·입금 명단으로 다시 계산합니다.",
  };
}

/** 기간별 매출 — 프로그램 행만, 무료초대 제외 매출 */
export async function querySales(filters: OpsFilters) {
  const base = await queryProfit({
    ...filters,
    includeCenterTotal: false,
    program:
      filters.program === "센터합계" ? "all" : filters.program || "all",
  });
  const rows = (base.rows as any[]).filter((r) => r.rowType === "program");
  const byProgram = new Map<string, { sales: number; paid: number }>();
  for (const r of rows) {
    const key = r.program || "기타";
    const cur = byProgram.get(key) || { sales: 0, paid: 0 };
    cur.sales += Number(r.salesNum) || 0;
    cur.paid += Number(r.paidCount) || 0;
    byProgram.set(key, cur);
  }
  const special = byProgram.get("특강") || { sales: 0, paid: 0 };
  const diagnosis = byProgram.get("진단") || { sales: 0, paid: 0 };
  const totalSales = rows.reduce((a, r) => a + (Number(r.salesNum) || 0), 0);
  const totalPaid = rows.reduce((a, r) => a + (Number(r.paidCount) || 0), 0);

  return {
    section: "sales" as const,
    columns: base.columns,
    columnLabels: base.columnLabels,
    rows,
    summary: {
      rowCount: rows.length,
      specialSales: special.sales,
      diagnosisSales: diagnosis.sales,
      totalSales,
      paidEnrollmentCount: totalPaid,
      paidEnrollmentBasis: "실제 구매 수강 건수(고유 고객 수 아님)",
      byProgram: [...byProgram.entries()].map(([program, v]) => ({
        program,
        sales: v.sales,
        paidCount: v.paid,
      })),
    },
    fetchedAt: base.fetchedAt,
    cached: base.cached,
    note: "무료초대는 실구매·매출에서 제외됩니다. 센터 합계 행은 포함하지 않습니다.",
  };
}

/** 수강자 운영 — 신청번호 연결 유니버스 */
export async function queryStudents(filters: OpsFilters) {
  const { applications, fetchedAt, cached } = await loadApplicantUniverse(
    filters.force,
  );

  const rows = applications
    .filter((a) => {
      if (!matchesCenter(a.center, filters.center)) return false;
      if (!inDateRange(a.date, filters.dateFrom, filters.dateTo)) return false;
      if (filters.date && a.date !== filters.date) return false;
      if (filters.month && normalizeMonthKey(a.date) !== filters.month) {
        return false;
      }
      if (
        filters.program &&
        filters.program !== "all" &&
        a.program !== filters.program
      ) {
        return false;
      }
      const cls = a.classActual || a.classRaw;
      if (filters.stroke && !cls.includes(filters.stroke)) return false;
      if (filters.session && a.session !== filters.session) return false;
      if (filters.className && !cls.includes(filters.className)) return false;
      if (filters.reservationStatus) {
        const ok =
          a.confirmedStatus === filters.reservationStatus ||
          a.reservationStatus === filters.reservationStatus;
        if (!ok) return false;
      }
      if (
        filters.paymentStatus &&
        a.paymentStatus !== filters.paymentStatus
      ) {
        return false;
      }
      if (filters.lastNotify && a.lastNotify !== filters.lastNotify) {
        return false;
      }
      if (
        !textSearch(
          `${a.name}${a.phone}${a.orderNumber}${cls}${a.center}`,
          filters.q,
        )
      ) {
        return false;
      }
      return true;
    })
    .map((a) => ({
      orderNumber: a.orderNumber,
      name: a.name,
      phone: a.phone,
      center: a.center,
      date: a.date,
      dateLabel: formatReadableDate(a.date),
      session: a.session,
      lane: a.lane,
      className: a.classActual || a.classRaw,
      program: a.program,
      reservationStatus: a.reservationStatus,
      confirmedStatus: a.confirmedStatus,
      paymentStatus: a.paymentStatus,
      lastNotify: a.lastNotify,
      source: a.source,
    }))
    .sort((a, b) =>
      `${a.date}${a.center}${a.session}${a.name}`.localeCompare(
        `${b.date}${b.center}${b.session}${b.name}`,
        "ko",
      ),
    );

  return {
    section: "students" as const,
    columns: [
      "orderNumber",
      "name",
      "phone",
      "center",
      "dateLabel",
      "session",
      "lane",
      "className",
      "program",
      "reservationStatus",
      "confirmedStatus",
      "paymentStatus",
      "lastNotify",
      "source",
    ],
    columnLabels: {
      orderNumber: "신청번호",
      name: "이름",
      phone: "전화번호",
      center: "센터",
      dateLabel: "수업일",
      session: "타임",
      lane: "레인",
      className: "클래스",
      program: "프로그램",
      reservationStatus: "예약상태(신청)",
      confirmedStatus: "확정예약상태",
      paymentStatus: "입금상태",
      lastNotify: "마지막알림(발송)",
      source: "출처",
    },
    rows,
    summary: {
      rowCount: rows.length,
      editableFields: [
        "확정예약상태",
        "입금상태",
        "마지막알림",
        "변경클래스",
        "환불유형",
        "환불금액",
      ],
      allowedConfirmed: ["예약확정", "예약대기", "취소", "이월"],
      allowedPayment: ["입금완료", "미입금", "환불완료"],
    },
    fetchedAt,
    cached,
    note: "확정예약상태와 마지막알림의 '예약확정'은 다릅니다. 수식 열은 수정하지 않습니다.",
  };
}

/** 센터별 확정 수강자 — 엔진 조건 */
export async function queryConfirmed(filters: OpsFilters) {
  if (!filters.center) {
    return {
      section: "confirmed" as const,
      columns: [] as string[],
      columnLabels: {} as Record<string, string>,
      rows: [] as Record<string, string>[],
      summary: { rowCount: 0 },
      fetchedAt: new Date().toISOString(),
      cached: false,
      errorHint: "센터를 선택한 뒤 조회해 주세요.",
    };
  }
  const { applications, fetchedAt, cached } = await loadApplicantUniverse(
    filters.force,
  );
  const date = filters.date || filters.dateFrom;
  let rows = buildConfirmedRoster({
    applications,
    center: filters.center,
    date,
  });
  if (filters.dateTo && !filters.date) {
    rows = rows.filter((r) => inDateRange(r.date, filters.dateFrom, filters.dateTo));
  }
  if (filters.session) {
    rows = rows.filter((r) => r.session === filters.session);
  }
  if (filters.stroke) {
    rows = rows.filter((r) => r.className.includes(filters.stroke!));
  }
  if (filters.q) {
    rows = rows.filter((r) =>
      textSearch(`${r.name}${r.phone}${r.className}${r.orderNumber}`, filters.q),
    );
  }

  return {
    section: "confirmed" as const,
    columns: [
      "phone",
      "name",
      "dateLabel",
      "center",
      "className",
      "session",
      "orderNumber",
      "source",
    ],
    columnLabels: {
      phone: "전화번호",
      name: "고객명",
      dateLabel: "특강일",
      center: "장소",
      className: "클래스명",
      session: "타임",
      orderNumber: "신청번호",
      source: "출처",
    },
    rows,
    summary: {
      rowCount: rows.length,
      byClass: countByClass(rows),
      note: "조건: 확정예약상태=예약확정 AND 입금상태=입금완료 (+VIP). 취소·미입금 제외.",
    },
    fetchedAt,
    cached,
  };
}

export async function queryAdvance(filters: OpsFilters) {
  const month =
    filters.month ||
    (() => {
      const now = new Date(
        new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }),
      );
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    })();

  const { applications, fetchedAt, cached } = await loadApplicantUniverse(
    filters.force,
  );
  const built = buildAdvanceRoster({
    applications,
    month,
    center: filters.center,
  });

  let rows = built.rows;
  if (filters.stroke) {
    rows = rows.filter((r) => (r.stroke || "").includes(filters.stroke!));
  }
  if (filters.q) {
    rows = rows.filter((r) =>
      textSearch(`${r.name}${r.phone}${r.center}${r.stroke}`, filters.q),
    );
  }

  return {
    section: "advance" as const,
    columns: ["phone", "name", "applyLabel", "month", "center", "stroke"],
    columnLabels: {
      phone: "전화번호",
      name: "이름",
      applyLabel: "신청구분",
      month: "대상월",
      center: "센터",
      stroke: "희망 영법",
    },
    rows,
    summary: {
      ...built.summary,
      rowCount: rows.length,
      targetMonth: month,
    },
    fetchedAt,
    cached,
    note: "사전예약 + 대상 월 + 운영 취소 제외. 고객 수와 신청 건수를 구분합니다.",
  };
}

export async function queryCoach(filters: OpsFilters) {
  const date = filters.date || filters.dateFrom;
  if (!date || !filters.session) {
    return {
      section: "coach" as const,
      columns: [] as string[],
      columnLabels: {} as Record<string, string>,
      rows: [] as Record<string, string>[],
      summary: { rowCount: 0 },
      fetchedAt: new Date().toISOString(),
      cached: false,
      errorHint: "수업일(시작일)과 타임을 입력한 뒤 조회해 주세요.",
    };
  }

  const { applications, fetchedAt, cached } = await loadApplicantUniverse(
    filters.force,
  );
  const built = buildCoachRoster({
    applications,
    date,
    session: filters.session,
    className: filters.className || filters.stroke || "",
    center: filters.center,
  });

  let rows = built.rows;
  if (filters.coach === "미배정") {
    rows = rows.filter((r) => r.coach === "미배정");
  } else if (filters.coach) {
    rows = rows.filter((r) => r.coach === filters.coach);
  }
  if (filters.q) {
    rows = rows.filter((r) =>
      textSearch(`${r.name}${r.goal}${r.pain}`, filters.q),
    );
  }

  return {
    section: "coach" as const,
    columns: [
      "name",
      "gender",
      "experience",
      "pain",
      "goal",
      "coach",
      "dateLabel",
      "session",
      "className",
      "center",
    ],
    columnLabels: {
      name: "성함",
      gender: "성별",
      experience: "수영경력",
      pain: "통증부위",
      goal: "해결문제",
      coach: "코치",
      dateLabel: "수업일",
      session: "타임",
      className: "클래스",
      center: "센터",
    },
    rows,
    summary: {
      ...built.summary,
      rowCount: rows.length,
      sheetDate: date,
      sheetSession: filters.session,
      sheetClass: filters.className || filters.stroke || "(전체 매칭)",
    },
    fetchedAt,
    cached,
  };
}

/**
 * 알림톡 명단 — 시트 탭을 그대로 읽지 않고 엔진으로 대상 구성.
 * kind: confirm | waitlist | sent | failed
 */
export async function queryAlimtalk(filters: OpsFilters) {
  const { centers } = await getOpsCenterSheetMaps(filters.force);
  if (!filters.center) {
    return {
      section: "alimtalk" as const,
      columns: [] as string[],
      columnLabels: {} as Record<string, string>,
      rows: [] as Record<string, string>[],
      summary: {
        rowCount: 0,
        centers,
        availableSheets: centers.flatMap((c) => c.alimtalkSheets),
      },
      fetchedAt: new Date().toISOString(),
      cached: false,
      errorHint: "센터를 선택해 주세요. (시트 이름만으로 확정/대기를 단정하지 않습니다)",
    };
  }

  const { applications, fetchedAt, cached } = await loadApplicantUniverse(
    filters.force,
  );
  const kind = filters.alimtalkKind || "confirm";
  const date = filters.date || filters.dateFrom;

  if (kind === "waitlist") {
    let rows = buildWaitlistAlimtalkTargets({
      applications,
      center: filters.center,
      date,
    });
    if (filters.q) {
      rows = rows.filter((r) =>
        textSearch(`${r.name}${r.phone}${r.className}`, filters.q),
      );
    }
    // 출력 순서: 전화 / 고객명 / 날짜 / 장소 / 클래스 / 타임
    const mapped = rows.map((r) => ({
      phone: r.phone,
      name: r.name,
      dateLabel: r.dateLabel,
      center: r.center,
      className: r.className,
      session: r.session,
      orderNumber: r.orderNumber,
      confirmedStatus: r.confirmedStatus,
      paymentStatus: r.paymentStatus,
      lastNotify: r.lastNotify,
    }));
    return {
      section: "alimtalk" as const,
      kind,
      columns: [
        "phone",
        "name",
        "dateLabel",
        "center",
        "className",
        "session",
        "orderNumber",
        "lastNotify",
      ],
      columnLabels: {
        phone: "전화번호",
        name: "고객명",
        dateLabel: "날짜",
        center: "장소",
        className: "클래스명",
        session: "타임",
        orderNumber: "신청번호",
        lastNotify: "마지막알림",
      },
      rows: mapped,
      summary: {
        rowCount: mapped.length,
        kind,
        note: "예약대기 & 미발송 & 입금상태가 미입금/입금완료/환불완료가 아닌 대상",
        centers,
      },
      fetchedAt,
      cached,
      note: "조회만으로는 발송완료를 기록하지 않습니다. 발송은 dry-run이 기본입니다.",
    };
  }

  if (kind === "sent") {
    const confirmed = buildConfirmedRoster({
      applications,
      center: filters.center,
      date,
    }).filter((r) => String(r.lastNotify || "").trim());
    const waitSent = applications.filter(
      (a) =>
        matchesCenter(a.center, filters.center) &&
        (!date || a.date === date) &&
        a.lastNotify.replace(/\s/g, "") === "예약대기발송",
    );
    const rows = [
      ...confirmed.map((r) => ({
        phone: r.phone,
        name: r.name,
        dateLabel: r.dateLabel,
        center: r.center,
        className: r.className,
        session: r.session,
        orderNumber: r.orderNumber,
        lastNotify: r.lastNotify,
        kind: "확정계열",
      })),
      ...waitSent.map((a) => ({
        phone: a.phone,
        name: a.name,
        dateLabel: formatReadableDate(a.date),
        center: a.center,
        className: a.classActual || a.classRaw,
        session: a.session,
        orderNumber: a.orderNumber,
        lastNotify: a.lastNotify,
        kind: "대기발송",
      })),
    ];
    return {
      section: "alimtalk" as const,
      kind,
      columns: [
        "phone",
        "name",
        "dateLabel",
        "center",
        "className",
        "session",
        "lastNotify",
        "kind",
        "orderNumber",
      ],
      columnLabels: {
        phone: "전화번호",
        name: "고객명",
        dateLabel: "특강일",
        center: "장소",
        className: "클래스명",
        session: "타임",
        lastNotify: "마지막알림",
        kind: "구분",
        orderNumber: "신청번호",
      },
      rows,
      summary: { rowCount: rows.length, kind, centers },
      fetchedAt,
      cached,
    };
  }

  // confirm (기본) — 템플릿 변수 열 순서 유지
  let targets = buildConfirmAlimtalkTargets({
    applications,
    center: filters.center,
    date,
  });
  if (kind === "failed") {
    // 실패 기록은 마지막알림에 실패 표기가 있는 경우(운영 관례). 없으면 빈 목록.
    targets = buildConfirmedRoster({
      applications,
      center: filters.center,
      date,
    }).filter((r) => /실패|오류|error/i.test(r.lastNotify));
  }
  if (filters.q) {
    targets = targets.filter((r) =>
      textSearch(`${r.name}${r.phone}${r.className}`, filters.q),
    );
  }

  const rows = targets.map((r) => ({
    휴대폰: r.phone,
    고객명: r.name,
    특강일: r.dateLabel,
    장소: r.center,
    클래스명: r.className,
    타임: r.session,
    신청번호: r.orderNumber,
    마지막알림: r.lastNotify,
    source: r.source,
  }));

  return {
    section: "alimtalk" as const,
    kind: kind === "failed" ? "failed" : "confirm",
    columns: ["휴대폰", "고객명", "특강일", "장소", "클래스명", "타임", "신청번호"],
    columnLabels: {
      휴대폰: "휴대폰",
      고객명: "고객명",
      특강일: "특강일",
      장소: "장소",
      클래스명: "클래스명",
      타임: "타임",
      신청번호: "신청번호",
    },
    rows,
    summary: {
      rowCount: rows.length,
      kind: kind === "failed" ? "failed" : "confirm",
      note:
        kind === "failed"
          ? "마지막알림에 실패/오류가 적힌 확정·입금 건"
          : "예약확정+입금완료+마지막알림 빈칸 (발송 대상)",
      centers,
      availableSheets: centers.flatMap((c) => c.alimtalkSheets),
    },
    fetchedAt,
    cached,
    note: "시트 API로 T만 바꾸면 Apps Script onEdit이 돌지 않습니다. 발송은 사이트 API로만 합니다.",
  };
}

export async function queryMeta(force = false) {
  if (force) clearOpsSheetCache();
  const { titles, centers } = await getOpsCenterSheetMaps(force);
  const { applications, fetchedAt, cached } = await loadApplicantUniverse(force);
  const centersSet = new Set<string>();
  const months = new Set<string>();
  for (const a of applications) {
    if (a.center) centersSet.add(a.center.trim());
    const m = normalizeMonthKey(a.date);
    if (/^\d{4}-\d{2}$/.test(m)) months.add(m);
  }
  // 손익 시트 센터도 포함
  try {
    const profit = await readOpsSheetValues({
      sheetName: OPS_SHEETS.profit,
      range: "A1:D300",
      force,
    });
    const inputs = parseProfitSheetInputs(profit.values);
    for (const row of inputs) {
      if (row.center) centersSet.add(row.center);
      if (row.month) months.add(row.month);
    }
  } catch (e: any) {
    console.warn("[운영엔진] 손익 메타 보조 로드 실패:", e?.message || e);
  }

  return {
    section: "meta" as const,
    spreadsheetId: process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "",
    titles,
    centers: [...centersSet].sort((a, b) => a.localeCompare(b, "ko")),
    centerSheets: centers,
    months: [...months].sort(),
    programs: ["특강", "진단", "스타트·턴", "센터합계"],
    fetchedAt,
    cached,
  };
}
