import fs from "fs";
import { google } from "googleapis";

/** .env 로더 — 따옴표 안 여러 줄(PRIVATE_KEY) 지원 */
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
      if (v.length >= 2 && v.endsWith('"')) {
        v = v.slice(1, -1);
      } else {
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
    } else if (v.startsWith("'") && v.endsWith("'")) {
      v = v.slice(1, -1);
    }
    e[k] = v.replace(/\\n/g, "\n");
  }
  return e;
}

function mergeEnv(...parts: Record<string, string>[]) {
  const out: Record<string, string> = {};
  for (const part of parts) {
    for (const [k, v] of Object.entries(part)) {
      if (v === undefined || v === null) continue;
      const trimmed = String(v).trim();
      // production.local 등에 빈 "" 가 있어 .env 값을 덮어쓰지 않음
      if (!trimmed) continue;
      out[k] = v;
    }
  }
  return out;
}

const env = mergeEnv(
  loadEnvFile(".env"),
  loadEnvFile(".env.vercel.local"),
  loadEnvFile(".env.production.local"),
);

const email = env.GOOGLE_CLIENT_EMAIL;
const key = env.GOOGLE_PRIVATE_KEY || "";
const envId = env.GOOGLE_SHEETS_SPREADSHEET_ID || "";
const targetId = "1lAgHymKYUKOnxd4q4ZmhppfPVNFfDyt2_uc4bFYqsbI";

console.log("env spreadsheet:", envId);
console.log("target spreadsheet:", targetId);
console.log("same?", envId === targetId);
console.log("email:", email ? `${email.slice(0, 18)}…` : "missing");
console.log("keyLen:", key.length);

if (!email || !key) {
  console.error("missing google creds");
  process.exit(1);
}

const auth = new google.auth.GoogleAuth({
  credentials: { client_email: email, private_key: key },
  scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
});
const sheets = google.sheets({ version: "v4", auth });

async function probe(id: string, label: string) {
  console.log(`\n=== ${label} ${id} ===`);
  try {
    const meta = await sheets.spreadsheets.get({
      spreadsheetId: id,
      fields: "properties.title,sheets.properties.title",
    });
    console.log("title:", meta.data.properties?.title);
    const titles = (meta.data.sheets || []).map(
      (s) => s.properties?.title || "",
    );
    console.log("tabs:", titles.length);
    for (const t of titles) console.log(" -", t);
    return titles;
  } catch (e: any) {
    console.error("probe failed:", e?.message || e);
    return [] as string[];
  }
}

const titles = await probe(targetId, "target");

const interesting = titles.filter((t) =>
  /손익|수강자|사전예약|코치|알림톡|확정|문자명단/.test(t),
);
console.log("\ninteresting tabs:", interesting.join(" | "));

async function peek(tab: string, range = "A1:Z2") {
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: targetId,
      range: `'${tab.replace(/'/g, "''")}'!${range}`,
      valueRenderOption: "FORMATTED_VALUE",
    });
    console.log(`\n--- ${tab} ${range} ---`);
    for (const row of res.data.values || []) {
      console.log(JSON.stringify(row));
    }
  } catch (e: any) {
    console.error(`peek ${tab} failed:`, e?.message || e);
  }
}

for (const t of interesting) {
  await peek(t, "A1:Z2");
}
