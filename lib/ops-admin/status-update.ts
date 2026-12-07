import "server-only";
import { google } from "googleapis";
import { OPS_SHEETS, OPS_SPREADSHEET_ID } from "@/lib/ops-admin/constants";
import { findHeaderIndex } from "@/lib/ops-admin/mapping";
import { clearOpsSheetCache } from "@/lib/ops-admin/sheets-client";

const ALLOWED_FIELDS = {
  confirmedStatus: "확정예약상태",
  paymentStatus: "입금상태",
  lastNotify: "마지막알림",
  changeClass: "변경클래스",
  refundType: "환불유형",
  refundAmount: "환불금액",
} as const;

export type StatusPatch = Partial<{
  confirmedStatus: string;
  paymentStatus: string;
  lastNotify: string;
  changeClass: string;
  refundType: string;
  refundAmount: string;
}>;

function getWritableClient() {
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

function colLetter(index0: number) {
  let n = index0 + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** 신청번호로 운영 시트의 입력 열만 갱신 (수식 열 금지) */
export async function updateOpsStatusByOrderNumber(params: {
  orderNumber: string;
  patch: StatusPatch;
  actor: string;
}) {
  const order = String(params.orderNumber || "").trim();
  if (!order) throw new Error("신청번호가 필요합니다.");
  if (order.startsWith("VIP-")) {
    throw new Error("VIP 행은 신청번호 기준 자동 갱신 대상이 아닙니다.");
  }

  const sheets = getWritableClient();
  const tab = OPS_SHEETS.ops;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: OPS_SPREADSHEET_ID,
    range: `'${tab}'!A1:Z`,
    valueRenderOption: "FORMATTED_VALUE",
  });
  const values = res.data.values || [];
  if (!values.length) throw new Error("운영 시트가 비어 있습니다.");
  const header = values[0];
  const orderIdx = findHeaderIndex(header, ["신청번호"]);
  if (orderIdx < 0) throw new Error("신청번호 열을 찾지 못했습니다.");

  let rowNumber: number | null = null;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][orderIdx] || "").trim() === order) {
      rowNumber = i + 1;
      break;
    }
  }
  if (!rowNumber) {
    throw new Error(`운영 시트에서 신청번호를 찾지 못했습니다: ${order}`);
  }

  const data: { range: string; values: string[][] }[] = [];
  const changed: Record<string, string> = {};
  for (const [key, headerName] of Object.entries(ALLOWED_FIELDS)) {
    const val = params.patch[key as keyof StatusPatch];
    if (val === undefined) continue;
    const colIdx = findHeaderIndex(header, [headerName]);
    if (colIdx < 0) {
      throw new Error(`열을 찾지 못했습니다: ${headerName}`);
    }
    const a1 = `'${tab}'!${colLetter(colIdx)}${rowNumber}`;
    data.push({ range: a1, values: [[String(val)]] });
    changed[headerName] = String(val);
  }
  if (!data.length) throw new Error("변경할 입력 값이 없습니다.");

  console.log("[운영엔진] 상태 변경:", {
    order,
    rowNumber,
    actor: params.actor,
    changed,
  });

  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: OPS_SPREADSHEET_ID,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data,
    },
  });

  // 이력: 이벤트성으로 운영 메모 불가 → 별도 로그 시트 시도 (실패해도 본 갱신은 유지)
  try {
    await sheets.spreadsheets.values.append({
      spreadsheetId: OPS_SPREADSHEET_ID,
      range: `'운영변경이력'!A:E`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [
          [
            new Date().toISOString(),
            params.actor,
            order,
            JSON.stringify(changed),
            `row=${rowNumber}`,
          ],
        ],
      },
    });
  } catch (e: any) {
    console.warn(
      "[운영엔진] 이력 시트 기록 실패(본문 변경은 완료):",
      e?.message || e,
    );
  }

  clearOpsSheetCache();
  return { ok: true as const, orderNumber: order, rowNumber, changed };
}
