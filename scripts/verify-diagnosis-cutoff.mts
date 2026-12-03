import {
  assertDiagnosisNewBookingAllowed,
  isDiagnosisNewBookingBlockedForClassName,
  isIsoOnOrAfterDiagnosisCutoff,
} from "../lib/diagnosis-cutoff";
import { CLASS_SCHEDULES } from "../lib/class-schedule-data";

const checks = [
  ["cutoff 2026-12-27", isIsoOnOrAfterDiagnosisCutoff("2026-12-27"), false],
  ["cutoff 2027-01-01", isIsoOnOrAfterDiagnosisCutoff("2027-01-01"), true],
  ["cutoff 2027-01-10", isIsoOnOrAfterDiagnosisCutoff("2027-01-10"), true],
  [
    "동탄12/27진단 blocked?",
    isDiagnosisNewBookingBlockedForClassName("[동탄 12/27] 1부 진단"),
    false,
  ],
  [
    "부산1/10진단 blocked?",
    isDiagnosisNewBookingBlockedForClassName("[부산 1/10] 1부 진단"),
    true,
  ],
  [
    "송파12/19진단 blocked?",
    isDiagnosisNewBookingBlockedForClassName("[송파 12/19] 1부 진단"),
    false,
  ],
] as const;

let failed = 0;
for (const [label, actual, expected] of checks) {
  const ok = actual === expected;
  console.log(ok ? "OK" : "FAIL", label, { actual, expected });
  if (!ok) failed += 1;
}

console.log(
  "목동1/24진단 gate",
  assertDiagnosisNewBookingAllowed("[목동 1/24] 1부 진단"),
);
console.log(
  "부산1/10특강 gate",
  assertDiagnosisNewBookingAllowed("[부산 1/10] 1부 특강 자유형"),
);

console.log(
  "1월 일정",
  CLASS_SCHEDULES.filter((s) => s.year === 2027).map((s) => ({
    id: s.id,
    loc: s.locationCode,
    day: s.dateNum,
    badge: s.badge,
    addon: s.addonSpecialClass?.specialType ?? null,
  })),
);

if (failed > 0) {
  console.error(`failed=${failed}`);
  process.exit(1);
}
console.log("all checks passed");
