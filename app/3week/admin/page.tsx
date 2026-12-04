"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { THREE_WEEK_ADMIN_EMAIL } from "@/lib/three-week/constants";

type MatchBucket = {
  coach: string;
  center: string;
  week1: string;
  week2: string;
  week3: string;
  paidCount: number;
  canApprovePreview: boolean;
  applications: {
    id: string;
    orderNumber: string;
    name: string;
    phone: string;
    paidAt: string | null;
    refundDeadlineAt: string | null;
  }[];
};

export default function ThreeWeekAdminPage() {
  const [email, setEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [authError, setAuthError] = useState("");
  const [authedEmail, setAuthedEmail] = useState<string | null>(null);
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [checks, setChecks] = useState<
    Record<
      string,
      {
        coachConfirmed: boolean;
        venueWeek1Confirmed: boolean;
        venueWeek2Confirmed: boolean;
        venueWeek3Confirmed: boolean;
      }
    >
  >({});
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/3week/admin/overview");
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAuthedEmail(null);
        setAuthError(data.error || "인증이 필요합니다.");
        setOverview(null);
        return;
      }
      setAuthedEmail(data.email);
      setOverview(data);
      setAuthError("");
      console.log("[3주과정관리자UI] 개요 로드", {
        apps: data.applications?.length,
        matches: data.matches?.length,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const sendOtp = async () => {
    setAuthError("");
    if (email.trim().toLowerCase() !== THREE_WEEK_ADMIN_EMAIL.toLowerCase()) {
      setAuthError(`관리자 이메일은 ${THREE_WEEK_ADMIN_EMAIL} 만 가능합니다.`);
      return;
    }
    const confRes = await fetch("/api/3week/admin/auth-config");
    const conf = await confRes.json().catch(() => null);
    if (!confRes.ok || !conf?.success) {
      setAuthError(conf?.error || "인증 설정을 불러오지 못했습니다.");
      return;
    }
    const supabase = createClient(conf.url, conf.anonKey);
    const { error } = await supabase.auth.signInWithOtp({
      email: THREE_WEEK_ADMIN_EMAIL,
      options: { shouldCreateUser: true },
    });
    if (error) {
      setAuthError(error.message);
      return;
    }
    setOtpSent(true);
    console.log("[3주과정관리자UI] OTP 발송");
  };

  const verifyOtp = async () => {
    setAuthError("");
    const confRes = await fetch("/api/3week/admin/auth-config");
    const conf = await confRes.json().catch(() => null);
    if (!confRes.ok || !conf?.success) {
      setAuthError(conf?.error || "인증 설정 오류");
      return;
    }
    const supabase = createClient(conf.url, conf.anonKey);
    const { data, error } = await supabase.auth.verifyOtp({
      email: THREE_WEEK_ADMIN_EMAIL,
      token: otp.trim(),
      type: "email",
    });
    if (error || !data.session?.access_token) {
      setAuthError(error?.message || "인증 실패");
      return;
    }
    const sessionRes = await fetch("/api/3week/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken: data.session.access_token }),
    });
    const sessionData = await sessionRes.json().catch(() => null);
    if (!sessionRes.ok || !sessionData?.success) {
      setAuthError(sessionData?.error || "세션 생성 실패");
      return;
    }
    await refresh();
  };

  const logout = async () => {
    await fetch("/api/3week/admin/session", { method: "DELETE" });
    setAuthedEmail(null);
    setOverview(null);
  };

  const bucketKey = (b: MatchBucket) => `${b.coach}|${b.center}|${b.week1}`;

  const approve = async (b: MatchBucket) => {
    const key = bucketKey(b);
    const ids = selected[key] || [];
    const c = checks[key] || {
      coachConfirmed: false,
      venueWeek1Confirmed: false,
      venueWeek2Confirmed: false,
      venueWeek3Confirmed: false,
    };
    setMessage("");
    const res = await fetch("/api/3week/admin/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        coach: b.coach,
        center: b.center,
        week1: b.week1,
        applicationIds: ids,
        ...c,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      setMessage(data?.error || "승인 실패");
      return;
    }
    setMessage(`개설 승인 완료: ${data.courseId}`);
    await refresh();
  };

  if (!authedEmail) {
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        <Link href="/3week" className="text-sm text-blue-700 underline">
          ← 신청 페이지
        </Link>
        <h1 className="mt-4 text-xl font-bold">3주 과정 관리자</h1>
        <p className="mt-2 text-sm text-gray-600">
          {THREE_WEEK_ADMIN_EMAIL} 로만 로그인할 수 있습니다. URL 파라미터로는
          권한이 부여되지 않습니다.
        </p>
        <div className="mt-6 space-y-3">
          <input
            className="w-full rounded-lg border px-3 py-2 text-sm"
            placeholder="관리자 이메일"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {!otpSent ? (
            <Button type="button" className="w-full" onClick={() => void sendOtp()}>
              로그인 코드 받기
            </Button>
          ) : (
            <>
              <input
                className="w-full rounded-lg border px-3 py-2 text-sm"
                placeholder="이메일 인증 코드"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
              <Button type="button" className="w-full" onClick={() => void verifyOtp()}>
                로그인
              </Button>
            </>
          )}
          {authError ? (
            <p className="text-sm text-red-600">{authError}</p>
          ) : null}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">3주 과정 관리자</h1>
          <p className="text-xs text-gray-500">{authedEmail}</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => void refresh()}>
            새로고침
          </Button>
          <Button type="button" variant="outline" onClick={() => void logout()}>
            로그아웃
          </Button>
        </div>
      </div>

      {message ? (
        <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-sm">{message}</p>
      ) : null}
      {loading ? <p className="mt-4 text-sm text-gray-500">불러오는 중…</p> : null}

      <section className="mt-8">
        <h2 className="text-sm font-bold">코치·센터·일정별 공통 결제 인원</h2>
        <div className="mt-3 space-y-4">
          {(overview?.matches || []).map((b: MatchBucket) => {
            const key = bucketKey(b);
            const c = checks[key] || {
              coachConfirmed: false,
              venueWeek1Confirmed: false,
              venueWeek2Confirmed: false,
              venueWeek3Confirmed: false,
            };
            const ids = selected[key] || [];
            return (
              <div key={key} className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm font-semibold">
                  {b.coach} · {b.center}
                </p>
                <p className="mt-1 text-xs text-gray-600">
                  {b.week1} / {b.week2} / {b.week3} · 결제자 {b.paidCount}명
                </p>
                <div className="mt-3 space-y-1">
                  {b.applications.map((a) => (
                    <label key={a.id} className="flex gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={ids.includes(a.id)}
                        onChange={(e) => {
                          setSelected((prev) => {
                            const cur = new Set(prev[key] || []);
                            if (e.target.checked) cur.add(a.id);
                            else cur.delete(a.id);
                            return { ...prev, [key]: [...cur] };
                          });
                        }}
                      />
                      <span>
                        {a.name} · {a.phone} · {a.orderNumber}
                        <span className="block text-xs text-gray-500">
                          결제 {a.paidAt || "-"} · 60일 기준{" "}
                          {a.refundDeadlineAt || "-"}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  {(
                    [
                      ["coachConfirmed", "코치 가능 확인"],
                      ["venueWeek1Confirmed", "1주차 대관 확인"],
                      ["venueWeek2Confirmed", "2주차 대관 확인"],
                      ["venueWeek3Confirmed", "3주차 대관 확인"],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean((c as any)[field])}
                        onChange={(e) =>
                          setChecks((prev) => ({
                            ...prev,
                            [key]: { ...c, [field]: e.target.checked },
                          }))
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <Button
                  type="button"
                  className="mt-3"
                  disabled={ids.length < 5 || ids.length > 7}
                  onClick={() => void approve(b)}
                >
                  개설 승인 ({ids.length}/7)
                </Button>
              </div>
            );
          })}
          {(overview?.matches || []).length === 0 ? (
            <p className="text-sm text-gray-500">매칭 가능한 결제 대기 건이 없습니다.</p>
          ) : null}
        </div>
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-bold">환불</h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              const res = await fetch("/api/3week/admin/refunds", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "enqueue" }),
              });
              const data = await res.json();
              setMessage(JSON.stringify(data));
              await refresh();
            }}
          >
            60일/개설실패 대상 생성
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              const res = await fetch("/api/3week/admin/refunds", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "process-all" }),
              });
              const data = await res.json();
              setMessage(JSON.stringify(data));
              await refresh();
            }}
          >
            환불 처리 실행
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              const res = await fetch("/api/3week/admin/sheet-retry", {
                method: "POST",
              });
              const data = await res.json();
              setMessage(JSON.stringify(data));
              await refresh();
            }}
          >
            시트 재시도
          </Button>
        </div>
        <div className="mt-3 overflow-x-auto text-xs">
          <table className="min-w-full border">
            <thead>
              <tr className="bg-slate-50 text-left">
                <th className="border px-2 py-1">주문</th>
                <th className="border px-2 py-1">상태</th>
                <th className="border px-2 py-1">사유</th>
                <th className="border px-2 py-1">시도</th>
                <th className="border px-2 py-1">오류</th>
                <th className="border px-2 py-1">액션</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.refunds || []).map((r: any) => (
                <tr key={r.id}>
                  <td className="border px-2 py-1">
                    {r.applications?.order_number || r.application_id}
                  </td>
                  <td className="border px-2 py-1">{r.status}</td>
                  <td className="border px-2 py-1">{r.reason}</td>
                  <td className="border px-2 py-1">{r.attempt_count}</td>
                  <td className="border px-2 py-1">{r.last_error || ""}</td>
                  <td className="border px-2 py-1">
                    <button
                      type="button"
                      className="text-blue-700 underline"
                      onClick={async () => {
                        const res = await fetch("/api/3week/admin/refunds", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "process-one",
                            applicationId: r.application_id,
                            forceRetry: true,
                          }),
                        });
                        setMessage(JSON.stringify(await res.json()));
                        await refresh();
                      }}
                    >
                      재시도
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-bold">신청·결제 현황</h2>
        <div className="mt-3 overflow-x-auto text-xs">
          <table className="min-w-full border">
            <thead>
              <tr className="bg-slate-50 text-left">
                <th className="border px-2 py-1">주문</th>
                <th className="border px-2 py-1">상태</th>
                <th className="border px-2 py-1">코치</th>
                <th className="border px-2 py-1">센터</th>
                <th className="border px-2 py-1">고객</th>
                <th className="border px-2 py-1">결제일</th>
                <th className="border px-2 py-1">60일</th>
                <th className="border px-2 py-1">시트오류</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.applications || []).map((a: any) => (
                <tr key={a.id}>
                  <td className="border px-2 py-1">{a.order_number}</td>
                  <td className="border px-2 py-1">{a.status}</td>
                  <td className="border px-2 py-1">{a.coach}</td>
                  <td className="border px-2 py-1">{a.center}</td>
                  <td className="border px-2 py-1">
                    {a.customer_name} {a.customer_phone}
                  </td>
                  <td className="border px-2 py-1">{a.paid_at || ""}</td>
                  <td className="border px-2 py-1">{a.refund_deadline_at || ""}</td>
                  <td className="border px-2 py-1">{a.sheet_sync_error || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-bold">감사 로그</h2>
        <ul className="mt-2 space-y-1 text-xs text-gray-700">
          {(overview?.events || []).map((e: any) => (
            <li key={e.id}>
              {e.created_at} · {e.actor} · {e.action} · {e.entity_id}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
