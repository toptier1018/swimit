/**
 * Google Sheets 날짜(일련번호·문자열) → 한국 기준 YYYY-MM-DD
 * 타임존으로 하루가 밀리지 않도록 UTC 고정 변환을 사용합니다.
 */

export function sheetSerialToIsoDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 90000) return null;
  const utc = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeOpsDate(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "number") {
    return sheetSerialToIsoDate(value) || "";
  }
  const raw = String(value).trim().replace(/^'/, "");
  if (!raw) return "";
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    return sheetSerialToIsoDate(Number(raw)) || raw;
  }
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dotted = raw.match(/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/);
  if (dotted) {
    return `${dotted[1]}-${dotted[2].padStart(2, "0")}-${dotted[3].padStart(2, "0")}`;
  }
  const korean = raw.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (korean) {
    return `${korean[1]}-${korean[2].padStart(2, "0")}-${korean[3].padStart(2, "0")}`;
  }
  return raw;
}

export function formatReadableDate(isoOrRaw: string): string {
  const iso = normalizeOpsDate(isoOrRaw);
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoOrRaw || "";
  return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
}

export function normalizeMonthKey(value: unknown): string {
  const s = String(value ?? "").trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  const iso = normalizeOpsDate(s);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso.slice(0, 7);
  const m = s.match(/(\d{4})\D+(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  const kor = s.match(/(\d{1,2})\s*월/);
  if (kor) {
    // 연도 없는 '1월 사전신청' → 현재/대상월은 별도 컬럼 사용
    return `M${kor[1].padStart(2, "0")}`;
  }
  return s;
}
