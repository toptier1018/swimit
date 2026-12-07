/**
 * 운영 시트 수식·헤더 분석 (읽기 전용)
 */
import fs from "fs";
import { google } from "googleapis";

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
    }
    e[k] = v.replace(/\\n/g, "\n");
  }
  return e;
}
function merge(...parts: Record<string, string>[]) {
  const o: Record<string, string> = {};
  for (const p of parts) {
    for (const [k, v] of Object.entries(p)) if (String(v || "").trim()) o[k] = v;
  }
  return o;
}

const env = merge(
  loadEnvFile(".env"),
  loadEnvFile(".env.local"),
  loadEnvFile(".env.vercel.local"),
  loadEnvFile(".env.production.local"),
);
const id = "1lAgHymKYUKOnxd4q4ZmhppfPVNFfDyt2_uc4bFYqsbI";
const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: env.GOOGLE_CLIENT_EMAIL,
    private_key: env.GOOGLE_PRIVATE_KEY,
  },
  scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
});
const sheets = google.sheets({ version: "v4", auth });

async function getValues(tab: string, range: string, render: "FORMULA" | "FORMATTED_VALUE") {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: id,
    range: `'${tab.replace(/'/g, "''")}'!${range}`,
    valueRenderOption: render,
  });
  return res.data.values || [];
}

function summarizeFormulas(rows: string[][], maxSamples = 8) {
  const samples: { cell: string; formula: string }[] = [];
  const fnCounts = new Map<string, number>();
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < (rows[r] || []).length; c++) {
      const v = String(rows[r][c] || "");
      if (!v.startsWith("=")) continue;
      const fns = v.match(/[A-Z]+\(/g) || [];
      for (const f of fns) {
        const name = f.slice(0, -1);
        fnCounts.set(name, (fnCounts.get(name) || 0) + 1);
      }
      if (samples.length < maxSamples) {
        const col = String.fromCharCode(65 + (c % 26));
        samples.push({ cell: `${col}${r + 1}`, formula: v.slice(0, 220) });
      }
    }
  }
  return {
    formulaCells: [...fnCounts.values()].reduce((a, b) => a + b, 0) || samples.length,
    functions: [...fnCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20),
    samples,
  };
}

const targets = [
  { tab: "특강·진단 손익관리", range: "A1:Z40" },
  { tab: "스윔잇 수강자", range: "A1:Z3" },
  { tab: "스윔잇 수강자 운영", range: "A1:Z5" },
  { tab: "월별 사전예약 문자명단", range: "A1:K40" },
  { tab: "코치용 명단", range: "A1:L30" },
  { tab: "스윔잇 vip", range: "A1:T3" },
  { tab: "서울 송파 · 헬스보이짐 확정 수강자", range: "A1:L30" },
  { tab: "서울 송파 · 헬스보이짐 예약확정알림톡", range: "A1:G30" },
  { tab: "부산 조이풀 확정 수강자", range: "A1:L30" },
  { tab: "부산 조이풀 예약확정알림톡발송", range: "A1:G20" },
  { tab: "목동 특강 예약확정알림톡발송", range: "A1:G20" },
  { tab: "목동 예약대기", range: "A1:L20" },
];

const report: any[] = [];

for (const t of targets) {
  console.log("\n====", t.tab, "====");
  try {
    const formulas = await getValues(t.tab, t.range, "FORMULA");
    const formatted = await getValues(t.tab, t.range, "FORMATTED_VALUE");
    console.log("header(formatted):", JSON.stringify(formatted[0]));
    if (formatted[1]) console.log("row2:", JSON.stringify(formatted[1]));
    const sum = summarizeFormulas(formulas);
    console.log("functions:", sum.functions);
    for (const s of sum.samples) console.log(" ", s.cell, s.formula);
    report.push({ tab: t.tab, header: formatted[0], ...sum });
  } catch (e: any) {
    console.error("FAIL", t.tab, e?.message || e);
    report.push({ tab: t.tab, error: e?.message || String(e) });
  }
}

// 손익 행의 수식 열별 샘플 (H,O,R,S 등)
console.log("\n==== 손익 열별 수식 (2~6행) ====");
const profitF = await getValues("특강·진단 손익관리", "A1:Z8", "FORMULA");
const headers = profitF[0] || [];
for (let c = 0; c < headers.length; c++) {
  const formulasInCol = [];
  for (let r = 1; r < Math.min(profitF.length, 6); r++) {
    const v = String(profitF[r]?.[c] || "");
    if (v.startsWith("=")) formulasInCol.push(`R${r + 1}:${v.slice(0, 160)}`);
  }
  if (formulasInCol.length) {
    console.log(String.fromCharCode(65 + c), headers[c], formulasInCol[0]);
  }
}

fs.writeFileSync(
  "docs/OPS_FORMULA_ANALYSIS.json",
  JSON.stringify(report, null, 2),
  "utf8",
);
console.log("\nWrote docs/OPS_FORMULA_ANALYSIS.json");
