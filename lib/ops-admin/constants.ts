/** 내부 운영 관리(/ops) 상수 */

export const OPS_ADMIN_EMAIL =
  process.env.OPS_ADMIN_EMAIL?.trim() || "toptier1018@gmail.com";

export const OPS_ADMIN_COOKIE = "swimit_ops_admin";

export const OPS_SPREADSHEET_ID =
  process.env.OPS_ADMIN_SPREADSHEET_ID?.trim() ||
  process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() ||
  "1lAgHymKYUKOnxd4q4ZmhppfPVNFfDyt2_uc4bFYqsbI";

export const OPS_CACHE_TTL_MS = 60_000;

export const OPS_SHEETS = {
  profit: "특강·진단 손익관리",
  applicants: "스윔잇 수강자",
  ops: "스윔잇 수강자 운영",
  advance: "월별 사전예약 문자명단",
  coach: "코치용 명단",
} as const;

export type OpsSection =
  | "profit"
  | "sales"
  | "students"
  | "confirmed"
  | "advance"
  | "coach"
  | "alimtalk"
  | "meta";
