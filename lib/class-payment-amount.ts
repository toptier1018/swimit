/**
 * 특강 카드결제 금액 — 서버가 클래스 키로 결정 (클라이언트 amount 신뢰 금지)
 */

import {
  isStartTurnEnrollmentKey,
  isTrainingEnrollmentKey,
  matchesSpecialClassOption,
  resolveClassScheduleFromEnrollmentKey,
  resolveDiagnosisStation,
  TRAINING_PRICE,
} from "@/lib/class-schedule-data";
import { assertDiagnosisNewBookingAllowed } from "@/lib/diagnosis-cutoff";
import { resolveDecemberOpenBenefit } from "@/lib/december-reservation";
import { resolveJanuaryOpenBenefit } from "@/lib/january-reservation";
import { resolveNovemberOpenBenefit } from "@/lib/november-reservation";

/** 저항 진단 프로그램 정상가 (12월 오픈 할인은 december-reservation에서 처리) */
export const DIAGNOSIS_BASE_AMOUNT = 40000;
const ZERO_OR_SPECIAL_AMOUNT = 80000;
const LEGACY_SEOCHO_AMOUNT = 70000;

/** 정상가(이벤트 할인 전) */
export function resolveClassBasePaymentAmount(
  className: string,
): number | null {
  const name = String(className || "").trim();
  if (!name) return null;

  // 동탄 12/27 일정 취소 — 신규 카드결제 거부 (기존 결제 후처리는 별도)
  if (/\[동탄 12\/27\]/.test(name)) {
    console.warn("[금액검증] 동탄 12/27 일정 취소 — 결제 거부:", name);
    return null;
  }

  // 대구 1/9 일정 취소 — 신규 카드결제 거부 (기존 결제 후처리는 별도)
  if (/\[대구 1\/9\]/.test(name)) {
    console.warn("[금액검증] 대구 1/9 일정 취소 — 결제 거부:", name);
    return null;
  }

  // 부산 1/10 일정 취소 — 신규 카드결제 거부 (기존 결제 후처리는 별도)
  if (/\[부산 1\/10\]/.test(name)) {
    console.warn("[금액검증] 부산 1/10 일정 취소 — 결제 거부:", name);
    return null;
  }

  // 저항 진단 프로그램 — 정상가 40,000원 (2027-01 이후 신규는 금액 산출 거부)
  if (/진단/.test(name)) {
    if (!assertDiagnosisNewBookingAllowed(name).ok) {
      console.warn("[금액검증] 진단 신규 종료 — 금액 거부:", name);
      return null;
    }
    const station = resolveDiagnosisStation(name);
    if (station) {
      console.log("[금액검증] 4영법 저항진단소:", {
        className: name,
        price: station.price,
      });
      return station.price;
    }
    return DIAGNOSIS_BASE_AMOUNT;
  }

  if (isTrainingEnrollmentKey(name)) {
    const resolvedTraining = resolveClassScheduleFromEnrollmentKey(name);
    const trainingSpecial = resolvedTraining?.schedule.addonSpecialClass;
    if (
      trainingSpecial?.specialType === "training-2h" &&
      matchesSpecialClassOption(name, trainingSpecial)
    ) {
      return trainingSpecial.price;
    }
    return TRAINING_PRICE;
  }

  const resolved = resolveClassScheduleFromEnrollmentKey(name);
  const specialCandidates = [
    resolved?.schedule.specialClass,
    resolved?.schedule.addonSpecialClass,
  ].filter(Boolean);
  for (const special of specialCandidates) {
    if (!special || !matchesSpecialClassOption(name, special)) continue;
    return special.price;
  }

  if (/서초/.test(name)) return LEGACY_SEOCHO_AMOUNT;

  if (/특강|저항\s*제로|저항제로/.test(name)) {
    return ZERO_OR_SPECIAL_AMOUNT;
  }

  return null;
}

/** 활성·과거 특강 키 패턴에 맞는 결제 금액 (11·12월 오픈 한정 할인 반영) */
export function resolveClassPaymentAmount(className: string): number | null {
  const name = String(className || "").trim();
  if (!name) return null;

  const base = resolveClassBasePaymentAmount(name);
  if (base == null) {
    console.warn("[금액검증] 알 수 없는 클래스 — 금액 거부:", name);
    return null;
  }

  // 진단: 12·1월 오픈 할인 적용 (11월 오픈 할인은 진단 제외)
  if (/진단/.test(name)) {
    const decemberBenefit = resolveDecemberOpenBenefit(name, base);
    const januaryBenefit = resolveJanuaryOpenBenefit(name, base);
    const benefit = decemberBenefit ?? januaryBenefit;
    const amount = benefit ? benefit.expectedAmount : base;
    console.log("[금액검증] 진단 프로그램 금액:", {
      className: name,
      base,
      openDiscount: benefit?.discountAmount ?? 0,
      benefitName: benefit?.benefitName ?? null,
      amount,
    });
    return amount;
  }

  const novemberBenefit = resolveNovemberOpenBenefit(name, base);
  const decemberBenefit = resolveDecemberOpenBenefit(name, base);
  const januaryBenefit = resolveJanuaryOpenBenefit(name, base);
  const benefit = novemberBenefit ?? decemberBenefit ?? januaryBenefit;
  const amount = benefit ? benefit.expectedAmount : base;
  console.log("[금액검증] 클래스 결제 금액:", {
    className: name,
    base,
    openDiscount: benefit?.discountAmount ?? 0,
    benefitName: benefit?.benefitName ?? null,
    amount,
    startTurn: isStartTurnEnrollmentKey(name),
    training: isTrainingEnrollmentKey(name),
  });
  return amount;
}
