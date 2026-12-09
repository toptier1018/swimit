/**
 * 「스윔잇 특강 수강자」스프레드시트 → 「4주 과정 신청자」탭
 * /regular-pay 결제 완료자를 전용 탭에도 남긴다.
 */
import "server-only";
import { google } from "googleapis";

export const REGULAR_CLASS_APPLICANT_TAB =
  process.env.REGULAR_CLASS_APPLICANT_SHEET_TAB?.trim() || "4주 과정 신청자";

const DEFAULT_AMOUNT = 390_000;
const DEFAULT_NOTE = "스윔잇 4주 정규반";

/** 헤더 1행 (A1:L1) */
export const REGULAR_CLASS_APPLICANT_HEADERS = [
  "접수일시",
  "신청번호",
  "이름",
  "전화번호",
  "수영경력",
  "통증부위",
  "나의각오",
  "금액",
  "예약상태",
  "확정예약상태",
  "입금상태",
  "비고",
] as const;

export type RegularClassApplicantRow = {
  receivedAt: string;
  orderNumber: string;
  name: string;
  phone: string;
  swimmingExperience: string;
  painAreas: string;
  resolution: string;
  amount?: number;
  reservationStatus?: string;
  confirmedStatus?: string;
  paymentStatus?: string;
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

function toRowValues(input: RegularClassApplicantRow): string[] {
  const amount = Number.isFinite(input.amount)
    ? Number(input.amount)
    : DEFAULT_AMOUNT;
  return [
    input.receivedAt || "",
    input.orderNumber || "",
    input.name || "",
    formatPhoneForSheet(input.phone),
    input.swimmingExperience || "",
    input.painAreas || "",
    input.resolution || "",
    String(amount),
    input.reservationStatus || "결제완료",
    input.confirmedStatus || "예약확정",
    input.paymentStatus || "입금완료",
    input.note || DEFAULT_NOTE,
  ];
}

export async function ensureRegularClassApplicantHeader(): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  if (!spreadsheetId) throw new Error("GOOGLE_SHEETS_SPREADSHEET_ID 미설정");

  const sheets = getSheetsClient();
  const tab = REGULAR_CLASS_APPLICANT_TAB;
  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${tab}'!A1:L1`,
  });
  const row = (existing.data.values?.[0] || []).map((v) => String(v || "").trim());
  const ok = REGULAR_CLASS_APPLICANT_HEADERS.every((h, i) => row[i] === h);
  if (ok) return;

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${tab}'!A1:L1`,
    valueInputOption: "RAW",
    requestBody: { values: [[...REGULAR_CLASS_APPLICANT_HEADERS]] },
  });
  console.log("[4주과정신청자시트] 헤더 작성:", { tab });
}

/**
 * 신청번호(B열) 기준 upsert
 */
export async function upsertRegularClassApplicantRow(
  input: RegularClassApplicantRow,
): Promise<{ success: true; action: "update" | "append" } | { success: false; error: string }> {
  try {
    const spreadsheetId = getSpreadsheetId();
    if (!spreadsheetId) {
      return { success: false, error: "GOOGLE_SHEETS_SPREADSHEET_ID 미설정" };
    }
    if (!input.orderNumber?.trim() || !input.name?.trim()) {
      return { success: false, error: "신청번호/이름 필요" };
    }

    const sheets = getSheetsClient();
    const tab = REGULAR_CLASS_APPLICANT_TAB;
    await ensureRegularClassApplicantHeader();

    const list = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${tab}'!A1:L`,
    });
    const values = list.data.values || [];
    const orderId = String(input.orderNumber).trim();
    let targetRow: number | null = null;
    for (let i = 1; i < values.length; i += 1) {
      if (String(values[i]?.[1] || "").trim() === orderId) {
        targetRow = i + 1; // 1-indexed sheet row
        break;
      }
    }

    const row = toRowValues(input);
    if (targetRow) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${tab}'!A${targetRow}:L${targetRow}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [row] },
      });
      console.log("[4주과정신청자시트] 행 갱신:", { orderId, targetRow, tab });
      return { success: true, action: "update" };
    }

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `'${tab}'!A1:L`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row] },
    });
    console.log("[4주과정신청자시트] 행 추가:", { orderId, tab });
    return { success: true, action: "append" };
  } catch (e) {
    const message = e instanceof Error ? e.message : "4주 과정 신청자 시트 저장 실패";
    console.error("[4주과정신청자시트] 예외:", message);
    return { success: false, error: message };
  }
}
