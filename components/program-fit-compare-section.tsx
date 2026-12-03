"use client";

import { Button } from "@/components/ui/button";

type ProgramFitCompareSectionProps = {
  onViewSpecialSchedule: () => void;
  onViewTrainingSchedule?: () => void;
  className?: string;
  id?: string;
};

/**
 * 2027-01부터 어항샷 소개를 대체하는 「나에게 맞는 수업은?」 비교 섹션
 */
export function ProgramFitCompareSection({
  onViewSpecialSchedule,
  onViewTrainingSchedule,
  className = "",
  id = "program-fit-section",
}: ProgramFitCompareSectionProps) {
  console.log("[수업비교] 나에게 맞는 수업은? 섹션 표시");

  return (
    <section
      id={id}
      className={`w-full scroll-mt-4 space-y-4 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:space-y-5 sm:p-5 ${className}`}
    >
      <div className="space-y-2">
        <p className="text-[11px] font-bold tracking-[0.08em] text-blue-700 sm:text-xs">
          SWIMIT CLASS GUIDE
        </p>
        <h3 className="break-keep text-[1.35rem] font-bold leading-[1.4] tracking-tight text-gray-950 sm:text-[1.75rem] sm:leading-tight">
          나에게 맞는 수업은?
        </h3>
        <p className="break-keep text-sm leading-6 text-gray-700 sm:text-[15px] sm:leading-7">
          저항제로 교정 특강과 저항제로 훈련반 중 목표에 맞는 수업을 선택해
          주세요.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 sm:p-4">
          <p className="text-xs font-bold tracking-wide text-blue-700">
            ① 저항제로 교정 특강
          </p>
          <p className="mt-1 text-[15px] font-bold text-gray-950 sm:text-base">
            초급·중급 중심
          </p>
          <ul className="mt-2 space-y-1 break-keep text-sm leading-6 text-gray-700">
            <li>· 코치 입수 및 개인별 직접 교정</li>
            <li>· 코치 1명당 최대 7명</li>
          </ul>
          <Button
            type="button"
            size="lg"
            className="mt-3 h-11 w-full shrink-0 text-sm font-bold sm:mt-auto"
            onClick={() => {
              console.log("[수업비교] CTA → 교정 특강 일정");
              onViewSpecialSchedule();
            }}
          >
            교정 특강 일정 보기
          </Button>
        </div>

        <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
          <p className="text-xs font-bold tracking-wide text-slate-700">
            ② 저항제로 훈련반
          </p>
          <p className="mt-1 text-[15px] font-bold text-gray-950 sm:text-base">
            고급·연수반 중심
          </p>
          <ul className="mt-2 space-y-1 break-keep text-sm leading-6 text-gray-700">
            <li>· 코치 입수 및 영법별 단계별 드릴 훈련</li>
            <li>· 코치 1명당 최대 14명</li>
            <li>· 약 1,500m 목표 · 1회 50,000원</li>
            <li>· 2027년 1월 · 자유형 훈련반만 운영</li>
          </ul>
          <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs leading-5 text-gray-700">
            <p className="font-semibold text-gray-900">참가 기준</p>
            <p className="break-keep">
              자유형 100m 연속 수영이 가능하고, 신청 영법의 기본 동작으로 반복
              훈련에 참여할 수 있는 분
            </p>
            <p className="break-keep text-slate-600">
              ※ 약 1,500m는 수업 목표 거리이며, 쉬지 않고 완주해야 하는 기준은
              아닙니다.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="mt-3 h-11 w-full shrink-0 text-sm font-bold"
            onClick={() => {
              console.log("[수업비교] CTA → 훈련반 일정");
              (onViewTrainingSchedule || onViewSpecialSchedule)();
            }}
          >
            훈련반 일정 보기
          </Button>
        </div>
      </div>

      <p className="break-keep rounded-xl border border-amber-100 bg-amber-50/70 px-3.5 py-3 text-sm leading-6 text-amber-950">
        2027년 1월부터 기존 저항 진단 프로그램(어항샷) 신규 예약은 종료되었습니다.
        2026년 12월까지의 예약·결제·환불 안내는 그대로 유지됩니다.
      </p>
    </section>
  );
}
