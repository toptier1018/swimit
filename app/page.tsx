"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  MapPin,
  Clock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  User,
  Phone,
  MapPinned,
  MessageSquare,
  Mail,
  X,
  Calendar,
  CreditCard,
  Check,
  MessageCircle,
  RefreshCw,
  BadgePercent,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  submitToNotion,
  submitPaidToNotion,
  updatePaymentInNotion,
  checkPaymentStatus,
  getClassEnrollmentCounts,
  findOrCreateApplicant,
} from "@/app/actions/notion";
import {
  hasNovemberOpenDiscount,
  isNovemberAdvanceReservationOpen,
  isNovemberDiscountEligibleClass,
  isNovemberPaidOpen,
  isNovemberSchedule,
  NOVEMBER_BENEFIT_AMOUNT,
  NOVEMBER_BENEFIT_END,
  NOVEMBER_PAID_OPEN_START,
} from "@/lib/november-reservation";
import {
  DECEMBER_ADVANCE_END,
  DECEMBER_BENEFIT_AMOUNT,
  DECEMBER_BENEFIT_END,
  DECEMBER_PAID_OPEN_START,
  hasDecemberOpenDiscount,
  isDecemberAdvanceReservationOpen,
  isDecemberDiscountEligibleClass,
  isDecemberPaidOpen,
  isDecemberSchedule,
} from "@/lib/december-reservation";
import {
  JANUARY_BENEFIT_AMOUNT,
  JANUARY_BENEFIT_END,
  JANUARY_PAID_OPEN_START,
  hasJanuaryOpenDiscount,
  isJanuaryAdvanceReservationOpen,
  isJanuaryDiscountEligibleClass,
  isJanuaryPaidOpen,
  isJanuarySchedule,
} from "@/lib/january-reservation";
import { checkDuplicateForSameClass } from "@/app/actions/google-sheets";
import {
  EMPTY_TRAFFIC_SOURCE,
  TRAFFIC_SOURCE_STORAGE_KEY,
  hasAnyTrafficValue,
  parseStoredTrafficSource,
  readTrafficSourceFromParams,
  resolveReferralPath,
  toTrafficRecord,
  type TrafficSource,
} from "@/lib/traffic-source";
import { savePendingCardEnrollment } from "@/lib/card-enrollment";
import { formatAlimtalkDepositDeadline, formatBankTransferDeadline } from "@/lib/deposit-deadline";
import {
  VideoConsentDialog,
  VideoConsentItem,
} from "@/components/video-consent";
import {
  CLASS_VIDEO_CONSENT_VERSION,
  RESISTANCE_VIDEO_CONSENT_VERSION,
  getVideoConsentCopy,
  getVideoConsentKind,
  isResistanceDiagnosisProduct,
  type ResistanceContentConsent,
} from "@/lib/resistance-content-consent";

import {
  CompanionDiscountHint,
  CompanionDiscountPromo,
  COMPANION_DISCOUNT_KAKAO_URL,
  COMPANION_DISCOUNT_SECTION_ID,
} from "@/components/companion-discount-promo";
import { SwimitTourPromo } from "@/components/swimit-tour-promo";
import { ProgramFitCompareSection } from "@/components/program-fit-compare-section";
import { DIAGNOSIS_BASE_AMOUNT } from "@/lib/class-payment-amount";

import {
  CLASS_SCHEDULES,
  DEFAULT_WAITLIST_THRESHOLD,
  DIAGNOSIS_STATION_SESSION,
  DIAGNOSIS_WAITLIST_THRESHOLD,
  DEFAULT_WAITLIST_THRESHOLDS_BY_CLASS,
  getStartTurnEnrollmentKey,
  getTrainingEnrollmentKey,
  isDiagnosisEnrollmentKey,
  isStartTurnEnrollmentKey,
  isTrainingEnrollmentKey,
  matchesSpecialClassOption,
  resolveClassScheduleFromEnrollmentKey,
  resolveDiagnosisStation,
  START_TURN_CAPACITY,
  START_TURN_DISPLAY_NAME,
  START_TURN_SESSION,
  START_TURN_SHEET_LABEL,
  START_TURN_SPECIAL,
  TRAINING_CAPACITY,
  TRAINING_CLASS_NAME,
  TRAINING_DISPLAY_NAME,
  TRAINING_PRICE,
  TRAINING_SHEET_LABEL,
  TRAINING_SPECIAL_FREESTYLE,
  toClassScheduleIsoDate,
  type ClassScheduleItem,
  type DiagnosisStationInfo,
  type SpecialClassInfo,
} from "@/lib/class-schedule-data";
import {
  isDiagnosisNewBookingBlockedForSchedule,
  DIAGNOSIS_NEW_BOOKING_BLOCKED_MESSAGE,
} from "@/lib/diagnosis-cutoff";

type ClassItem = ClassScheduleItem;
const classes: ClassItem[] = CLASS_SCHEDULES;

const DEPOSIT_BANK_NAME = "농협";
const DEPOSIT_ACCOUNT_NUMBER = "302-1710-5277-51";
const DEPOSIT_ACCOUNT_HOLDER = "장연성";
const DEPOSIT_ACCOUNT_LABEL = `${DEPOSIT_BANK_NAME} ${DEPOSIT_ACCOUNT_NUMBER}`;

// 오픈 전 임시 설정: 전체 클래스를 '예약대기'로 강제 표시
// 개발자 모드에서 대기 해제/기준 변경이 필요하므로 기본은 false로 둡니다.
const FORCE_ALL_WAITLIST = false;

type StrokeType = "자유형" | "평영" | "접영" | "턴" | "배영";
type ProductType = "zero" | "diagnosis";

const STROKE_ORDER: StrokeType[] = ["자유형", "평영", "접영"];
/** 시간표에 턴·배영이 있을 때도 선택 목록에 포함 */
const STROKE_ORDER_ALL: StrokeType[] = ["자유형", "평영", "접영", "턴", "배영"];

/** 제로 특강과 진단 프로그램을 서로 다른 부로 운영하는 동탄 일정 (1/31은 12/27처럼 동시 운영) */
const DONGTAN_AUGUST_CLASS_ID = 13;
const DONGTAN_OCTOBER_CLASS_ID = 23;
const DONGTAN_DUAL_PRODUCT_CLASS_IDS = new Set([
  DONGTAN_AUGUST_CLASS_ID,
  DONGTAN_OCTOBER_CLASS_ID,
]);

const PRODUCT_CATALOG: Record<
  ProductType,
  {
    name: string;
    tag: string;
    timeLabel: string;
    time: string;
    session: string;
    price: number;
    originalPrice: number;
    strokeCount: number;
    buttonLabel: string;
    description: string;
    includes: string[];
    couponNote?: string;
    priceBadge: string;
  }
> = {
  zero: {
    name: "저항 제로 특강",
    tag: "현장 교정",
    timeLabel: "14:00~16:00 · 2시간",
    time: "14:00 ~ 16:00",
    session: "1부 특강",
    price: 80000,
    originalPrice: 150000,
    strokeCount: 1,
    buttonLabel: "저항 제로 특강 신청하기",
    description:
      "코치와 함께 Before/After 수중 촬영으로 직접 교정하는 특강입니다.",
    includes: [
      "영법 1개 집중 교정",
      "코치 1명당 최대 7명",
      "Before 수중 촬영",
      "저항 원인 분석",
      "실시간 현장 교정",
      "After 수중 촬영",
      "개인 영상 피드백 후 연습 방향 제시",
    ],
    priceBadge: "",
  },
  diagnosis: {
    name: "저항 진단 프로그램",
    tag: "촬영 · 분석",
    timeLabel: "2시간",
    time: "2시간",
    session: "1부 진단",
    price: DIAGNOSIS_BASE_AMOUNT,
    originalPrice: DIAGNOSIS_BASE_AMOUNT,
    strokeCount: 4,
    buttonLabel: "저항 진단 프로그램 예약하기",
    description:
      "4가지 영법 촬영과 어항샷, 저항분석리포트로 현재 자세를 확인합니다.",
    includes: [
      "4가지 영법 모두 촬영 (자유형·배영·평영·접영)",
      "2가지 영법 어항샷 촬영",
      "1가지 영법 저항분석리포트와 교본 비교 편집본",
      "자유수영 2시간 (개인 촬영 가능)",
    ],
    priceBadge: "",
  },
};

/** 어항샷 샘플 영상 (유튜브) */
const formatWon = (amount: number) => `₩${amount.toLocaleString()}`;

/** 특강에서 해결하고 싶은 점 — 1개만 선택 */
const FOCUS_GOAL_OTHER = "기타";
const FOCUS_GOAL_OPTIONS = [
  "호흡 개선",
  "발차기 개선",
  "팔돌리기 개선",
  "몸이나 다리가 가라앉아요",
  "타이밍 개선",
  "웨이브 개선",
  "롤링 개선",
  "어떤 동작부터 고쳐야 할지 모르겠어요.",
  FOCUS_GOAL_OTHER,
] as const;

function buildFocusGoalMessage(selected: string[], otherText: string): string {
  return selected
    .map((item) =>
      item === FOCUS_GOAL_OTHER
        ? `기타: ${otherText.trim()}`
        : item,
    )
    .filter((item) => item !== "기타:")
    .join(", ");
}

/** 12·1월 사전등록 정상가 — 특강/스타트 8만 · 진단 4만 · 훈련반 5만 · 동탄 장거리 11.5만 */
const getDecemberListPrice = (input: {
  schedule?: { specialClass?: SpecialClassInfo | null } | null;
  productType?: ProductType | null;
  classKey?: string;
}): number => {
  if (
    input.productType === "diagnosis" ||
    /진단/.test(String(input.classKey || ""))
  ) {
    return DIAGNOSIS_BASE_AMOUNT;
  }
  if (isTrainingEnrollmentKey(String(input.classKey || ""))) {
    return TRAINING_PRICE;
  }
  if (input.schedule?.specialClass?.specialType === "intensive-3h") {
    return input.schedule.specialClass.price || 115000;
  }
  return 80000;
};

/** 12월·1월 사전등록(결제 없음) 공통 */
const isDecOrJanAdvanceOpen = (
  schedule?: { year: number; month: number } | null,
) =>
  isDecemberAdvanceReservationOpen(schedule) ||
  isJanuaryAdvanceReservationOpen(schedule);

/** 12월·1월 오픈 할인 결제 기간 공통 */
const hasDecOrJanOpenDiscount = (
  schedule?: { year: number; month: number } | null,
) => hasDecemberOpenDiscount(schedule) || hasJanuaryOpenDiscount(schedule);

const getAdvanceDiscountUntilHint = (
  schedule?: { year: number; month: number } | null,
) =>
  isJanuarySchedule(schedule) || hasJanuaryOpenDiscount(schedule)
    ? "12월 15일까지"
    : "11월 15일까지";

/** 정가 취소선 + 할인가 표시 */
const ProductPriceLabel = ({
  price,
  originalPrice,
  badge = "런칭특가",
  className = "",
  reservationOnly = false,
  reservationBenefit = false,
  reservationOnlyHint = "10월 13일부터 정식 오픈·결제",
  reservationOnlyTitle = "우선예약",
  /** 12월 사전예약(결제 없음)용: 정상가 표시 + 5,000원 할인 + 나중에 결제 금액 */
  advanceListPrice,
}: {
  price: number;
  originalPrice: number;
  badge?: string;
  className?: string;
  reservationOnly?: boolean;
  reservationBenefit?: boolean;
  reservationOnlyHint?: string;
  reservationOnlyTitle?: string;
  advanceListPrice?: number;
}) =>
  reservationOnly ? (
    <span className="block rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm leading-5 text-blue-950">
      {reservationBenefit ? (
        <>
          <span className="block text-xs font-bold text-blue-700">
            {reservationOnlyTitle}
          </span>
          <strong className="font-bold">지금 결제 없이 등록</strong>
          <span className="mt-0.5 block text-xs font-medium text-blue-800">
            {reservationOnlyHint}
          </span>
          {typeof advanceListPrice === "number" && advanceListPrice > 0 ? (
            <span className="mt-1.5 block space-y-0.5">
              <span className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-xs text-gray-500 line-through">
                  {advanceListPrice.toLocaleString()}원
                </span>
                <span className="text-sm font-extrabold text-blue-800">
                  {(
                    advanceListPrice - DECEMBER_BENEFIT_AMOUNT
                  ).toLocaleString()}
                  원
                </span>
              </span>
              <span className="block text-xs font-semibold text-blue-700">
                5,000원 할인 혜택 · 나중에 결제{" "}
                {(
                  advanceListPrice - DECEMBER_BENEFIT_AMOUNT
                ).toLocaleString()}
                원
              </span>
            </span>
          ) : null}
        </>
      ) : (
        "지금 결제 없이 예약하기"
      )}
    </span>
  ) : reservationBenefit ? (
    <span
      className={`inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 ${className}`}
    >
      <span className="text-xs font-medium text-gray-400 line-through">
        {formatWon(price)}
      </span>
      <span className="text-base font-extrabold text-blue-800">
        {formatWon(price - DECEMBER_BENEFIT_AMOUNT)}
      </span>
      <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[11px] font-bold text-white sm:text-xs">
        오픈 혜택
      </span>
    </span>
  ) : (
    <span
      className={`inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 ${className}`}
    >
      {originalPrice > price ? (
        <span className="text-xs font-medium text-gray-400 line-through">
          {formatWon(originalPrice)}
        </span>
      ) : null}
      <span className="text-base font-extrabold text-blue-800">
        {formatWon(price)}
      </span>
      {badge ? (
        <span className="rounded bg-red-500 px-1.5 py-0.5 text-[11px] font-bold text-white sm:text-xs">
          {badge}
        </span>
      ) : null}
    </span>
  );

const scrollToNovemberSchedules = () => {
  console.log("[11월예약대기] 11월 일정으로 이동");
  document.getElementById("november-schedule-start")?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
};

const sortClassesByDate = (items: ClassItem[]) =>
  [...items].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if (a.month !== b.month) return a.month - b.month;
    if (a.dateNum !== b.dateNum) return a.dateNum - b.dateNum;
    return a.id - b.id;
  });

const getFirstTrainingScheduleClass = (): ClassItem | null => {
  const training = sortClassesByDate(
    getActiveClasses().filter(
      (item) => item.addonSpecialClass?.specialType === "training-2h",
    ),
  );
  return training[0] ?? null;
};

const getFirstIntensiveScheduleClass = (): ClassItem | null => {
  const intensive = sortClassesByDate(
    getActiveClasses().filter(
      (item) => item.specialClass?.specialType === "intensive-3h",
    ),
  );
  return intensive[0] ?? null;
};

/** 사전예약(결제 없음)이 열린 첫 일정 — 없으면 다가오는 1월 일정 */
const getFirstAdvanceScheduleClass = (): ClassItem | null => {
  const active = getActiveClasses();
  const openAdvance = sortClassesByDate(
    active.filter(
      (item) =>
        (isNovemberSchedule(item) &&
          isNovemberAdvanceReservationOpen(item)) ||
        isDecOrJanAdvanceOpen(item),
    ),
  );
  if (openAdvance[0]) return openAdvance[0];

  const january = sortClassesByDate(active.filter((item) => isJanuarySchedule(item)));
  return january[0] ?? sortClassesByDate(active)[0] ?? null;
};

/** 10/13~10/15 11월 특강 오픈·한정 할인 안내. 진단 선택 시에는 호출하지 않습니다. */
const NovemberOpenPromoNotice = ({
  originalPrice = 80000,
  compact = false,
}: {
  originalPrice?: number;
  compact?: boolean;
}) => (
  <div
    className={
      compact
        ? "mb-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2.5 text-sm leading-5 text-blue-950"
        : "mb-4 rounded-xl border border-blue-100 bg-white p-4 shadow-sm"
    }
  >
    <p className="text-xs font-bold text-blue-700">11월 특강 오픈</p>
    <h3 className="mt-1 text-base font-bold text-gray-950">
      10월 15일까지 · 오픈 혜택 5,000원 할인
    </h3>
    <p className="mt-2 text-sm leading-6 text-gray-700">
      지금 신청하면 11월 특강을 정상가보다{" "}
      <strong className="text-blue-800">5,000원 할인된 금액</strong>으로
      신청할 수 있습니다.
      <br />
      <span className="text-gray-400 line-through">
        {originalPrice.toLocaleString()}원
      </span>
      <span className="mx-1.5 text-gray-300">→</span>
      <strong className="text-blue-800">
        {(originalPrice - NOVEMBER_BENEFIT_AMOUNT).toLocaleString()}원
      </strong>
    </p>
    <p className="mt-2 text-xs leading-5 text-gray-500">
      ※ 저항 진단 제외
      <br />※ 다른 할인·쿠폰과 중복 적용 불가
    </p>
  </div>
);

const INTENSIVE_STROKE_ICON: Record<string, string> = {
  자유형: "🏊",
  평영: "🐸",
  접영: "🦋",
  턴: "🔄",
  배영: "🏊",
};

/** 일정·선택 카드 클래스명 바로 아래 1줄 안내 */
const CLASS_TYPE_HINT = {
  special: "코치가 내 자세를 직접 확인하고 교정",
  training: "단계별 드릴을 교정하고 반복하는 훈련시스템 · 오리발 착용 가능",
  intensive: "영법 교정 2시간 + 출발·턴 연결 1시간",
} as const;

/** 일정 카드용 스타트·턴 안내 — 다른 클래스 카드와 비슷한 크기 */
const StartTurnSpecialBlock = ({
  offer = START_TURN_SPECIAL,
  badge,
  openDiscount = false,
  advanceReservation = false,
  openDiscountUntil = "10월 15일까지",
  openDiscountFromList = false,
}: {
  offer?: SpecialClassInfo;
  badge?: { label: string; tone: AvailabilityTone };
  /** 오픈 한정 5,000원 추가 할인 */
  openDiscount?: boolean;
  /** 12월 사전예약(결제 없음) — 다른 특강과 동일 문구 */
  advanceReservation?: boolean;
  openDiscountUntil?: string;
  /** true면 정상가(originalPrice) 기준 할인 표시 (12월) */
  openDiscountFromList?: boolean;
}) => {
  const option = offer.classes[0];
  const baseForAdvance = offer.originalPrice ?? 80000;
  const openListBase = openDiscountFromList ? baseForAdvance : offer.price;
  const displayPrice = advanceReservation
    ? baseForAdvance - DECEMBER_BENEFIT_AMOUNT
    : openDiscount
      ? openListBase - DECEMBER_BENEFIT_AMOUNT
      : offer.price;
  return (
    <div className="rounded-lg border border-blue-100 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-blue-700">
            {offer.badgeEn || "START & TURN SPECIAL"}
          </span>
          <span className="text-[11px] font-semibold text-gray-500">
            ·{" "}
            {advanceReservation
              ? "사전예약"
              : openDiscount
                ? "오픈 혜택"
                : offer.promoLabel || "런칭 특가"}
          </span>
        </div>
        {badge ? (
          <span className={getAvailabilityBadgeClassName(badge.tone)}>
            {badge.label}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-sm font-bold text-gray-950">
        {(option?.icon ? `${option.icon} ` : "") +
          (option?.name || START_TURN_DISPLAY_NAME)}
      </p>
      <p className="mt-0.5 text-xs leading-5 text-gray-600">
        {option?.flow || "데크 스타트 → 사이드턴 / 플립턴"}
      </p>
      {advanceReservation ? (
        <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm leading-5 text-blue-950">
          <strong className="font-bold">지금 결제 없이 등록</strong>
          <span className="mt-0.5 block text-xs font-medium text-blue-800">
            11월 15일까지
          </span>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
            <span className="text-xs text-gray-400 line-through">
              {baseForAdvance.toLocaleString()}원
            </span>
            <span className="text-sm font-extrabold text-blue-800">
              {displayPrice.toLocaleString()}원
            </span>
            <span className="text-xs text-gray-500">
              {offer.timeLabel} · 2시간
            </span>
          </p>
          <p className="mt-1 text-xs font-semibold text-blue-700">
            5,000원 할인 혜택 · 나중에 결제 {displayPrice.toLocaleString()}원
          </p>
        </div>
      ) : (
        <>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            {openDiscount ? (
              <span className="text-xs text-gray-400 line-through">
                {openListBase.toLocaleString()}원
              </span>
            ) : offer.originalPrice ? (
              <span className="text-xs text-gray-400 line-through">
                {offer.originalPrice.toLocaleString()}원
              </span>
            ) : null}
            <span className="text-sm font-extrabold text-blue-800">
              {displayPrice.toLocaleString()}원
            </span>
            <span className="text-xs text-gray-500">
              {offer.timeLabel} · 2시간
            </span>
          </p>
          {openDiscount ? (
            <p className="mt-0.5 text-[11px] font-semibold text-blue-700">
              오픈 혜택 5,000원 할인 · {openDiscountUntil}
            </p>
          ) : offer.originalPrice && offer.originalPrice > offer.price ? (
            <p className="mt-0.5 text-[11px] font-semibold text-red-600">
              {offer.promoLabel ||
                `${(offer.originalPrice - offer.price).toLocaleString()}원 할인`}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
};

/** 일정 카드용 — 저항제로 훈련반 (가격·정원 교정 특강과 분리) */
const TrainingSpecialBlock = ({
  offer = TRAINING_SPECIAL_FREESTYLE,
  badge,
  advanceReservation = false,
  openDiscount = false,
  openDiscountUntil = "12월 15일까지",
}: {
  offer?: SpecialClassInfo;
  badge?: { label: string; tone: AvailabilityTone };
  advanceReservation?: boolean;
  openDiscount?: boolean;
  openDiscountUntil?: string;
}) => {
  const option = offer.classes[0];
  const listPrice = offer.price || TRAINING_PRICE;
  const displayPrice =
    advanceReservation || openDiscount
      ? listPrice - DECEMBER_BENEFIT_AMOUNT
      : listPrice;
  console.log("[훈련반] 일정 카드 블록 표시", {
    finsAllowed: true,
    price: listPrice,
    displayPrice,
    advanceReservation,
    openDiscount,
    capacity: offer.capacity,
  });
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-700">
            {offer.badgeEn || "TRAINING"}
          </span>
          <span className="text-[11px] font-semibold text-gray-500">
            · 한 가지 영법 집중 체화
          </span>
        </div>
        {badge ? (
          <span className={getAvailabilityBadgeClassName(badge.tone)}>
            {badge.label}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-sm font-bold text-gray-950">
        {(option?.icon ? `${option.icon} ` : "") +
          (option?.name || TRAINING_CLASS_NAME)}
      </p>
      <p className="mt-0.5 break-keep text-xs leading-5 text-gray-600">
        {CLASS_TYPE_HINT.training}
      </p>
      {advanceReservation ? (
        <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm leading-5 text-blue-950">
          <strong className="font-bold">지금 결제 없이 등록</strong>
          <span className="mt-0.5 block text-xs font-medium text-blue-800">
            {openDiscountUntil}
          </span>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
            <span className="text-xs text-gray-400 line-through">
              {listPrice.toLocaleString()}원
            </span>
            <span className="text-sm font-extrabold text-blue-800">
              {displayPrice.toLocaleString()}원
            </span>
          </p>
          <p className="mt-1 text-xs font-semibold text-blue-700">
            5,000원 할인 혜택 · 나중에 결제 {displayPrice.toLocaleString()}원
          </p>
        </div>
      ) : (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
          {openDiscount ? (
            <span className="text-xs text-gray-400 line-through">
              {listPrice.toLocaleString()}원
            </span>
          ) : null}
          <span className="text-sm font-extrabold text-blue-800">
            {displayPrice.toLocaleString()}원
          </span>
          <span className="text-xs text-gray-500">{offer.timeLabel}</span>
          {openDiscount ? (
            <span className="w-full text-[11px] font-semibold text-blue-700">
              오픈 혜택 5,000원 할인 · {openDiscountUntil}
            </span>
          ) : null}
        </p>
      )}
    </div>
  );
};

/** 일정 카드용 — 4영법 저항진단소 */
const DiagnosisStationBlock = ({
  station,
  badge,
}: {
  station: DiagnosisStationInfo;
  badge: { label: string; tone: AvailabilityTone };
}) => {
  console.log("[저항진단소] 일정 카드 블록 표시", {
    price: station.price,
    time: station.timeLabel,
    badge: badge.label,
  });
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-700">DIAGNOSIS</span>
        <span className={getAvailabilityBadgeClassName(badge.tone)}>
          {badge.label}
        </span>
      </div>
      <p className="mt-1 text-sm font-bold text-gray-950">🔍 {station.name}</p>
      <p className="mt-0.5 break-keep text-xs leading-5 text-gray-600">
        {station.description}
      </p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="text-sm font-extrabold text-blue-800">
          {station.price.toLocaleString()}원
        </span>
        <span className="text-xs text-gray-500">{station.timeLabel}</span>
      </p>
    </div>
  );
};

/** 진단 1만원 쿠폰 혜택 종료 — 배너 미표시 */
const DiagnosisCouponBanner = () => null;

/**
 * 동탄처럼 제로·진단을 나눠 받을 때, 진단이 열리는 회차.
 * 8/23은 2부 16:00~18:00, 10/25는 1부와 같은 14:00~16:00.
 * (1/31은 12/27과 같이 시간표에 진단이 포함되어 dual product가 아님)
 */
const getDualDiagnosisSchedule = (classId: number) => {
  if (classId === DONGTAN_OCTOBER_CLASS_ID) {
    return {
      session: "1부 진단",
      sessionLabel: "1부",
      time: "14:00 ~ 16:00",
      timeLabel: "14:00~16:00 · 2시간",
    };
  }
  if (classId === DONGTAN_AUGUST_CLASS_ID) {
    return {
      session: "2부 진단",
      sessionLabel: "2부",
      time: "16:00 ~ 18:00",
      timeLabel: "16:00~18:00 · 2시간",
    };
  }
  return {
    session: PRODUCT_CATALOG.diagnosis.session,
    sessionLabel: "2부",
    time: "16:00 ~ 18:00",
    timeLabel: "16:00~18:00 · 2시간",
  };
};

const getDongtanDiagnosisEnrollmentKey = (
  classId: number = DONGTAN_AUGUST_CLASS_ID,
) =>
  `[${getClassKeyLabel(classId)}] ${getDualDiagnosisSchedule(classId).sessionLabel} 진단`;

/** 시간표 안에서 진단 프로그램 레인을 표시하는 이름 (목동 8/30 5·6레인 등) */
const DIAGNOSIS_LANE_TITLE = "저항 진단 프로그램";

const isDongtanDualProductClass = (classId: number) =>
  DONGTAN_DUAL_PRODUCT_CLASS_IDS.has(classId);

const STROKE_CATALOG: Record<
  StrokeType,
  { icon: string; label: string; description: string }
> = {
  자유형: {
    icon: "🏊",
    label: "자유형｜실력·목표 확인 후 반 배정",
    description:
      "숨참·가라앉음부터 장거리 자세 무너짐과 속도 정체까지 교정합니다.",
  },
  평영: {
    icon: "🐸",
    label: "평영｜실력·목표 확인 후 반 배정",
    description:
      "킥 추진 부족부터 호흡·상체·타이밍 불일치까지 교정합니다.",
  },
  접영: {
    icon: "🦋",
    label: "접영｜실력·목표 확인 후 반 배정",
    description:
      "첫 25m 완주부터 50m도 힘을 빼고 나아갈 수 있도록 교정합니다.",
  },
  턴: {
    icon: "🔄",
    label: "턴 2시간 집중반",
    description:
      "사이드턴·플립턴부터 벽차기·스트림라인·돌핀킥·브레이크아웃까지 연결합니다.",
  },
  배영: {
    icon: "🏊",
    label: "배영 2시간 집중반",
    description:
      "수평 자세와 롤링부터 입수·캐치·킥·몸통 연결까지 집중 교정합니다.",
  },
};

const PROBLEM_CHECKLIST = [
  "25m만 가도 숨이 차고 호흡이 급해집니다.",
  "힘껏 팔을 저어도 앞으로 잘 나가지 않습니다.",
  "평영 발차기를 열심히 해도 추진력이 부족합니다.",
  "접영을 하면 몸이 가라앉고 팔이 무겁습니다.",
  "수영 영상을 봐도 내 자세의 문제가 무엇인지 모르겠습니다.",
  "수영할 때 어깨나 허리에 불편함이 반복됩니다.",
];

const CARE_PROCESS_STEPS = [
  {
    step: "STEP1",
    title: "사전 문제 체크",
    desc: "수영 경력과 통증, 가장 답답했던 문제를 먼저 확인합니다.",
  },
  {
    step: "STEP2",
    title: "Before 수중 촬영",
    desc: "현재 수영 자세를 촬영해 저항이 크게 생기는 동작을 확인합니다.",
  },
  {
    step: "STEP3",
    title: "저항 원인 분석",
    desc: "호흡이 힘들거나 몸이 가라앉는 등 문제가 발생하는 원인을 분석합니다.",
  },
  {
    step: "STEP4",
    title: "맞춤 드릴 및 교정",
    desc: "문제의 원인에 맞는 드릴과 교정을 통해 동작을 몸으로 익힙니다.",
  },
  {
    step: "STEP5",
    title: "After 촬영",
    desc: "교정되었는지 After 영상을 재촬영하여 Before 영상과 변화를 비교합니다.",
  },
  {
    step: "STEP6",
    title: "1:1 영상 피드백",
    desc: "Before/After 영상을 바탕으로 변화한 점과 이후 연습 방향까지 안내합니다.",
  },
];

const TRUST_METRICS = [
  { value: "수중 촬영", label: "저항이 생기는 원인 확인" },
  { value: "Before / After", label: "교정 전후 자세 비교" },
  { value: "최대 7명", label: "레인당 소수 정예" },
  { value: "1:1", label: "개인별 영상 피드백" },
];

const REVIEW_QUOTES = [
  "가라앉는 이유를 처음 알았습니다.",
  "힘을 빼라는 말의 의미를 이해했습니다.",
  "평영 킥이 왜 안 나가는지 알게 됐습니다.",
  "25m가 훨씬 편해졌습니다.",
];

const UNASSIGNED_LANE = "미배정";

const getStrokeFromTitle = (title: string): StrokeType | null => {
  if (title.includes("자유형")) return "자유형";
  if (title.includes("평영")) return "평영";
  if (title.includes("접영")) return "접영";
  if (title.includes("배영")) return "배영";
  if (title === "턴" || title.startsWith("턴 ") || title.includes("턴 2시간"))
    return "턴";
  return null;
};

const getClassDisplayParts = (stroke: StrokeType) => {
  const catalog = STROKE_CATALOG[stroke];
  const [label] = catalog.label.split("｜");
  return { label, description: catalog.description };
};

const getClassDisplayName = (className: string) => {
  if (
    className === getDongtanDiagnosisEnrollmentKey() ||
    /\d+부\s*(?:저항\s*)?진단/.test(className)
  ) {
    return "진단";
  }
  if (className.includes("1부 저항제로") || className.includes("1부 특강")) {
    for (const stroke of STROKE_ORDER) {
      if (className.includes(stroke) && className.includes("동탄 8/23")) {
        // 동탄 제로는 다른 클래스와 같이 특강+영법으로 표시
        return `특강 ${stroke}`;
      }
    }
  }
  for (const stroke of STROKE_ORDER) {
    if (className.includes(stroke)) {
      return STROKE_CATALOG[stroke].label;
    }
  }
  return className;
};

const getSelectedClassSheetLabel = (slot: {
  title: string;
  name?: string;
  productType?: ProductType;
  productName?: string;
  strokes?: StrokeType[];
}) => {
  // 노션·시트 클래스명: 다른 일정과 동일 규칙
  if (slot.productType === "diagnosis") return "진단";
  if (
    isStartTurnEnrollmentKey(slot.name || "") ||
    isStartTurnEnrollmentKey(slot.title || "") ||
    isStartTurnEnrollmentKey(slot.productName || "")
  ) {
    return START_TURN_SHEET_LABEL;
  }
  // 장거리 집중반 등 화면 표시명 → 시트에는 영법만 (자유형/평영/접영)
  const strokeFromTitle = String(slot.title || "").match(
    /^(자유형|평영|접영)/,
  )?.[1];
  if (strokeFromTitle) {
    console.log("[시트클래스명] 표시명→영법만:", {
      title: slot.title,
      sheetLabel: strokeFromTitle,
    });
    return strokeFromTitle;
  }
  const strokeFromKey = String(slot.name || "").match(
    /특강\s+(자유형|평영|접영|스타트)\s*$/,
  )?.[1];
  if (strokeFromKey) return strokeFromKey;
  // 제로·기타: 영법명 (예: 자유형)
  return slot.title;
};

/** 알림톡에 보낼 읽기 쉬운 클래스명 (정원 키와 분리) */
const getAlimtalkClassLabel = (slot: {
  name: string;
  productType?: ProductType;
  productName?: string;
  strokes?: StrokeType[];
}) => {
  // 「[목동 8/30] 1부 진단」 → 「[목동 8/30] 1부 저항 진단 프로그램」
  const diagnosisName = slot.name.match(
    /^(\[[^\]]+\])\s+(\d+부)\s*(?:저항\s*)?진단(?:\s*프로그램)?$/,
  );
  const station = resolveDiagnosisStation(slot.name);
  if (diagnosisName && station) {
    return `${diagnosisName[1]} ${diagnosisName[2]} ${station.name}`;
  }
  if (diagnosisName) {
    return `${diagnosisName[1]} ${diagnosisName[2]} 저항 진단 프로그램`;
  }
  if (slot.productType === "diagnosis") {
    return "[동탄 8/23] 2부 저항 진단 프로그램";
  }
  // 알림톡은 고객용 표시명 유지 (시트 저장값 `스타트`와 분리)
  if (isStartTurnEnrollmentKey(slot.name) || slot.productName?.includes("스타트·턴")) {
    const bracket = slot.name.match(/^\[[^\]]+\]/)?.[0];
    return bracket
      ? `${bracket} ${START_TURN_DISPLAY_NAME}`
      : slot.productName || START_TURN_DISPLAY_NAME;
  }
  if (slot.productType === "zero") {
    const stroke = slot.strokes?.[0];
    return stroke
      ? `[동탄 8/23] 1부 특강 ${stroke}`
      : slot.name;
  }
  return slot.name;
};

type TimetableRow = {
  session: string;
  time: string;
  lanes: Array<{
    lane: string;
    title: string;
    price: number;
    /** 2부 등 일부 레인만 운영할 때 빈 칸 */
    closed?: boolean;
    /** 프리미엄반 (지상+수중, 2레인 단독) */
    premium?: boolean;
  }>;
};

/** 서울 서초 5/31 특강 */
const TIMETABLE_SEOCHO: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: "1레인", title: "평영 A (초급)", price: 70000 },
      { lane: "2레인", title: "접영 A (초급)", price: 70000 },
      { lane: "3레인", title: "자유형 A (초급)", price: 70000 },
      { lane: "4레인", title: "접영 B (중급)", price: 70000 },
      { lane: "5레인", title: "자유형 B (중급)", price: 70000 },
    ],
  },
];

/** 서울 목동스포츠센터 6/28 특강 */
const TIMETABLE_MOKDONG: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: "1레인", title: "평영 A (초급)", price: 80000 },
      { lane: "2레인", title: "평영 B (중급)", price: 80000 },
      { lane: "3레인", title: "접영 A (초급)", price: 80000 },
      { lane: "4레인", title: "접영 B (중급)", price: 80000 },
      { lane: "5레인", title: "자유형 A (초급)", price: 80000 },
      { lane: "6레인", title: "자유형 B (중급)", price: 80000 },
    ],
  },
];

/** 서울 목동스포츠센터 7/26 특강 */
const TIMETABLE_MOKDONG_JULY: TimetableRow[] = [
  {
    ...TIMETABLE_MOKDONG[0],
    time: "10:00 ~ 12:00",
  },
];

/** 김포 아스타 6/14 특강 */
const TIMETABLE_KIMPO: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "15:00 ~ 17:00",
    lanes: [
      { lane: "1레인", title: "평영 A (초급)", price: 80000 },
      { lane: "2레인", title: "접영 A (초급)", price: 80000 },
      { lane: "3레인", title: "접영 B (중급)", price: 80000 },
      { lane: "4레인", title: "자유형 A (초급)", price: 80000 },
      { lane: "5레인", title: "", price: 0, closed: true },
    ],
  },
];

/** 수원 화성 와이풀앤와이에스씨 6/21 특강 */
const TIMETABLE_HWASEONG: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: "1레인", title: "", price: 0, closed: true },
      { lane: "2레인", title: "자유형 A (초급)", price: 80000 },
      { lane: "3레인", title: "평영 A (초급)", price: 80000 },
      { lane: "4레인", title: "접영 A (초급)", price: 80000 },
      { lane: "5레인", title: "", price: 0, closed: true },
      { lane: "6레인", title: "", price: 0, closed: true },
    ],
  },
];

/** 삼정스포츠 수영장 7/5 특강 (서울 은평) */
const TIMETABLE_SAMJEONG: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "09:00 ~ 11:00",
    lanes: [
      { lane: "1레인", title: "", price: 0, closed: true },
      { lane: "2레인", title: "", price: 0, closed: true },
      { lane: "3레인", title: "접영 A (초급)", price: 80000 },
      { lane: "4레인", title: "", price: 0, closed: true },
      { lane: "5레인", title: "자유형 A (초급)", price: 80000 },
      { lane: "6레인", title: "자유형 B (중급)", price: 80000 },
    ],
  },
];

/** 청라스카이스위밍 7/12 특강 (인천) */
const TIMETABLE_CHEONGNA: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "10:00 ~ 12:00",
    lanes: [
      { lane: "1레인", title: "", price: 0, closed: true },
      { lane: "2레인", title: "", price: 0, closed: true },
      { lane: "3레인", title: "접영 A (초급)", price: 80000 },
      { lane: "4레인", title: "자유형 B (중급)", price: 80000 },
      { lane: "5레인", title: "", price: 0, closed: true },
    ],
  },
];

/** 스윔스튜디오제이 7/19 특강 (동탄) */
const TIMETABLE_DONGTAN: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "10:00 ~ 12:00",
    lanes: [
      { lane: "1레인", title: "평영 A (초급)", price: 80000 },
      { lane: "2레인", title: "접영 A (초급)", price: 80000 },
      { lane: "3레인", title: "자유형 A (초급)", price: 80000 },
      { lane: "4레인", title: "접영 B (중급)", price: 80000 },
    ],
  },
];

/** 스윔스튜디오제이 8/23 특강 (동탄) — 1부 저항 제로만 영법 키 생성용 */
const TIMETABLE_DONGTAN_AUGUST: TimetableRow[] = [
  {
    session: PRODUCT_CATALOG.zero.session,
    time: PRODUCT_CATALOG.zero.time,
    lanes: [
      { lane: "1레인", title: "자유형", price: PRODUCT_CATALOG.zero.price },
      { lane: "2레인", title: "평영", price: PRODUCT_CATALOG.zero.price },
      { lane: "3레인", title: "접영", price: PRODUCT_CATALOG.zero.price },
    ],
  },
];

/** 동탄 1/31 — 다른 1월 특강과 같은 2시간 특강 + 훈련반 (저항진단소는 일정의 diagnosisStation) */
const TIMETABLE_DONGTAN_JANUARY: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
    ],
  },
];

/** 스윔스튜디오제이 10/25 특강 (동탄) — 평영 미운영 */
const TIMETABLE_DONGTAN_OCTOBER: TimetableRow[] = [
  {
    session: PRODUCT_CATALOG.zero.session,
    time: PRODUCT_CATALOG.zero.time,
    lanes: [
      { lane: "1레인", title: "자유형", price: PRODUCT_CATALOG.zero.price },
      { lane: "3레인", title: "접영", price: PRODUCT_CATALOG.zero.price },
    ],
  },
];

/** 목동스포츠센터 8/30 특강 — 1부에 특강과 저항 진단 프로그램(5·6레인) 동시 운영 */
const TIMETABLE_MOKDONG_AUGUST: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: "1레인", title: "평영", price: 80000 },
      { lane: "2레인", title: "접영", price: 80000 },
      { lane: "3레인", title: "접영", price: 80000 },
      { lane: "4레인", title: "자유형", price: 80000 },
      {
        lane: "5레인",
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
      {
        lane: "6레인",
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
    ],
  },
];

/** 조이풀스윔 9/6 특강 (부산 부산진) — 1부에 특강과 저항 진단 프로그램(4·5레인) 동시 운영 */
const TIMETABLE_BUSAN_SEPTEMBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: "1레인", title: "자유형", price: 80000 },
      { lane: "2레인", title: "접영", price: 80000 },
      { lane: "3레인", title: "평영", price: 80000 },
      {
        lane: "4레인",
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
      {
        lane: "5레인",
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
    ],
  },
];

/** 동탄 스윔스튜디오제이 장거리 집중(3시간) — 11/29 (평영 미운영). 가격은 specialClass */
const TIMETABLE_DONGTAN_INTENSIVE: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 17:00",
    lanes: [
      {
        lane: UNASSIGNED_LANE,
        title: "자유형",
        price:
          CLASS_SCHEDULES.find((item) => item.id === 27)?.specialClass?.price ??
          115000,
      },
      {
        lane: UNASSIGNED_LANE,
        title: "접영",
        price:
          CLASS_SCHEDULES.find((item) => item.id === 27)?.specialClass?.price ??
          115000,
      },
    ],
  },
];

/** 동탄 12/27 장거리 집중(3시간) + 저항 진단(2시간) */
const TIMETABLE_DONGTAN_DEC27: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 17:00",
    lanes: [
      {
        lane: UNASSIGNED_LANE,
        title: "자유형",
        price:
          CLASS_SCHEDULES.find((item) => item.id === 32)?.specialClass?.price ??
          115000,
      },
      {
        lane: UNASSIGNED_LANE,
        title: "평영",
        price:
          CLASS_SCHEDULES.find((item) => item.id === 32)?.specialClass?.price ??
          115000,
      },
      {
        lane: UNASSIGNED_LANE,
        title: "접영",
        price:
          CLASS_SCHEDULES.find((item) => item.id === 32)?.specialClass?.price ??
          115000,
      },
    ],
  },
  {
    session: "1부 진단",
    time: "14:00 ~ 16:00",
    lanes: [
      {
        lane: UNASSIGNED_LANE,
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
    ],
  },
];

/** 강남 와이키키 링크&스윔 11/15 — 특강만, 레인 미표시 */
const TIMETABLE_GANGNAM_NOVEMBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "16:00 ~ 18:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
    ],
  },
];

/** 조이풀스윔 10/4 특강 — 평영·접영만 (자유형·진단 미모집) */
const TIMETABLE_BUSAN_OCTOBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: "2레인", title: "접영", price: 80000 },
      { lane: "3레인", title: "평영", price: 80000 },
    ],
  },
];

/** 삼정스포츠 수영장 9/13 특강 (은평) — 특강+진단 동시, 레인 미표시 */
const TIMETABLE_EUNPYEONG_SEPTEMBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "11:00 ~ 13:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
      {
        lane: UNASSIGNED_LANE,
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
    ],
  },
];

/** 목동스포츠센터 9/20 특강 — 특강+진단 동시, 레인 미표시 */
const TIMETABLE_MOKDONG_SEPTEMBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      {
        lane: UNASSIGNED_LANE,
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
    ],
  },
];

/** 목동스포츠센터 10/18 — 특강 + 스타트·턴만 (진단 미운영) */
const TIMETABLE_MOKDONG_OCTOBER_NO_DIAGNOSIS: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
    ],
  },
];

/** 조이풀스윔 11/8 특강 (부산) — 자유형·접영만 (평영·진단·스타트·턴 미운영) */
const TIMETABLE_BUSAN_NOVEMBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
    ],
  },
];

/** 올스위머 상인점 1/9 특강 (대구) — 자유형·접영 (평영·진단 미운영) · 16:30~18:30 */
const TIMETABLE_DAEGU_JANUARY: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "16:30 ~ 18:30",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
    ],
  },
];

/** 조이풀스윔 1/10 특강 (부산) — 특강+훈련반 · 진단 미운영 · 14:00~16:00 */
const TIMETABLE_BUSAN_JANUARY: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
    ],
  },
];

/** 북한산힐스테이트3차 12/12 (은평) — 자유형·평영·접영 + 스타트·턴 (진단 미운영) */
const TIMETABLE_EUNPYEONG_DECEMBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "17:00 ~ 19:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
    ],
  },
];

/** 헬스보이짐 12/19 (송파) — 특강+진단 17:15~19:15 */
const TIMETABLE_SONGPA_DECEMBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "17:15 ~ 19:15",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
      {
        lane: UNASSIGNED_LANE,
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
    ],
  },
];

/** 헬스보이짐 1/23 (송파) — 12/19와 동일 시간·영법 (저항진단소는 일정의 diagnosisStation) */
const TIMETABLE_SONGPA_JANUARY: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "17:15 ~ 19:15",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
    ],
  },
];

/** 청라스카이스위밍 9/27 특강 — 특강+진단 동시, 레인 미표시 */
const TIMETABLE_CHEONGNA_SEPTEMBER: TimetableRow[] = [
  {
    session: "1부 특강",
    time: "14:00 ~ 16:00",
    lanes: [
      { lane: UNASSIGNED_LANE, title: "자유형", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "접영", price: 80000 },
      { lane: UNASSIGNED_LANE, title: "평영", price: 80000 },
      {
        lane: UNASSIGNED_LANE,
        title: DIAGNOSIS_LANE_TITLE,
        price: PRODUCT_CATALOG.diagnosis.price,
      },
    ],
  },
];

const TIMETABLE_BY_CLASS_ID: Record<number, TimetableRow[]> = {
  3: TIMETABLE_SEOCHO,   // 5/31 서초
  4: TIMETABLE_KIMPO,    // 6/14 김포
  6: TIMETABLE_HWASEONG, // 6/21 화성
  5: TIMETABLE_MOKDONG,  // 6/28 목동
  7: TIMETABLE_SAMJEONG, // 7/5 은평
  8: TIMETABLE_CHEONGNA, // 7/12 인천
  10: TIMETABLE_DONGTAN, // 7/19 동탄
  9: TIMETABLE_MOKDONG_JULY, // 7/26 목동
  13: TIMETABLE_DONGTAN_AUGUST, // 8/23 동탄
  14: TIMETABLE_MOKDONG_AUGUST, // 8/30 목동
  15: TIMETABLE_BUSAN_SEPTEMBER, // 9/6 부산
  16: TIMETABLE_EUNPYEONG_SEPTEMBER, // 9/13 은평
  18: TIMETABLE_MOKDONG_SEPTEMBER, // 9/20 목동
  19: TIMETABLE_CHEONGNA_SEPTEMBER, // 9/27 청라
  20: TIMETABLE_BUSAN_OCTOBER, // 10/4 부산 (평영·접영만)
  22: TIMETABLE_MOKDONG_OCTOBER_NO_DIAGNOSIS, // 10/18 목동 (특강+스타트·턴, 진단 없음)
  23: TIMETABLE_DONGTAN_OCTOBER, // 10/25 동탄 (평영 미운영)
  24: TIMETABLE_BUSAN_NOVEMBER, // 11/8 부산 (자유형·접영만)
  // 25: 강남 11/15 취소 — TIMETABLE 보관만 (목록 미노출)
  26: TIMETABLE_MOKDONG_SEPTEMBER, // 11/22 목동
  27: TIMETABLE_DONGTAN_INTENSIVE, // 11/29 동탄 3시간 집중 (진단 없음)
  // 33: 대구 1/9 취소 — TIMETABLE 보관만 (목록 미노출)
  // 33: TIMETABLE_DAEGU_JANUARY,
  // 28: 부산 1/10 취소 — TIMETABLE 보관만 (목록 미노출)
  // 28: TIMETABLE_BUSAN_JANUARY,
  36: TIMETABLE_EUNPYEONG_DECEMBER, // 1/16 은평 (12/12와 동일 · 특강+스타트, 진단 없음)
  37: TIMETABLE_SONGPA_JANUARY, // 1/23 송파 (12/19와 동일 시간·영법, 진단 없음)
  34: TIMETABLE_MOKDONG_OCTOBER_NO_DIAGNOSIS, // 1/24 목동 특강+훈련반 (진단 없음)
  35: TIMETABLE_DONGTAN_JANUARY, // 1/31 동탄 2시간 특강+훈련반
  // 29: 은평 12/12 취소 — TIMETABLE 보관만 (목록 미노출)
  // 29: TIMETABLE_EUNPYEONG_DECEMBER,
  30: TIMETABLE_SONGPA_DECEMBER, // 12/19 송파 (특강+진단)
  // 31: 목동 12/20 취소 — TIMETABLE 보관만 (목록 미노출)
  // 31: TIMETABLE_MOKDONG_SEPTEMBER,
  // 32: 동탄 12/27 취소 — TIMETABLE 보관만 (목록 미노출)
  // 32: TIMETABLE_DONGTAN_DEC27,
};

const getAvailableStrokesForClass = (classId: number) => {
  const rows = TIMETABLE_BY_CLASS_ID[classId] ?? [];
  const strokePrices: Partial<Record<StrokeType, number>> = {};
  let session = "";
  let time = "";

  for (const row of rows) {
    // 진단 전용 회차(예: 「1부 진단」)는 영법 세션을 덮어쓰지 않음
    // 동탄 12/27처럼 특강+진단이 나뉜 시간표에서
    // 「1부 특강 자유형」이 「1부 진단 자유형」으로 바뀌는 것을 막는다
    const diagnosisOnlySession =
      /진단/.test(row.session) && !/특강/.test(row.session);
    for (const lane of row.lanes) {
      if (lane.closed || !lane.title) continue;
      const stroke = getStrokeFromTitle(lane.title);
      if (!stroke) continue;
      strokePrices[stroke] = lane.price;
      if (!diagnosisOnlySession) {
        session = row.session;
        time = row.time;
      }
    }
  }

  console.log("[시간표] 영법 세션 해석:", {
    classId,
    session,
    time,
    strokes: Object.keys(strokePrices),
  });

  return {
    session,
    time,
    strokes: STROKE_ORDER_ALL.filter((stroke) => strokePrices[stroke]).map(
      (stroke) => ({
        stroke,
        price: strokePrices[stroke]!,
      }),
    ),
  };
};

const getKoreanTodayParts = () => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = formatter.formatToParts(new Date());

  const year = Number(parts.find((part) => part.type === "year")?.value ?? 0);
  const month = Number(parts.find((part) => part.type === "month")?.value ?? 0);
  const day = Number(parts.find((part) => part.type === "day")?.value ?? 0);

  return { year, month, day };
};

const getClassById = (classId: number) => classes.find((c) => c.id === classId);

const getClassRegionLabel = (classId: number) =>
  getClassById(classId)?.locationCode || String(classId);

const getClassDateLabel = (classId: number) => {
  const classItem = getClassById(classId);
  if (!classItem) return "";
  return `${classItem.month}/${classItem.dateNum}`;
};

const getClassKeyLabel = (classId: number) => {
  const dateLabel = getClassDateLabel(classId);
  const regionLabel = getClassRegionLabel(classId);
  return dateLabel ? `${regionLabel} ${dateLabel}` : regionLabel;
};

const getPrimaryClassIdForLegacyRegion = (regionLabel: string) =>
  [...classes]
    .sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      if (a.month !== b.month) return a.month - b.month;
      if (a.dateNum !== b.dateNum) return a.dateNum - b.dateNum;
      return a.id - b.id;
    })
    .find((c) => c.locationCode === regionLabel)?.id;

/** 당일 오전 8시(한국 시간) 이후 지난 특강은 목록에서 제외 */
const getActiveClasses = (): ClassItem[] => {
  const { year, month, day } = getKoreanTodayParts();
  const now = new Date();
  const kstOffset = 9 * 60; // UTC+9
  const kstNow = new Date(now.getTime() + kstOffset * 60 * 1000);
  const kstHour = kstNow.getUTCHours();

  return classes.filter((c) => {
    // 특강일이 오늘보다 미래면 표시
    if (c.year > year) return true;
    if (c.year === year && c.month > month) return true;
    if (c.year === year && c.month === month && c.dateNum > day) return true;
    // 특강일이 오늘이면 오전 8시 이전에만 표시
    if (c.year === year && c.month === month && c.dateNum === day) {
      return kstHour < 8;
    }
    // 특강일이 지났으면 숨김
    return false;
  });
};

const makeClassKey = (
  classId: number,
  session: string,
  stroke: string,
) => `[${getClassKeyLabel(classId)}] ${session} ${stroke}`;

/** "1부 특강" → "1부" (진단 키는 부 단위로만 표기) */
const getSessionNumberLabel = (session: string) =>
  session.match(/^(\d+부)/)?.[1] ?? session;

const makeDiagnosisEnrollmentKey = (classId: number, session: string) =>
  `[${getClassKeyLabel(classId)}] ${getSessionNumberLabel(session)} 진단`;

type DiagnosisOffering = {
  classId: number;
  session: string;
  time: string;
  price: number;
  lanes: string[];
  enrollmentKey: string;
};

/**
 * 특강별 저항 진단 프로그램 운영 정보
 * - 동탄 8/23: 2부 16:00~18:00에 진단만 단독 운영
 * - 동탄 10/25: 1부 14:00~16:00에 제로 특강과 같은 시간으로 진단 운영
 * - 목동 8/30·부산 9/6: 1부 특강과 동시 운영 (레인 표기)
 * - 은평 9/13·목동 9/20·청라 9/27: 1부 특강과 동시 운영 (레인 미표시)
 */
const getDiagnosisOfferingForClass = (
  classId: number,
): DiagnosisOffering | null => {
  const scheduleItem = CLASS_SCHEDULES.find((item) => item.id === classId);
  // 수업일 기준 2027-01-01 이후는 진단 신규 모집 숨김
  if (
    scheduleItem &&
    isDiagnosisNewBookingBlockedForSchedule(scheduleItem)
  ) {
    return null;
  }

  const station = scheduleItem?.diagnosisStation;
  if (station) {
    return {
      classId,
      session: DIAGNOSIS_STATION_SESSION,
      time: station.timeLabel.replace("~", " ~ "),
      price: station.price,
      lanes: [],
      enrollmentKey: makeDiagnosisEnrollmentKey(
        classId,
        DIAGNOSIS_STATION_SESSION,
      ),
    };
  }

  if (isDongtanDualProductClass(classId)) {
    const product = PRODUCT_CATALOG.diagnosis;
    const schedule = getDualDiagnosisSchedule(classId);
    return {
      classId,
      session: schedule.session,
      time: schedule.time,
      price: product.price,
      lanes: [],
      enrollmentKey: getDongtanDiagnosisEnrollmentKey(classId),
    };
  }

  const rows = TIMETABLE_BY_CLASS_ID[classId] ?? [];
  for (const row of rows) {
    const diagnosisLanes = row.lanes.filter(
      (lane) => !lane.closed && lane.title === DIAGNOSIS_LANE_TITLE,
    );
    if (diagnosisLanes.length === 0) continue;
    return {
      classId,
      session: row.session,
      time: row.time,
      price: diagnosisLanes[0].price,
      lanes: diagnosisLanes.map((lane) => lane.lane),
      enrollmentKey: makeDiagnosisEnrollmentKey(classId, row.session),
    };
  }

  return null;
};

const migrateLegacyClassKey = (key: string) => {
  const cidMigrated = key.replace(/^\[cid:(\d+)\]/, (_, idText) => {
    const classId = Number(idText);
    return `[${getClassKeyLabel(classId)}]`;
  });

  return cidMigrated.replace(/^\[([^\]]+)\]/, (match, regionLabel) => {
    if (/\d+\/\d+/.test(regionLabel)) return match;
    const classId = getPrimaryClassIdForLegacyRegion(regionLabel);
    return classId ? `[${getClassKeyLabel(classId)}]` : match;
  });
};

/** 통합 폐강 레인: 구 키 신청 건수를 대상 레인 카운트에 합산 */
const ENROLLMENT_MERGE_TO: Record<string, string> = {
  "[화성 6/21] 1부 특강 5레인 접영 B (중급)":
    "[화성 6/21] 1부 특강 4레인 접영 A (초급)",
  // 부산 일정 이전(8/30 → 9/6)
  "[부산 8/30] 1부 특강 자유형": "[부산 9/6] 1부 특강 자유형",
  "[부산 8/30] 1부 특강 평영": "[부산 9/6] 1부 특강 평영",
  "[부산 8/30] 1부 특강 접영": "[부산 9/6] 1부 특강 접영",
  // 동탄 10/25 진단을 2부에서 1부 시간으로 옮긴 뒤, 이미 받은 신청은 1부로 합산
  "[동탄 10/25] 2부 진단": "[동탄 10/25] 1부 진단",
  // 동탄 1/31: 초기 2부 진단 → 12/27과 동일한 1부 진단(14:00~16:00)으로 합산
  "[동탄 1/31] 2부 진단": "[동탄 1/31] 1부 진단",
  // 스타트·턴: 과거 2부/표시명 키 → 현재 1부 특강 스타트
  "[목동 10/18] 2부 특강 스타트": "[목동 10/18] 1부 특강 스타트",
  "[목동 10/18] 2부 특강 스타트·턴 연결": "[목동 10/18] 1부 특강 스타트",
  "[목동 10/18] 1부 특강 스타트·턴 연결": "[목동 10/18] 1부 특강 스타트",
  "[부산 11/8] 2부 특강 스타트": "[부산 11/8] 1부 특강 스타트",
  "[부산 11/8] 2부 특강 스타트·턴 연결": "[부산 11/8] 1부 특강 스타트",
  "[부산 11/8] 1부 특강 스타트·턴 연결": "[부산 11/8] 1부 특강 스타트",
  "[목동 11/22] 2부 특강 스타트": "[목동 11/22] 1부 특강 스타트",
  "[목동 11/22] 2부 특강 스타트·턴 연결": "[목동 11/22] 1부 특강 스타트",
  "[목동 11/22] 1부 특강 스타트·턴 연결": "[목동 11/22] 1부 특강 스타트",
  // 은평 12/13 → 12/12로 일정 변경
  "[은평 12/13] 1부 특강 자유형": "[은평 12/12] 1부 특강 자유형",
  "[은평 12/13] 1부 특강 평영": "[은평 12/12] 1부 특강 평영",
  "[은평 12/13] 1부 특강 접영": "[은평 12/12] 1부 특강 접영",
  "[은평 12/13] 1부 특강 스타트": "[은평 12/12] 1부 특강 스타트",
  "[은평 12/13] 1부 특강 스타트·턴 연결": "[은평 12/12] 1부 특강 스타트",
  "[은평 12/13] 1부 진단": "[은평 12/12] 1부 진단",
};

const migrateToStrokeClassKey = (key: string): string => {
  const merged = ENROLLMENT_MERGE_TO[key] ?? key;
  let migrated = migrateLegacyClassKey(merged);

  // 장소명 키 → 사이트 locationCode 키로 정규화 (카운트 누락 방지)
  migrated = migrated.replace(/^\[샤크베이(\s+\d+\/\d+\])/, "[동탄$1");
  migrated = migrated.replace(/^\[올스위머(\s+\d+\/\d+\])/, "[대구$1");
  migrated = migrated.replace(/^\[헬스보이(\s+\d+\/\d+\])/, "[송파$1");

  // 버그 잔재: 「1부 진단 자유형」처럼 진단 회차에 붙은 영법 키 → 특강 키로 복구
  migrated = migrated.replace(
    /^(\[[^\]]+\])\s+(\d+부)\s+진단\s+(자유형|평영|접영|스타트)$/,
    "$1 $2 특강 $3",
  );

  // 동탄 제로: 구 키(1부 저항제로) → 다른 지역과 동일한 1부 특강
  migrated = migrated.replace(
    /^(\[[^\]]+\])\s+1부\s*저항제로\s+(자유형|평영|접영)$/,
    "$1 1부 특강 $2",
  );

  // 스타트·턴: 구 키 → `1부 특강 스타트` (회차는 항상 1부)
  migrated = migrated.replace(
    /^(\[[^\]]+\])\s+\d+부\s*특강\s*스타트·턴\s*연결$/,
    "$1 1부 특강 스타트",
  );
  migrated = migrated.replace(
    /^(\[[^\]]+\])\s+2부\s*특강\s+스타트$/,
    "$1 1부 특강 스타트",
  );

  // 진단: 표기가 어떻든 「[지역 날짜] N부 진단」 하나로 통일
  const diagnosisKey = migrated.match(
    /^(\[[^\]]+\])\s+(\d+부)\s*(?:저항\s*)?진단(?:\s*프로그램)?$/,
  );
  if (diagnosisKey) {
    return `${diagnosisKey[1]} ${diagnosisKey[2]} 진단`;
  }
  // 지역 표기가 없던 구 키는 첫 진단 일정(동탄 8/23)으로 귀속
  if (migrated === "진단" || /저항\s*진단/.test(migrated)) {
    return getDongtanDiagnosisEnrollmentKey();
  }

  if (/^\[[^\]]+\]\s+\d+부\s*특강\s+(자유형|평영|접영|스타트)$/.test(migrated)) {
    return migrated;
  }

  const legacyLane = migrated.match(
    /^(\[[^\]]+\]\s+\d+부\s*특강)\s+\d+레인\s+(.+)$/,
  );
  if (legacyLane) {
    const stroke = getStrokeFromTitle(legacyLane[2]);
    if (stroke) return `${legacyLane[1]} ${stroke}`;
  }

  return migrated;
};

const resolveEnrollmentTargetKey = (classKey: string) =>
  migrateToStrokeClassKey(classKey);

/** 「[목동 8/30] 1부 진단」처럼 진단 프로그램 키인지 판별 */
const isDiagnosisClassKey = isDiagnosisEnrollmentKey;

/** 클래스별 모집 인원 조회 (레거시 레인 키도 영법 단위로 합침) */
const resolveWaitlistThreshold = (
  className: string,
  thresholds: Record<string, number>,
): number => {
  const target = resolveEnrollmentTargetKey(className);
  let resolved: number | undefined;
  for (const [key, value] of Object.entries(thresholds)) {
    if (resolveEnrollmentTargetKey(key) !== target) continue;
    if (!Number.isFinite(value) || value < 0) continue;
    resolved = resolved === undefined ? value : Math.max(resolved, value);
  }
  return (
    resolved ??
    DEFAULT_WAITLIST_THRESHOLDS_BY_CLASS[target] ??
    (isDiagnosisClassKey(target)
      ? DIAGNOSIS_WAITLIST_THRESHOLD
      : DEFAULT_WAITLIST_THRESHOLD)
  );
};

const normalizeWaitlistThresholds = (
  thresholds: Record<string, number>,
): Record<string, number> => {
  const normalized: Record<string, number> = {};
  for (const [rawKey, rawValue] of Object.entries(thresholds)) {
    if (!Number.isFinite(rawValue) || rawValue < 0) continue;
    const targetKey = resolveEnrollmentTargetKey(rawKey);
    normalized[targetKey] = Math.max(
      normalized[targetKey] ?? 0,
      Math.floor(rawValue),
    );
  }
  return normalized;
};

const normalizeManualWaitlistClasses = (classNames: string[] = []) =>
  new Set(
    classNames.map((className) =>
      resolveEnrollmentTargetKey(migrateLegacyClassKey(className)),
    ),
  );

const getEffectiveEnrollmentCount = (
  className: string,
  counts: Record<string, number>,
): number => {
  const target = resolveEnrollmentTargetKey(className);
  let total = 0;
  for (const [key, count] of Object.entries(counts)) {
    if (resolveEnrollmentTargetKey(key) === target) {
      total += count || 0;
    }
  }
  return total;
};

type AvailabilityTone = "waitlist" | "critical" | "warning" | "info";

/** 잔여석 배지는 이 3가지만 사용 (숫자+자리 남음 문구 금지) */
const SCARCITY_LABELS = ["잔여소수", "곧마감", "마감임박"] as const;

const pickStableScarcityLabel = (className: string, remaining: number) => {
  const stroke = STROKE_ORDER.find((item) => className.includes(item));
  const strokeOffset = stroke ? STROKE_ORDER.indexOf(stroke) : 0;
  // 스타트·턴 등 영법이 없는 키도 날짜·클래스별로 문구가 갈리도록 전체 키를 시드로 사용
  const classGroup = className
    .replace(/(자유형|평영|접영).*$/, "")
    .trim();
  const seed = `${className}|${classGroup}|${remaining}|${strokeOffset}`;
  // 비슷한 클래스명이 같은 문구에 몰리지 않도록 FNV-1a 방식으로 분산
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return SCARCITY_LABELS[hash % SCARCITY_LABELS.length];
};

const getAvailabilityBadgeClassName = (tone: AvailabilityTone) => {
  const base = "rounded px-2 py-1 text-xs font-bold text-white";
  if (tone === "waitlist") return `${base} bg-gray-500`;
  if (tone === "critical") return `${base} bg-red-500`;
  if (tone === "warning") return `${base} bg-orange-500`;
  return `${base} bg-blue-600`;
};

const getAvailabilityBannerClassName = (tone: AvailabilityTone) => {
  if (tone === "waitlist") {
    return "rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800";
  }
  if (tone === "critical") {
    return "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900";
  }
  if (tone === "warning") {
    return "rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-900";
  }
  return "rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900";
};

const getClassAvailabilityBadge = (
  className: string,
  counts: Record<string, number>,
  thresholds: Record<string, number>,
  manualWaitlist: Set<string>,
): {
  label: string;
  isWaitlist: boolean;
  remaining: number;
  tone: AvailabilityTone;
} => {
  if (FORCE_ALL_WAITLIST || manualWaitlist.has(className)) {
    return {
      label: "예약대기",
      isWaitlist: true,
      remaining: 0,
      tone: "waitlist",
    };
  }

  const threshold = resolveWaitlistThreshold(className, thresholds);
  const count = getEffectiveEnrollmentCount(className, counts);
  const remaining = Math.max(0, threshold - count);

  if (remaining <= 0) {
    return {
      label: "예약대기",
      isWaitlist: true,
      remaining: 0,
      tone: "waitlist",
    };
  }

  // 저항진단소는 마감 문구 대신 실제 접수 상태만 표시
  if (resolveDiagnosisStation(className)) {
    return { label: "예약 가능", isWaitlist: false, remaining, tone: "info" };
  }

  // 잔여 자리 수와 관계없이 문구는 3가지만 사용: 잔여소수 / 곧마감 / 마감임박
  const label = pickStableScarcityLabel(className, remaining);
  const tone: AvailabilityTone =
    label === "마감임박"
      ? "critical"
      : label === "곧마감"
        ? "warning"
        : "info";
  return {
    label,
    isWaitlist: false,
    remaining,
    tone,
  };
};

const normalizeEnrollmentCounts = (
  counts: Record<string, number>,
): Record<string, number> => {
  const normalized: Record<string, number> = { ...INITIAL_ENROLLMENT };
  const validKeys = new Set(Object.keys(INITIAL_ENROLLMENT));

  for (const [rawKey, rawCount] of Object.entries(counts)) {
    const mappedKey = migrateLegacyClassKey(rawKey);
    const targetKey = resolveEnrollmentTargetKey(mappedKey);
    if (!validKeys.has(targetKey)) {
      console.warn("[카운터] 사이트 정원키에 없는 집계 키 스킵:", {
        rawKey,
        targetKey,
        count: rawCount,
      });
      continue;
    }
    normalized[targetKey] =
      (normalized[targetKey] || 0) + (Number(rawCount) || 0);
  }

  const merged = Object.entries(ENROLLMENT_MERGE_TO);
  if (merged.length > 0) {
    console.log("[카운터] 레인 통합 반영:", {
      rules: merged,
      sample: merged.map(([from, to]) => ({
        from,
        to,
        combined: normalized[to],
      })),
    });
  }

  return normalized;
};

const INITIAL_ENROLLMENT: Record<string, number> = {
  ...(Object.fromEntries(
    Object.entries(TIMETABLE_BY_CLASS_ID).flatMap(([idStr, rows]) => {
      const classId = Number(idStr);
      // 회차마다 그 회차에 실제로 있는 영법만 키로 만든다
      // (진단 회차에 자유형/평영/접영 가짜 키가 생기지 않게)
      return rows.flatMap((row) => {
        const rowStrokes = new Set<StrokeType>();
        row.lanes.forEach((lane) => {
          if (lane.closed || !lane.title) return;
          const stroke = getStrokeFromTitle(lane.title);
          if (stroke) rowStrokes.add(stroke);
        });
        return STROKE_ORDER.filter((stroke) => rowStrokes.has(stroke)).map(
          (stroke) => [makeClassKey(classId, row.session, stroke), 0],
        );
      });
    }),
  ) as Record<string, number>),
  // 진단 프로그램은 영법이 없어 시간표 레인에서 자동 생성되지 않으므로 따로 추가
  ...(Object.fromEntries(
    Object.keys(TIMETABLE_BY_CLASS_ID)
      .map((idStr) => getDiagnosisOfferingForClass(Number(idStr)))
      .filter((offering): offering is DiagnosisOffering => offering !== null)
      .map((offering) => [offering.enrollmentKey, 0]),
  ) as Record<string, number>),
  [getDongtanDiagnosisEnrollmentKey()]: 0,
  // 스타트·턴 연결 특강 (기존 일정에 덧붙는 별도 정원)
  ...(Object.fromEntries(
    CLASS_SCHEDULES.filter((item) => item.addonSpecialClass?.specialType === "start-turn-2h").map(
      (item) => [getStartTurnEnrollmentKey(item), 0],
    ),
  ) as Record<string, number>),
  // 저항제로 훈련반
  ...(Object.fromEntries(
    CLASS_SCHEDULES.filter(
      (item) => item.addonSpecialClass?.specialType === "training-2h",
    ).map((item) => [getTrainingEnrollmentKey(item), 0]),
  ) as Record<string, number>),
};

/** 특강 날짜 → 부 → 레인 순 (개발자 모드 등 시간 흐름 정렬용) */
const buildClassKeySortIndex = (): Record<string, number> => {
  const index: Record<string, number> = {};
  let order = 0;

  const sortedClasses = [...classes].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if (a.month !== b.month) return a.month - b.month;
    if (a.dateNum !== b.dateNum) return a.dateNum - b.dateNum;
    return a.id - b.id;
  });

  for (const classItem of sortedClasses) {
    const { session, strokes } = getAvailableStrokesForClass(classItem.id);
    if (session) {
      for (const { stroke } of strokes) {
        const key = makeClassKey(classItem.id, session, stroke);
        if (!(key in index)) index[key] = order++;
      }
    }
    const diagnosis = getDiagnosisOfferingForClass(classItem.id);
    if (diagnosis && !(diagnosis.enrollmentKey in index)) {
      index[diagnosis.enrollmentKey] = order++;
    }
    if (classItem.addonSpecialClass?.specialType === "start-turn-2h") {
      const startTurnKey = getStartTurnEnrollmentKey(classItem);
      if (!(startTurnKey in index)) index[startTurnKey] = order++;
    }
    if (classItem.addonSpecialClass?.specialType === "training-2h") {
      const trainingKey = getTrainingEnrollmentKey(classItem);
      if (!(trainingKey in index)) index[trainingKey] = order++;
    }
  }

  return index;
};

const CLASS_KEY_SORT_INDEX = buildClassKeySortIndex();

const compareClassKeysBySchedule = (a: string, b: string): number => {
  const ia = CLASS_KEY_SORT_INDEX[a] ?? Number.MAX_SAFE_INTEGER;
  const ib = CLASS_KEY_SORT_INDEX[b] ?? Number.MAX_SAFE_INTEGER;
  if (ia !== ib) return ia - ib;
  return a.localeCompare(b, "ko");
};

export default function SwimmingClassPage() {
  const [step, setStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState<number | null>(null);
  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const [regionError, setRegionError] = useState(false);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<{
    name: string;
    session: string;
    lane: string;
    title: string;
    time: string;
    price: number;
    isWaitlist: boolean;
    available?: boolean;
    productType?: ProductType;
    productName?: string;
    strokes?: StrokeType[];
  } | null>(null);
  const [selectedProductType, setSelectedProductType] =
    useState<ProductType | null>(null);
  const [diagnosisStrokes, setDiagnosisStrokes] = useState<StrokeType[]>([]);
  const [showRegistrationForm, setShowRegistrationForm] = useState(false);
  const [debugCollapsed, setDebugCollapsed] = useState(false);
  const [debugFilter, setDebugFilter] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    gender: "male",
    location: "", // Changed from 'residence' to 'location' for clarity
    email: "",
    painAreas: ["없음"] as string[],
    swimmingExperience: "",
    message: "",
  });
  /** 특강 해결 목표 — 1개만. message에 합쳐 시트 해결문제로 저장 */
  const [focusGoals, setFocusGoals] = useState<string[]>([]);
  const [focusGoalOther, setFocusGoalOther] = useState("");
  const [agreeAll, setAgreeAll] = useState(false);
  const [agree1, setAgree1] = useState(false); // 개인정보 수집
  const [agree2, setAgree2] = useState(false); // 서비스 이용약관
  const [agree4, setAgree4] = useState(false); // 취소
  const [agree5, setAgree5] = useState(false); // 환불
  const [agree6, setAgree6] = useState(false); // 수영 활동 안전 및 면책
  const [agree7, setAgree7] = useState(false); // 영상촬영
  const [showSafetyModal, setShowSafetyModal] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);

  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [showCancellationModal, setShowCancellationModal] = useState(false); // Added cancellation notice modal state
  const [showWaitlistModal, setShowWaitlistModal] = useState(false);
  const [waitlistClass, setWaitlistClass] = useState<{
    name: string;
    time: string;
    type: string;
  } | null>(null);

  const [reservationReceipt, setReservationReceipt] = useState<{
    orderNumber: string; status: "사전예약" | "예약대기"; discountAmount: number;
    originalAmount: number; expectedAmount: number; reservedAt: string;
    benefitName?: string;
  } | null>(null);
  const reservationSubmittingRef = useRef(false);
  const [, refreshReservationBenefit] = useState(0);
  useEffect(() => {
    const now = Date.now();
    const nextBoundary = [
      NOVEMBER_PAID_OPEN_START,
      NOVEMBER_BENEFIT_END,
      DECEMBER_PAID_OPEN_START,
      DECEMBER_BENEFIT_END,
      DECEMBER_ADVANCE_END,
    ]
      .filter((t) => t > now)
      .sort((a, b) => a - b)[0];
    if (nextBoundary == null) return;
    const remaining = nextBoundary - now;
    console.log("[사전예약UI] 다음 갱신 시각", {
      at: new Date(nextBoundary).toISOString(),
      remainingMs: remaining,
    });
    const timer = window.setTimeout(
      () => refreshReservationBenefit((v) => v + 1),
      Math.min(remaining, 2147483647),
    );
    return () => window.clearTimeout(timer);
  }, []);
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [finalAgree, setFinalAgree] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentDate, setPaymentDate] = useState<Date | null>(null);
  const [applicantPageId, setApplicantPageId] = useState<string | null>(null);
  const [paidPageId, setPaidPageId] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState<string>("");
  const [paymentStatus, setPaymentStatus] = useState<
    "입금대기" | "입금완료" | "결제대기" | "결제완료" | "예약대기"
  >("결제대기");
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [videoCode, setVideoCode] = useState("");
  const [trafficSource, setTrafficSource] = useState<TrafficSource>(
    EMPTY_TRAFFIC_SOURCE,
  );
  const [funnelCounts, setFunnelCounts] = useState<Record<number, number>>({
    0: 0,
    1: 0,
    2: 0,
    3: 0,
    4: 0,
  });
  // 각 클래스별 신청 인원 추적 (클래스 이름을 키로 사용)
  // 관리자 모드에서 클래스별 모집 인원을 자유롭게 설정 가능 (미설정 시 기본 7명)
  const [classEnrollment, setClassEnrollment] =
    useState<Record<string, number>>(INITIAL_ENROLLMENT);
  const [manualWaitlistClasses, setManualWaitlistClasses] = useState<
    Set<string>
  >(new Set<string>());
  const [waitlistThresholds, setWaitlistThresholds] = useState<
    Record<string, number>
  >({});
  const { toast } = useToast();
  const submittedApplicantsRef = useRef<Set<string>>(new Set());
  const applicationSectionRef = useRef<HTMLDivElement | null>(null);
  const applicantInfoSectionRef = useRef<HTMLDivElement | null>(null);
  const paymentMethodIntentRef = useRef<"toss" | "bank">("toss");
  const lastFunnelActionRef = useRef<{ action: string; ts: number } | null>(
    null,
  );

  // 개발자/관리자 모드 (URL: ?debug=true 또는 ?admin=true)
  const [showDebug, setShowDebug] = useState(false);
  /** URL entry=fishtank → 어항샷 광고 유입 / 기본·clinic → 특강 랜딩 */
  const [landingEntry, setLandingEntry] = useState<"clinic" | "fishtank">(
    "clinic",
  );
  const isFishtankEntry = landingEntry === "fishtank";
  /** 12월 할인 기간(11/15까지) — 진단 소개·가격 UI에 할인가 표시 */
  // PG 심사 플래그(로그용). 카드 결제는 정식 노출로 전환됨.
  const pgReviewFromEnv = process.env.NEXT_PUBLIC_PG_REVIEW === "true";
  const [isClassPgTestLoading, setIsClassPgTestLoading] = useState(false);
  /**
   * 결제수단 선택
   * - CARD: Toss 카드·간편결제
   * - BANK_MANUAL: 스윔잇 수동 계좌입금 (Toss TRANSFER 미사용)
   */
  const [checkoutPayMethod, setCheckoutPayMethod] = useState<
    "CARD" | "BANK_MANUAL"
  >("CARD");
  const classPgTestLockRef = useRef(false);

  // 현재 활성 특강의 클래스 키 목록 (지난 특강 제거용)
  const activeClassKeys = new Set(
    getActiveClasses().flatMap((c) => {
      if (isDongtanDualProductClass(c.id)) {
        // 시간표에 있는 영법만 (예: 동탄 10/25 평영 미운영)
        const { session, strokes } = getAvailableStrokesForClass(c.id);
        const strokeSession = session || PRODUCT_CATALOG.zero.session;
        const dualDiagnosis = getDiagnosisOfferingForClass(c.id);
        return [
          ...strokes.map(({ stroke }) =>
            makeClassKey(c.id, strokeSession, stroke),
          ),
          ...(dualDiagnosis ? [dualDiagnosis.enrollmentKey] : []),
        ];
      }
      const { session, strokes } = getAvailableStrokesForClass(c.id);
      const strokeKeys = session
        ? strokes.map(({ stroke }) => makeClassKey(c.id, session, stroke))
        : [];
      const diagnosis = getDiagnosisOfferingForClass(c.id);
      const startTurnKey =
        c.addonSpecialClass?.specialType === "start-turn-2h"
          ? getStartTurnEnrollmentKey(c)
          : null;
      const trainingKey =
        c.addonSpecialClass?.specialType === "training-2h"
          ? getTrainingEnrollmentKey(c)
          : null;
      return [
        ...strokeKeys,
        ...(diagnosis ? [diagnosis.enrollmentKey] : []),
        ...(startTurnKey ? [startTurnKey] : []),
        ...(trainingKey ? [trainingKey] : []),
      ];
    }),
  );

  const activeDeveloperClassEntries = Object.entries(classEnrollment)
    .filter(([className]) => {
      // 지난 특강 클래스는 개발자 모드에서도 제외
      if (!activeClassKeys.has(className)) return false;
      const q = debugFilter.trim();
      if (!q) return true;
      return className.toLowerCase().includes(q.toLowerCase());
    })
    .sort(([a], [b]) => compareClassKeysBySchedule(a, b));

  const activeDeveloperClassNames = activeDeveloperClassEntries.map(
    ([className]) => className,
  );

  // URL 파라미터 확인
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const adminMode =
      params.get("debug") === "true" || params.get("admin") === "true";
    setShowDebug(adminMode);
    const pgTestOn = params.get("pgtest") === "1";
    const nextVideoCode = params.get("video")?.trim() || "";
    setVideoCode(nextVideoCode);

    // 유입경로: URL에 값이 있으면 새로 저장하고, 없으면 첫 방문 때 저장한 값을 유지
    const fromUrl = readTrafficSourceFromParams(params);
    let nextTraffic = fromUrl;
    if (hasAnyTrafficValue(fromUrl)) {
      try {
        localStorage.setItem(
          TRAFFIC_SOURCE_STORAGE_KEY,
          JSON.stringify(fromUrl),
        );
      } catch (error) {
        console.log("[유입경로] 로컬 저장 실패:", error);
      }
    } else {
      try {
        nextTraffic = parseStoredTrafficSource(
          localStorage.getItem(TRAFFIC_SOURCE_STORAGE_KEY),
        );
      } catch (error) {
        console.log("[유입경로] 로컬 불러오기 실패:", error);
      }
    }
    setTrafficSource(nextTraffic);

    const entryRaw = (params.get("entry") || "").trim().toLowerCase();
    const nextEntry = entryRaw === "fishtank" ? "fishtank" : "clinic";
    setLandingEntry(nextEntry);
    console.log("[랜딩] entry 모드:", {
      raw: entryRaw || "(없음)",
      landingEntry: nextEntry,
    });

    console.log("[퍼널] URL 파라미터 확인:", {
      debug: params.get("debug") === "true",
      admin: params.get("admin") === "true",
      adminMode,
      entry: nextEntry,
      pgReview: pgReviewFromEnv,
      pgtest: pgTestOn,
      cardPayment: "always-on",
      video: nextVideoCode,
    });
    console.log("[유입경로] 수집 결과:", {
      fromUrl: hasAnyTrafficValue(fromUrl),
      ...nextTraffic,
      유입경로: resolveReferralPath(nextTraffic),
    });
  }, [pgReviewFromEnv]);

  useEffect(() => {
    if (pgReviewFromEnv) {
      console.log(
        "[PG] NEXT_PUBLIC_PG_REVIEW=true — 카드 결제는 이미 일반 노출입니다",
      );
    }
  }, [pgReviewFromEnv]);

  useEffect(() => {
    console.log(
      "[특강일정] 취소로 신청 목록에서 제외: 서울 중구 스포빌키즈쿠아 10/11",
    );
    console.log(
      "[특강일정] 동탄 12/27 일정 취소 — 신청 목록에서 제외, 신규 결제·신청 중단",
    );
    console.log(
      "[특강일정] 대구 1/9 일정 취소 — 신청 목록에서 제외, 신규 결제·신청 중단",
    );
    console.log(
      "[특강일정] 부산 1/10 일정 취소 — 신청 목록에서 제외, 신규 결제·신청 중단",
    );
    console.log(
      "[특강일정] 목동 10/18 진단 프로그램 미운영 — 특강+스타트·턴만 모집",
    );
    console.log(
      "[특강일정] 동탄 10/25 평영 클래스 미운영 — 자유형·접영·진단만 모집",
    );
    console.log(
      "[특강일정] 부산 11/8 평영·진단·스타트·턴 미운영 — 자유형·접영만 모집",
    );
    console.log("[특강일정] 11월 일정 추가", {
      "부산 11/8": "특강만 14:00~16:00 · 자유형·접영 (평영·진단·스타트·턴 미운영)",
      "강남 11/15": "일정 취소 (모집 중단)",
      "목동 11/22": "특강+진단 14:00~16:00 (스타트·턴 미운영)",
      "동탄 11/29":
        "영법별 장거리 집중 14:00~17:00 · 115,000원 · 자유형·접영 (평영 미운영)",
    });
    console.log("[특강일정] 12월 일정 추가", {
      "은평 12/12": "일정 취소 (모집 중단)",
      "송파 12/19": "특강+진단 17:15~19:15",
      "목동 12/20": "일정 취소 (모집 중단)",
      "동탄 12/27": "일정 취소 (모집 중단)",
      removed: "대구 12/5·부산 12/6 취소 → 1월로 변경",
    });
    console.log("[특강일정] 1월 일정 추가", {
      "대구 1/9": "일정 취소 (모집 중단)",
      "부산 1/10": "일정 취소 (모집 중단)",
      "은평 1/16":
        "특강+스타트 17:00~19:00 · 자유형·평영·접영 (진단 제외) · 사전등록 할인",
      "송파 1/23":
        "특강+훈련반+저항진단소 17:15~19:15 · 자유형·평영·접영 (12/19와 동일 시간·영법) · 사전등록 할인",
      "목동 1/24": "특강+훈련반+저항진단소 14:00~16:00 · 사전등록 할인",
      "동탄 1/31":
        "특강+훈련반+저항진단소 14:00~16:00 · 80,000원 · 자유형·평영·접영",
      diagnosisCutoff:
        DIAGNOSIS_NEW_BOOKING_BLOCKED_MESSAGE,
      advance:
        "사전등록(결제 없음) · 12/12~12/15 결제 시 5,000원 할인 · 2027-01부터 진단 신규 불가 (4영법 저항진단소 운영 일정 제외)",
    });
    console.log("[특강일정] 스타트·턴 연결 특강(1부·별도 정원)", {
      dates: CLASS_SCHEDULES.filter(
        (item) => item.addonSpecialClass?.specialType === "start-turn-2h",
      ).map((item) => ({
        id: item.id,
        location: item.location,
        date: `${item.month}/${item.dateNum}`,
        key: getStartTurnEnrollmentKey(item),
        session: START_TURN_SESSION,
        capacity: item.addonSpecialClass?.capacity ?? START_TURN_CAPACITY,
        time: item.addonSpecialClass?.timeLabel,
        sheetClass: START_TURN_SHEET_LABEL,
      })),
    });
    console.log("[특강일정] 활성 특강 목록", {
      classIds: getActiveClasses().map((c) => ({
        id: c.id,
        location: c.locationCode,
        date: `${c.month}/${c.dateNum}`,
      })),
      enrollmentKeys: Object.keys(INITIAL_ENROLLMENT).length,
    });
    console.log(
      "[카운터] 진단 프로그램 집계 키·정원",
      Object.keys(INITIAL_ENROLLMENT)
        .filter((key) => isDiagnosisClassKey(key))
        .map((key) => ({
          classKey: key,
          정원: resolveWaitlistThreshold(key, {}),
        })),
    );
  }, []);

  const resetClassEnrollment = () => {
    const resetCounts = { ...INITIAL_ENROLLMENT };
    setClassEnrollment(resetCounts);
    // 예약대기는 서버에서 관리하므로 여기서는 초기화하지 않음
    try {
      localStorage.setItem(
        "class_enrollment_counts",
        JSON.stringify(resetCounts),
      );
    } catch (error) {
      console.log("[카운터] 로컬 저장 실패:", error);
    }
    submittedApplicantsRef.current.clear();
    console.log("[카운터] 수영 클래스 선택 카운터 초기화:", resetCounts);
    console.log("[중복방지] 신청자 중복 방지 데이터 초기화 완료");
  };

  const loadClassEnrollment = () => {
    try {
      const stored = localStorage.getItem("class_enrollment_counts");
      if (stored) {
        const parsed = JSON.parse(stored) as Record<string, number>;
        const merged = normalizeEnrollmentCounts(parsed);
        setClassEnrollment(merged);
        console.log("[카운터] 로컬 카운터 불러오기:", merged);
      }
      // 예약대기 클래스는 서버에서만 가져옴 (syncManualWaitlistFromServer)
    } catch (error) {
      console.log("[카운터] 로컬 불러오기 실패:", error);
    }
    console.log("[카운터] 로컬 카운터 불러오기 완료");
  };

  // 기본 모집 인원은 7명이며, 관리자 모드에서 클래스별 자유 설정 가능

  /** 정원 카운트: 운영 시트 예약확정 + 기한 내 결제대기 홀드 */
  const syncClassEnrollmentFromNotion = async () => {
    try {
      console.log("[카운터] 운영 시트/서버 카운터 동기화 시작");
      const result = await getClassEnrollmentCounts(
        Object.keys(INITIAL_ENROLLMENT),
      );
      if (result.success && result.counts) {
        const merged = normalizeEnrollmentCounts(result.counts);
        setClassEnrollment(merged);
        try {
          localStorage.setItem(
            "class_enrollment_counts",
            JSON.stringify(merged),
          );
        } catch (error) {
          console.log("[카운터] 로컬 저장 실패:", error);
        }
        console.log("[카운터] 서버 카운터 동기화 완료:", {
          source: (result as { source?: string }).source ?? "unknown",
          sample: Object.entries(merged)
            .filter(([, n]) => n > 0)
            .slice(0, 12),
        });
      } else {
        console.warn("[카운터] 서버 카운터 조회 실패:", result.error);
      }
    } catch (error) {
      console.error("[카운터] 서버 카운터 동기화 오류:", error);
    }
  };

  /**
   * 퍼널 DB 행을 구분하는 키
   * 유입경로(source → video → utm_source → direct)를 그대로 쓰고,
   * 파라미터가 하나도 없는 방문은 기존처럼 퍼널을 기록하지 않습니다.
   */
  const funnelKey = hasAnyTrafficValue(trafficSource)
    ? resolveReferralPath(trafficSource)
    : "";
  const trafficRecord = toTrafficRecord(trafficSource);

  const resetFunnelCounts = async () => {
    const storageKey = `funnel_totals_${funnelKey || "default"}`;
    try {
      const response = await fetch("/api/funnel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset", video: funnelKey }),
      });
      const data = await response.json();
      if (data?.totals) {
        setFunnelCounts(data.totals);
        try {
          localStorage.setItem(storageKey, JSON.stringify(data.totals));
        } catch (error) {
          console.log("[퍼널] 로컬 저장 실패:", error);
        }
      }
      console.log("[퍼널] 단계 카운트 초기화 완료:", data?.totals);
    } catch (error) {
      console.log("[퍼널] 카운터 초기화 실패:", error);
    }
  };

  const incrementFunnelCount = (
    stepNumber: 0 | 1 | 2 | 3 | 4,
    reason: string,
    explicitVideo?: string,
  ) => {
    const guardKey = "step_view_guard";
    const now = Date.now();
    const currentVideoCode = explicitVideo ?? funnelKey;
    let guard: { step: number; ts: number } | null = null;
    try {
      const guardRaw = sessionStorage.getItem(guardKey);
      guard = guardRaw ? JSON.parse(guardRaw) : null;
    } catch {
      guard = null;
    }
    if (guard && guard.step === stepNumber && now - guard.ts < 2000) {
      console.log(
        `[퍼널] 중복 카운트 차단: step=${stepNumber}, reason=${reason}, last=${guard.ts}, now=${now}`,
      );
      return;
    }
    // 신청/결제가 한 화면(step 3)으로 합쳐진 뒤부터는
    // 1단계(일정 선택) 직후 2단계(신청/결제 화면 진입)를 바로 기록합니다.
    // 예전 「클래스 신청하기」 단독 화면용 3초 차단은 제거했습니다.
    sessionStorage.setItem(
      guardKey,
      JSON.stringify({ step: stepNumber, ts: now }),
    );
    void (async () => {
      try {
        const response = await fetch("/api/funnel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            step: stepNumber,
            reason,
            video: currentVideoCode,
            traffic: trafficRecord,
            debug: showDebug,
          }),
        });
        const data = await response.json();
        if (data?.totals) {
          setFunnelCounts(data.totals);
          try {
            localStorage.setItem(
              `funnel_totals_${currentVideoCode || "default"}`,
              JSON.stringify(data.totals),
            );
          } catch (error) {
            console.log("[퍼널] 로컬 저장 실패:", error);
          }
        } else if (
          data?.counted &&
          typeof data?.step === "number" &&
          typeof data?.count === "number"
        ) {
          setFunnelCounts((curr) => ({
            ...curr,
            [data.step]: data.count,
          }));
        }
        console.log(
          `[퍼널] 카운트 ${data?.counted ? "증가" : "차단"}: step=${stepNumber}, video=${currentVideoCode || "default"}, reason=${reason}`,
        );
      } catch (error) {
        console.log("[퍼널] 카운트 요청 실패:", error);
      }
    })();
  };

  const markFunnelStep = (stepNumber: 1 | 2 | 3 | 4) => {
    try {
      sessionStorage.setItem(`funnel_step_${stepNumber}`, "1");
    } catch (error) {
      console.log("[퍼널] 세션 저장 실패:", error);
    }
  };

  const hasFunnelStep = (stepNumber: 1 | 2 | 3 | 4) => {
    try {
      return sessionStorage.getItem(`funnel_step_${stepNumber}`) === "1";
    } catch (error) {
      console.log("[퍼널] 세션 조회 실패:", error);
      return false;
    }
  };

  // 서버에서 수동 예약대기 클래스 목록 가져오기
  const syncManualWaitlistFromServer = async () => {
    try {
      const response = await fetch("/api/admin/set-waitlist");
      const data = await response.json();
      if (data.success && data.manualWaitlistClasses) {
        setManualWaitlistClasses(
          normalizeManualWaitlistClasses(data.manualWaitlistClasses),
        );
        console.log(
          "[서버 동기화] 수동 예약대기 클래스:",
          data.manualWaitlistClasses,
        );
      }
      if (data.success && data.thresholds) {
        const normalized = normalizeWaitlistThresholds(data.thresholds);
        setWaitlistThresholds(normalized);
        console.log(
          "[서버 동기화] 예약대기 기준(thresholds):",
          normalized,
        );
      }
    } catch (error) {
      console.error("[서버 동기화] 예약대기 클래스 조회 실패:", error);
    }
  };

  // 컴포넌트 마운트 시 클래스별 신청 인원 로드 + Notion 동기화 + 서버 예약대기 설정 동기화
  useEffect(() => {
    loadClassEnrollment();
    void syncClassEnrollmentFromNotion();
    void syncManualWaitlistFromServer();
  }, []);

  // 개발자 모드(?debug=true): 서초·김포 포함 전 레인 키가 동일 규칙으로 표시·Notion 동기화됨
  useEffect(() => {
    if (!showDebug) return;
    const intervalId = window.setInterval(() => {
      void syncClassEnrollmentFromNotion();
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [showDebug]);

  // 컴포넌트 마운트 시 퍼널 카운트 로드 (서버 기준)
  useEffect(() => {
    const storageKey = `funnel_totals_${funnelKey || "default"}`;
    try {
      const localTotals = localStorage.getItem(storageKey);
      if (localTotals) {
        const parsed = JSON.parse(localTotals) as Record<number, number>;
        setFunnelCounts(parsed as Record<number, number>);
        console.log("[퍼널] 로컬 카운트 불러오기:", parsed);
      }
    } catch (error) {
      console.log("[퍼널] 로컬 카운트 불러오기 실패:", error);
    }
    void (async () => {
      try {
        const response = await fetch(
          funnelKey
            ? `/api/funnel?video=${encodeURIComponent(funnelKey)}`
            : "/api/funnel",
          { cache: "no-store" },
        );
        const data = await response.json();
        if (data?.totals) {
          setFunnelCounts(data.totals);
          try {
            localStorage.setItem(storageKey, JSON.stringify(data.totals));
          } catch (error) {
            console.log("[퍼널] 로컬 저장 실패:", error);
          }
          console.log("[퍼널] 서버 카운트 불러오기:", {
            유입경로: funnelKey,
            totals: data.totals,
          });
        }
      } catch (error) {
        console.log("[퍼널] 서버 카운트 불러오기 실패:", error);
      }
    })();
  }, [funnelKey]);

  useEffect(() => {
    if (!funnelKey) return;

    const landingKey = `funnel_landing_${funnelKey}`;
    try {
      if (sessionStorage.getItem(landingKey) === "1") {
        console.log("[퍼널] 랜딩 유입 중복 차단:", { 유입경로: funnelKey });
        return;
      }
      sessionStorage.setItem(landingKey, "1");
    } catch (error) {
      console.log("[퍼널] 랜딩 유입 세션 저장 실패:", error);
    }

    console.log("[퍼널] 랜딩 유입 기록:", trafficRecord);
    incrementFunnelCount(0, "랜딩 유입", funnelKey);
  }, [funnelKey]);

  // 단계 변경 시 항상 상단으로 스크롤
  useEffect(() => {
    if (typeof window !== "undefined") {
      console.log("[스크롤] 단계 변경 상단 이동:", step);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [step]);

  const getApplicantKey = (className?: string) => {
    const name = formData.name.trim();
    const phone = formData.phone.trim();
    if (!name || !phone) return "";
    if (className) {
      return `${name}|${phone}|${className}`;
    }
    return `${name}|${phone}`;
  };

  const todayKst = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    dateStyle: "medium",
  }).format(new Date());

  const togglePainArea = (area: string) => {
    setFormData((prev) => {
      const hasArea = prev.painAreas.includes(area);
      let nextAreas: string[];

      if (area === "없음") {
        nextAreas = ["없음"];
      } else {
        const withoutNone = prev.painAreas.filter((item) => item !== "없음");
        nextAreas = hasArea
          ? withoutNone.filter((item) => item !== area)
          : [...withoutNone, area];
        if (nextAreas.length === 0) nextAreas = ["없음"];
      }

      console.log("[설문] 통증 부위 선택:", nextAreas);
      return { ...prev, painAreas: nextAreas };
    });
  };

  const syncFocusGoalMessage = (selected: string[], otherText: string) => {
    const message = buildFocusGoalMessage(selected, otherText);
    console.log("[설문] 해결 목표 선택:", { selected, otherText, message });
    setFormData((prev) => ({ ...prev, message }));
    return message;
  };

  const toggleFocusGoal = (goal: string) => {
    setFocusGoals((prev) => {
      const has = prev.includes(goal);
      let next: string[];
      if (has) {
        next = prev.filter((item) => item !== goal);
      } else if (prev.length >= 1) {
        // 한 가지만 선택 — 새로 고른 항목으로 교체
        next = [goal];
        console.log("[설문] 해결 목표 1개로 교체:", { from: prev, to: next });
      } else {
        next = [...prev, goal];
      }
      if (!next.includes(FOCUS_GOAL_OTHER)) {
        setFocusGoalOther("");
        syncFocusGoalMessage(next, "");
      } else {
        syncFocusGoalMessage(next, focusGoalOther);
      }
      return next;
    });
  };

  const validateFocusGoalsForClass = () => {
    // 진단은 해결 목표 문항 생략
    if (
      selectedProductType === "diagnosis" ||
      selectedTimeSlot?.productType === "diagnosis"
    ) {
      return true;
    }
    if (focusGoals.length !== 1) {
      toast({
        title: "해결 목표를 선택해 주세요",
        description: "일단 한가지만 선택해 주세요.",
        variant: "destructive",
      });
      console.log("[신청/결제] 해결 목표 미선택/초과 - 차단", {
        count: focusGoals.length,
      });
      return false;
    }
    if (
      focusGoals.includes(FOCUS_GOAL_OTHER) &&
      !focusGoalOther.trim()
    ) {
      toast({
        title: "기타 내용을 입력해 주세요",
        description: "기타를 선택하셨다면 내용을 적어 주세요.",
        variant: "destructive",
      });
      console.log("[신청/결제] 기타 내용 미입력 - 차단");
      return false;
    }
    return true;
  };

  const getFormDataWithFocusGoals = () => {
    const message =
      selectedProductType === "diagnosis" ||
      selectedTimeSlot?.productType === "diagnosis"
        ? formData.message
        : syncFocusGoalMessage(focusGoals, focusGoalOther);
    return { ...formData, message };
  };

  // 전체 예약대기 강제 모드 로그 (한 번만)
  useEffect(() => {
    if (FORCE_ALL_WAITLIST) {
      console.log("[예약대기] 전체 예약대기 강제 모드 활성화");
    }
  }, []);

  // 클래스별 신청 가능 여부 확인 (7명 이상이면 예약대기)
  const isClassFull = useCallback(
    (className: string) => {
      if (FORCE_ALL_WAITLIST) return true;
      if (manualWaitlistClasses.has(className)) return true;
      const threshold = resolveWaitlistThreshold(
        className,
        waitlistThresholds,
      );
      const count = getEffectiveEnrollmentCount(className, classEnrollment);
      return count >= threshold;
    },
    [manualWaitlistClasses, classEnrollment, waitlistThresholds],
  );

  // 클래스별 결제 여부 확인 (7명 이상이면 예약대기)
  const hasEnrollment = useCallback(
    (className: string) => {
      if (FORCE_ALL_WAITLIST) return true;
      if (manualWaitlistClasses.has(className)) return true;
      const threshold = resolveWaitlistThreshold(
        className,
        waitlistThresholds,
      );
      const count = getEffectiveEnrollmentCount(className, classEnrollment);
      return count >= threshold;
    },
    [manualWaitlistClasses, classEnrollment, waitlistThresholds],
  );

  const getAvailabilityBadge = useCallback(
    (className: string) =>
      getClassAvailabilityBadge(
        className,
        classEnrollment,
        waitlistThresholds,
        manualWaitlistClasses,
      ),
    [classEnrollment, waitlistThresholds, manualWaitlistClasses],
  );

  const saveClassCapacity = useCallback(
    async (className: string, rawValue: number, previousValue: number) => {
      const next = Math.floor(rawValue);
      if (!Number.isFinite(next) || next < 0) {
        toast({
          title: "입력 오류",
          description: "0 이상의 숫자를 입력해주세요.",
          variant: "destructive",
        });
        return false;
      }

      console.log("[모집인원] 저장 요청:", {
        className,
        previousValue,
        next,
      });

      try {
        const response = await fetch("/api/admin/set-waitlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "setThreshold",
            className,
            threshold: next,
          }),
        });
        const data = await response.json();
        if (response.ok && data.success && data.thresholds) {
          setWaitlistThresholds((prev) => ({
            ...prev,
            ...normalizeWaitlistThresholds(data.thresholds),
            [className]: next,
          }));
          console.log("[모집인원] 저장 완료:", { className, next });
          toast({
            title: "모집 인원 저장됨",
            description: `${className} → ${next}명`,
          });
          return true;
        }

        console.error("[모집인원] 저장 실패:", data?.error || response.status);
        toast({
          title: "모집 인원 저장 실패",
          description: data?.error || "서버에서 저장하지 못했습니다.",
          variant: "destructive",
        });
        return false;
      } catch (error) {
        console.error("[모집인원] API 호출 실패:", error);
        toast({
          title: "모집 인원 저장 오류",
          description: "네트워크 오류가 발생했습니다.",
          variant: "destructive",
        });
        return false;
      }
    },
    [toast],
  );

  // 주문번호 생성 함수 (겹치지 않도록)
  /** 무통장·예약대기용 신청번호 (WC-…). 카드는 토스 CLASS-… 를 주문번호로 씀 */
  const generateOrderNumber = () => {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 10000);
    return `WC-${timestamp}-${random}`;
  };

  // 주문일시 포맷 함수
  const formatOrderDate = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = date.getSeconds();

    const ampm = hours < 12 ? "오전" : "오후";
    const displayHours = hours % 12 || 12;
    const displayMinutes = minutes.toString().padStart(2, "0");
    const displaySeconds = seconds.toString().padStart(2, "0");

    return `${year}.${month}.${day} ${ampm} ${displayHours}:${displayMinutes}:${displaySeconds}`;
  };

  const formatSheetTimestamp = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  };

  const formatSheetClassDate = (year: number, month: number, day: number) => {
    const safeMonth = String(month).padStart(2, "0");
    const safeDay = String(day).padStart(2, "0");
    return `${year}-${safeMonth}-${safeDay}`;
  };

  const formatSheetSession = (session: string) => {
    const matched = session.match(/\d+부/);
    return matched?.[0] ?? session;
  };

  /** 화면에서 고른 classKey를 기준으로 시트 날짜·장소를 만듭니다. calendarYear는 쓰지 않습니다. */
  const resolveSheetScheduleFields = (slot: {
    name: string;
    session: string;
    lane: string;
  }) => {
    const fromKey = resolveClassScheduleFromEnrollmentKey(slot.name);
    const selectedClassInfo = fromKey?.schedule
      ? fromKey.schedule
      : selectedClass
        ? classes.find((c) => String(c.id) === selectedClass) || null
        : null;
    const classDate =
      fromKey?.isoDate ||
      (selectedClassInfo ? toClassScheduleIsoDate(selectedClassInfo) : "");
    const selectedRegion =
      fromKey?.location || selectedClassInfo?.location || "정보 없음";
    if (!fromKey) {
      console.warn("[일정저장] classKey 매핑 실패 — selectedClass로 보조:", {
        classKey: slot.name,
        selectedClass,
        classDate,
        selectedRegion,
      });
    } else {
      console.log("[일정저장] classKey로 일정 확정:", {
        classKey: slot.name,
        classId: fromKey.schedule.id,
        classDate,
        selectedRegion,
      });
    }
    return {
      selectedClassInfo,
      classDate,
      selectedRegion,
      classKey: slot.name,
    };
  };

  // 입금기한: 접수일 기준 익일 오후 2시 (KST) — 자리 홀드·시트 입금기한과 동일
  const getDepositDeadline = () => {
    if (!paymentDate) return "";
    return formatAlimtalkDepositDeadline(new Date(paymentDate));
  };

  // 달력: 한국 시간(KST) 기준 현재 연·월로 초기화
  const kstTodayInit = getKoreanTodayParts();
  const [calendarMonth, setCalendarMonth] = useState(kstTodayInit.month);
  const [calendarYear, setCalendarYear] = useState(kstTodayInit.year);
  const [today, setToday] = useState(kstTodayInit);
  /** 일정 섹션: 지역 칩 필터 ("" = 전체) */
  const [selectedScheduleRegion, setSelectedScheduleRegion] = useState("");
  const selectedClassRef = useRef<string | null>(null);
  selectedClassRef.current = selectedClass;

  const selectedClassIdNum = selectedClass ? Number(selectedClass) : NaN;

  // selectedClass 변경 시 해당 특강 월로 이동, 미선택 시 KST 현재 월
  useEffect(() => {
    const kst = getKoreanTodayParts();
    if (selectedClass) {
      const selectedClassData = classes.find(
        (c) => c.id === Number(selectedClass),
      );
      if (selectedClassData) {
        setCalendarMonth(selectedClassData.month);
        setCalendarYear(selectedClassData.year ?? kst.year);
        console.log(
          `[달력] 선택 지역 연/월: ${selectedClassData.year ?? kst.year}-${selectedClassData.month}`,
        );
      }
    } else {
      setCalendarMonth(kst.month);
      setCalendarYear(kst.year);
      console.log(`[달력] KST 현재 월로 복귀: ${kst.year}-${kst.month}`);
    }
  }, [selectedClass]);

  useEffect(() => {
    const syncToday = () => {
      const nextToday = getKoreanTodayParts();
      setToday(nextToday);
      console.log("[달력] KST 오늘 날짜 동기화:", nextToday);
    };

    syncToday();

    const intervalId = window.setInterval(syncToday, 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    return new Date(year, month - 1, 1).getDay();
  };

  const daysInMonth = getDaysInMonth(calendarYear, calendarMonth);
  const firstDay = getFirstDayOfMonth(calendarYear, calendarMonth);
  const weekDays = ["일", "월", "화", "수", "목", "금", "토"];
  const monthNames = [
    "1월",
    "2월",
    "3월",
    "4월",
    "5월",
    "6월",
    "7월",
    "8월",
    "9월",
    "10월",
    "11월",
    "12월",
  ];

  // 전화번호 자동 포맷팅 함수
  const formatPhoneNumber = (value: string): string => {
    // 숫자만 추출
    const numbers = value.replace(/[^\d]/g, "");

    // 최대 11자리까지만 허용
    const limitedNumbers = numbers.slice(0, 11);

    // 길이에 따라 하이픈 추가
    if (limitedNumbers.length <= 3) {
      return limitedNumbers;
    } else if (limitedNumbers.length <= 6) {
      // 4~6자리: 010-123 형식
      return `${limitedNumbers.slice(0, 3)}-${limitedNumbers.slice(3)}`;
    } else if (limitedNumbers.length <= 10) {
      // 7~10자리: 010-123-4567 형식 (3-3-4)
      return `${limitedNumbers.slice(0, 3)}-${limitedNumbers.slice(
        3,
        6,
      )}-${limitedNumbers.slice(6)}`;
    } else {
      // 11자리: 010-1234-5678 형식 (3-4-4)
      return `${limitedNumbers.slice(0, 3)}-${limitedNumbers.slice(
        3,
        7,
      )}-${limitedNumbers.slice(7)}`;
    }
  };

  // Create calendar grid
  const calendarDays = [];
  for (let i = 0; i < firstDay; i++) {
    calendarDays.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    calendarDays.push(i);
  }

  // 선택 전에는 보고 있는 월(+선택 지역)의 특강, 선택 후에는 선택한 특강 날짜만
  const highlightedDates = selectedClass
    ? getActiveClasses()
        .filter(
          (c) =>
            String(c.id) === selectedClass &&
            c.year === calendarYear &&
            c.month === calendarMonth,
        )
        .map((c) => c.dateNum)
    : getActiveClasses()
        .filter(
          (c) =>
            c.year === calendarYear &&
            c.month === calendarMonth &&
            (!selectedScheduleRegion ||
              c.locationCode === selectedScheduleRegion),
        )
        .map((c) => c.dateNum);

  const selectedScheduleClass = selectedClass
    ? classes.find((c) => String(c.id) === selectedClass) || null
    : null;

  const activeClasses = getActiveClasses();
  const sortClassesByDate = (a: ClassItem, b: ClassItem) => {
    if (a.year !== b.year) return a.year - b.year;
    if (a.month !== b.month) return a.month - b.month;
    if (a.dateNum !== b.dateNum) return a.dateNum - b.dateNum;
    return a.id - b.id;
  };
  const scheduleRegions = Array.from(
    new Map(
      [...activeClasses]
        .sort(sortClassesByDate)
        .map((c) => [c.locationCode, c] as const),
    ).keys(),
  );
  const activeScheduleClasses = activeClasses
    .filter(
      (c) =>
        !selectedScheduleRegion || c.locationCode === selectedScheduleRegion,
    )
    .sort(sortClassesByDate);
  const selectedClassDiagnosis = Number.isFinite(selectedClassIdNum)
    ? getDiagnosisOfferingForClass(selectedClassIdNum)
    : null;

  const handleScheduleRegionChange = (regionCode: string) => {
    setSelectedScheduleRegion(regionCode);
    console.log("[일정] 지역 칩 선택:", regionCode || "전체");

    const regionClasses = activeClasses
      .filter((c) => !regionCode || c.locationCode === regionCode)
      .sort(sortClassesByDate);
    const nextFocus = regionClasses[0];
    if (nextFocus) {
      setCalendarYear(nextFocus.year);
      setCalendarMonth(nextFocus.month);
    }

    const selected = selectedClass
      ? classes.find((c) => String(c.id) === selectedClass)
      : null;
    if (
      selected &&
      regionCode &&
      selected.locationCode !== regionCode
    ) {
      setSelectedClass(null);
      setSelectedTimeSlot(null);
      setSelectedProductType(null);
      setDiagnosisStrokes([]);
      setPaidPageId(null);
      setOrderNumber("");
      setRegionError(false);
      console.log("[일정] 다른 지역 선택 — 기존 일정 선택 초기화:", regionCode);
    }
  };

  const getScheduleShortLabel = (classItem: ClassItem) =>
    `${classItem.locationCode} ${classItem.month}/${classItem.dateNum}`;

  const scheduleApplyButtonText = selectedScheduleClass
    ? isFishtankEntry
      ? `${getScheduleShortLabel(selectedScheduleClass)} 특강·훈련반 신청하기`
      : `${getScheduleShortLabel(selectedScheduleClass)} 수영 특강 예약하기`
    : isFishtankEntry
      ? "먼저 지역 일정을 선택해 주세요"
      : "먼저 일정을 선택해 주세요";

  const scrollToScheduleSection = (reason: string) => {
    console.log("[CTA] 일정 섹션으로 이동:", reason);
    document.getElementById("schedule-section")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  /** 「훈련반 일정 보기」— 훈련반이 있는 첫 일정 카드까지 이동 */
  const scrollToTrainingSchedules = (reason: string) => {
    const firstTraining = getFirstTrainingScheduleClass();
    console.log("[CTA] 훈련반 일정으로 이동:", {
      reason,
      firstTrainingId: firstTraining?.id ?? null,
      location: firstTraining?.locationCode ?? null,
      date: firstTraining
        ? `${firstTraining.month}/${firstTraining.dateNum}`
        : null,
    });

    if (!firstTraining) {
      scrollToScheduleSection(`${reason}-fallback`);
      return;
    }

    // 지역 필터가 걸려 있으면 훈련반 카드가 안 보일 수 있어 전체로 초기화
    setSelectedScheduleRegion("");
    setCalendarYear(firstTraining.year);
    setCalendarMonth(firstTraining.month);
    setSelectedClass(String(firstTraining.id));

    window.setTimeout(() => {
      const target =
        document.getElementById("training-schedule-start") ||
        document.getElementById(`schedule-class-${firstTraining.id}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      scrollToScheduleSection(`${reason}-missing-card`);
    }, 120);
  };

  /** 「장거리 집중반 일정 보기」— 장거리 집중이 있는 첫 일정 카드까지 이동 */
  const scrollToIntensiveSchedules = (reason: string) => {
    const firstIntensive = getFirstIntensiveScheduleClass();
    console.log("[CTA] 장거리 집중반 일정으로 이동:", {
      reason,
      firstIntensiveId: firstIntensive?.id ?? null,
      location: firstIntensive?.locationCode ?? null,
      date: firstIntensive
        ? `${firstIntensive.month}/${firstIntensive.dateNum}`
        : null,
    });

    if (!firstIntensive) {
      scrollToScheduleSection(`${reason}-fallback`);
      return;
    }

    setSelectedScheduleRegion("");
    setCalendarYear(firstIntensive.year);
    setCalendarMonth(firstIntensive.month);
    setSelectedClass(String(firstIntensive.id));

    window.setTimeout(() => {
      const target = document.getElementById(
        `schedule-class-${firstIntensive.id}`,
      );
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      scrollToScheduleSection(`${reason}-missing-card`);
    }, 120);
  };

  /** 「사전 예약 일정 보기」— 사전예약 가능(또는 다가오는) 첫 일정으로 이동 */
  const scrollToFirstAdvanceSchedule = (reason: string) => {
    const firstAdvance = getFirstAdvanceScheduleClass();
    console.log("[CTA] 사전 예약 일정으로 이동:", {
      reason,
      firstAdvanceId: firstAdvance?.id ?? null,
      location: firstAdvance?.locationCode ?? null,
      date: firstAdvance
        ? `${firstAdvance.year}-${firstAdvance.month}/${firstAdvance.dateNum}`
        : null,
      advanceOpen: firstAdvance ? isDecOrJanAdvanceOpen(firstAdvance) : false,
    });

    if (!firstAdvance) {
      scrollToScheduleSection(`${reason}-fallback`);
      return;
    }

    setSelectedScheduleRegion("");
    setCalendarYear(firstAdvance.year);
    setCalendarMonth(firstAdvance.month);
    setSelectedClass(String(firstAdvance.id));

    window.setTimeout(() => {
      const target =
        document.getElementById("advance-schedule-start") ||
        document.getElementById(`schedule-class-${firstAdvance.id}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      scrollToScheduleSection(`${reason}-missing-card`);
    }, 120);
  };

  const openScheduleRegistration = (
    classItem: ClassItem,
    preferDiagnosis: boolean,
  ) => {
    setReservationReceipt(null);
    setSelectedClass(String(classItem.id));
    setSelectedTimeSlot(null);
    setDiagnosisStrokes([]);
    setPaidPageId(null);
    setOrderNumber("");
    setRegionError(false);
    setCalendarMonth(classItem.month);
    setCalendarYear(classItem.year);
    const hasSeparateDiagnosisSession = isDongtanDualProductClass(classItem.id);
    // 동탄처럼 제로·진단을 서로 다른 부로 운영하면 상품 선택 화면부터 표시합니다.
    setSelectedProductType(
      preferDiagnosis || hasSeparateDiagnosisSession ? null : "zero",
    );
    console.log("[일정 선택] 신청 단계 진입:", {
      id: classItem.id,
      location: classItem.location,
      date: classItem.date,
      preferDiagnosis,
      hasSeparateDiagnosisSession,
      landingEntry,
      productHint: preferDiagnosis
        ? "diagnosis"
        : hasSeparateDiagnosisSession
          ? "choose-product"
          : "zero",
    });
    handleRegistration();
    window.setTimeout(() => {
      if (preferDiagnosis) {
        applyDiagnosisProductSelection(classItem.id);
      } else if (hasSeparateDiagnosisSession) {
        setSelectedProductType(null);
        setSelectedTimeSlot(null);
        console.log(
          "[상품] 제로·진단 분리 일정 — 상품 선택 화면:",
          classItem.id,
        );
      } else {
        setSelectedProductType("zero");
        setSelectedTimeSlot(null);
        console.log("[상품] 제로 특강 경로 — 영법 선택 화면:", classItem.id);
      }
      applicationSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const handleRegistration = () => {
    // UI는 일정 선택 → 신청/결제 통합 화면(step 3)으로 바로 이동합니다.
    // 퍼널은 1=일정 선택, 2=신청/결제 화면 진입으로 따로 집계합니다.
    console.log("[퍼널] 일정 선택 → 신청/결제 화면 진입");
    incrementFunnelCount(1, "지금 바로 신청하기 클릭");
    markFunnelStep(1);
    lastFunnelActionRef.current = { action: "step1_click", ts: Date.now() };
    setShowRegistrationForm(true);
    setStep(3); // 신청/결제 통합 화면으로 이동
    incrementFunnelCount(2, "신청/결제 화면 진입");
    markFunnelStep(2);
  };

  useEffect(() => {
    if (!showRegistrationForm || !selectedScheduleClass || step !== 3) return;

    const timeoutId = window.setTimeout(() => {
      applicationSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);

    return () => window.clearTimeout(timeoutId);
  }, [showRegistrationForm, selectedScheduleClass, step]);

  const handleScheduleRegistration = () => {
    if (!selectedScheduleClass) {
      setRegionError(true);
      toast({
        title: "일정을 선택해주세요",
        description: "신청할 특강 일정을 먼저 선택한 뒤 진행해주세요.",
        variant: "destructive",
      });
      console.log("[CTA] 일정 미선택 상태에서 신청 버튼 클릭");
      return;
    }

    console.log("[CTA] 선택 일정으로 신청 모달 열기:", {
      id: selectedScheduleClass.id,
      location: selectedScheduleClass.location,
      date: selectedScheduleClass.date,
      preferDiagnosis: isFishtankEntry,
    });
    // 저항진단소가 있는 일정은 특강·훈련반·진단소 중 직접 고르게 한다
    if (isFishtankEntry && !selectedScheduleClass.diagnosisStation) {
      openScheduleRegistration(selectedScheduleClass, true);
    } else {
      openScheduleRegistration(selectedScheduleClass, false);
    }
  };

  const validateApplicationForPayment = () => {
    if (!selectedTimeSlot) {
      toast({
        title: "클래스를 선택해주세요",
        description: "신청할 반을 먼저 선택해 주세요.",
        variant: "destructive",
      });
      console.log("[신청/결제] 클래스 미선택 - 결제 차단");
      return false;
    }

    if (
      selectedTimeSlot.productType === "zero" &&
      (selectedTimeSlot.strokes?.length ?? 0) !== 1
    ) {
      toast({
        title: "영법 1개를 선택해주세요",
        description: "저항 제로 특강은 영법을 1개만 선택해주세요.",
        variant: "destructive",
      });
      console.log("[신청/결제] 제로 영법 미선택 - 결제 차단");
      return false;
    }

    if (!agreeAll) {
      toast({
        title: "약관 동의 필요",
        description: "필수 약관에 동의한 뒤 신청해 주세요.",
        variant: "destructive",
      });
      console.log("[신청/결제] 약관 전체 동의 미체크 - 결제 차단");
      return false;
    }

    const isKorean = /^[가-힣]+$/.test(formData.name);
    const isPhone010 = formData.phone.startsWith("010");

    if (!isKorean) {
      toast({
        title: "입력 오류",
        description: "이름은 한글로만 입력해주세요.",
        variant: "destructive",
      });
      console.log("[신청/결제] 이름 유효성 실패:", formData.name);
      return false;
    }

    if (!isPhone010) {
      toast({
        title: "입력 오류",
        description: "전화번호는 010으로 시작해야 합니다.",
        variant: "destructive",
      });
      console.log("[신청/결제] 전화번호 유효성 실패:", formData.phone);
      return false;
    }

    if (!formData.swimmingExperience) {
      toast({
        title: "수영 경력 선택 필요",
        description: "수업 준비를 위해 수영 경력을 선택해주세요.",
        variant: "destructive",
      });
      console.log("[신청/결제] 수영 경력 미선택 - 결제 차단");
      return false;
    }

    if (!validateFocusGoalsForClass()) {
      return false;
    }

    return true;
  };

  const handleBackToSchedule = () => {
    setReservationReceipt(null);
    setShowRegistrationForm(false);
    setShowDepositModal(false);
    setSelectedProductType(null);
    setSelectedTimeSlot(null);
    setDiagnosisStrokes([]);
    setStep(1);
    console.log("[상품] 신청 영역 닫기 — 상품·영법 선택 초기화");
  };

  const scrollToApplicantInfo = () => {
    console.log("[UX] 영법 선택 후 신청자 정보 입력으로 이동");
    window.setTimeout(() => {
      applicantInfoSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      const nameInput = document.getElementById("combined-name");
      if (nameInput instanceof HTMLInputElement) {
        nameInput.focus({ preventScroll: true });
      }
    }, 120);
  };

  const applyZeroStrokeSelection = (
    stroke: StrokeType,
    classId?: number,
  ) => {
    const product = PRODUCT_CATALOG.zero;
    const resolvedClassId =
      Number.isFinite(classId) && (classId as number) > 0
        ? (classId as number)
        : Number.isFinite(selectedClassIdNum) && selectedClassIdNum > 0
          ? selectedClassIdNum
          : DONGTAN_AUGUST_CLASS_ID;
    const classKey = makeClassKey(
      resolvedClassId,
      product.session,
      stroke,
    );
    const strokeInfo = getAvailableStrokesForClass(resolvedClassId).strokes.find(
      (s) => s.stroke === stroke,
    );
    const time =
      getAvailableStrokesForClass(resolvedClassId).time || product.time;
    const price = strokeInfo?.price ?? product.price;
    const isFull = isClassFull(classKey);
    console.log("[상품] 저항 제로 영법 선택:", {
      stroke,
      classId: resolvedClassId,
      classKey,
      isFull,
      price,
      time,
    });
    setSelectedProductType("zero");
    setSelectedTimeSlot({
      name: classKey,
      session: product.session,
      lane: UNASSIGNED_LANE,
      title: stroke,
      time,
      price,
      isWaitlist: isFull,
      available: !isFull,
      productType: "zero",
      productName: product.name,
      strokes: [stroke],
    });
    setStep(3);
    scrollToApplicantInfo();
  };

  /** 진단 프로그램: 영법 선택 없이 바로 신청(12월 할인가 결제는 openDiscount에서 처리) */
  const applyDiagnosisProductSelection = (
    classId: number = DONGTAN_AUGUST_CLASS_ID,
  ) => {
    const product = PRODUCT_CATALOG.diagnosis;
    const offering = getDiagnosisOfferingForClass(classId);
    const classKey =
      offering?.enrollmentKey ?? getDongtanDiagnosisEnrollmentKey();
    const session = offering?.session ?? product.session;
    const time = offering?.time ?? product.time;
    const price = offering?.price ?? product.price;
    const isFull = isClassFull(classKey);
    const schedule = classes.find((c) => c.id === classId);
    const advanceOpen =
      isDecemberAdvanceReservationOpen(schedule) ||
      isJanuaryAdvanceReservationOpen(schedule);
    const openDiscountActive =
      hasDecemberOpenDiscount(schedule) || hasJanuaryOpenDiscount(schedule);
    console.log("[상품] 저항 진단 신청 확정 (영법 선택 없음):", {
      classId,
      classKey,
      session,
      time,
      price,
      lanes: offering?.lanes ?? [],
      isFull,
      advanceReservation: advanceOpen,
      openDiscount: openDiscountActive,
      notionClassName: classKey,
      sheetClassName: "진단",
      mode: advanceOpen
        ? "사전예약(결제없음)"
        : openDiscountActive
          ? "할인결제"
          : "일반결제",
    });
    setSelectedProductType("diagnosis");
    setDiagnosisStrokes([]);
    setSelectedTimeSlot({
      name: classKey,
      session,
      lane: UNASSIGNED_LANE,
      title: "진단",
      time,
      price,
      isWaitlist: isFull,
      available: !isFull,
      productType: "diagnosis",
      productName: schedule?.diagnosisStation?.name ?? product.name,
      strokes: [],
    });
    setStep(3);
  };

  const selectedScheduleForPayment = selectedClass
    ? classes.find((c) => String(c.id) === selectedClass)
    : null;

  /** 10/18 목동 턴·배영처럼 specialClass 옵션만 (일반 영법은 false) */
  const isLaunchSpecialSelection = Boolean(
    selectedScheduleForPayment?.specialClass?.specialType === "launch-2h" &&
      selectedTimeSlot &&
      (matchesSpecialClassOption(
        selectedTimeSlot.name || "",
        selectedScheduleForPayment.specialClass,
      ) ||
        matchesSpecialClassOption(
          selectedTimeSlot.title || "",
          selectedScheduleForPayment.specialClass,
        )),
  );

  const isStartTurnSelection = Boolean(
    selectedTimeSlot &&
      (isStartTurnEnrollmentKey(selectedTimeSlot.name) ||
        isStartTurnEnrollmentKey(selectedTimeSlot.title) ||
        isStartTurnEnrollmentKey(selectedTimeSlot.productName || "")),
  );
  const isTrainingSelection = Boolean(
    selectedTimeSlot &&
      (isTrainingEnrollmentKey(selectedTimeSlot.name) ||
        isTrainingEnrollmentKey(selectedTimeSlot.title) ||
        isTrainingEnrollmentKey(selectedTimeSlot.productName || "")),
  );
  // 10/13 미만: 우선예약(결제 없음). 10/13부터: 정식 결제 오픈(되돌리지 않음).
  // 스타트·턴·진단은 11월 우선예약 대상이 아님.
  const isNovemberReservation =
    isNovemberAdvanceReservationOpen(selectedScheduleForPayment) &&
    !isResistanceDiagnosisProduct({
      className: selectedTimeSlot?.name,
      productType: selectedTimeSlot?.productType || selectedProductType,
    }) &&
    !isStartTurnSelection;
  // 12월: 11/12 이전만 사전예약(결제 없음). 이후는 결제 플로우.
  const decemberAdvanceOpen = isDecOrJanAdvanceOpen(selectedScheduleForPayment);
  const isDecemberReservation = Boolean(
    selectedTimeSlot &&
      decemberAdvanceOpen &&
      (isDecemberDiscountEligibleClass(selectedTimeSlot.name) ||
        selectedTimeSlot.productType === "diagnosis" ||
        isStartTurnSelection ||
        /진단/.test(selectedTimeSlot.name || "") ||
        /진단/.test(selectedTimeSlot.title || "")),
  );
  // 1월: 12/12 이전만 사전등록(결제 없음). 이후는 결제 플로우.
  const januaryAdvanceOpen = isJanuaryAdvanceReservationOpen(
    selectedScheduleForPayment,
  );
  const isJanuaryReservation = Boolean(
    selectedTimeSlot &&
      januaryAdvanceOpen &&
      (isJanuaryDiscountEligibleClass(selectedTimeSlot.name) ||
        selectedTimeSlot.productType === "diagnosis" ||
        isStartTurnSelection ||
        isTrainingSelection ||
        /진단/.test(selectedTimeSlot.name || "") ||
        /진단/.test(selectedTimeSlot.title || "")),
  );
  const isAdvanceNoPayReservation =
    isNovemberReservation || isDecemberReservation || isJanuaryReservation;
  // 10/13~10/15: 진단 제외 특강·스타트·장거리에 5,000원 오픈 할인
  const novemberDiscountEligible = Boolean(
    selectedTimeSlot &&
      hasNovemberOpenDiscount(selectedScheduleForPayment) &&
      isNovemberDiscountEligibleClass(selectedTimeSlot.name),
  );
  const novemberDiscount = novemberDiscountEligible
    ? NOVEMBER_BENEFIT_AMOUNT
    : 0;
  // 11/12~11/15: 특강·스타트·진단 5,000원 오픈 할인 (결제)
  const decemberDiscountEligible = Boolean(
    selectedTimeSlot &&
      hasDecemberOpenDiscount(selectedScheduleForPayment) &&
      (isDecemberDiscountEligibleClass(selectedTimeSlot.name) ||
        selectedTimeSlot.productType === "diagnosis" ||
        isStartTurnSelection ||
        /진단/.test(selectedTimeSlot.name || "") ||
        /진단/.test(selectedTimeSlot.title || "")),
  );
  const decemberDiscount = decemberDiscountEligible
    ? DECEMBER_BENEFIT_AMOUNT
    : 0;
  // 12/12~12/15: 1월 특강·진단 5,000원 오픈 할인 (결제)
  const januaryDiscountEligible = Boolean(
    selectedTimeSlot &&
      hasJanuaryOpenDiscount(selectedScheduleForPayment) &&
      (isJanuaryDiscountEligibleClass(selectedTimeSlot.name) ||
        selectedTimeSlot.productType === "diagnosis" ||
        isStartTurnSelection ||
        isTrainingSelection ||
        /진단/.test(selectedTimeSlot.name || "") ||
        /진단/.test(selectedTimeSlot.title || "")),
  );
  const januaryDiscount = januaryDiscountEligible
    ? JANUARY_BENEFIT_AMOUNT
    : 0;
  const openDiscount = novemberDiscount || decemberDiscount || januaryDiscount;
  useEffect(() => {
    if (isNovemberSchedule(selectedScheduleForPayment)) {
      console.log("[11월특강] 신청 모드", {
        classId: selectedScheduleForPayment?.id,
        date: selectedScheduleForPayment?.date,
        advanceReservationOpen: isNovemberAdvanceReservationOpen(
          selectedScheduleForPayment,
        ),
        paidOpen: isNovemberPaidOpen(selectedScheduleForPayment),
        openDiscount: hasNovemberOpenDiscount(selectedScheduleForPayment),
        mode: isNovemberReservation
          ? "우선예약(결제없음)"
          : novemberDiscount > 0
            ? "정식오픈+한정할인"
            : "정식오픈(정상가)",
        discount: novemberDiscount,
        price: selectedTimeSlot?.price ?? selectedScheduleForPayment?.specialClass?.price ?? 80000,
        benefitEndsAt: new Date(NOVEMBER_BENEFIT_END).toISOString(),
      });
    }
    if (isDecemberSchedule(selectedScheduleForPayment)) {
      console.log("[12월특강] 신청 모드", {
        classId: selectedScheduleForPayment?.id,
        date: selectedScheduleForPayment?.date,
        classKey: selectedTimeSlot?.name,
        productType: selectedTimeSlot?.productType,
        advanceReservationOpen: decemberAdvanceOpen,
        paidOpen: isDecemberPaidOpen(selectedScheduleForPayment),
        openDiscount: hasDecOrJanOpenDiscount(selectedScheduleForPayment),
        mode: isDecemberReservation
          ? "사전예약(결제없음·특강/스타트/진단)"
          : decemberDiscount > 0
            ? "정식오픈+한정할인(특강/스타트/진단)"
            : "정식오픈(정상가)",
        isDecemberReservation,
        isStartTurnSelection,
        discount: decemberDiscount,
        price:
          selectedTimeSlot?.price ??
          selectedScheduleForPayment?.specialClass?.price ??
          80000,
        paidOpenFrom: new Date(DECEMBER_PAID_OPEN_START).toISOString(),
        benefitEndsAt: new Date(DECEMBER_BENEFIT_END).toISOString(),
      });
    }
    if (isJanuarySchedule(selectedScheduleForPayment)) {
      console.log("[1월특강] 신청 모드", {
        classId: selectedScheduleForPayment?.id,
        date: selectedScheduleForPayment?.date,
        classKey: selectedTimeSlot?.name,
        productType: selectedTimeSlot?.productType,
        advanceReservationOpen: januaryAdvanceOpen,
        paidOpen: isJanuaryPaidOpen(selectedScheduleForPayment),
        openDiscount: hasJanuaryOpenDiscount(selectedScheduleForPayment),
        mode: isJanuaryReservation
          ? "사전등록(결제없음·특강/진단)"
          : januaryDiscount > 0
            ? "정식오픈+한정할인(특강/진단)"
            : "정식오픈(정상가)",
        isJanuaryReservation,
        discount: januaryDiscount,
        price:
          selectedTimeSlot?.price ??
          selectedScheduleForPayment?.specialClass?.price ??
          80000,
        paidOpenFrom: new Date(JANUARY_PAID_OPEN_START).toISOString(),
        benefitEndsAt: new Date(JANUARY_BENEFIT_END).toISOString(),
      });
    }
  }, [
    isNovemberReservation,
    isDecemberReservation,
    isJanuaryReservation,
    decemberAdvanceOpen,
    januaryAdvanceOpen,
    isStartTurnSelection,
    selectedScheduleForPayment?.id,
    selectedScheduleForPayment?.date,
    novemberDiscount,
    decemberDiscount,
    januaryDiscount,
    selectedTimeSlot?.name,
    selectedTimeSlot?.productType,
    selectedTimeSlot?.price,
  ]);

  const isReservationOnly = isAdvanceNoPayReservation || Boolean(
    selectedTimeSlot &&
      (isClassFull(selectedTimeSlot.name) ||
        hasEnrollment(selectedTimeSlot.name) ||
        selectedTimeSlot.isWaitlist),
  );

  const canSubmitApplication = Boolean(
    selectedTimeSlot &&
      formData.name &&
      formData.phone &&
      formData.swimmingExperience &&
      agreeAll,
  );

  // 결제수단과 할인은 분리: 계좌이체 선택만으로 가격이 바뀌지 않음 (정상가)
  const paymentAmountLabel = selectedTimeSlot
    ? (selectedTimeSlot.price - openDiscount).toLocaleString()
    : "0";

  const paymentClassLabel = selectedTimeSlot
    ? selectedTimeSlot.productName ||
      selectedTimeSlot.title ||
      getClassDisplayName(selectedTimeSlot.name)
    : "";

  const paymentCtaLabel = (() => {
    if (!selectedTimeSlot) return "일정을 선택해 주세요";
    if (isJanuaryReservation) return "1월 사전등록하기";
    if (isDecemberReservation) return "12월 사전예약 등록하기";
    if (isNovemberReservation) return "11월 예약대기 등록하기";
    if (
      isClassFull(selectedTimeSlot.name) ||
      hasEnrollment(selectedTimeSlot.name)
    ) {
      return "예약하기";
    }
    if (checkoutPayMethod === "BANK_MANUAL") return "계좌이체 신청하기";
    return "결제하기";
  })();

  const copyDepositAccount = async () => {
    try {
      await navigator.clipboard.writeText(DEPOSIT_ACCOUNT_LABEL);
      toast({
        title: "계좌번호가 복사되었습니다.",
      });
      console.log("[입금안내] 계좌번호 복사 완료:", DEPOSIT_ACCOUNT_LABEL);
    } catch (error) {
      console.error("[입금안내] 계좌번호 복사 실패:", error);
      toast({
        title: "복사 실패",
        description: "계좌번호를 직접 선택해서 복사해주세요.",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    const allChecked = agree1 && agree2 && agree4 && agree5 && agree6 && agree7;
    setAgreeAll(allChecked);
  }, [agree1, agree2, agree4, agree5, agree6, agree7]);

  const handleAgreeAll = (checked: boolean) => {
    setAgreeAll(checked);
    setAgree1(checked);
    setAgree2(checked);
    setAgree4(checked);
    setAgree5(checked);
    setAgree6(checked);
    setAgree7(checked);
  };

  const handleSubmit = () => {
    setStep(3);
  };

  const videoConsentKind = getVideoConsentKind({
    productType: selectedTimeSlot?.productType || selectedProductType,
    className: selectedTimeSlot?.name,
  });
  const videoConsentCopy = getVideoConsentCopy(videoConsentKind);

  useEffect(() => {
    console.log("[영상촬영동의] 프로그램 유형:", {
      kind: videoConsentKind,
      title: videoConsentCopy.itemTitle,
      productType: selectedTimeSlot?.productType || selectedProductType || "",
      className: selectedTimeSlot?.name || "",
    });
  }, [
    videoConsentKind,
    videoConsentCopy.itemTitle,
    selectedTimeSlot?.productType,
    selectedTimeSlot?.name,
    selectedProductType,
  ]);

  const getPaymentContentConsent = (): ResistanceContentConsent | null => {
    if (!selectedTimeSlot || !agree7) return null;

    const isDiagnosis = isResistanceDiagnosisProduct({
      productType: selectedTimeSlot.productType,
      className: selectedTimeSlot.name,
    });
    const consent: ResistanceContentConsent = {
      agreed: true,
      agreedAt: new Date().toISOString(),
      version: isDiagnosis
        ? RESISTANCE_VIDEO_CONSENT_VERSION
        : CLASS_VIDEO_CONSENT_VERSION,
      className: selectedTimeSlot.name,
    };
    console.log("[영상촬영동의] 결제 전달 값:", {
      kind: isDiagnosis ? "resistance" : "class",
      version: consent.version,
      className: consent.className,
    });
    return consent;
  };

  useEffect(() => {
    if (!reservationReceipt || step !== 4) return;
    const timer = window.setTimeout(() => {
      applicationSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [reservationReceipt, step]);

  const submitAdvanceNoPayReservation = async (
    month: "november" | "december" | "january",
  ) => {
    if (!selectedTimeSlot || !selectedScheduleForPayment || reservationSubmittingRef.current) return;
    reservationSubmittingRef.current = true;
    setIsSubmitting(true);
    const apiPath =
      month === "january"
        ? "/api/reservations/january"
        : month === "december"
          ? "/api/reservations/december"
          : "/api/reservations/november";
    try {
      const formPayload = getFormDataWithFocusGoals();
      console.log(`[사전예약] ${month} 등록 요청:`, {
        classId: selectedScheduleForPayment.id,
        classKey: selectedTimeSlot.name,
        해결문제: formPayload.message,
      });
      const response = await fetch(apiPath, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: selectedScheduleForPayment.id, classKey: selectedTimeSlot.name,
          form: formPayload, agreed: agreeAll, contentConsent: getPaymentContentConsent(),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "예약을 저장하지 못했습니다.");
      console.log(`[사전예약] ${month} 등록 성공:`, {
        orderNumber: result.orderNumber,
        expectedAmount: result.expectedAmount,
        status: result.status,
      });
      setReservationReceipt(result);
      setOrderNumber(result.orderNumber);
      setPaymentDate(new Date(result.reservedAt));
      setShowDepositModal(false);
      setStep(4);
      void syncClassEnrollmentFromNotion();
    } catch (error) {
      toast({ title: "예약 확인", description: error instanceof Error ? error.message : "예약을 다시 시도해 주세요.", variant: "destructive" });
    } finally {
      reservationSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const submitNovemberReservation = () =>
    submitAdvanceNoPayReservation("november");
  const submitDecemberReservation = () =>
    submitAdvanceNoPayReservation("december");
  const submitJanuaryReservation = () =>
    submitAdvanceNoPayReservation("january");

  const handleClassPgTestPayment = async () => {
    if (isAdvanceNoPayReservation) return;
    if (classPgTestLockRef.current || isClassPgTestLoading || !selectedTimeSlot)
      return;

    if (!validateApplicationForPayment()) {
      return;
    }

    const amount = selectedTimeSlot.price - openDiscount;
    if (!amount || amount <= 0) {
      toast({
        title: "결제 불가",
        description: "선택한 클래스에 결제 금액이 없습니다.",
        variant: "destructive",
      });
      return;
    }

    classPgTestLockRef.current = true;
    setIsClassPgTestLoading(true);
    console.log("[카드결제] 신청 저장 후 결제창 준비:", {
      className: selectedTimeSlot.name,
      amount,
      basePrice: selectedTimeSlot.price,
      openDiscount: novemberDiscount,
      name: formData.name,
      tossMethod: "CARD",
    });

    try {
      const duplicateCheck = await checkDuplicateForSameClass({
        name: formData.name,
        phone: formData.phone,
        selectedClass: selectedTimeSlot.name,
      });
      if (!duplicateCheck.success) {
        console.error("[카드결제] 구글 시트 중복 확인 실패:", duplicateCheck.error);
        toast({
          title: "신청 확인 실패",
          description:
            "기존 신청 내역을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
          variant: "destructive",
        });
        return;
      }
      if (duplicateCheck.success && duplicateCheck.hasDuplicate) {
        console.log("[카드결제] 중복 신청 차단:", {
          className: selectedTimeSlot.name,
          statuses: duplicateCheck.matchedStatuses,
        });
        toast({
          title: "중복 신청 방지",
          description: `같은 성함/연락처로 이미 ${getClassDisplayName(selectedTimeSlot.name)}를 신청하셨습니다.`,
          variant: "destructive",
        });
        return;
      }

      let pageId = paidPageId;
      if (!pageId) {
        const notionResult = await submitPaidToNotion(formData);
        if (!notionResult.success || !notionResult.pageId) {
          console.error("[카드결제] Notion 사전 저장 실패:", notionResult.error);
          toast({
            title: "저장 실패",
            description:
              notionResult.error ||
              "신청 정보 저장 중 오류가 발생했습니다. 다시 시도해 주세요.",
            variant: "destructive",
          });
          return;
        }
        pageId = notionResult.pageId;
        setPaidPageId(pageId);
        console.log("[카드결제] Notion 수강자 페이지 생성:", pageId);
      }

      if (!pageId) {
        toast({
          title: "저장 실패",
          description: "신청 페이지를 준비하지 못했습니다.",
          variant: "destructive",
        });
        return;
      }

      const notionPageId = pageId;

      const paymentStartedAt = new Date();
      const contentConsent = getPaymentContentConsent();
      const {
        selectedRegion,
        classDate,
      } = resolveSheetScheduleFields(selectedTimeSlot);
      const trafficRecord = toTrafficRecord(trafficSource);
      const timeSlotLabel = `${selectedTimeSlot.session} (${selectedTimeSlot.time})`;

      // 서버가 className으로 금액을 확정 — 주문번호는 토스 orderId(CLASS-…)
      const orderRes = await fetch("/api/toss/create-class-test-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          className: selectedTimeSlot.name,
          pageId: notionPageId,
          timeSlot: timeSlotLabel,
          region: selectedRegion,
          paymentStartedAt: paymentStartedAt.toISOString(),
          traffic: trafficRecord,
          contentConsent,
          amount, // 서버에서 무시·불일치 로그만
        }),
      });
      const orderData = await orderRes.json();

      if (!orderData.success) {
        console.error("[카드결제] 주문 생성 실패:", orderData.error);
        toast({
          title: "주문 생성 실패",
          description: orderData.error,
          variant: "destructive",
        });
        return;
      }

      const tossOrderId = String(orderData.orderId || "").trim();
      const cardOrderNumber = String(
        orderData.orderNumber || orderData.orderId || "",
      ).trim();
      if (!tossOrderId || !cardOrderNumber) {
        console.error("[카드결제] 토스 주문번호 없음:", orderData);
        toast({
          title: "결제 불가",
          description: "주문번호를 받지 못했습니다. 다시 시도해 주세요.",
          variant: "destructive",
        });
        return;
      }

      setOrderNumber(cardOrderNumber);
      console.log("[카드결제] 주문번호=토스 orderId:", {
        tossOrderId,
        orderNumber: cardOrderNumber,
      });

      const serverAmount = Number(orderData.amount);
      if (!Number.isFinite(serverAmount) || serverAmount <= 0) {
        console.error("[카드결제] 서버 금액 없음:", orderData);
        toast({
          title: "결제 불가",
          description: "서버에서 결제 금액을 확인하지 못했습니다.",
          variant: "destructive",
        });
        return;
      }

      if (serverAmount !== amount) {
        console.warn("[카드결제] 화면 금액과 서버 금액 다름 — 서버 금액으로 진행:", {
          uiAmount: amount,
          serverAmount,
        });
      }

      const saved = savePendingCardEnrollment({
        tossOrderId,
        orderNumber: cardOrderNumber,
        pageId: notionPageId,
        amount: serverAmount,
        paymentStartedAt: paymentStartedAt.toISOString(),
        sheetTimestamp: formatSheetTimestamp(paymentStartedAt),
        form: {
          name: formData.name,
          phone: formData.phone,
          email: formData.email || "",
          gender: formData.gender,
          location: formData.location,
          swimmingExperience: formData.swimmingExperience || "",
          painAreas: formData.painAreas,
          message: getFormDataWithFocusGoals().message || "",
        },
        selectedClassName: selectedTimeSlot.name,
        timeSlot: timeSlotLabel,
        sessionLabel: formatSheetSession(selectedTimeSlot.session),
        lane: selectedTimeSlot.lane || "",
        classSheetLabel: getSelectedClassSheetLabel(selectedTimeSlot),
        classDate,
        region: selectedRegion,
        traffic: trafficRecord,
        contentConsent,
      });

      if (!saved) {
        toast({
          title: "저장 오류",
          description:
            "결제 전 신청 정보를 브라우저에 저장하지 못했습니다. 다시 시도해 주세요.",
          variant: "destructive",
        });
        return;
      }

      const { loadTossPayments } = await import("@tosspayments/tosspayments-sdk");
      const tossPayments = await loadTossPayments(orderData.clientKey);
      const payment = tossPayments.payment({ customerKey: "ANONYMOUS" });

      const customerName = String(formData.name || "").trim();
      const customerEmail = String(formData.email || "").trim();
      const customerMobilePhone = String(formData.phone || "").replace(
        /\D/g,
        "",
      );

      console.log("[카드결제] 토스 결제창 호출:", {
        tossOrderId,
        orderNumber: cardOrderNumber,
        pageId: notionPageId,
        amount: serverAmount,
        method: "CARD",
        hasCustomerName: Boolean(customerName),
        hasCustomerEmail: Boolean(customerEmail),
        phoneTail: customerMobilePhone.slice(-4),
      });

      const paymentRequest: {
        method: "CARD";
        amount: { currency: "KRW"; value: number };
        orderId: string;
        orderName: string;
        successUrl: string;
        failUrl: string;
        customerName?: string;
        customerEmail?: string;
        customerMobilePhone?: string;
      } = {
        method: "CARD",
        amount: { currency: "KRW", value: serverAmount },
        orderId: tossOrderId,
        orderName: orderData.orderName,
        successUrl: `${window.location.origin}/class-pg-test/success`,
        failUrl: `${window.location.origin}/class-pg-test/fail`,
      };

      if (customerName) paymentRequest.customerName = customerName;
      if (customerEmail) paymentRequest.customerEmail = customerEmail;
      if (customerMobilePhone.length >= 10) {
        paymentRequest.customerMobilePhone = customerMobilePhone;
      }

      await payment.requestPayment(paymentRequest);
    } catch (error) {
      console.error("[카드결제] 결제 오류:", error);
      toast({
        title: "결제 오류",
        description: "결제 처리 중 오류가 발생했습니다.",
        variant: "destructive",
      });
    } finally {
      classPgTestLockRef.current = false;
      setIsClassPgTestLoading(false);
    }
  };

  return (
    <div
      className={`min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50 ${
        isFishtankEntry && !showRegistrationForm ? "pb-24" : ""
      }`}
    >
      <main className="container mx-auto flex max-w-4xl flex-col px-4 py-6 sm:py-8">
        {/* 개발자 모드: 카운터 표시 (모든 단계에서 표시) */}
        {showDebug && (
          <div className="fixed right-4 top-4 z-50 flex max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-[340px] flex-col overflow-hidden rounded-lg border-2 border-yellow-500 bg-black/90 text-xs text-white shadow-2xl sm:max-w-none sm:w-[420px] lg:w-[560px]">
            <div className="px-3 py-2 border-b border-yellow-500/40 bg-black/95 sticky top-0">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-yellow-400 text-sm">
                  🔧 관리자 모드
                </div>
                <button
                  type="button"
                  className="text-[11px] px-2 py-1 rounded bg-white/10 hover:bg-white/15 border border-white/10"
                  onClick={() => {
                    setDebugCollapsed((v) => !v);
                    console.log(
                      "[개발자] 패널 토글:",
                      !debugCollapsed ? "접기" : "펼치기",
                    );
                  }}
                >
                  {debugCollapsed ? "펼치기" : "접기"}
                </button>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="text-[11px] text-gray-300">
                  기준 날짜: <span className="font-mono">{todayKst}</span>
                </div>
                <div className="text-[11px] text-gray-400 font-mono">
                  classes: {activeDeveloperClassNames.length}
                </div>
              </div>
              {!debugCollapsed && (
                <div className="mt-2 space-y-2">
                  <div className="rounded border border-sky-500/40 bg-sky-500/10 px-2 py-1.5">
                    <div className="text-[11px] font-bold text-sky-300">
                      현재 방문자 유입경로:{" "}
                      <span className="font-mono text-white">
                        {resolveReferralPath(trafficSource)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] leading-4 text-gray-300 font-mono break-all">
                      video={trafficSource.video || "-"} · source=
                      {trafficSource.source || "-"} · utm_source=
                      {trafficSource.utm_source || "-"} · utm_medium=
                      {trafficSource.utm_medium || "-"} · utm_campaign=
                      {trafficSource.utm_campaign || "-"}
                    </div>
                  </div>
                  <p className="text-[11px] leading-4 text-gray-300">
                    클래스별 <span className="text-yellow-300">모집 인원</span>
                    을 자유롭게 입력하세요. 해당 인원까지 일반 결제, 초과 시
                    예약대기입니다.
                  </p>
                  <input
                    value={debugFilter}
                    onChange={(e) => setDebugFilter(e.target.value)}
                    placeholder="클래스 검색 (예: 은평, 자유형)"
                    className="w-full rounded bg-black/60 border border-gray-700 px-2 py-1 text-white text-[12px] placeholder:text-gray-500"
                  />
                </div>
              )}
            </div>

            {!debugCollapsed && (
              <div className="p-3 overflow-auto">
                <div className="space-y-1">
                  {activeDeveloperClassEntries.map(([className, count]) => {
                      const effectiveCount = getEffectiveEnrollmentCount(
                        className,
                        classEnrollment,
                      );
                      const threshold = manualWaitlistClasses.has(className)
                        ? "강제예약"
                        : resolveWaitlistThreshold(
                            className,
                            waitlistThresholds,
                          );
                      const isWaitlist = isClassFull(className);
                      const capacityLimit =
                        typeof threshold === "number"
                          ? threshold
                          : DEFAULT_WAITLIST_THRESHOLD;
                      const remainingSpots = Math.max(
                        0,
                        capacityLimit - effectiveCount,
                      );
                      const capacityInputId = `capacity-${className.replace(/[^\w가-힣]/g, "-")}`;
                      return (
                        <div key={className} className="flex flex-col gap-1 border-b border-white/10 pb-2 mb-2">
                          <div className="flex justify-between gap-2">
                            <div className="flex-1">
                              <div className="text-gray-300 font-mono break-words text-[11px]">
                                {className}
                              </div>
                              <div className="font-bold text-sm mt-1">
                                신청 {effectiveCount}명 · 모집 {capacityLimit}명
                                · 남은 {remainingSpots}명
                              </div>
                              <div className="text-[11px] text-gray-400">
                                상태:{" "}
                                {threshold === "강제예약"
                                  ? "강제 예약대기"
                                  : isWaitlist
                                    ? "예약대기"
                                    : "결제 가능"}
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <label
                                  htmlFor={capacityInputId}
                                  className="text-[11px] text-gray-300 shrink-0"
                                >
                                  모집 인원
                                </label>
                                <input
                                  id={capacityInputId}
                                  key={`${className}-${capacityLimit}`}
                                  type="number"
                                  min={0}
                                  max={999}
                                  defaultValue={capacityLimit}
                                  className="w-20 rounded bg-black/60 border border-gray-600 px-2 py-1 text-white text-[12px]"
                                  onKeyDown={async (e) => {
                                    if (e.key !== "Enter") return;
                                    e.preventDefault();
                                    const input = e.currentTarget;
                                    const next = Number(input.value);
                                    const ok = await saveClassCapacity(
                                      className,
                                      next,
                                      capacityLimit,
                                    );
                                    if (!ok) input.value = String(capacityLimit);
                                  }}
                                />
                                <span className="text-[11px] text-gray-400">
                                  명
                                </span>
                                <Button
                                  size="sm"
                                  className="text-[10px] px-2 py-1 h-auto bg-blue-600 hover:bg-blue-500"
                                  onClick={async () => {
                                    const input = document.getElementById(
                                      capacityInputId,
                                    ) as HTMLInputElement | null;
                                    if (!input) return;
                                    const next = Number(input.value);
                                    const ok = await saveClassCapacity(
                                      className,
                                      next,
                                      capacityLimit,
                                    );
                                    if (!ok) input.value = String(capacityLimit);
                                  }}
                                >
                                  저장
                                </Button>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              className={`text-[10px] px-2 py-1 h-auto ${
                                isWaitlist
                                  ? "bg-gray-600 hover:bg-gray-500"
                                  : "bg-orange-600 hover:bg-orange-500"
                              }`}
                              onClick={async () => {
                                if (isWaitlist) {
                                  // 예약대기 해제
                                  const nextThreshold = Math.max(
                                    capacityLimit,
                                    effectiveCount + 1,
                                  );
                                  console.log(
                                    "[개발자] 예약대기 해제 요청:",
                                    {
                                      className,
                                      effectiveCount,
                                      capacityLimit,
                                      nextThreshold,
                                    },
                                  );

                                  // 수동 예약대기를 해제하고, 인원 기준으로 막힌 경우 기준을 올립니다.
                                  try {
                                    const response = await fetch(
                                      "/api/admin/set-waitlist",
                                      {
                                        method: "POST",
                                        headers: {
                                          "Content-Type": "application/json",
                                        },
                                        body: JSON.stringify({
                                          className,
                                          action: "remove",
                                        }),
                                      },
                                    );
                                    const data = await response.json();
                                    if (response.ok && data.success) {
                                      setManualWaitlistClasses(
                                        normalizeManualWaitlistClasses(
                                          data.manualWaitlistClasses,
                                        ),
                                      );
                                      if (data.thresholds) {
                                        setWaitlistThresholds(normalizeWaitlistThresholds(data.thresholds));
                                      }
                                      if (effectiveCount >= capacityLimit) {
                                        const thresholdResponse = await fetch(
                                          "/api/admin/set-waitlist",
                                          {
                                            method: "POST",
                                            headers: {
                                              "Content-Type": "application/json",
                                            },
                                            body: JSON.stringify({
                                              action: "setThreshold",
                                              className,
                                              threshold: nextThreshold,
                                            }),
                                          },
                                        );
                                        const thresholdData =
                                          await thresholdResponse.json();
                                        if (
                                          thresholdResponse.ok &&
                                          thresholdData.success &&
                                          thresholdData.thresholds
                                        ) {
                                          setWaitlistThresholds((prev) => ({
                                            ...prev,
                                            ...normalizeWaitlistThresholds(
                                              thresholdData.thresholds,
                                            ),
                                            [className]: nextThreshold,
                                          }));
                                        } else {
                                          console.error(
                                            "[개발자] 대기 해제 기준 변경 실패:",
                                            thresholdData?.error ||
                                              thresholdResponse.status,
                                          );
                                          toast({
                                            title: "기준 변경 실패",
                                            description:
                                              thresholdData?.error ||
                                              "기준 인원을 저장하지 못했습니다.",
                                            variant: "destructive",
                                          });
                                        }
                                      }
                                    } else {
                                      console.error(
                                        "[개발자] 대기 해제 실패:",
                                        data?.error,
                                      );
                                      toast({
                                        title: "대기 해제 실패",
                                        description:
                                          data?.error ||
                                          "서버에서 예약대기 해제를 처리하지 못했습니다.",
                                        variant: "destructive",
                                      });
                                    }
                                  } catch (error) {
                                    console.error(
                                      "[개발자] 서버 API 호출 실패:",
                                      error,
                                    );
                                    toast({
                                      title: "대기 해제 오류",
                                      description:
                                        "네트워크 오류가 발생했습니다.",
                                      variant: "destructive",
                                    });
                                  }
                                  console.log(
                                    "[개발자] 예약대기 해제 완료:",
                                    className,
                                  );
                                } else {
                                  // 예약대기 전환
                                  console.log(
                                    "[개발자] 예약대기 전환 요청:",
                                    className,
                                  );

                                  // 서버 API 호출 (모든 사용자에게 적용)
                                  try {
                                    const response = await fetch(
                                      "/api/admin/set-waitlist",
                                      {
                                        method: "POST",
                                        headers: {
                                          "Content-Type": "application/json",
                                        },
                                        body: JSON.stringify({
                                          className,
                                          action: "add",
                                        }),
                                      },
                                    );
                                    const data = await response.json();
                                    if (response.ok && data.success) {
                                      setManualWaitlistClasses(
                                        normalizeManualWaitlistClasses(
                                          data.manualWaitlistClasses,
                                        ),
                                      );
                                      if (data.thresholds) {
                                        setWaitlistThresholds(normalizeWaitlistThresholds(data.thresholds));
                                      }
                                    } else {
                                      console.error(
                                        "[개발자] 예약대기 설정 실패:",
                                        data?.error,
                                      );
                                      toast({
                                        title: "예약대기 설정 실패",
                                        description:
                                          data?.error ||
                                          "서버에서 예약대기 설정을 처리하지 못했습니다.",
                                        variant: "destructive",
                                      });
                                    }
                                  } catch (error) {
                                    console.error(
                                      "[개발자] 서버 API 호출 실패:",
                                      error,
                                    );
                                    toast({
                                      title: "예약대기 설정 오류",
                                      description:
                                        "네트워크 오류가 발생했습니다.",
                                      variant: "destructive",
                                    });
                                  }

                                  console.log(
                                    "[개발자] 예약대기 전환 완료:",
                                    className,
                                  );
                                }
                              }}
                            >
                              {isWaitlist ? "대기해제" : "예약대기"}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2">
                  <Button
                    size="sm"
                    className="w-full bg-yellow-600 hover:bg-yellow-500 text-black text-xs"
                    onClick={async () => {
                      const classNames = activeDeveloperClassNames;
                      console.log("[개발자] Notion 설정 행 자동 생성 요청:", {
                        count: classNames.length,
                      });
                      try {
                        const response = await fetch(
                          "/api/admin/set-waitlist",
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "ensure",
                              classNames,
                            }),
                          },
                        );
                        const data = await response.json();
                        if (response.ok && data.success) {
                          setManualWaitlistClasses(
                            normalizeManualWaitlistClasses(
                              data.manualWaitlistClasses || [],
                            ),
                          );
                          if (data.thresholds) {
                            setWaitlistThresholds(normalizeWaitlistThresholds(data.thresholds));
                          }
                          console.log("[개발자] Notion 설정 행 자동 생성 완료");
                          toast({
                            title: "Notion 설정행 생성 완료",
                            description:
                              "모든 클래스의 설정행이 Notion에 정상 저장·동기화되었습니다.",
                          });
                        } else {
                          console.error(
                            "[개발자] Notion 설정 행 자동 생성 실패:",
                            data.error,
                          );
                          toast({
                            title: "Notion 설정행 생성 실패",
                            description: data?.error || "서버 처리 실패",
                            variant: "destructive",
                          });
                        }
                      } catch (error) {
                        console.error("[개발자] ensure API 호출 실패:", error);
                        toast({
                          title: "Notion 설정행 생성 오류",
                          description: "네트워크 오류가 발생했습니다.",
                          variant: "destructive",
                        });
                      }
                    }}
                  >
                    Notion 설정행 자동 생성
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      className="w-full bg-orange-600 hover:bg-orange-500 text-white text-xs"
                      onClick={async () => {
                        const classNames = activeDeveloperClassNames;
                        console.log("[개발자] 전체 예약대기 ON:", {
                          count: classNames.length,
                        });
                        try {
                          const response = await fetch(
                            "/api/admin/set-waitlist",
                            {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "bulkAdd",
                                classNames,
                              }),
                            },
                          );
                          const data = await response.json();
                          if (response.ok && data.success) {
                            setManualWaitlistClasses(
                              normalizeManualWaitlistClasses(
                                data.manualWaitlistClasses || [],
                              ),
                            );
                            if (data.thresholds)
                              setWaitlistThresholds(normalizeWaitlistThresholds(data.thresholds));
                          } else {
                            console.error(
                              "[개발자] 전체 예약대기 ON 실패:",
                              data.error,
                            );
                            toast({
                              title: "전체 예약대기 실패",
                              description: data?.error || "서버 처리 실패",
                              variant: "destructive",
                            });
                          }
                        } catch (error) {
                          console.error(
                            "[개발자] bulkAdd API 호출 실패:",
                            error,
                          );
                          toast({
                            title: "전체 예약대기 오류",
                            description: "네트워크 오류가 발생했습니다.",
                            variant: "destructive",
                          });
                        }
                      }}
                    >
                      전체 예약대기
                    </Button>
                    <Button
                      size="sm"
                      className="w-full bg-gray-500 hover:bg-gray-400 text-white text-xs"
                      onClick={async () => {
                        const classNames = activeDeveloperClassNames;
                        console.log("[개발자] 전체 예약대기 OFF:", {
                          count: classNames.length,
                        });
                        try {
                          const response = await fetch(
                            "/api/admin/set-waitlist",
                            {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "bulkRemove",
                                classNames,
                              }),
                            },
                          );
                          const data = await response.json();
                          if (response.ok && data.success) {
                            setManualWaitlistClasses(
                              normalizeManualWaitlistClasses(
                                data.manualWaitlistClasses || [],
                              ),
                            );
                            if (data.thresholds)
                              setWaitlistThresholds(normalizeWaitlistThresholds(data.thresholds));
                          } else {
                            console.error(
                              "[개발자] 전체 예약대기 OFF 실패:",
                              data.error,
                            );
                            toast({
                              title: "전체 해제 실패",
                              description: data?.error || "서버 처리 실패",
                              variant: "destructive",
                            });
                          }
                        } catch (error) {
                          console.error(
                            "[개발자] bulkRemove API 호출 실패:",
                            error,
                          );
                          toast({
                            title: "전체 해제 오류",
                            description: "네트워크 오류가 발생했습니다.",
                            variant: "destructive",
                          });
                        }
                      }}
                    >
                      전체 해제
                    </Button>
                  </div>
                </div>
                <Button
                  size="sm"
                  className="mt-2 w-full bg-gray-800 hover:bg-gray-700 text-white text-xs"
                  onClick={() => {
                    void syncClassEnrollmentFromNotion();
                  }}
                >
                  카운터 새로고침
                </Button>
                <div className="mt-3 pt-2 border-t border-gray-600">
                  <div className="text-yellow-400 font-semibold mb-1">
                    퍼널 카운트
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <div className="bg-white/5 border border-white/10 rounded-md p-2">
                      <div className="text-[11px] text-gray-300">1. 일정 선택</div>
                      <div className="text-base font-bold">
                        {funnelCounts[1] || 0}
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">
                        일정 선택
                      </div>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-md p-2">
                      <div className="text-[11px] text-gray-300">
                        2. 신청/결제
                      </div>
                      <div className="text-base font-bold">
                        {funnelCounts[2] || 0}
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">
                        신청/결제 화면
                      </div>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-md p-2">
                      <div className="text-[11px] text-gray-300">3. 결제 진행</div>
                      <div className="text-base font-bold">
                        {funnelCounts[3] || 0}
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">결제</div>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-md p-2">
                      <div className="text-[11px] text-gray-300">4. 완료</div>
                      <div className="text-base font-bold">
                        {funnelCounts[4] || 0}
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">완료</div>
                    </div>
                  </div>
                </div>
                <Button
                  size="sm"
                  className="mt-3 w-full bg-red-500 hover:bg-red-600 text-white text-xs"
                  onClick={() => {
                    resetClassEnrollment();
                  }}
                >
                  카운터 초기화
                </Button>
                <div className="mt-2 pt-2 border-t border-gray-700">
                  <Button
                    size="sm"
                    className="w-full bg-gray-700 hover:bg-gray-600 text-white text-xs"
                    onClick={() => {
                      resetFunnelCounts();
                    }}
                  >
                    퍼널 카운터 초기화
                  </Button>
                </div>
                {selectedTimeSlot && (
                  <div className="mt-2 pt-2 border-t border-gray-600">
                    <div className="text-yellow-400 font-semibold">
                      선택된 클래스:
                    </div>
                    <div className="text-white">
                      {selectedTimeSlot.name} - 현재:{" "}
                      {getEffectiveEnrollmentCount(
                        selectedTimeSlot.name,
                        classEnrollment,
                      )}
                      명
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {(
          <>
            <div className="contents">
              {/* Class Information Section */}
              <Card className="order-1 w-full mb-6 border-slate-200 bg-slate-50 shadow-sm">
                <CardContent className="p-4 sm:p-5">
                  <div className="space-y-6 text-sm sm:text-[15px] text-gray-700 leading-6 sm:leading-7">
                    {/* Main Title */}
                    <div className="space-y-4 sm:space-y-5">
                      {isFishtankEntry ? (
                        <ProgramFitCompareSection
                          id="fishtank-program-fit-hero"
                          onViewSpecialSchedule={() => {
                            console.log(
                              "[수업비교] fishtank 히어로 → 특강 일정",
                            );
                            scrollToScheduleSection("schedule-section");
                          }}
                          onViewTrainingSchedule={() => {
                            console.log(
                              "[수업비교] fishtank 히어로 → 훈련반 일정",
                            );
                            scrollToTrainingSchedules("fishtank-hero");
                          }}
                          onViewIntensiveSchedule={() => {
                            console.log(
                              "[수업비교] fishtank 히어로 → 장거리 집중반 일정",
                            );
                            scrollToIntensiveSchedules("fishtank-hero");
                          }}
                        />
                      ) : (
                        <>
                          <div className="inline-flex rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-bold text-blue-700">
                            서울·경기·부산·대구 전국 주요 도시에서 만나는 저항
                            교정 특강
                          </div>
                          <div className="space-y-2.5 sm:space-y-3">
                            <h3 className="text-[1.45rem] sm:text-[2rem] font-bold tracking-tight text-gray-950 leading-[1.4] sm:leading-tight text-balance break-keep">
                              <span className="block">
                                수영이 힘든 이유,
                              </span>
                              <span className="block">
                                힘이 부족해서가 아닐 수 있습니다.
                              </span>
                            </h3>
                            <p className="text-sm sm:text-[17px] font-medium text-gray-800 leading-6 sm:leading-7 break-keep">
                              물은 공기보다 약 800배 저항이 높습니다.
                            </p>
                            <p className="text-sm sm:text-[17px] font-medium text-gray-800 leading-6 sm:leading-7 break-keep">
                              스윔잇은 수중 촬영으로 내 몸에서{" "}
                              <span className="font-bold text-blue-700">
                                저항
                              </span>
                              이 생기는 이유를 찾고, 맞춤 드릴과 교정으로 힘이
                              새는 자세를 교정하는{" "}
                              <span className="font-bold text-blue-700">
                                수영 특강
                              </span>
                              입니다.
                            </p>
                          </div>

                          <div className="grid gap-2">
                            <Button
                              size="lg"
                              className="w-full text-base font-bold"
                              onClick={() => {
                                console.log("[CTA] Hero 지역 특강 보기 클릭");
                                scrollToScheduleSection("clinic-hero");
                              }}
                            >
                              가장 가까운 지역 특강 보기
                            </Button>
                          </div>

                          <div
                            className="w-full rounded-xl overflow-hidden shadow-md relative"
                            style={{ paddingBottom: "56.25%" }}
                          >
                            <iframe
                              src="https://www.youtube.com/embed/WwNq2mqwM_U?autoplay=1&mute=1&loop=1&playlist=WwNq2mqwM_U&playsinline=1&rel=0"
                              title="스윔잇 특강 전후 비교 영상"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                              className="absolute inset-0 w-full h-full"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    {/* fishtank: 진단 히어로 다음에 특강 소개로 자연스럽게 연결 */}
                    {isFishtankEntry ? (
                      <div
                        id="zero-class-intro-section"
                        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
                      >
                        <div className="space-y-3">
                          <div className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                            서울·경기·부산·대구 전국 주요 도시에서 만나는 저항
                            교정 특강
                          </div>
                          <p className="text-sm font-bold leading-6 text-blue-800">
                            같은 날·같은 센터에서 교정 특강과 저항제로 훈련반을
                            목표에 맞게 선택할 수 있습니다.
                          </p>
                          <div className="space-y-2.5 sm:space-y-3">
                            <h3 className="text-xl sm:text-[1.625rem] font-bold tracking-tight text-gray-950 leading-[1.4] break-keep">
                              <span className="block">
                                수영이 힘든 이유,
                              </span>
                              <span className="block">
                                힘이 부족해서가 아닐 수 있습니다.
                              </span>
                            </h3>
                            <p className="text-sm sm:text-[16px] font-medium text-gray-800 leading-6 sm:leading-[1.7] break-keep">
                              물은 공기보다 약 800배 저항이 높습니다.
                            </p>
                            <p className="text-sm sm:text-[16px] font-medium text-gray-800 leading-6 sm:leading-[1.7] break-keep">
                              스윔잇은 수중 촬영으로 내 몸에서{" "}
                              <span className="font-bold text-blue-700">
                                저항
                              </span>
                              이 생기는 이유를 찾고, 맞춤 드릴과 교정으로 힘이
                              새는 자세를 교정하는{" "}
                              <span className="font-bold text-blue-700">
                                수영 특강
                              </span>
                              입니다.
                            </p>
                          </div>
                          <div
                            className="relative w-full overflow-hidden rounded-xl shadow-md"
                            style={{ paddingBottom: "56.25%" }}
                          >
                            <iframe
                              src="https://www.youtube.com/embed/WwNq2mqwM_U?autoplay=1&mute=1&loop=1&playlist=WwNq2mqwM_U&playsinline=1&rel=0"
                              title="스윔잇 특강 전후 비교 영상"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                              className="absolute inset-0 h-full w-full"
                            />
                          </div>
                          <Button
                            size="lg"
                            className="w-full text-base font-bold"
                            onClick={() => {
                              console.log(
                                "[CTA] fishtank → 특강 소개에서 일정 이동",
                              );
                              scrollToScheduleSection("fishtank-zero-intro");
                            }}
                          >
                            가장 가까운 지역 특강 보기
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {/* Problem Checklist */}
                    <div className="space-y-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
                      <p className="text-base sm:text-lg font-bold text-gray-950">
                        {isFishtankEntry
                          ? "특강이 필요한 분들, 열심히 수영하는데 왜 이렇게 힘들까요?"
                          : "열심히 수영하는데, 왜 이렇게 힘들까요?"}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {PROBLEM_CHECKLIST.map((item) => (
                          <div
                            key={item}
                            className="flex items-start gap-2 rounded-xl bg-blue-50/70 px-3 py-2.5 text-sm font-semibold text-gray-800"
                          >
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                            <span>{item}</span>
                          </div>
                        ))}
                      </div>
                      <p className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-bold leading-6 text-gray-900">
                        문제는 단순히 체력이나 운동신경이 아닐 수 있습니다.
                        <br />
                        내 몸의 어떤 자세에서{" "}
                        <span className="text-blue-700 underline decoration-blue-700/70 underline-offset-2">
                          저항이 생기고 힘이 새는지
                        </span>{" "}
                        먼저 확인해야 합니다.
                      </p>
                      <Button
                        size="lg"
                        className="w-full text-base font-bold"
                        onClick={() => {
                          console.log(
                            "[CTA] 문제 체크리스트 → 일정으로 이동",
                            isFishtankEntry ? "특강" : "clinic",
                          );
                          scrollToScheduleSection("problem-checklist");
                        }}
                      >
                        {isFishtankEntry
                          ? "저항 제로 특강 신청하기"
                          : "저항 없애러 가기"}
                      </Button>
                    </div>

                    {/* Differentiation Section */}
                    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <p className="text-base sm:text-lg font-bold text-gray-950">
                        동작을 배우기 전에, 왜 안 되는지부터 찾습니다.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="text-xs font-bold text-gray-500">
                            일반적인 동작 중심 수업
                          </p>
                          <p className="mt-2 text-lg font-bold text-gray-900">
                            "어떻게 움직여야 할까?"
                          </p>
                          <p className="mt-1 text-sm text-gray-600">
                            올바른 동작과 수행 방법을 중심으로 배웁니다.
                          </p>
                        </div>
                        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                          <p className="text-xs font-bold text-blue-600">
                            스윔잇 저항 교정 특강
                          </p>
                          <p className="mt-2 text-lg font-bold leading-7 text-blue-900 sm:text-xl">
                            "나는 왜 안 될까?"
                          </p>
                          <p className="mt-1.5 break-keep text-sm leading-6 text-blue-800 sm:text-[15px]">
                            수중 촬영으로 저항이 생기는 원인을 확인하고 내
                            문제에 맞는 동작부터 교정합니다.
                          </p>
                        </div>
                      </div>
                      <p className="text-sm sm:text-[15px] leading-6 text-gray-700">
                        호흡이 힘든 이유, 몸이 가라앉는 이유, 앞으로 잘 나가지
                        않는 이유.
                        <br />
                        스윔잇은 그 원인을 영상으로 확인한 뒤 자세를 교정합니다.
                      </p>
                    </div>

                    {/* Process Section */}
                    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div>
                        <p className="text-base sm:text-lg font-bold text-gray-950">
                          저항을 찾아 줄이는 스윔잇 6단계 교정 과정
                        </p>
                        <p className="mt-1 text-sm text-gray-600">
                          문제 확인부터 교정 후 영상 피드백까지, 내 수영에서
                          힘이 새는 원인을 단계별로 찾아갑니다.
                        </p>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {CARE_PROCESS_STEPS.map((item) => (
                          <div
                            key={item.step}
                            className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                          >
                            <div className="text-xs font-bold text-blue-600">
                              {item.step}
                            </div>
                            <div className="mt-1 text-[15px] font-bold leading-6 text-gray-950 sm:text-base">
                              {item.title}
                            </div>
                            <p className="mt-1 break-keep text-sm leading-6 text-gray-600">
                              {item.desc}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Trust Metrics */}
                    <div className="space-y-3">
                      <div className="grid gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 sm:grid-cols-4">
                        {TRUST_METRICS.map((metric) => (
                          <div
                            key={metric.label}
                            className="rounded-xl bg-white p-3 text-center shadow-sm"
                          >
                            <div className="text-lg font-black text-blue-700">
                              {metric.value}
                            </div>
                            <div className="mt-1 text-xs font-semibold leading-4 text-gray-600">
                              {metric.label}
                            </div>
                          </div>
                        ))}
                      </div>
                      <Button
                        size="lg"
                        className="w-full text-base font-bold"
                        onClick={() => {
                          console.log(
                            "[CTA] 신뢰 지표 → 일정으로 이동",
                            isFishtankEntry ? "특강" : "clinic",
                          );
                          scrollToScheduleSection("trust-metrics");
                        }}
                      >
                        저항 제로 특강 신청하기
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* CTA Copy Section — 저항제로 교정 특강 전용 안내 */}
              <div className="order-5 mt-6 w-full rounded-2xl border border-blue-200 bg-blue-50 p-4 shadow-sm sm:p-5">
                <p className="mb-2 inline-flex rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-bold tracking-wide text-blue-700 sm:text-xs">
                  저항제로 교정 특강
                </p>
                <p className="mb-3 text-[17px] font-bold leading-6 text-blue-900 sm:text-lg">
                  그냥 동작만 배우고 끝나는 특강이 아닙니다.
                </p>
                <div className="space-y-3 text-sm leading-6 sm:text-[15px] sm:leading-7">
                  <p className="break-keep text-gray-900">
                    스윔잇 교정 특강은 수중 촬영을 통해 왜 저항이 생기는지부터
                    확인합니다.
                  </p>
                  <p className="break-keep text-gray-700">
                    레인당 최대 7명 소수 정예로 운영해 한 사람 한 사람의 자세와
                    문제에 집중합니다.
                  </p>
                  <p className="break-keep font-bold text-blue-800">
                    수업 후에는 Before/After 영상을 바탕으로 1:1 영상 피드백을
                    제공해, 혼자 수영할 때도 무엇을 연습해야 하는지 알 수 있도록
                    돕습니다.
                  </p>
                  <p className="break-keep text-xs leading-5 text-slate-600">
                    ※ 수중 촬영 · Before/After · 1:1 영상 피드백은 교정 특강
                    구성입니다. 저항제로 훈련반은 드릴·반복 훈련 중심으로
                    운영합니다.
                  </p>
                </div>
              </div>

              {/* Student Review Section */}
              <section className="order-3 w-full mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                <div className="mx-auto max-w-2xl">
                  <h3 className="text-lg sm:text-xl font-bold text-gray-900">
                    왜 안 되는지 알게 되면, 수영의 방향이 달라집니다.
                  </h3>
                  <p className="mt-2 break-keep text-sm leading-6 text-gray-600 sm:text-[15px] sm:leading-7">
                    단순히 동작을 따라 하는 것을 넘어, 내 수영의 문제를 이해하는
                    경험. 스윔잇은 원인을 찾고 교정하는 과정을 중요하게
                    생각합니다.
                  </p>

                  <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                    <div className="overflow-hidden rounded-xl bg-white">
                      <img
                        src={encodeURI("/써먹을 수 있는 후기.gif")}
                        alt="실제 수강생 후기 GIF"
                        className="w-full h-auto object-contain"
                        loading="lazy"
                      />
                    </div>

                    <div className="mt-4 space-y-3">
                      <p className="text-base sm:text-lg font-bold text-gray-900 leading-tight">
                        실제 수강생 후기
                      </p>

                      <div className="grid gap-2 text-sm sm:text-[15px] text-gray-800 leading-6 sm:grid-cols-2">
                        {REVIEW_QUOTES.map((quote) => (
                          <p
                            key={quote}
                            className="rounded-lg bg-white px-3 py-2 font-semibold shadow-sm"
                          >
                            "{quote}"
                          </p>
                        ))}
                      </div>

                      <p className="text-sm sm:text-[15px] leading-6 text-gray-700">
                        수영이 빠르게 달라질 수 있는 이유는
                        <br />
                        <span className="font-bold text-red-600">
                          저항을 줄이는 데서
                        </span>{" "}
                        시작합니다.
                      </p>

                    </div>
                  </div>
                </div>
              </section>

              {/* 나에게 맞는 수업은? (어항샷 소개 대체) */}
              {!isFishtankEntry ? (
                <ProgramFitCompareSection
                  className="order-3 mt-6"
                  onViewSpecialSchedule={() => {
                    console.log("[수업비교] 클리닉 랜딩 → 특강 일정");
                    scrollToScheduleSection("schedule-section");
                  }}
                  onViewTrainingSchedule={() => {
                    console.log("[수업비교] 클리닉 랜딩 → 훈련반 일정");
                    scrollToTrainingSchedules("clinic-landing");
                  }}
                  onViewIntensiveSchedule={() => {
                    console.log("[수업비교] 클리닉 랜딩 → 장거리 집중반 일정");
                    scrollToIntensiveSchedules("clinic-landing");
                  }}
                />
              ) : null}

              {/* 상시 혜택 — 저항 진단 OPEN 바로 아래 (안내 UI만, 자동 할인 없음) */}
              <CompanionDiscountPromo
                className="order-3 mt-6"
                showWaitlist={!isFishtankEntry}
                onViewWaitlist={() =>
                  scrollToFirstAdvanceSchedule("companion-promo")
                }
              />

              {/* Schedule & Region Notice (Step 1) */}
              <section
                id="schedule-section"
                className="order-4 w-full mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 scroll-mt-4"
              >
                <div className="mb-3 sm:mb-4">
                  <h3 className="text-lg sm:text-xl font-bold text-gray-900 flex items-center gap-2">
                    {isFishtankEntry
                      ? "📌 수강 지역 · 일정 안내"
                      : "내 수영에서 힘이 새는 이유, 이제 직접 확인해 보세요."}
                  </h3>
                  <p className="mt-1.5 text-sm sm:text-[15px] font-medium leading-6 text-gray-600">
                    {isFishtankEntry
                      ? "지역을 고른 뒤, 교정 특강 또는 저항제로 훈련반 중 원하는 수업을 신청하세요."
                      : "서울·경기·부산·대구 등 전국 주요 도시에서 진행하는 스윔잇 저항 교정 특강. 가까운 지역의 특강 일정을 확인하고 내 수영의 문제를 찾아보세요."}
                  </p>
                  <CompanionDiscountHint
                    onNavigate={() => {
                      console.log(
                        "[동반할인] 일정 섹션 한 줄 안내 → 이벤트 섹션 스크롤",
                      );
                      const el = document.getElementById(
                        COMPANION_DISCOUNT_SECTION_ID,
                      );
                      el?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  />
                </div>
                {scheduleRegions.length > 0 && (
                  <div className="mb-4">
                    <div
                      className="flex flex-wrap gap-2"
                      role="tablist"
                      aria-label="지역 선택"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={!selectedScheduleRegion}
                        onClick={() => handleScheduleRegionChange("")}
                        className={`rounded-full px-3.5 py-2 text-sm font-bold transition-all ${
                          !selectedScheduleRegion
                            ? "bg-primary text-primary-foreground shadow-md"
                            : "border border-slate-200 bg-white text-gray-700 hover:border-primary/40"
                        }`}
                      >
                        전체
                        <span
                          className={`ml-1 text-xs font-semibold ${
                            !selectedScheduleRegion
                              ? "text-primary-foreground/85"
                              : "text-gray-400"
                          }`}
                        >
                          ({activeClasses.length})
                        </span>
                      </button>
                      {scheduleRegions.map((regionCode) => {
                        const isActive = selectedScheduleRegion === regionCode;
                        const count = activeClasses.filter(
                          (c) => c.locationCode === regionCode,
                        ).length;
                        return (
                          <button
                            key={regionCode}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() =>
                              handleScheduleRegionChange(regionCode)
                            }
                            className={`rounded-full px-3.5 py-2 text-sm font-bold transition-all ${
                              isActive
                                ? "bg-primary text-primary-foreground shadow-md"
                                : "border border-slate-200 bg-white text-gray-700 hover:border-primary/40"
                            }`}
                          >
                            {regionCode}
                            <span
                              className={`ml-1 text-xs font-semibold ${
                                isActive
                                  ? "text-primary-foreground/85"
                                  : "text-gray-400"
                              }`}
                            >
                              ({count})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2.5 text-sm leading-5 text-blue-900">
                      {selectedScheduleRegion
                        ? (
                            <>
                              <strong>{selectedScheduleRegion}</strong> 지역
                              일정 {activeScheduleClasses.length}개를 보고
                              있습니다.
                            </>
                          )
                        : (
                            <>
                              전체 지역 일정 {activeScheduleClasses.length}개 ·
                              원하는 지역 칩을 눌러 주세요.
                            </>
                          )}
                    </p>
                  </div>
                )}
                <div className="grid md:grid-cols-[300px_1fr] gap-4 md:gap-6">
                  {/* Left: Calendar */}
                  <div>
                    <Card>
                      <CardContent className="p-4 sm:p-5">
                        <div className="mb-4">
                          <div className="flex items-center justify-between mb-1">
                            <h3 className="text-sm sm:text-base font-semibold text-primary">
                              📅 수강 일정 달력
                            </h3>
                          </div>
                        </div>

                        {/* Calendar Header */}
                        <div className="flex items-center justify-between mb-4">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => {
                              if (calendarMonth > 1) {
                                setCalendarMonth(calendarMonth - 1);
                              } else {
                                setCalendarMonth(12);
                                setCalendarYear(calendarYear - 1);
                              }
                              console.log(`[달력] 이전 월`);
                            }}
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <span className="font-semibold">
                            {calendarYear}년 {monthNames[calendarMonth - 1]}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => {
                              if (calendarMonth < 12) {
                                setCalendarMonth(calendarMonth + 1);
                              } else {
                                setCalendarMonth(1);
                                setCalendarYear(calendarYear + 1);
                              }
                              console.log(`[달력] 다음 월`);
                            }}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>

                        {/* Weekday Headers */}
                        <div className="grid grid-cols-7 gap-1 mb-2">
                          {weekDays.map((day, i) => (
                            <div
                              key={day}
                              className={`text-center text-xs font-medium py-1 ${
                                i === 0
                                  ? "text-red-500"
                                  : i === 6
                                    ? "text-blue-500"
                                    : "text-muted-foreground"
                              }`}
                            >
                              {day}
                            </div>
                          ))}
                        </div>

                        {/* Calendar Days */}
                        <div className="grid grid-cols-7 gap-1">
                          {calendarDays.map((day, index) => {
                            const isHighlighted =
                              day && highlightedDates.includes(day);
                            const dayOfWeek = index % 7;
                            const isToday =
                              day &&
                              calendarYear === today.year &&
                              calendarMonth === today.month &&
                              day === today.day;

                            return (
                              <div
                                key={index}
                                className="aspect-square flex items-center justify-center"
                              >
                                {day ? (
                                  <button
                                    className={`w-full h-full flex items-center justify-center text-sm rounded-lg transition-colors ${
                                      isHighlighted
                                        ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                                        : isToday
                                          ? "bg-gray-300 text-gray-700 font-medium"
                                          : dayOfWeek === 0
                                            ? "text-red-500 hover:bg-muted"
                                            : dayOfWeek === 6
                                              ? "text-blue-500 hover:bg-muted"
                                              : "text-foreground hover:bg-muted"
                                    }`}
                                  >
                                    {day}
                                  </button>
                                ) : (
                                  <div />
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Legend */}
                        <div className="mt-4 pt-4 border-t flex items-center justify-center gap-4 text-xs text-muted-foreground flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <div className="w-3 h-3 rounded-full bg-primary" />
                            <span>특강 일정</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="w-3 h-3 rounded bg-gray-300" />
                            <span>오늘</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Right: Region schedules */}
                  <div>
                    <div className="mb-3">
                      <h3 className="text-lg sm:text-xl font-bold text-primary">
                        📅{" "}
                        {selectedScheduleRegion
                          ? `${selectedScheduleRegion} 일정`
                          : "일정 안내"}
                      </h3>
                    </div>
                    <div className="space-y-3">
                      {activeScheduleClasses.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-gray-600">
                          선택한 지역에 모집 중인 일정이 없습니다.
                          <br />
                          다른 지역을 선택해 주세요.
                        </div>
                      ) : (
                        (() => {
                        const firstAdvanceTargetId =
                          getFirstAdvanceScheduleClass()?.id ?? null;
                        return activeScheduleClasses.map((classItem, scheduleIndex) => {
                        const isSelectedSchedule =
                          selectedClass === String(classItem.id);
                        const isNovemberCard = isNovemberSchedule(classItem);
                        const isDecemberCard = isDecemberSchedule(classItem);
                        const isJanuaryCard = isJanuarySchedule(classItem);
                        const isAdvanceCard =
                          (isNovemberCard &&
                            isNovemberAdvanceReservationOpen(classItem)) ||
                          (isDecemberCard &&
                            isDecOrJanAdvanceOpen(classItem)) ||
                          (isJanuaryCard &&
                            isJanuaryAdvanceReservationOpen(classItem));
                        const isFirstNovemberCard =
                          isNovemberCard &&
                          (scheduleIndex === 0 ||
                            !isNovemberSchedule(
                              activeScheduleClasses[scheduleIndex - 1],
                            ));
                        const isTrainingCard =
                          classItem.addonSpecialClass?.specialType ===
                          "training-2h";
                        const isFirstTrainingCard =
                          isTrainingCard &&
                          !activeScheduleClasses
                            .slice(0, scheduleIndex)
                            .some(
                              (prev) =>
                                prev.addonSpecialClass?.specialType ===
                                "training-2h",
                            );
                        const isFirstAdvanceScrollCard =
                          firstAdvanceTargetId != null &&
                          classItem.id === firstAdvanceTargetId;
                        return (
                          <div key={classItem.id} className="space-y-3">
                          {isFirstNovemberCard &&
                          hasNovemberOpenDiscount(classItem) &&
                          !isFishtankEntry ? (
                            <NovemberOpenPromoNotice
                              originalPrice={
                                classItem.specialClass?.price ?? 80000
                              }
                            />
                          ) : null}
                          <Card
                            id={
                              isFirstAdvanceScrollCard
                                ? "advance-schedule-start"
                                : isFirstNovemberCard
                                  ? "november-schedule-start"
                                  : isFirstTrainingCard
                                    ? "training-schedule-start"
                                    : `schedule-class-${classItem.id}`
                            }
                            role={isFishtankEntry ? "group" : "button"}
                            tabIndex={isFishtankEntry ? undefined : 0}
                            onClick={
                              isFishtankEntry
                                ? () => {
                                    setSelectedClass(String(classItem.id));
                                    setCalendarMonth(classItem.month);
                                    setCalendarYear(classItem.year);
                                    setRegionError(false);
                                    console.log(
                                      "[일정 선택] fishtank 카드 하이라이트:",
                                      classItem.id,
                                    );
                                  }
                                : () =>
                                    openScheduleRegistration(classItem, false)
                            }
                            onKeyDown={
                              isFishtankEntry
                                ? undefined
                                : (event) => {
                                    if (
                                      event.key === "Enter" ||
                                      event.key === " "
                                    ) {
                                      event.preventDefault();
                                      openScheduleRegistration(
                                        classItem,
                                        false,
                                      );
                                    }
                                  }
                            }
                            className={`scroll-mt-24 transition-all shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                              isFishtankEntry ? "" : "cursor-pointer"
                            } ${
                              isSelectedSchedule
                                ? "border-primary border-2 bg-primary/5 shadow-md"
                                : "hover:border-primary/40 hover:shadow-md"
                            }`}
                          >
                          <CardContent className="p-4 sm:p-5">
                            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                                <MapPin className="h-5 w-5 shrink-0 fill-blue-500/10 text-blue-500" />
                                <span className="min-w-0 break-keep text-base font-bold leading-6 sm:text-lg">
                                  {classItem.location}
                                </span>
                                {classItem.specialClass?.specialType === "launch-2h" ? (
                                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-800">
                                    {classItem.badge || "특강 + NEW 클래스"}
                                  </span>
                                ) : classItem.specialClass ? (
                                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-800">
                                    {classItem.badge || "SPECIAL"}
                                  </span>
                                ) : classItem.addonSpecialClass?.specialType ===
                                  "start-turn-2h" ? (
                                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-800">
                                    START & TURN
                                  </span>
                                ) : classItem.addonSpecialClass?.specialType ===
                                  "training-2h" ? (
                                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-800">
                                    TRAINING
                                  </span>
                                ) : classItem.badge ? (
                                  <span className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-bold text-white">
                                    {classItem.badge}
                                  </span>
                                ) : null}
                                {isAdvanceCard && !isFishtankEntry ? (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-extrabold text-white">
                                    <BadgePercent
                                      className="h-3 w-3"
                                      aria-hidden
                                    />
                                    5천원 할인
                                  </span>
                                ) : null}
                              </div>
                              {isSelectedSchedule && (
                                <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-white">
                                  선택됨
                                </span>
                              )}
                            </div>

                            {classItem.specialClass?.specialType === "launch-2h" ? (
                              <div className="mb-4 space-y-3">
                                <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                                  <div className="flex items-center gap-2">
                                    <Calendar className="h-5 w-5 text-blue-600" />
                                    <span className="text-base font-bold text-blue-900 sm:text-lg">
                                      {classItem.date}
                                    </span>
                                  </div>
                                  <p className="mt-2 text-sm font-semibold leading-6 text-blue-700">
                                    수영 특강 일정
                                  </p>
                                  <div className="mt-2 space-y-1.5">
                                    {classItem.scheduleSummaryLines.map((line) => (
                                      <p
                                        key={line}
                                        className="rounded-md bg-white/80 px-2.5 py-1.5 text-[13px] font-semibold leading-5 text-blue-800 sm:text-sm"
                                      >
                                        {line}
                                      </p>
                                    ))}
                                  </div>
                                  <p className="mt-2 text-xs leading-5 text-blue-900/80">
                                    기존 특강: 자유형 · 평영 · 접영 (각 기존 정원)
                                  </p>
                                </div>
                                <div className="rounded-lg border border-blue-200 bg-white p-3.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full bg-blue-800 px-2 py-0.5 text-[11px] font-bold text-white">
                                      NEW CLASS
                                    </span>
                                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                                      런칭 특가
                                    </span>
                                  </div>
                                  <div className="mt-3 space-y-2">
                                    {classItem.specialClass.classes.map((option) => (
                                      <div
                                        key={option.key}
                                        className="rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2"
                                      >
                                        <p className="text-sm font-bold text-gray-950">
                                          {(option.icon ||
                                            INTENSIVE_STROKE_ICON[option.key] ||
                                            "") + " "}
                                          {option.name}
                                        </p>
                                        <p className="mt-0.5 text-xs leading-5 text-gray-600">
                                          {option.short}
                                        </p>
                                        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                                          <span className="text-xs text-gray-400 line-through">
                                            {(
                                              classItem.specialClass?.originalPrice ??
                                              80000
                                            ).toLocaleString()}
                                            원
                                          </span>
                                          <span className="text-sm font-extrabold text-blue-800">
                                            {(classItem.specialClass?.price ?? 0).toLocaleString()}
                                            원
                                          </span>
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                  <p className="mt-2 text-xs leading-5 text-gray-500">
                                    ※ 10/18 목동 한정 · 다른 할인·쿠폰 중복 적용 불가
                                  </p>
                                </div>
                              </div>
                            ) : classItem.specialClass ? (
                              <div className="mb-4 space-y-3">
                                <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                                  <div className="flex items-center gap-2">
                                    <Calendar className="h-5 w-5 text-blue-600" />
                                    <span className="text-base font-bold text-blue-900 sm:text-lg">
                                      {classItem.date}
                                    </span>
                                  </div>
                                  <p className="mt-2 text-sm font-bold text-blue-800">
                                    영법별 장거리 집중 특강
                                  </p>
                                  <p className="mt-0.5 break-keep text-xs leading-5 text-blue-800/80">
                                    {CLASS_TYPE_HINT.intensive}
                                  </p>
                                  <p className="text-sm font-semibold text-blue-900">{classItem.specialClass.timeLabel}</p>
                                  {hasNovemberOpenDiscount(classItem) &&
                                  !isFishtankEntry ? (
                                    <div className="mt-3">
                                      <p className="text-[11px] font-bold text-gray-500">특강료</p>
                                      <p className="mt-0.5 text-xs text-gray-500 line-through decoration-gray-400">
                                        {classItem.specialClass.price.toLocaleString()}원
                                      </p>
                                      <p className="mt-2 text-[11px] font-bold tracking-wide text-blue-700">
                                        오픈 혜택 적용 시
                                      </p>
                                      <p className="mt-0.5 text-2xl font-extrabold leading-tight tracking-tight text-blue-800 sm:text-[1.75rem]">
                                        {(
                                          classItem.specialClass.price -
                                          NOVEMBER_BENEFIT_AMOUNT
                                        ).toLocaleString()}
                                        <span className="ml-0.5 text-base font-extrabold sm:text-lg">
                                          원
                                        </span>
                                      </p>
                                      <p className="mt-1.5 inline-flex rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-blue-800 shadow-sm">
                                        5,000원 할인 · 10월 15일까지
                                      </p>
                                      <p className="mt-2 text-[11px] leading-5 text-gray-600">
                                        ※ 다른 할인·쿠폰과 중복 적용 불가
                                      </p>
                                    </div>
                                  ) : (isDecOrJanAdvanceOpen(classItem) ||
                                      hasDecOrJanOpenDiscount(classItem)) &&
                                    !isFishtankEntry ? (
                                    <div className="mt-3">
                                      <p className="text-[11px] font-bold text-gray-500">
                                        특강료 (3시간)
                                      </p>
                                      <p className="mt-0.5 text-xs text-gray-500 line-through decoration-gray-400">
                                        {classItem.specialClass.price.toLocaleString()}원
                                      </p>
                                      <p className="mt-2 text-[11px] font-bold tracking-wide text-blue-700">
                                        {hasDecOrJanOpenDiscount(classItem)
                                          ? "할인 결제 금액"
                                          : "나중에 결제 금액"}
                                      </p>
                                      <p className="mt-0.5 text-2xl font-extrabold leading-tight tracking-tight text-blue-800 sm:text-[1.75rem]">
                                        {(
                                          classItem.specialClass.price -
                                          DECEMBER_BENEFIT_AMOUNT
                                        ).toLocaleString()}
                                        <span className="ml-0.5 text-base font-extrabold sm:text-lg">
                                          원
                                        </span>
                                      </p>
                                      <p className="mt-1.5 inline-flex rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-blue-800 shadow-sm">
                                        {hasDecOrJanOpenDiscount(classItem)
                                          ? `5,000원 할인 · ${getAdvanceDiscountUntilHint(classItem)}`
                                          : "5,000원 할인 혜택 · 사전등록"}
                                      </p>
                                      <p className="mt-2 text-[11px] leading-5 text-gray-600">
                                        {hasDecOrJanOpenDiscount(classItem)
                                          ? `지금 신청·결제 가능 · ${getAdvanceDiscountUntilHint(classItem)}`
                                          : `지금 결제 없이 등록 · ${getAdvanceDiscountUntilHint(classItem)}`}
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="mt-3">
                                      <p className="text-xs font-bold text-gray-500">특강료</p>
                                      <p className="text-2xl font-extrabold text-blue-800">
                                        {classItem.specialClass.price.toLocaleString()}원
                                      </p>
                                      <p className="mt-1 text-xs leading-5 text-gray-600">
                                        동반 할인도 5,000원 · 두 할인은 중복 불가
                                      </p>
                                    </div>
                                  )}
                                </div>
                                <p className="break-keep text-sm font-semibold leading-6 text-blue-900">
                                  {classItem.specialClass.detail}
                                </p>
                                <div className="space-y-2">
                                  {classItem.specialClass.classes.map((option) => (
                                    <div key={option.key} className="rounded-lg border border-blue-100 px-3 py-2.5">
                                      <p className="text-sm font-bold text-gray-950">
                                        {(option.icon || INTENSIVE_STROKE_ICON[option.key] || "") + " "}
                                        {option.name}
                                      </p>
                                      <p className="mt-0.5 break-keep text-xs leading-5 text-gray-600">
                                        {CLASS_TYPE_HINT.intensive}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                                <div className="space-y-1 text-sm leading-6 text-gray-700">
                                  <p>{classItem.specialClass.summary}</p>
                                </div>
                                {classItem.addonSpecialClass?.specialType ===
                                "training-2h" ? (
                                  <div className="space-y-2">
                                    <TrainingSpecialBlock
                                      offer={classItem.addonSpecialClass}
                                      advanceReservation={isDecOrJanAdvanceOpen(
                                        classItem,
                                      )}
                                      openDiscount={hasDecOrJanOpenDiscount(
                                        classItem,
                                      )}
                                      openDiscountUntil={getAdvanceDiscountUntilHint(
                                        classItem,
                                      )}
                                      badge={getAvailabilityBadge(
                                        getTrainingEnrollmentKey(classItem),
                                      )}
                                    />
                                  </div>
                                ) : null}
                              </div>
                            ) : (
                              <>
                            {hasNovemberOpenDiscount(classItem) &&
                              !isFishtankEntry && (
                              <div className="mb-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm leading-5 text-blue-950">
                                <span className="block text-xs font-bold text-blue-700">11월 특강 오픈</span>
                                <strong>오픈 혜택 5,000원 할인</strong>
                                <p className="mt-0.5 text-xs text-blue-800">10월 15일까지 · 지금 신청·결제 가능</p>
                              </div>
                            )}
                            {hasDecOrJanOpenDiscount(classItem) &&
                              !isFishtankEntry &&
                              !classItem.specialClass && (
                              <div className="mb-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm leading-5 text-blue-950">
                                <span className="block text-xs font-bold text-blue-700">
                                  {isJanuarySchedule(classItem)
                                    ? "1월 특강 오픈"
                                    : "12월 특강 오픈"}
                                </span>
                                <strong>오픈 혜택 5,000원 할인</strong>
                                <p className="mt-0.5 text-xs text-blue-800">
                                  {getAdvanceDiscountUntilHint(classItem)} ·
                                  지금 신청·결제 가능
                                </p>
                              </div>
                            )}
                            {(isJanuaryAdvanceReservationOpen(classItem) ||
                              (isDecemberAdvanceReservationOpen(classItem) &&
                                isDecemberSchedule(classItem))) &&
                              !isFishtankEntry &&
                              !classItem.specialClass && (
                              <div className="mb-3 rounded-xl border-2 border-blue-300 bg-gradient-to-br from-blue-50 to-sky-50 px-3.5 py-3 text-sm leading-5 text-blue-950 shadow-sm">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 rounded-md bg-red-500 px-2 py-1 text-[11px] font-extrabold tracking-wide text-white shadow-sm">
                                    <BadgePercent
                                      className="h-3.5 w-3.5"
                                      aria-hidden
                                    />
                                    5,000원 할인
                                  </span>
                                  <span className="text-xs font-bold text-blue-800">
                                    사전등록 혜택
                                  </span>
                                </div>
                                <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="text-xs text-gray-500 line-through">
                                    80,000원
                                  </span>
                                  <span className="text-xl font-extrabold tracking-tight text-blue-800">
                                    75,000원
                                  </span>
                                  {getDiagnosisOfferingForClass(classItem.id) ? (
                                    <span className="text-[11px] font-bold text-blue-700">
                                      · 진단 35,000원
                                    </span>
                                  ) : null}
                                </div>
                                <p className="mt-1.5 text-xs font-semibold text-blue-800">
                                  지금 결제하지 않아요
                                </p>
                              </div>
                            )}
                            <div className="bg-blue-50 rounded-lg p-4 mb-4 border border-blue-100">
                              <div className="flex items-center gap-2 mb-1">
                                <Calendar className="h-5 w-5 text-blue-600" />
                                <span className="font-bold text-base sm:text-lg text-blue-900">
                                  {classItem.date}
                                </span>
                              </div>
                              <p className="ml-7 text-sm sm:text-[15px] font-semibold leading-6 text-blue-700">
                                수영 특강 일정
                              </p>
                              <p className="ml-7 mt-0.5 break-keep text-xs leading-5 text-blue-800/80">
                                {CLASS_TYPE_HINT.special}
                              </p>
                              <div className="ml-0 mt-2 space-y-1.5 sm:ml-7">
                                {classItem.scheduleSummaryLines.map((line) => (
                                  <p
                                    key={line}
                                    className="rounded-md bg-white/80 px-2.5 py-1.5 text-[13px] font-semibold leading-5 text-blue-800 sm:text-sm"
                                  >
                                    {line}
                                  </p>
                                ))}
                              </div>
                            </div>
                            {classItem.addonSpecialClass?.specialType ===
                            "start-turn-2h" ? (
                              <div className="mb-4 space-y-2">
                                <StartTurnSpecialBlock
                                  offer={classItem.addonSpecialClass}
                                  openDiscount={
                                    hasNovemberOpenDiscount(classItem) ||
                                    hasDecOrJanOpenDiscount(classItem)
                                  }
                                  openDiscountFromList={hasDecOrJanOpenDiscount(classItem)}
                                  openDiscountUntil={
                                    hasDecOrJanOpenDiscount(classItem)
                                      ? getAdvanceDiscountUntilHint(classItem)
                                      : "10월 15일까지"
                                  }
                                  advanceReservation={isDecOrJanAdvanceOpen(classItem)}
                                  badge={getAvailabilityBadge(
                                    getStartTurnEnrollmentKey(classItem),
                                  )}
                                />
                              </div>
                            ) : null}
                            {classItem.addonSpecialClass?.specialType ===
                            "training-2h" ? (
                              <div className="mb-4 space-y-2">
                                <TrainingSpecialBlock
                                  offer={classItem.addonSpecialClass}
                                  advanceReservation={isDecOrJanAdvanceOpen(
                                    classItem,
                                  )}
                                  openDiscount={hasDecOrJanOpenDiscount(
                                    classItem,
                                  )}
                                  openDiscountUntil={getAdvanceDiscountUntilHint(
                                    classItem,
                                  )}
                                  badge={getAvailabilityBadge(
                                    getTrainingEnrollmentKey(classItem),
                                  )}
                                />
                              </div>
                            ) : null}
                            {classItem.diagnosisStation ? (
                              <div className="mb-4">
                                <DiagnosisStationBlock
                                  station={classItem.diagnosisStation}
                                  badge={getAvailabilityBadge(
                                    makeDiagnosisEnrollmentKey(
                                      classItem.id,
                                      DIAGNOSIS_STATION_SESSION,
                                    ),
                                  )}
                                />
                              </div>
                            ) : null}
                              </>
                            )}

                            <div className="space-y-3">
                              <div className="flex items-start gap-4">
                                <span className="text-sm sm:text-[15px] font-bold text-gray-900 min-w-[45px]">
                                  수영장
                                </span>
                                <span className="text-sm sm:text-[15px] text-gray-600 leading-6">
                                  {classItem.venue}
                                </span>
                              </div>
                              <div className="flex items-start gap-4">
                                <span className="text-sm sm:text-[15px] font-bold text-gray-900 min-w-[45px]">
                                  주소
                                </span>
                                <span className="text-sm sm:text-[15px] text-gray-600 leading-6">
                                  {classItem.address}
                                </span>
                              </div>
                              {classItem.parking && (
                                <div className="flex items-start gap-4">
                                  <span className="text-sm sm:text-[15px] font-bold text-gray-900 min-w-[45px]">
                                    주차
                                  </span>
                                  <span className="text-sm sm:text-[15px] text-gray-600 leading-6">
                                    {classItem.parking}
                                  </span>
                                </div>
                              )}
                              <div className="flex items-start gap-2 pt-2">
                                <Clock
                                  className={`mt-1 h-4 w-4 shrink-0 ${
                                    isAdvanceCard && !isFishtankEntry
                                      ? "text-blue-700"
                                      : "text-green-600"
                                  }`}
                                />
                                <span
                                  className={`break-keep text-sm font-bold leading-6 sm:text-[15px] ${
                                    isAdvanceCard && !isFishtankEntry
                                      ? "text-blue-800"
                                      : "text-green-600"
                                  }`}
                                >
                                  {isJanuaryCard &&
                                  !isFishtankEntry &&
                                  isJanuaryAdvanceReservationOpen(classItem)
                                    ? "사전등록 · 지금 결제 없음 · 5,000원 할인"
                                    : isJanuaryCard &&
                                        !isFishtankEntry &&
                                        hasJanuaryOpenDiscount(classItem)
                                      ? "신청·결제 가능 · 5,000원 할인"
                                      : isDecemberCard &&
                                          !isFishtankEntry &&
                                          isDecOrJanAdvanceOpen(classItem)
                                        ? "사전예약 · 지금 결제 없음 · 5,000원 할인"
                                        : isDecemberCard &&
                                            !isFishtankEntry &&
                                            hasDecOrJanOpenDiscount(classItem)
                                          ? "신청·결제 가능 · 5,000원 할인"
                                          : isNovemberCard &&
                                              !isFishtankEntry &&
                                              isNovemberAdvanceReservationOpen(
                                                classItem,
                                              )
                                            ? "우선예약 접수 중 · 지금 결제하지 않아요"
                                            : isNovemberCard &&
                                                !isFishtankEntry &&
                                                hasNovemberOpenDiscount(
                                                  classItem,
                                                )
                                              ? "신청·결제 가능 · 오픈 혜택 5,000원 할인 (10/15까지)"
                                              : "예약 가능 · 코치 1명 당 최대 7명 소수 정예 클래스"}
                                </span>
                              </div>
                              {isFishtankEntry && !classItem.specialClass ? (
                                <div className="mt-4 grid gap-2">
                                  <Button
                                    type="button"
                                    size="lg"
                                    className="w-full text-sm sm:text-base font-bold"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      openScheduleRegistration(
                                        classItem,
                                        false,
                                      );
                                    }}
                                  >
                                    교정 특강 예약하기
                                  </Button>
                                  {classItem.addonSpecialClass?.specialType ===
                                  "training-2h" ? (
                                    <Button
                                      type="button"
                                      size="lg"
                                      variant="outline"
                                      className="w-full text-sm sm:text-base font-bold"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        openScheduleRegistration(
                                          classItem,
                                          false,
                                        );
                                      }}
                                    >
                                      훈련반 예약하기
                                    </Button>
                                  ) : null}
                                </div>
                              ) : null}
                              {isFishtankEntry && classItem.specialClass ? (
                                <div className="mt-4">
                                  <Button
                                    type="button"
                                    size="lg"
                                    className="w-full text-sm font-bold sm:text-base"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      console.log("[3시간집중] fishtank에서 11/29 신청 열기");
                                      openScheduleRegistration(classItem, false);
                                    }}
                                  >
                                    장거리 집중반 신청하기
                                  </Button>
                                </div>
                              ) : null}
                            </div>
                          </CardContent>
                        </Card>
                          </div>
                        );
                      });
                        })()
                      )}
                    </div>
                  </div>
                </div>
                
                {/* 확정 일정 카드 아래 · 자리 확보 CTA 직전 — 전국투어 안내 */}
                {!showRegistrationForm && (
                  <div className="mt-4">
                    <SwimitTourPromo />
                  </div>
                )}

                {!showRegistrationForm && (
                <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 p-4 sm:p-5">
                  <p className="text-base sm:text-lg font-bold text-gray-900 mb-2">
                    {isFishtankEntry
                      ? "📌 일정을 고르셨다면, 교정 특강 또는 훈련반을 신청하세요"
                      : "가까운 지역 특강 일정을 확인하고, 내 수영의 문제를 찾아보세요."}
                  </p>
                  <div className="mt-3">
                    <Button
                      onClick={() => {
                        console.log("[CTA] 일정 안내 아래 자리 선점 CTA 클릭", {
                          isFishtankEntry,
                        });
                        handleScheduleRegistration();
                      }}
                      disabled={!selectedScheduleClass}
                      className="w-full py-3 sm:py-4 text-base sm:text-lg font-semibold leading-tight disabled:cursor-not-allowed disabled:opacity-60"
                      size="lg"
                    >
                      {scheduleApplyButtonText}
                    </Button>
                    {!selectedScheduleClass && (
                      <p className="mt-2 text-center text-xs sm:text-sm text-orange-700">
                        위 일정 카드 중 신청할 특강을 먼저 선택해 주세요.
                      </p>
                    )}
                    {isFishtankEntry && selectedScheduleClass ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-2 w-full font-bold"
                        onClick={() =>
                          openScheduleRegistration(selectedScheduleClass, false)
                        }
                      >
                        수영 특강 예약하기
                      </Button>
                    ) : null}
                  </div>
                  <div className="mt-3 space-y-1 text-xs sm:text-sm text-gray-700 leading-5">
                    <p>※ 소수 정예 운영 / 모집 인원 도달 시 예약대기 전환</p>
                    <p>※ 신청 후 상세 위치 안내됩니다</p>
                  </div>
                </div>
                )}
              </section>

              {isFishtankEntry && !showRegistrationForm ? (
                <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur safe-area-pb">
                  <div className="mx-auto max-w-4xl">
                    <Button
                      size="lg"
                      className="h-12 w-full text-base font-extrabold"
                      onClick={() => {
                        console.log("[CTA] fishtank 하단 고정 버튼 클릭");
                        if (selectedScheduleClass) {
                          openScheduleRegistration(
                            selectedScheduleClass,
                            false,
                          );
                        } else {
                          scrollToScheduleSection("fishtank-fixed-bottom");
                        }
                      }}
                    >
                      특강·훈련반 신청하기
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Action Button (hidden when showRegistrationForm is true) */}
              {/* Warning Section */}
              <Alert className="order-6 w-full mt-6 bg-red-50 border-red-200 shadow-sm">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                <AlertDescription className="ml-2">
                  <h3 className="font-bold text-red-900 mb-2.5 text-base sm:text-lg">
                    ⚠️ 주의사항
                  </h3>
                  <ul className="space-y-2.5 text-sm sm:text-[15px] text-gray-700 leading-6">
                    <li>• 본 특강은 마법이 아닌 '정확한 기술'을 전수합니다.</li>
                    <li>
                      단 한 번으로 국가대표가 될 수는 없지만, 무엇이 문제인지
                      확실히 깨닫고 교정할 수 있는 '방향키'를 쥐여드립니다.
                    </li>
                    <li>
                      • 디테일한 교정을 위해 평소 운동량보다 대기 시간이 있을 수
                      있습니다.
                    </li>
                    <li>• 만 19세 미만은 참여가 제한됩니다.</li>
                  </ul>
                </AlertDescription>
              </Alert>
              {/* Refund Policy Section */}
              <Alert className="order-7 w-full mt-6 bg-yellow-50 border-yellow-200 shadow-sm">
                <HelpCircle className="h-4 w-4 text-yellow-600" />
                <AlertDescription className="ml-2">
                  <h3 className="font-bold text-yellow-900 mb-2 text-base sm:text-lg">
                    💬 특강 관련 문의
                  </h3>
                  <p className="text-sm sm:text-[15px] text-gray-700 mb-3 leading-6">
                    특강에 대해 궁금한 점이 있으신가요? 카카오톡으로 편하게
                    문의해주세요!
                  </p>
                  <Button
                    size="sm"
                    className="w-full sm:w-auto bg-yellow-500 hover:bg-yellow-600 text-white font-semibold"
                    onClick={() =>
                      window.open("https://pf.kakao.com/_dXUgn/chat", "_blank")
                    }
                  >
                    ☎️ 카카오톡 문의하기
                  </Button>
                </AlertDescription>
              </Alert>
            </div>
          </>
        )}

        {showRegistrationForm && (
          <section
            ref={applicationSectionRef}
            className="order-3 w-full mt-6 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-50 p-4 shadow-sm sm:p-6"
          >
            <div className="relative">
              <button
                type="button"
                onClick={handleBackToSchedule}
                className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-gray-600 shadow hover:bg-white hover:text-gray-900"
                aria-label="신청 영역 닫기"
              >
                <X className="h-5 w-5" />
              </button>

              {selectedScheduleClass && (
                <div className="mb-4 pr-10 text-sm leading-6 text-gray-800">
                  <p className="font-semibold text-gray-900">
                    <span className="text-primary">선택한 일정</span>
                    <span className="mx-1.5 text-gray-300">·</span>
                    {selectedScheduleClass.locationCode}{" "}
                    {selectedScheduleClass.date}
                  </p>
                  {(selectedTimeSlot?.productName || selectedProductType) && (
                    <p className="mt-0.5 text-gray-600">
                      {selectedTimeSlot?.productName ||
                        PRODUCT_CATALOG[selectedProductType!].name}
                      {selectedTimeSlot?.time
                        ? ` · ${selectedTimeSlot.time}`
                        : selectedProductType === "diagnosis" &&
                            selectedScheduleClass
                          ? ` · ${getDualDiagnosisSchedule(selectedScheduleClass.id).timeLabel}`
                          : selectedProductType
                            ? ` · ${PRODUCT_CATALOG[selectedProductType].timeLabel}`
                            : ""}
                      {!isAdvanceNoPayReservation && selectedTimeSlot?.price
                        ? ` · ₩${(selectedTimeSlot.price - openDiscount).toLocaleString()}`
                        : ""}
                    </p>
                  )}
                </div>
              )}
              {isLaunchSpecialSelection && step !== 4 ? (
                <div className="mb-4 rounded-xl border border-blue-200 bg-white p-4 pr-12 shadow-sm">
                  <p className="text-xs font-bold tracking-wide text-blue-700">
                    ✨ 10/18 목동 NEW CLASS
                  </p>
                  <p className="mt-1 text-lg font-bold text-gray-950">런칭 특가</p>
                  <p className="mt-2 text-sm font-semibold text-gray-800">
                    선택한 클래스:{" "}
                    {selectedScheduleClass!.specialClass!.classes.find(
                      (option) =>
                        selectedTimeSlot?.title === option.name ||
                        selectedTimeSlot?.title === option.key ||
                        selectedTimeSlot?.name?.includes(`특강 ${option.key}`),
                    )?.name ?? "클래스를 선택해 주세요"}
                  </p>
                  {selectedScheduleClass!.specialClass!.classes.find(
                    (option) =>
                      selectedTimeSlot?.title === option.name ||
                      selectedTimeSlot?.title === option.key ||
                      selectedTimeSlot?.name?.includes(`특강 ${option.key}`),
                  ) ? (
                    <p className="mt-1 text-xs leading-5 text-gray-600">
                      {
                        selectedScheduleClass!.specialClass!.classes.find(
                          (option) =>
                            selectedTimeSlot?.title === option.name ||
                            selectedTimeSlot?.title === option.key ||
                            selectedTimeSlot?.name?.includes(
                              `특강 ${option.key}`,
                            ),
                        )?.short
                      }
                    </p>
                  ) : null}
                  <p className="mt-2 text-sm text-gray-700">
                    시간: {selectedScheduleClass!.specialClass!.timeLabel}
                  </p>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm text-gray-400 line-through">
                      {(selectedScheduleClass!.specialClass!.originalPrice ?? 80000).toLocaleString()}원
                    </span>
                    <span className="text-2xl font-extrabold text-blue-800">
                      {selectedScheduleClass!.specialClass!.price.toLocaleString()}원
                    </span>
                  </p>
                  <p className="mt-1 text-xs leading-5 text-gray-500">
                    10월 18일 목동 신규 클래스 런칭 특가입니다. 다른 할인·쿠폰과
                    중복 적용되지 않습니다.
                  </p>
                </div>
              ) : null}
              {selectedScheduleClass?.specialClass?.specialType === "intensive-3h" &&
              step !== 4 ? (
                <div className="mb-4 rounded-xl border border-blue-200 bg-white p-4 pr-12 shadow-sm">
                  <p className="text-xs font-bold tracking-wide text-blue-700">
                    🔥 {selectedScheduleClass.month}/{selectedScheduleClass.dateNum}{" "}
                    동탄 장거리 집중
                  </p>
                  <p className="mt-1 text-lg font-bold text-gray-950">
                    영법별 장거리 집중 특강
                  </p>
                  <p className="mt-2 text-sm font-semibold text-gray-800">
                    선택한 클래스:{" "}
                    {selectedScheduleClass.specialClass.classes.find(
                      (option) =>
                        selectedTimeSlot?.title === option.name ||
                        selectedTimeSlot?.title === option.key,
                    )?.name ?? "영법을 선택해 주세요"}
                  </p>
                  <p className="text-sm text-gray-700">시간: {selectedScheduleClass.specialClass.timeLabel}</p>
                  {novemberDiscount > 0 ? (
                    <div className="mt-2">
                      <p className="text-xs text-gray-500">가격</p>
                      <p className="mt-0.5 text-xs text-gray-500 line-through decoration-gray-400">
                        {selectedScheduleClass.specialClass.price.toLocaleString()}원
                      </p>
                      <p className="mt-2 text-[11px] font-bold tracking-wide text-blue-700">
                        오픈 혜택 적용 시
                      </p>
                      <p className="mt-0.5 text-2xl font-extrabold leading-tight tracking-tight text-blue-800">
                        {(
                          selectedScheduleClass.specialClass.price -
                          novemberDiscount
                        ).toLocaleString()}
                        <span className="ml-0.5 text-base font-extrabold">원</span>
                      </p>
                      <p className="mt-1.5 inline-flex rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                        5,000원 할인 · 10월 15일까지
                      </p>
                      <p className="mt-2 text-[11px] leading-5 text-gray-500">
                        ※ 다른 할인·쿠폰과 중복 적용 불가
                      </p>
                    </div>
                  ) : decemberDiscount > 0 ? (
                    <div className="mt-2">
                      <p className="text-xs text-gray-500">가격</p>
                      <p className="mt-0.5 text-xs text-gray-500 line-through decoration-gray-400">
                        {selectedScheduleClass.specialClass.price.toLocaleString()}원
                      </p>
                      <p className="mt-2 text-[11px] font-bold tracking-wide text-blue-700">
                        할인 결제 금액
                      </p>
                      <p className="mt-0.5 text-2xl font-extrabold leading-tight tracking-tight text-blue-800">
                        {(
                          selectedScheduleClass.specialClass.price -
                          decemberDiscount
                        ).toLocaleString()}
                        <span className="ml-0.5 text-base font-extrabold">원</span>
                      </p>
                      <p className="mt-1.5 inline-flex rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                        5,000원 할인 · 11월 15일까지
                      </p>
                    </div>
                  ) : (
                    <div className="mt-2">
                      <p className="text-sm text-gray-500">가격</p>
                      <p className="text-2xl font-extrabold text-blue-800">
                        {selectedScheduleClass.specialClass.price.toLocaleString()}원
                      </p>
                      <p className="mt-1 text-xs leading-5 text-gray-500">
                        동반 할인도 5,000원입니다. 두 할인은 중복되지 않습니다.
                      </p>
                    </div>
                  )}
                </div>
              ) : null}
            <div className="mb-6 grid grid-cols-3 gap-2 sm:mb-8 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-4">
              {/* Step 1 */}
              <div className="flex flex-col items-center gap-1 sm:flex-row sm:gap-0">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                    step > 1
                      ? "bg-green-500 text-white"
                      : step === 1
                        ? "bg-primary text-white"
                        : "bg-gray-300 text-gray-600"
                  }`}
                >
                  {step > 1 ? "✓" : "1"}
                </div>
                <span className="text-xs font-medium sm:ml-2 sm:text-sm">일정 선택</span>
              </div>

              <div className="hidden h-0.5 w-12 bg-gray-300 sm:block" />

              {/* Step 2 */}
              <div className="flex flex-col items-center gap-1 sm:flex-row sm:gap-0">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                    step > 3
                      ? "bg-green-500 text-white"
                      : step === 2 || step === 3
                        ? "bg-primary text-white"
                        : "bg-gray-300 text-gray-600"
                  }`}
                >
                  {step > 3 ? "✓" : "2"}
                </div>
                <span className="text-xs font-medium sm:ml-2 sm:text-sm">{isAdvanceNoPayReservation ? "사전예약" : "신청/결제"}</span>
              </div>

              <div className="hidden h-0.5 w-12 bg-gray-300 sm:block" />

              {/* Step 3 */}
              <div className="flex flex-col items-center gap-1 sm:flex-row sm:gap-0">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                    step === 4
                        ? "bg-primary text-white"
                        : "bg-gray-300 text-gray-600"
                  }`}
                >
                  {step === 4 ? "✓" : "3"}
                </div>
                <span className="text-xs font-medium sm:ml-2 sm:text-sm">완료</span>
              </div>
            </div>

            {step === 2 ? (
              <>
                {/* Step 2: Registration Form */}
                <div className="mb-6">
                  <h1 className="text-2xl font-bold text-center flex items-center justify-center gap-2">
                    <div className="bg-primary/10 p-2 rounded">
                      <svg
                        className="h-6 w-6 text-primary"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                    </div>
                    개인정보 입력
                  </h1>
                </div>

                <div className="mb-4 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900 sm:text-[15px]">
                  <p>{isAdvanceNoPayReservation ? "지금은 결제하지 않습니다. 이름과 연락처만 입력해 사전예약에 등록해 주세요." : "선택하신 클래스는 결제 완료 순으로 자리가 확정됩니다."}</p>
                  <p>
                    {isAdvanceNoPayReservation ? "사전예약 결제 기간에 결제를 완료하면 예약이 확정됩니다." : "아래에 이름과 연락처를 입력하시면 결제 단계로 이동합니다."}
                  </p>
                </div>

                {/* Registration Form */}
                <Card>
                  <CardContent className="space-y-6 p-4 sm:p-6">
                    {/* Name Field */}
                    <div className="space-y-2">
                      <Label
                        htmlFor="name"
                        className="text-sm font-semibold flex items-center gap-1"
                      >
                        <User className="h-4 w-4" />
                        이름 <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="name"
                        placeholder="실명을 입력해주세요 (한글만 가능)"
                        value={formData.name}
                        onChange={(e) =>
                          setFormData({ ...formData, name: e.target.value })
                        }
                      />
                    </div>

                    {/* Phone Field */}
                    <div className="space-y-2">
                      <Label
                        htmlFor="phone"
                        className="text-sm font-semibold flex items-center gap-1"
                      >
                        <Phone className="h-4 w-4" />
                        전화번호 <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="phone"
                        placeholder="010-1234-5678"
                        value={formData.phone}
                        onChange={(e) => {
                          const formatted = formatPhoneNumber(e.target.value);
                          setFormData({ ...formData, phone: formatted });
                          console.log(
                            `[v0] 전화번호 입력: ${e.target.value} -> ${formatted}`,
                          );
                        }}
                      />
                    </div>

                    {/* Gender Field */}
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold flex items-center gap-1">
                        <User className="h-4 w-4" />
                        성별
                      </Label>
                      <RadioGroup
                        value={formData.gender}
                        onValueChange={(value) =>
                          setFormData({ ...formData, gender: value })
                        }
                        className="flex gap-6"
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="male" id="male" />
                          <Label
                            htmlFor="male"
                            className="font-normal cursor-pointer"
                          >
                            남성
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="female" id="female" />
                          <Label
                            htmlFor="female"
                            className="font-normal cursor-pointer"
                          >
                            여성
                          </Label>
                        </div>
                      </RadioGroup>
                    </div>

                    {/* Location Field */}
                    <div className="space-y-2">
                      <Label
                        htmlFor="location"
                        className="text-sm font-semibold flex items-center gap-1"
                      >
                        <MapPinned className="h-4 w-4" />
                        거주지역
                      </Label>
                      <Input
                        id="location"
                        placeholder="예시: 서울 강남구 / 부산 해운대구"
                        value={formData.location}
                        onChange={(e) =>
                          setFormData({ ...formData, location: e.target.value })
                        }
                      />
                    </div>

                    {/* Email Field */}
                    <div className="space-y-2">
                      <Label
                        htmlFor="email"
                        className="text-sm font-semibold flex items-center gap-1"
                      >
                        <Mail className="h-4 w-4" />
                        이메일 (특강/수영 제품 소식을 제공합니다)
                      </Label>
                      <Input
                        id="email"
                        type="email"
                        placeholder="예시: swimit@example.com"
                        value={formData.email}
                        onChange={(e) => {
                          console.log("[v0] 이메일 입력:", e.target.value);
                          setFormData({ ...formData, email: e.target.value });
                        }}
                      />
                    </div>

                    {/* Swimming Experience Survey */}
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold flex items-center gap-1">
                        수영을 배우신 지 얼마나 되셨나요?{" "}
                        <span className="text-red-500">*</span>
                      </Label>
                      <RadioGroup
                        value={formData.swimmingExperience}
                        onValueChange={(value) => {
                          console.log("[설문] 수영 경력 선택:", value);
                          setFormData({
                            ...formData,
                            swimmingExperience: value,
                          });
                        }}
                        className="space-y-2"
                      >
                        {["3개월 미만", "6개월~1년", "1년~3년", "3년 이상"].map(
                          (option) => (
                            <div
                              key={option}
                              className="flex items-center space-x-2"
                            >
                              <RadioGroupItem
                                value={option}
                                id={`exp-${option}`}
                              />
                              <Label
                                htmlFor={`exp-${option}`}
                                className="font-normal cursor-pointer"
                              >
                                {option}
                              </Label>
                            </div>
                          ),
                        )}
                      </RadioGroup>
                    </div>

                    {/* Pain Area Survey — 진단 프로그램에서는 생략 */}
                    {selectedProductType !== "diagnosis" && (
                      <div className="space-y-2">
                        <Label className="text-sm font-semibold flex items-center gap-1">
                          수영 후 통증이 느껴지거나 불편한 부위가 있나요? (중복
                          선택 가능)
                        </Label>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          {["어깨", "허리", "무릎", "목", "없음"].map((area) => {
                            const checked = formData.painAreas.includes(area);
                            return (
                              <label
                                key={area}
                                className="flex items-center gap-2 rounded-md border border-gray-200 px-3 py-2 cursor-pointer hover:border-primary/60"
                              >
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={() => togglePainArea(area)}
                                />
                                <span>{area}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 해결 목표 — 진단 프로그램에서는 생략 */}
                    {selectedProductType !== "diagnosis" && (
                      <div className="space-y-2">
                        <Label className="text-sm font-semibold flex items-center gap-1">
                          <MessageSquare className="h-4 w-4" />
                          특강에서 가장 해결하고 싶은 문제 한가지
                        </Label>
                        <p className="text-xs leading-5 text-gray-500">
                          (먼저 한가지 문제 위주로 집중 교정 합니다. 이후 2차
                          디테일 교정 진행)
                        </p>
                        <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                          {FOCUS_GOAL_OPTIONS.map((goal) => {
                            const checked = focusGoals.includes(goal);
                            return (
                              <label
                                key={goal}
                                className="flex cursor-pointer items-start gap-2 rounded-md border border-gray-200 px-3 py-2 hover:border-primary/60"
                              >
                                <Checkbox
                                  className="mt-0.5"
                                  checked={checked}
                                  onCheckedChange={() => toggleFocusGoal(goal)}
                                />
                                <span className="break-keep leading-5">
                                  {goal === FOCUS_GOAL_OTHER
                                    ? "기타"
                                    : goal}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                        {focusGoals.includes(FOCUS_GOAL_OTHER) ? (
                          <Input
                            id="focus-goal-other"
                            placeholder="기타 내용을 적어 주세요"
                            value={focusGoalOther}
                            onChange={(e) => {
                              const value = e.target.value;
                              setFocusGoalOther(value);
                              syncFocusGoalMessage(focusGoals, value);
                            }}
                            className="mt-1"
                          />
                        ) : null}
                      </div>
                    )}

                    {/* Required Agreements */}
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 space-y-3">
                      <div className="flex items-center gap-2 mb-3">
                        <AlertTriangle className="h-5 w-5 text-yellow-600" />
                        <h4 className="font-semibold">필수 동의 사항</h4>
                      </div>

                      <div className="space-y-4">
                        {/* Agree All */}
                        <div className="flex items-start gap-2 pb-3 border-b border-yellow-200">
                          <Checkbox
                            id="agree-all"
                            checked={agreeAll}
                            onCheckedChange={(checked) =>
                              handleAgreeAll(checked as boolean)
                            }
                            className="mt-0.5 size-5 border-2 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary shadow-md hover:border-primary transition-all"
                          />
                          <Label
                            htmlFor="agree-all"
                            className="text-sm font-medium cursor-pointer leading-relaxed"
                          >
                            전체 동의
                          </Label>
                        </div>

                        {/* Individual Consents */}
                        <div className="space-y-4">
                          {/* 1. 개인정보 수집 및 이용 동의 */}
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 flex items-start gap-2">
                                <Checkbox
                                  id="agree-1"
                                  checked={agree1}
                                  onCheckedChange={(checked) =>
                                    setAgree1(checked as boolean)
                                  }
                                  className="mt-0.5 size-5 border-2 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary shadow-md hover:border-primary transition-all"
                                />
                                <Label
                                  htmlFor="agree-1"
                                  className="cursor-pointer text-sm leading-relaxed"
                                >
                                  <span className="text-red-500 font-semibold">
                                    [필수]
                                  </span>{" "}
                                  개인정보 수집 및 이용 동의
                                </Label>
                              </div>
                              <Button
                                variant="link"
                                size="sm"
                                className="h-auto p-0 text-xs text-primary hover:no-underline"
                                onClick={() => setShowPrivacyModal(true)}
                              >
                                보기
                              </Button>
                            </div>
                            <p className="text-xs text-gray-500 ml-6 leading-relaxed">
                              수업 관리 목적 외 다른 용도로 사용되지 않으며,
                              개인정보보호법에 따라 안전하게 관리됩니다.
                            </p>
                          </div>

                          {/* 2. 서비스 이용약관 동의 */}
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 flex items-start gap-2">
                                <Checkbox
                                  id="agree-2"
                                  checked={agree2}
                                  onCheckedChange={(checked) =>
                                    setAgree2(checked as boolean)
                                  }
                                  className="mt-0.5 size-5 border-2 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary shadow-md hover:border-primary transition-all"
                                />
                                <Label
                                  htmlFor="agree-2"
                                  className="cursor-pointer text-sm leading-relaxed"
                                >
                                  <span className="text-red-500 font-semibold">
                                    [필수]
                                  </span>{" "}
                                  서비스 이용약관 동의
                                </Label>
                              </div>
                              <Button
                                variant="link"
                                size="sm"
                                className="h-auto p-0 text-xs text-primary hover:no-underline"
                                onClick={() => setShowTermsModal(true)}
                              >
                                보기
                              </Button>
                            </div>
                            <p className="text-xs text-gray-500 ml-6 leading-relaxed">
                              수업 관리 목적 외 서비스 이용약관 필수 가능 약관에
                              동의합니다.
                            </p>
                          </div>

                          {/* 3. 프로그램별 영상 촬영 동의 */}
                          <VideoConsentItem
                            id="agree-7"
                            kind={videoConsentKind}
                            checked={agree7}
                            onCheckedChange={setAgree7}
                            showSummary
                            onOpenDetail={() => {
                              console.log("[영상촬영동의] 보기 열림:", {
                                kind: videoConsentKind,
                                title: videoConsentCopy.itemTitle,
                              });
                              setShowVideoModal(true);
                            }}
                          />

                          {/* 4. 수영 활동 안전 및 면책 동의 */}
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 flex items-start gap-2">
                                <Checkbox
                                  id="agree-6"
                                  checked={agree6}
                                  onCheckedChange={(checked) =>
                                    setAgree6(checked as boolean)
                                  }
                                  className="mt-0.5 size-5 border-2 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary shadow-md hover:border-primary transition-all"
                                />
                                <Label
                                  htmlFor="agree-6"
                                  className="cursor-pointer text-sm leading-relaxed"
                                >
                                  <span className="text-red-500 font-semibold">
                                    [필수]
                                  </span>{" "}
                                  수영 활동 안전 및 면책 동의
                                </Label>
                              </div>
                              <Button
                                variant="link"
                                size="sm"
                                className="h-auto p-0 text-xs text-primary hover:no-underline"
                                onClick={() => setShowSafetyModal(true)}
                              >
                                보기
                              </Button>
                            </div>
                            <p className="text-xs text-gray-500 ml-6 leading-relaxed">
                              수영 활동 중 부주의 및 수영 사건을 대한 책임은
                              소지하지 않습니다.
                            </p>
                          </div>

                          {/* 5. 취소 및 환불약관 동의 */}
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 flex items-start gap-2">
                                <Checkbox
                                  id="agree-4"
                                  checked={agree4}
                                  onCheckedChange={(checked) =>
                                    setAgree4(checked as boolean)
                                  }
                                  className="mt-0.5 size-5 border-2 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary shadow-md hover:border-primary transition-all"
                                />
                                <Label
                                  htmlFor="agree-4"
                                  className="cursor-pointer text-sm leading-relaxed"
                                >
                                  <span className="text-red-500 font-semibold">
                                    [필수]
                                  </span>{" "}
                                  취소 및 환불약관 동의
                                </Label>
                              </div>
                              <Button
                                variant="link"
                                size="sm"
                                className="h-auto p-0 text-xs text-primary hover:no-underline"
                                onClick={() => setShowRefundModal(true)}
                              >
                                보기
                              </Button>
                            </div>
                            <p className="text-xs text-gray-500 ml-6 leading-relaxed">
                              환불 규정에 따라 수업 시작 전 취소 시 전액 환불,
                              이후 환불은 약관에 따릅니다.
                            </p>
                          </div>

                          {/* 6. 강의 취소 가능성 안내 */}
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 flex items-start gap-2">
                                <Checkbox
                                  id="agree-5"
                                  checked={agree5}
                                  onCheckedChange={(checked) =>
                                    setAgree5(checked as boolean)
                                  }
                                  className="mt-0.5 size-5 border-2 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary shadow-md hover:border-primary transition-all"
                                />
                                <Label
                                  htmlFor="agree-5"
                                  className="cursor-pointer text-sm leading-relaxed"
                                >
                                  <span className="text-red-500 font-semibold">
                                    [필수]
                                  </span>{" "}
                                  강의 취소 가능성 안내
                                </Label>
                              </div>
                              <Button
                                variant="link"
                                size="sm"
                                className="h-auto p-0 text-xs text-primary hover:no-underline"
                                onClick={() => setShowCancellationModal(true)}
                              >
                                보기
                              </Button>
                            </div>
                            <p className="text-xs text-gray-500 ml-6 leading-relaxed">
                              날씨, 수업장 사정 등에 따라 수업 취소 시 전액 환불
                              및 일정 변경 후 적용됩니다.
                            </p>
                          </div>

                          {/* 7. 강사 자격 기준정 안내 (removed as not in image) */}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Action Buttons */}
                <div className="flex gap-3 pt-6">
                  <Button
                    variant="outline"
                    className="flex-1 bg-transparent"
                    onClick={handleBackToSchedule}
                  >
                    ← 이전
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={async () => {
                      if (!agreeAll) {
                        console.log(
                          "[약관] 전체 동의 미체크 - 다음 단계 이동 차단",
                        );
                        toast({
                          title: "약관 동의 필요",
                          description:
                            "모든 약관에 동의해야 다음으로 진행할 수 있습니다.",
                          variant: "destructive",
                        });
                        return;
                      }
                      // Validate form data and all agreements
                      const isKorean = /^[가-힣]+$/.test(formData.name);
                      const isPhone010 = formData.phone.startsWith("010");

                      if (!isKorean) {
                        console.log(
                          "[v0] 유효성 검사 실패: 이름이 한글이 아님",
                          formData.name,
                        );
                        toast({
                          title: "입력 오류",
                          description: "이름은 한글로만 입력해주세요.",
                          variant: "destructive",
                        });
                        return;
                      }

                      if (!isPhone010) {
                        console.log(
                          "[v0] 유효성 검사 실패: 전화번호가 010으로 시작하지 않음",
                          formData.phone,
                        );
                        toast({
                          title: "입력 오류",
                          description: "전화번호는 010으로 시작해야 합니다.",
                          variant: "destructive",
                        });
                        return;
                      }

                      if (
                        formData.name &&
                        formData.phone &&
                        formData.swimmingExperience &&
                        agreeAll
                      ) {
                        if (!validateFocusGoalsForClass()) {
                          return;
                        }
                        // 개인정보 입력 단계: Notion 조회 후 있으면 재사용, 없으면 신규 생성
                        try {
                          setIsSubmitting(true);

                          const notionResult =
                            await findOrCreateApplicant(formData);
                          if (notionResult.success && notionResult.pageId) {
                            setApplicantPageId(notionResult.pageId);
                            if (notionResult.isNew) {
                              console.log(
                                "[개인정보] 신규 저장 성공:",
                                notionResult.pageId,
                              );
                            } else {
                              console.log(
                                "[개인정보] 기존 데이터 재사용:",
                                notionResult.pageId,
                              );
                            }
                            incrementFunnelCount(2, "클래스 신청하기 클릭");
                            markFunnelStep(2);
                            setStep(3);
                          } else {
                            console.error(
                              "[개인정보] 저장 실패:",
                              notionResult.error,
                            );
                            toast({
                              title: "저장 실패",
                              description:
                                notionResult.error ||
                                "개인정보 저장 중 오류가 발생했습니다.",
                              variant: "destructive",
                            });
                          }
                        } catch (error) {
                          console.error("[개인정보] 저장 중 오류 발생:", error);
                          toast({
                            title: "오류 발생",
                            description:
                              "개인정보 저장 중 예기치 않은 오류가 발생했습니다. 다시 시도해주세요.",
                            variant: "destructive",
                          });
                        } finally {
                          setIsSubmitting(false);
                        }
                      }
                    }}
                    disabled={
                      !formData.name ||
                      !formData.phone ||
                      !formData.swimmingExperience ||
                      !agreeAll ||
                      isSubmitting
                    }
                  >
                    {isSubmitting ? "저장 중..." : "클래스 신청하기 →"}
                  </Button>
                </div>
              </>
            ) : step === 3 ? (
              <>
                {/* Step 2: Combined Application and Payment */}
                <div className="mb-6">
                  <h1 className="text-2xl font-bold text-center flex items-center justify-center gap-2">
                    <div className="bg-primary/10 p-2 rounded">
                      <svg
                        className="h-6 w-6 text-primary"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <rect
                          x="3"
                          y="4"
                          width="18"
                          height="16"
                          rx="2"
                          strokeWidth="2"
                        />
                        <path d="M3 10h18" strokeWidth="2" />
                      </svg>
                    </div>
                    {isAdvanceNoPayReservation ? "사전예약" : "신청/결제"}
                  </h1>
                  <p className="mt-2 text-center text-sm text-gray-600">
                    {isAdvanceNoPayReservation ? "클래스를 선택하고 정보를 입력하면 사전예약에 등록됩니다. 지금 결제하지 않아요." : "클래스를 선택하고 정보를 입력한 뒤 결제까지 한 번에 진행합니다."}
                  </p>
                </div>

                {/* 클래스 선택 안내 */}
                <details className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <summary className="cursor-pointer text-base font-bold text-gray-900">
                    📋 어떤 반을 선택해야 할까요?
                    <span className="ml-2 text-xs font-medium text-gray-500">
                      자세히 보기
                    </span>
                  </summary>
                  <div className="mt-4 grid gap-3 text-sm">
                    {STROKE_ORDER.map((stroke) => {
                      const catalog = STROKE_CATALOG[stroke];
                      return (
                        <div
                          key={stroke}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                        >
                          <div className="font-bold text-gray-900">
                            {catalog.icon} {catalog.label}
                          </div>
                          <div className="mt-1 text-gray-600 leading-5">
                            {catalog.description}
                          </div>
                        </div>
                      );
                    })}
                    <p className="text-xs leading-5 text-gray-500">
                      신청 시에는 원하시는 영법만 선택해주세요.
                      <br />
                      세부 반과 레인은 당일 수영 실력과 목표를 확인한 뒤
                      배정될 수 있습니다.
                    </p>
                  </div>
                </details>

                <div className="space-y-6">
                  {regionError && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                      <p className="text-red-600 font-bold text-center">
                        지역을 선택해주세요
                      </p>
                    </div>
                  )}
                  <Card className="overflow-hidden border-0 shadow-md">
                    <div className="bg-[#2563EB] text-white px-4 py-4 md:py-4">
                      <div className="flex items-center gap-2 mb-1">
                        <Calendar className="h-6 w-6 md:h-5 md:w-5" />
                        <h4 className="font-bold text-xl md:text-lg">
                          {selectedProductType === "diagnosis"
                            ? "상품 확인"
                            : selectedProductType === "zero"
                              ? "영법 1개 선택"
                              : selectedClassDiagnosis
                                ? "클래스 선택"
                                : "영법 선택"}
                        </h4>
                      </div>
                      <p className="text-base md:text-sm text-blue-100 ml-8 md:ml-7">
                        {selectedProductType === "diagnosis"
                          ? (isAdvanceNoPayReservation ? "아래 정보를 입력하고 예약해 주세요." : "아래 정보를 입력하고 결제해 주세요.")
                          : selectedProductType === "zero"
                            ? "영법 1개를 선택해주세요."
                            : selectedClassDiagnosis
                              ? "원하는 프로그램 하나를 선택해주세요."
                              : "신청 시에는 원하시는 영법만 선택해주세요."}
                      </p>
                    </div>
                    <CardContent className="p-4 sm:p-5">
                      {(() => {
                        const isDongtanDual =
                          Number.isFinite(selectedClassIdNum) &&
                          isDongtanDualProductClass(selectedClassIdNum);

                        if (!selectedClass) {
                          return (
                            <div className="p-6 text-center text-sm text-gray-600 bg-white rounded-lg border border-dashed">
                              위에서 특강 일정을 먼저 선택하면 영법 선택이
                              표시됩니다.
                            </div>
                          );
                        }

                        // 동탄 8/23: 상품 선택 → 영법(제로 1개 / 진단 2개)
                        if (isDongtanDual) {
                          if (!selectedProductType) {
                            return (
                              <div className="space-y-4">
                                <div className="grid gap-3 sm:grid-cols-2">
                                  {(
                                    ["zero", "diagnosis"] as ProductType[]
                                  ).map((productType) => {
                                    const product =
                                      PRODUCT_CATALOG[productType];
                                    const diagnosisSchedule =
                                      productType === "diagnosis"
                                        ? getDualDiagnosisSchedule(
                                            selectedClassIdNum,
                                          )
                                        : null;
                                    const sessionLabel =
                                      diagnosisSchedule?.sessionLabel ?? "1부";
                                    const timeLabel =
                                      diagnosisSchedule?.timeLabel ??
                                      product.timeLabel;
                                    return (
                                      <button
                                        key={productType}
                                        type="button"
                                        onClick={() => {
                                          console.log(
                                            "[상품] 클래스 선택에서 상품 선택:",
                                            productType,
                                          );
                                          if (productType === "diagnosis") {
                                            applyDiagnosisProductSelection(
                                              selectedClassIdNum,
                                            );
                                          } else {
                                            console.log(
                                              "[상품] 신청폼에서 제로로 전환",
                                            );
                                            setSelectedProductType("zero");
                                            setSelectedTimeSlot(null);
                                            setDiagnosisStrokes([]);
                                          }
                                        }}
                                        className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-primary/50 hover:shadow-sm"
                                      >
                                        <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-bold text-white">
                                          {product.tag}
                                        </span>
                                        <p className="mt-2 text-base font-extrabold text-gray-950">
                                          {sessionLabel} {product.name}
                                        </p>
                                        <p className="mt-1 text-sm font-bold text-blue-800">
                                          {timeLabel}
                                        </p>
                                        <div className="mt-1">
                                          <ProductPriceLabel
                                          reservationOnly={
                                            (isNovemberAdvanceReservationOpen(selectedScheduleForPayment) &&
                                              product.name === PRODUCT_CATALOG.zero.name) ||
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                          }
                                          reservationBenefit={
                                            (hasNovemberOpenDiscount(selectedScheduleForPayment) &&
                                              product.name === PRODUCT_CATALOG.zero.name) ||
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                            hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                          }
                                          reservationOnlyTitle={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? "사전예약"
                                              : "우선예약"
                                          }
                                          reservationOnlyHint={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? getAdvanceDiscountUntilHint(selectedScheduleForPayment)
                                              : "10월 13일부터 정식 오픈·결제"
                                          }
                                          advanceListPrice={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? getDecemberListPrice({ schedule: selectedScheduleForPayment, productType: product.name === PRODUCT_CATALOG.diagnosis.name ? "diagnosis" : "zero" })
                                              : undefined
                                          }
                                            price={
                                              isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                              hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                                ? getDecemberListPrice({ schedule: selectedScheduleForPayment, productType: product.name === PRODUCT_CATALOG.diagnosis.name ? "diagnosis" : "zero" })
                                                : product.price
                                            }
                                            originalPrice={product.originalPrice}
                                            badge={product.priceBadge}
                                          />
                                        </div>
                                        <p className="mt-2 text-sm leading-5 text-gray-600">
                                          {product.description}
                                        </p>
                                        <ul className="mt-2 space-y-0.5 text-xs leading-5 text-gray-600">
                                          {product.includes.map((item) => (
                                            <li key={item}>· {item}</li>
                                          ))}
                                        </ul>
                                        {productType === "diagnosis" ? (
                                          <div className="mt-3">
                                            <DiagnosisCouponBanner />
                                          </div>
                                        ) : null}
                                      </button>
                                    );
                                  })}
                                </div>
                                <p className="text-xs leading-5 text-gray-600 sm:text-sm">
                                  진단은 어항샷 분석, 제로는 Before/After 수중
                                  촬영 교정입니다.
                                </p>
                              </div>
                            );
                          }

                          const product =
                            PRODUCT_CATALOG[selectedProductType];
                          const diagnosisSchedule =
                            selectedProductType === "diagnosis"
                              ? getDualDiagnosisSchedule(selectedClassIdNum)
                              : null;
                          const diagnosisKey =
                            getDongtanDiagnosisEnrollmentKey(
                              selectedClassIdNum,
                            );
                          const enrollmentKeyForBadge =
                            selectedProductType === "diagnosis"
                              ? diagnosisKey
                              : null;
                          const sharedBadge = enrollmentKeyForBadge
                            ? getAvailabilityBadge(enrollmentKeyForBadge)
                            : null;

                          return (
                            <div className="space-y-4">
                              <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-gray-700">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-bold text-white">
                                    {product.tag}
                                  </span>
                                  <span className="font-bold text-gray-900">
                                    {product.name}
                                  </span>
                                </div>
                                <p className="mt-1">
                                  {diagnosisSchedule?.timeLabel ??
                                    product.timeLabel}
                                  {selectedProductType === "zero"
                                    ? " · 영법 1개 집중 교정"
                                    : ""}
                                </p>
                                <div className="mt-1">
                                  <ProductPriceLabel
                                          reservationOnly={
                                            (isNovemberAdvanceReservationOpen(selectedScheduleForPayment) &&
                                              product.name === PRODUCT_CATALOG.zero.name) ||
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                          }
                                          reservationBenefit={
                                            (hasNovemberOpenDiscount(selectedScheduleForPayment) &&
                                              product.name === PRODUCT_CATALOG.zero.name) ||
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                            hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                          }
                                          reservationOnlyTitle={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? "사전예약"
                                              : "우선예약"
                                          }
                                          reservationOnlyHint={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? getAdvanceDiscountUntilHint(selectedScheduleForPayment)
                                              : "10월 13일부터 정식 오픈·결제"
                                          }
                                          advanceListPrice={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? getDecemberListPrice({
                                                  schedule: selectedScheduleForPayment,
                                                  productType: selectedProductType,
                                                })
                                              : undefined
                                          }
                                    price={
                                      isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                      hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                        ? getDecemberListPrice({
                                            schedule: selectedScheduleForPayment,
                                            productType: selectedProductType,
                                          })
                                        : product.price
                                    }
                                    originalPrice={product.originalPrice}
                                    badge={product.priceBadge}
                                  />
                                </div>
                                <button
                                  type="button"
                                  className="mt-2 text-xs font-bold text-blue-700 underline"
                                  onClick={() => {
                                    console.log("[상품] 상품 다시 선택");
                                    setSelectedProductType(null);
                                    setSelectedTimeSlot(null);
                                    setDiagnosisStrokes([]);
                                  }}
                                >
                                  다른 상품 선택하기
                                </button>
                              </div>

                              {selectedProductType === "diagnosis" ? (
                                <div className="space-y-2">
                                  {sharedBadge && (
                                    <div
                                      className={getAvailabilityBannerClassName(
                                        sharedBadge.tone,
                                      )}
                                    >
                                      {sharedBadge.label}
                                    </div>
                                  )}
                                  <DiagnosisCouponBanner />
                                  <p className="rounded-lg border border-dashed border-blue-200 bg-blue-50/60 px-3 py-3 text-sm leading-6 text-blue-900">
                                    {isAdvanceNoPayReservation ? "아래 정보를 입력하고 예약해 주세요." : "아래 정보를 입력하고 결제해 주세요."}
                                    <br />
                                    <span className="text-xs text-blue-800">
                                      ※ 촬영·분석 프로그램이며, 현장 자세 교정
                                      수업은 포함되지 않습니다.
                                    </span>
                                  </p>
                                </div>
                              ) : (
                                <>
                                  <div className="grid gap-3 sm:grid-cols-3">
                                    {(getAvailableStrokesForClass(
                                      selectedClassIdNum,
                                    ).strokes.length > 0
                                      ? getAvailableStrokesForClass(
                                          selectedClassIdNum,
                                        ).strokes.map((s) => s.stroke)
                                      : STROKE_ORDER
                                    ).map((stroke) => {
                                      const catalog = STROKE_CATALOG[stroke];
                                      const classKey = makeClassKey(
                                        selectedClassIdNum,
                                        product.session,
                                        stroke,
                                      );
                                      const availabilityBadge =
                                        getAvailabilityBadge(classKey);
                                      const isSelected =
                                        selectedTimeSlot?.name === classKey;
                                      return (
                                        <button
                                          key={stroke}
                                          type="button"
                                          onClick={() =>
                                            applyZeroStrokeSelection(
                                              stroke,
                                              selectedClassIdNum,
                                            )
                                          }
                                          className={`relative flex min-h-[140px] flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                                            isSelected
                                              ? "border-primary border-2 bg-primary/5 ring-2 ring-primary/10"
                                              : "border-gray-200 bg-white hover:border-primary/50 hover:shadow-sm"
                                          }`}
                                        >
                                          <div>
                                            <div className="text-base font-bold text-gray-900">
                                              {catalog.icon} {stroke}
                                            </div>
                                            <div className="mt-2 text-sm leading-5 text-gray-600">
                                              {catalog.description}
                                            </div>
                                          </div>
                                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                                            <ProductPriceLabel
                                          reservationOnly={
                                            (isNovemberAdvanceReservationOpen(selectedScheduleForPayment) &&
                                              product.name === PRODUCT_CATALOG.zero.name) ||
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                          }
                                          reservationBenefit={
                                            (hasNovemberOpenDiscount(selectedScheduleForPayment) &&
                                              product.name === PRODUCT_CATALOG.zero.name) ||
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                            hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                          }
                                          reservationOnlyTitle={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? "사전예약"
                                              : "우선예약"
                                          }
                                          reservationOnlyHint={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? getAdvanceDiscountUntilHint(selectedScheduleForPayment)
                                              : "10월 13일부터 정식 오픈·결제"
                                          }
                                          advanceListPrice={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? getDecemberListPrice({
                                                  schedule: selectedScheduleForPayment,
                                                  productType: "zero",
                                                })
                                              : undefined
                                          }
                                              price={
                                                isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                                hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                                  ? getDecemberListPrice({
                                                      schedule: selectedScheduleForPayment,
                                                      productType: "zero",
                                                    })
                                                  : product.price
                                              }
                                              originalPrice={
                                                product.originalPrice
                                              }
                                              badge={product.priceBadge}
                                            />
                                            {!(isNovemberAdvanceReservationOpen(selectedScheduleForPayment) || isDecOrJanAdvanceOpen(selectedScheduleForPayment)) && (
<span
                                              className={getAvailabilityBadgeClassName(
                                                availabilityBadge.tone,
                                              )}
                                            >
                                              {availabilityBadge.label}
                                            </span>
)}
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <p className="text-xs leading-5 text-gray-500">
                                    {isAdvanceNoPayReservation ? "※ 영법 1개 선택 → 사전예약 등록. 지금 결제하지 않아요." : "※ 영법 1개 선택 → 결제. 코치당 최대 7명."}
                                  </p>
                                </>
                              )}
                            </div>
                          );
                        }

                        const strokeSchedule = Number.isFinite(
                          selectedClassIdNum,
                        )
                          ? getAvailableStrokesForClass(selectedClassIdNum)
                          : {
                              session: "",
                              time: "",
                              strokes: [] as {
                                stroke: StrokeType;
                                price: number;
                              }[],
                            };

                        if (
                          strokeSchedule.strokes.length === 0 &&
                          !selectedClassDiagnosis
                        ) {
                          return (
                            <div className="p-6 text-center text-sm text-gray-600 bg-white rounded-lg border border-dashed">
                              위에서 특강 일정을 먼저 선택하면 영법 선택이
                              표시됩니다.
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-4">
                            {selectedClassDiagnosis &&
                            !selectedScheduleForPayment?.diagnosisStation ? (
                              <p className="text-xs leading-5 text-gray-600 sm:text-sm">
                                진단은 어항샷 분석, 제로는 Before/After 수중
                                촬영 교정입니다.
                              </p>
                            ) : null}
                            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-gray-700">
                              <span className="font-bold text-gray-900">
                                {selectedScheduleForPayment?.specialClass
                                  ?.specialType === "intensive-3h"
                                  ? "영법별 장거리 집중 특강"
                                  : strokeSchedule.session}
                              </span>
                              <span className="mx-2 text-gray-400">·</span>
                              <span>
                                {selectedScheduleForPayment?.specialClass
                                  ?.specialType === "intensive-3h"
                                  ? selectedScheduleForPayment.specialClass
                                      .timeLabel
                                  : strokeSchedule.time}
                              </span>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-3">
                              {strokeSchedule.strokes.map(
                                ({ stroke, price }) => {
                                  const classKey = makeClassKey(
                                    selectedClassIdNum,
                                    strokeSchedule.session,
                                    stroke,
                                  );
                                  const isFull = isClassFull(classKey);
                                  const availabilityBadge =
                                    getAvailabilityBadge(classKey);
                                  const catalog = STROKE_CATALOG[stroke];
                                  const intensiveOption =
                                    selectedScheduleForPayment?.specialClass?.classes.find(
                                      (option) => option.key === stroke,
                                    );
                                  const isSelected =
                                    selectedTimeSlot?.name === classKey;

                                  return (
                                    <button
                                      key={stroke}
                                      type="button"
                                      onClick={() => {
                                        const regionInfo = classes.find(
                                          (c) =>
                                            String(c.id) === selectedClass,
                                        );
                                        const listPrice =
                                          isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                          hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                            ? getDecemberListPrice({
                                                schedule:
                                                  selectedScheduleForPayment,
                                                productType: "zero",
                                                classKey,
                                              })
                                            : price;
                                        console.log("[선택] 영법 선택:", {
                                          stroke,
                                          className: classKey,
                                          displayName: intensiveOption?.name ?? stroke,
                                          session: strokeSchedule.session,
                                          time: strokeSchedule.time,
                                          price: listPrice,
                                          region:
                                            regionInfo?.location ||
                                            "정보 없음",
                                          remaining:
                                            availabilityBadge.remaining,
                                          badge: availabilityBadge.label,
                                        });
                                        setSelectedProductType(null);
                                        setSelectedTimeSlot({
                                          name: classKey,
                                          session: strokeSchedule.session,
                                          lane: UNASSIGNED_LANE,
                                          title: intensiveOption?.name ?? stroke,
                                          time: strokeSchedule.time,
                                          price: listPrice,
                                          isWaitlist: isFull,
                                          available: !isFull,
                                          productName: intensiveOption?.name,
                                        });
                                        setStep(3);
                                        scrollToApplicantInfo();
                                      }}
                                      className={`relative flex min-h-[140px] flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                                        isSelected
                                          ? "border-primary border-2 bg-primary/5 ring-2 ring-primary/10"
                                          : "border-gray-200 bg-white hover:border-primary/50 hover:shadow-sm"
                                      }`}
                                    >
                                      <div>
                                        <div className="text-base font-bold text-gray-900">
                                          {intensiveOption
                                            ? `${intensiveOption.icon || INTENSIVE_STROKE_ICON[stroke] || ""} ${intensiveOption.name}`
                                            : `${catalog.icon} ${catalog.label}`}
                                        </div>
                                        <div className="mt-2 break-keep text-sm leading-5 text-gray-600">
                                          {intensiveOption &&
                                          selectedScheduleForPayment
                                            ?.specialClass?.specialType ===
                                            "intensive-3h"
                                            ? CLASS_TYPE_HINT.intensive
                                            : intensiveOption
                                              ? intensiveOption.short ||
                                                intensiveOption.flow
                                              : CLASS_TYPE_HINT.special}
                                        </div>
                                        {intensiveOption ? (
                                          <div className="mt-2 space-y-0.5">
                                            {selectedScheduleForPayment?.specialClass
                                              ?.specialType === "intensive-3h" &&
                                            hasNovemberOpenDiscount(
                                              selectedScheduleForPayment,
                                            ) ? (
                                              <>
                                                <p className="text-[11px] text-gray-400 line-through">
                                                  {price.toLocaleString()}원
                                                </p>
                                                <p className="text-[10px] font-bold text-blue-700">
                                                  오픈 혜택 적용 시
                                                </p>
                                                <p className="text-base font-extrabold text-blue-800">
                                                  {(
                                                    price - NOVEMBER_BENEFIT_AMOUNT
                                                  ).toLocaleString()}
                                                  원
                                                </p>
                                              </>
                                            ) : (
                                              <p className="flex flex-wrap items-baseline gap-x-2">
                                                {selectedScheduleForPayment
                                                  ?.specialClass?.originalPrice ? (
                                                  <span className="text-xs text-gray-400 line-through">
                                                    {selectedScheduleForPayment.specialClass.originalPrice.toLocaleString()}
                                                    원
                                                  </span>
                                                ) : null}
                                                <span className="text-sm font-extrabold text-blue-800">
                                                  {price.toLocaleString()}원
                                                </span>
                                              </p>
                                            )}
                                          </div>
                                        ) : null}
                                      </div>
                                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                                        {intensiveOption ? (
                                          selectedScheduleForPayment?.specialClass
                                            ?.specialType === "launch-2h" ? (
                                            <span className="text-xs font-bold text-blue-700">
                                              런칭 특가 · 추가 할인 불가
                                            </span>
                                          ) : (
                                            <span className="text-xs font-bold text-blue-700">
                                              장거리 집중
                                            </span>
                                          )
                                        ) : (
                                          <ProductPriceLabel
                                            reservationOnly={isNovemberAdvanceReservationOpen(selectedScheduleForPayment) || isDecOrJanAdvanceOpen(selectedScheduleForPayment)}
                                            reservationBenefit={
                                              hasNovemberOpenDiscount(selectedScheduleForPayment) ||
                                              isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                              hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                            }
                                            reservationOnlyTitle={
                                              isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                                ? "사전예약"
                                                : "우선예약"
                                            }
                                            reservationOnlyHint={
                                            isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                              ? getAdvanceDiscountUntilHint(selectedScheduleForPayment)
                                              : "10월 13일부터 정식 오픈·결제"
                                            }
                                            advanceListPrice={
                                              isDecOrJanAdvanceOpen(selectedScheduleForPayment)
                                                ? getDecemberListPrice({
                                                    schedule: selectedScheduleForPayment,
                                                    productType: "zero",
                                                  })
                                                : undefined
                                            }
                                            price={
                                              isDecOrJanAdvanceOpen(selectedScheduleForPayment) ||
                                              hasDecOrJanOpenDiscount(selectedScheduleForPayment)
                                                ? getDecemberListPrice({
                                                    schedule: selectedScheduleForPayment,
                                                    productType: "zero",
                                                  })
                                                : price
                                            }
                                            originalPrice={
                                              PRODUCT_CATALOG.zero.originalPrice
                                            }
                                            badge={
                                              PRODUCT_CATALOG.zero.priceBadge
                                            }
                                          />
                                        )}
                                        {!(isNovemberAdvanceReservationOpen(selectedScheduleForPayment) || isDecOrJanAdvanceOpen(selectedScheduleForPayment)) && (
<span
                                          className={getAvailabilityBadgeClassName(
                                            availabilityBadge.tone,
                                          )}
                                        >
                                          {availabilityBadge.label}
                                        </span>
)}
                                      </div>
                                    </button>
                                  );
                                },
                              )}
                              {selectedClassDiagnosis &&
                                (() => {
                                  const diagnosisProduct =
                                    PRODUCT_CATALOG.diagnosis;
                                  const station =
                                    selectedScheduleForPayment?.diagnosisStation;
                                  const classKey =
                                    selectedClassDiagnosis.enrollmentKey;
                                  const availabilityBadge =
                                    getAvailabilityBadge(classKey);
                                  const isSelected =
                                    selectedTimeSlot?.name === classKey;
                                  const diagnosisAdvanceOpen =
                                    isDecOrJanAdvanceOpen(selectedScheduleForPayment);
                                  const diagnosisOpenDiscount =
                                    hasDecOrJanOpenDiscount(selectedScheduleForPayment);

                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        console.log("[선택] 진단 프로그램 선택:", {
                                          className: classKey,
                                          lanes: selectedClassDiagnosis.lanes,
                                          remaining:
                                            availabilityBadge.remaining,
                                          badge: availabilityBadge.label,
                                          advanceReservation: diagnosisAdvanceOpen,
                                          openDiscount: diagnosisOpenDiscount,
                                          price: selectedClassDiagnosis.price,
                                        });
                                        applyDiagnosisProductSelection(
                                          selectedClassIdNum,
                                        );
                                      }}
                                      className={`relative flex min-h-[140px] flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                                        isSelected
                                          ? "border-primary border-2 bg-primary/5 ring-2 ring-primary/10"
                                          : "border-gray-200 bg-white hover:border-primary/50 hover:shadow-sm"
                                      }`}
                                    >
                                      <div>
                                        <div className="text-base font-bold text-gray-900">
                                          🔍{" "}
                                          {station?.name ?? "저항 진단 프로그램"}
                                        </div>
                                        <div className="mt-2 text-sm leading-5 text-gray-600">
                                          {station?.description ??
                                            "4영법 촬영 · 2영법 어항샷 · 1영법 분석리포트 · 자유수영 2시간"}
                                        </div>
                                        <div className="mt-2">
                                          <ProductPriceLabel
                                            reservationOnly={diagnosisAdvanceOpen}
                                            reservationBenefit={
                                              diagnosisAdvanceOpen ||
                                              diagnosisOpenDiscount
                                            }
                                            reservationOnlyTitle="사전예약 혜택"
                                            reservationOnlyHint={`${getAdvanceDiscountUntilHint(selectedScheduleForPayment)} · 5,000원 할인`}
                                            advanceListPrice={
                                              diagnosisAdvanceOpen
                                                ? DIAGNOSIS_BASE_AMOUNT
                                                : undefined
                                            }
                                            price={
                                              diagnosisAdvanceOpen ||
                                              diagnosisOpenDiscount
                                                ? DIAGNOSIS_BASE_AMOUNT
                                                : selectedClassDiagnosis.price
                                            }
                                            originalPrice={
                                              station?.price ??
                                              diagnosisProduct.originalPrice
                                            }
                                            badge={diagnosisProduct.priceBadge}
                                          />
                                        </div>
                                      </div>
                                      {!diagnosisAdvanceOpen ? (
                                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                                          <span className="text-xs font-bold text-blue-700">
                                            {diagnosisOpenDiscount
                                              ? "오픈 혜택 · 진단 · 2시간"
                                              : station
                                                ? "촬영 · 코치 피드백"
                                                : "진단 · 2시간"}
                                          </span>
                                          <span
                                            className={getAvailabilityBadgeClassName(
                                              availabilityBadge.tone,
                                            )}
                                          >
                                            {availabilityBadge.label}
                                          </span>
                                        </div>
                                      ) : null}
                                    </button>
                                  );
                                })()}
                              {selectedScheduleForPayment?.addonSpecialClass
                                ?.specialType === "training-2h" &&
                                (() => {
                                  const addon =
                                    selectedScheduleForPayment.addonSpecialClass;
                                  const option = addon.classes[0];
                                  const classKey = getTrainingEnrollmentKey(
                                    selectedScheduleForPayment,
                                  );
                                  const availabilityBadge =
                                    getAvailabilityBadge(classKey);
                                  const isFull = isClassFull(classKey);
                                  const isSelected =
                                    selectedTimeSlot?.name === classKey;
                                  const trainingAdvanceOpen =
                                    isDecOrJanAdvanceOpen(
                                      selectedScheduleForPayment,
                                    );
                                  const trainingOpenDiscount =
                                    hasDecOrJanOpenDiscount(
                                      selectedScheduleForPayment,
                                    );
                                  console.log("[훈련반] 선택 카드 표시:", {
                                    classKey,
                                    price: TRAINING_PRICE,
                                    trainingAdvanceOpen,
                                    trainingOpenDiscount,
                                    finsAllowed: true,
                                  });
                                  return (
                                    <button
                                      key={classKey}
                                      type="button"
                                      onClick={() => {
                                        console.log("[선택] 저항제로 훈련반:", {
                                          className: classKey,
                                          price: TRAINING_PRICE,
                                          remaining:
                                            availabilityBadge.remaining,
                                          advanceReservation:
                                            trainingAdvanceOpen,
                                          openDiscount: trainingOpenDiscount,
                                        });
                                        setSelectedProductType(null);
                                        setSelectedTimeSlot({
                                          name: classKey,
                                          session: "1부 특강",
                                          lane: UNASSIGNED_LANE,
                                          title: TRAINING_SHEET_LABEL,
                                          time: addon.timeLabel.replace(
                                            "~",
                                            " ~ ",
                                          ),
                                          // 정상가 50,000 · 1월 사전예약/오픈 할인은 openDiscount에서 차감
                                          price: TRAINING_PRICE,
                                          isWaitlist: isFull,
                                          available: !isFull,
                                          productName:
                                            option?.name ||
                                            TRAINING_CLASS_NAME,
                                        });
                                        setStep(3);
                                        scrollToApplicantInfo();
                                      }}
                                      className={`relative flex min-h-[140px] flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                                        isSelected
                                          ? "border-primary border-2 bg-primary/5 ring-2 ring-primary/10"
                                          : "border-gray-200 bg-white hover:border-primary/50 hover:shadow-sm"
                                      }`}
                                    >
                                      <div>
                                        <div className="text-base font-bold text-gray-900">
                                          {(option?.icon || "🏊") + " "}
                                          {option?.name || TRAINING_CLASS_NAME}
                                        </div>
                                        <div className="mt-2 break-keep text-sm leading-5 text-gray-600">
                                          {CLASS_TYPE_HINT.training}
                                        </div>
                                        <div className="mt-2">
                                          <ProductPriceLabel
                                            reservationOnly={
                                              trainingAdvanceOpen
                                            }
                                            reservationBenefit={
                                              trainingAdvanceOpen ||
                                              trainingOpenDiscount
                                            }
                                            reservationOnlyTitle="사전예약"
                                            reservationOnlyHint={getAdvanceDiscountUntilHint(
                                              selectedScheduleForPayment,
                                            )}
                                            advanceListPrice={
                                              trainingAdvanceOpen
                                                ? TRAINING_PRICE
                                                : undefined
                                            }
                                            price={TRAINING_PRICE}
                                            originalPrice={TRAINING_PRICE}
                                          />
                                        </div>
                                      </div>
                                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-blue-700">
                                          자유형
                                        </span>
                                        <span
                                          className={getAvailabilityBadgeClassName(
                                            availabilityBadge.tone,
                                          )}
                                        >
                                          {availabilityBadge.label}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })()}
                              {selectedScheduleForPayment?.addonSpecialClass
                                ?.specialType === "start-turn-2h" &&
                                (() => {
                                  const addon =
                                    selectedScheduleForPayment.addonSpecialClass;
                                  const option = addon.classes[0];
                                  const classKey = getStartTurnEnrollmentKey(
                                    selectedScheduleForPayment,
                                  );
                                  const availabilityBadge =
                                    getAvailabilityBadge(classKey);
                                  const isFull = isClassFull(classKey);
                                  const isSelected =
                                    selectedTimeSlot?.name === classKey;
                                  const startAdvanceOpen =
                                    isDecOrJanAdvanceOpen(selectedScheduleForPayment);
                                  const startOpenDiscount =
                                    hasDecOrJanOpenDiscount(selectedScheduleForPayment);
                                  const startBasePrice =
                                    addon.originalPrice ?? 80000;
                                  console.log("[스타트·턴] 선택 카드 표시:", {
                                    classKey,
                                    startAdvanceOpen,
                                    startOpenDiscount,
                                    price: addon.price,
                                  });
                                  return (
                                    <button
                                      key={classKey}
                                      type="button"
                                      onClick={() => {
                                        console.log(
                                          "[선택] 스타트·턴 연결 특강 선택:",
                                          {
                                            className: classKey,
                                            price: addon.price,
                                            capacity: addon.capacity,
                                            remaining:
                                              availabilityBadge.remaining,
                                            badge: availabilityBadge.label,
                                            advanceReservation: startAdvanceOpen,
                                            openDiscount: startOpenDiscount,
                                          },
                                        );
                                        setSelectedProductType(null);
                                        setSelectedTimeSlot({
                                          name: classKey,
                                          session: START_TURN_SESSION,
                                          lane: UNASSIGNED_LANE,
                                          // 시트/정원키 저장값: 스타트 (화면 표시는 productName)
                                          title: START_TURN_SHEET_LABEL,
                                          time: addon.timeLabel.replace(
                                            "~",
                                            " ~ ",
                                          ),
                                          price:
                                            startAdvanceOpen || startOpenDiscount
                                              ? startBasePrice
                                              : addon.price,
                                          isWaitlist: isFull,
                                          available: !isFull,
                                          productName:
                                            option?.name ||
                                            START_TURN_DISPLAY_NAME,
                                        });
                                        setStep(3);
                                        scrollToApplicantInfo();
                                      }}
                                      className={`relative flex min-h-[140px] flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                                        isSelected
                                          ? "border-primary border-2 bg-primary/5 ring-2 ring-primary/10"
                                          : "border-gray-200 bg-white hover:border-primary/50 hover:shadow-sm"
                                      }`}
                                    >
                                      <div>
                                        <div className="text-base font-bold text-gray-900">
                                          {(option?.icon || "🚀") + " "}
                                          {option?.name ||
                                            START_TURN_DISPLAY_NAME}
                                        </div>
                                        <div className="mt-2 text-sm leading-5 text-gray-600">
                                          {option?.flow ||
                                            "데크 스타트 → 사이드턴 / 플립턴"}
                                        </div>
                                        <div className="mt-2">
                                          <ProductPriceLabel
                                            reservationOnly={startAdvanceOpen}
                                            reservationBenefit={
                                              startAdvanceOpen || startOpenDiscount
                                            }
                                            reservationOnlyTitle="사전예약"
                                            reservationOnlyHint={getAdvanceDiscountUntilHint(selectedScheduleForPayment)}
                                            advanceListPrice={
                                              startAdvanceOpen ? 80000 : undefined
                                            }
                                            price={
                                              startAdvanceOpen || startOpenDiscount
                                                ? startBasePrice
                                                : addon.price
                                            }
                                            originalPrice={startBasePrice}
                                            badge={
                                              addon.promoLabel || "런칭특가"
                                            }
                                          />
                                        </div>
                                      </div>
                                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-blue-700">
                                          {startAdvanceOpen
                                            ? "사전예약 · 2시간"
                                            : startOpenDiscount
                                              ? "오픈 혜택 · 2시간"
                                              : addon.promoLabel
                                                ? "2시간 SPECIAL"
                                                : "런칭 특가 · 2시간"}
                                        </span>
                                        <span
                                          className={getAvailabilityBadgeClassName(
                                            availabilityBadge.tone,
                                          )}
                                        >
                                          {availabilityBadge.label}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })()}
                            </div>
                            {selectedTimeSlot?.productType === "diagnosis" ? (
                              <DiagnosisCouponBanner />
                            ) : null}
                            {isLaunchSpecialSelection ? (
                              <p className="text-xs leading-5 text-gray-500">
                                ※ 10월 18일 목동 신규 클래스 런칭 특가입니다.
                                다른 할인·쿠폰과 중복 적용되지 않습니다.
                              </p>
                            ) : selectedScheduleForPayment?.specialClass
                                ?.specialType === "launch-2h" ? (
                              <p className="text-xs leading-5 text-gray-500">
                                ※ 기존 특강(자유형·평영·접영)과 턴·배영 NEW
                                클래스를 함께 운영합니다. 런칭 특가(70,000원)는
                                턴·배영에만 적용됩니다.
                              </p>
                            ) : (
                              <p className="text-xs leading-5 text-gray-500">
                                ※ 세부 반과 레인은 당일 수영 실력과 목표를 확인한
                                뒤 배정될 수 있습니다.
                                <br />
                                ※ 일부 클래스는 통합반으로 운영될 수 있습니다.
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </CardContent>
                  </Card>

                  <Card
                    ref={applicantInfoSectionRef}
                    className="scroll-mt-24 border-0 shadow-md"
                  >
                    <CardHeader>
                      <CardTitle className="text-lg">신청자 정보 입력</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label
                            htmlFor="combined-name"
                            className="text-sm font-semibold flex items-center gap-1"
                          >
                            <User className="h-4 w-4" />
                            이름 <span className="text-red-500">*</span>
                          </Label>
                          <Input
                            id="combined-name"
                            placeholder="실명을 입력해주세요 (한글만 가능)"
                            value={formData.name}
                            onChange={(e) =>
                              setFormData({ ...formData, name: e.target.value })
                            }
                          />
                        </div>

                        <div className="space-y-2">
                          <Label
                            htmlFor="combined-phone"
                            className="text-sm font-semibold flex items-center gap-1"
                          >
                            <Phone className="h-4 w-4" />
                            전화번호 <span className="text-red-500">*</span>
                          </Label>
                          <Input
                            id="combined-phone"
                            placeholder="010-1234-5678"
                            value={formData.phone}
                            onChange={(e) => {
                              const formatted = formatPhoneNumber(e.target.value);
                              setFormData({ ...formData, phone: formatted });
                              console.log(
                                `[신청/결제] 전화번호 입력: ${e.target.value} -> ${formatted}`,
                              );
                            }}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label className="text-sm font-semibold flex items-center gap-1">
                            <User className="h-4 w-4" />
                            성별
                          </Label>
                          <RadioGroup
                            value={formData.gender}
                            onValueChange={(value) =>
                              setFormData({ ...formData, gender: value })
                            }
                            className="flex gap-6"
                          >
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="male" id="combined-male" />
                              <Label
                                htmlFor="combined-male"
                                className="font-normal cursor-pointer"
                              >
                                남성
                              </Label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="female" id="combined-female" />
                              <Label
                                htmlFor="combined-female"
                                className="font-normal cursor-pointer"
                              >
                                여성
                              </Label>
                            </div>
                          </RadioGroup>
                        </div>

                        <div className="space-y-2">
                          <Label
                            htmlFor="combined-location"
                            className="text-sm font-semibold flex items-center gap-1"
                          >
                            <MapPinned className="h-4 w-4" />
                            거주지역
                          </Label>
                          <Input
                            id="combined-location"
                            placeholder="예시: 서울 강남구 / 부산 해운대구"
                            value={formData.location}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                location: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label
                          htmlFor="combined-email"
                          className="text-sm font-semibold flex items-center gap-1"
                        >
                          <Mail className="h-4 w-4" />
                          이메일 (특강/수영 제품 소식을 제공합니다)
                        </Label>
                        <Input
                          id="combined-email"
                          type="email"
                          placeholder="예시: swimit@example.com"
                          value={formData.email}
                          onChange={(e) => {
                            console.log("[신청/결제] 이메일 입력:", e.target.value);
                            setFormData({ ...formData, email: e.target.value });
                          }}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label className="text-sm font-semibold flex items-center gap-1">
                          수영을 배우신 지 얼마나 되셨나요?{" "}
                          <span className="text-red-500">*</span>
                        </Label>
                        <RadioGroup
                          value={formData.swimmingExperience}
                          onValueChange={(value) => {
                            console.log("[신청/결제] 수영 경력 선택:", value);
                            setFormData({
                              ...formData,
                              swimmingExperience: value,
                            });
                          }}
                          className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2"
                        >
                          {["3개월 미만", "6개월~1년", "1년~3년", "3년 이상"].map(
                            (option) => (
                              <div
                                key={option}
                                className="flex items-center space-x-2 rounded-md border border-gray-200 px-3 py-2"
                              >
                                <RadioGroupItem
                                  value={option}
                                  id={`combined-exp-${option}`}
                                />
                                <Label
                                  htmlFor={`combined-exp-${option}`}
                                  className="font-normal cursor-pointer"
                                >
                                  {option}
                                </Label>
                              </div>
                            ),
                          )}
                        </RadioGroup>
                      </div>

                      {selectedTimeSlot?.productType !== "diagnosis" &&
                        selectedProductType !== "diagnosis" && (
                          <>
                            <div className="space-y-2">
                              <Label className="text-sm font-semibold flex items-center gap-1">
                                수영 후 통증이 느껴지거나 불편한 부위가 있나요?
                                (중복 선택 가능)
                              </Label>
                              <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
                                {["어깨", "허리", "무릎", "목", "없음"].map(
                                  (area) => {
                                    const checked =
                                      formData.painAreas.includes(area);
                                    return (
                                      <label
                                        key={area}
                                        className="flex items-center gap-2 rounded-md border border-gray-200 px-3 py-2 cursor-pointer hover:border-primary/60"
                                      >
                                        <Checkbox
                                          checked={checked}
                                          onCheckedChange={() =>
                                            togglePainArea(area)
                                          }
                                        />
                                        <span>{area}</span>
                                      </label>
                                    );
                                  },
                                )}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <Label className="text-sm font-semibold flex items-center gap-1">
                                <MessageSquare className="h-4 w-4" />
                                특강에서 가장 해결하고 싶은 문제 한가지
                              </Label>
                              <p className="text-xs leading-5 text-gray-500">
                                (먼저 한가지 문제 위주로 집중 교정 합니다. 이후
                                2차 디테일 교정 진행)
                              </p>
                              <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                                {FOCUS_GOAL_OPTIONS.map((goal) => {
                                  const checked = focusGoals.includes(goal);
                                  return (
                                    <label
                                      key={`combined-${goal}`}
                                      className="flex cursor-pointer items-start gap-2 rounded-md border border-gray-200 px-3 py-2 hover:border-primary/60"
                                    >
                                      <Checkbox
                                        className="mt-0.5"
                                        checked={checked}
                                        onCheckedChange={() =>
                                          toggleFocusGoal(goal)
                                        }
                                      />
                                      <span className="break-keep leading-5">
                                        {goal === FOCUS_GOAL_OTHER
                                          ? "기타"
                                          : goal}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                              {focusGoals.includes(FOCUS_GOAL_OTHER) ? (
                                <Input
                                  id="combined-focus-goal-other"
                                  placeholder="기타 내용을 적어 주세요"
                                  value={focusGoalOther}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    setFocusGoalOther(value);
                                    syncFocusGoalMessage(focusGoals, value);
                                  }}
                                  className="mt-1"
                                />
                              ) : null}
                            </div>
                          </>
                        )}

                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-5 w-5 text-yellow-600" />
                          <h4 className="font-semibold">약관/환불 규정 동의</h4>
                        </div>

                        <div className="flex items-start gap-2 pb-3 border-b border-yellow-200">
                          <Checkbox
                            id="combined-agree-all"
                            checked={agreeAll}
                            onCheckedChange={(checked) =>
                              handleAgreeAll(checked as boolean)
                            }
                            className="mt-0.5 size-5 border-2 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary shadow-md hover:border-primary transition-all"
                          />
                          <Label
                            htmlFor="combined-agree-all"
                            className="text-sm font-medium cursor-pointer leading-relaxed"
                          >
                            전체 동의
                          </Label>
                        </div>

                        <div className="space-y-3 text-sm">
                          {[
                            ["agree-1", agree1, setAgree1, "개인정보 수집 및 이용 동의", () => setShowPrivacyModal(true)],
                            ["agree-2", agree2, setAgree2, "서비스 이용약관 동의", () => setShowTermsModal(true)],
                            ["agree-7", agree7, setAgree7, videoConsentCopy.itemTitle, () => {
                              console.log("[영상촬영동의] 보기 열림:", {
                                kind: videoConsentKind,
                                title: videoConsentCopy.itemTitle,
                              });
                              setShowVideoModal(true);
                            }],
                            ["agree-6", agree6, setAgree6, "수영 활동 안전 및 면책 동의", () => setShowSafetyModal(true)],
                            ["agree-4", agree4, setAgree4, "취소 및 환불약관 동의", () => setShowRefundModal(true)],
                            ["agree-5", agree5, setAgree5, "강의 취소 가능성 안내", () => setShowCancellationModal(true)],
                          ].map(([id, checked, setter, label, openModal]) => (
                            <div
                              key={String(id)}
                              className="flex items-start justify-between gap-3"
                            >
                              <div className="flex flex-1 items-start gap-2">
                                <Checkbox
                                  id={`combined-${id}`}
                                  checked={checked as boolean}
                                  onCheckedChange={(nextChecked) =>
                                    (setter as (value: boolean) => void)(
                                      nextChecked as boolean,
                                    )
                                  }
                                  className="mt-0.5 size-5 border-2 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary shadow-md hover:border-primary transition-all"
                                />
                                <Label
                                  htmlFor={`combined-${id}`}
                                  className="cursor-pointer leading-relaxed"
                                >
                                  <span className="text-red-500 font-semibold">
                                    [필수]
                                  </span>{" "}
                                  {label as string}
                                </Label>
                              </div>
                              <Button
                                variant="link"
                                size="sm"
                                className="h-auto p-0 text-xs text-primary hover:no-underline"
                                onClick={openModal as () => void}
                              >
                                보기
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* 신청내용·결제 확인 (모바일 우선) */}
                  <div className="border-t pt-6">
                    <div className="mb-4 text-center">
                      <h2 className="text-xl font-bold text-gray-900 sm:text-2xl">
                        신청내용 확인
                      </h2>
                      <p className="mt-1 text-sm text-gray-600">
                        {isAdvanceNoPayReservation ? "선택하신 특강을 확인한 뒤 사전예약에 등록해 주세요. 지금 결제하지 않아요." : "선택하신 특강과 결제금액을 확인한 뒤 결제해 주세요"}
                      </p>
                      {!isAdvanceNoPayReservation &&
                      !isResistanceDiagnosisProduct({
                        className: selectedTimeSlot?.name,
                        productType: selectedProductType,
                      }) &&
                      !isLaunchSpecialSelection ? (
                        <div className="mt-2 flex justify-center">
                          <CompanionDiscountHint
                            onNavigate={() => {
                              console.log(
                                "[동반할인] 결제 확인 한 줄 안내 → 이벤트 섹션",
                              );
                              // 신청 폼에 있으면 랜딩 섹션이 안 보일 수 있어 카카오로 연결
                              window.open(
                                COMPANION_DISCOUNT_KAKAO_URL,
                                "_blank",
                                "noopener,noreferrer",
                              );
                            }}
                          />
                        </div>
                      ) : isLaunchSpecialSelection ? (
                        <p className="mt-2 text-center text-xs leading-5 text-gray-500">
                          ※ 런칭 특가는 다른 할인·쿠폰과 중복 적용되지 않습니다.
                        </p>
                      ) : null}
                    </div>

                    <div className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <div className="divide-y divide-slate-100">
                        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
                          <span className="shrink-0 text-sm font-semibold text-gray-500">
                            선택한 특강
                          </span>
                          <span className="text-right text-sm font-bold leading-snug text-gray-900">
                            {selectedScheduleForPayment
                              ? `${selectedScheduleForPayment.locationCode} · ${selectedScheduleForPayment.date}`
                              : "특강을 선택해 주세요"}
                          </span>
                        </div>
                        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
                          <span className="shrink-0 text-sm font-semibold text-gray-500">
                            선택 클래스
                          </span>
                          <span className="text-right text-sm font-bold leading-snug text-gray-900">
                            {selectedTimeSlot ? (
                              <>
                                {paymentClassLabel}
                                {selectedTimeSlot.strokes &&
                                selectedTimeSlot.strokes.length > 0 ? (
                                  <span className="mt-0.5 block text-xs font-medium text-gray-500">
                                    {selectedTimeSlot.strokes.join(" · ")}
                                  </span>
                                ) : null}
                                <span className="mt-0.5 block text-xs font-medium text-gray-500">
                                  {selectedTimeSlot.session} ·{" "}
                                  {selectedTimeSlot.time}
                                </span>
                              </>
                            ) : (
                              "클래스를 선택해 주세요"
                            )}
                          </span>
                        </div>
                        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
                          <span className="shrink-0 text-sm font-semibold text-gray-500">
                            신청자
                          </span>
                          <span className="text-right text-sm font-bold text-gray-900">
                            {formData.name.trim() || "이름 미입력"}
                            {formData.phone ? (
                              <span className="mt-0.5 block text-xs font-medium text-gray-500">
                                {formData.phone}
                              </span>
                            ) : null}
                          </span>
                        </div>
                        {novemberDiscount > 0 && selectedTimeSlot && (
                          <div className="flex justify-between gap-3 px-4 py-3.5 text-sm sm:px-5">
                            <span className="font-bold text-blue-900">오픈 혜택</span>
                            <strong className="text-blue-800">5,000원 할인</strong>
                          </div>
                        )}
                        {!isAdvanceNoPayReservation && (
                        <div className="flex items-end justify-between gap-3 bg-slate-50 px-4 py-4 sm:px-5">
                          <span className="text-sm font-semibold text-gray-600">
                            결제금액
                          </span>
                          <div className="text-right">
                            {selectedTimeSlot && isLaunchSpecialSelection ? (
                              <>
                                <div className="text-xs font-bold text-blue-700">
                                  런칭 특가
                                </div>
                                <div className="text-xs text-gray-400 line-through">
                                  {(
                                    selectedScheduleForPayment?.specialClass
                                      ?.originalPrice ?? 80000
                                  ).toLocaleString()}
                                  원
                                </div>
                              </>
                            ) : selectedTimeSlot &&
                              !resolveDiagnosisStation(
                                selectedTimeSlot.name,
                              ) ? (
                              <div className="text-xs text-gray-400 line-through">
                                {formatWon(
                                  selectedTimeSlot.productType === "diagnosis"
                                    ? PRODUCT_CATALOG.diagnosis.originalPrice
                                    : isTrainingSelection
                                      ? TRAINING_PRICE
                                      : PRODUCT_CATALOG.zero.originalPrice,
                                )}
                              </div>
                            ) : null}
                            <div className="text-2xl font-extrabold tracking-tight text-primary">
                              {selectedTimeSlot
                                ? `${paymentAmountLabel}원`
                                : "0원"}
                            </div>
                            {isLaunchSpecialSelection ? (
                              <p className="mt-1 text-[11px] leading-4 text-gray-500">
                                다른 할인 중복 불가
                              </p>
                            ) : null}
                          </div>
                        </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {(isDecemberReservation || isJanuaryReservation) &&
                    selectedTimeSlot && (
                    <div className="mt-3 space-y-1 text-center text-sm leading-6 text-gray-700">
                      <p>
                        {isJanuaryReservation
                          ? "지금은 결제하지 않아요. 사전등록 후 12월 12일~15일에 할인 결제합니다."
                          : "지금은 결제하지 않아요. 사전예약은 11월 15일까지입니다."}
                      </p>
                      <p>
                        <span className="text-gray-400 line-through">
                          {getDecemberListPrice({
                            schedule: selectedScheduleForPayment,
                            productType: selectedTimeSlot.productType,
                            classKey: selectedTimeSlot.name,
                          }).toLocaleString()}
                          원
                        </span>
                        {" · "}
                        <span className="font-bold text-blue-800">
                          5,000원 할인 혜택
                        </span>
                        {" · 나중에 결제 "}
                        <span className="font-extrabold text-blue-800">
                          {(
                            getDecemberListPrice({
                              schedule: selectedScheduleForPayment,
                              productType: selectedTimeSlot.productType,
                              classKey: selectedTimeSlot.name,
                            }) -
                            (isJanuaryReservation
                              ? JANUARY_BENEFIT_AMOUNT
                              : DECEMBER_BENEFIT_AMOUNT)
                          ).toLocaleString()}
                          원
                        </span>
                      </p>
                    </div>
                  )}
                  {isNovemberReservation && (
                    <p className="mt-3 text-center text-sm leading-6 text-gray-600">
                      지금은 결제하지 않아요. 10월 13일부터 정식 오픈·결제가
                      가능합니다. 진단은 제외입니다.
                    </p>
                  )}
                  {!isAdvanceNoPayReservation && novemberDiscount > 0 && (
                    <p className="mt-3 text-center text-sm leading-6 text-gray-600">
                      10월 15일까지 오픈 혜택 5,000원 할인이 적용됩니다. 저항
                      진단 제외 · 다른 할인과 중복 불가.
                    </p>
                  )}
                  {/* Navigation Buttons */}
                  {regionError && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 mt-4">
                      <p className="text-red-600 font-bold text-center">
                        지역을 선택해주세요
                      </p>
                    </div>
                  )}
                  <div className="safe-area-pb-4 sticky bottom-0 z-20 -mx-4 mt-6 border-t border-slate-200 bg-white/95 px-4 py-4 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur sm:static sm:mx-0 sm:rounded-2xl sm:border sm:shadow-sm">
                    {!isReservationOnly &&
                      selectedTimeSlot &&
                      !(
                        isClassFull(selectedTimeSlot.name) ||
                        hasEnrollment(selectedTimeSlot.name)
                      ) && (
                        <div className="mb-3 space-y-2">
                          <p className="text-xs font-semibold text-slate-600">
                            결제수단 선택
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCheckoutPayMethod("CARD");
                                console.log(
                                  "[결제UX] 결제수단 선택: CARD (카드·간편결제)",
                                );
                              }}
                              className={`rounded-xl border px-3 py-3 text-left text-sm transition-all ${
                                checkoutPayMethod === "CARD"
                                  ? "border-primary bg-primary/5 ring-2 ring-primary/15"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div className="font-bold text-slate-900">
                                신용·체크카드 / 간편결제
                              </div>
                              <div className="mt-1 text-xs text-slate-500">
                                카드 · 카카오페이 · 토스페이 등
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCheckoutPayMethod("BANK_MANUAL");
                                console.log(
                                  "[결제UX] 결제수단 선택: BANK_MANUAL (수동 계좌입금)",
                                );
                              }}
                              className={`rounded-xl border px-3 py-3 text-left text-sm transition-all ${
                                checkoutPayMethod === "BANK_MANUAL"
                                  ? "border-primary bg-primary/5 ring-2 ring-primary/15"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div className="font-bold text-slate-900">
                                계좌이체
                              </div>
                            </button>
                          </div>
                        </div>
                      )}
                    <div className="flex gap-3">
                    <Button
                      variant="outline"
                      className="px-5 border-gray-300 text-gray-700 bg-white"
                      onClick={handleBackToSchedule}
                    >
                      ← 이전
                    </Button>
                    <Button
                      id="enrollment-payment-primary"
                      className={`flex-1 py-6 text-base font-extrabold shadow-md ${
                        selectedTimeSlot &&
                        (isClassFull(selectedTimeSlot.name) ||
                          hasEnrollment(selectedTimeSlot.name))
                          ? "bg-orange-500 hover:bg-orange-600 text-white"
                          : "bg-primary hover:bg-primary/90 text-primary-foreground"
                      }`}
                      variant="default"
                      disabled={
                        !canSubmitApplication ||
                        isSubmitting ||
                        isClassPgTestLoading
                      }
                      onClick={async () => {
                        // 중복 클릭 방지: 이미 처리 중이면 리턴
                        if (isSubmitting || isClassPgTestLoading) {
                          console.log(
                            "[결제] 이미 처리 중입니다. 중복 클릭 방지",
                          );
                          return;
                        }

                        if (!validateApplicationForPayment()) {
                          return;
                        }

                        if (/\[동탄 12\/27\]/.test(selectedTimeSlot?.name || "")) {
                          console.warn(
                            "[특강일정] 동탄 12/27 취소 일정 신청 차단:",
                            selectedTimeSlot?.name,
                          );
                          toast({
                            title: "신청할 수 없는 일정",
                            description:
                              "12월 27일 동탄 일정은 취소되었습니다.",
                            variant: "destructive",
                          });
                          return;
                        }

                        if (/\[대구 1\/9\]/.test(selectedTimeSlot?.name || "")) {
                          console.warn(
                            "[특강일정] 대구 1/9 취소 일정 신청 차단:",
                            selectedTimeSlot?.name,
                          );
                          toast({
                            title: "신청할 수 없는 일정",
                            description:
                              "1월 9일 대구 일정은 취소되었습니다.",
                            variant: "destructive",
                          });
                          return;
                        }

                        if (/\[부산 1\/10\]/.test(selectedTimeSlot?.name || "")) {
                          console.warn(
                            "[특강일정] 부산 1/10 취소 일정 신청 차단:",
                            selectedTimeSlot?.name,
                          );
                          toast({
                            title: "신청할 수 없는 일정",
                            description:
                              "1월 10일 부산 일정은 취소되었습니다.",
                            variant: "destructive",
                          });
                          return;
                        }

                        // 지역 선택 검증
                        if (!selectedClass) {
                          setRegionError(true);
                          return;
                        }
                        setRegionError(false);

                        if (isJanuaryReservation) {
                          await submitJanuaryReservation();
                          return;
                        }
                        if (isDecemberReservation) {
                          await submitDecemberReservation();
                          return;
                        }
                        if (isNovemberReservation) {
                          await submitNovemberReservation();
                          return;
                        }
                        setReservationReceipt(null);

                        const isWaitlistCta = Boolean(
                          selectedTimeSlot &&
                            (isClassFull(selectedTimeSlot.name) ||
                              hasEnrollment(selectedTimeSlot.name)),
                        );
                        // 예약대기 / 수동 계좌이체 → 기존 계좌입금 플로우
                        // 카드·간편결제 → Toss CARD
                        const useManualBank =
                          isWaitlistCta ||
                          checkoutPayMethod === "BANK_MANUAL";
                        paymentMethodIntentRef.current = useManualBank
                          ? "bank"
                          : "toss";

                        if (!useManualBank) {
                          console.log("[결제UX] 결제하기(토스 CARD) 버튼 클릭", {
                            className: selectedTimeSlot?.name,
                            price: selectedTimeSlot?.price,
                            label: paymentCtaLabel,
                            checkoutPayMethod,
                          });
                          incrementFunnelCount(3, "결제하기 버튼 클릭");
                          markFunnelStep(3);
                          void handleClassPgTestPayment();
                          return;
                        }

                        console.log("[결제UX] 계좌이체 신청/예약대기 버튼 클릭", {
                          className: selectedTimeSlot?.name,
                          price: selectedTimeSlot?.price,
                          label: paymentCtaLabel,
                          intent: paymentMethodIntentRef.current,
                          isWaitlistCta,
                          checkoutPayMethod,
                        });
                        incrementFunnelCount(3, "결제하기 버튼 클릭");
                        markFunnelStep(3);

                        // 결제 처리 시작 - 버튼 비활성화
                        setIsSubmitting(true);
                        console.log("[결제] 결제 처리 시작 - 버튼 비활성화");

                        if (selectedTimeSlot) {
                          const paymentStartedAt = new Date();
                          const contentConsent = getPaymentContentConsent();
                          setPaymentDate(paymentStartedAt);

                          // 같은 클래스 중복 신청 방지: 구글 운영/수강자 시트의 활성 신청 기준
                          const duplicateCheck =
                            await checkDuplicateForSameClass({
                              name: formData.name,
                              phone: formData.phone,
                              selectedClass: selectedTimeSlot.name,
                            });
                          if (!duplicateCheck.success) {
                            console.error(
                              "[중복방지] 구글 시트 조회 실패:",
                              duplicateCheck.error,
                            );
                            toast({
                              title: "신청 확인 실패",
                              description:
                                "기존 신청 내역을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
                              variant: "destructive",
                            });
                            setIsSubmitting(false);
                            return;
                          }
                          if (
                            duplicateCheck.success &&
                            duplicateCheck.hasDuplicate
                          ) {
                            console.log(
                              "[중복방지] 구글 시트의 동일 클래스 활성 신청 차단:",
                              {
                                className: selectedTimeSlot.name,
                                statuses: duplicateCheck.matchedStatuses,
                              },
                            );
                            toast({
                              title: "중복 신청 방지",
                              description: `같은 성함/연락처로 이미 ${getClassDisplayName(selectedTimeSlot.name)}를 신청하셨습니다. 다른 클래스는 신청 가능합니다.`,
                              variant: "destructive",
                            });
                            setIsSubmitting(false);
                            return;
                          }

                          const applicantKey = getApplicantKey(
                            selectedTimeSlot.name,
                          );
                          if (
                            applicantKey &&
                            submittedApplicantsRef.current.has(applicantKey)
                          ) {
                            console.log(
                              "[중복방지] 동일 클래스 중복 결제 시도 차단:",
                              applicantKey,
                            );
                            toast({
                              title: "중복 신청 방지",
                              description: `같은 정보로 이미 ${getClassDisplayName(selectedTimeSlot.name)}를 신청하셨습니다. 다른 클래스는 신청 가능합니다.`,
                              variant: "destructive",
                            });
                            setIsSubmitting(false);
                            return;
                          }
                          const isFull = isClassFull(selectedTimeSlot.name);
                          const hasPayment = hasEnrollment(
                            selectedTimeSlot.name,
                          );
                          const currentEnrollment =
                            getEffectiveEnrollmentCount(
                              selectedTimeSlot.name,
                              classEnrollment,
                            );
                          console.log(
                            `[결제] 클래스: ${selectedTimeSlot.name}, 현재 인원: ${currentEnrollment}, 다음 클릭 시: ${currentEnrollment + 1}번째`,
                          );

                          if (isFull || hasPayment) {
                            // 예약대기 모드 (11번째 클릭) - 예약하기 동작 (결제 프로세스 진행)
                            console.log(
                              `[예약대기] 예약대기 모드로 전환 - ${selectedTimeSlot.name} 클래스의 ${currentEnrollment + 1}번째 신청자`,
                            );
                            console.log(
                              `[예약대기] 예약 처리 시작 - 중복 클릭 방지 활성화`,
                            );

                            try {
                              // 노션 페이지가 없으면 개인정보 저장
                              let pageId = paidPageId;
                              if (!pageId) {
                                const notionResult =
                                  await submitPaidToNotion(formData);
                                if (
                                  !notionResult.success ||
                                  !notionResult.pageId
                                ) {
                                  setIsSubmitting(false);
                                  console.error(
                                    "[예약대기] Notion 저장 실패:",
                                    notionResult.error,
                                  );
                                  toast({
                                    title: "저장 실패",
                                    description:
                                      notionResult.error ||
                                      "데이터 저장 중 오류가 발생했습니다.",
                                    variant: "destructive",
                                  });
                                  return;
                                }
                                pageId = notionResult.pageId;
                                setPaidPageId(pageId);
                              }
                              if (pageId) {
                                const newOrderNumber = generateOrderNumber();
                                setOrderNumber(newOrderNumber); // 주문번호 저장
                                setPaymentStatus("예약대기"); // 예약대기 상태 설정
                                const {
                                  selectedRegion,
                                  classDate,
                                  classKey,
                                } = resolveSheetScheduleFields(selectedTimeSlot);
                                console.log(
                                  "[예약대기] 지역 정보 저장:",
                                  selectedRegion,
                                );

                                // Notion 결제 정보 업데이트
                                await updatePaymentInNotion({
                                  pageId,
                                  // 노션 표의 '가상계좌 입금 정보' 컬럼에는 상태 값만 저장 (예: 예약대기)
                                  virtualAccountInfo: "예약대기",
                                  orderNumber: newOrderNumber,
                                  selectedClass: selectedTimeSlot.name,
                                  timeSlot: `${selectedTimeSlot.session} (${selectedTimeSlot.time})`,
                                  region: selectedRegion,
                                  paymentStartedAt:
                                    paymentStartedAt.toISOString(),
                                  traffic: toTrafficRecord(trafficSource),
                                });

                                try {
                                  console.log(
                                    "[구글시트] 예약대기 행 추가 시작:",
                                    newOrderNumber,
                                  );
                                  const sheetResponse = await fetch(
                                    "/api/sheets/append",
                                    {
                                      method: "POST",
                                      headers: {
                                        "Content-Type": "application/json",
                                      },
                                      body: JSON.stringify({
                                        접수일시:
                                          formatSheetTimestamp(paymentStartedAt),
                                        신청번호: newOrderNumber,
                                        이름: formData.name,
                                        전화번호:
                                          "'" +
                                          formData.phone.replace(/-/g, ""),
                                        이메일: formData.email || "",
                                        성별:
                                          formData.gender === "male"
                                            ? "남성"
                                            : "여성",
                                        거주지역: formData.location,
                                        수영경력:
                                          formData.swimmingExperience || "",
                                        통증부위: formData.painAreas.join(", "),
                                        해결문제:
                                          getFormDataWithFocusGoals().message ||
                                          "",
                                        클래스: getSelectedClassSheetLabel(
                                          selectedTimeSlot,
                                        ),
                                        회차: formatSheetSession(
                                          selectedTimeSlot.session,
                                        ),
                                        레인: selectedTimeSlot.lane,
                                        날짜: classDate,
                                        특강지역: selectedRegion,
                                        예약상태: "예약대기",
                                        classKey,
                                        contentConsent,
                                        ...toTrafficRecord(trafficSource),
                                      }),
                                    },
                                  );

                                  const sheetResult = await sheetResponse
                                    .json()
                                    .catch(() => null);

                                  if (!sheetResponse.ok || !sheetResult?.success) {
                                    console.error(
                                      "[구글시트] 예약대기 행 추가 실패:",
                                      sheetResult?.error || sheetResponse.status,
                                    );
                                    toast({
                                      title: "구글 시트 저장 실패",
                                      description:
                                        "신청은 완료됐지만 시트 연동에 실패했습니다. 고객센터(@스윔잇)로 연락해 주세요.",
                                      variant: "destructive",
                                    });
                                  } else {
                                    console.log(
                                      "[구글시트] 예약대기 행 추가 완료:",
                                      newOrderNumber,
                                    );
                                  }
                                } catch (sheetError) {
                                  console.error(
                                    "[구글시트] 예약대기 행 추가 중 예외:",
                                    sheetError,
                                  );
                                  toast({
                                    title: "구글 시트 저장 오류",
                                    description:
                                      "신청은 완료됐지만 시트 연동 중 오류가 발생했습니다.",
                                    variant: "destructive",
                                  });
                                }

                                // 신청 인원 증가
                                setClassEnrollment((prev) => {
                                  const next = {
                                    ...prev,
                                    [selectedTimeSlot.name]:
                                      (prev[selectedTimeSlot.name] || 0) + 1,
                                  };
                                  try {
                                    localStorage.setItem(
                                      "class_enrollment_counts",
                                      JSON.stringify(next),
                                    );
                                  } catch (error) {
                                    console.log(
                                      "[카운터] 로컬 저장 실패:",
                                      error,
                                    );
                                  }
                                  return next;
                                });
                                if (applicantKey) {
                                  submittedApplicantsRef.current.add(
                                    applicantKey,
                                  );
                                  console.log(
                                    "[중복방지] 신청자 정보 저장:",
                                    applicantKey,
                                  );
                                }
                                if (hasFunnelStep(3)) {
                                  incrementFunnelCount(
                                    4,
                                    "예약완료/가상계좌 발급",
                                  );
                                  markFunnelStep(4);
                                } else {
                                  console.log(
                                    "[퍼널] 3단계 미기록 - 4단계 카운트 건너뜀",
                                  );
                                }
                                console.log(
                                  "[예약대기] 예약 처리 완료 - 4단계로 이동",
                                );
                                setStep(4);
                              }
                            } catch (error) {
                              setIsSubmitting(false); // 에러 발생 시 버튼 다시 활성화
                              console.error(
                                "[예약대기] 예약 처리 중 오류 발생:",
                                error,
                              );
                              toast({
                                title: "오류 발생",
                                description:
                                  "예약 처리 중 예기치 않은 오류가 발생했습니다. 다시 시도해주세요.",
                                variant: "destructive",
                              });
                            }
                          } else {
                            // 결제하기 모드
                            console.log(
                              `[결제] 일반 결제 모드 - ${selectedTimeSlot.name} 클래스의 ${currentEnrollment + 1}번째 신청자`,
                            );
                            console.log(
                              `[결제] 결제 처리 시작 - 중복 클릭 방지 활성화`,
                            );

                            try {
                              // 노션 페이지가 없으면 개인정보 저장
                              let pageId = paidPageId;
                              if (!pageId) {
                                const notionResult =
                                  await submitPaidToNotion(formData);
                                if (
                                  !notionResult.success ||
                                  !notionResult.pageId
                                ) {
                                  setIsSubmitting(false);
                                  console.error(
                                    "[결제] Notion 저장 실패:",
                                    notionResult.error,
                                  );
                                  toast({
                                    title: "저장 실패",
                                    description:
                                      notionResult.error ||
                                      "데이터 저장 중 오류가 발생했습니다.",
                                    variant: "destructive",
                                  });
                                  return;
                                }
                                pageId = notionResult.pageId;
                                setPaidPageId(pageId);
                              }
                              if (pageId) {
                                const newOrderNumber = generateOrderNumber();
                                setOrderNumber(newOrderNumber); // 주문번호 저장
                                setPaymentStatus("결제대기"); // 결제 전 이탈 고객 회수용 상태
                                const {
                                  selectedRegion,
                                  classDate,
                                  classKey,
                                } = resolveSheetScheduleFields(selectedTimeSlot);
                                console.log(
                                  "[결제] 지역 정보 저장:",
                                  selectedRegion,
                                );

                                // Notion 결제 정보 업데이트 (실패해도 알림톡/시트는 계속)
                                try {
                                  await updatePaymentInNotion({
                                    pageId,
                                    // 노션 표의 '가상계좌 입금 정보' 컬럼에는 상태 값만 저장 (예: 결제대기)
                                    virtualAccountInfo: "결제대기",
                                    orderNumber: newOrderNumber,
                                    selectedClass: selectedTimeSlot.name,
                                    timeSlot: `${selectedTimeSlot.session} (${selectedTimeSlot.time})`,
                                    region: selectedRegion,
                                    paymentStartedAt:
                                      paymentStartedAt.toISOString(),
                                    traffic: toTrafficRecord(trafficSource),
                                  });
                                } catch (notionPaymentError) {
                                  console.error(
                                    "[결제] Notion 결제정보 업데이트 실패(알림톡은 계속):",
                                    notionPaymentError,
                                  );
                                }

                                try {
                                  console.log(
                                    "[구글시트] 결제대기 행 추가 시작:",
                                    newOrderNumber,
                                  );
                                  const sheetResponse = await fetch(
                                    "/api/sheets/append",
                                    {
                                      method: "POST",
                                      headers: {
                                        "Content-Type": "application/json",
                                      },
                                      body: JSON.stringify({
                                        접수일시:
                                          formatSheetTimestamp(paymentStartedAt),
                                        신청번호: newOrderNumber,
                                        이름: formData.name,
                                        전화번호:
                                          "'" +
                                          formData.phone.replace(/-/g, ""),
                                        이메일: formData.email || "",
                                        성별:
                                          formData.gender === "male"
                                            ? "남성"
                                            : "여성",
                                        거주지역: formData.location,
                                        수영경력:
                                          formData.swimmingExperience || "",
                                        통증부위: formData.painAreas.join(", "),
                                        해결문제:
                                          getFormDataWithFocusGoals().message ||
                                          "",
                                        클래스: getSelectedClassSheetLabel(
                                          selectedTimeSlot,
                                        ),
                                        회차: formatSheetSession(
                                          selectedTimeSlot.session,
                                        ),
                                        레인: selectedTimeSlot.lane,
                                        날짜: classDate,
                                        특강지역: selectedRegion,
                                        예약상태: "결제대기",
                                        classKey,
                                        입금기한:
                                          formatBankTransferDeadline(
                                            paymentStartedAt,
                                          ),
                                        contentConsent,
                                        ...toTrafficRecord(trafficSource),
                                      }),
                                    },
                                  );

                                  const sheetResult = await sheetResponse
                                    .json()
                                    .catch(() => null);

                                  if (!sheetResponse.ok || !sheetResult?.success) {
                                    console.error(
                                      "[구글시트] 결제대기 행 추가 실패:",
                                      sheetResult?.error || sheetResponse.status,
                                    );
                                    toast({
                                      title: "구글 시트 저장 실패",
                                      description:
                                        "신청은 완료됐지만 시트 연동에 실패했습니다. 고객센터(@스윔잇)로 연락해 주세요.",
                                      variant: "destructive",
                                    });
                                  } else {
                                    console.log(
                                      "[구글시트] 결제대기 행 추가 완료:",
                                      newOrderNumber,
                                    );
                                  }
                                } catch (sheetError) {
                                  console.error(
                                    "[구글시트] 결제대기 행 추가 중 예외:",
                                    sheetError,
                                  );
                                  toast({
                                    title: "구글 시트 저장 오류",
                                    description:
                                      "신청은 완료됐지만 시트 연동 중 오류가 발생했습니다.",
                                    variant: "destructive",
                                  });
                                }

                                // NHN Cloud 입금 안내 알림톡 자동 발송
                                console.log("[알림톡] NHN 입금안내 발송 시작");
                                try {
                                  const depositDeadlineLabel =
                                    formatAlimtalkDepositDeadline(
                                      paymentStartedAt,
                                    );
                                  const alimtalkResponse = await fetch(
                                    "/api/nhn/send-alimtalk",
                                    {
                                      method: "POST",
                                      headers: {
                                        "Content-Type": "application/json",
                                      },
                                      body: JSON.stringify({
                                        customerName: formData.name,
                                        customerPhone: formData.phone,
                                        className:
                                          getAlimtalkClassLabel(selectedTimeSlot),
                                        depositDeadline: depositDeadlineLabel,
                                        pageId,
                                      }),
                                    },
                                  );

                                  const alimtalkResult =
                                    await alimtalkResponse.json();

                                  if (alimtalkResult.success) {
                                    console.log(
                                      "[알림톡] NHN 입금안내 발송 성공",
                                      {
                                        className: getAlimtalkClassLabel(
                                          selectedTimeSlot,
                                        ),
                                        depositDeadline: depositDeadlineLabel,
                                      },
                                    );
                                    toast({
                                      title: "입금 안내 알림톡 발송",
                                      description:
                                        "카카오 알림톡으로 입금 안내를 보냈습니다.",
                                    });
                                  } else {
                                    console.error(
                                      "[알림톡] NHN 입금안내 발송 실패:",
                                      alimtalkResult.error,
                                    );
                                    toast({
                                      title: "알림톡 발송 실패",
                                      description:
                                        alimtalkResult.error ||
                                        "입금 안내 알림톡 발송에 실패했습니다. 계좌 안내는 화면에서 확인해 주세요.",
                                      variant: "destructive",
                                    });
                                  }

                                  if (alimtalkResult?.notionLog?.attempted) {
                                    if (alimtalkResult.notionLog.success) {
                                      console.log("[알림톡] Notion 기록 성공");
                                    } else {
                                      console.error(
                                        "[알림톡] Notion 기록 실패:",
                                        alimtalkResult.notionLog.error,
                                      );
                                      toast({
                                        title: "노션 표시 실패",
                                        description:
                                          "알림톡은 처리됐지만 노션에 체크/시간 기록을 저장하지 못했습니다. 노션 컬럼명/타입(알림톡 발송, 발송 시간, 발송 실패 사유, SMS 대체 발송)을 확인해주세요.",
                                        variant: "destructive",
                                      });
                                    }
                                  } else {
                                    console.log(
                                      "[알림톡] Notion 기록 미시도(pageId 없음)",
                                    );
                                  }
                                } catch (alimtalkError) {
                                  // 알림톡 실패해도 결제는 계속 진행
                                  console.error(
                                    "[알림톡] 발송 중 오류:",
                                    alimtalkError,
                                  );
                                  toast({
                                    title: "알림톡 발송 오류",
                                    description:
                                      "입금 안내 알림톡을 보내지 못했습니다. 계좌 안내는 화면에서 확인해 주세요.",
                                    variant: "destructive",
                                  });
                                }

                                // 신청 인원 증가
                                setClassEnrollment((prev) => {
                                  const next = {
                                    ...prev,
                                    [selectedTimeSlot.name]:
                                      (prev[selectedTimeSlot.name] || 0) + 1,
                                  };
                                  try {
                                    localStorage.setItem(
                                      "class_enrollment_counts",
                                      JSON.stringify(next),
                                    );
                                  } catch (error) {
                                    console.log(
                                      "[카운터] 로컬 저장 실패:",
                                      error,
                                    );
                                  }
                                  return next;
                                });
                                if (applicantKey) {
                                  submittedApplicantsRef.current.add(
                                    applicantKey,
                                  );
                                  console.log(
                                    "[중복방지] 신청자 정보 저장:",
                                    applicantKey,
                                  );
                                }
                                if (hasFunnelStep(3)) {
                                  incrementFunnelCount(4, "가상계좌 발급");
                                  markFunnelStep(4);
                                } else {
                                  console.log(
                                    "[퍼널] 3단계 미기록 - 4단계 카운트 건너뜀",
                                  );
                                }
                                console.log(
                                  "[결제] 결제 처리 완료 - 4단계로 이동",
                                );
                                console.log(
                                  "[입금안내] 가상계좌 발급 완료 모달 열기:",
                                  {
                                    orderNumber: newOrderNumber,
                                    status: "결제대기",
                                    account: DEPOSIT_ACCOUNT_LABEL,
                                  },
                                );
                                setShowDepositModal(true);
                                setStep(4);
                              }
                            } catch (error) {
                              setIsSubmitting(false); // 에러 발생 시 버튼 다시 활성화
                              console.error(
                                "[결제] 결제 처리 중 오류 발생:",
                                error,
                              );
                              toast({
                                title: "오류 발생",
                                description:
                                  "결제 처리 중 예기치 않은 오류가 발생했습니다. 다시 시도해주세요.",
                                variant: "destructive",
                              });
                            }
                          }
                        }
                      }}
                    >
                      {isClassPgTestLoading
                        ? "결제창 여는 중..."
                        : isSubmitting
                          ? "처리 중..."
                          : paymentCtaLabel}
                    </Button>
                    </div>
                  </div>
                </div>
              </>
            ) : step === 4 ? (
              <div className="space-y-4">
                {reservationReceipt ? (
                  <div className="rounded-xl border border-emerald-200 bg-white p-6 text-center shadow-sm">
                    <h2 className="text-2xl font-bold">
                      {String(reservationReceipt?.benefitName || "").includes(
                        "1월",
                      ) || isJanuarySchedule(selectedScheduleForPayment)
                        ? "1월 사전등록이 완료되었습니다."
                        : String(reservationReceipt?.benefitName || "").includes(
                              "12월",
                            ) || isDecemberSchedule(selectedScheduleForPayment)
                          ? "12월 사전예약 등록이 완료되었습니다."
                          : "11월 우선예약 등록이 완료되었습니다."}
                    </h2>
                    <p className="mt-3 leading-7 text-gray-700">
                      {isJanuarySchedule(selectedScheduleForPayment) ||
                      String(reservationReceipt?.benefitName || "").includes(
                        "1월",
                      )
                        ? "12월 12일~15일에 할인 결제를 안내드립니다. 입력하신 연락처로 결제·신청을 안내드릴 수 있습니다."
                        : "10월 13일부터 정식 오픈되며, 입력하신 연락처로 결제·신청을 안내드릴 수 있습니다. 기존 우선예약 정보는 그대로 유지됩니다."}
                    </p>
                    {reservationReceipt.discountAmount > 0 ? (
                      <p className="mt-2 leading-7 text-gray-700">
                        {isJanuarySchedule(selectedScheduleForPayment) ||
                        String(reservationReceipt?.benefitName || "").includes(
                          "1월",
                        )
                          ? "결제 기간(12/12~12/15)에는 5,000원 할인 금액으로 결제할 수 있습니다."
                          : "오픈 기간(10/13~10/15)에는 5,000원 할인 금액으로 결제할 수 있습니다."}
                      </p>
                    ) : null}
                    {reservationReceipt.status === "예약대기" ? (
                      <p className="mt-2 text-sm leading-6 text-gray-600">
                        이번 반은 정원이 차서 대기 순서로 접수되었습니다.
                      </p>
                    ) : null}
                    <p className="mt-2 text-sm text-gray-600">지금 결제할 금액은 없습니다.</p>
                    <div className="mt-5 space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
                      <p>{selectedScheduleForPayment?.date} · {selectedScheduleForPayment?.location}</p>
                      <p>{paymentClassLabel} · {selectedTimeSlot?.time}</p>
                      {reservationReceipt.discountAmount > 0 && (
                        <p className="font-semibold text-blue-800">
                          나중에 결제 금액{" "}
                          {reservationReceipt.expectedAmount.toLocaleString()}원
                          (5,000원 할인 혜택 적용)
                        </p>
                      )}
                      <div className="flex justify-between gap-3 pt-1 text-left">
                        <span className="shrink-0 text-gray-600">주문번호</span>
                        <span className="break-all text-right font-mono text-xs font-semibold text-gray-900">
                          {reservationReceipt.orderNumber}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : paymentStatus === "예약대기" ? (
                  <div className="rounded-xl border border-purple-200 bg-white p-6 text-center shadow-sm">
                    <div className="mb-3 text-3xl">✅</div>
                    <h2 className="text-2xl font-bold text-gray-900">
                      예약 대기
                    </h2>
                    <p className="mt-3 text-lg font-bold leading-relaxed text-gray-800">
                      취소가 생기거나 다음 특강시 연락드리겠습니다.
                      <br />
                      예약해주셔서 감사합니다!
                    </p>
                  </div>
                ) : (
                  <Card className="border-orange-200 bg-orange-50 shadow-sm">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <CardTitle className="text-xl text-orange-900">
                            입금 대기
                          </CardTitle>
                          <p className="mt-1 text-sm font-semibold text-red-600">
                            아직 예약 확정 전입니다. 입금 확인 후 예약이
                            확정됩니다.
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-orange-500 px-3 py-1 text-xs font-bold text-white">
                          {paymentStatus}
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-xl bg-white p-4 text-sm shadow-sm">
                        <div className="space-y-3">
                          <div className="flex justify-between gap-3">
                            <span className="text-gray-600">계좌번호</span>
                            <span className="text-right text-lg font-bold text-red-600">
                              {DEPOSIT_ACCOUNT_LABEL}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-gray-600">예금주</span>
                            <span className="font-bold text-red-600">
                              {DEPOSIT_ACCOUNT_HOLDER}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-gray-600">입금금액</span>
                            <span className="font-bold">
                              {paymentAmountLabel}원
                            </span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-gray-600">입금기한</span>
                            <span className="text-right font-bold text-red-600">
                              {paymentDate ? getDepositDeadline() : ""}
                            </span>
                          </div>
                          <div className="border-t pt-3">
                            <div className="flex justify-between gap-3">
                              <span className="text-gray-600">선택한 클래스</span>
                              <span className="text-right font-medium">
                                {selectedTimeSlot
                                  ? selectedTimeSlot.productName
                                    ? `${selectedTimeSlot.productName}${
                                        selectedTimeSlot.strokes?.length
                                          ? ` · ${selectedTimeSlot.strokes.join("·")}`
                                          : ""
                                      }`
                                    : getClassDisplayName(selectedTimeSlot.name)
                                  : ""}
                              </span>
                            </div>
                            <div className="mt-2 flex justify-between gap-3">
                              <span className="text-gray-600">예약자명</span>
                              <span className="font-bold">{formData.name}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full border-orange-300 bg-white font-bold text-orange-700 hover:bg-orange-100"
                        onClick={() => void copyDepositAccount()}
                      >
                        계좌번호 복사하기
                      </Button>
                      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                        <p className="text-sm font-bold text-blue-900">
                          고객센터
                        </p>
                        <p className="mt-1 text-sm text-gray-700">
                          입금·결제 문의: 카카오톡{" "}
                          <span className="font-bold">@스윔잇</span>
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          className="mt-3 w-full bg-yellow-500 font-semibold text-white hover:bg-yellow-600"
                          onClick={() =>
                            window.open(
                              "https://pf.kakao.com/_dXUgn/chat",
                              "_blank",
                            )
                          }
                        >
                          ☎️ 카카오톡 문의하기
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                <Button
                  className="w-full py-6 text-lg font-semibold bg-teal-600 hover:bg-teal-700"
                  onClick={() => {
                    setStep(1);
                    setReservationReceipt(null);
                    setSelectedDate(null);
                    setSelectedClass(null);
                    setSelectedTimeSlot(null);
                    setSelectedProductType(null);
                    setDiagnosisStrokes([]);
                    setShowRegistrationForm(false);
                    setShowDepositModal(false);
                    setFormData({
                      name: "",
                      phone: "",
                      gender: "male",
                      location: "",
                      email: "",
                      painAreas: ["없음"],
                      swimmingExperience: "",
                      message: "",
                    });
                    setAgreeAll(false);
                    setAgree1(false);
                    setAgree2(false);
                    setAgree4(false);
                    setAgree5(false);
                    setAgree6(false);
                    setAgree7(false);
                    setFinalAgree(false);
                    setPaymentMethod("card");
                    setIsSubmitting(false);
                    setApplicantPageId(null);
                    setPaidPageId(null);
                    setShowSafetyModal(false);
                    setShowRefundModal(false);
                    setShowPrivacyModal(false);
                    setShowTermsModal(false);
                    setShowVideoModal(false);
                    setShowCancellationModal(false);
                    setShowWaitlistModal(false);
                    setWaitlistClass(null);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  홈으로 돌아가기
                </Button>
              </div>
            ) : null}
            </div>
          </section>
        )}
      </main>

      <Dialog
        open={showDepositModal && !reservationReceipt && paymentStatus !== "예약대기"}
        onOpenChange={(open) => {
          if (open) setShowDepositModal(true);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="top-auto bottom-0 left-0 max-h-[92vh] w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-t-2xl p-4 sm:top-[50%] sm:bottom-auto sm:left-[50%] sm:max-w-2xl sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-2xl sm:p-6"
        >
          <DialogHeader className="text-left">
            <DialogTitle className="pr-2 text-2xl font-extrabold text-gray-900">
              💳 입금 계좌가 발급되었습니다
            </DialogTitle>
            <p className="text-sm font-semibold leading-6 text-red-600">
              아직 예약 확정 전입니다.
              <br />
              아래 계좌로 입금하시면 입금 확인 후 예약이 확정됩니다.
            </p>
          </DialogHeader>

          <div className="space-y-4">
            <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4">
              <div className="space-y-3 rounded-xl bg-white p-4 text-sm shadow-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">입금 상태</span>
                  <span className="rounded-full bg-orange-500 px-3 py-1 text-xs font-bold text-white">
                    {paymentStatus}
                  </span>
                </div>
                <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-gray-600">계좌번호</span>
                  <div className="flex flex-col gap-2 sm:items-end">
                    <span className="text-lg font-extrabold text-red-600">
                      {DEPOSIT_ACCOUNT_LABEL}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-orange-300 font-bold text-orange-700 hover:bg-orange-100"
                      onClick={() => void copyDepositAccount()}
                    >
                      계좌번호 복사하기
                    </Button>
                  </div>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">예금주</span>
                  <span className="font-bold text-red-600">
                    {DEPOSIT_ACCOUNT_HOLDER}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">입금금액</span>
                  <span className="text-lg font-extrabold text-gray-900">
                    {paymentAmountLabel}원
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">입금기한</span>
                  <span className="text-right font-bold text-red-600">
                    {paymentDate ? getDepositDeadline() : ""}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-red-100 bg-red-50 p-4">
              <ul className="space-y-2 text-sm font-semibold leading-6 text-red-700">
                <li>입금자명은 신청자명과 동일해야 합니다.</li>
                <li>기한 내 미입금 시 신청은 자동 취소됩니다.</li>
                <li>입금 확인 후 예약 확정 문자를 보내드립니다.</li>
                <li>수업 안내사항은 익일 오후 2시에 발송됩니다.</li>
              </ul>
            </div>

            <details className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer font-bold text-gray-900">
                주문 상세 정보 보기
              </summary>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">주문번호</span>
                  <span className="text-right text-orange-600">
                    {orderNumber || "WC-000000000"}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">주문일시</span>
                  <span className="text-right">
                    {paymentDate ? formatOrderDate(paymentDate) : ""}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">결제방법</span>
                  <span>가상계좌</span>
                </div>
                <div className="flex justify-between gap-3 border-t pt-2">
                  <span className="text-gray-600">선택 클래스</span>
                  <span className="text-right font-medium">
                    {selectedTimeSlot
                      ? selectedTimeSlot.productName
                        ? getSelectedClassSheetLabel(selectedTimeSlot)
                        : getClassDisplayName(selectedTimeSlot.name)
                      : ""}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">시간대</span>
                  <span className="text-right text-gray-700">
                    {selectedTimeSlot
                      ? `${selectedTimeSlot.session} (${selectedTimeSlot.time})`
                      : ""}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">지역</span>
                  <span className="text-right text-gray-700">
                    {classes.find((c) => String(c.id) === selectedClass)
                      ?.location || "정보 없음"}
                  </span>
                </div>
                <div className="flex justify-between gap-3 border-t pt-2">
                  <span className="text-gray-600">예약자명</span>
                  <span className="font-bold">{formData.name}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">연락처</span>
                  <span>{formData.phone}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">성별</span>
                  <span>{formData.gender === "male" ? "남성" : "여성"}</span>
                </div>
              </div>
            </details>

            <details className="rounded-xl border border-yellow-200 bg-yellow-50 p-4">
              <summary className="cursor-pointer font-bold text-yellow-900">
                환불 정책 보기
              </summary>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm font-semibold leading-6 text-gray-900">
                <li>수업 14일 전 취소 요청시 100% 환불됩니다.</li>
                <li>자세한 환불 정책은 이용약관을 확인해주세요.</li>
              </ul>
            </details>

            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <h3 className="font-bold text-blue-900">고객센터</h3>
              <p className="mt-2 text-sm leading-6 text-gray-700">
                입금·결제·예약 문의는 카카오톡{" "}
                <span className="font-bold text-gray-900">@스윔잇</span>으로
                연락해주세요.
              </p>
              <Button
                type="button"
                size="sm"
                className="mt-3 w-full bg-yellow-500 font-semibold text-white hover:bg-yellow-600 sm:w-auto"
                onClick={() =>
                  window.open("https://pf.kakao.com/_dXUgn/chat", "_blank")
                }
              >
                ☎️ 카카오톡 문의하기
              </Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                className="h-12 border-orange-300 bg-white font-bold text-orange-700 hover:bg-orange-100"
                onClick={() => void copyDepositAccount()}
              >
                계좌번호 복사하기
              </Button>
              <Button
                type="button"
                className="h-12 bg-orange-600 font-bold text-white hover:bg-orange-700"
                onClick={() => {
                  console.log("[입금안내] 사용자가 입금 계좌 모달 확인 완료");
                  setShowDepositModal(false);
                }}
              >
                확인했습니다
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Privacy Policy Modal */}
      <Dialog open={showPrivacyModal} onOpenChange={setShowPrivacyModal}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader className="relative">
            <DialogTitle className="text-lg font-semibold">
              개인정보 수집 및 이용 동의
            </DialogTitle>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-0 top-0"
              onClick={() => setShowPrivacyModal(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </DialogHeader>

          <div className="space-y-6 text-sm">
            <div>
              <h3 className="font-bold text-base mb-2">
                1. 개인정보의 수집 및 이용 목적
              </h3>
              <p className="text-gray-600 mb-2">
                블루마인드주식회사(이하 "회사")는 다음의 목적을 위하여 개인정보를 수집하고
                이용합니다:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-gray-600">
                <li>수영 강의 예약 및 관리</li>
                <li>수강생 본인 확인 및 연락</li>
                <li>수업 일정 변경 및 취소 안내</li>
                <li>서비스 관련 중요 공지사항 전달</li>
                <li>고객 문의 및 불만 처리</li>
                <li>통계 분석 및 서비스 개선</li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                2. 수집하는 개인정보 항목
              </h3>
              <p className="text-gray-600 mb-2">
                회사는 예약 서비스 제공을 위해 다음과 같은 개인정보를
                수집합니다:
              </p>
              <div className="bg-gray-50 p-3 rounded-lg space-y-3">
                <div>
                  <p className="font-semibold text-gray-900 mb-1">
                    [필수 항목]
                  </p>
                  <p className="text-gray-600">
                    이름, 휴대폰 번호, 성별, 거주 지역, 수영 경력, 수강 목적
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-gray-900 mb-1">
                    [선택 항목]
                  </p>
                  <p className="text-gray-600">
                    차량번호 (주차 지원 시), 이메일 (추가 정보 수신 시)
                  </p>
                </div>
                <p className="text-xs text-red-600 font-medium">
                  * 필수 항목을 입력하지 않을 경우 서비스 이용이 제한될 수
                  있습니다.
                </p>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                3. 개인정보의 보유 및 이용 기간
              </h3>
              <p className="text-gray-600 mb-2">
                회사는 개인정보 수집 및 이용 목적이 달성된 후에는 해당 정보를
                지체 없이 파기합니다. 단, 다음의 경우에는 해당 기간 동안
                보관합니다:
              </p>
              <div className="space-y-3">
                <div>
                  <p className="font-semibold text-gray-900 mb-1">
                    전자상거래 등에서의 소비자보호에 관한 법률
                  </p>
                  <ul className="list-disc pl-5 text-gray-600">
                    <li>계약 또는 청약철회 등에 관한 기록: 5년</li>
                    <li>대금결제 및 재화 등의 공급에 관한 기록: 5년</li>
                    <li>소비자 불만 또는 분쟁처리에 관한 기록: 3년</li>
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-gray-900 mb-1">
                    통신비밀보호법
                  </p>
                  <ul className="list-disc pl-5 text-gray-600">
                    <li>웹사이트 방문 기록: 3개월</li>
                  </ul>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                4. 개인정보의 제3자 제공
              </h3>
              <p className="text-gray-600 mb-3">
                회사는 원칙적으로 고객의 개인정보를 외부에 제공하지 않습니다.
                다만, 다음의 경우는 예외로 합니다:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-gray-600 mb-4">
                <li>고객이 사전에 동의한 경우</li>
                <li>
                  법령의 규정에 의거하거나, 수사 목적으로 법령에 정해진 절차와
                  방법에 따라 수사기관의 요구가 있는 경우
                </li>
                <li>
                  서비스 제공을 위해 필요한 경우 (결제 대행사, 배송업체 등)
                </li>
              </ul>

              <p className="font-semibold text-gray-900 mb-2">
                [제3자 제공 현황]
              </p>
              <div className="overflow-x-auto rounded-lg border text-xs">
                <table className="min-w-[520px] w-full border-collapse text-left">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="p-2 border-r font-bold">제공받는 자</th>
                      <th className="p-2 border-r font-bold">제공 목적</th>
                      <th className="p-2 font-bold">제공 항목</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    <tr>
                      <td className="p-2 border-r">PG사 (결제 대행)</td>
                      <td className="p-2 border-r">결제 처리</td>
                      <td className="p-2">이름, 연락처, 결제 정보</td>
                    </tr>
                    <tr>
                      <td className="p-2 border-r">알림톡 발송 업체</td>
                      <td className="p-2 border-r">예약 확인 알림</td>
                      <td className="p-2">이름, 연락처, 예약 정보</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                5. 개인정보의 파기 절차 및 방법
              </h3>
              <div className="space-y-3">
                <div>
                  <p className="font-semibold text-gray-900 mb-1">
                    [파기 절차]
                  </p>
                  <p className="text-gray-600 leading-relaxed">
                    이용자가 입력한 정보는 목적 달성 후 내부 방침 및 관련 법령에
                    따라 일정 기간 저장된 후 파기됩니다.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-gray-900 mb-1">
                    [파기 방법]
                  </p>
                  <ul className="list-disc pl-5 text-gray-600">
                    <li>
                      전자적 파일 형태: 복구 및 재생이 불가능한 기술적 방법을
                      사용하여 완전 삭제
                    </li>
                    <li>종이 문서: 분쇄기로 분쇄하거나 소각</li>
                  </ul>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                6. 이용자 및 법정대리인의 권리와 행사 방법
              </h3>
              <p className="text-gray-600 mb-2">
                이용자는 언제든지 다음과 같은 권리를 행사할 수 있습니다:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-gray-600 mb-3">
                <li>개인정보 열람 요구</li>
                <li>개인정보 정정·삭제 요구</li>
                <li>개인정보 처리 정지 요구</li>
              </ul>
              <p className="text-gray-600 leading-relaxed bg-blue-50 p-3 rounded-lg">
                권리 행사는 고객센터(
                <span className="font-bold">010-3904-1018</span>) 또는 이메일(
                <span className="font-bold">toptier1018@gmail.com</span>)을 통해
                하실 수 있으며, 회사는 이에 대해 지체 없이 조치하겠습니다.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                7. 개인정보 보호책임자
              </h3>
              <div className="bg-gray-50 p-3 rounded-lg space-y-1 text-gray-600">
                <p>
                  <span className="font-bold text-gray-900">이름:</span> 김세란
                </p>
                <p>
                  <span className="font-bold text-gray-900">직책:</span> 총괄
                </p>
                <p>
                  <span className="font-bold text-gray-900">연락처:</span>{" "}
                  010-3904-1018
                </p>
                <p>
                  <span className="font-bold text-gray-900">이메일:</span>{" "}
                  toptier1018@gmail.com
                </p>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                8. 개인정보 처리방침 변경
              </h3>
              <p className="text-gray-600 leading-relaxed">
                이 개인정보처리방침은 법령, 정책 또는 보안기술의 변경에 따라
                내용의 추가, 삭제 및 수정이 있을 시에는 변경사항의 시행 3일
                전부터 웹사이트를 통하여 공지할 것입니다.
              </p>
            </div>

            <div className="pt-4 border-t text-xs text-gray-500">
              <p className="font-bold">부칙</p>
              <p>본 방침은 2026년 1월 1일부터 시행됩니다.</p>
            </div>
          </div>

          <Button
            className="w-full bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => setShowPrivacyModal(false)}
          >
            확인
          </Button>
        </DialogContent>
      </Dialog>

      {/* Terms of Service Modal */}
      <Dialog open={showTermsModal} onOpenChange={setShowTermsModal}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader className="relative">
            <DialogTitle className="text-lg font-semibold">
              서비스 이용약관
            </DialogTitle>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-0 top-0"
              onClick={() => setShowTermsModal(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </DialogHeader>

          <div className="space-y-6 text-sm">
            <div>
              <h3 className="font-bold text-base mb-2">제1조 (목적)</h3>
              <p className="text-gray-600 leading-relaxed">
                본 약관은 블루마인드주식회사(이하 "회사")가 제공하는 수영 강의 예약
                서비스(이하 "서비스")의 이용과 관련하여 회사와 이용자의 권리,
                의무 및 책임사항을 규정함을 목적으로 합니다.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">제2조 (용어의 정의)</h3>
              <ul className="list-disc pl-5 space-y-2 text-gray-600">
                <li>
                  "서비스"란 회사가 제공하는 수영 강의 예약 및 관련 부가
                  서비스를 말합니다.
                </li>
                <li>
                  "이용자"란 본 약관에 따라 회사가 제공하는 서비스를 이용하는
                  고객을 말합니다.
                </li>
                <li>"강의"란 회사가 제공하는 수영 교육 프로그램을 말합니다.</li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                제3조 (서비스의 제공)
              </h3>
              <p className="text-gray-600 mb-2">
                회사는 다음과 같은 서비스를 제공합니다:
              </p>
              <ul className="list-disc pl-5 space-y-2 text-gray-600">
                <li>수영 강의 예약 및 결제 서비스</li>
                <li>강의 일정 안내 및 변경 알림</li>
                <li>수영 관련 정보 제공</li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">제4조 (서비스 이용)</h3>
              <ul className="list-disc pl-5 space-y-2 text-gray-600">
                <li>
                  서비스 이용은 회사의 업무상 또는 기술상 특별한 지장이 없는 한
                  연중무휴, 1일 24시간을 원칙으로 합니다.
                </li>
                <li>
                  회사는 시스템 정기점검, 서버 증설 및 교체 등의 사유로 서비스를
                  일시 중단할 수 있으며, 이 경우 사전에 공지합니다.
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">제5조 (예약 및 결제)</h3>
              <ul className="list-disc pl-5 space-y-2 text-gray-600">
                <li>
                  강의 예약은 웹사이트를 통해 진행되며, 결제 완료 시 예약이
                  확정됩니다.
                </li>
                <li>
                  결제는 신용카드, 계좌이체 등 회사가 정한 방법으로 진행됩니다.
                </li>
                <li>
                  예약 확정 후 이용자의 연락처로 예약 확인 알림톡이 발송됩니다.
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                제6조 (이용자의 의무)
              </h3>
              <ul className="list-disc pl-5 space-y-2 text-gray-600">
                <li>
                  이용자는 정확한 정보를 제공해야 하며, 허위 정보 제공 시 예약이
                  취소될 수 있습니다.
                </li>
                <li>이용자는 강의 시작 30분 전까지 도착해야 합니다.</li>
                <li>이용자는 강사의 안전 지침을 준수해야 합니다.</li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">제7조 (회사의 의무)</h3>
              <ul className="list-disc pl-5 space-y-2 text-gray-600">
                <li>
                  회사는 안전하고 질 높은 강의를 제공하기 위해 노력합니다.
                </li>
                <li>
                  회사는 이용자의 개인정보를 보호하며, 관련 법령을 준수합니다.
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                제8조 (개인정보 보호)
              </h3>
              <p className="text-gray-600 leading-relaxed">
                회사는 이용자의 개인정보를 보호하기 위해 개인정보보호법 및 관련
                법령을 준수하며, 개인정보처리방침에 따라 이용자의 개인정보를
                처리합니다.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">제9조 (면책)</h3>
              <ul className="list-disc pl-5 space-y-2 text-gray-600">
                <li>
                  회사는 천재지변, 전쟁, 기타 불가항력으로 인하여 서비스를
                  제공할 수 없는 경우 책임이 면제됩니다.
                </li>
                <li>
                  회사는 이용자의 귀책사유로 인한 서비스 이용 장애에 대하여
                  책임을 지지 않습니다.
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">제10조 (분쟁 해결)</h3>
              <p className="text-gray-600 leading-relaxed">
                서비스 이용과 관련하여 발생한 분쟁은 회사와 이용자 간의 협의를
                통해 해결함을 원칙으로 하며, 협의가 이루어지지 않을 경우 관련
                법령 및 회사 소재지 법원의 관할에 따릅니다.
              </p>
            </div>

            <div className="pt-4 border-t text-xs text-gray-500">
              <p className="font-bold">부칙</p>
              <p>본 약관은 2026년 1월 1일부터 시행됩니다.</p>
            </div>
          </div>

          <Button
            className="w-full bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => setShowTermsModal(false)}
          >
            확인
          </Button>
        </DialogContent>
      </Dialog>

      <VideoConsentDialog
        open={showVideoModal}
        kind={videoConsentKind}
        onOpenChange={setShowVideoModal}
      />

      {/* Swimming Activity Safety and Liability Modal */}
      <Dialog open={showSafetyModal} onOpenChange={setShowSafetyModal}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader className="relative">
            <DialogTitle className="text-lg font-semibold">
              수영 활동 안전 및 면책 동의
            </DialogTitle>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-0 top-0"
              onClick={() => setShowSafetyModal(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </DialogHeader>

          <div className="space-y-6 text-sm">
            <Alert className="bg-orange-50 border-orange-200">
              <AlertTriangle className="h-4 w-4 text-orange-600" />
              <AlertDescription className="text-orange-900 text-xs ml-2">
                ⚠️ 본 동의서는 수영 활동의 안전을 위한 중요한 문서입니다. 수영
                강의 참여 전 반드시 숙지하시기 바랍니다.
              </AlertDescription>
            </Alert>

            <div>
              <h3 className="font-bold text-base mb-2">
                1. 수영 활동의 위험성 인지
              </h3>
              <p className="text-gray-600 mb-3 leading-relaxed">
                수강생은 수영이 다음과 같은 위험을 포함할 수 있음을 충분히
                인지하고 이해합니다:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
                  <p className="font-bold text-blue-900 mb-2 flex items-center gap-1">
                    🌊 수상 활동 관련 위험
                  </p>
                  <ul className="text-xs text-blue-700 space-y-1 list-disc pl-4">
                    <li>익수 및 호흡 곤란</li>
                    <li>수영 중 근육 경련</li>
                    <li>과호흡 및 저체온증</li>
                    <li>수중 시야 확보 어려움으로 인한 충돌</li>
                  </ul>
                </div>
                <div className="bg-indigo-50 p-3 rounded-lg border border-indigo-100">
                  <p className="font-bold text-indigo-900 mb-2 flex items-center gap-1">
                    🏊 신체 활동 관련 위험
                  </p>
                  <ul className="text-xs text-indigo-700 space-y-1 list-disc pl-4">
                    <li>근육 및 관절 부상</li>
                    <li>미끄러짐으로 인한 낙상</li>
                    <li>과도한 운동으로 인한 탈진</li>
                    <li>기존 건강 상태의 악화 가능성</li>
                  </ul>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                2. 건강 상태 고지 의무
              </h3>
              <p className="text-gray-600 mb-3 leading-relaxed">
                수강생은 다음 사항을 강사에게 반드시 사전에 고지해야 합니다:
              </p>
              <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                <p className="font-bold text-gray-900 mb-3 text-xs">
                  [필수 고지 사항]
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-4">
                  <div className="space-y-1">
                    <p className="font-bold text-gray-800 text-xs">
                      심혈관계 질환
                    </p>
                    <p className="text-xs leading-5 text-gray-600">
                      심장 질환, 고혈압, 부정맥
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-gray-800 text-xs">
                      호흡기 질환
                    </p>
                    <p className="text-xs leading-5 text-gray-600">
                      천식, 폐 질환, 호흡기 알레르기
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-gray-800 text-xs">기타 질환</p>
                    <p className="text-xs leading-5 text-gray-600">
                      당뇨병, 간질, 척추/관절 질환
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-gray-800 text-xs">특이사항</p>
                    <p className="text-xs leading-5 text-gray-600">
                      최근 수술 이력, 임신 여부, 약물 복용 중
                    </p>
                  </div>
                </div>
              </div>
              <p className="text-xs text-red-600 mt-3 font-bold">
                ⚠️ 중요: 건강 상태를 고지하지 않아 발생한 사고에 대해서는 회사가
                책임을 지지 않습니다.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">3. 안전 수칙 준수</h3>
              <div className="space-y-3">
                {[
                  {
                    title: "준비운동 및 정리운동 참여",
                    desc: "강의 시작 전후 반드시 준비운동과 정리운동에 참여합니다.",
                  },
                  {
                    title: "강사의 안전 지시 이행",
                    desc: "강사의 모든 안전 지침과 주의사항을 즉시 따릅니다.",
                  },
                  {
                    title: "능력 범위 내 활동",
                    desc: "본인의 체력 및 수영 능력 범위 내에서만 활동합니다.",
                  },
                  {
                    title: "이상 증상 즉시 알림",
                    desc: "수영 중 어지러움, 호흡곤란 등 이상 증상 발생 시 즉시 강사에게 알립니다.",
                  },
                  {
                    title: "수영장 규칙 준수",
                    desc: "수영장 내 뛰지 않기, 다이빙 금지 구역 준수 등 수영장 규칙을 지킵니다.",
                  },
                  {
                    title: "음주 후 참여 금지",
                    desc: "음주 상태에서는 절대 수영에 참여하지 않습니다.",
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="flex gap-3 items-start border-b border-gray-100 pb-2"
                  >
                    <span className="bg-primary/10 text-primary rounded-full w-5 h-5 flex items-center justify-center text-xs shrink-0 font-bold">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="font-bold text-gray-900 text-xs">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-5 text-gray-500">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">4. 면책 사항</h3>
              <ul className="space-y-2">
                {[
                  "수강생이 건강 상태를 고지하지 않아 발생한 사고",
                  "수강생이 안전 수칙을 위반하여 발생한 사고",
                  "수강생의 고의 또는 중대한 과실로 인한 사고",
                  "천재지변, 전쟁 등 불가항력적 사유로 인한 사고",
                  "수강생 간 충돌 등 제3자의 행위로 인한 사고",
                ].map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-gray-600 text-xs"
                  >
                    <span className="text-gray-300 mt-1">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">
                5. 회사의 안전 관리 의무
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                  <p className="font-bold text-gray-900 text-xs mb-2 flex items-center gap-1">
                    👨‍🏫 인력 관리
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-gray-500">
                    <li>자격증 보유 강사 배치</li>
                    <li>정기적인 안전 교육 실시</li>
                    <li>응급처치 교육 이수</li>
                  </ul>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                  <p className="font-bold text-gray-900 text-xs mb-2 flex items-center gap-1">
                    🛟 안전 장비
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-gray-500">
                    <li>구명 장비 구비</li>
                    <li>응급 의료 키트 비치</li>
                    <li>장비 정기 점검 실시</li>
                  </ul>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                  <p className="font-bold text-gray-900 text-xs mb-2 flex items-center gap-1">
                    📋 매뉴얼 운영
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-gray-500">
                    <li>응급 상황 대응 매뉴얼</li>
                    <li>사고 보고 체계 구축</li>
                    <li>정기 안전 훈련</li>
                  </ul>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                  <p className="font-bold text-gray-900 text-xs mb-2 flex items-center gap-1">
                    🏊 시설 관리
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-gray-500">
                    <li>수질 정기 검사</li>
                    <li>시설 안전 점검</li>
                    <li>미끄럼 방지 조치</li>
                  </ul>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">6. 긴급 상황 대응</h3>
              <div className="bg-red-50 p-4 rounded-lg border border-red-100">
                <p className="font-bold text-red-900 text-xs mb-3 flex items-center gap-1">
                  🚨 긴급 상황 발생 시 행동 요령
                </p>
                <div className="space-y-2 text-xs leading-5 text-red-800">
                  <p>
                    <span className="font-bold">1단계:</span> 즉시 수영을
                    중단하고 안전한 곳으로 이동
                  </p>
                  <p>
                    <span className="font-bold">2단계:</span> 강사 또는 인근
                    스태프에게 즉시 알림
                  </p>
                  <p>
                    <span className="font-bold">3단계:</span> 강사의 지시에 따라
                    행동
                  </p>
                  <p>
                    <span className="font-bold">4단계:</span> 필요시 119 신고
                    (강사가 진행)
                  </p>
                </div>
                <div className="mt-4 pt-4 border-t border-red-200 space-y-2">
                  <p className="font-bold text-red-900 text-xs flex items-center gap-1">
                    📞 긴급 연락처
                  </p>
                  <div className="grid grid-cols-1 gap-2 text-xs leading-5 text-red-700 sm:grid-cols-2">
                    <p>수영장 관리실: [수영장별 안내]</p>
                    <p>강사 연락처: [현장 안내]</p>
                    <p>회사 상황실: 010-3904-1018</p>
                    <p>응급 상황: 119</p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">7. 보험 안내</h3>
              <div className="bg-gray-50 p-4 rounded-lg space-y-2 text-gray-600">
                <p className="text-xs leading-relaxed">
                  회사는 다음과 같은 보험에 가입되어 있습니다:
                </p>
                <ul className="list-disc space-y-1 pl-4 text-xs font-medium leading-5">
                  <li>시설 배상책임보험: 시설 결함으로 인한 사고 보장</li>
                  <li>강사 배상책임보험: 강사의 과실로 인한 사고 보장</li>
                </ul>
                <p className="mt-2 text-[11px] leading-relaxed text-gray-500 sm:text-xs">
                  * 수강생 개인의 건강 상태나 귀책사유로 인한 사고는 보험 적용
                  대상이 아닙니다. 개인 상해보험 가입을 권장합니다.
                </p>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">8. 동의 철회</h3>
              <p className="text-gray-600 leading-relaxed">
                본 동의는 수강생이 수영 강의에 참여하는 동안 유효하며, 수강을
                중단할 경우 자동으로 효력이 상실됩니다.
              </p>
            </div>

            <div className="bg-primary/5 p-4 rounded-lg border border-primary/10">
              <p className="font-bold text-primary text-xs mb-2">
                📌 최종 확인 사항
              </p>
              <p className="text-xs font-medium leading-5 text-gray-700">
                본인은 위의 모든 내용을 충분히 숙지하였으며, 수영 활동의
                위험성을 이해하고 안전 수칙을 준수할 것을 약속합니다. 또한 건강
                상태를 정확히 고지하였으며, 고지하지 않은 사항으로 인한 사고에
                대해서는 본인이 책임질 것을 확인합니다.
              </p>
            </div>

            <div className="flex flex-col gap-1 border-t pt-2 text-[11px] leading-4 text-gray-500 sm:flex-row sm:items-center sm:justify-between sm:text-xs">
              <p>본 동의서는 2026년 1월 1일부터 시행됩니다.</p>
              <p className="font-bold">부칙</p>
            </div>
          </div>

          <Button
            className="w-full bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => setShowSafetyModal(false)}
          >
            확인
          </Button>
        </DialogContent>
      </Dialog>

      {/* Cancellation and Refund Policy Modal */}
      <Dialog open={showRefundModal} onOpenChange={setShowRefundModal}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader className="relative">
            <DialogTitle className="text-base md:text-lg font-bold flex items-center gap-2">
              <span className="text-blue-600">🏊</span>
              스윔잇 수영 특강 환불 및 참가 규정
            </DialogTitle>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-0 top-0"
              onClick={() => setShowRefundModal(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            {/* 1. 개요 */}
            <div className="bg-blue-50 p-3 md:p-4 rounded-lg border border-blue-200">
              <h3 className="font-bold text-sm md:text-base mb-2 text-blue-900">
                1. 환불 정책 개요
              </h3>
              <p className="text-xs md:text-sm text-gray-700 leading-relaxed">
                본 규정은 스윔잇이 운영하는 모든 수영 특강 예약 서비스에
                적용됩니다. 환불 가능 여부는{" "}
                <span className="font-bold">특강일을 기준으로 역산</span>하여
                산정됩니다.
              </p>
            </div>

            {/* 2. 환불 규정 */}
            <div>
              <h3 className="font-bold text-sm md:text-base mb-2">
                2. 환불 규정
              </h3>
              <div className="space-y-2 md:space-y-3">
                <div className="bg-green-50 p-3 rounded-lg border-2 border-green-200">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Calendar className="h-4 w-4 md:h-5 md:w-5 text-green-600 flex-shrink-0" />
                    <p className="font-bold text-xs md:text-sm text-green-900">
                      📅 특강일 14일 전까지 (D-14 이전)
                    </p>
                  </div>
                  <p className="text-sm md:text-base font-bold text-green-700 mb-1.5">
                    ✅ 결제 금액의 100% 전액 환불
                  </p>
                  <p className="text-xs md:text-sm text-green-700 leading-relaxed">
                    취소 신청 시 등록한 계좌로 환불 처리
                  </p>
                </div>

                <div className="bg-red-50 p-3 rounded-lg border-2 border-red-200">
                  <div className="flex items-center gap-2 mb-1.5">
                    <AlertTriangle className="h-4 w-4 md:h-5 md:w-5 text-red-600 flex-shrink-0" />
                    <p className="font-bold text-xs md:text-sm text-red-900">
                      📅 특강일 14일 이내 (D-14 포함)
                    </p>
                  </div>
                  <p className="text-sm md:text-base font-bold text-red-700 mb-1.5">
                    ❌ 환불 불가
                  </p>
                  <p className="text-xs md:text-sm text-red-700 leading-relaxed">
                    특강 준비를 위한 수영장 대관비 및 강사료가 확정되어 환불이
                    불가합니다.
                  </p>
                </div>
              </div>
            </div>

            {/* 3. 일정 변경 및 대기자 배정 */}
            <div className="border-t pt-3">
              <h3 className="font-bold text-sm md:text-base mb-2">
                3. 일정 변경(이월) 및 대기자 배정 운영 원칙
              </h3>
              <p className="text-xs text-gray-600 mb-2">
                환불 불가 기간 내 취소 요청 시, 아래 기준에 따라 운영됩니다.
              </p>

              <div className="space-y-2">
                {/* D-7 이전 */}
                <div className="bg-blue-50 p-2.5 md:p-3 rounded-lg border border-blue-200">
                  <p className="font-bold text-xs md:text-sm text-blue-900 mb-1.5">
                    ① 특강일 7일 전까지 (D-7 이전)
                  </p>
                  <ul className="space-y-1 text-xs text-gray-700">
                    <li className="flex items-start gap-1.5">
                      <span className="text-blue-600 mt-0.5">•</span>
                      <span>
                        <span className="font-semibold">1회에 한해</span> 다음
                        기수로 일정 변경(이월) 가능
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="text-blue-600 mt-0.5">•</span>
                      <span>재이월 불가</span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="text-blue-600 mt-0.5">•</span>
                      <span>
                        차기 특강 일정이 확정되지 않은 경우, 해당 기수 우선
                        등록권 부여
                      </span>
                    </li>
                  </ul>
                </div>

                {/* D-5 이내 */}
                <div className="bg-red-50 p-2.5 md:p-3 rounded-lg border border-red-200">
                  <p className="font-bold text-xs md:text-sm text-red-900 mb-1.5">
                    ② 특강일 5일 이내 (D-5 포함)
                  </p>
                  <ul className="space-y-1 text-xs text-gray-700 mb-2">
                    <li className="flex items-start gap-1.5">
                      <span className="text-red-600 mt-0.5">•</span>
                      <span className="font-semibold">
                        환불 및 일정 변경 불가
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="text-red-600 mt-0.5">•</span>
                      <span>
                        단, 아래 긴급 상황에 해당하는 경우 증빙 제출 시 1회에
                        한해 일정 변경 가능
                      </span>
                    </li>
                  </ul>

                  <div className="bg-white p-2 md:p-2.5 rounded border border-red-100">
                    <p className="font-bold text-xs text-red-800 mb-1.5">
                      🔹 인정 가능한 긴급 상황 예시
                    </p>
                    <ul className="space-y-1 text-xs text-gray-600">
                      <li className="flex items-start gap-1">
                        <span className="mt-0.5">·</span>
                        <span>본인의 입원 또는 응급 치료가 필요한 사고</span>
                      </li>
                      <li className="flex items-start gap-1">
                        <span className="mt-0.5">·</span>
                        <span>법정 감염병 확진(격리 통지서 제출 가능 시)</span>
                      </li>
                      <li className="flex items-start gap-1">
                        <span className="mt-0.5">·</span>
                        <span>
                          직계가족(부모, 배우자, 자녀)의 사망 또는 중대한 사고
                        </span>
                      </li>
                      <li className="flex items-start gap-1">
                        <span className="mt-0.5">·</span>
                        <span>
                          천재지변, 항공/열차 결항 등으로 이동이 물리적으로
                          불가능한 경우
                        </span>
                      </li>
                    </ul>
                    <div className="mt-2 pt-2 border-t border-red-100 space-y-0.5 text-xs text-gray-500 leading-relaxed">
                      <p>
                        ※ 단순 개인 일정 변경, 업무 일정 충돌, 단순 컨디션 난조
                        등은 인정되지 않습니다.
                      </p>
                      <p>
                        ※ 증빙 자료는 문자, 이메일, 카카오톡 등을 통해 제출해야
                        합니다.
                      </p>
                      <p>
                        ※ 허위 사유 제출 시 향후 특강 참여가 제한될 수 있습니다.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. 참가 원칙 */}
            <div className="border-t pt-3">
              <h3 className="font-bold text-sm md:text-base mb-2">
                4. 참가 원칙
              </h3>
              <div className="bg-gray-50 p-2.5 md:p-3 rounded-lg">
                <ul className="space-y-1.5 text-xs md:text-sm text-gray-700">
                  <li className="flex items-start gap-2">
                    <User className="h-4 w-4 text-gray-600 mt-0.5 flex-shrink-0" />
                    <span>
                      <span className="font-semibold">
                        결제자 본인 참석 원칙
                      </span>
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <X className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
                    <span>양도 및 대리 참석 불가</span>
                  </li>
                </ul>
                <p className="text-xs text-gray-500 mt-2">
                  ※ 단, 제3항에 따른 운영자 승인 절차를 거친 경우에 한해
                  처리됩니다.
                </p>
              </div>
            </div>

            {/* 5. 환불 처리 */}
            <div className="border-t pt-3">
              <h3 className="font-bold text-sm md:text-base mb-2">
                5. 환불 처리
              </h3>
              <div className="bg-gray-50 p-2.5 md:p-3 rounded-lg space-y-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-gray-700" />
                  <p className="font-semibold text-xs md:text-sm text-gray-900">
                    처리 절차
                  </p>
                </div>
                <ul className="space-y-1 text-xs text-gray-600 ml-6">
                  <li>• 취소 접수일 기준 3~5 영업일 이내 환불 처리</li>
                  <li>• 환불 계좌는 취소 신청 시 등록</li>
                  <li>• 이체 수수료는 주최 측 부담</li>
                </ul>
                <p className="text-xs text-gray-500 mt-1.5">
                  ※ 카드 결제의 경우 카드사 정책에 따라 반영 시점이 상이할 수
                  있습니다.
                </p>
              </div>
            </div>

            {/* 6. 환불 불가 사유 */}
            <div className="border-t pt-3">
              <h3 className="font-bold text-sm md:text-base mb-2">
                6. 환불 불가 사유
              </h3>
              <p className="text-xs md:text-sm text-gray-600 mb-2">
                다음의 경우 환불이 불가합니다:
              </p>
              <ul className="space-y-1 text-xs md:text-sm text-gray-700 ml-4">
                <li className="flex items-start gap-2">
                  <span className="text-red-600 mt-0.5">•</span>
                  <span>특강일 14일 이내 취소</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 mt-0.5">•</span>
                  <span>참가자의 무단 불참(No-show)</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 mt-0.5">•</span>
                  <span>개인 사정(건강, 일정 변경 등)에 따른 불참</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 mt-0.5">•</span>
                  <span>당일 지각 또는 중도 퇴장</span>
                </li>
              </ul>
            </div>

            {/* 7. 문의 안내 */}
            <div className="border-t pt-3">
              <h3 className="font-bold text-sm md:text-base mb-2">
                7. 문의 안내
              </h3>
              <div className="bg-yellow-50 p-2.5 md:p-3 rounded-lg border border-yellow-200">
                <p className="text-xs md:text-sm text-gray-700 mb-2">
                  취소 및 환불 문의는 아래 채널을 통해 접수해 주시기 바랍니다.
                </p>
                <ul className="space-y-1 text-xs md:text-sm text-gray-700">
                  <li className="flex items-center gap-2">
                    <MessageCircle className="h-3.5 w-3.5 md:h-4 md:w-4 text-yellow-600 flex-shrink-0" />
                    <span>스윔잇 카카오톡 채팅방</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <MessageSquare className="h-3.5 w-3.5 md:h-4 md:w-4 text-yellow-600 flex-shrink-0" />
                    <span>스윔잇 커뮤니티 카페</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 md:h-4 md:w-4 text-yellow-600 flex-shrink-0" />
                    <span>특강 주최자 개별 연락</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* 중요 안내 박스 */}
            <div className="bg-gradient-to-r from-yellow-50 to-orange-50 p-3 md:p-4 rounded-lg border-2 border-yellow-300">
              <p className="font-bold text-sm md:text-base text-gray-900 mb-2 flex items-center gap-2">
                <span>⚠️</span>
                <span>중요 안내</span>
              </p>
              <ul className="space-y-1.5 md:space-y-2 text-xs md:text-sm text-gray-800">
                <li className="flex items-start gap-2 leading-relaxed">
                  <Check className="h-3.5 w-3.5 md:h-4 md:w-4 text-green-600 mt-0.5 flex-shrink-0" />
                  <span>
                    <span className="font-bold">특강일 14일 전까지:</span> 100%
                    환불 가능
                  </span>
                </li>
                <li className="flex items-start gap-2 leading-relaxed">
                  <X className="h-3.5 w-3.5 md:h-4 md:w-4 text-red-600 mt-0.5 flex-shrink-0" />
                  <span>
                    <span className="font-bold">특강일 14일 이내:</span> 환불
                    불가
                  </span>
                </li>
                <li className="flex items-start gap-2 leading-relaxed">
                  <RefreshCw className="h-3.5 w-3.5 md:h-4 md:w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                  <span>
                    <span className="font-bold">7일 전까지</span> 1회 이월 가능
                  </span>
                </li>
                <li className="flex items-start gap-2 leading-relaxed">
                  <AlertTriangle className="h-3.5 w-3.5 md:h-4 md:w-4 text-red-600 mt-0.5 flex-shrink-0" />
                  <span>
                    <span className="font-bold">5일 이내</span> 환불·이월 불가
                    (긴급 상황 제외)
                  </span>
                </li>
                <li className="flex items-start gap-2 leading-relaxed">
                  <User className="h-3.5 w-3.5 md:h-4 md:w-4 text-gray-600 mt-0.5 flex-shrink-0" />
                  <span>
                    <span className="font-bold">결제자 본인만</span> 참석 가능
                  </span>
                </li>
              </ul>
            </div>

            {/* 참고 사항 */}
            <div className="text-xs leading-relaxed bg-gray-50 p-2.5 md:p-3 rounded border border-gray-200">
              <p className="font-bold mb-1.5 text-gray-700">[참고 사항]</p>
              <p className="mb-1.5 text-gray-600">
                스윔잇 수영 특강은 소수 정원으로 운영되며, 수영장 대관비 및
                강사료는{" "}
                <span className="font-semibold">
                  특강일 기준 14일 전 최종 확정
                </span>
                됩니다.
              </p>
              <p className="text-gray-600">
                이에 따라 준비 비용이 확정된 이후에는 환불이 제한되는 점 양해
                부탁드립니다.
              </p>
            </div>

            {/* 부칙 */}
            <div className="text-xs text-gray-500 border-t pt-2">
              <p className="font-bold text-gray-700 mb-1">부칙</p>
              <p>본 규정은 2026년 1월 1일부터 시행됩니다.</p>
            </div>
          </div>

          <Button
            className="w-full bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => setShowRefundModal(false)}
          >
            확인
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showCancellationModal}
        onOpenChange={setShowCancellationModal}
      >
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              강의 취소 가능성 안내
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-6 text-sm">
            {/* 1. 강의 취소 사유 */}
            <div>
              <h3 className="font-semibold mb-2">1. 강의 취소 사유</h3>
              <p className="text-gray-700 mb-2">
                다음의 경우 예약된 강의가 취소될 수 있습니다:
              </p>
              <ul className="list-disc list-inside space-y-1 text-gray-700 ml-2">
                <li>기상 악화: 폭우, 태풍, 폭설 등으로 인한 안전 문제</li>
                <li>수영장 시설 문제: 수질 문제, 시설 고장, 긴급 보수 등</li>
                <li>강사 사정: 강사의 급병, 사고 등 불가피한 사유</li>
                <li>
                  최소 인원 미달: 그룹 강의의 경우 최소 인원 미달 시 (사전 공지)
                </li>
                <li>기타 불가항력: 천재지변, 감염병 확산 등</li>
              </ul>
            </div>

            {/* 2. 취소 안내 방법 */}
            <div>
              <h3 className="font-semibold mb-2">2. 취소 안내 방법</h3>
              <p className="text-gray-700 mb-2">
                강의 취소 시 다음과 같이 안내됩니다:
              </p>
              <ul className="list-disc list-inside space-y-1 text-gray-700 ml-2">
                <li>카카오톡 알림톡 발송</li>
                <li>SMS 문자 메시지 발송</li>
                <li>전화 연락 (긴급 상황 시)</li>
              </ul>
              <p className="text-xs text-gray-600 mt-2">
                * 가능한 한 강의 시작 최소 3시간 전에 안내드리기 위해
                노력합니다.
              </p>
            </div>

            {/* 3. 취소 시 조치 */}
            <div>
              <h3 className="font-semibold mb-2">3. 취소 시 조치</h3>
              <p className="text-gray-700 mb-2">
                수강생은 다음 중 선택할 수 있습니다:
              </p>
              <ul className="list-disc list-inside space-y-1 text-gray-700 ml-2">
                <li>전액 환불: 결제 금액 100% 환불</li>
                <li>일정 변경: 다른 가능한 날짜로 무료 변경</li>
                <li>
                  크레딧 적립: 다음 강의 예약 시 사용 가능한 크레딧으로 보관
                </li>
              </ul>
            </div>

            {/* 4. 환불 처리 */}
            <div>
              <h3 className="font-semibold mb-2">4. 환불 처리</h3>
              <p className="text-gray-700 mb-2">
                회사 사유로 강의가 취소된 경우:
              </p>
              <ul className="list-disc list-inside space-y-1 text-gray-700 ml-2">
                <li>환불 신청 즉시 처리 (별도 신청 불필요)</li>
                <li>결제 수단에 따라 3-5 영업일 내 환불 완료</li>
                <li>취소 수수료 없음</li>
              </ul>
            </div>

            {/* 5. 부분 취소 */}
            <div>
              <h3 className="font-semibold mb-2">5. 부분 취소</h3>
              <p className="text-gray-700 mb-2">
                여러 회차 또는 여러 강의를 예약한 경우:
              </p>
              <ul className="list-disc list-inside space-y-1 text-gray-700 ml-2">
                <li>취소된 강의에 해당하는 금액만 환불</li>
                <li>나머지 예약 강의는 정상 진행</li>
                <li>전체 취소를 원할 경우 별도 요청 가능</li>
              </ul>
            </div>

            {/* 6. 보상 정책 */}
            <div>
              <h3 className="font-semibold mb-2">6. 보상 정책</h3>
              <p className="text-gray-700 mb-2">
                반복적인 강의 취소가 발생할 경우:
              </p>
              <ul className="list-disc list-inside space-y-1 text-gray-700 ml-2">
                <li>추가 무료 강의권 제공</li>
                <li>다음 예약 시 할인 쿠폰 제공</li>
                <li>우선 예약권 부여</li>
              </ul>
            </div>

            {/* 안내사항 */}
            <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
              <p className="text-blue-800 font-medium flex items-start gap-2 mb-2">
                <span className="text-blue-600 text-lg">💡</span>
                <span>안내사항</span>
              </p>
              <p className="text-blue-700 text-xs leading-relaxed mb-2">
                강의 당일 기상 상황이 불안정한 경우, 강의 시작 2-3시간 전에 최종
                진행 여부를 결정하여 안내드립니다. 수영장으로 출발하기 전
                카카오톡 알림을 확인해 주시기 바랍니다.
              </p>
              <p className="text-blue-700 text-xs leading-relaxed">
                본 안내는 수강생의 권익 보호를 위한 것이며, 회사는 최대한 강의
                취소가 발생하지 않도록 노력하겠습니다.
              </p>
            </div>
          </div>
          <div className="flex justify-end mt-4">
            <Button
              onClick={() => setShowCancellationModal(false)}
              className="w-full bg-primary text-white"
            >
              확인
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showWaitlistModal} onOpenChange={setShowWaitlistModal}>
        <DialogContent className="max-w-md">
          <button
            onClick={() => setShowWaitlistModal(false)}
            className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex flex-col items-center space-y-4 pt-6">
            {/* Alarm Icon */}
            <div className="relative">
              <div className="w-20 h-20 bg-orange-50 rounded-full flex items-center justify-center">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-12 h-12 text-orange-500"
                >
                  <circle cx="12" cy="13" r="8" />
                  <path d="M12 9v4l2 2" />
                  <path d="M5 3 2 6" />
                  <path d="m22 6-3-3" />
                  <path d="M6 19 4 21" />
                  <path d="m18 19 2 2" />
                </svg>
              </div>
            </div>

            {/* Title */}
            <h2 className="text-xl font-bold text-center">
              대기자로 신청하시겠습니까?
            </h2>

            {/* Selected Class Info */}
            <div className="w-full bg-orange-50 border border-orange-200 rounded-lg p-4">
              <div className="flex items-start gap-2 mb-2">
                <div className="w-2 h-2 bg-red-500 rounded-full mt-1.5" />
                <span className="font-semibold text-gray-900">
                  선택한 클래스
                </span>
              </div>
              <div className="ml-4 space-y-1">
                <p className="font-bold text-gray-900">{waitlistClass?.name}</p>
                <p className="text-sm text-orange-600">
                  {waitlistClass?.time} / {waitlistClass?.type}
                </p>
                <p className="text-sm text-gray-600">정원: 10/10</p>
              </div>
            </div>

            {/* Waitlist Information */}
            <div className="w-full bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-start gap-2 mb-3">
                <div className="w-5 h-5 bg-blue-500 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-white text-xs font-bold">📋</span>
                </div>
                <span className="font-semibold text-gray-900">
                  대기자 신청 안내
                </span>
              </div>
              <ul className="ml-7 space-y-2 text-sm text-gray-700">
                <li className="flex items-start gap-2">
                  <span className="text-blue-500 mt-0.5">•</span>
                  <span>클래스는 선착순입니다</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-blue-500 mt-0.5">•</span>
                  <span>정원 초과 시 조기마감되므로 양해부탁드립니다</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-blue-500 mt-0.5">•</span>
                  <span>대기 순서는 신청 순서대로 배정됩니다</span>
                </li>
              </ul>
            </div>

            {/* Confirm Button */}
            <Button
              onClick={() => {
                setShowWaitlistModal(false);
                // Handle waitlist registration here
              }}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold py-3 rounded-lg"
            >
              확인
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Step 4 - Completion */}
      {step === 4 && !showRegistrationForm && (
        <div className="space-y-4">
          {/* Completion Header */}
          <div className="text-center py-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-orange-100 rounded-full mb-4">
              <span className="text-3xl">
                {paymentStatus === "예약대기" ? "✅" : "💳"}
              </span>
            </div>
            <h2 className="text-2xl font-bold mb-2">
              {paymentStatus === "예약대기"
                ? "예약 대기"
                : "가상계좌가 발급되었습니다"}
            </h2>
            <p
              className={
                paymentStatus === "예약대기"
                  ? "text-gray-600"
                  : "text-red-600 font-bold"
              }
            >
              {paymentStatus === "예약대기" ? (
                "완료"
              ) : (
                <>
                  아래 계좌로 입금하시면
                  <br />
                  익일 오후 2시에 확정 문자와 함께 안내사항 보내드립니다
                </>
              )}
            </p>
          </div>

          {/* Virtual Account Information */}
          <div className="bg-blue-50 rounded-lg border border-blue-200 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <span className="text-blue-600">📋</span>
                가상계좌 입금 정보
              </h3>
              <span
                className={`text-white text-xs px-2 py-1 rounded ${
                  paymentStatus === "입금완료" || paymentStatus === "결제완료"
                    ? "bg-green-500"
                    : paymentStatus === "예약대기" || paymentStatus === "결제대기"
                      ? "bg-orange-500"
                      : "bg-green-500"
                }`}
              >
                {paymentStatus}
              </span>
            </div>
            {paymentStatus === "예약대기" ? (
              <div className="bg-white p-6 rounded text-center">
                <p className="text-xl font-bold text-gray-900 leading-relaxed">
                  취소가 생기거나 다음 특강시 연락드리겠습니다.
                  <br />
                  예약해주셔서 감사합니다!
                </p>
              </div>
            ) : (
              <div className="space-y-2 text-sm bg-white p-3 rounded">
                <div className="flex justify-between">
                  <span className="text-gray-600">계좌번호</span>
                  <span className="font-bold text-red-600 text-lg">
                    농협 302-1710-5277-51
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">예금주</span>
                  <span className="font-medium text-red-600">장연성</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">입금금액</span>
                  <span className="font-bold text-lg">
                    ₩{paymentAmountLabel}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="text-gray-600">입금기한</span>
                  <span className="text-red-600 font-bold">
                    {paymentDate ? getDepositDeadline() : ""}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Order & Payment Summary */}
          <div className="bg-white rounded-lg border p-4">
            <h3 className="font-semibold mb-3 text-sm">주문 및 결제 정보</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">주문번호</span>
                <span className="text-orange-600">
                  {orderNumber || "WC-000000000"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">주문일시</span>
                <span>{paymentDate ? formatOrderDate(paymentDate) : ""}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">결제방법</span>
                <span>가상계좌</span>
              </div>
              {selectedTimeSlot && (
                <div className="flex justify-between pt-2 border-t">
                  <span className="text-gray-600">선택된 클래스</span>
                  <span className="font-medium">
                    {selectedTimeSlot.productName
                      ? getSelectedClassSheetLabel(selectedTimeSlot)
                      : getClassDisplayName(selectedTimeSlot.name)}
                  </span>
                </div>
              )}
              {selectedTimeSlot && (
                <div className="flex justify-between">
                  <span className="text-gray-600">시간대</span>
                  <span className="text-gray-700">
                    {selectedTimeSlot.session} ({selectedTimeSlot.time})
                  </span>
                </div>
              )}
              {selectedTimeSlot && (
                <div className="flex justify-between">
                  <span className="text-gray-600">지역</span>
                  <span className="text-gray-700">
                    {classes.find((c) => String(c.id) === selectedClass)
                      ?.location || "정보 없음"}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-bold text-base pt-2 border-t">
                <span>결제 금액</span>
                <span className="text-cyan-600">₩{(selectedTimeSlot?.price ?? 0).toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* Reservation Information */}
          <div className="bg-white rounded-lg border p-4">
            <h3 className="font-semibold mb-3 text-sm">예약자 정보</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">이름</span>
                <span>{formData.name || "김민지"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">연락처</span>
                <span>{formData.phone || "01012345678"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">성별</span>
                <span>{formData.gender === "male" ? "남성" : "여성"}</span>
              </div>
            </div>
          </div>

          {/* Important Notices - 예약대기 상태가 아닐 때만 표시 */}
          {paymentStatus !== "예약대기" && (
            <div className="space-y-4">
              <div className="bg-white rounded-lg border p-4">
                <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <span className="text-orange-500">⚠️</span>
                  입금 안내
                </h3>
                <ul className="text-base font-bold text-red-600 space-y-2 pl-4 list-disc">
                  <li>입금자명은 신청자와 같아야 합니다!</li>
                  <li>기한 내 미입금시 주문이 자동 취소됩니다</li>
                  <li>
                    당일 입금 확인 후 익일 오후 2시 안내사항 문자로 공지됩니다.
                  </li>
                </ul>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h3 className="font-semibold text-sm mb-2 flex items-center gap-2">
                  <span className="text-blue-600">💡</span>
                  결제 관련 문의
                </h3>
                <p className="text-xs text-gray-700 mb-3">
                  결제 관련해서 문의사항이 있으시면 카카오톡 문의하기로
                  연락주세요
                </p>
                <Button
                  size="sm"
                  className="bg-yellow-500 hover:bg-yellow-600 text-white"
                  onClick={() =>
                    window.open("https://pf.kakao.com/_dXUgn/chat", "_blank")
                  }
                >
                  ☎️ 카카오톡 문의하기
                </Button>
              </div>

              <div className="bg-yellow-50 border border-yellow-300 rounded-lg p-4">
                <h3 className="font-semibold text-sm mb-2 flex items-center gap-2">
                  <span className="text-yellow-600">⚠️</span>
                  환불 정책 주의사항
                </h3>
                <ul className="text-base font-bold text-gray-900 space-y-2 pl-4 list-disc">
                  <li>수업 14일 전 취소 요청시 100% 환불됩니다</li>
                  <li>자세한 환불 정책은 이용약관을 확인해주세요</li>
                </ul>
              </div>
            </div>
          )}

          <Button
            className="w-full py-6 text-lg font-semibold bg-teal-600 hover:bg-teal-700"
            onClick={() => {
              console.log("[v0] 홈으로 돌아가기 버튼 클릭됨");
              console.log("[v0] 현재 step:", step);

              // 모든 상태를 초기 상태로 리셋
              setStep(1);
              setSelectedDate(null);
              setSelectedClass(null);
              setSelectedTimeSlot(null);
              setSelectedProductType(null);
              setDiagnosisStrokes([]);
              setShowRegistrationForm(false);
              setShowDepositModal(false);
              setFormData({
                name: "",
                phone: "",
                gender: "male",
                location: "",
                email: "",
                painAreas: ["없음"],
                swimmingExperience: "",
                message: "",
              });
              setAgreeAll(false);
              setAgree1(false);
              setAgree2(false);
              setAgree4(false);
              setAgree5(false);
              setAgree6(false);
              setAgree7(false);
              setFinalAgree(false);
              setPaymentMethod("card");
              setIsSubmitting(false);
              setApplicantPageId(null);
              setPaidPageId(null);

              // 모든 모달 상태 초기화
              setShowSafetyModal(false);
              setShowRefundModal(false);
              setShowPrivacyModal(false);
              setShowTermsModal(false);
              setShowVideoModal(false);
              setShowCancellationModal(false);
              setShowWaitlistModal(false);
              setWaitlistClass(null);

              // 페이지 상단으로 스크롤
              window.scrollTo({ top: 0, behavior: "smooth" });

              console.log(
                "[v0] 모든 상태 초기화 완료 및 페이지 상단으로 스크롤",
              );
            }}
          >
            홈으로 돌아가기
          </Button>
        </div>
      )}
      <footer className="bg-[#1a2332] text-gray-400 py-12 mt-12">
        <div className="container mx-auto px-4 max-w-5xl">
          <div className="mb-8">
            <a
              href="/3week"
              className="inline-flex text-sm font-semibold text-white/90 underline-offset-4 hover:underline"
              onClick={() => {
                console.log("[홈] 3주 집중 과정 사전결제 페이지로 이동");
              }}
            >
              코치별 3주 집중 과정 사전결제 신청 →
            </a>
          </div>
          <div className="grid md:grid-cols-2 gap-8 mb-8">
            {/* Left Column */}
            <div className="space-y-4">
              <h3 className="text-white text-xl font-bold">블루마인드주식회사</h3>
              <div className="text-sm space-y-1">
                <p>
                  대표자:{" "}
                  <span className="text-gray-300">장연성</span>
                </p>
                <p>
                  사업자등록번호:{" "}
                  <span className="text-gray-300">462-86-02893</span>
                </p>
                <p>
                  통신판매업 신고번호:{" "}
                  <span className="text-gray-300">2023-화성봉담-0317</span>
                </p>
                <p>
                  사업장 주소:{" "}
                  <span className="text-gray-300">경기도 화성시 봉담읍 독정길 45-8, A동 2층 202호</span>
                </p>
                <p>
                  전화:{" "}
                  <span className="text-gray-300">010-3904-1018</span>
                </p>
              </div>
            </div>

            {/* Right Column */}
            <div className="space-y-4">
              <h3 className="text-white text-lg font-bold">연락처</h3>
              <div className="text-sm space-y-2">
                <div className="flex items-center gap-2 text-gray-300">
                  <Phone className="h-4 w-4" />
                  <p>
                    고객센터: 빠른 상담은 카톡 플러스친구{" "}
                    <span className="text-white font-medium">@스윔잇</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <MessageSquare className="h-4 w-4" />
                  <p>
                    이메일:{" "}
                    <span className="text-white">toptier1018@gmail.com</span>
                  </p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full bg-transparent border-white/20 text-white hover:bg-white/10 hover:text-white"
                  onClick={() =>
                    window.open("https://open.kakao.com/o/pk7VePci", "_blank")
                  }
                >
                  💬 스윔잇 수영 수다방 멤버십 라운지
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full bg-transparent border-white/20 text-white hover:bg-white/10 hover:text-white"
                  onClick={() =>
                    window.open("https://cafe.naver.com/swimit", "_blank")
                  }
                >
                  ☕ 스윔잇 수영 저항 제로 카페
                </Button>
              </div>
            </div>
          </div>

          {/* Policy Links */}
          <div className="border-t border-gray-800 pt-8 mb-8">
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
              <button
                onClick={() => setShowTermsModal(true)}
                className="hover:text-white transition-colors text-gray-300"
              >
                이용약관
              </button>
              <span className="text-gray-700">|</span>
              <button
                onClick={() => setShowPrivacyModal(true)}
                className="hover:text-white transition-colors text-gray-300"
              >
                개인정보처리방침
              </button>
              <span className="text-gray-700">|</span>
              <button
                onClick={() => setShowRefundModal(true)}
                className="hover:text-white transition-colors text-gray-300"
              >
                환불정책
              </button>
              <span className="text-gray-700">|</span>
              <button
                onClick={() => setShowSafetyModal(true)}
                className="hover:text-white transition-colors text-gray-300"
              >
                안전 및 면책
              </button>
            </div>
          </div>

          {/* Bottom Copyright */}
          <div className="text-xs space-y-2 text-gray-500">
            <p>© 2026 Swimit, All rights reserved.</p>
            <p>
              본 사이트의 모든 콘텐츠는 저작권법의 보호를 받으며, 무단 전재 및
              복제를 금합니다.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
