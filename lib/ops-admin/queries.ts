import "server-only";
import { OPS_SHEETS } from "@/lib/ops-admin/constants";
import {
  formatReadableDate,
  normalizeMonthKey,
  normalizeOpsDate,
} from "@/lib/ops-admin/dates";
import { cell, findHeaderIndex, getOpsCenterSheetMaps } from "@/lib/ops-admin/mapping";
import {
  clearOpsSheetCache,
  readOpsSheetValues,
} from "@/lib/ops-admin/sheets-client";

export type OpsFilters = {
  center?: string;
  dateFrom?: string;
  dateTo?: string;
  month?: string;
  program?: string; // 특강 | 진단 | 스타트·턴 | all
  stroke?: string;
  session?: string;
  reservationStatus?: string;
  paymentStatus?: string;
  q?: string;
  coach?: string;
  alimtalkSheet?: string;
  includeCenterTotal?: boolean;
  force?: boolean;
};

function parseMoney(raw: string): number | null {
  const s = String(raw || "").replace(/[,\s원]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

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

export async function queryProfit(filters: OpsFilters) {
  const { values, fetchedAt, cached } = await readOpsSheetValues({
    sheetName: OPS_SHEETS.profit,
    force: filters.force,
  });
  if (!values.length) {
    throw new Error("특강·진단 손익관리 시트가 비어 있습니다.");
  }
  const header = values[0];
  const idx = {
    date: findHeaderIndex(header, ["날짜"]),
    month: findHeaderIndex(header, ["월"]),
    center: findHeaderIndex(header, ["센터 · 확정 명단", "센터"]),
    program: findHeaderIndex(header, ["프로그램"]),
    paid: findHeaderIndex(header, ["실구매인원", "현재수강인원"]),
    sales: findHeaderIndex(header, ["매출"]),
    totalCost: findHeaderIndex(header, ["총비용"]),
    profit: findHeaderIndex(header, ["순이익"]),
    bep: findHeaderIndex(header, ["손익분기점"]),
    status: findHeaderIndex(header, ["손익상태"]),
    current: findHeaderIndex(header, ["현재수강인원"]),
  };
  if (idx.date < 0 || idx.center < 0 || idx.program < 0) {
    throw new Error(
      "손익관리 시트 헤더(날짜/센터/프로그램)를 찾지 못했습니다. 시트 구조를 확인해 주세요.",
    );
  }

  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const program = cell(row, idx.program);
    const isCenterTotal =
      program === "센터 합계" || cell(row, idx.center).endsWith("합계");
    // 기본: 프로그램 행만. includeCenterTotal / program=센터합계 → 합계 행만
    if (filters.includeCenterTotal || filters.program === "센터합계") {
      if (!isCenterTotal) continue;
    } else if (isCenterTotal) {
      continue;
    }
    if (
      filters.program &&
      filters.program !== "all" &&
      filters.program !== "센터합계" &&
      program !== filters.program
    ) {
      continue;
    }

    const date = normalizeOpsDate(cell(row, idx.date));
    const month = normalizeMonthKey(cell(row, idx.month) || date);
    const center = cell(row, idx.center);
    if (!matchesCenter(center, filters.center)) continue;
    if (filters.month && month !== filters.month) continue;
    if (!inDateRange(date, filters.dateFrom, filters.dateTo)) continue;

    rows.push({
      rowType: isCenterTotal ? "center_total" : "program",
      date,
      dateLabel: formatReadableDate(date),
      month,
      center,
      program,
      paidCount: cell(row, idx.paid),
      currentCount: cell(row, idx.current),
      sales: cell(row, idx.sales),
      salesNum: parseMoney(cell(row, idx.sales)),
      totalCost: cell(row, idx.totalCost),
      totalCostNum: parseMoney(cell(row, idx.totalCost)),
      netProfit: cell(row, idx.profit),
      netProfitNum: parseMoney(cell(row, idx.profit)),
      breakEven: cell(row, idx.bep),
      status: cell(row, idx.status),
      raw: Object.fromEntries(header.map((h, i) => [h || `col_${i}`, cell(row, i)])),
    });
  }

  // 프로그램 행과 센터 합계 행을 절대 같이 합산하지 않음
  const summary = {
    rowCount: rows.length,
    salesSum: rows.reduce((a, r) => a + (r.salesNum || 0), 0),
    costSum: rows.reduce((a, r) => a + (r.totalCostNum || 0), 0),
    profitSum: rows.reduce((a, r) => a + (r.netProfitNum || 0), 0),
    basis:
      filters.includeCenterTotal || filters.program === "센터합계"
        ? "센터 합계 행만 (프로그램 행 제외)"
        : "프로그램 행만 (센터 합계 행 제외)",
  };

  return {
    section: "profit" as const,
    header,
    columns: [
      "dateLabel",
      "month",
      "center",
      "program",
      "paidCount",
      "sales",
      "totalCost",
      "netProfit",
      "breakEven",
      "status",
    ],
    columnLabels: {
      dateLabel: "수업일",
      month: "월",
      center: "센터",
      program: "프로그램",
      paidCount: "실구매인원",
      sales: "매출",
      totalCost: "총비용",
      netProfit: "순이익",
      breakEven: "손익분기점",
      status: "손익상태",
    },
    rows,
    summary,
    fetchedAt,
    cached,
  };
}

export async function queryStudents(filters: OpsFilters) {
  const [rawRes, opsRes] = await Promise.all([
    readOpsSheetValues({
      sheetName: OPS_SHEETS.applicants,
      force: filters.force,
    }),
    readOpsSheetValues({ sheetName: OPS_SHEETS.ops, force: filters.force }),
  ]);
  if (!rawRes.values.length || !opsRes.values.length) {
    throw new Error("수강자/운영 시트를 읽지 못했습니다.");
  }

  const rawHeader = rawRes.values[0];
  const opsHeader = opsRes.values[0];
  const rawIdx = {
    order: findHeaderIndex(rawHeader, ["신청번호"]),
    name: findHeaderIndex(rawHeader, ["이름"]),
    phone: findHeaderIndex(rawHeader, ["전화번호"]),
    email: findHeaderIndex(rawHeader, ["이메일"]),
    className: findHeaderIndex(rawHeader, ["클래스"]),
    session: findHeaderIndex(rawHeader, ["회차"]),
    date: findHeaderIndex(rawHeader, ["날짜"]),
    center: findHeaderIndex(rawHeader, ["특강지역"]),
    reserve: findHeaderIndex(rawHeader, ["예약상태"]),
  };
  const opsIdx = {
    order: findHeaderIndex(opsHeader, ["신청번호"]),
    name: findHeaderIndex(opsHeader, ["이름"]),
    phone: findHeaderIndex(opsHeader, ["전화번호"]),
    email: findHeaderIndex(opsHeader, ["이메일"]),
    className: findHeaderIndex(opsHeader, ["실제 클래스", "클래스"]),
    session: findHeaderIndex(opsHeader, ["회차"]),
    date: findHeaderIndex(opsHeader, ["날짜"]),
    center: findHeaderIndex(opsHeader, ["특강지역"]),
    reserve: findHeaderIndex(opsHeader, ["예약상태"]),
    confirmed: findHeaderIndex(opsHeader, ["확정예약상태"]),
    payment: findHeaderIndex(opsHeader, ["입금상태"]),
    lastNotify: findHeaderIndex(opsHeader, ["마지막알림"]),
  };
  if (rawIdx.order < 0 || opsIdx.order < 0) {
    throw new Error("신청번호 열을 찾지 못했습니다.");
  }

  const opsByOrder = new Map<string, string[]>();
  for (let r = 1; r < opsRes.values.length; r++) {
    const row = opsRes.values[r];
    const order = cell(row, opsIdx.order);
    if (order) opsByOrder.set(order, row);
  }

  const rawByOrder = new Map<string, string[]>();
  for (let r = 1; r < rawRes.values.length; r++) {
    const row = rawRes.values[r];
    const order = cell(row, rawIdx.order);
    if (order) rawByOrder.set(order, row);
  }

  const seenOrders = new Set<string>();
  const rows: Record<string, string>[] = [];

  const pushMerged = (order: string, rawRow?: string[], opsRow?: string[]) => {
    if (!order || seenOrders.has(order)) return;
    seenOrders.add(order);
    const name =
      cell(opsRow || [], opsIdx.name) || cell(rawRow || [], rawIdx.name);
    const phone =
      cell(opsRow || [], opsIdx.phone) || cell(rawRow || [], rawIdx.phone);
    const email =
      cell(opsRow || [], opsIdx.email) || cell(rawRow || [], rawIdx.email);
    const className =
      cell(opsRow || [], opsIdx.className) ||
      cell(rawRow || [], rawIdx.className);
    const session =
      cell(opsRow || [], opsIdx.session) || cell(rawRow || [], rawIdx.session);
    const date = normalizeOpsDate(
      cell(opsRow || [], opsIdx.date) || cell(rawRow || [], rawIdx.date),
    );
    const center =
      cell(opsRow || [], opsIdx.center) || cell(rawRow || [], rawIdx.center);
    const reserve =
      cell(opsRow || [], opsIdx.reserve) || cell(rawRow || [], rawIdx.reserve);
    const confirmed = cell(opsRow || [], opsIdx.confirmed);
    const payment = cell(opsRow || [], opsIdx.payment);
    const lastNotify = cell(opsRow || [], opsIdx.lastNotify);

    const program = /진단/.test(className)
      ? "진단"
      : /스타트|턴/.test(className)
        ? "스타트·턴"
        : "특강";
    const stroke = className.replace(/\s*[AB]\s*\([^)]*\)\s*/g, "").trim();

    if (!matchesCenter(center, filters.center)) return;
    if (!inDateRange(date, filters.dateFrom, filters.dateTo)) return;
    if (filters.month && normalizeMonthKey(date) !== filters.month) return;
    if (
      filters.program &&
      filters.program !== "all" &&
      program !== filters.program
    ) {
      return;
    }
    if (filters.stroke && !className.includes(filters.stroke)) return;
    if (filters.session && session !== filters.session) return;
    if (
      filters.reservationStatus &&
      confirmed !== filters.reservationStatus &&
      reserve !== filters.reservationStatus
    ) {
      return;
    }
    if (filters.paymentStatus && payment !== filters.paymentStatus) return;
    if (!textSearch(`${name}${phone}${order}${className}`, filters.q)) return;

    rows.push({
      orderNumber: order,
      name,
      phone,
      email,
      center,
      date,
      dateLabel: formatReadableDate(date),
      session,
      className,
      program,
      stroke,
      reservationStatus: confirmed || reserve,
      paymentStatus: payment,
      lastNotify,
      source: opsRow ? (rawRow ? "운영+신청" : "운영") : "신청",
    });
  };

  for (const [order, opsRow] of opsByOrder) {
    pushMerged(order, rawByOrder.get(order), opsRow);
  }
  for (const [order, rawRow] of rawByOrder) {
    if (!opsByOrder.has(order)) pushMerged(order, rawRow, undefined);
  }

  rows.sort((a, b) =>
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
      "className",
      "program",
      "reservationStatus",
      "paymentStatus",
      "source",
    ],
    columnLabels: {
      orderNumber: "신청번호",
      name: "이름",
      phone: "전화번호",
      center: "센터",
      dateLabel: "수업일",
      session: "타임",
      className: "클래스",
      program: "프로그램",
      reservationStatus: "예약상태",
      paymentStatus: "입금상태",
      source: "출처",
    },
    rows,
    summary: { rowCount: rows.length },
    fetchedAt: opsRes.fetchedAt,
    cached: rawRes.cached && opsRes.cached,
  };
}

export async function queryAdvance(filters: OpsFilters) {
  const { values, fetchedAt, cached } = await readOpsSheetValues({
    sheetName: OPS_SHEETS.advance,
    force: filters.force,
  });
  if (!values.length) throw new Error("월별 사전예약 문자명단이 비어 있습니다.");
  const header = values[0];
  // 왼쪽 명단 블록만 사용 (오른쪽은 집계 패널)
  const idx = {
    phone: 0,
    name: 1,
    kind: 2,
    center: 3,
    stroke: 4,
    month: 6,
  };
  const targetMonthFromCell = cell(values[1] || [], idx.month); // G2 제어값
  const targetMonth =
    filters.month ||
    ( /^\d{4}-\d{2}$/.test(targetMonthFromCell) ? targetMonthFromCell : "");

  const rows = [];
  const countByCenter = new Map<string, number>();
  const countByStroke = new Map<string, number>();

  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const phone = cell(row, idx.phone);
    const name = cell(row, idx.name);
    const kind = cell(row, idx.kind);
    const center = cell(row, idx.center);
    const stroke = cell(row, idx.stroke);
    if (!phone && !name) continue;
    if (/취소/.test(kind) || /취소/.test(name)) continue;
    if (!phone || !/^01\d{8,9}$/.test(phone.replace(/\D/g, ""))) continue;

    // 시트는 G2 월 기준으로 이미 필터된 명단 — 추가 월 필터는 신청구분 매칭
    if (targetMonth) {
      const mm = targetMonth.slice(5, 7).replace(/^0/, "");
      if (kind && !kind.includes(`${mm}월`) && !kind.includes(targetMonth)) {
        // G2가 바뀌면 명단이 바뀌므로, kind가 비어있지 않은데 월이 다르면 스킵
        // 다만 현재 시트는 대부분 동일 월 라벨이므로 관대하게: kind에 '사전'만 있으면 통과
        if (!/사전/.test(kind)) continue;
      }
    }
    if (!matchesCenter(center, filters.center)) continue;
    if (filters.stroke && !stroke.includes(filters.stroke)) continue;
    if (!textSearch(`${name}${phone}${center}${stroke}`, filters.q)) continue;

    rows.push({
      phone,
      name,
      applyLabel: kind,
      month: targetMonth || normalizeMonthKey(kind),
      center,
      stroke,
    });
    countByCenter.set(center, (countByCenter.get(center) || 0) + 1);
    countByStroke.set(stroke || "(없음)", (countByStroke.get(stroke || "(없음)") || 0) + 1);
  }

  return {
    section: "advance" as const,
    columns: ["phone", "name", "applyLabel", "month", "center", "stroke"],
    columnLabels: {
      phone: "전화번호",
      name: "이름",
      applyLabel: "사전신청 월",
      month: "대상월",
      center: "센터",
      stroke: "영법",
    },
    rows,
    summary: {
      rowCount: rows.length,
      targetMonth: targetMonth || "(시트 G2 기준)",
      byCenter: [...countByCenter.entries()].map(([k, v]) => ({
        center: k,
        count: v,
      })),
      byStroke: [...countByStroke.entries()].map(([k, v]) => ({
        stroke: k,
        count: v,
      })),
    },
    fetchedAt,
    cached,
    note: "취소 포함 행은 제외했습니다. 대상 월은 시트 G2(대상 월)와 신청구분을 따릅니다.",
  };
}

export async function queryCoach(filters: OpsFilters) {
  const { values, fetchedAt, cached } = await readOpsSheetValues({
    sheetName: OPS_SHEETS.coach,
    force: filters.force,
  });
  if (values.length < 2) throw new Error("코치용 명단 시트가 비어 있습니다.");

  // 시트 구조: 1행 G/H/I = 날짜/타임/클래스 라벨, 2행 = 선택값 + A~E 헤더
  const metaDate = normalizeOpsDate(cell(values[1], 6));
  const metaSession = cell(values[1], 7);
  const metaClass = cell(values[1], 8);
  const header = values[1];

  const rows = [];
  for (let r = 2; r < values.length; r++) {
    const row = values[r];
    const name = cell(row, 0);
    if (!name) continue;
    const gender = cell(row, 1);
    const exp = cell(row, 2);
    const pain = cell(row, 3);
    const goal = cell(row, 4);
    const coach = cell(row, 5) || "미배정";

    if (filters.dateFrom || filters.dateTo) {
      if (!inDateRange(metaDate, filters.dateFrom, filters.dateTo)) continue;
    }
    if (filters.session && metaSession !== filters.session) continue;
    if (filters.stroke && !metaClass.includes(filters.stroke)) continue;
    if (filters.coach && filters.coach !== "미배정" && coach !== filters.coach) {
      continue;
    }
    if (filters.coach === "미배정" && coach !== "미배정") continue;
    if (!textSearch(`${name}${goal}${pain}`, filters.q)) continue;

    rows.push({
      name,
      gender,
      experience: exp,
      pain,
      goal,
      coach,
      date: metaDate,
      dateLabel: formatReadableDate(metaDate),
      session: metaSession,
      className: metaClass,
      center: filters.center || "(시트 선택값 기준)",
    });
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
    },
    rows,
    summary: {
      rowCount: rows.length,
      sheetDate: metaDate,
      sheetSession: metaSession,
      sheetClass: metaClass,
      note: "코치 배정 열이 비어 있으면 '미배정'으로 표시합니다. 날짜·타임·클래스는 시트 상단 선택값입니다.",
    },
    headerPreview: header,
    fetchedAt,
    cached,
  };
}

export async function queryAlimtalk(filters: OpsFilters) {
  const { centers, titles } = await getOpsCenterSheetMaps(filters.force);
  let sheetName = filters.alimtalkSheet || "";
  if (!sheetName && filters.center) {
    const hit = centers.find(
      (c) =>
        c.label === filters.center ||
        c.label.includes(filters.center!) ||
        filters.center!.includes(c.label),
    );
    sheetName = hit?.alimtalkSheets[0] || "";
  }
  if (!sheetName) {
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
      errorHint:
        "알림톡 시트를 선택하거나 센터를 골라 주세요. (조회만 하며 발송·상태 변경 없음)",
    };
  }
  if (!titles.includes(sheetName)) {
    throw new Error(`알림톡 시트를 찾을 수 없습니다: ${sheetName}`);
  }

  const { values, fetchedAt, cached } = await readOpsSheetValues({
    sheetName,
    force: filters.force,
  });
  if (!values.length) throw new Error("알림톡 시트가 비어 있습니다.");
  const header = values[0].map((h, i) => h || `열${i + 1}`);
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const obj: Record<string, string> = {};
    let empty = true;
    header.forEach((h, i) => {
      let v = cell(row, i);
      if (h.includes("특강일") || h.includes("날짜")) {
        const iso = normalizeOpsDate(v);
        if (iso) v = formatReadableDate(iso);
      }
      if (h.includes("휴대폰") || h.includes("전화")) {
        v = v.replace(/\D/g, "");
        if (v && !v.startsWith("0") && v.length >= 10) {
          // 이미 0이 있으면 유지
        }
      }
      obj[h] = v;
      if (v) empty = false;
    });
    if (empty) continue;
    if (Object.values(obj).some((v) => v.includes("발송 대상 없음"))) continue;
    if (filters.q && !textSearch(Object.values(obj).join(" "), filters.q)) {
      continue;
    }
    rows.push(obj);
  }

  return {
    section: "alimtalk" as const,
    sheetName,
    columns: header,
    columnLabels: Object.fromEntries(header.map((h) => [h, h])),
    rows,
    summary: {
      rowCount: rows.length,
      note: "조회·다운로드만 가능합니다. 원본 발송 상태를 바꾸거나 메시지를 보내지 않습니다.",
      centers,
    },
    fetchedAt,
    cached,
  };
}

export async function queryMeta(force = false) {
  if (force) clearOpsSheetCache();
  const { titles, centers } = await getOpsCenterSheetMaps(force);
  const profit = await readOpsSheetValues({
    sheetName: OPS_SHEETS.profit,
    range: "A1:D200",
    force,
  });
  const centersFromProfit = new Set<string>();
  const months = new Set<string>();
  for (let r = 1; r < profit.values.length; r++) {
    const center = cell(profit.values[r], 2).replace(/\s*합계\s*$/, "");
    const month = normalizeMonthKey(cell(profit.values[r], 1));
    if (center) centersFromProfit.add(center);
    if (month) months.add(month);
  }
  return {
    section: "meta" as const,
    spreadsheetId: process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "",
    titles,
    centers: [...centersFromProfit].sort((a, b) => a.localeCompare(b, "ko")),
    centerSheets: centers,
    months: [...months].sort(),
    programs: ["특강", "진단", "스타트·턴", "센터합계"],
    fetchedAt: profit.fetchedAt,
    cached: profit.cached,
  };
}
