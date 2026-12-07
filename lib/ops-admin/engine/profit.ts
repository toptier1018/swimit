import "server-only";
import { normalizeMonthKey, normalizeOpsDate } from "@/lib/ops-admin/dates";
import {
  isConfirmedPaid,
  matchesClassProgram,
  type OpsApplication,
} from "@/lib/ops-admin/source-data";

export type ProfitInputRow = {
  date: string;
  month: string;
  center: string;
  program: string;
  hours: number;
  teachers: number;
  wage: number;
  rentRule: string; // 대관비 설명 원문
  lanes: number;
  perLaneCap: number;
  price: number;
  freeInvites: number; // 수동
  otherCost: number;
};

export type ProfitComputed = ProfitInputRow & {
  maxCapacity: number;
  headcount: number;
  paidCount: number;
  freeDeduction: number;
  sales: number;
  laborCost: number;
  rentTotal: number;
  totalCost: number;
  netProfit: number | null;
  marginRate: number | null;
  fillRate: number | null;
  breakEven: number | null;
  breakEvenBasis: string;
  status: string;
  rowType: "program" | "center_total";
};

function parseMoneyLike(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const s = String(raw ?? "").replace(/[,\s원]/g, "");
  if (!s) return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/** 대관비 규칙 구조화 */
export function parseRentRule(raw: string): {
  kind: "per_person" | "fixed_pool" | "busan_joy" | "unknown";
  unit: number;
  label: string;
} {
  const text = String(raw || "").trim();
  if (!text) return { kind: "unknown", unit: 0, label: text };
  if (/^인당/.test(text)) {
    const m = text.match(/[0-9,.]+/);
    return {
      kind: "per_person",
      unit: m ? Number(m[0].replace(/,/g, "")) : 0,
      label: text,
    };
  }
  const m = text.match(/[0-9,.]+/);
  return {
    kind: "fixed_pool",
    unit: m ? Number(m[0].replace(/,/g, "")) : parseMoneyLike(text),
    label: text,
  };
}

export function countHeadcount(params: {
  applications: OpsApplication[];
  date: string;
  center: string;
  program: string;
  allProgramsSameDayCenter: string[];
}): number {
  const hasStartTurn = params.allProgramsSameDayCenter.includes("스타트·턴");
  return params.applications.filter((a) => {
    if (a.date !== params.date) return false;
    if (a.center.trim() !== params.center.trim()) return false;
    if (!isConfirmedPaid(a)) return false;
    const cls = a.classActual || a.classRaw;
    if (!cls) return false;
    return matchesClassProgram(cls, params.program, hasStartTurn);
  }).length;
}

export function computeRentTotal(params: {
  center: string;
  rentRule: string;
  lanes: number;
  headcount: number;
  sameDayCenterLanesSum: number;
  sameDayCenterHeadcountSum: number;
}): number {
  if (params.center.trim() === "부산 · 조이풀스윔") {
    const laneShare =
      params.sameDayCenterLanesSum > 0
        ? (200000 * params.lanes) / params.sameDayCenterLanesSum
        : 0;
    const over = Math.max(params.sameDayCenterHeadcountSum - 20, 0);
    const headShare =
      params.sameDayCenterHeadcountSum > 0
        ? (over * 10000 * params.headcount) / params.sameDayCenterHeadcountSum
        : 0;
    return Math.round(laneShare + headShare);
  }
  const rule = parseRentRule(params.rentRule);
  if (rule.kind === "per_person") {
    return rule.unit * params.headcount;
  }
  if (rule.kind === "fixed_pool") {
    if (params.sameDayCenterLanesSum > 0) {
      return (rule.unit * params.lanes) / params.sameDayCenterLanesSum;
    }
    return rule.unit;
  }
  return 0;
}

export function computeProfitRow(
  input: ProfitInputRow,
  ctx: {
    applications: OpsApplication[];
    sameDayCenterRows: ProfitInputRow[];
  },
): ProfitComputed {
  const programs = ctx.sameDayCenterRows.map((r) => r.program);
  const headcount = countHeadcount({
    applications: ctx.applications,
    date: input.date,
    center: input.center.replace(/\s*합계\s*$/, ""),
    program: input.program,
    allProgramsSameDayCenter: programs,
  });
  const free = Math.max(0, Number(input.freeInvites) || 0);
  const paidCount = Math.max(headcount - free, 0);
  const laborCost = input.hours * input.teachers * input.wage;
  const maxCapacity = input.lanes * input.perLaneCap;
  const sameDayCenterLanesSum = ctx.sameDayCenterRows.reduce(
    (a, r) => a + (r.lanes || 0),
    0,
  );
  // 대관용 인원 합: 같은 날 센터 프로그램별 headcount 합
  const sameDayCenterHeadcountSum = ctx.sameDayCenterRows.reduce((a, r) => {
    return (
      a +
      countHeadcount({
        applications: ctx.applications,
        date: r.date,
        center: r.center.replace(/\s*합계\s*$/, ""),
        program: r.program,
        allProgramsSameDayCenter: programs,
      })
    );
  }, 0);

  const centerClean = input.center.replace(/\s*합계\s*$/, "");
  const rentTotal = computeRentTotal({
    center: centerClean,
    rentRule: input.rentRule,
    lanes: input.lanes,
    headcount,
    sameDayCenterLanesSum,
    sameDayCenterHeadcountSum,
  });

  const sales = input.price * paidCount;
  const freeDeduction = free > 0 ? input.price * free : 0;
  const totalCost = laborCost + rentTotal + (input.otherCost || 0);
  const costMissing =
    !Number.isFinite(totalCost) ||
    (laborCost === 0 && rentTotal === 0 && input.otherCost === 0 && !input.wage);

  let netProfit: number | null = sales - totalCost;
  let status = netProfit >= 0 ? "흑자" : "적자";
  if (costMissing && totalCost === 0 && input.wage === 0 && !input.rentRule) {
    status = "비용 확인 필요";
    netProfit = null;
  }
  if (!input.price || input.price <= 0) {
    status = "단가 미등록";
  }

  const breakEven =
    input.price > 0 ? Math.ceil(totalCost / input.price) : null;

  return {
    ...input,
    center: centerClean,
    maxCapacity,
    headcount,
    paidCount,
    freeDeduction,
    sales,
    laborCost,
    rentTotal,
    totalCost,
    netProfit,
    marginRate: sales > 0 && netProfit != null ? netProfit / sales : null,
    fillRate: maxCapacity > 0 ? headcount / maxCapacity : null,
    breakEven,
    breakEvenBasis: "해당 프로그램 수강료 기준(총비용÷수강료, 올림)",
    status,
    rowType: input.program === "센터 합계" ? "center_total" : "program",
  };
}

/** 손익관리 시트에서 '입력 칸'만 읽고 엔진으로 재계산 */
export function parseProfitSheetInputs(values: string[][]): ProfitInputRow[] {
  if (!values.length) return [];
  const h = values[0];
  const idx = (name: string) =>
    h.findIndex((x) => String(x || "").trim() === name);
  const iDate = idx("날짜");
  const iMonth = idx("월");
  const iCenter = idx("센터 · 확정 명단") >= 0 ? idx("센터 · 확정 명단") : idx("센터");
  const iProg = idx("프로그램");
  const iHours = idx("수업시간");
  const iTeach = idx("선생님수");
  const iWage = idx("강사시급");
  const iRent = idx("대관비");
  const iLanes = idx("레인수");
  const iCap = idx("레인당정원");
  const iPrice = idx("수강료");
  const iFree = idx("무료초대 인원");
  const iOther = idx("기타비용");

  const rows: ProfitInputRow[] = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const program = String(row[iProg] || "").trim();
    const date = normalizeOpsDate(row[iDate]);
    if (!date || !program) continue;
    if (program === "센터 합계") continue; // 합계는 엔진에서 조립
    const monthRaw = String(row[iMonth] || "").trim();
    rows.push({
      date,
      month: normalizeMonthKey(monthRaw || date),
      center: String(row[iCenter] || "")
        .replace(/\s*합계\s*$/, "")
        .trim(),
      program,
      hours: parseMoneyLike(row[iHours]),
      teachers: parseMoneyLike(row[iTeach]),
      wage: parseMoneyLike(row[iWage]),
      rentRule: String(row[iRent] || "").trim(),
      lanes: parseMoneyLike(row[iLanes]),
      perLaneCap: parseMoneyLike(row[iCap]),
      price: parseMoneyLike(row[iPrice]),
      freeInvites: parseMoneyLike(row[iFree]),
      otherCost: parseMoneyLike(row[iOther]),
    });
  }
  return rows;
}

export function buildProfitReport(params: {
  inputs: ProfitInputRow[];
  applications: OpsApplication[];
  includeCenterTotal?: boolean;
}): ProfitComputed[] {
  const byDayCenter = new Map<string, ProfitInputRow[]>();
  for (const row of params.inputs) {
    const key = `${row.date}|${row.center}`;
    if (!byDayCenter.has(key)) byDayCenter.set(key, []);
    byDayCenter.get(key)!.push(row);
  }

  const computed: ProfitComputed[] = [];
  for (const row of params.inputs) {
    const key = `${row.date}|${row.center}`;
    computed.push(
      computeProfitRow(row, {
        applications: params.applications,
        sameDayCenterRows: byDayCenter.get(key) || [row],
      }),
    );
  }

  if (params.includeCenterTotal) {
    for (const [, group] of byDayCenter) {
      const parts = group.map((row) =>
        computeProfitRow(row, {
          applications: params.applications,
          sameDayCenterRows: group,
        }),
      );
      const first = parts[0];
      if (!first) continue;
      const sales = parts.reduce((a, p) => a + p.sales, 0);
      const totalCost = parts.reduce((a, p) => a + p.totalCost, 0);
      const net = sales - totalCost;
      computed.push({
        ...first,
        program: "센터 합계",
        hours: 0,
        teachers: 0,
        wage: 0,
        rentRule: "",
        lanes: parts.reduce((a, p) => a + p.lanes, 0),
        perLaneCap: 0,
        price: 0,
        freeInvites: parts.reduce((a, p) => a + p.freeInvites, 0),
        otherCost: parts.reduce((a, p) => a + p.otherCost, 0),
        maxCapacity: parts.reduce((a, p) => a + p.maxCapacity, 0),
        headcount: parts.reduce((a, p) => a + p.headcount, 0),
        paidCount: parts.reduce((a, p) => a + p.paidCount, 0),
        freeDeduction: parts.reduce((a, p) => a + p.freeDeduction, 0),
        sales,
        laborCost: parts.reduce((a, p) => a + p.laborCost, 0),
        rentTotal: parts.reduce((a, p) => a + p.rentTotal, 0),
        totalCost,
        netProfit: net,
        marginRate: sales > 0 ? net / sales : null,
        fillRate: null,
        breakEven: null,
        breakEvenBasis: "센터 합계는 프로그램별 손익분기 합산하지 않음",
        status: net >= 0 ? "흑자" : "적자",
        rowType: "center_total",
      });
    }
  }

  return computed;
}
