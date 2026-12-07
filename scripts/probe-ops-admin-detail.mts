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
const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: env.GOOGLE_CLIENT_EMAIL,
    private_key: env.GOOGLE_PRIVATE_KEY,
  },
  scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
});
const sheets = google.sheets({ version: "v4", auth });
const id = "1lAgHymKYUKOnxd4q4ZmhppfPVNFfDyt2_uc4bFYqsbI";

async function get(tab: string, range: string) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: id,
    range: `'${tab.replace(/'/g, "''")}'!${range}`,
    valueRenderOption: "FORMATTED_VALUE",
  });
  return res.data.values || [];
}

// 손익: 프로그램 값 분포 + 합계행 패턴
const profit = await get("특강·진단 손익관리", "A1:Z80");
const programs = new Map<string, number>();
for (let r = 1; r < profit.length; r++) {
  const prog = String(profit[r][3] || "").trim() || "(empty)";
  programs.set(prog, (programs.get(prog) || 0) + 1);
}
console.log("손익 프로그램 값:", [...programs.entries()]);
console.log("손익 sample rows (date,month,center,program,paid,sales,profit,status):");
for (const r of profit.slice(1, 15)) {
  console.log(
    [r[0], r[1], r[2], r[3], r[15], r[17], r[21], r[25]].join(" | "),
  );
}

// 사전예약 더 보기
const adv = await get("월별 사전예약 문자명단", "A1:K30");
console.log("\n사전예약 headers:", adv[0]);
console.log("사전예약 rows:");
for (const r of adv.slice(1, 20)) console.log(JSON.stringify(r));

// 코치용 명단 구조
const coach = await get("코치용 명단", "A1:L40");
console.log("\n코치용 rows:");
for (const r of coach.slice(0, 25)) console.log(JSON.stringify(r));

// 알림톡 실제 대상 있는 시트 찾기
const tabs = [
  "서울 송파 · 헬스보이짐 예약확정알림톡",
  "목동 특강 예약확정알림톡발송",
  "서울 은평 · 북한산힐스테이트3차 예약확정알림톡",
];
for (const t of tabs) {
  const rows = await get(t, "A1:F15");
  console.log(`\n알림톡 ${t}:`, rows.length);
  for (const r of rows.slice(0, 8)) console.log(JSON.stringify(r));
}
