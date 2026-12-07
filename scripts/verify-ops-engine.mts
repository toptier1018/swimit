/**
 * 운영 엔진 vs 시트 계산값 샘플 비교
 * 사용: node --conditions=react-server --import tsx scripts/verify-ops-engine.mts
 */
import fs from "fs";
import { resolve } from "path";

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
    for (const [k, v] of Object.entries(p)) {
      if (String(v || "").trim()) o[k] = v;
    }
  }
  return o;
}

const env = merge(
  loadEnvFile(resolve(".env")),
  loadEnvFile(resolve(".env.local")),
  loadEnvFile(resolve(".env.vercel.local")),
  loadEnvFile(resolve(".env.production.local")),
);
for (const [k, v] of Object.entries(env)) {
  if (!process.env[k]) process.env[k] = v;
}

async function main() {
  const { OPS_SHEETS } = await import("../lib/ops-admin/constants");
  const {
    buildProfitReport,
    parseProfitSheetInputs,
  } = await import("../lib/ops-admin/engine/profit");
  const {
    buildConfirmAlimtalkTargets,
    buildConfirmedRoster,
    buildWaitlistAlimtalkTargets,
  } = await import("../lib/ops-admin/engine/roster");
  const { buildAdvanceRoster } = await import("../lib/ops-admin/engine/advance");
  const { cell, findHeaderIndex } = await import("../lib/ops-admin/mapping");
  const {
    readOpsSheetValues,
    clearOpsSheetCache,
  } = await import("../lib/ops-admin/sheets-client");
  const { loadApplicantUniverse } = await import("../lib/ops-admin/source-data");
  const { normalizeOpsDate } = await import("../lib/ops-admin/dates");

  clearOpsSheetCache();
  console.log("[검증] 운영 엔진 시작");

  const { applications } = await loadApplicantUniverse(true);
  const profitSheet = await readOpsSheetValues({
    sheetName: OPS_SHEETS.profit,
    force: true,
  });
  const inputs = parseProfitSheetInputs(profitSheet.values);
  const computed = buildProfitReport({
    inputs,
    applications,
    includeCenterTotal: false,
  });

  const header = profitSheet.values[0] || [];
  const idx = {
    date: findHeaderIndex(header, ["날짜"]),
    center: findHeaderIndex(header, ["센터 · 확정 명단", "센터"]),
    program: findHeaderIndex(header, ["프로그램"]),
    head: findHeaderIndex(header, ["현재수강인원"]),
    paid: findHeaderIndex(header, ["실구매인원"]),
    sales: findHeaderIndex(header, ["매출"]),
  };

  let compared = 0;
  let mismatch = 0;
  const samples: string[] = [];

  for (let r = 1; r < profitSheet.values.length; r++) {
    const row = profitSheet.values[r];
    const program = cell(row, idx.program);
    if (!program || program === "센터 합계") continue;
    const date = normalizeOpsDate(cell(row, idx.date));
    const center = cell(row, idx.center).replace(/\s*합계\s*$/, "").trim();
    const sheetHead = Number(String(cell(row, idx.head)).replace(/,/g, "")) || 0;
    const sheetPaidRaw = String(cell(row, idx.paid) || "").trim();
    // 시트 수식이 무료초대 칸이 비면 실구매인원을 빈칸으로 두는 경우가 있음
    // → 그 경우 매출은 현재인원 기준으로 나가므로, 빈칸은 (현재인원-무료)와 동일 취급
    const sheetPaid = sheetPaidRaw
      ? Number(sheetPaidRaw.replace(/,/g, "")) || 0
      : null;
    const sheetSales =
      Number(String(cell(row, idx.sales)).replace(/[,\s원]/g, "")) || 0;

    const eng = computed.find(
      (c) => c.date === date && c.center === center && c.program === program,
    );
    if (!eng) continue;
    compared++;
    const okHead = eng.headcount === sheetHead;
    const okPaid = sheetPaid == null ? true : eng.paidCount === sheetPaid;
    const okSales = Math.round(eng.sales) === Math.round(sheetSales);
    if (!okHead || !okPaid || !okSales) {
      mismatch++;
      if (samples.length < 12) {
        samples.push(
          `${date} ${center} ${program} | head ${eng.headcount}/${sheetHead} paid ${eng.paidCount}/${sheetPaid ?? "blank"} sales ${eng.sales}/${sheetSales}`,
        );
      }
    }
  }

  const sample = computed.find((c) => c.headcount > 0);
  let confirmedCount = 0;
  let confirmTalk = 0;
  let waitlist = 0;
  if (sample) {
    confirmedCount = buildConfirmedRoster({
      applications,
      center: sample.center,
      date: sample.date,
    }).length;
    confirmTalk = buildConfirmAlimtalkTargets({
      applications,
      center: sample.center,
      date: sample.date,
    }).length;
    waitlist = buildWaitlistAlimtalkTargets({
      applications,
      center: sample.center,
      date: sample.date,
    }).length;
  }

  const now = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }),
  );
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const advance = buildAdvanceRoster({ applications, month });

  console.log(
    JSON.stringify(
      {
        applications: applications.length,
        profitInputs: inputs.length,
        compared,
        mismatch,
        mismatchSamples: samples,
        sampleCenter: sample
          ? {
              date: sample.date,
              center: sample.center,
              program: sample.program,
              headcount: sample.headcount,
              confirmedRoster: confirmedCount,
              confirmAlimtalk: confirmTalk,
              waitlist,
            }
          : null,
        advanceMonth: month,
        advanceApps: advance.summary.applicationCount,
        advanceCustomers: advance.summary.customerCount,
      },
      null,
      2,
    ),
  );

  if (mismatch > 0) {
    console.error(
      `[검증] 불일치 ${mismatch}/${compared}건 — 수식/엔진 차이 확인 필요`,
    );
    process.exitCode = 2;
  } else {
    console.log(`[검증] 손익 인원·매출 ${compared}건 일치`);
  }
}

main().catch((e) => {
  console.error("[검증] 실패", e);
  process.exit(1);
});
