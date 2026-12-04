"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

function FailContent() {
  const params = useSearchParams();
  const message = params.get("message") || "결제가 취소되거나 실패했습니다.";
  console.log("[3주과정UI] 결제 실패:", message);

  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="text-xl font-bold text-gray-950">결제 실패</h1>
      <p className="mt-3 text-sm text-gray-700">{message}</p>
      <Button asChild className="mt-8">
        <Link href="/3week">다시 신청하기</Link>
      </Button>
    </main>
  );
}

export default function ThreeWeekFailPage() {
  return (
    <Suspense>
      <FailContent />
    </Suspense>
  );
}
