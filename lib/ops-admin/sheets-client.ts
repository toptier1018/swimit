import "server-only";
import { google, sheets_v4 } from "googleapis";
import { OPS_CACHE_TTL_MS, OPS_SPREADSHEET_ID } from "@/lib/ops-admin/constants";

type CacheEntry = {
  at: number;
  values: string[][];
};

const globalForOps = globalThis as unknown as {
  opsSheetCache?: Map<string, CacheEntry>;
  opsMetaCache?: { at: number; titles: string[] };
};

function getCache() {
  if (!globalForOps.opsSheetCache) {
    globalForOps.opsSheetCache = new Map();
  }
  return globalForOps.opsSheetCache;
}

function getSheetsClient(): sheets_v4.Sheets {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey) {
    throw new Error(
      "GOOGLE_CLIENT_EMAIL / GOOGLE_PRIVATE_KEY 환경변수가 없습니다.",
    );
  }
  const auth = new google.auth.GoogleAuth({
    credentials: { client_email: clientEmail, private_key: privateKey },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  return google.sheets({ version: "v4", auth });
}

export function getOpsSpreadsheetId() {
  return OPS_SPREADSHEET_ID;
}

export async function listOpsSheetTitles(force = false): Promise<string[]> {
  const now = Date.now();
  if (
    !force &&
    globalForOps.opsMetaCache &&
    now - globalForOps.opsMetaCache.at < OPS_CACHE_TTL_MS
  ) {
    return globalForOps.opsMetaCache.titles;
  }
  const sheets = getSheetsClient();
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: OPS_SPREADSHEET_ID,
    fields: "sheets.properties.title",
  });
  const titles = (meta.data.sheets || [])
    .map((s) => s.properties?.title || "")
    .filter(Boolean);
  globalForOps.opsMetaCache = { at: now, titles };
  console.log("[운영관리시트] 탭 목록:", titles.length);
  return titles;
}

export async function readOpsSheetValues(params: {
  sheetName: string;
  range?: string;
  force?: boolean;
  /** true면 날짜를 일련번호로 읽는다 (표시 형식에 연도가 없을 때). */
  rawDates?: boolean;
}): Promise<{ values: string[][]; fetchedAt: string; cached: boolean }> {
  const range = params.range || "A:AZ";
  const cacheKey = `${OPS_SPREADSHEET_ID}|${params.sheetName}|${range}|${params.rawDates ? "raw" : ""}`;
  const cache = getCache();
  const now = Date.now();
  if (!params.force) {
    const hit = cache.get(cacheKey);
    if (hit && now - hit.at < OPS_CACHE_TTL_MS) {
      return {
        values: hit.values,
        fetchedAt: new Date(hit.at).toISOString(),
        cached: true,
      };
    }
  }

  const sheets = getSheetsClient();
  const escaped = params.sheetName.replace(/'/g, "''");
  console.log("[운영관리시트] 조회:", { sheet: params.sheetName, range });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: OPS_SPREADSHEET_ID,
    range: `'${escaped}'!${range}`,
    valueRenderOption: params.rawDates ? "UNFORMATTED_VALUE" : "FORMATTED_VALUE",
    dateTimeRenderOption: params.rawDates ? "SERIAL_NUMBER" : "FORMATTED_STRING",
  });
  const values = (res.data.values || []).map((row) =>
    row.map((cell) => (cell == null ? "" : String(cell))),
  );
  cache.set(cacheKey, { at: now, values });
  return {
    values,
    fetchedAt: new Date(now).toISOString(),
    cached: false,
  };
}

export function clearOpsSheetCache() {
  getCache().clear();
  globalForOps.opsMetaCache = undefined;
  console.log("[운영관리시트] 캐시 비움");
}
