"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { loadTossPayments } from "@tosspayments/tosspayments-sdk";
import { Button } from "@/components/ui/button";

function PayContent() {
  const params = useSearchParams();
  const applicationId = params.get("applicationId") || "";
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);

  const start = async () => {
    setError("");
    setPaying(true);
    try {
      if (!applicationId) {
        setError("결제 안내 링크가 올바르지 않습니다.");
        return;
      }
      console.log("[3주과정결제UI] 안내 결제 시작", { applicationId });
      const res = await fetch("/api/3week/pay/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "결제를 시작할 수 없습니다.");
        return;
      }
      const toss = await loadTossPayments(data.clientKey);
      const payment = toss.payment({ customerKey: "ANONYMOUS" });
      await payment.requestPayment({
        method: "CARD",
        amount: { currency: "KRW", value: data.amount },
        orderId: data.tossOrderId,
        orderName: data.orderName,
        successUrl: `${window.location.origin}/3week/success`,
        failUrl: `${window.location.origin}/3week/fail`,
        customerName: data.customerName,
        customerMobilePhone: data.customerPhone,
      });
    } catch (e: any) {
      console.error("[3주과정결제UI] 오류:", e);
      setError(e?.message || "결제창을 열지 못했습니다.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <Link href="/3week" className="text-sm text-blue-700 underline">
        ← 사전 신청으로
      </Link>
      <h1 className="mt-4 text-xl font-bold">3주 과정 결제</h1>
      <p className="mt-3 break-keep text-sm leading-6 text-gray-700">
        운영자가 일정·대관을 확인한 뒤 보내드린 결제 안내 페이지입니다. 결제
        후에도 개설 확정 전까지는 「결제 완료 · 개설 대기」 상태입니다.
      </p>
      <ul className="mt-4 space-y-1.5 break-keep text-sm leading-6 text-gray-700">
        <li>· 수강료 290,000원 (회당 96,666원 3시간 기준)</li>
        <li>· 수업: 연속 3주 일요일 오후 2시~5시</li>
        <li>
          · 결제 마감일까지 결제자 5명이 모이지 않거나 개설이 불가능하면 전액
          환불합니다.
        </li>
      </ul>
      {error ? (
        <p className="mt-4 text-sm font-medium text-red-600">{error}</p>
      ) : null}
      <Button
        type="button"
        className="mt-6 h-12 w-full font-bold"
        disabled={paying || !applicationId}
        onClick={() => void start()}
      >
        {paying ? "결제창 여는 중…" : "290,000원 결제하기"}
      </Button>
    </main>
  );
}

export default function ThreeWeekPayPage() {
  return (
    <Suspense>
      <PayContent />
    </Suspense>
  );
}
