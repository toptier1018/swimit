/**
 * 스윔잇 특강/진단 일정 정본 (single source of truth)
 * - 홈페이지 (app/page.tsx)
 * - GET /api/schedules
 * - GET /api/fishtank-form-programs
 *
 * 새 일정은 이 파일에만 추가한다.
 * id는 일정마다 고유해야 하며 재사용하지 않는다. 일정을 빼면 ARCHIVED_CLASS_SCHEDULES로 옮긴다.
 */

export const DEFAULT_WAITLIST_THRESHOLD = 7;
/** 저항 진단 프로그램 기본 정원 */
export const DIAGNOSIS_WAITLIST_THRESHOLD = 20;

export type SpecialClassOption = {
  /** enrollment key에 쓰는 짧은 이름 (예: 턴, 배영, 자유형) */
  key: string;
  name: string;
  flow: string;
  short: string;
  icon?: string;
};

/** 일반 2시간 특강과 다른 한정/스페셜 클래스 */
export type SpecialClassInfo = {
  specialType: "intensive-3h" | "launch-2h" | "start-turn-2h" | "training-2h";
  duration: string;
  timeLabel: string;
  price: number;
  originalPrice?: number;
  promotionType?: "launch";
  /** true면 동반/예약대기 등 추가 5,000원 할인 없음 */
  noExtraDiscount?: boolean;
  summary: string;
  detail: string;
  classes: SpecialClassOption[];
  /** 영문 배지 (예: START & TURN SPECIAL) */
  badgeEn?: string;
  /** 정원(전체 클래스 기준). UI 안내용 */
  capacity?: number;
  /** 할인/특가 짧은 안내 (예: 첫 런칭 회차 한정 10,000원 할인) */
  promoLabel?: string;
};

/**
 * 저장·정원키용 클래스 값 (자유형/평영/접영/진단과 동일한 짧은 식별값)
 * 화면 표시명은 classes[].name 을 사용한다.
 */
export const START_TURN_CLASS_KEY = "스타트";
export const START_TURN_SHEET_LABEL = "스타트";
export const START_TURN_DISPLAY_NAME = "스윔잇 스타트·턴 연결 특강";
/** 회차 저장값 — 수업시간(14:00~16:00)과 별개. 반드시 1부 */
export const START_TURN_SESSION = "1부 특강";
export const START_TURN_CAPACITY = 14;

/** 스타트·턴 런칭 특가 75,000원 (5,000원 할인) — 일정의 addonSpecialClass로 붙일 때만 노출 */
export const START_TURN_SPECIAL: SpecialClassInfo = {
  specialType: "start-turn-2h",
  duration: "2시간",
  timeLabel: "14:00~16:00",
  price: 75000,
  originalPrice: 80000,
  promotionType: "launch",
  noExtraDiscount: true,
  capacity: START_TURN_CAPACITY,
  badgeEn: "START & TURN SPECIAL",
  promoLabel: "런칭 특가",
  summary: "일반 영법 교정 특강과 구분되는 SPECIAL CLASS입니다. 런칭 특가 적용 · 다른 할인 중복 불가",
  detail:
    "출발과 턴에서 끊기는 구간을 2시간 동안 집중적으로 연결합니다.",
  classes: [
    {
      key: START_TURN_CLASS_KEY,
      name: START_TURN_DISPLAY_NAME,
      icon: "🚀",
      flow: "데크 스타트 → 사이드턴 / 플립턴",
      short: "출발 → 수영 → 턴 → 다시 수영",
    },
  ],
};

/**
 * 2026-10-18 목동(id:22) 첫 런칭 회차 전용 — 70,000원 (10,000원 할인)
 * 다른 회차와 가격을 섞지 않도록 일정 ID에만 연결한다.
 */
export const START_TURN_SPECIAL_MOKDONG_OCT18: SpecialClassInfo = {
  ...START_TURN_SPECIAL,
  price: 70000,
  promoLabel: "첫 런칭 회차 한정 10,000원 할인",
  summary:
    "첫 런칭 회차 한정 10,000원 할인 · 다른 할인·쿠폰 중복 불가",
};

/** 은평 북한산힐스테이트 — 17:00~19:00 · 정원 7 (12/12·1/16 공통) */
export const START_TURN_SPECIAL_EUNPYEONG_DEC12: SpecialClassInfo = {
  ...START_TURN_SPECIAL,
  timeLabel: "17:00~19:00",
  capacity: 7,
};

/** @deprecated 이름 호환 — DEC12와 동일 */
export const START_TURN_SPECIAL_EUNPYEONG_DEC13 =
  START_TURN_SPECIAL_EUNPYEONG_DEC12;

/** 은평 1/16 — 12/12와 동일 구성 */
export const START_TURN_SPECIAL_EUNPYEONG_JAN16 =
  START_TURN_SPECIAL_EUNPYEONG_DEC12;

/** 저항제로 훈련반 — 2027년 1월 자유형만 */
export const TRAINING_CLASS_KEY = "훈련";
export const TRAINING_SHEET_LABEL = "훈련";
export const TRAINING_DISPLAY_NAME = "저항제로 훈련반";
export const TRAINING_CLASS_NAME = "자유형 물속 자세 훈련반";
export const TRAINING_SESSION = "1부 특강";
export const TRAINING_CAPACITY = 14;
export const TRAINING_PRICE = 50000;

export const TRAINING_SPECIAL_FREESTYLE: SpecialClassInfo = {
  specialType: "training-2h",
  duration: "2시간",
  timeLabel: "14:00~16:00",
  price: TRAINING_PRICE,
  capacity: TRAINING_CAPACITY,
  /** 1월 사전예약·오픈 할인(5,000원) 적용 — 50,000 → 45,000 */
  badgeEn: "TRAINING",
  promoLabel: "사전예약",
  summary:
    "한 가지 영법 집중 체화 훈련 · 코치 직접 입수 및 단계별 드릴 지도 · 저항을 줄이는 수영 감각과 반복 훈련 · 오리발 착용 가능",
  detail:
    "신청 영법의 기본 동작이 가능하고 반복 훈련에 참여할 수 있는 분. ※ 기존 특강 수강 여부와 관계없이 참여 가능합니다. ※ 개인별 자세 교정보다는 단계별 드릴과 반복 훈련을 중심으로 진행합니다. ※ 오리발 착용 가능합니다. 매달 한 가지 영법을 집중적으로 훈련합니다. 예) 1월 자유형 · 2월 접영 · 3월 평영",
  classes: [
    {
      key: TRAINING_CLASS_KEY,
      name: TRAINING_CLASS_NAME,
      icon: "🏊",
      flow: "단계별 드릴 → 장거리 연결 · 약 1,500m 목표",
      short: "한 가지 영법 집중 체화 · 저항을 줄이는 반복 훈련 · 오리발 착용 가능",
    },
  ],
};

/** 송파 1/23 — 특강과 동일 시간대(17:15~19:15) */
export const TRAINING_SPECIAL_FREESTYLE_SONGPA: SpecialClassInfo = {
  ...TRAINING_SPECIAL_FREESTYLE,
  timeLabel: "17:15~19:15",
};

/**
 * 4영법 저항진단소 — 영법 촬영 후 코치 피드백.
 * 시트·정원·알림톡에는 기존 「진단」 값을 그대로 쓰고, 화면 이름과 가격만 구분한다.
 * 2027년 진단 신규 종료 정책의 예외이며, 일정에 diagnosisStation이 있을 때만 접수한다.
 */
export const DIAGNOSIS_STATION_NAME = "4영법 저항진단소";
export const DIAGNOSIS_STATION_SESSION = "1부 진단";
export const DIAGNOSIS_STATION_CAPACITY = 7;

export type DiagnosisStationInfo = {
  name: string;
  price: number;
  timeLabel: string;
  description: string;
};

export const DIAGNOSIS_STATION: DiagnosisStationInfo = {
  name: DIAGNOSIS_STATION_NAME,
  price: 30000,
  timeLabel: "14:00~16:00",
  description: "자유형·배영·평영·접영 촬영 후 스윔잇 코치 피드백 제공",
};

/** 송파 1/23 — 특강과 동일 시간대(17:15~19:15) */
export const DIAGNOSIS_STATION_SONGPA: DiagnosisStationInfo = {
  ...DIAGNOSIS_STATION,
  timeLabel: "17:15~19:15",
};

const DONGTAN_INTENSIVE_3H_CLASSES: SpecialClassInfo["classes"] = [
  {
    key: "자유형",
    name: "자유형 장거리 집중반",
    icon: "🏊",
    flow: "물속 출발 → 돌핀킥 → 한손/두손 사이드턴",
    short: "물속 출발 → 돌핀킥 → 한손/두손 사이드턴",
  },
  {
    key: "평영",
    name: "평영 장거리 집중반",
    icon: "🐸",
    flow: "물속 출발 → 돌핀킥 → 한손/두손 사이드턴",
    short: "물속 출발 → 돌핀킥 → 한손/두손 사이드턴",
  },
  {
    key: "접영",
    name: "접영 장거리 집중반",
    icon: "🦋",
    flow: "물속 출발 → 돌핀킥 → 사이드턴/플립턴",
    short: "물속 출발 → 돌핀킥 → 사이드턴/플립턴",
  },
];

/** 동탄 영법별 장거리 집중(3시간) 공통 */
export const DONGTAN_INTENSIVE_3H: SpecialClassInfo = {
  specialType: "intensive-3h",
  duration: "3시간",
  timeLabel: "14:00~17:00",
  price: 115000,
  summary: "일반 2시간 특강이 아닌 영법별 장거리 집중 특강입니다.",
  detail:
    "저항 교정과 출발부터 턴, 다시 속도를 붙이는 것까지 한 가지 영법을 장거리로 이어갈 수 있도록 연결합니다.",
  classes: DONGTAN_INTENSIVE_3H_CLASSES,
};

export const DONGTAN_NOV29_INTENSIVE: SpecialClassInfo = {
  ...DONGTAN_INTENSIVE_3H,
  summary:
    "11월 29일 동탄은 일반 2시간 특강이 아닌 영법별 장거리 집중 특강입니다. (평영 미운영)",
  // 11/29만 평영 장거리 집중반 미운영 — 자유형·접영만
  classes: DONGTAN_INTENSIVE_3H_CLASSES.filter((item) => item.key !== "평영"),
};

/** 동탄 12/27 영법별 장거리 집중 — 2026-12-14 일정 취소. 목록에는 넣지 않음 */
export const DONGTAN_DEC27_INTENSIVE: SpecialClassInfo = {
  ...DONGTAN_INTENSIVE_3H,
  summary:
    "12월 27일 동탄은 영법별 장거리 집중 특강과 2시간 저항 진단 프로그램을 함께 운영합니다.",
};

/** 동탄 1/31은 다른 1월 특강과 같은 2시간 특강 + 훈련반으로 운영 — 장거리 집중 설정은 쓰지 않음 */
export const DONGTAN_JAN31_INTENSIVE: SpecialClassInfo = {
  ...DONGTAN_INTENSIVE_3H,
  summary:
    "1월 31일 동탄은 영법별 장거리 집중 특강(3시간)과 저항제로 훈련반(2시간)을 함께 운영합니다. (저항 진단 프로그램 미운영)",
};

/** enrollment key가 해당 일정의 specialClass 옵션인지 (예: 동탄 3시간 집중반) */
export function matchesSpecialClassOption(
  className: string,
  special: SpecialClassInfo | undefined,
): boolean {
  if (!special) return false;
  const name = String(className || "");
  return special.classes.some(
    (option) =>
      name.includes(`특강 ${option.key}`) ||
      name.includes(option.name) ||
      name.includes(`${option.key} 장거리 집중반`) ||
      name.includes(`${option.key} 3시간 집중반`) ||
      name === option.key ||
      name === option.name,
  );
}

export type ClassScheduleItem = {
  id: number;
  year: number;
  location: string;
  locationCode: string;
  date: string;
  dateNum: number;
  month: number;
  venue: string;
  address: string;
  spots: string;
  scheduleSummaryLines: string[];
  badge?: string;
  parking?: string;
  specialClass?: SpecialClassInfo;
  /**
   * 기존 1부 특강/진단을 유지한 채 추가로 붙는 SPECIAL CLASS
   * (예: 스타트·턴 연결 특강 14:00~16:00, 회차 1부)
   */
  addonSpecialClass?: SpecialClassInfo;
  /** 4영법 저항진단소 운영 일정에만 지정 */
  diagnosisStation?: DiagnosisStationInfo;
};

export const CLASS_SCHEDULES: ClassScheduleItem[] = [
  {
    id: 3,
    year: 2026,
    location: "서울 서초 인근",
    locationCode: "서초",
    date: "5월 31일 (일)",
    dateNum: 31,
    month: 5,
    venue: "특강 신청 후 제공됩니다.",
    address: "특강 신청 후 제공됩니다.",
    spots: "3명 모집 중",
    scheduleSummaryLines: ["1부 14:00~16:00"],
  },
  {
    id: 4,
    year: 2026,
    location: "경기 김포 · 아스타스포츠센터",
    locationCode: "김포",
    date: "6월 14일 (일)",
    dateNum: 14,
    month: 6,
    venue: "아스타스포츠센터",
    address: "김포한강9로76번길 63 4층 407호, 408호, 409호",
    spots: "3명 모집 중",
    scheduleSummaryLines: ["1부 15:00~17:00"],
  },
  {
    id: 6,
    year: 2026,
    location: "경기 화성 · 와이풀앤와이에스씨",
    locationCode: "화성",
    date: "6월 21일 (일)",
    dateNum: 21,
    month: 6,
    venue: "와이풀앤와이에스씨",
    address: "경기도 화성시 반정동 153번길 9-10",
    spots: "한 레인에 7명 모집",
    scheduleSummaryLines: ["1부 14:00~16:00"],
  },
  {
    id: 5,
    year: 2026,
    location: "서울 목동 · 목동스포츠센터",
    locationCode: "목동",
    date: "6월 28일 (일)",
    dateNum: 28,
    month: 6,
    venue: "목동스포츠센터",
    address: "서울 양천구 목동서로 130",
    spots: "3명 모집 중",
    scheduleSummaryLines: ["1부 14:00~16:00"],
  },
  {
    id: 7,
    year: 2026,
    location: "서울 은평구 · 삼정스포츠 수영장",
    locationCode: "은평",
    date: "7월 5일 (일)",
    dateNum: 5,
    month: 7,
    venue: "삼정스포츠 수영장",
    address: "서울 은평구 서오릉로 94 삼성타운아파트 지하2층",
    spots: "레인별 7명 모집",
    scheduleSummaryLines: ["1부 09:00~11:00"],
  },
  {
    id: 8,
    year: 2026,
    location: "인천 청라 · 청라스카이스위밍",
    locationCode: "인천",
    date: "7월 12일 (일)",
    dateNum: 12,
    month: 7,
    venue: "청라스카이스위밍",
    address: "인천 서구 청라한내로 90 MK뷰 8층",
    spots: "레인당 7명 모집",
    scheduleSummaryLines: ["1부 10:00~12:00"],
  },
  {
    id: 10,
    year: 2026,
    location: "경기 동탄 · 스윔스튜디오제이",
    locationCode: "동탄",
    date: "7월 19일 (일)",
    dateNum: 19,
    month: 7,
    venue: "스윔스튜디오제이",
    address:
      "경기도 화성시 동탄구 동탄신리천로 414 경서타워 4층 스윔스튜디오제이",
    spots: "레인당 7명 모집",
    scheduleSummaryLines: ["1부 10:00~12:00"],
  },
  {
    id: 9,
    year: 2026,
    location: "서울 목동 · 목동스포츠센터",
    locationCode: "목동",
    date: "7월 26일 (일)",
    dateNum: 26,
    month: 7,
    venue: "목동스포츠센터",
    address: "서울 양천구 목동서로 130",
    spots: "레인당 7명 모집",
    scheduleSummaryLines: ["1부 10:00~12:00"],
  },
  {
    id: 13,
    year: 2026,
    location: "경기 동탄 · 스윔스튜디오제이",
    locationCode: "동탄",
    date: "8월 23일 (일)",
    dateNum: 23,
    month: 8,
    venue: "스윔스튜디오제이",
    address:
      "경기도 화성시 동탄구 동탄신리천로 414 경서타워 4층 스윔스튜디오제이",
    spots: "첫 저항 진단 프로그램 · 제로 특강",
    scheduleSummaryLines: [
      "1부 제로 특강 · 14:00~16:00 (2시간)",
      "2부 진단 프로그램 · 16:00~18:00 (2시간)",
    ],
    badge: "첫 진단 프로그램",
  },
  {
    id: 14,
    year: 2026,
    location: "서울 목동 · 목동스포츠센터",
    locationCode: "목동",
    date: "8월 30일 (일)",
    dateNum: 30,
    month: 8,
    venue: "목동스포츠센터",
    address: "서울 양천구 목동서로 130",
    spots: "접영 14명 · 자유형·평영 7명 · 진단 20명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간)",
      "1부 진단 프로그램 · 14:00~16:00 (5·6레인)",
    ],
    badge: "특강 + 진단 동시 운영",
  },
  {
    id: 15,
    year: 2026,
    location: "부산 · 조이풀스윔",
    locationCode: "부산",
    date: "9월 6일 (일)",
    dateNum: 6,
    month: 9,
    venue: "조이풀스윔",
    address: "부산광역시 부산진구 백양관문로 20 현대빌딩 지하 1, 2층",
    spots: "영법 각 7명 · 진단 20명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간)",
      "1부 진단 프로그램 · 14:00~16:00 (4·5레인)",
    ],
    badge: "특강 + 진단 동시 운영",
  },
  {
    id: 16,
    year: 2026,
    location: "서울 은평구 · 삼정스포츠 수영장",
    locationCode: "은평",
    date: "9월 13일 (일)",
    dateNum: 13,
    month: 9,
    venue: "삼정스포츠 수영장",
    address: "서울 은평구 서오릉로 94 삼성타운아파트 지하2층",
    spots: "영법 각 7명 · 진단 20명",
    scheduleSummaryLines: [
      "1부 특강 · 11:00~13:00 (2시간)",
      "1부 진단 프로그램 · 11:00~13:00",
    ],
    badge: "특강 + 진단 동시 운영",
  },
  {
    id: 18,
    year: 2026,
    location: "서울 목동 · 목동스포츠센터",
    locationCode: "목동",
    date: "9월 20일 (일)",
    dateNum: 20,
    month: 9,
    venue: "목동스포츠센터",
    address: "서울특별시 양천구 목동서로 130 목동스포츠센터",
    spots: "영법 각 7명 · 진단 20명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간)",
      "1부 진단 프로그램 · 14:00~16:00",
    ],
    badge: "특강 + 진단 동시 운영",
  },
  {
    id: 19,
    year: 2026,
    location: "인천 청라 · 청라스카이스위밍",
    locationCode: "청라",
    date: "9월 27일 (일)",
    dateNum: 27,
    month: 9,
    venue: "청라스카이스위밍",
    address: "인천 서구 청라한내로 90 MK뷰 8층",
    spots: "영법 각 7명 · 진단 20명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간)",
      "1부 진단 프로그램 · 14:00~16:00",
    ],
    badge: "특강 + 진단 동시 운영",
  },
  {
    id: 20,
    year: 2026,
    location: "부산 · 조이풀스윔",
    locationCode: "부산",
    date: "10월 4일 (일)",
    dateNum: 4,
    month: 10,
    venue: "조이풀스윔",
    address: "부산광역시 부산진구 백양관문로 20 현대빌딩 지하 1, 2층",
    spots: "평영·접영 각 7명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간)",
    ],
    badge: "특강 운영",
  },
  {
    id: 22,
    year: 2026,
    location: "서울 목동 · 목동스포츠센터",
    locationCode: "목동",
    date: "10월 18일 (일)",
    dateNum: 18,
    month: 10,
    venue: "목동스포츠센터",
    address: "서울특별시 양천구 목동서로 130 목동스포츠센터",
    spots: "자유형 14명 · 평영·접영 각 7명 · 스타트·턴 14명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간)",
      "1부 스타트·턴 연결 특강 · 14:00~16:00 (2시간)",
    ],
    badge: "특강 + SPECIAL",
    addonSpecialClass: START_TURN_SPECIAL_MOKDONG_OCT18,
  },
  {
    id: 23,
    year: 2026,
    location: "경기 동탄 · 스윔스튜디오제이",
    locationCode: "동탄",
    date: "10월 25일 (일)",
    dateNum: 25,
    month: 10,
    venue: "스윔스튜디오제이",
    address:
      "경기도 화성시 동탄구 동탄신리천로 414 경서타워 4층 스윔스튜디오제이",
    spots: "자유형 14명 · 접영 7명 · 진단 14명",
    scheduleSummaryLines: [
      "1부 제로 특강 · 14:00~16:00 (2시간) · 자유형·접영 (평영 제외)",
      "1부 진단 프로그램 · 14:00~16:00 (2시간)",
    ],
    badge: "특강 + 진단 운영",
  },
  {
    id: 24,
    year: 2026,
    location: "부산 · 조이풀스윔",
    locationCode: "부산",
    date: "11월 8일 (일)",
    dateNum: 8,
    month: 11,
    venue: "조이풀스윔",
    address: "부산광역시 부산진구 백양관문로 20 현대빌딩 지하 1, 2층",
    spots: "자유형 14명 · 접영 7명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간) · 자유형·접영 (평영·진단·스타트·턴 제외)",
    ],
    badge: "특강 운영",
    // 평영·진단·스타트·턴 미운영 (11/8)
  },
  // id 25 강남 11/15 와이키키 — 일정 취소 (2026-11-01). 정원 0으로 신규 모집 중단.
  {
    id: 26,
    year: 2026,
    location: "서울 목동 · 목동스포츠센터",
    locationCode: "목동",
    date: "11월 22일 (일)",
    dateNum: 22,
    month: 11,
    venue: "목동스포츠센터",
    address: "서울특별시 양천구 목동서로 130 목동스포츠센터",
    spots: "자유형 14명 · 평영·접영 각 7명 · 진단 14명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간)",
      "1부 진단 프로그램 · 14:00~16:00",
    ],
    badge: "특강 + 진단 운영",
    // 스타트·턴 미운영 (11/22)
  },
  {
    id: 27,
    year: 2026,
    location: "경기 동탄 · 스윔스튜디오제이",
    locationCode: "동탄",
    date: "11월 29일 (일)",
    dateNum: 29,
    month: 11,
    venue: "스윔스튜디오제이",
    address:
      "경기도 화성시 동탄구 동탄신리천로 414 경서타워 4층 스윔스튜디오제이",
    spots: "자유형 14명 · 접영 7명 (평영 미운영)",
    scheduleSummaryLines: [
      "영법별 장거리 집중 특강 · 14:00~17:00 · 자유형·접영 (평영 제외)",
    ],
    badge: "SPECIAL",
    specialClass: DONGTAN_NOV29_INTENSIVE,
  },
  // id 29 은평 12/12 북한산힐스테이트 — 일정 취소 (2026-12-03). 정원 0으로 신규 모집 중단.
  {
    id: 30,
    year: 2026,
    location: "서울 송파 · 헬스보이짐",
    locationCode: "송파",
    date: "12월 19일 (토)",
    dateNum: 19,
    month: 12,
    venue: "헬스보이짐",
    address: "서울특별시 송파구 송파대로 260 제일 오피스텔 B1~B3",
    spots: "영법 각 7명 · 진단 14명",
    scheduleSummaryLines: [
      "1부 특강 · 17:15~19:15 (2시간)",
      "1부 진단 프로그램 · 17:15~19:15",
    ],
    badge: "특강 + 진단 운영",
  },
  // id 31 목동 12/20 — 일정 취소 (2026-12-03). 정원 0으로 신규 모집 중단.
  // id 32 동탄 12/27 스윔스튜디오제이 — 일정 취소 (2026-12-14). 정원 0으로 신규 모집 중단.
  // id 33 대구 1/9 올스위머 상인점 — 일정 취소 (2026-12-22). 정원 0으로 신규 모집 중단.
  // id 28 부산 1/10 조이풀스윔 — 일정 취소 (2026-12-28). 정원 0으로 신규 모집 중단.
  {
    id: 36,
    year: 2027,
    location: "서울 은평 · 북한산힐스테이트3차",
    locationCode: "은평",
    date: "1월 16일 (토)",
    dateNum: 16,
    month: 1,
    venue: "북한산힐스테이트3차 커뮤니티센터",
    address: "서울시 은평구 불광로 122-10 커뮤니티센터",
    spots: "자유형·접영 각 5명 (평영 모집 마감)",
    scheduleSummaryLines: [
      "1부 특강 · 17:00~19:00 (2시간) · 자유형·접영 (평영 모집 마감)",
    ],
    badge: "특강 운영",
  },
  {
    id: 37,
    year: 2027,
    location: "서울 송파 · 헬스보이짐",
    locationCode: "송파",
    date: "1월 23일 (토)",
    dateNum: 23,
    month: 1,
    venue: "헬스보이짐",
    address: "서울특별시 송파구 송파대로 260 제일 오피스텔 B1~B3",
    spots: "영법 각 5명 · 훈련반 14명 · 저항진단소 7명",
    scheduleSummaryLines: [
      "1부 특강 · 17:15~19:15 (2시간) · 80,000원 · 영법 각 5명",
      "1부 저항제로 훈련반 · 17:15~19:15 · 50,000원 · 자유형",
      "1부 4영법 저항진단소 · 17:15~19:15 · 30,000원",
    ],
    badge: "특강 + 훈련반",
    addonSpecialClass: TRAINING_SPECIAL_FREESTYLE_SONGPA,
    diagnosisStation: DIAGNOSIS_STATION_SONGPA,
  },
  {
    id: 34,
    year: 2027,
    location: "서울 목동 · 목동스포츠센터",
    locationCode: "목동",
    date: "1월 24일 (일)",
    dateNum: 24,
    month: 1,
    venue: "목동스포츠센터",
    address: "서울특별시 양천구 목동서로 130 목동스포츠센터",
    spots: "자유형 10명 · 평영 5명 · 접영 10명 · 훈련반 14명 · 저항진단소 7명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간) · 80,000원 · 자유형 10·평영 5·접영 10",
      "1부 저항제로 훈련반 · 14:00~16:00 · 50,000원 · 자유형",
      "1부 4영법 저항진단소 · 14:00~16:00 · 30,000원",
    ],
    badge: "특강 + 훈련반",
    addonSpecialClass: TRAINING_SPECIAL_FREESTYLE,
    diagnosisStation: DIAGNOSIS_STATION,
  },
  {
    id: 35,
    year: 2027,
    location: "경기 동탄 · 스윔스튜디오제이",
    locationCode: "동탄",
    date: "1월 31일 (일)",
    dateNum: 31,
    month: 1,
    venue: "스윔스튜디오제이",
    address:
      "경기도 화성시 동탄구 동탄신리천로 414 경서타워 4층 스윔스튜디오제이",
    spots: "자유형 10명 · 평영 5명 · 접영 5명 · 훈련반 14명 · 저항진단소 7명",
    scheduleSummaryLines: [
      "1부 특강 · 14:00~16:00 (2시간) · 80,000원 · 자유형 10·평영 5·접영 5",
      "1부 저항제로 훈련반 · 14:00~16:00 · 50,000원 · 자유형",
      "1부 4영법 저항진단소 · 14:00~16:00 · 30,000원",
    ],
    badge: "특강 + 훈련반",
    addonSpecialClass: TRAINING_SPECIAL_FREESTYLE,
    diagnosisStation: DIAGNOSIS_STATION,
  },
];

/** 목록에서 빠진(취소·변경) 일정. 신규 신청은 받지 않고, 이미 결제된 기록의 날짜 확인에만 쓴다. */
export type ArchivedClassSchedule = Pick<
  ClassScheduleItem,
  "id" | "year" | "month" | "dateNum" | "location" | "locationCode"
> & {
  /** 일정 변경 전 신청 키에 남아 있는 월/일 */
  aliasDateNums?: number[];
};

export const ARCHIVED_CLASS_SCHEDULES: ArchivedClassSchedule[] = [
  { id: 21, year: 2026, month: 10, dateNum: 11, locationCode: "중구", location: "서울 중구 · 스포빌키즈쿠아" },
  { id: 25, year: 2026, month: 11, dateNum: 15, locationCode: "강남", location: "강남 · 와이키키 링크&스윔" },
  { id: 28, year: 2026, month: 12, dateNum: 6, locationCode: "부산", location: "부산 · 조이풀스윔" },
  { id: 33, year: 2026, month: 12, dateNum: 5, locationCode: "대구", location: "대구 · 올스위머 상인점" },
  { id: 29, year: 2026, month: 12, dateNum: 12, locationCode: "은평", location: "서울 은평 · 북한산힐스테이트3차", aliasDateNums: [13] },
  { id: 31, year: 2026, month: 12, dateNum: 20, locationCode: "목동", location: "서울 목동 · 목동스포츠센터" },
  { id: 32, year: 2026, month: 12, dateNum: 27, locationCode: "동탄", location: "경기 동탄 · 스윔스튜디오제이" },
  { id: 33, year: 2027, month: 1, dateNum: 9, locationCode: "대구", location: "대구 · 올스위머 상인점" },
  { id: 28, year: 2027, month: 1, dateNum: 10, locationCode: "부산", location: "부산 · 조이풀스윔" },
];

/** 일정 ID 도입 전·이후에 시트에만 남은 과거 수업. 기존 정상 데이터를 오류로 보지 않기 위한 기록. */
export const LEGACY_SHEET_CLASSES: { classDate: string; center: string; locationCode?: string }[] = [
  { classDate: "2026-03-29", center: "서울 서초 인근" },
  { classDate: "2026-04-19", center: "서울 서초 인근" },
  { classDate: "2026-08-09", center: "서울 은평구 · 삼정스포츠 수영장", locationCode: "은평" },
  { classDate: "2026-08-16", center: "인천 청라 · 청라스카이스위밍", locationCode: "청라" },
  { classDate: "2026-09-19", center: "경기 동탄 · 샤크베이 1호점", locationCode: "동탄" },
];

/** VIP 시트에만 있는 과거 수업일 */
export const LEGACY_VIP_DATES = ["2026-04-20"];

export const DEFAULT_CAPACITY_BY_CLASS: Record<string, number> = {
  "[동탄 8/23] 1부 특강 자유형": 7,
  "[동탄 8/23] 1부 특강 평영": 7,
  "[동탄 8/23] 1부 특강 접영": 7,
  "[동탄 8/23] 2부 진단": DIAGNOSIS_WAITLIST_THRESHOLD,
  // 구 키 호환 (마이그레이션 전 설정)
  "[동탄 8/23] 1부 저항제로 자유형": 7,
  "[동탄 8/23] 1부 저항제로 평영": 7,
  "[동탄 8/23] 1부 저항제로 접영": 7,
  "[동탄 8/23] 2부 저항진단": DIAGNOSIS_WAITLIST_THRESHOLD,
  // 목동 8/30: 평영 1레인 · 접영 2·3레인 · 자유형 4레인 · 진단 5·6레인
  "[목동 8/30] 1부 특강 자유형": 7,
  "[목동 8/30] 1부 특강 평영": 7,
  "[목동 8/30] 1부 특강 접영": 14,
  "[목동 8/30] 1부 진단": DIAGNOSIS_WAITLIST_THRESHOLD,
  // 부산 9/6: 자유형 1 · 접영 2 · 평영 3 · 진단 4·5레인
  "[부산 9/6] 1부 특강 자유형": 7,
  "[부산 9/6] 1부 특강 평영": 7,
  "[부산 9/6] 1부 특강 접영": 7,
  "[부산 9/6] 1부 진단": DIAGNOSIS_WAITLIST_THRESHOLD,
  // 은평 9/13
  "[은평 9/13] 1부 특강 자유형": 7,
  "[은평 9/13] 1부 특강 평영": 7,
  "[은평 9/13] 1부 특강 접영": 7,
  "[은평 9/13] 1부 진단": DIAGNOSIS_WAITLIST_THRESHOLD,
  // 목동 9/20
  "[목동 9/20] 1부 특강 자유형": 7,
  "[목동 9/20] 1부 특강 평영": 7,
  "[목동 9/20] 1부 특강 접영": 7,
  "[목동 9/20] 1부 진단": DIAGNOSIS_WAITLIST_THRESHOLD,
  // 청라 9/27
  "[청라 9/27] 1부 특강 자유형": 7,
  "[청라 9/27] 1부 특강 평영": 7,
  "[청라 9/27] 1부 특강 접영": 7,
  "[청라 9/27] 1부 진단": DIAGNOSIS_WAITLIST_THRESHOLD,
  // 부산 10/4 (자유형·진단 미모집)
  "[부산 10/4] 1부 특강 평영": 7,
  "[부산 10/4] 1부 특강 접영": 7,
  // 목동 10/18
  "[목동 10/18] 1부 특강 자유형": 14,
  "[목동 10/18] 1부 특강 평영": 7,
  "[목동 10/18] 1부 특강 접영": 7,
  "[목동 10/18] 1부 진단": 14,
  "[목동 10/18] 1부 특강 스타트": START_TURN_CAPACITY,
  // 구 키 호환 (과거 2부·표시명 저장분)
  "[목동 10/18] 2부 특강 스타트": START_TURN_CAPACITY,
  "[목동 10/18] 2부 특강 스타트·턴 연결": START_TURN_CAPACITY,
  "[목동 10/18] 1부 특강 스타트·턴 연결": START_TURN_CAPACITY,
  // 동탄 10/25 스윔스튜디오제이 (평영 미운영)
  "[동탄 10/25] 1부 특강 자유형": 14,
  "[동탄 10/25] 1부 특강 접영": 7,
  // 평영 구 키 — 모집 중단. 기존 신청 집계 호환용(신규 노출·선택 불가)
  "[동탄 10/25] 1부 특강 평영": 0,
  "[동탄 10/25] 1부 진단": 14,
  // 구 키 호환 (2부에서 1부로 옮기기 전)
  "[동탄 10/25] 2부 진단": 14,
  // 부산 11/8 (평영·진단·스타트·턴 미운영)
  "[부산 11/8] 1부 특강 자유형": 14,
  "[부산 11/8] 1부 특강 접영": 7,
  // 구 키 — 모집 중단. 기존 신청 집계 호환용(신규 노출·선택 불가)
  "[부산 11/8] 1부 특강 평영": 0,
  "[부산 11/8] 1부 진단": 0,
  "[부산 11/8] 1부 특강 스타트": 0,
  "[부산 11/8] 2부 특강 스타트": 0,
  "[부산 11/8] 2부 특강 스타트·턴 연결": 0,
  "[부산 11/8] 1부 특강 스타트·턴 연결": 0,
  // 강남 11/15 와이키키 — 일정 취소 (신규 모집 중단, 기존 신청 집계 호환)
  "[강남 11/15] 1부 특강 자유형": 0,
  "[강남 11/15] 1부 특강 평영": 0,
  "[강남 11/15] 1부 특강 접영": 0,
  // 목동 11/22 (스타트·턴 미운영)
  "[목동 11/22] 1부 특강 자유형": 14,
  "[목동 11/22] 1부 특강 평영": 7,
  "[목동 11/22] 1부 특강 접영": 7,
  "[목동 11/22] 1부 진단": 14,
  // 스타트 구 키 — 모집 중단. 기존 신청 집계 호환용(신규 노출·선택 불가)
  "[목동 11/22] 1부 특강 스타트": 0,
  "[목동 11/22] 2부 특강 스타트": 0,
  "[목동 11/22] 2부 특강 스타트·턴 연결": 0,
  "[목동 11/22] 1부 특강 스타트·턴 연결": 0,
  // 동탄 11/29 (평영 장거리 집중반 미운영)
  "[동탄 11/29] 1부 특강 자유형": 14,
  "[동탄 11/29] 1부 특강 평영": 0,
  "[동탄 11/29] 1부 특강 접영": 7,
  // 동탄 12/27 — 일정 취소 (신규 모집 중단, 기존 신청 집계 호환)
  "[동탄 12/27] 1부 특강 자유형": 0,
  "[동탄 12/27] 1부 특강 평영": 0,
  "[동탄 12/27] 1부 특강 접영": 0,
  "[동탄 12/27] 1부 진단": 0,
  // 구 키 호환 — 대구·부산 12월 일정 취소 (1월로 변경)
  "[대구 12/5] 1부 특강 평영": 0,
  "[대구 12/5] 1부 특강 접영": 0,
  "[대구 12/5] 1부 특강 자유형": 0,
  "[대구 12/5] 1부 진단": 0,
  "[부산 12/6] 1부 특강 자유형": 0,
  "[부산 12/6] 1부 특강 평영": 0,
  "[부산 12/6] 1부 특강 접영": 0,
  "[부산 12/6] 1부 진단": 0,
  // 대구 1/9 올스위머 상인점 — 일정 취소 (신규 모집 중단, 기존 신청 집계 호환)
  "[대구 1/9] 1부 특강 자유형": 0,
  "[대구 1/9] 1부 특강 평영": 0,
  "[대구 1/9] 1부 특강 접영": 0,
  "[대구 1/9] 1부 진단": 0,
  // 부산 1/10 조이풀스윔 — 일정 취소 (신규 모집 중단, 기존 신청 집계 호환)
  "[부산 1/10] 1부 특강 자유형": 0,
  "[부산 1/10] 1부 특강 평영": 0,
  "[부산 1/10] 1부 특강 접영": 0,
  "[부산 1/10] 1부 진단": 0,
  "[부산 1/10] 1부 특강 훈련": 0,
  // 목동 1/24 · 14:00~16:00 (사전등록 할인 대상)
  "[목동 1/24] 1부 특강 자유형": 10,
  "[목동 1/24] 1부 특강 평영": 5,
  "[목동 1/24] 1부 특강 접영": 10,
  "[목동 1/24] 1부 진단": DIAGNOSIS_STATION_CAPACITY,
  "[목동 1/24] 1부 특강 훈련": TRAINING_CAPACITY,
  // 동탄 1/31 2시간 특강 + 훈련반 + 저항진단소
  "[동탄 1/31] 1부 특강 자유형": 10,
  "[동탄 1/31] 1부 특강 평영": 5,
  "[동탄 1/31] 1부 특강 접영": 5,
  "[동탄 1/31] 1부 진단": DIAGNOSIS_STATION_CAPACITY,
  "[동탄 1/31] 1부 특강 훈련": TRAINING_CAPACITY,
  // 은평 12/12 북한산힐스테이트 — 일정 취소 (신규 모집 중단, 기존 신청 집계 호환)
  "[은평 12/12] 1부 특강 자유형": 0,
  "[은평 12/12] 1부 특강 평영": 0,
  "[은평 12/12] 1부 특강 접영": 0,
  "[은평 12/12] 1부 특강 스타트": 0,
  "[은평 12/12] 1부 특강 스타트·턴 연결": 0,
  "[은평 12/12] 1부 진단": 0,
  // 은평 1/16 북한산힐스테이트 — 사전등록 할인 대상 (진단 미운영)
  "[은평 1/16] 1부 특강 자유형": 5,
  // 평영 — 신규 모집 마감. 기존 신청 집계 호환용(신규 노출·선택 불가)
  "[은평 1/16] 1부 특강 평영": 0,
  "[은평 1/16] 1부 특강 접영": 5,
  "[은평 1/16] 1부 특강 스타트": 0,
  "[은평 1/16] 1부 특강 스타트·턴 연결": 0,
  "[은평 1/16] 1부 진단": 0,
  // 구 키 호환 (12/13 → 12/12 취소)
  "[은평 12/13] 1부 특강 자유형": 0,
  "[은평 12/13] 1부 특강 평영": 0,
  "[은평 12/13] 1부 특강 접영": 0,
  "[은평 12/13] 1부 특강 스타트": 0,
  "[은평 12/13] 1부 특강 스타트·턴 연결": 0,
  "[은평 12/13] 1부 진단": 0,
  // 송파 12/19
  "[송파 12/19] 1부 특강 자유형": 7,
  "[송파 12/19] 1부 특강 평영": 7,
  "[송파 12/19] 1부 특강 접영": 7,
  "[송파 12/19] 1부 진단": 14,
  // 송파 1/23 · 12/19와 동일 시간(17:15~19:15) + 훈련반 + 저항진단소 · 사전등록 할인
  "[송파 1/23] 1부 특강 자유형": 5,
  "[송파 1/23] 1부 특강 평영": 5,
  "[송파 1/23] 1부 특강 접영": 5,
  "[송파 1/23] 1부 진단": DIAGNOSIS_STATION_CAPACITY,
  "[송파 1/23] 1부 특강 훈련": TRAINING_CAPACITY,
  // 목동 12/20 — 일정 취소 (신규 모집 중단, 기존 신청 집계 호환)
  "[목동 12/20] 1부 특강 자유형": 0,
  "[목동 12/20] 1부 특강 평영": 0,
  "[목동 12/20] 1부 특강 접영": 0,
  "[목동 12/20] 1부 진단": 0,
  // 구 키 호환 (부산 8/30)
  "[부산 8/30] 1부 특강 자유형": 14,
  "[부산 8/30] 1부 특강 평영": 7,
  "[부산 8/30] 1부 특강 접영": 14,
};

/** 2027년 1월 정원은 개발자 모드에서 저장한 값을 그대로 씁니다. */
export function applyJanuary2027ClinicCapacityLimit(_classKey: string, capacity: number): number {
  return capacity;
}

/** page.tsx 호환 별칭 */
export const DEFAULT_WAITLIST_THRESHOLDS_BY_CLASS = DEFAULT_CAPACITY_BY_CLASS;

export function isDiagnosisEnrollmentKey(className: string): boolean {
  return /^\[[^\]]+\]\s+\d+부\s*진단$/.test(className);
}

type ScheduleLabelSource = {
  locationCode: string;
  month: number;
  dateNum: number;
  year?: number;
};

/** 같은 지역·월·일로 등록된 적 있는 가장 이른 연도 */
function findEarliestScheduleYear(event: ScheduleLabelSource): number | null {
  let earliest: number | null = null;
  const all: ArchivedClassSchedule[] = [...CLASS_SCHEDULES, ...ARCHIVED_CLASS_SCHEDULES];
  for (const item of all) {
    if (item.locationCode !== event.locationCode || item.month !== event.month) continue;
    if (item.dateNum !== event.dateNum && !item.aliasDateNums?.includes(event.dateNum)) continue;
    if (earliest === null || item.year < earliest) earliest = item.year;
  }
  for (const legacy of LEGACY_SHEET_CLASSES) {
    if (legacy.locationCode !== event.locationCode) continue;
    const [y, m, d] = legacy.classDate.split("-").map(Number);
    if (m === event.month && d === event.dateNum && (earliest === null || y < earliest)) earliest = y;
  }
  return earliest;
}

/**
 * 신청 키의 일정 부분. 기본은 "목동 10/18".
 * 같은 지역·월·일의 이전 연도 일정이 있으면 "목동 2027/10/18"처럼 연도를 넣어 구분한다.
 */
export function getClassScheduleLabel(event: ScheduleLabelSource): string {
  const base = `${event.month}/${event.dateNum}`;
  if (event.year) {
    const earliest = findEarliestScheduleYear(event);
    if (earliest !== null && earliest !== event.year) {
      return `${event.locationCode} ${event.year}/${base}`;
    }
  }
  return `${event.locationCode} ${base}`;
}

/** `[목동 10/18] 1부 특강 스타트` — 회차는 항상 1부 */
export function getStartTurnEnrollmentKey(event: {
  year?: number;
  locationCode: string;
  month: number;
  dateNum: number;
}): string {
  return `[${getClassScheduleLabel(event)}] ${START_TURN_SESSION} ${START_TURN_CLASS_KEY}`;
}

export function isStartTurnEnrollmentKey(className: string): boolean {
  const name = String(className || "").trim();
  if (!name) return false;
  // 신규 저장값/정원키: ... 특강 스타트, 시트 클래스명 "스타트"
  if (/(?:^|\s)특강\s*스타트$/.test(name) || name === "스타트") return true;
  // 화면 표시명 · 레거시 저장값
  if (name.includes("스타트·턴") || name.includes(START_TURN_DISPLAY_NAME)) {
    return true;
  }
  return false;
}

/** `[부산 1/10] 1부 특강 훈련` */
export function getTrainingEnrollmentKey(event: {
  year?: number;
  locationCode: string;
  month: number;
  dateNum: number;
}): string {
  return `[${getClassScheduleLabel(event)}] ${TRAINING_SESSION} ${TRAINING_CLASS_KEY}`;
}

export function isTrainingEnrollmentKey(className: string): boolean {
  const name = String(className || "").trim();
  if (!name) return false;
  if (/(?:^|\s)특강\s*훈련$/.test(name) || name === "훈련" || name === "훈련반") {
    return true;
  }
  if (name.includes(TRAINING_DISPLAY_NAME) || /훈련반/.test(name)) {
    return true;
  }
  return false;
}

export function toClassScheduleIsoDate(event: {
  year: number;
  month: number;
  dateNum: number;
}): string {
  const mm = String(event.month).padStart(2, "0");
  const dd = String(event.dateNum).padStart(2, "0");
  return `${event.year}-${mm}-${dd}`;
}

/** `[동탄 10/25] 1부 특강 자유형` → 지역/월/일 */
export function parseEnrollmentKeyLabel(classKey: string): {
  locationCode: string;
  month: number;
  dateNum: number;
  year?: number;
} | null {
  const matched = String(classKey || "")
    .trim()
    .match(/^\[([^\]]+?)\s+(?:(\d{4})\/)?(\d{1,2})\/(\d{1,2})\]/);
  if (!matched) return null;
  return {
    locationCode: matched[1].trim(),
    month: Number(matched[3]),
    dateNum: Number(matched[4]),
    ...(matched[2] ? { year: Number(matched[2]) } : {}),
  };
}

/** 신청 키의 일정 부분이 가리키는 연도. 연도 없는 키는 그 키를 처음 쓴 일정의 연도다. */
export function getEnrollmentKeyYear(parsed: ScheduleLabelSource): number | null {
  return parsed.year ?? findEarliestScheduleYear(parsed);
}

/**
 * 신청 키(classKey) 하나로 일정 정본을 찾습니다.
 * 날짜·장소·링크는 이 결과를 기준으로만 저장해야 합니다.
 */
export function resolveClassScheduleFromEnrollmentKey(classKey: string) {
  const parsed = parseEnrollmentKeyLabel(classKey);
  if (!parsed) {
    console.warn("[일정매핑] enrollment key에서 날짜를 읽지 못함:", classKey);
    return null;
  }
  const year = getEnrollmentKeyYear(parsed);
  const matches = CLASS_SCHEDULES.filter(
    (item) =>
      item.year === year &&
      item.locationCode === parsed.locationCode &&
      item.month === parsed.month &&
      item.dateNum === parsed.dateNum,
  );
  const schedule = matches.length === 1 ? matches[0] : undefined;
  if (!schedule) {
    console.warn("[일정매핑] CLASS_SCHEDULES에서 일정을 찾지 못함:", {
      classKey,
      parsed,
    });
    return null;
  }
  const isoDate = toClassScheduleIsoDate(schedule);
  console.log("[일정매핑] enrollment key → 일정 확정:", {
    classKey,
    classId: schedule.id,
    isoDate,
    location: schedule.location,
  });
  return {
    schedule,
    isoDate,
    location: schedule.location,
  };
}

/** 「[송파 1/23] 1부 진단」 → 해당 일정의 4영법 저항진단소 정보 (없으면 null) */
export function resolveDiagnosisStation(
  classKey: string,
): DiagnosisStationInfo | null {
  const key = String(classKey || "").trim();
  if (!isDiagnosisEnrollmentKey(key)) return null;
  return (
    resolveClassScheduleFromEnrollmentKey(key)?.schedule.diagnosisStation ??
    null
  );
}

/** 시트 Q열 링크: 1부-미배정-2026-10-25 */
export function buildSheetScheduleLink(params: {
  session: string;
  lane?: string;
  isoDate: string;
}): string {
  const session =
    String(params.session || "").match(/\d+부/)?.[0] ||
    String(params.session || "").trim() ||
    "1부";
  const lane = String(params.lane || "미배정").trim() || "미배정";
  const isoDate = String(params.isoDate || "").trim();
  if (!isoDate) return `${session}-${lane}`;
  return `${session}-${lane}-${isoDate}`;
}
