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

/** 코치 소개 — /3week 코치 선택 시 표시. photoSrc에 이미지 경로를 넣으면 사진이 보입니다. */
export type ThreeWeekCoachProfile = {
  displayName: string;
  /** 예: /coaches/seunggi.jpg — 파일이 없으면 사진 자리만 표시 */
  photoSrc?: string;
  summary: string[];
  career?: string[];
  credentials?: string[];
  specialties: string[];
  recommendedFor: string[];
};

export const THREE_WEEK_COACH_PROFILES: Record<
  ThreeWeekCoach,
  ThreeWeekCoachProfile
> = {
  승기: {
    displayName: "스윔잇 승기 코치",
    photoSrc: "/coaches/seunggi.jpg",
    summary: ["수영 지도 24년차", "생활수영 전문 베테랑 코치"],
    career: [
      "2002년 종로 국민생활관 수영강사로 지도 시작",
      "2006~2008 양천구 시설관리공단 신월문화센터 수영강사",
      "2010~2011 강서구 시설관리공단 수영강사",
      "2014~2015 양천구 시설관리공단 수영강사",
      "2015~2025 신도림 생활관 수영강사",
    ],
    credentials: [
      "상명대학교 체육학과 졸업",
      "생활체육지도자 3급 수영",
      "수상인명구조요원 · 수상인명구조강사",
    ],
    specialties: [
      "성인 자유형 기본기 및 자세 교정",
      "호흡·밸런스·스트로크 연결 교정",
      "오랜 현장 경험을 바탕으로 한 생활수영 맞춤 지도",
    ],
    recommendedFor: [
      "자유형 기본기를 다시 제대로 잡고 싶은 분",
      "호흡과 팔 동작의 연결이 어려운 분",
      "힘을 많이 쓰는데 앞으로 잘 나가지 않는 분",
      "오랜 지도 경험을 가진 베테랑 코치에게 세밀하게 배우고 싶은 분",
    ],
  },
  정민: {
    displayName: "스윔잇 정민 코치",
    photoSrc: "/coaches/jungmin.jpg",
    summary: ["국가대표 출신 오픈워터 스페셜리스트", "전국체전 다수 메달리스트"],
    career: [
      "2019 광주 세계선수권 국가대표",
      "2022 부다페스트 세계선수권 국가대표",
      "2022 항저우 아시안게임 국가대표",
      "2023 후쿠오카 세계선수권 국가대표",
      "2023 수영 국가대표",
    ],
    specialties: ["자유형 중·고급 교정", "접영 기초 안정화 지도"],
    recommendedFor: [
      "장거리 자유형이 힘든 분",
      "체력 분배·호흡 리듬이 안 맞는 분",
      "물의 흐름을 타는 감각을 배우고 싶은 분",
    ],
  },
  준희: {
    displayName: "스윔잇 준희 코치",
    photoSrc: "/coaches/junhee.jpg",
    summary: [
      "서울시 대표 접영·평영 단거리 선수",
      "연세대학교 체육교육학과 졸업",
    ],
    career: [
      "2010 용산초등학교 수영강사",
      "2011 상경중학교 수영강사",
      "2012 월드컵 스파랜드 수영장 수영강사",
    ],
    specialties: [
      "평영 기초 안정화",
      "평영 킥 타이밍 및 연결 동작 교정",
      "초급자 눈높이 중심 평영 지도",
    ],
    recommendedFor: [
      "평영 킥이 자꾸 가라앉는 분",
      "타이밍이 맞지 않아 앞으로 안 나가는 분",
      "평영을 처음부터 제대로 배우고 싶은 분",
      "힘으로 차는 평영이 아닌, 흐름 있는 평영을 배우고 싶은 분",
    ],
  },
  선웅: {
    displayName: "스윔잇 선웅 코치",
    photoSrc: "/coaches/sunwoong.jpg",
    summary: [
      "18년 이상 현장 베테랑 지도 강사",
      "하남종합운동장 장기 근무",
      "올림픽수영장, YMCA 등 다수 기관 지도",
      "생활스포츠지도사 1급",
    ],
    specialties: ["접영 기초 안정화", "자유형 기본기 정립"],
    recommendedFor: [
      "기초부터 차근차근 배우고 싶은 분",
      "자유형·평영 기본기가 흔들리는 분",
      "물 적응이 아직 불안한 분",
      "기초를 탄탄하게 만들고 싶은 분",
    ],
  },
  승윤: {
    displayName: "스윔잇 승윤 코치",
    photoSrc: "/coaches/seungyun.jpg",
    summary: [
      "2016 국가대표 후보선수",
      "2015 청소년대표 선수",
      "대통령배 전국수영대회 접영 50m 우승",
      "김천전국수영대회 접영 50m 우승 · 대회신기록",
      "대통령배 전국수영대회 접영 50m · 100m 우승",
      "전국소년체전 자유형 100m 2위 · 자유형 50m 3위",
      "전문스포츠지도사 2급(수영) · 수상구조사 1급",
    ],
    specialties: [
      "자유형 기본 자세 및 스트로크 교정",
      "호흡과 스트로크 연결, 효율적인 추진력 만들기",
      "접영 웨이브·킥·팔 동작의 타이밍 교정",
      "선수 경험을 바탕으로 한 초급부터 중·상급까지 단계별 지도",
    ],
    recommendedFor: [
      "자유형을 기초부터 제대로 다시 잡고 싶은 분",
      "힘은 많이 쓰는데 자유형이 앞으로 잘 나가지 않는 분",
      "자유형 호흡과 팔 동작의 연결이 어려운 분",
      "접영 웨이브와 팔 동작이 따로 노는 분",
      "더 적은 힘으로 효율적인 영법을 만들고 싶은 분",
    ],
  },
};

export type ThreeWeekCurriculumGoal = {
  title: string;
  items: string[];
};

export type ThreeWeekCurriculumSession = {
  week: number;
  title: string;
  subtitle?: string;
  description?: string;
  focus: string[];
  /** 주차 안의 교정 목표. 있으면 목록보다 먼저 보여 줍니다. */
  goals?: ThreeWeekCurriculumGoal[];
};

export type ThreeWeekCurriculumBlock = {
  title: string;
  items: string[];
};

export type ThreeWeekCoachCurriculum = {
  programTitle?: string;
  /** 주차제가 아닌 반복 커리큘럼 설명 */
  intro?: string;
  /** 코치가 올린 수업 계획서 PDF */
  planPdfHref?: string;
  repeatingTitle?: string;
  repeatingBlocks?: ThreeWeekCurriculumBlock[];
  progressionNoteTitle?: string;
  progressionNote?: string;
  sessions: ThreeWeekCurriculumSession[];
};

/** 코치별 3주 커리큘럼 — 신청 페이지에서 코치 선택 시 표시 */
export const THREE_WEEK_CURRICULUM_BY_COACH: Partial<
  Record<ThreeWeekCoach, ThreeWeekCoachCurriculum>
> = {
  승기: {
    programTitle: "발차기·호흡·팔동작을 연결하는 자유형 자세 교정",
    intro:
      "김승기 코치님의 수업은 주차마다 서로 다른 동작을 배우는 방식이 아닙니다. 매주 발차기부터 호흡, 팔동작까지 반복해서 연습하고, 익숙해진 동작은 시간을 줄여 다음 단계에 더 집중합니다.",
    repeatingTitle: "매주 반복해서 배우는 내용",
    repeatingBlocks: [
      {
        title: "1. 킥과 몸의 균형",
        items: [
          "자유형·배영·사이드 발차기 연습",
          "짧은 구간 무호흡 자유형 발차기",
          "발차기와 몸의 균형 점검",
        ],
      },
      {
        title: "2. 호흡 연결",
        items: [
          "사이드 발차기를 하며 호흡 연습",
          "킥판 없이 자유형 발차기와 호흡 연결",
        ],
      },
      {
        title: "3. 물속 팔동작",
        items: [
          "다운 → 풀 → 푸쉬 → 리커버리 순서 연습",
          "천천히 스트로크하며 물을 잡고 미는 감각 익히기",
          "푸쉬 동작에서 손바닥으로 물을 밀어내는 자세 연습",
        ],
      },
      {
        title: "4. 자세 교정과 동작 연결",
        items: [
          "다운 동작과 하이엘보 자세 점검",
          "지상 훈련과 코치의 동작 교정",
          "팔을 잡아주며 리커버리 자세 교정",
          "짧은 구간 자유형을 통해 배운 동작 연결하기",
        ],
      },
    ],
    progressionNoteTitle: "3주 동안의 진행 방식",
    progressionNote:
      "매주 같은 기본기를 반복하면서 수강생의 적응도에 맞춰 연습 시간과 난이도를 조정합니다. 기본 동작이 익숙해지면 발차기와 호흡 연습은 간결하게 진행하고, 팔동작과 전체 동작 연결에 더 많은 시간을 할애합니다.",
    sessions: [],
  },
  준희: {
    sessions: [
      {
        week: 1,
        title: "자유형의 기본기 & 내 몸의 이해",
        focus: ["스컬링", "킥연습", "풀 동작"],
      },
      {
        week: 2,
        title: "평영 팔돌리기",
        subtitle: "평영의 이해와 평영의 기본기 활용",
        focus: ["물잡기", "상체 쓰는방법", "호흡법"],
      },
      {
        week: 3,
        title: "평영 타이밍, 킥 교정",
        subtitle: "평영의 이해와 평영의 기본기 활용",
        focus: ["킥풀타이밍 맞추기", "킥 교정", "글라이딩 이용하는 꿀팁"],
      },
    ],
  },
  선웅: {
    programTitle: "3주 집중 교정 과정",
    intro:
      "1주차는 적은 힘으로 오래 가는 자유형, 2주차는 가볍고 부드러운 접영 기초, 3주차는 접영 심화와 턴입니다. 담당 강사는 황선웅 코치입니다.",
    planPdfHref: "/3week/sunwoong-lesson-plan.pdf",
    sessions: [
      {
        week: 1,
        title: "자유형 심화",
        subtitle:
          "적은 힘으로 오래 지속할 수 있는 효율적인 자유형 스트로크 만들기",
        focus: [],
        goals: [
          {
            title: "저항 없이 추진력을 유지하는 유선형 자세",
            items: [
              "머리 포지션 및 시선 처리",
              "손·손끝의 위치, 팔꿈치",
              "호흡 방법 및 시선",
              "롤링(로테이션): 몸 좌우 밸런스와 상체 움직임",
              "킥: 저항을 받지 않는 발차기와 다리 위치",
            ],
          },
          {
            title: "자유형 스트로크 이해하기 (캐치-풀-푸시-리커버리)",
            items: [
              "단계별 스컬링 훈련",
              "캐치: 하이엘보, 팔꿈치·손 위치, 손바닥과 전완 활용",
              "풀: 광배와 등을 써서 물을 효율적으로 당기기",
              "푸시: 허벅지까지 밀어 리커버리로 연결",
              "리커버리: 하이엘보로 통증 없이 흐름 이어가기",
            ],
          },
          {
            title: "드릴로 부드러운 자유형 만들기",
            items: [
              "원 핸드 암 드릴(한 팔 자유형): 캐치-풀-푸시-리커버리 연결",
              "캐치 업 드릴: 손바닥과 전완으로 물을 느끼는 감각",
              "핑거 팁 드래그 드릴: 킥이 가라앉지 않고 어깨에 무리 없는 동작",
            ],
          },
        ],
      },
      {
        week: 2,
        title: "접영 기초",
        subtitle:
          "웨이브(입수)와 스트로크 타이밍(출수)으로 부드럽고 가벼운 접영",
        focus: [],
        goals: [
          {
            title: "입수할 때 무게중심을 옮겨 접영 웨이브 익히기",
            items: [
              "머리: 입수·출수 위치와 시선",
              "손: 손끝 위치와 팔꿈치",
              "등과 허리로 만드는 웨이브",
              "킥: 무릎 각도와 허벅지 움직임",
            ],
          },
          {
            title: "부력을 이용한 출수로 가볍게 물 밖으로 나오기",
            items: [
              "물이 몸을 띄워 주는 힘(부력)을 느끼며 자연스럽게 출수",
              "부력에 맞춘 스트로크 타이밍",
              "몸과 하체가 일직선인 채 저항 없이 앞으로 나가기",
              "풀: 손이 허벅지 끝까지 밀어 주는 스트로크",
            ],
          },
        ],
      },
      {
        week: 3,
        title: "접영 심화 / 턴",
        subtitle: "접영 스트로크, 미끄러지는 자세, 벽을 쓰는 턴",
        focus: [],
        goals: [
          {
            title: "접영 스트로크를 단계별로 교정하기 (캐치-풀-푸시-리커버리)",
            items: [
              "캐치: 팔꿈치와 손끝 위치",
              "풀: 캐치 모양을 유지하는 자세",
              "푸시: 허벅지까지 손바닥으로 밀기",
              "리커버리: 어깨 통증과 저항 없이 팔 되돌리기",
            ],
          },
          {
            title: "앞에서 오는 저항을 줄이는 상체 자세",
            items: [
              "스케이트 드릴: 출수 후에도 미끄러지며 앞으로 가기",
              "앞서 배운 출수·스트로크 타이밍과 연결",
              "스트로크 타이밍, 상체 움직임, 출수 킥을 단계별로 잇기",
            ],
          },
          {
            title: "벽을 최대한 쓰는 턴 (사이드턴, 플립턴)",
            items: [
              "턴을 하는 이유: 스피드, 효율, 안전",
              "사이드턴: 머리·손끝 위치, 시선, 손이 닿을 때와 벽을 밀 때",
              "사이드턴: 하체(무릎)를 상체(배꼽) 쪽으로 가져와 교차 회전",
              "플립턴: 머리·손 위치, 시선, 벽과의 거리",
              "플립턴: 상체(머리·가슴)를 하체(무릎) 쪽으로 접어 회전",
              "벽을 민 뒤 저항이 생기는 동작과, 저항 없이 나가는 자세 비교",
            ],
          },
        ],
      },
    ],
  },
  정민: {
    programTitle: "장거리 수영 단계적으로 완성시키기",
    sessions: [
      {
        week: 1,
        title: "저항을 줄이는 자유형 자세",
        subtitle: "물을 가르는 자세 만들기",
        description:
          "장거리 수영에서 체력 소모를 줄이기 위한 기본 자세 교정",
        focus: [
          "머리를 들지 않고 수평 자세 유지하기",
          "롤링 자세 안됨 / 과도한 롤링 방지",
          "입수 시 중심선 유지하기",
          "머리 포지션: 머리 위치, 시선",
          "몸 밸런스: 수평 자세, 하체 가라앉음 교정",
          "로테이션: 롤링",
          "호흡: 머리 들림, 좌우 밸런스",
        ],
      },
      {
        week: 2,
        title: "추진력을 만드는 자유형",
        subtitle: "힘을 효율적으로 전달하는 스트로크",
        description: "물을 효과적으로 잡고 밀어내는 기술 배우기",
        focus: [
          "팔꿈치가 무너지지 않는 캐치",
          "손바닥과 전완으로 물을 잡는 감각",
          "광배근을 이용한 추진력 전달",
          "리커버리에서 불필요한 힘 빼기",
          "캐치: 전방 캐치 형성 및 팔꿈치 위치",
          "풀, 푸쉬: 광배근을 이용한 당기기, 허벅지 방향으로 끝까지 밀기",
          "리커버리: 팔꿈치 리커버리",
          "스컬링: 물을 느끼는 감각",
        ],
      },
      {
        week: 3,
        title: "장거리 수영을 위한 턴과 연결",
        subtitle: "벽에서도 흐름이 끊기지 않는 자유형",
        description:
          "벽 앞에서 불필요한 스트로크를 줄이며, 회전 시 몸을 작게 말아 회전하기 / 벽을 찬 후 저항이 적은 자세 유지하기 / 수중 구간에서 수면 전환까지 자연스럽게 연결하기",
        focus: [
          "사이드턴 / 플립턴: 빠르고 효율적인 턴",
          "스트림라인: 벽 밀기 후 유선형 자세",
          "브레이크 아웃: 수면으로 올라오는 타이밍, 첫 스트로크",
        ],
      },
    ],
  },
};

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
  process.env.THREE_WEEK_GOOGLE_SHEETS_TAB || "신청결제";
