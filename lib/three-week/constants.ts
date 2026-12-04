/** 코치별 3주 집중 과정 — 운영 상수 */

export const THREE_WEEK_AMOUNT = 290_000;
export const THREE_WEEK_MIN_OPEN = 5;
export const THREE_WEEK_CAPACITY = 7;
export const THREE_WEEK_REFUND_DAYS = 60;
export const THREE_WEEK_SESSION_TIME = "14:00~17:00";
export const THREE_WEEK_ORDER_PREFIX = "TW3";
export const THREE_WEEK_ORDER_NAME = "스윔잇 코치별 3주 집중 과정";
export const THREE_WEEK_ADMIN_EMAIL = "toptier1018@gmail.com";

/** 신청 데이터를 저장해도 되는 Supabase project ref (swimit_schedule) */
export const THREE_WEEK_REQUIRED_PROJECT_REF = "ezksfgpjgmtlehfsuiva";

export const THREE_WEEK_COACHES = [
  "승윤",
  "준희",
  "정민",
  "승기",
  "선웅",
] as const;

export type ThreeWeekCoach = (typeof THREE_WEEK_COACHES)[number];

export const THREE_WEEK_CENTERS = [
  {
    id: "eunpyeong",
    label: "은평 북한산힐스테이트3차",
    note: "대관 후보 (확정 아님)",
  },
  {
    id: "dongtan",
    label: "동탄 스윔스튜디오제이",
    note: "대관 후보 (확정 아님)",
  },
] as const;

export type ThreeWeekCenterId = (typeof THREE_WEEK_CENTERS)[number]["id"];

export const THREE_WEEK_OPS_SPREADSHEET_ID =
  process.env.THREE_WEEK_GOOGLE_SHEETS_SPREADSHEET_ID ||
  "1CGfA4dXFLW1D1MY546cDWhvR_L2SSxyhUwCkvAplC2M";

export const THREE_WEEK_SHEET_TAB =
  process.env.THREE_WEEK_GOOGLE_SHEETS_TAB || "3주집중과정";
