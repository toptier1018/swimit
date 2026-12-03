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
            <li>· 수중 촬영 · Before/After · 1:1 영상 피드백</li>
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
          <p className="mt-2 break-keep text-sm leading-6 text-gray-700">
            머리로는 이해했지만 몸이 따라주지 않으신가요?
            <br />
            평소 수영 강습에서 충분히 하지 못했던
            <br className="sm:hidden" />
            드릴과 반복 훈련을 통해
            <br />
            한 가지 영법을 깊이 있게 익혀보세요.
          </p>
          <ul className="mt-2 space-y-1 break-keep text-sm leading-6 text-gray-700">
            <li>· 한 가지 영법 120분 집중 훈련</li>
            <li>· 코치 직접 입수 및 단계별 드릴 지도</li>
            <li>· 저항을 줄이는 수영 감각과 반복 훈련</li>
            <li>· 코치 1명당 최대 14명</li>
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

      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 sm:px-4 sm:py-4">
        <p className="text-sm font-bold text-gray-950">훈련반을 개설한 이유</p>
        <p className="break-keep text-sm leading-6 text-gray-700">
          스윔잇 특강 이후 회원님들께서 남겨주신 의견에는
          <br className="sm:hidden" />
          이런 고민들이 있었습니다.
        </p>
        <ul className="space-y-1.5 break-keep text-sm leading-6 text-gray-700">
          <li>· 한 번의 수업으로는 배운 동작을 익히기 어려워요.</li>
          <li>· 감각을 잡을 수 있도록 반복 연습을 많이 하고 싶어요.</li>
          <li>· 일반 수영 강습에서 배우기 어려운 드릴을 연습하고 싶어요.</li>
        </ul>
        <p className="break-keep text-sm leading-6 text-gray-800">
          이러한 고민을 해결하는 데 도움을 드리고자
          <br className="sm:hidden" />
          저항제로 훈련반을 준비했습니다.
        </p>
      </div>

      <div className="space-y-2 rounded-xl border border-blue-100 bg-blue-50/40 px-3.5 py-3.5">
        <p className="text-sm font-bold text-gray-950">훈련반 추천 대상</p>
        <ul className="space-y-1.5 break-keep text-sm leading-6 text-gray-700">
          <li>· 한 가지 영법을 깊이 있게 연습하고 싶은 분</li>
          <li>· 체계적인 드릴과 훈련 방법을 배우고 싶은 분</li>
          <li>· 힘을 덜 쓰고 더 효율적으로 수영하고 싶은 분</li>
          <li>· 특강에서 배운 동작을 몸에 익히고 싶은 분</li>
        </ul>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white px-3.5 py-3.5">
        <p className="text-sm font-bold text-gray-950">훈련반 참가 기준</p>
        <p className="break-keep text-sm leading-6 text-gray-700">
          신청 영법의 기본 동작이 가능하고
          <br />
          반복 훈련에 참여할 수 있는 분
        </p>
        <p className="break-keep text-xs leading-5 text-slate-600">
          ※ 기존 특강 수강 여부와 관계없이 참여 가능합니다.
        </p>
        <p className="break-keep text-xs leading-5 text-slate-600">
          ※ 개인별 자세 교정보다는 단계별 드릴과
          <br className="sm:hidden" />
          반복 훈련을 중심으로 진행합니다.
        </p>
        <p className="break-keep text-xs leading-5 text-slate-600">
          ※ 약 1,500m는 수업 목표 거리이며,
          <br />
          쉬지 않고 완주해야 하는 기준은 아닙니다.
        </p>
      </div>

      <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
        <p className="break-keep text-sm font-semibold leading-6 text-blue-800">
          매달 한 가지 영법을 집중적으로 훈련합니다.
        </p>
        <p className="break-keep text-xs leading-5 text-slate-600">
          예) 1월 자유형 · 2월 접영 · 3월 평영
        </p>
      </div>
    </section>
  );
}
