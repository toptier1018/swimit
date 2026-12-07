"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";

type Section =
  | "profit"
  | "students"
  | "advance"
  | "coach"
  | "alimtalk";

type Meta = {
  centers: string[];
  months: string[];
  programs: string[];
  centerSheets: {
    label: string;
    confirmedSheet: string | null;
    alimtalkSheets: string[];
  }[];
  fetchedAt?: string;
};

const SECTIONS: { id: Section; label: string }[] = [
  { id: "profit", label: "손익관리" },
  { id: "students", label: "수강자" },
  { id: "advance", label: "사전예약" },
  { id: "coach", label: "코치용" },
  { id: "alimtalk", label: "알림톡 명단" },
];

export default function OpsAdminPage() {
  const [email, setEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [authError, setAuthError] = useState("");
  const [authedEmail, setAuthedEmail] = useState<string | null>(null);
  const [allowedEmail, setAllowedEmail] = useState("toptier1018@gmail.com");

  const [section, setSection] = useState<Section>("profit");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const [center, setCenter] = useState("");
  const [month, setMonth] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [program, setProgram] = useState("all");
  const [stroke, setStroke] = useState("");
  const [session, setSession] = useState("");
  const [reservationStatus, setReservationStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [q, setQ] = useState("");
  const [coach, setCoach] = useState("");
  const [alimtalkSheet, setAlimtalkSheet] = useState("");
  const [includeCenterTotal, setIncludeCenterTotal] = useState(false);

  const filters = useMemo(
    () => ({
      center: center || undefined,
      month: month || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      program: program || undefined,
      stroke: stroke || undefined,
      session: session || undefined,
      reservationStatus: reservationStatus || undefined,
      paymentStatus: paymentStatus || undefined,
      q: q || undefined,
      coach: coach || undefined,
      alimtalkSheet: alimtalkSheet || undefined,
      includeCenterTotal,
    }),
    [
      center,
      month,
      dateFrom,
      dateTo,
      program,
      stroke,
      session,
      reservationStatus,
      paymentStatus,
      q,
      coach,
      alimtalkSheet,
      includeCenterTotal,
    ],
  );

  const refreshSession = useCallback(async () => {
    const res = await fetch("/api/ops/session");
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      setAuthedEmail(data.email);
      setAuthError("");
      return true;
    }
    setAuthedEmail(null);
    return false;
  }, []);

  const loadMeta = useCallback(async (force = false) => {
    const res = await fetch(
      `/api/ops/query?section=meta${force ? "&refresh=1" : ""}`,
    );
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || "메타 정보를 불러오지 못했습니다.");
    }
    setMeta({
      centers: data.centers || [],
      months: data.months || [],
      programs: data.programs || [],
      centerSheets: data.centerSheets || [],
      fetchedAt: data.fetchedAt,
    });
    return data;
  }, []);

  const loadSection = useCallback(
    async (force = false) => {
      setLoading(true);
      setError("");
      setSelected(new Set());
      try {
        const params = new URLSearchParams({ section });
        Object.entries(filters).forEach(([k, v]) => {
          if (v === undefined || v === "" || v === false) return;
          if (k === "includeCenterTotal") {
            if (v) params.set("includeCenterTotal", "1");
            return;
          }
          params.set(k, String(v));
        });
        if (force) params.set("refresh", "1");
        console.log("[운영관리UI] 조회", Object.fromEntries(params));
        const res = await fetch(`/api/ops/query?${params.toString()}`);
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          setResult(null);
          setError(data?.error || "조회에 실패했습니다.");
          return;
        }
        setResult(data);
      } catch (e: any) {
        setError(e?.message || "조회 오류");
        setResult(null);
      } finally {
        setLoading(false);
      }
    },
    [filters, section],
  );

  useEffect(() => {
    void (async () => {
      const ok = await refreshSession();
      if (!ok) return;
      try {
        await loadMeta();
      } catch (e: any) {
        setError(e?.message || "초기 로드 실패");
      }
    })();
  }, [loadMeta, refreshSession]);

  useEffect(() => {
    if (!authedEmail) return;
    void loadSection(false);
  }, [authedEmail, section]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendOtp = async () => {
    setAuthError("");
    const confRes = await fetch("/api/ops/auth-config");
    const conf = await confRes.json().catch(() => null);
    if (!confRes.ok || !conf?.success) {
      setAuthError(conf?.error || "인증 설정을 불러오지 못했습니다.");
      return;
    }
    setAllowedEmail(conf.email || allowedEmail);
    if (email.trim().toLowerCase() !== String(conf.email).toLowerCase()) {
      setAuthError(`관리자 이메일은 ${conf.email} 만 가능합니다.`);
      return;
    }
    const supabase = createClient(conf.url, conf.anonKey);
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: conf.email,
      options: { shouldCreateUser: true },
    });
    if (otpError) {
      setAuthError(otpError.message);
      return;
    }
    setOtpSent(true);
  };

  const verifyOtp = async () => {
    setAuthError("");
    const confRes = await fetch("/api/ops/auth-config");
    const conf = await confRes.json().catch(() => null);
    if (!confRes.ok || !conf?.success) {
      setAuthError(conf?.error || "인증 설정 오류");
      return;
    }
    const supabase = createClient(conf.url, conf.anonKey);
    const { data, error: vError } = await supabase.auth.verifyOtp({
      email: conf.email,
      token: otp.trim(),
      type: "email",
    });
    if (vError || !data.session?.access_token) {
      setAuthError(vError?.message || "인증 실패");
      return;
    }
    const sessionRes = await fetch("/api/ops/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken: data.session.access_token }),
    });
    const sessionData = await sessionRes.json().catch(() => null);
    if (!sessionRes.ok || !sessionData?.success) {
      setAuthError(sessionData?.error || "세션 생성 실패");
      return;
    }
    setAuthedEmail(sessionData.email);
    try {
      await loadMeta(true);
    } catch (e: any) {
      setError(e?.message || "시트 연결 실패");
    }
  };

  const logout = async () => {
    await fetch("/api/ops/session", { method: "DELETE" });
    setAuthedEmail(null);
    setResult(null);
    setMeta(null);
  };

  const download = async (format: "csv" | "xlsx") => {
    setError("");
    try {
      const indexes =
        selected.size > 0 ? [...selected].sort((a, b) => a - b) : null;
      console.log("[운영관리UI] 다운로드", { section, format, indexes });
      const res = await fetch("/api/ops/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section,
          format,
          filters: {
            ...filters,
            includeCenterTotal: includeCenterTotal || undefined,
          },
          selectedIndexes: indexes,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error || "다운로드 실패");
        return;
      }
      const blob = await res.blob();
      const dispo = res.headers.get("Content-Disposition") || "";
      const match = dispo.match(/filename\*=UTF-8''([^;]+)/);
      const filename = match
        ? decodeURIComponent(match[1])
        : `swimit_${section}.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e?.message || "다운로드 오류");
    }
  };

  const alimtalkOptions = useMemo(() => {
    if (!meta?.centerSheets) return [] as string[];
    if (center) {
      const hit = meta.centerSheets.find(
        (c) =>
          c.label === center ||
          c.label.includes(center) ||
          center.includes(c.label),
      );
      return hit?.alimtalkSheets || [];
    }
    return meta.centerSheets.flatMap((c) => c.alimtalkSheets);
  }, [meta, center]);

  if (!authedEmail) {
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        <Link href="/" className="text-sm text-blue-700 underline">
          ← 스윔잇 홈
        </Link>
        <h1 className="mt-4 text-xl font-bold">스윔잇 운영 관리</h1>
        <p className="mt-2 text-sm text-gray-600">
          고객·손익 데이터가 있어 {allowedEmail} 로그인 후에만 볼 수 있습니다.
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
              <Button
                type="button"
                className="w-full"
                onClick={() => void verifyOtp()}
              >
                로그인
              </Button>
            </>
          )}
          {authError ? <p className="text-sm text-red-600">{authError}</p> : null}
        </div>
      </main>
    );
  }

  const columns: string[] = result?.columns || [];
  const labels: Record<string, string> = result?.columnLabels || {};
  const rows: Record<string, unknown>[] = result?.rows || [];

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">스윔잇 운영 관리</h1>
          <p className="text-xs text-gray-500">
            {authedEmail} · 원본 시트는 읽기만 합니다
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadSection(true)}
          >
            새로고침
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void logout()}>
            로그아웃
          </Button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              section === s.id
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <section className="mt-4 grid gap-2 rounded-xl border bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs">
          센터
          <select
            className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
            value={center}
            onChange={(e) => setCenter(e.target.value)}
          >
            <option value="">전체</option>
            {(meta?.centers || []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          월
          <select
            className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            <option value="">전체</option>
            {(meta?.months || []).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          시작일
          <input
            type="date"
            className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </label>
        <label className="text-xs">
          종료일
          <input
            type="date"
            className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </label>
        {(section === "profit" || section === "students") && (
          <label className="text-xs">
            프로그램
            <select
              className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
              value={program}
              onChange={(e) => setProgram(e.target.value)}
            >
              <option value="all">전체</option>
              <option value="특강">특강</option>
              <option value="진단">진단</option>
              <option value="스타트·턴">스타트·턴</option>
              {section === "profit" ? (
                <option value="센터합계">센터 합계만</option>
              ) : null}
            </select>
          </label>
        )}
        {(section === "students" ||
          section === "advance" ||
          section === "coach") && (
          <>
            <label className="text-xs">
              영법
              <input
                className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
                value={stroke}
                onChange={(e) => setStroke(e.target.value)}
                placeholder="예: 자유형"
              />
            </label>
            <label className="text-xs">
              타임
              <input
                className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
                value={session}
                onChange={(e) => setSession(e.target.value)}
                placeholder="예: 1부"
              />
            </label>
          </>
        )}
        {section === "students" && (
          <>
            <label className="text-xs">
              예약상태
              <input
                className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
                value={reservationStatus}
                onChange={(e) => setReservationStatus(e.target.value)}
                placeholder="예: 예약확정"
              />
            </label>
            <label className="text-xs">
              입금상태
              <input
                className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
                placeholder="예: 입금완료"
              />
            </label>
          </>
        )}
        {section === "coach" && (
          <label className="text-xs">
            코치
            <input
              className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
              value={coach}
              onChange={(e) => setCoach(e.target.value)}
              placeholder="비우면 전체 / 미배정"
            />
          </label>
        )}
        {section === "alimtalk" && (
          <label className="text-xs sm:col-span-2">
            알림톡 시트
            <select
              className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
              value={alimtalkSheet}
              onChange={(e) => setAlimtalkSheet(e.target.value)}
            >
              <option value="">센터 기본 시트 / 선택</option>
              {alimtalkOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs sm:col-span-2">
          검색 (이름·전화 등)
          <input
            className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {section === "profit" && (
          <label className="flex items-end gap-2 text-xs">
            <input
              type="checkbox"
              checked={includeCenterTotal}
              onChange={(e) => setIncludeCenterTotal(e.target.checked)}
            />
            센터 합계 행만 보기 (프로그램과 중복 합산 안 함)
          </label>
        )}
      </section>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={() => void loadSection(false)}>
          조회
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void download("xlsx")}
          disabled={!rows.length}
        >
          엑셀 다운로드
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void download("csv")}
          disabled={!rows.length}
        >
          CSV 다운로드
        </Button>
        <span className="text-xs text-gray-500">
          {selected.size > 0
            ? `선택 ${selected.size}행`
            : rows.length
              ? `전체 ${rows.length}행`
              : "결과 없음"}
          {result?.fetchedAt
            ? ` · 불러온 시각 ${new Date(result.fetchedAt).toLocaleString("ko-KR")}`
            : ""}
          {result?.cached ? " · 캐시" : ""}
        </span>
      </div>

      {error ? (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {result?.errorHint ? (
        <p className="mt-3 text-sm text-amber-800">{result.errorHint}</p>
      ) : null}
      {result?.note || result?.summary?.note ? (
        <p className="mt-2 text-xs text-gray-500">
          {result.note || result.summary?.note}
        </p>
      ) : null}
      {result?.summary?.basis ? (
        <p className="mt-1 text-xs text-gray-600">합계 기준: {result.summary.basis}</p>
      ) : null}
      {section === "profit" && result?.summary ? (
        <div className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded border bg-white px-2 py-1">
            매출합{" "}
            <strong>{Number(result.summary.salesSum || 0).toLocaleString()}원</strong>
          </div>
          <div className="rounded border bg-white px-2 py-1">
            비용합{" "}
            <strong>{Number(result.summary.costSum || 0).toLocaleString()}원</strong>
          </div>
          <div className="rounded border bg-white px-2 py-1">
            순이익합{" "}
            <strong>
              {Number(result.summary.profitSum || 0).toLocaleString()}원
            </strong>
          </div>
          <div className="rounded border bg-white px-2 py-1">
            행수 <strong>{result.summary.rowCount}</strong>
          </div>
        </div>
      ) : null}
      {section === "advance" && result?.summary?.byCenter ? (
        <div className="mt-2 text-xs text-gray-700">
          센터별:{" "}
          {result.summary.byCenter
            .map((x: any) => `${x.center} ${x.count}명`)
            .join(" · ")}
          <br />
          영법별:{" "}
          {result.summary.byStroke
            ?.map((x: any) => `${x.stroke} ${x.count}명`)
            .join(" · ")}
        </div>
      ) : null}

      {loading ? (
        <p className="mt-4 text-sm text-gray-500">불러오는 중…</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border">
          <table className="min-w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-2 py-2">
                  <input
                    type="checkbox"
                    checked={
                      rows.length > 0 && selected.size === rows.length
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelected(new Set(rows.map((_, i) => i)));
                      } else setSelected(new Set());
                    }}
                  />
                </th>
                {columns.map((c) => (
                  <th key={c} className="whitespace-nowrap px-2 py-2 font-semibold">
                    {labels[c] || c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className="border-t odd:bg-white even:bg-slate-50">
                  <td className="px-2 py-1.5">
                    <input
                      type="checkbox"
                      checked={selected.has(i)}
                      onChange={(e) => {
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(i);
                          else next.delete(i);
                          return next;
                        });
                      }}
                    />
                  </td>
                  {columns.map((c) => (
                    <td key={c} className="whitespace-nowrap px-2 py-1.5">
                      {String(row[c] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td
                    className="px-3 py-6 text-center text-gray-500"
                    colSpan={columns.length + 1}
                  >
                    조건에 맞는 데이터가 없습니다. 필터를 바꾼 뒤 「조회」를
                    눌러 주세요.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      {columns.length ? (
        <p className="mt-3 text-xs text-gray-500">
          표시·다운로드 열:{" "}
          {columns.map((c) => labels[c] || c).join(" · ")}
        </p>
      ) : null}
    </main>
  );
}
