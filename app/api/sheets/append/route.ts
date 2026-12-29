import { isCancelledClass } from "@/lib/cancelled-classes";
import { NextRequest, NextResponse } from "next/server";
import { appendRowToGoogleSheet } from "@/lib/google-sheets";
import { checkNewBookingOnServer } from "@/lib/schedule-error-log";
import { resolveClassBasePaymentAmount } from "@/lib/class-payment-amount";
import { resolveDecemberOpenBenefit } from "@/lib/december-reservation";
import { resolveNovemberOpenBenefit } from "@/lib/november-reservation";
import {
  isDiagnosisPaymentConsentVersion,
  isResistanceDiagnosisProduct,
  parseContentConsent,
} from "@/lib/resistance-content-consent";
import { assertDiagnosisNewBookingAllowed } from "@/lib/diagnosis-cutoff";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    console.log("[Google Sheets API] 예약 행 추가 요청:", {
      신청번호: body?.신청번호,
      예약상태: body?.예약상태,
      이름: body?.이름,
      classKey: body?.classKey || body?.enrollmentKey || "",
      클라이언트날짜: body?.날짜,
      클라이언트특강지역: body?.특강지역,
      입금기한: body?.입금기한,
      유입경로: body?.유입경로,
      contentConsentVersion: body?.contentConsent?.version || null,
    });

    if (!body?.이름 || !body?.전화번호 || !body?.예약상태) {
      return NextResponse.json(
        {
          success: false,
          error: "이름, 전화번호, 예약상태는 필수입니다.",
        },
        { status: 400 },
      );
    }

    const contentConsent = parseContentConsent(body?.contentConsent);

    if (
      isResistanceDiagnosisProduct({ className: String(body.클래스 || "") }) &&
      (!contentConsent ||
        !isDiagnosisPaymentConsentVersion(contentConsent.version))
    ) {
      console.warn("[Google Sheets API] 저항 진단 촬영 콘텐츠 동의 누락:", {
        신청번호: body?.신청번호,
        클래스: body?.클래스,
      });
      return NextResponse.json(
        {
          success: false,
          error: "촬영 및 콘텐츠 활용 동의가 필요합니다.",
        },
        { status: 400 },
      );
    }

    const classKey = String(body.classKey || body.enrollmentKey || "").trim();
    const diagnosisClassHint = classKey || String(body.클래스 || "");
    if (isCancelledClass(diagnosisClassHint)) {
      return NextResponse.json({ success: false, error: "취소된 수업으로 신규 신청할 수 없습니다.", code: "CLASS_CANCELLED" }, { status: 400 });
    }

    const schedule = await checkNewBookingOnServer(
      body.예약상태 === "예약대기" ? "예약대기" : "계좌이체",
      { classKey, scheduleId: body.scheduleId, classDate: body.날짜 },
      String(body.신청번호 || ""),
    );
    if (!schedule.ok) {
      return NextResponse.json(
        { success: false, error: schedule.error, code: schedule.code },
        { status: 400 },
      );
    }

    const diagnosisGate = assertDiagnosisNewBookingAllowed(diagnosisClassHint);
    if (!diagnosisGate.ok) {
      console.warn("[Google Sheets API] 진단 신규 종료 — append 거절:", {
        classKey: diagnosisClassHint,
      });
      return NextResponse.json(
        { success: false, error: diagnosisGate.error, code: diagnosisGate.code },
        { status: 400 },
      );
    }

    const session = schedule.session;
    const lane = schedule.lane;
    const isoDate = schedule.classDate;
    const location = schedule.center;
    const link = schedule.link;

    // 11·12월 오픈 한정 할인만 시트에 기록 (기간 외·비대상은 미기록)
    const benefitKey = classKey || String(body.클래스 || "").trim();
    const baseAmount = resolveClassBasePaymentAmount(benefitKey);
    const openBenefit =
      baseAmount != null
        ? (resolveNovemberOpenBenefit(benefitKey, baseAmount) ??
          resolveDecemberOpenBenefit(benefitKey, baseAmount))
        : null;
    if (openBenefit) {
      console.log("[Google Sheets API] 오픈 혜택 적용:", {
        신청번호: body?.신청번호,
        benefitKey,
        ...openBenefit,
      });
    }

    console.log("[Google Sheets API] 저장 일정 확정:", {
      classKey,
      scheduleId: schedule.scheduleId,
      클래스: schedule.className,
      날짜: isoDate,
      특강지역: location,
      링크: link,
      openDiscount: openBenefit?.discountAmount ?? 0,
    });

    const result = await appendRowToGoogleSheet({
      접수일시: body.접수일시 ?? "",
      신청번호: body.신청번호 ?? "",
      이름: body.이름 ?? "",
      전화번호: body.전화번호 ?? "",
      이메일: body.이메일 ?? "",
      성별: body.성별 ?? "",
      거주지역: body.거주지역 ?? "",
      수영경력: body.수영경력 ?? "",
      통증부위: body.통증부위 ?? "",
      해결문제: body.해결문제 ?? "",
      클래스: schedule.className,
      회차: session,
      레인: lane,
      날짜: isoDate,
      특강지역: location,
      예약상태: body.예약상태 ?? "",
      scheduleId: schedule.scheduleId,
      scheduleDate: isoDate,
      링크: link,
      입금기한: body.입금기한 ?? "",
      대기순번: body.대기순번 ?? "",
      유입경로: body.유입경로 ?? "",
      video: body.video ?? "",
      source: body.source ?? "",
      utm_source: body.utm_source ?? "",
      utm_medium: body.utm_medium ?? "",
      utm_campaign: body.utm_campaign ?? "",
      contentConsent,
      ...(openBenefit
        ? {
            예약혜택: openBenefit.benefitName,
            할인전금액: openBenefit.originalAmount,
            예약할인액: openBenefit.discountAmount,
            할인후예정금액: openBenefit.expectedAmount,
            혜택확정일시: openBenefit.reservedAt,
          }
        : {}),
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Google Sheets API] 예외:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
