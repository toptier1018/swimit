import "server-only";
import { google } from "googleapis";
import {
  validateNewBooking,
  type ScheduleCheck,
  type ScheduleError,
  type ScheduleInput,
} from "@/lib/class-schedule-validation";

/** 일정 오류 기록 탭. 첫 오류가 생길 때 자동으로 만든다. */
export const SCHEDULE_ERROR_SHEET = "일정오류기록";
const HEADERS = ["기록일시", "구분", "경로", "신청번호", "오류코드", "상세", "신청클래스", "일정ID", "신청날짜", "처리상태"];
const MAX_BLOCKED_PER_DAY = 50;

export type ScheduleErrorRecord = {
  recordedAt: string;
  kind: string;
  source: string;
  orderNumber: string;
  code: string;
  detail: string;
  classKey: string;
  scheduleId: string;
  classDate: string;
  status: string;
};

export function getScheduleSheetsClient() {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  if (!clientEmail || !privateKey || !spreadsheetId) throw new Error("Google Sheets 환경변수가 없습니다.");
  const auth = new google.auth.GoogleAuth({
    credentials: { client_email: clientEmail, private_key: privateKey },
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return { sheets: google.sheets({ version: "v4", auth }), spreadsheetId };
}

type Client = ReturnType<typeof getScheduleSheetsClient>;

async function hasErrorSheet({ sheets, spreadsheetId }: Client) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: "sheets.properties.title" });
  return Boolean(meta.data.sheets?.some((s) => s.properties?.title === SCHEDULE_ERROR_SHEET));
}

async function readRows({ sheets, spreadsheetId }: Client): Promise<ScheduleErrorRecord[]> {
  const res = await sheets.spreadsheets.values.get({ spreadsheetId, range: `'${SCHEDULE_ERROR_SHEET}'!A2:J` });
  return (res.data.values || []).map((r) => {
    const v = (i: number) => String(r[i] ?? "").trim();
    return { recordedAt: v(0), kind: v(1), source: v(2), orderNumber: v(3), code: v(4), detail: v(5), classKey: v(6), scheduleId: v(7), classDate: v(8), status: v(9) };
  });
}

const clip = (v: unknown) => String(v ?? "").trim().slice(0, 200);
const recentlyLogged = new Map<string, number>();

/** 일정 오류를 기록한다. 기록 실패가 결제·신청 흐름을 깨지 않도록 예외를 던지지 않는다. */
export async function recordScheduleError(input: {
  kind: "차단" | "결제후오류";
  source: string;
  error: ScheduleError;
  orderNumber?: string;
  classKey?: unknown;
  scheduleId?: unknown;
  classDate?: unknown;
}): Promise<void> {
  const orderNumber = clip(input.orderNumber);
  const detail = clip(input.error.detail);
  console.error("[일정오류] 기록:", { kind: input.kind, source: input.source, orderNumber, code: input.error.code, detail });
  const memoKey = `${input.kind}|${orderNumber}|${input.error.code}|${orderNumber ? "" : detail}`;
  const last = recentlyLogged.get(memoKey);
  if (last && Date.now() - last < 10 * 60 * 1000) return;
  if (recentlyLogged.size > 500) recentlyLogged.clear();
  recentlyLogged.set(memoKey, Date.now());
  try {
    const client = getScheduleSheetsClient();
    const { sheets, spreadsheetId } = client;
    if (!(await hasErrorSheet(client))) {
      try {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: { requests: [{ addSheet: { properties: { title: SCHEDULE_ERROR_SHEET } } }] },
        });
      } catch (e) {
        if (!(await hasErrorSheet(client))) throw e;
      }
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${SCHEDULE_ERROR_SHEET}'!A1:J1`,
        valueInputOption: "RAW",
        requestBody: { values: [HEADERS] },
      });
    }
    const now = new Date(Date.now() + 9 * 3600000).toISOString().replace("T", " ").slice(0, 19);
    const rows = await readRows(client);
    if (input.kind === "결제후오류") {
      if (rows.some((r) => r.kind === input.kind && r.orderNumber === orderNumber && r.code === input.error.code && r.status === "미처리")) return;
    } else {
      const today = rows.filter((r) => r.kind === "차단" && r.recordedAt.startsWith(now.slice(0, 10)));
      if (today.length >= MAX_BLOCKED_PER_DAY || today.some((r) => r.detail === detail && r.source === input.source)) return;
    }
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `'${SCHEDULE_ERROR_SHEET}'!A:J`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [[now, input.kind, input.source, orderNumber, input.error.code, detail, clip(input.classKey), clip(input.scheduleId), clip(input.classDate), input.kind === "차단" ? "차단됨" : "미처리"]],
      },
    });
  } catch (e) {
    recentlyLogged.delete(memoKey);
    console.error("[일정오류] 시트 기록 실패:", e instanceof Error ? e.message : e);
  }
}

export async function listScheduleErrors(): Promise<ScheduleErrorRecord[]> {
  const client = getScheduleSheetsClient();
  return (await hasErrorSheet(client)) ? readRows(client) : [];
}

export async function markScheduleErrorsResolved(orderNumber: string): Promise<void> {
  const client = getScheduleSheetsClient();
  if (!(await hasErrorSheet(client))) return;
  const rows = await readRows(client);
  const data = rows
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.orderNumber === orderNumber && r.status === "미처리")
    .map(({ i }) => ({ range: `'${SCHEDULE_ERROR_SHEET}'!J${i + 2}`, values: [["처리완료"]] }));
  if (!data.length) return;
  await client.sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: client.spreadsheetId,
    requestBody: { valueInputOption: "RAW", data },
  });
}

/** 서버 신청·결제 전 검증. 실패하면 관리자 기록에 남긴다. */
export async function checkNewBookingOnServer(
  source: string,
  input: ScheduleInput,
  orderNumber?: string,
): Promise<ScheduleCheck> {
  const check = validateNewBooking(input);
  if (check.ok) {
    console.log("[일정검증] 통과:", { source, orderNumber, scheduleId: check.scheduleId, classDate: check.classDate, center: check.center, className: check.className });
  } else {
    await recordScheduleError({ kind: "차단", source, error: check, orderNumber, ...input });
  }
  return check;
}

/** 토스에서 이미 승인된 결제인지 확인 (승인 전 차단 시 기존 결제 보호용) */
export async function isTossPaymentAlreadyDone(paymentKey: string, orderId: string, secretKey = process.env.TOSS_SECRET_KEY): Promise<boolean> {
  if (!secretKey) return false;
  try {
    const res = await fetch(`https://api.tosspayments.com/v1/payments/${encodeURIComponent(paymentKey)}`, {
      headers: { Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}` },
    });
    const data = await res.json().catch(() => null);
    return res.ok && data?.status === "DONE" && String(data?.orderId) === orderId;
  } catch {
    return false;
  }
}
