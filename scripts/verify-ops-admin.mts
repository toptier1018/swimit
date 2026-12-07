import fs from "fs";
import assert from "node:assert/strict";
import { google } from "googleapis";
import { normalizeOpsDate, formatReadableDate } from "../lib/ops-admin/dates.ts";
import { discoverCenterSheets } from "../lib/ops-admin/mapping.ts";
import { buildCsv } from "../lib/ops-admin/export.ts";

function loadEnvFile(p: string) {
  const e: Record<string, string> = {};
  if (!fs.existsSync(p)) return e;
  const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i++];
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const eq = line.indexOf("=");
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1);
    if (v.startsWith('"')) {
      if (v.length >= 2 && v.endsWith('"')) v = v.slice(1, -1);
      else {
        v = v.slice(1);
        while (i < lines.length) {
          const n = lines[i++];
          if (n.endsWith('"')) {
            v += "\n" + n.slice(0, -1);
            break;
          }
          v += "\n" + n;
        }
      }
    } else if (v.startsWith("'") && v.endsWith("'")) v = v.slice(1, -1);
    e[k] = v.replace(/\\n/g, "\n");
  }
  return e;
}
function mergeEnv(...parts: Record<string, string>[]) {
  const out: Record<string, string> = {};
  for (const part of parts) {
    for (const [k, v] of Object.entries(part)) {
      if (String(v || "").trim()) out[k] = v;
    }
  }
  return out;
}

const env = mergeEnv(
  loadEnvFile(".env"),
  loadEnvFile(".env.vercel.local"),
  loadEnvFile(".env.production.local"),
);

assert.equal(normalizeOpsDate("2026-12-19"), "2026-12-19");
assert.equal(normalizeOpsDate("2026. 12. 19"), "2026-12-19");
assert.equal(formatReadableDate("2026-12-19"), "2026년 12월 19일");
assert.equal(normalizeOpsDate(46015), "2025-12-24"); // Sheets serial 검증

const centers = discoverCenterSheets([
  "서울 송파 · 헬스보이짐 확정 수강자",
  "서울 송파 · 헬스보이짐 예약확정알림톡",
  "목동 특강 예약확정알림톡발송",
]);
assert.ok(centers.some((c) => c.label.includes("송파")));

const csv = buildCsv({
  columns: ["phone", "name"],
  columnLabels: { phone: "전화번호", name: "이름" },
  rows: [{ phone: "01012345678", name: "테스트" }],
});
assert.ok(csv.startsWith("\uFEFF"));
assert.ok(csv.includes("01012345678"));

const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: env.GOOGLE_CLIENT_EMAIL,
    private_key: env.GOOGLE_PRIVATE_KEY,
  },
  scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
});
const sheets = google.sheets({ version: "v4", auth });
const id = env.GOOGLE_SHEETS_SPREADSHEET_ID;

const profit = await sheets.spreadsheets.values.get({
  spreadsheetId: id,
  range: "'특강·진단 손익관리'!A1:Z200",
  valueRenderOption: "FORMATTED_VALUE",
});
const profitRows = profit.data.values || [];
let prog = 0;
let total = 0;
for (const r of profitRows.slice(1)) {
  if (String(r[3] || "") === "센터 합계") total += 1;
  else if (String(r[3] || "").trim()) prog += 1;
}
assert.ok(prog > 0 && total > 0);
console.log("손익 프로그램행", prog, "센터합계행", total, "(중복 합산 금지 확인용)");

const ops = await sheets.spreadsheets.values.get({
  spreadsheetId: id,
  range: "'스윔잇 수강자 운영'!A1:T5",
  valueRenderOption: "FORMATTED_VALUE",
});
assert.ok((ops.data.values || [])[0]?.includes("신청번호"));

const adv = await sheets.spreadsheets.values.get({
  spreadsheetId: id,
  range: "'월별 사전예약 문자명단'!A1:E20",
  valueRenderOption: "FORMATTED_VALUE",
});
assert.equal((adv.data.values || [])[0]?.[0], "전화번호");

console.log("verify-ops-admin: OK");
