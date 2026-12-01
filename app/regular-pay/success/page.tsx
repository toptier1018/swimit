"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_PREFIX = "regular_pay_";

type Enrollment = {
  name: string;
  phone: string;
  swimmingExperience: string;
  painAreas: string[];
  resolution: string;
  orderNumber?: string;
};

function loadEnrollment(orderId: string): Enrollment | null {
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${orderId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Enrollment;
    if (!parsed?.name || !parsed?.phone) return null;
    return parsed;
  } catch {
    return null;
  }
}

function SuccessContent() {
  const params = useSearchParams();
  const paymentKey = params.get("paymentKey") ?? "";
  const orderId = params.get("orderId") ?? "";
  const amountFromUrl = Number(params.get("amount") ?? "0");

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
      const enrollment = loadEnrollment(orderId);
      console.log("[정규반결제UI] 성공 콜백:", {
        orderId,
        paymentKeyPrefix: `${paymentKey.slice(0, 10)}…`,
        hasEnrollment: Boolean(enrollment),
        amountFromUrl,
      });

      if (!enrollment) {
        setStatus("error");
        setErrorMsg(
          "신청 정보를 찾지 못했습니다. 같은 브라우저에서 다시 결제를 진행해 주세요.",
        );
        return;
      }

      const res = await fetch("/api/regular-pay/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentKey,
          tossOrderId: orderId,
          enrollment,
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        console.error("[정규반결제UI] 승인 실패:", data);
        setStatus("error");
        setErrorMsg(data?.error || "결제 확인 중 오류가 발생했습니다.");
        return;
      }

      console.log("[정규반결제UI] 승인·등록 완료:", {
        orderNumber: data.orderNumber,
        alreadyConfirmed: data.alreadyConfirmed,
        sheetSkippedDuplicate: data.sheetSkippedDuplicate,
      });
      setOrderNumber(String(data.orderNumber || ""));
      setCustomerName(String(data.customerName || enrollment.name));
      setAmount(Number(data.amount) || amountFromUrl);
      try {
        sessionStorage.removeItem(`${STORAGE_PREFIX}${orderId}`);
      } catch {
        // ignore
      }
      setStatus("ok");
    };

    void run();
  }, [paymentKey, orderId, amountFromUrl]);

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 to-blue-50">
        <p className="animate-pulse text-sm text-gray-600">결제 확인 중...</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="min-h-screen bg-gradient-to-b from-red-50 to-orange-50">
        <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-red-100">
            <h1 className="text-xl font-bold text-gray-950">결제 확인 실패</h1>
            <p className="mt-3 text-sm leading-6 text-red-700">{errorMsg}</p>
            <p className="mt-2 text-xs text-gray-500">
              주문번호: <span className="font-mono">{orderId || "-"}</span>
            </p>
            <Button asChild className="mt-6 h-12 w-full font-bold">
              <Link href="/regular-pay">다시 등록하기</Link>
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-blue-50">
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <h1 className="mt-4 text-2xl font-bold text-gray-950">등록 완료</h1>
          <p className="mt-2 text-sm leading-6 text-gray-700">
            {customerName ? `${customerName}님, ` : ""}
            4주 정규반 결제가 완료되었습니다.
          </p>
          <div className="mt-4 space-y-1 text-sm text-gray-600">
            <p>
              주문번호:{" "}
              <span className="font-mono font-bold text-gray-900">
                {orderNumber || "-"}
              </span>
            </p>
            <p>결제금액: ₩{(amount || 0).toLocaleString()}</p>
          </div>
          <Button asChild className="mt-6 h-12 w-full font-bold">
            <Link href="/">홈으로</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}

export default function RegularPaySuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-gray-600">
          불러오는 중...
        </div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}
