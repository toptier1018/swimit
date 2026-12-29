import "server-only";
import {
  ARCHIVED_CLASS_SCHEDULES,
  CLASS_SCHEDULES,
  LEGACY_SHEET_CLASSES,
  LEGACY_VIP_DATES,
  buildSheetScheduleLink,
  toClassScheduleIsoDate,
  type ArchivedClassSchedule,
} from "@/lib/class-schedule-data";
import {
  findScheduleByDateAndCenter,
  inspectStoredSchedule,
  normalizeScheduleDate,
  type ScheduleError,
} from "@/lib/class-schedule-validation";
import { SCHEDULE_DATE_HEADER, SCHEDULE_ID_HEADER } from "@/lib/google-sheets";
import { fetchNotionPageByOrderNumber, resolveNotionPageSchedule } from "@/lib/notion-sheet-sync";
import { clearOpsSheetCache } from "@/lib/ops-admin/sheets-client";
import {
  getScheduleSheetsClient,
  listScheduleErrors,
  markScheduleErrorsResolved,
} from "@/lib/schedule-error-log";

const RAW_SHEET = process.env.GOOGLE_SHEETS_SHEET_NAME?.trim() || "스윔잇 수강자";
const OPS_SHEET = process.env.GOOGLE_SHEETS_OPS_SHEET_NAME?.trim() || "스윔잇 수강자 운영";
const VIP_SHEET = "스윔잇 vip";

type Table = { header: string[]; rows: { rowNumber: number; get: (name: string) => string }[] };

async function readTable(sheet: string): Promise<Table> {
  const { sheets, spreadsheetId } = getScheduleSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${sheet}'!A:AZ`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const values = res.data.values || [];
  const header = (values[0] || []).map((h) => String(h ?? "").trim());
  return {
    header,
    rows: values.slice(1).map((row, i) => ({
      rowNumber: i + 2,
      get: (name: string) => {
        const idx = header.indexOf(name);
        return idx < 0 ? "" : String(row[idx] ?? "").trim();
      },
    })),
  };
}

type Row = Table["rows"][number];

function inspectRow(row: Row): ScheduleError | null {
  return inspectStoredSchedule({
    orderNumber: row.get("신청번호"),
    receivedAt: row.get("접수일시"),
    classDate: row.get("날짜"),
    center: row.get("특강지역"),
  });
}

export type StoredScheduleRow = {
  orderNumber: string;
  name: string;
  phone: string;
  classDate: string;
  center: string;
  className: string;
  session: string;
  error: ScheduleError | null;
};

/** 신청번호별 저장된 일정 (운영 관리 알림톡 검증용) */
export async function loadStoredSchedules(): Promise<Map<string, StoredScheduleRow>> {
  const table = await readTable(OPS_SHEET);
  const map = new Map<string, StoredScheduleRow>();
  for (const row of table.rows) {
    const orderNumber = row.get("신청번호");
    if (!orderNumber || map.has(orderNumber)) continue;
    map.set(orderNumber, {
      orderNumber,
      name: row.get("이름"),
      phone: row.get("전화번호"),
      classDate: normalizeScheduleDate(row.get("날짜")),
      center: row.get("특강지역"),
      className: row.get("실제 클래스") || row.get("클래스"),
      session: row.get("회차"),
      error: inspectRow(row),
    });
  }
  return map;
}

export type ScheduleIssue = {
  orderNumber: string;
  source: string;
  rowNumber: number;
  name: string;
  classDate: string;
  center: string;
  className: string;
  code: string;
  detail: string;
  canRetry: boolean;
};

const isClosed = (s: string) => /취소|만료|환불|이월/.test(s);

/** 관리자 화면용: 현재 시트의 일정 오류 + 기록된 오류 */
export async function auditSchedules() {
  const [raw, ops, vip, records] = await Promise.all([
    readTable(RAW_SHEET),
    readTable(OPS_SHEET),
    readTable(VIP_SHEET).catch(() => ({ header: [], rows: [] }) as Table),
    listScheduleErrors(),
  ]);
  const closed = new Set(ops.rows.filter((r) => isClosed(r.get("확정예약상태"))).map((r) => r.get("신청번호")));
  const issues: ScheduleIssue[] = [];
  const inSheet = new Set<string>();

  for (const row of raw.rows) {
    const orderNumber = row.get("신청번호");
    if (!orderNumber) continue;
    inSheet.add(orderNumber);
    if (closed.has(orderNumber) || isClosed(row.get("예약상태"))) continue;
    const error = inspectRow(row);
    if (!error) continue;
    issues.push({
      orderNumber,
      source: row.get("예약상태") || RAW_SHEET,
      rowNumber: row.rowNumber,
      name: row.get("이름"),
      classDate: normalizeScheduleDate(row.get("날짜")) || row.get("날짜"),
      center: row.get("특강지역"),
      className: row.get("클래스"),
      code: error.code,
      detail: error.detail,
      canRetry: true,
    });
  }

  for (const row of vip.rows) {
    if ((!row.get("이름") && !row.get("전화번호")) || isClosed(row.get("확정예약상태"))) continue;
    const classDate = normalizeScheduleDate(row.get("날짜"));
    const received = normalizeScheduleDate(row.get("접수일시"));
    const center = row.get("특강지역");
    let problem: { code: string; detail: string } | null = null;
    if (!classDate) problem = { code: "SCHEDULE_INVALID_DATE", detail: "VIP 수업 날짜가 비어 있거나 연도가 없음" };
    else if (received && classDate < received) problem = { code: "SCHEDULE_IN_PAST", detail: `수업일 ${classDate}이 신청일 ${received}보다 이전` };
    else {
      // VIP 시트는 센터 표기가 달라 같은 날짜의 등록 수업이 있는지로 확인한다.
      const all: ArchivedClassSchedule[] = [...CLASS_SCHEDULES, ...ARCHIVED_CLASS_SCHEDULES];
      const known =
        all.some((s) => toClassScheduleIsoDate(s) === classDate) ||
        LEGACY_SHEET_CLASSES.some((l) => l.classDate === classDate) ||
        LEGACY_VIP_DATES.includes(classDate);
      if (!known) problem = { code: "SCHEDULE_NOT_FOUND", detail: `등록되지 않은 일정: ${classDate} ${center}` };
    }
    if (problem) {
      issues.push({ orderNumber: `VIP ${row.rowNumber}행`, source: "VIP", rowNumber: row.rowNumber, name: row.get("이름"), classDate: classDate || row.get("날짜"), center, className: row.get("실제 클래스") || row.get("클래스"), ...problem, canRetry: false });
    }
  }

  for (const r of records) {
    if (r.status !== "미처리" || inSheet.has(r.orderNumber)) continue;
    issues.push({ orderNumber: r.orderNumber, source: r.source, rowNumber: 0, name: "", classDate: r.classDate, center: "", className: r.classKey, code: r.code, detail: r.detail, canRetry: false });
  }

  const blocked = records.filter((r) => r.kind === "차단").slice(-20).reverse();
  console.log("[일정점검] 완료:", { issues: issues.length, blocked: blocked.length });
  return { issues, blocked };
}

function colLetter(index0: number) {
  let n = index0 + 1;
  let s = "";
  while (n > 0) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/**
 * 오류가 있는 행만 원래 신청 기록(일정 ID·Notion 신청 클래스)으로 다시 채운다.
 * 정상 행과 결제 상태는 건드리지 않는다.
 */
export async function reprocessSchedule(orderNumber: string) {
  const raw = await readTable(RAW_SHEET);
  const matches = raw.rows.filter((r) => r.get("신청번호") === orderNumber);
  if (matches.length !== 1) throw new Error("시트에서 신청 행을 하나로 찾지 못했습니다.");
  const row = matches[0];
  if (!inspectRow(row)) {
    await markScheduleErrorsResolved(orderNumber);
    return { changed: false, classDate: normalizeScheduleDate(row.get("날짜")), center: row.get("특강지역") };
  }

  const received = normalizeScheduleDate(row.get("접수일시"));
  const storedId = row.get(SCHEDULE_ID_HEADER);
  const storedDate = row.get(SCHEDULE_DATE_HEADER);
  let target: { classDate: string; center: string; className: string; session: string; lane: string } | null = null;

  if (storedId && storedDate) {
    const all: ArchivedClassSchedule[] = [...CLASS_SCHEDULES, ...ARCHIVED_CLASS_SCHEDULES];
    const s = all.find((item) => String(item.id) === storedId && toClassScheduleIsoDate(item) === storedDate);
    if (s) target = { classDate: storedDate, center: s.location, className: "", session: "", lane: "" };
  }
  if (!target) {
    const page = await fetchNotionPageByOrderNumber(orderNumber);
    if (!page) throw new Error("원래 신청 기록을 찾지 못했습니다. 시트에서 날짜와 센터를 직접 확인해 주세요.");
    const { check } = resolveNotionPageSchedule(page);
    if (!check.ok) throw new Error(`아직 일정을 확정할 수 없습니다: ${check.detail}`);
    target = check;
  }

  if (received && target.classDate < received) throw new Error("복구할 날짜가 신청일보다 이전입니다.");
  const current = normalizeScheduleDate(row.get("날짜"));
  if (current && current.slice(5) !== target.classDate.slice(5)) {
    throw new Error(`현재 날짜 ${current}와 원래 신청일 ${target.classDate}의 월·일이 달라 자동으로 바꾸지 않았습니다.`);
  }
  if (!findScheduleByDateAndCenter(target.classDate, target.center)) throw new Error("등록되지 않은 일정입니다.");

  const session = row.get("회차") || target.session || "1부";
  const updates: Record<string, string> = {
    날짜: target.classDate,
    특강지역: target.center,
    회차: session,
    링크: buildSheetScheduleLink({ session, lane: row.get("레인") || "미배정", isoDate: target.classDate }),
  };
  const currentClass = row.get("클래스");
  if (target.className && (!currentClass || currentClass.startsWith("["))) updates["클래스"] = target.className;

  const data = Object.entries(updates).map(([name, value]) => {
    const idx = raw.header.indexOf(name);
    if (idx < 0) throw new Error(`열을 찾지 못했습니다: ${name}`);
    return { range: `'${RAW_SHEET}'!${colLetter(idx)}${row.rowNumber}`, values: [[value]] };
  });
  const { sheets, spreadsheetId } = getScheduleSheetsClient();
  await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: "RAW", data } });
  console.log("[일정재처리] 완료:", { orderNumber, row: row.rowNumber, before: { date: row.get("날짜"), center: row.get("특강지역") }, after: updates });
  await markScheduleErrorsResolved(orderNumber);
  clearOpsSheetCache();
  return { changed: true, classDate: target.classDate, center: target.center };
}
