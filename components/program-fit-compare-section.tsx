"use client";

import { Button } from "@/components/ui/button";
import {
  DIAGNOSIS_STATION,
  DIAGNOSIS_STATION_CAPACITY,
} from "@/lib/class-schedule-data";

type ProgramFitCompareSectionProps = {
  onViewSpecialSchedule: () => void;
  onViewTrainingSchedule?: () => void;
  onViewStationSchedule?: () => void;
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
  onViewStationSchedule,
  className = "",
  id = "program-fit-section",
}: ProgramFitCompareSectionProps) {
  console.log("[수업비교] 나에게 맞는 수업은? 섹션 표시", {
    clinicAdds: ["Before/After 촬영", "1:1 영상 피드백"],
    trainingAdd: "수중 영법 영상 촬영 피드백",
  });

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
          교정 특강 · 훈련반 · 4영법 저항진단소 중
          <br />
          목표에 맞는 수업을 선택해 주세요.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 sm:p-4">
          <p className="text-xs font-bold tracking-wide text-blue-700">
            저항제로 교정 특강
          </p>
          <p className="mt-1 break-keep text-[15px] font-bold text-gray-950 sm:text-base">
            내 자세를 직접 교정받고 싶다면
          </p>
          <ul className="mt-2 space-y-1 break-keep text-sm leading-6 text-gray-700">
            <li>· 초·중급자 추천</li>
            <li>· 개인별 맞춤 저항 교정</li>
            <li>· 코치 1명 최대 7명</li>
            <li>· Before/After 촬영</li>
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
            영법에 맞는 드릴을 단계별로 익히고 싶다면
          </p>
          <ul className="mt-2 space-y-1 break-keep text-sm leading-6 text-gray-700">
            <li>· 중급·상급자 추천</li>
            <li>· 단계별 핵심 드릴 연습</li>
            <li>· 수준별 반복 훈련 중심</li>
            <li>· 오리발 착용 가능</li>
            <li>· 수중 영법 영상 촬영 피드백</li>
          </ul>
          <Button
            type="button"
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

        <div className="flex flex-col rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 sm:p-4">
          <p className="text-xs font-bold tracking-wide text-indigo-700">
            {DIAGNOSIS_STATION.name}
          </p>
          <p className="mt-1 break-keep text-[15px] font-bold leading-snug text-gray-950 sm:text-base">
            내 영법 자세를 영상으로 확인하고 싶다면
          </p>
          <ul className="mt-2 space-y-1 break-keep text-sm leading-6 text-gray-700">
            <li>· 자유형·배영·평영·접영 촬영</li>
            <li>· 촬영 후 스윔잇 코치 피드백</li>
            <li>· 정원 {DIAGNOSIS_STATION_CAPACITY}명</li>
            <li>· {DIAGNOSIS_STATION.price.toLocaleString()}원</li>
          </ul>
          <Button
            type="button"
            size="lg"
            className="mt-3 h-11 w-full shrink-0 text-sm font-bold sm:mt-auto"
            onClick={() => {
              console.log("[수업비교] CTA → 저항진단소 일정");
              (onViewStationSchedule || onViewSpecialSchedule)();
            }}
          >
            저항진단소 일정 보기
          </Button>
        </div>
      </div>
    </section>
  );
}
