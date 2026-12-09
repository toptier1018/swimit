/**
 * 「스윔잇 특강 수강자」→ 「정규 과정 사전 예약자」탭
 * /3week 무료 사전 신청자를 저장한다.
 */
import "server-only";
import { google } from "googleapis";
import {
  THREE_WEEK_AMOUNT,
  THREE_WEEK_ORDER_NAME,
  THREE_WEEK_SESSION_TIME,
} from "@/lib/three-week/constants";

export const THREE_WEEK_PREBOOK_TAB =
  process.env.THREE_WEEK_PREBOOK_SHEET_TAB?.trim() || "정규 과정 사전 예약자";

/** 헤더 1행 (A1:K1) */
export const THREE_WEEK_PREBOOK_HEADERS = [
  "접수일시",
  "신청번호",
  "이름",
  "전화번호",
  "코치",
  "센터",
  "희망일정",
  "일정조율",
  "상태",
  "금액",
  "비고",
] as const;

export type ThreeWeekPrebookRow = {
  receivedAt: string;
  orderNumber: string;
  name: string;
  phone: string;
  coach: string;
  center: string;
  slotsText: string;
  flexibility: string;
  status?: string;
  amount?: number;
  note?: string;
};

function getSpreadsheetId(): string {
  return (process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "").trim();
}

function getSheetsClient() {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey) {
    throw new Error("GOOGLE_CLIENT_EMAIL / GOOGLE_PRIVATE_KEY 미설정");
  }
  const auth = new google.auth.GoogleAuth({
    credentials: { client_email: clientEmail, private_key: privateKey },
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

function formatPhoneForSheet(digits: string): string {
  const d = String(digits || "").replace(/\D/g, "");
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return d;
}

function flexibilityLabel(value: string): string {
  if (value === "selected_only") return "선택 일정만";
  if (value === "other_ok") return "다른 일정도 가능";
  return value || "";
}

export function formatThreeWeekSlotsForSheet(
  slots: { week1: string; week2: string; week3: string }[],
): string {
  return (slots || [])
    .map(
      (s) =>
        `${s.week1} / ${s.week2} / ${s.week3} (${THREE_WEEK_SESSION_TIME})`,
    )
    .join(" | ");
}

function toRowValues(input: ThreeWeekPrebookRow): string[] {
  const amount = Number.isFinite(input.amount)
    ? Number(input.amount)
    : THREE_WEEK_AMOUNT;
  return [
    input.receivedAt || "",
    input.orderNumber || "",
    input.name || "",
    formatPhoneForSheet(input.phone),
    input.coach || "",
    input.center || "",
    input.slotsText || "",
    flexibilityLabel(input.flexibility),
    input.status || "사전신청완료·개설검토중",
    String(amount),
    input.note || THREE_WEEK_ORDER_NAME,
  ];
}

export async function ensureThreeWeekPrebookHeader(): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  if (!spreadsheetId) throw new Error("GOOGLE_SHEETS_SPREADSHEET_ID 미설정");

  const sheets = getSheetsClient();
  const tab = THREE_WEEK_PREBOOK_TAB;
  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${tab}'!A1:K1`,
  });
  const row = (existing.data.values?.[0] || []).map((v) =>
    String(v || "").trim(),
  );
  const ok = THREE_WEEK_PREBOOK_HEADERS.every((h, i) => row[i] === h);
  if (ok) return;

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${tab}'!A1:K1`,
    valueInputOption: "RAW",
    requestBody: { values: [[...THREE_WEEK_PREBOOK_HEADERS]] },
  });
  console.log("[정규과정사전예약시트] 헤더 작성:", { tab });
}

/** 신청번호(B열) 기준 upsert */
export async function upsertThreeWeekPrebookRow(
  input: ThreeWeekPrebookRow,
): Promise<
  | { success: true; action: "update" | "append" }
  | { success: false; error: string }
> {
  try {
    const spreadsheetId = getSpreadsheetId();
    if (!spreadsheetId) {
      return { success: false, error: "GOOGLE_SHEETS_SPREADSHEET_ID 미설정" };
    }
    if (!input.orderNumber?.trim() || !input.name?.trim()) {
      return { success: false, error: "신청번호/이름 필요" };
    }

    const sheets = getSheetsClient();
    const tab = THREE_WEEK_PREBOOK_TAB;
    await ensureThreeWeekPrebookHeader();

    const list = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${tab}'!A1:K`,
    });
    const values = list.data.values || [];
    const orderId = String(input.orderNumber).trim();
    let targetRow: number | null = null;
    for (let i = 1; i < values.length; i += 1) {
      if (String(values[i]?.[1] || "").trim() === orderId) {
        targetRow = i + 1;
        break;
      }
    }

    const row = toRowValues(input);
    if (targetRow) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${tab}'!A${targetRow}:K${targetRow}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [row] },
      });
      console.log("[정규과정사전예약시트] 행 갱신:", {
        orderId,
        targetRow,
        tab,
      });
      return { success: true, action: "update" };
    }

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `'${tab}'!A1:K`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row] },
    });
    console.log("[정규과정사전예약시트] 행 추가:", { orderId, tab });
    return { success: true, action: "append" };
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "정규 과정 사전 예약자 시트 저장 실패";
    console.error("[정규과정사전예약시트] 예외:", message);
    return { success: false, error: message };
  }
}
