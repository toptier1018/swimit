"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const AMOUNT = 390_000;
const EXPERIENCE_OPTIONS = ["3개월 미만", "6개월~1년", "1년~3년", "3년 이상"];
const PAIN_OPTIONS = ["어깨", "허리", "무릎", "목", "없음"];
const STORAGE_PREFIX = "regular_pay_";

type FormState = {
  name: string;
  phone: string;
  swimmingExperience: string;
  painAreas: string[];
  resolution: string;
};

export default function RegularPayPage() {
  const [form, setForm] = useState<FormState>({
    name: "",
    phone: "",
    swimmingExperience: "",
    painAreas: [],
    resolution: "",
  });
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);

  const canSubmit = useMemo(() => {
    const phoneDigits = form.phone.replace(/\D/g, "");
    return (
      form.name.trim().length >= 2 &&
      phoneDigits.length >= 10 &&
      Boolean(form.swimmingExperience) &&
      form.painAreas.length > 0 &&
      form.resolution.trim().length >= 2 &&
      !paying
    );
  }, [form, paying]);

  const togglePainArea = (area: string) => {
    setForm((prev) => {
      if (area === "없음") {
        console.log("[정규반결제UI] 통증 부위: 없음");
        return { ...prev, painAreas: ["없음"] };
      }
      const withoutNone = prev.painAreas.filter((item) => item !== "없음");
      const next = withoutNone.includes(area)
        ? withoutNone.filter((item) => item !== area)
        : [...withoutNone, area];
      console.log("[정규반결제UI] 통증 부위 선택:", next);
      return { ...prev, painAreas: next };
    });
  };

  const startPayment = async () => {
    setError("");
    setPaying(true);
    try {
      console.log("[정규반결제UI] 결제 시작", {
        name: form.name.trim(),
        experience: form.swimmingExperience,
        painAreas: form.painAreas,
      });

      const res = await fetch("/api/regular-pay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone,
          swimmingExperience: form.swimmingExperience,
          painAreas: form.painAreas,
          resolution: form.resolution.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "결제를 시작할 수 없습니다.");
        return;
      }

      const amount = Number(data.amount);
      if (!Number.isFinite(amount) || amount !== AMOUNT) {
        setError("결제 금액이 올바르지 않습니다.");
        return;
      }

      const enrollment = {
        name: form.name.trim(),
        phone: String(data.customerPhone || form.phone.replace(/\D/g, "")),
        swimmingExperience: form.swimmingExperience,
        painAreas: form.painAreas,
        resolution: form.resolution.trim(),
        orderNumber: data.orderNumber,
      };

      try {
        sessionStorage.setItem(
          `${STORAGE_PREFIX}${data.tossOrderId}`,
          JSON.stringify(enrollment),
        );
        console.log("[정규반결제UI] 신청정보 임시 저장:", data.tossOrderId);
      } catch (storageError) {
        console.error("[정규반결제UI] sessionStorage 저장 실패:", storageError);
        setError("브라우저 저장에 실패했습니다. 시크릿 모드를 끄고 다시 시도해 주세요.");
        return;
      }

      const { loadTossPayments } = await import(
        "@tosspayments/tosspayments-sdk"
      );
      const tossPayments = await loadTossPayments(data.clientKey);
      const payment = tossPayments.payment({ customerKey: "ANONYMOUS" });

      await payment.requestPayment({
        method: "CARD",
        amount: { currency: "KRW", value: amount },
        orderId: data.tossOrderId,
        orderName: data.orderName,
        successUrl: `${window.location.origin}/regular-pay/success`,
        failUrl: `${window.location.origin}/regular-pay/fail`,
        customerName: data.customerName || undefined,
        customerMobilePhone:
          String(data.customerPhone || "").replace(/\D/g, "").length >= 10
            ? String(data.customerPhone).replace(/\D/g, "")
            : undefined,
      });
    } catch (err) {
      console.error("[정규반결제UI] 결제창 오류:", err);
      setError("결제창을 열지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-blue-50">
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 py-8">
        <header className="mb-6">
          <p className="text-xs font-bold tracking-wide text-blue-700">
            SWIMIT
          </p>
          <h1 className="mt-1 text-2xl font-bold text-gray-950">
            4주 정규반 등록
          </h1>
          <p className="mt-2 text-sm leading-6 text-gray-600">
            아래 정보를 입력한 뒤 바로 결제·등록합니다.
          </p>
        </header>

        <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="mb-5 rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-3">
            <p className="text-xs font-bold text-blue-700">수강료</p>
            <p className="mt-1 text-2xl font-extrabold text-blue-800">
              {AMOUNT.toLocaleString()}원
            </p>
            <p className="mt-1 text-xs text-blue-800">카드 결제 · 기간 제한 없음</p>
          </div>

          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="regular-name" className="text-sm font-semibold">
                성함 <span className="text-red-500">*</span>
              </Label>
              <input
                id="regular-name"
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="홍길동"
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-gray-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="regular-phone" className="text-sm font-semibold">
                전화번호 <span className="text-red-500">*</span>
              </Label>
              <input
                id="regular-phone"
                inputMode="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    phone: e.target.value.replace(/[^\d-]/g, "").slice(0, 13),
                  }))
                }
                placeholder="010-0000-0000"
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-gray-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold">
                수영 경력(수력) <span className="text-red-500">*</span>
              </Label>
              <RadioGroup
                value={form.swimmingExperience}
                onValueChange={(value) => {
                  console.log("[정규반결제UI] 수영 경력 선택:", value);
                  setForm((prev) => ({ ...prev, swimmingExperience: value }));
                }}
                className="space-y-2"
              >
                {EXPERIENCE_OPTIONS.map((option) => (
                  <div key={option} className="flex items-center space-x-2">
                    <RadioGroupItem value={option} id={`regular-exp-${option}`} />
                    <Label
                      htmlFor={`regular-exp-${option}`}
                      className="cursor-pointer font-normal"
                    >
                      {option}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold">
                통증 부위 <span className="text-red-500">*</span>
              </Label>
              <p className="text-xs text-gray-500">중복 선택 가능</p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {PAIN_OPTIONS.map((area) => {
                  const checked = form.painAreas.includes(area);
                  return (
                    <label
                      key={area}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-gray-200 px-3 py-2 hover:border-primary/60"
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

            <div className="space-y-2">
              <Label
                htmlFor="regular-resolution"
                className="text-sm font-semibold"
              >
                나의 각오 <span className="text-red-500">*</span>
              </Label>
              <textarea
                id="regular-resolution"
                value={form.resolution}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, resolution: e.target.value }))
                }
                rows={4}
                placeholder="4주 동안 꼭 이루고 싶은 목표나 각오를 적어 주세요."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-gray-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {error ? (
            <p className="mt-4 whitespace-pre-line rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}

          <Button
            className="mt-5 h-12 w-full text-base font-bold"
            disabled={!canSubmit}
            onClick={() => void startPayment()}
          >
            {paying
              ? "결제창 여는 중..."
              : `${AMOUNT.toLocaleString()}원 결제하기`}
          </Button>
        </section>

        <p className="mt-6 text-center text-xs text-gray-500">
          결제 문의 · 고객센터 @스윔잇
        </p>
      </main>
    </div>
  );
}
