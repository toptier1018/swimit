"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

function ProposalContent() {
  const params = useSearchParams();
  const applicationId = params.get("applicationId") || "";
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const respond = async (accept: boolean) => {
    setBusy(true);
    setMessage("");
    try {
      console.log("[3주과정UI] 제안 일정 재확인", { applicationId, accept });
      const res = await fetch("/api/3week/proposal/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId, phone, accept }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setMessage(data?.error || "확인에 실패했습니다.");
        return;
      }
      if (data.accepted) {
        setMessage(
          `새 일정(${data.week1} / ${data.week2} / ${data.week3}) 참여 가능으로 확인되었습니다. 운영자가 결제 안내를 보내면 결제할 수 있습니다.`,
        );
      } else {
        setMessage("제안 일정을 거절했습니다. 기존 희망 일정으로 다시 검토합니다.");
      }
    } catch (e: any) {
      setMessage(e?.message || "오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <Link href="/3week" className="text-sm text-blue-700 underline">
        ← 사전 신청
      </Link>
      <h1 className="mt-4 text-xl font-bold">변경 일정 재확인</h1>
      <p className="mt-3 break-keep text-sm leading-6 text-gray-700">
        운영자가 제안한 <strong>새로운 연속 3주(세 날짜 전체)</strong>에 참여할
        수 있는지 확인해 주세요. 확인 전에는 결제 안내 대상에 포함되지 않습니다.
      </p>
      <input
        className="mt-4 w-full rounded-lg border px-3 py-2 text-sm"
        placeholder="신청 시 입력한 휴대폰 번호"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        inputMode="tel"
      />
      {message ? (
        <p className="mt-4 break-keep text-sm text-gray-800">{message}</p>
      ) : null}
      <div className="mt-6 flex flex-col gap-2">
        <Button
          type="button"
          disabled={busy || !applicationId || phone.replace(/\D/g, "").length < 10}
          onClick={() => void respond(true)}
        >
          세 날짜 모두 참여 가능
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy || !applicationId || phone.replace(/\D/g, "").length < 10}
          onClick={() => void respond(false)}
        >
          참여 어려움 (거절)
        </Button>
      </div>
    </main>
  );
}

export default function ThreeWeekProposalPage() {
  return (
    <Suspense>
      <ProposalContent />
    </Suspense>
  );
}
