"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

function DoneContent() {
  const params = useSearchParams();
  const orderNumber = params.get("orderNumber") || "";
  const name = params.get("name") || "";

  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <CheckCircle2 className="mx-auto h-12 w-12 text-blue-600" />
      <h1 className="mt-4 text-2xl font-extrabold text-gray-950">
        사전 신청 완료 · 개설 검토 중
      </h1>
      <p className="mt-3 break-keep text-sm leading-6 text-gray-700">
        {name ? `${name}님, ` : ""}
        무료 사전 신청이 접수되었습니다. 지금은 수업이 확정된 상태가 아닙니다.
      </p>
      <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-left text-sm leading-6 text-blue-950">
        <p>· 수강료 290,000원 (회당 96,666원 3시간 기준) · 반당 최대 7명</p>
        {orderNumber ? (
          <p className="mt-1">· 신청번호: {orderNumber}</p>
        ) : null}
      </div>
      <Button asChild className="mt-8">
        <Link href="/">홈으로</Link>
      </Button>
    </main>
  );
}

export default function ThreeWeekDonePage() {
  return (
    <Suspense>
      <DoneContent />
    </Suspense>
  );
}
