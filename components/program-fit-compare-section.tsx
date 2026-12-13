"use client";

import { Button } from "@/components/ui/button";

type ProgramFitCompareSectionProps = {
  onViewSpecialSchedule: () => void;
  onViewTrainingSchedule?: () => void;
  className?: string;
  id?: string;
};

/**
 * 기존 어항샷 소개 자리만 교체 — 「나에게 맞는 수업은?」
 * 홈 전체 디자인·섹션 순서는 유지하고 카드 스타일만 재사용한다.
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
          저항제로 교정 특강과 저항제로 훈련반 중
          <br />
          목표에 맞는 수업을 선택해 주세요.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 sm:p-4">
          <p className="text-xs font-bold tracking-wide text-blue-700">
            저항제로 교정 특강
          </p>
          <p className="mt-1 break-keep text-[15px] font-bold text-gray-950 sm:text-base">
            자세부터 제대로 잡고 싶다면
          </p>
          <ul className="mt-2 space-y-1 break-keep text-sm leading-6 text-gray-700">
            <li>· 초급·중급 중심</li>
            <li>· 코치 입수 및 개인별 직접 교정</li>
            <li>· 코치 1명당 최대 7명</li>
            <li>· 수중 촬영 · Before/After</li>
            <li>· 1:1 영상 피드백</li>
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
            저항제로 훈련반
          </p>
          <p className="mt-1 break-keep text-[15px] font-bold leading-snug text-gray-950 sm:text-base">
            알고 있는 수영에서,
            <br />
            몸에 익힌 수영으로.
          </p>
          <ul className="mt-2 space-y-1 break-keep text-sm leading-6 text-gray-700">
            <li>· 중급·상급 중심</li>
            <li>· 한 가지 영법 집중 체화 훈련</li>
            <li>· 코치 직접 입수 및 단계별 드릴 지도</li>
            <li>· 저항을 줄이는 수영 감각과 반복 훈련</li>
            <li>· After 영법 영상 촬영</li>
          </ul>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="mt-3 h-11 w-full shrink-0 text-sm font-bold sm:mt-auto"
            onClick={() => {
              console.log("[수업비교] CTA → 훈련반 일정");
              (onViewTrainingSchedule || onViewSpecialSchedule)();
            }}
          >
            훈련반 일정 보기
          </Button>
        </div>
      </div>
    </section>
  );
}
