"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadTossPayments } from "@tosspayments/tosspayments-sdk";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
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

const STORAGE_PREFIX = "tw3_pay_";

export default function ThreeWeekApplyPage() {
  const [coaches, setCoaches] = useState<string[]>([]);
  const [centers, setCenters] = useState<Center[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [amount, setAmount] = useState(290000);
  const [paymentsEnabled, setPaymentsEnabled] = useState(false);
  const [readiness, setReadiness] = useState<Record<string, unknown>>({});
  const [coach, setCoach] = useState("");
  const [centerId, setCenterId] = useState("");
  const [selectedSlots, setSelectedSlots] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [privacyAgreed, setPrivacyAgreed] = useState(false);
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch("/api/3week/slots");
        const data = await res.json();
        console.log("[3주과정UI] 설정 로드:", {
          paymentsEnabled: data.paymentsEnabled,
          readiness: data.readiness,
          slots: data.slots?.length,
        });
        setCoaches(data.coaches || []);
        setCenters(data.centers || []);
        setSlots(data.slots || []);
        setNotices(data.notices || []);
        setAmount(data.amount || 290000);
        setPaymentsEnabled(Boolean(data.paymentsEnabled));
        setReadiness(data.readiness || {});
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
      name.trim().length >= 2 &&
      phoneDigits.length >= 10 &&
      privacyAgreed &&
      termsAgreed &&
      !paying
    );
  }, [coach, centerId, selectedSlots, name, phone, privacyAgreed, termsAgreed, paying]);

  const toggleSlot = (id: string) => {
    setSelectedSlots((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const startPayment = async () => {
    setError("");
    setPaying(true);
    try {
      if (!paymentsEnabled) {
        setError(
          "사전결제가 아직 열리지 않았습니다. 데이터베이스·운영표·테스트 결제 연결이 끝난 뒤 오픈됩니다.",
        );
        return;
      }

      console.log("[3주과정UI] 결제 시작", {
        coach,
        centerId,
        slots: selectedSlots.length,
      });

      const res = await fetch("/api/3week/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          coach,
          centerId,
          slotWeek1Dates: selectedSlots,
          name: name.trim(),
          phone,
          privacyAgreed,
          termsAgreed,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "결제를 시작할 수 없습니다.");
        return;
      }
      if (Number(data.amount) !== amount) {
        setError("결제 금액이 올바르지 않습니다.");
        return;
      }

      sessionStorage.setItem(
        `${STORAGE_PREFIX}${data.tossOrderId}`,
        JSON.stringify({
          name: name.trim(),
          phone: data.customerPhone,
          orderNumber: data.orderNumber,
        }),
      );

      const toss = await loadTossPayments(data.clientKey);
      const payment = toss.payment({ customerKey: "ANONYMOUS" });
      await payment.requestPayment({
        method: "CARD",
        amount: { currency: "KRW", value: data.amount },
        orderId: data.tossOrderId,
        orderName: data.orderName,
        successUrl: `${window.location.origin}/3week/success`,
        failUrl: `${window.location.origin}/3week/fail`,
        customerName: data.customerName || name.trim(),
        customerMobilePhone:
          String(data.customerPhone || "").replace(/\D/g, "").length >= 10
            ? String(data.customerPhone).replace(/\D/g, "")
            : undefined,
      });
    } catch (e: any) {
      console.error("[3주과정UI] 결제 오류:", e);
      setError(e?.message || "결제 중 오류가 발생했습니다.");
    } finally {
      setPaying(false);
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
          사전결제 신청
        </span>
      </h1>
      <p className="mt-3 break-keep text-sm leading-6 text-gray-700">
        매주 일요일 오후 2시~5시, 총 3주 · 수강료{" "}
        {amount.toLocaleString()}원
      </p>
      <p className="mt-2 break-keep rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-950">
        결제는 <strong>개설 대기</strong>입니다. 결제 완료가 수업 개설이나 날짜
        확정을 의미하지 않습니다.
      </p>

      {!paymentsEnabled ? (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          사전결제가 아직 열리지 않았습니다. 잠시 후 다시 시도해 주세요.
        </div>
      ) : (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          사전결제가 열려 있습니다. 결제 후 상태는 「결제 완료 · 개설 대기」입니다.
        </div>
      )}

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
                <p className="mt-2 text-xs font-semibold text-gray-700">
                  교정내용
                </p>
                <ul className="mt-1 space-y-0.5 break-keep text-sm leading-6 text-gray-700">
                  {session.focus.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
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
          아래 센터는 대관 후보입니다. 모든 날짜의 대관이 확정된 상태가 아닙니다.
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
          각 일정은 연속된 일요일 세 날짜이며, 선택한 세 날짜에 모두 참여할 수
          있어야 합니다. 희망 일정이며 코치·센터 확정 일정이 아닙니다.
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
        <h2 className="text-sm font-bold text-gray-950">4. 이름 · 연락처</h2>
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
        <h2 className="text-sm font-bold text-gray-950">5. 안내 확인</h2>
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
              개설 대기·60일 미개설 전액 환불·대관 후보 안내를 확인했습니다.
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
          onClick={() => void startPayment()}
        >
          {paying
            ? "결제 진행 중…"
            : `${amount.toLocaleString()}원 사전결제 (개설 대기)`}
        </Button>
        <p className="mt-2 text-center text-xs text-gray-500">
          결제 직후 상태는 「결제 완료 · 개설 대기」로 표시됩니다.
        </p>
      </div>
    </main>
  );
}
