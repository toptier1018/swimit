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
  applicantCount: number;
  paidCount: number;
  canReview: boolean;
  canApprovePreview: boolean;
  applications: {
    id: string;
    orderNumber: string;
    name: string;
    phone: string;
    status: string;
    flexibility: string | null;
    paidAt: string | null;
    paymentDeadlineAt: string | null;
    proposedWeek1: string | null;
    proposedConfirmedAt: string | null;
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
  const [deadlineByBucket, setDeadlineByBucket] = useState<Record<string, string>>({});
  const [proposeWeek1ByBucket, setProposeWeek1ByBucket] = useState<
    Record<string, string>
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

  if (!authedEmail) {
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        <Link href="/3week" className="text-sm text-blue-700 underline">
          ← 신청 페이지
        </Link>
        <h1 className="mt-4 text-xl font-bold">3주 과정 관리자</h1>
        <p className="mt-2 text-sm text-gray-600">
          {THREE_WEEK_ADMIN_EMAIL} 로만 로그인할 수 있습니다.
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
          {authError ? <p className="text-sm text-red-600">{authError}</p> : null}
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
        <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-sm break-all">
          {message}
        </p>
      ) : null}
      {loading ? <p className="mt-4 text-sm text-gray-500">불러오는 중…</p> : null}

      <section className="mt-8">
        <h2 className="text-sm font-bold">
          코치·센터·일정별 신청/결제 인원 (은평·동탄 분리)
        </h2>
        <p className="mt-1 text-xs text-gray-500">
          신청자 5명 이상 = 개설 검토 가능. 개설 확정은 실제 결제자 5명 이상 +
          코치·3주 대관 확인 필요.
        </p>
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
            const paidIds = b.applications
              .filter((a) => a.status === "paid_waiting")
              .map((a) => a.id);
            return (
              <div key={key} className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm font-semibold">
                  {b.coach} · {b.center}
                </p>
                <p className="mt-1 text-xs text-gray-600">
                  {b.week1} / {b.week2} / {b.week3} · 신청 {b.applicantCount}명 ·
                  결제 {b.paidCount}명
                  {b.canReview ? " · 검토가능" : ""}
                  {b.canApprovePreview ? " · 승인후보" : ""}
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
                        {a.name} · {a.phone} · {a.status}
                        <span className="block text-xs text-gray-500">
                          {a.orderNumber} · 조율=
                          {a.flexibility || "-"}
                          {a.proposedWeek1
                            ? ` · 제안=${a.proposedWeek1}${a.proposedConfirmedAt ? "(확인됨)" : "(미확인)"}`
                            : ""}
                          {a.paymentDeadlineAt
                            ? ` · 마감=${a.paymentDeadlineAt}`
                            : ""}
                          {a.proposedWeek1 && !a.proposedConfirmedAt ? (
                            <>
                              {" "}
                              ·{" "}
                              <a
                                className="text-blue-700 underline"
                                href={`/3week/proposal?applicationId=${a.id}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                재확인링크
                              </a>
                            </>
                          ) : null}
                          {a.status === "payment_invited" ||
                          a.status === "pending_payment" ? (
                            <>
                              {" "}
                              ·{" "}
                              <a
                                className="text-blue-700 underline"
                                href={`/3week/pay?applicationId=${a.id}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                결제링크
                              </a>
                            </>
                          ) : null}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div>
                    <label className="block text-xs text-gray-500">결제 마감일</label>
                    <input
                      type="datetime-local"
                      className="rounded border px-2 py-1 text-sm"
                      value={deadlineByBucket[key] || ""}
                      onChange={(e) =>
                        setDeadlineByBucket((prev) => ({
                          ...prev,
                          [key]: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={ids.length === 0 || !deadlineByBucket[key]}
                    onClick={async () => {
                      const res = await fetch("/api/3week/admin/invite", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "invite",
                          applicationIds: ids,
                          week1: b.week1,
                          paymentDeadlineAt: new Date(
                            deadlineByBucket[key],
                          ).toISOString(),
                        }),
                      });
                      setMessage(JSON.stringify(await res.json()));
                      await refresh();
                    }}
                  >
                    선택 고객 결제 안내
                  </Button>
                  <div>
                    <label className="block text-xs text-gray-500">
                      다른 일정 제안 (첫 일요일)
                    </label>
                    <input
                      type="date"
                      className="rounded border px-2 py-1 text-sm"
                      value={proposeWeek1ByBucket[key] || ""}
                      onChange={(e) =>
                        setProposeWeek1ByBucket((prev) => ({
                          ...prev,
                          [key]: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={ids.length === 0 || !proposeWeek1ByBucket[key]}
                    onClick={async () => {
                      const week1 = proposeWeek1ByBucket[key];
                      if (week1 === b.week1) {
                        setMessage(
                          "이미 선택한 일정과 같으면 제안이 필요 없습니다. 다른 첫 일요일을 입력하세요.",
                        );
                        return;
                      }
                      const res = await fetch("/api/3week/admin/invite", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "propose",
                          applicationIds: ids,
                          week1,
                        }),
                      });
                      setMessage(JSON.stringify(await res.json()));
                      await refresh();
                    }}
                  >
                    변경 일정 재확인 제안
                  </Button>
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
                  disabled={
                    paidIds.filter((id) => ids.includes(id)).length < 5 ||
                    paidIds.filter((id) => ids.includes(id)).length > 7
                  }
                  onClick={async () => {
                    const assignIds = ids.filter((id) => paidIds.includes(id));
                    const res = await fetch("/api/3week/admin/approve", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        coach: b.coach,
                        center: b.center,
                        week1: b.week1,
                        applicationIds: assignIds,
                        ...c,
                      }),
                    });
                    setMessage(JSON.stringify(await res.json()));
                    await refresh();
                  }}
                >
                  결제자 개설 확정 (
                  {ids.filter((id) => paidIds.includes(id)).length}/7)
                </Button>
              </div>
            );
          })}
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
              setMessage(JSON.stringify(await res.json()));
              await refresh();
            }}
          >
            환불대상 생성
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
              setMessage(JSON.stringify(await res.json()));
              await refresh();
            }}
          >
            환불 실행
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              const res = await fetch("/api/3week/admin/sheet-retry", {
                method: "POST",
              });
              setMessage(JSON.stringify(await res.json()));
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
                <th className="border px-2 py-1">오류</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.refunds || []).map((r: any) => (
                <tr key={r.id}>
                  <td className="border px-2 py-1">
                    {r.tw3_applications?.order_number ||
                      r.applications?.order_number ||
                      r.application_id}
                  </td>
                  <td className="border px-2 py-1">{r.status}</td>
                  <td className="border px-2 py-1">{r.reason}</td>
                  <td className="border px-2 py-1">{r.last_error || ""}</td>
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
                <th className="border px-2 py-1">신청번호</th>
                <th className="border px-2 py-1">상태</th>
                <th className="border px-2 py-1">코치</th>
                <th className="border px-2 py-1">센터</th>
                <th className="border px-2 py-1">고객</th>
                <th className="border px-2 py-1">조율</th>
                <th className="border px-2 py-1">결제마감</th>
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
                  <td className="border px-2 py-1">
                    {a.schedule_flexibility || ""}
                  </td>
                  <td className="border px-2 py-1">
                    {a.payment_deadline_at || a.refund_deadline_at || ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
