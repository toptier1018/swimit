"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ThreeWeekCoachProfileCard } from "@/components/three-week/coach-profile-card";
import {
  THREE_WEEK_COACH_PROFILES,
  THREE_WEEK_CURRICULUM_BY_COACH,
  type ThreeWeekCoach,
} from "@/lib/three-week/constants";

type Slot = {
  id: string;
  week1: string;
  week2: string;
  week3: string;
  label: string;
  timeLabel: string;
};

type Center = { id: string; label: string; note: string };

export default function ThreeWeekApplyPage() {
  const router = useRouter();
  const [coaches, setCoaches] = useState<string[]>([]);
  const [centers, setCenters] = useState<Center[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [amount, setAmount] = useState(290000);
  const [applicationsEnabled, setApplicationsEnabled] = useState(false);
  const [coach, setCoach] = useState("");
  const [centerId, setCenterId] = useState("");
  const [selectedSlots, setSelectedSlots] = useState<string[]>([]);
  const [flexibility, setFlexibility] = useState<"" | "selected_only" | "other_ok">("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [privacyAgreed, setPrivacyAgreed] = useState(false);
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch("/api/3week/slots");
        const data = await res.json();
        console.log("[3주과정UI] 설정 로드:", {
          applicationsEnabled: data.applicationsEnabled,
          slots: data.slots?.length,
        });
        setCoaches(data.coaches || []);
        setCenters(data.centers || []);
        setSlots(data.slots || []);
        setNotices(data.notices || []);
        setAmount(data.amount || 290000);
        setApplicationsEnabled(Boolean(data.applicationsEnabled));
      } catch (e) {
        console.error("[3주과정UI] 설정 로드 실패:", e);
        setError("페이지 정보를 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, []);

  const canSubmit = useMemo(() => {
    const phoneDigits = phone.replace(/\D/g, "");
    return (
      Boolean(coach) &&
      Boolean(centerId) &&
      selectedSlots.length > 0 &&
      Boolean(flexibility) &&
      name.trim().length >= 2 &&
      phoneDigits.length >= 10 &&
      privacyAgreed &&
      termsAgreed &&
      !submitting
    );
  }, [
    coach,
    centerId,
    selectedSlots,
    flexibility,
    name,
    phone,
    privacyAgreed,
    termsAgreed,
    submitting,
  ]);

  const toggleSlot = (id: string) => {
    setSelectedSlots((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const submitFreeApplication = async () => {
    setError("");
    setSubmitting(true);
    try {
      if (!applicationsEnabled) {
        setError("사전 신청이 잠시 중단되었습니다.");
        return;
      }
      console.log("[3주과정UI] 무료 사전신청 시작", {
        coach,
        centerId,
        slots: selectedSlots.length,
        flexibility,
      });
      const res = await fetch("/api/3week/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          coach,
          centerId,
          slotWeek1Dates: selectedSlots,
          scheduleFlexibility: flexibility,
          name: name.trim(),
          phone,
          privacyAgreed,
          termsAgreed,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "신청을 저장하지 못했습니다.");
        return;
      }
      router.push(
        `/3week/done?orderNumber=${encodeURIComponent(data.orderNumber)}&name=${encodeURIComponent(data.customerName || name.trim())}`,
      );
    } catch (e: any) {
      console.error("[3주과정UI] 신청 오류:", e);
      setError(e?.message || "신청 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 text-sm text-gray-600">
        불러오는 중…
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 pb-24">
      <div className="mb-6 flex items-center justify-between gap-3">
        <Link href="/" className="text-sm text-blue-700 underline">
          ← 스윔잇 홈
        </Link>
        <Link href="/3week/admin" className="text-xs text-gray-400">
          운영
        </Link>
      </div>

      <h1 className="break-keep text-2xl font-extrabold text-gray-950">
        코치별 3주 집중 과정
        <span className="mt-1 block text-base font-semibold text-gray-600">
          무료 사전 신청
        </span>
      </h1>
      <p className="mt-3 break-keep text-sm leading-6 text-gray-700">
        매주 일요일 오후 2시~5시, 연속 3주 · 수강료{" "}
        {amount.toLocaleString()}원 (회당{" "}
        {Math.floor(amount / 3).toLocaleString()}원 3시간 기준)
      </p>
      <p className="mt-2 break-keep rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm leading-6 text-blue-950">
        지금은 <strong>무료 사전 신청</strong>만 받습니다. 신청만으로 수업이
        확정되지 않으며, 결제는 일정·대관 확인 후 따로 안내합니다.
      </p>

      {!applicationsEnabled ? (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          사전 신청이 잠시 중단되었습니다.
        </div>
      ) : null}

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-bold text-gray-950">1. 코치 선택</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {coaches.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                console.log("[3주과정UI] 코치 선택:", c);
                setCoach(c);
              }}
              className={`rounded-xl border px-3 py-3 text-sm font-semibold ${
                coach === c
                  ? "border-blue-600 bg-blue-50 text-blue-900"
                  : "border-gray-200 bg-white"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        {coach && THREE_WEEK_COACH_PROFILES[coach as ThreeWeekCoach] ? (
          <ThreeWeekCoachProfileCard
            key={coach}
            profile={THREE_WEEK_COACH_PROFILES[coach as ThreeWeekCoach]}
          />
        ) : null}

        {coach && THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach] ? (
          <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5">
            <p className="text-sm font-bold text-gray-950">
              {coach} 코치 3주 커리큘럼
            </p>
            {THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
              .programTitle ? (
              <p className="break-keep text-sm font-semibold leading-6 text-blue-800">
                {
                  THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
                    .programTitle
                }
              </p>
            ) : null}
            {THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!.intro ? (
              <p className="break-keep text-sm leading-6 text-gray-700">
                {THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!.intro}
              </p>
            ) : null}
            {THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
              .planPdfHref ? (
              <a
                href={
                  THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
                    .planPdfHref
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit items-center rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50"
                onClick={() => {
                  console.log("[3주과정UI] 수업 계획서 PDF 열기:", {
                    coach,
                    href: THREE_WEEK_CURRICULUM_BY_COACH[
                      coach as ThreeWeekCoach
                    ]!.planPdfHref,
                  });
                }}
              >
                수업 계획서 PDF 보기
              </a>
            ) : null}
            {THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
              .repeatingBlocks?.length ? (
              <div className="space-y-2">
                {THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
                  .repeatingTitle ? (
                  <p className="text-xs font-bold text-gray-800">
                    {
                      THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
                        .repeatingTitle
                    }
                  </p>
                ) : null}
                {THREE_WEEK_CURRICULUM_BY_COACH[
                  coach as ThreeWeekCoach
                ]!.repeatingBlocks!.map((block) => (
                  <div
                    key={block.title}
                    className="rounded-lg border border-white bg-white px-3 py-2.5"
                  >
                    <p className="break-keep text-sm font-semibold text-gray-950">
                      {block.title}
                    </p>
                    <ul className="mt-1 space-y-0.5 break-keep text-sm leading-6 text-gray-700">
                      {block.items.map((item) => (
                        <li key={item}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : null}
            {THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
              .progressionNote ? (
              <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2.5">
                {THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
                  .progressionNoteTitle ? (
                  <p className="text-xs font-bold text-blue-800">
                    {
                      THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
                        .progressionNoteTitle
                    }
                  </p>
                ) : null}
                <p className="mt-1 break-keep text-sm leading-6 text-gray-700">
                  {
                    THREE_WEEK_CURRICULUM_BY_COACH[coach as ThreeWeekCoach]!
                      .progressionNote
                  }
                </p>
              </div>
            ) : null}
            {THREE_WEEK_CURRICULUM_BY_COACH[
              coach as ThreeWeekCoach
            ]!.sessions.map((session) => (
              <div
                key={session.week}
                className="rounded-lg border border-white bg-white px-3 py-2.5"
              >
                <p className="text-xs font-bold text-blue-700">
                  {session.week}주차
                </p>
                <p className="mt-1 break-keep text-sm font-semibold text-gray-950">
                  {session.title}
                </p>
                {session.subtitle ? (
                  <p className="mt-0.5 break-keep text-xs font-medium text-gray-600">
                    주제: {session.subtitle}
                  </p>
                ) : null}
                {session.description ? (
                  <p className="mt-1 break-keep text-xs leading-5 text-gray-500">
                    {session.description}
                  </p>
                ) : null}
                {session.goals?.length ? (
                  <div className="mt-2 space-y-2">
                    {session.goals.map((goal, goalIndex) => (
                      <div key={`${session.week}-${goal.title}`}>
                        <p className="text-xs font-semibold text-gray-700">
                          교정 목표 {goalIndex + 1}. {goal.title}
                        </p>
                        <ul className="mt-1 space-y-0.5 break-keep text-sm leading-6 text-gray-700">
                          {goal.items.map((item) => (
                            <li key={item}>· {item}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : null}
                {session.focus.length ? (
                  <>
                    <p className="mt-2 text-xs font-semibold text-gray-700">
                      교정내용
                    </p>
                    <ul className="mt-1 space-y-0.5 break-keep text-sm leading-6 text-gray-700">
                      {session.focus.map((item) => (
                        <li key={item}>· {item}</li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>
            ))}
          </div>
        ) : coach ? (
          <p className="mt-2 break-keep text-xs text-gray-500">
            {coach} 코치 커리큘럼은 준비 중입니다.
          </p>
        ) : null}
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-bold text-gray-950">2. 센터(대관 후보) 선택</h2>
        <p className="text-xs text-gray-500">
          아래 센터는 대관 후보입니다. 실제 대관 확인 전에는 확정된 장소가
          아닙니다. 은평·동탄은 따로 집계됩니다.
        </p>
        <div className="space-y-2">
          {centers.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCenterId(c.id)}
              className={`block w-full rounded-xl border px-3 py-3 text-left ${
                centerId === c.id
                  ? "border-blue-600 bg-blue-50"
                  : "border-gray-200 bg-white"
              }`}
            >
              <div className="text-sm font-semibold text-gray-950">{c.label}</div>
              <div className="mt-0.5 text-xs text-gray-500">{c.note}</div>
            </button>
          ))}
        </div>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-bold text-gray-950">
          3. 참여 가능한 3주 일정 (복수 선택)
        </h2>
        <p className="break-keep text-xs leading-5 text-gray-500">
          각 일정은 연속된 일요일 세 날짜입니다. 세 날짜 모두 참여할 수 있을
          때만 선택해 주세요. 희망 일정이며 코치·센터 확정 일정이 아닙니다.
        </p>
        <div className="space-y-2">
          {slots.map((slot) => {
            const checked = selectedSlots.includes(slot.id);
            return (
              <label
                key={slot.id}
                className={`flex cursor-pointer gap-3 rounded-xl border px-3 py-3 ${
                  checked ? "border-blue-600 bg-blue-50" : "border-gray-200 bg-white"
                }`}
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleSlot(slot.id)}
                />
                <span>
                  <span className="block text-sm font-medium text-gray-900">
                    {slot.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500">
                    {slot.timeLabel} · 희망 일정
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-bold text-gray-950">
          4. 개설이 어려울 때 일정 조율
        </h2>
        <div className="space-y-2">
          <label
            className={`flex cursor-pointer gap-3 rounded-xl border px-3 py-3 ${
              flexibility === "selected_only"
                ? "border-blue-600 bg-blue-50"
                : "border-gray-200 bg-white"
            }`}
          >
            <input
              type="radio"
              name="flexibility"
              checked={flexibility === "selected_only"}
              onChange={() => setFlexibility("selected_only")}
            />
            <span className="text-sm leading-6 text-gray-800">
              선택한 3주 일정 안에서만 참여 가능합니다.
            </span>
          </label>
          <label
            className={`flex cursor-pointer gap-3 rounded-xl border px-3 py-3 ${
              flexibility === "other_ok"
                ? "border-blue-600 bg-blue-50"
                : "border-gray-200 bg-white"
            }`}
          >
            <input
              type="radio"
              name="flexibility"
              checked={flexibility === "other_ok"}
              onChange={() => setFlexibility("other_ok")}
            />
            <span className="text-sm leading-6 text-gray-800">
              다른 연속 3주 일정도 확인 후 조율 가능합니다.
              <span className="mt-1 block text-xs text-gray-500">
                ※ 새 일정이 제안되면 세 날짜 전체 참여 가능 여부를 다시 확인받은
                뒤에만 결제 안내가 됩니다.
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-bold text-gray-950">5. 이름 · 연락처</h2>
        <div className="space-y-2">
          <input
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            placeholder="이름"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            placeholder="휴대폰 번호"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
          />
        </div>
      </section>

      <section className="mt-8 space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
        <h2 className="text-sm font-bold text-gray-950">6. 안내 확인</h2>
        <ul className="space-y-1.5 text-sm leading-6 text-gray-700">
          {notices.map((n) => (
            <li key={n}>· {n}</li>
          ))}
        </ul>
        <div className="space-y-2 pt-2">
          <label className="flex items-start gap-2 text-sm">
            <Checkbox
              checked={privacyAgreed}
              onCheckedChange={(v) => setPrivacyAgreed(Boolean(v))}
            />
            <span>개인정보 수집 및 이용에 동의합니다.</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox
              checked={termsAgreed}
              onCheckedChange={(v) => setTermsAgreed(Boolean(v))}
            />
            <span>
              무료 사전신청·개설 검토·결제 안내·결제자 5명 이상 시 개설 확정
              안내를 확인했습니다.
            </span>
          </label>
        </div>
      </section>

      {error ? (
        <p className="mt-4 text-sm font-medium text-red-600">{error}</p>
      ) : null}

      <div className="mt-6">
        <Button
          type="button"
          size="lg"
          className="h-12 w-full text-base font-bold"
          disabled={!canSubmit}
          onClick={() => void submitFreeApplication()}
        >
          {submitting ? "신청 저장 중…" : "무료 사전 신청하기"}
        </Button>
        <p className="mt-2 text-center text-xs text-gray-500">
          완료 후 상태는 「사전 신청 완료 · 개설 검토 중」입니다.
        </p>
      </div>
    </main>
  );
}
