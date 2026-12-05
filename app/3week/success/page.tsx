"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

function SuccessContent() {
  const params = useSearchParams();
  const paymentKey = params.get("paymentKey") ?? "";
  const orderId = params.get("orderId") ?? "";

  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [amount, setAmount] = useState(0);

  useEffect(() => {
    if (!paymentKey || !orderId) {
      setStatus("error");
      setErrorMsg("결제 정보가 올바르지 않습니다.");
      return;
    }

    const run = async () => {
      console.log("[3주과정UI] 성공 콜백 승인 요청:", {
        orderId,
        paymentKeyPrefix: `${paymentKey.slice(0, 10)}…`,
      });
      const res = await fetch("/api/3week/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentKey, tossOrderId: orderId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        console.error("[3주과정UI] 승인 실패:", data);
        setStatus("error");
        setErrorMsg(data?.error || "결제 승인에 실패했습니다.");
        return;
      }
      setOrderNumber(data.orderNumber || orderId);
      setCustomerName(data.customerName || "");
      setAmount(Number(data.amount) || 0);
      setStatus("ok");
      console.log("[3주과정UI] 결제 완료 · 개설 대기:", data.orderNumber);
    };
    void run();
  }, [paymentKey, orderId]);

  if (status === "loading") {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-gray-600">
        결제를 확인하고 있습니다…
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="text-lg font-bold text-red-700">결제 확인 실패</p>
        <p className="mt-2 text-sm text-gray-700">{errorMsg}</p>
        <p className="mt-3 break-keep text-xs text-gray-500">
          카드 결제가 됐는데 이 화면이 보이면 고객센터로 주문번호를 알려 주세요.
          중복 승인되지 않도록 서버에서 상태를 다시 맞춥니다.
        </p>
        <Button asChild className="mt-6">
          <Link href="/3week">다시 시도</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <CheckCircle2 className="mx-auto h-12 w-12 text-blue-600" />
      <h1 className="mt-4 text-2xl font-extrabold text-gray-950">
        결제 완료 · 개설 대기
      </h1>
      <p className="mt-3 break-keep text-sm leading-6 text-gray-700">
        {customerName ? `${customerName}님, ` : ""}
        결제가 확인되었습니다. 지금은 수업이 확정된 상태가 아닙니다.
      </p>
      <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-left text-sm leading-6 text-blue-950">
        <p>· 같은 코치·센터·3주 일정 결제자 5명 이상 + 대관·코치 확인 후 개설됩니다.</p>
        <p className="mt-1">
          · 결제 마감일까지 개설 조건이 안 되거나 개설이 불가능하면 전액
          환불됩니다. (기존 즉시결제 고객은 결제일 기준 60일 규칙이 유지됩니다.)
        </p>
        <p className="mt-1">· 주문번호: {orderNumber}</p>
        <p className="mt-1">· 결제금액: {amount.toLocaleString()}원</p>
      </div>
      <Button asChild className="mt-8">
        <Link href="/">홈으로</Link>
      </Button>
    </main>
  );
}

export default function ThreeWeekSuccessPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-lg px-4 py-16 text-center text-sm">
          불러오는 중…
        </main>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}
