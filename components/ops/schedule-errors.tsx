"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Issue = { orderNumber: string; source: string; name: string; className: string; detail: string; canRetry: boolean };
type Blocked = { recordedAt: string; source: string; detail: string };

export function ScheduleErrors() {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [blocked, setBlocked] = useState<Blocked[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/ops/schedule-errors", { cache: "no-store" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      setIssues(data.issues);
      setBlocked(data.blocked);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "일정 오류를 불러오지 못했습니다.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = async (orderNumber: string) => {
    setBusy(orderNumber);
    setMessage("");
    try {
      const res = await fetch("/api/ops/schedule-errors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      setMessage(`${orderNumber}: ${data.classDate} ${data.center}로 고쳤습니다. 필요하면 예약확정 알림톡을 다시 보내 주세요.`);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "재처리에 실패했습니다.");
    } finally {
      setBusy("");
    }
  };

  if (!issues.length && !blocked.length && !message) return null;

  return (
    <section className={`mt-4 rounded-xl border p-3 text-sm ${issues.length ? "border-red-300 bg-red-50" : "bg-slate-50"}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{issues.length ? `일정 오류 ${issues.length}건` : "일정 오류 점검"}</h2>
        <Button type="button" variant="outline" size="sm" onClick={() => { setMessage(""); void load(); }}>
          다시 점검
        </Button>
      </div>
      {message && <p className="mt-2 font-medium">{message}</p>}
      {issues.length > 0 && (
        <ul className="mt-2 space-y-2">
          {issues.map((issue, i) => (
            <li key={`${issue.orderNumber}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2">
              <div>
                <p className="font-medium text-red-700">{issue.detail}</p>
                <p className="text-xs text-gray-600">{[issue.source, issue.name, issue.className, issue.orderNumber].filter(Boolean).join(" · ")}</p>
              </div>
              {issue.canRetry ? (
                <Button type="button" size="sm" disabled={Boolean(busy)} onClick={() => void retry(issue.orderNumber)}>
                  {busy === issue.orderNumber ? "처리 중…" : "재처리"}
                </Button>
              ) : (
                <span className="text-xs text-gray-500">직접 확인 필요</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {blocked.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-gray-600">최근 차단된 신청 {blocked.length}건</summary>
          <ul className="mt-1 space-y-1 text-xs text-gray-600">
            {blocked.map((b, i) => (
              <li key={i}>{b.recordedAt} · {b.source} · {b.detail}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
