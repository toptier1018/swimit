import "server-only";
import { google } from "googleapis";
import { OPS_SHEETS, OPS_SPREADSHEET_ID } from "@/lib/ops-admin/constants";
import { normalizeOpsDate } from "@/lib/ops-admin/dates";
import { clearOpsSheetCache } from "@/lib/ops-admin/sheets-client";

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

/** 손익관리 시트의 무료초대 인원(수동 입력 열)만 갱신 */
export async function updateFreeInvites(params: {
  date: string;
  center: string;
  program: string;
  freeInvites: number;
  actor: string;
}) {
  const date = normalizeOpsDate(params.date);
  const center = params.center.replace(/\s*합계\s*$/, "").trim();
  const program = params.program.trim();
  const free = Math.max(0, Math.floor(Number(params.freeInvites) || 0));
  if (!date || !center || !program) {
    throw new Error("날짜·센터·프로그램이 필요합니다.");
  }
  if (program === "센터 합계") {
    throw new Error("센터 합계 행에는 무료초대를 직접 넣지 않습니다.");
  }

  const sheets = getWritableClient();
  const tab = OPS_SHEETS.profit;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: OPS_SPREADSHEET_ID,
    range: `'${tab}'!A1:Z`,
    valueRenderOption: "FORMATTED_VALUE",
  });
  const values = res.data.values || [];
  if (!values.length) throw new Error("손익관리 시트가 비어 있습니다.");
  const header = values[0];
  const idx = (name: string) =>
    header.findIndex((x) => String(x || "").trim() === name);
  const iDate = idx("날짜");
  const iCenter =
    idx("센터 · 확정 명단") >= 0 ? idx("센터 · 확정 명단") : idx("센터");
  const iProg = idx("프로그램");
  const iFree = idx("무료초대 인원");
  if (iDate < 0 || iCenter < 0 || iProg < 0 || iFree < 0) {
    throw new Error("손익관리 헤더(날짜/센터/프로그램/무료초대 인원)를 찾지 못했습니다.");
  }

  let rowNumber: number | null = null;
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const d = normalizeOpsDate(row[iDate]);
    const c = String(row[iCenter] || "")
      .replace(/\s*합계\s*$/, "")
      .trim();
    const p = String(row[iProg] || "").trim();
    if (d === date && c === center && p === program) {
      rowNumber = i + 1;
      break;
    }
  }
  if (!rowNumber) {
    throw new Error(
      `손익 행을 찾지 못했습니다: ${date} / ${center} / ${program}`,
    );
  }

  const a1 = `'${tab}'!${colLetter(iFree)}${rowNumber}`;
  console.log("[운영엔진] 무료초대 갱신:", {
    actor: params.actor,
    date,
    center,
    program,
    free,
    a1,
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId: OPS_SPREADSHEET_ID,
    range: a1,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[free]] },
  });

  clearOpsSheetCache();
  return { ok: true as const, date, center, program, freeInvites: free, rowNumber };
}
