/**
 * Notion → Google Sheets 누락분 복구 (로컬 실행)
 * node scripts/sync-sheets-from-notion.mjs [--dry-run]
 * 수업 날짜는 사이트와 같은 규칙(lib/notion-sheet-sync.ts)으로 등록된 일정에서만 가져온다.
 */
import fs from "fs";
import path from "path";
import loader from "./load-ts-module.cjs";

const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

const load = loader.createLoader();
const { appendRowToGoogleSheet, getSheetOrderNumbers } = load("lib/google-sheets.ts");
const { fetchAllNotionPaymentPages, notionPageToSheetRow, resolveNotionPageSchedule } = load("lib/notion-sheet-sync.ts");
const { recordScheduleError } = load("lib/schedule-error-log.ts");

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const existing = await getSheetOrderNumbers();
  if (!existing.success) throw new Error(existing.error);
  const orderSet = existing.orderNumbers;
  console.log("[복구] 시트 기존 신청번호:", orderSet.size);

  const notionPages = await fetchAllNotionPaymentPages();
  let appended = 0;
  const failed = [];
  const scheduleErrors = [];

  for (const page of notionPages) {
    const { check, ...recorded } = resolveNotionPageSchedule(page);
    const orderId = recorded.orderNumber;
    if (!orderId || orderSet.has(orderId)) continue;
    if (!check.ok) {
      scheduleErrors.push({ orderId, code: check.code, detail: check.detail });
      if (!dryRun && scheduleErrors.length <= 20) {
        await recordScheduleError({ kind: "결제후오류", source: "시트복구", error: check, ...recorded });
      }
      continue;
    }
    const row = notionPageToSheetRow(page);
    if (dryRun) {
      console.log("[복구 미리보기]", orderId, row.날짜, row.특강지역, row.클래스);
      continue;
    }
    const result = await appendRowToGoogleSheet(row);
    if (result.success) {
      orderSet.add(orderId);
      appended++;
      console.log("[복구] 추가:", orderId, row.날짜, row.특강지역);
    } else {
      failed.push({ orderId, error: result.error });
    }
  }

  console.log("[복구] 완료 — 새로 추가:", appended);
  if (scheduleErrors.length) console.log("[복구] 일정 오류로 건너뜀:", JSON.stringify(scheduleErrors, null, 2));
  if (failed.length) {
    console.log("[복구] 실패 목록:", JSON.stringify(failed, null, 2));
    console.log("\n※ 쓰기 권한 오류(403)면 구글 시트 → 공유 →", process.env.GOOGLE_CLIENT_EMAIL, "→ 편집자 권한을 확인하세요.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
