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
  for (const p of parts)
    for (const [k, v] of Object.entries(p)) if (String(v || "").trim()) o[k] = v;
  return o;
}
const env = merge(
  loadEnvFile(".env"),
  loadEnvFile(".env.local"),
  loadEnvFile(".env.vercel.local"),
  loadEnvFile(".env.production.local"),
);
const id = "1lAgHymKYUKOnxd4q4ZmhppfPVNFfDyt2_uc4bFYqsbI";
const sheets = google.sheets({
  version: "v4",
  auth: new google.auth.GoogleAuth({
    credentials: {
      client_email: env.GOOGLE_CLIENT_EMAIL,
      private_key: env.GOOGLE_PRIVATE_KEY,
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  }),
});

async function formula(tab: string, cell: string) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: id,
    range: `'${tab.replace(/'/g, "''")}'!${cell}`,
    valueRenderOption: "FORMULA",
  });
  return String(res.data.values?.[0]?.[0] || "");
}

const jobs = [
  ["특강·진단 손익관리", "N2"],
  ["특강·진단 손익관리", "S2"],
  ["월별 사전예약 문자명단", "A2"],
  ["코치용 명단", "A2"],
  ["서울 송파 · 헬스보이짐 확정 수강자", "A3"],
  ["서울 송파 · 헬스보이짐 예약확정알림톡", "A1"],
  ["부산 조이풀 예약확정알림톡발송", "A1"],
  ["목동 예약대기", "A2"],
];

const out: Record<string, string> = {};
for (const [tab, cell] of jobs) {
  const f = await formula(tab, cell);
  out[`${tab}!${cell}`] = f;
  console.log("\n###", tab, cell, "len", f.length);
  console.log(f);
}

fs.writeFileSync("docs/OPS_FORMULA_FULL.txt", Object.entries(out).map(([k,v]) => `\n===== ${k} =====\n${v}\n`).join(""), "utf8");
console.log("\nwrote docs/OPS_FORMULA_FULL.txt");
