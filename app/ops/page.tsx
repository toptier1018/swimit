"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  OpsCharts,
  type OpsChartFilter,
} from "@/components/ops/ops-charts";

type Section =
  | "profit"
  | "sales"
  | "students"
  | "confirmed"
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
  { id: "profit", label: "손익·매출" },
  { id: "sales", label: "기간 매출" },
  { id: "students", label: "수강자 운영" },
  { id: "confirmed", label: "확정 수강자" },
  { id: "advance", label: "사전예약" },
  { id: "coach", label: "코치용 명단" },
  { id: "alimtalk", label: "알림톡" },
];

/** 오늘(Asia/Seoul) 기준 YYYY-MM */
function currentSeoulMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value || "2026";
  const m = parts.find((p) => p.type === "month")?.value || "01";
  return `${y}-${m}`;
}

export default function OpsAdminPage() {
  const [ready, setReady] = useState(false);
  const [section, setSection] = useState<Section>("profit");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [statusBusy, setStatusBusy] = useState(false);
  const [showCharts, setShowCharts] = useState(true);

  const [center, setCenter] = useState("");
  const [month, setMonth] = useState(currentSeoulMonth);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [date, setDate] = useState("");
  const [program, setProgram] = useState("all");
  const [stroke, setStroke] = useState("");
  const [session, setSession] = useState("");
  const [className, setClassName] = useState("");
  const [reservationStatus, setReservationStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [q, setQ] = useState("");
  const [coach, setCoach] = useState("");
  const [alimtalkKind, setAlimtalkKind] = useState("confirm");
  const [includeCenterTotal, setIncludeCenterTotal] = useState(false);

  const filters = useMemo(
    () => ({
      center: center || undefined,
      month: month || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      date: date || undefined,
      program: program || undefined,
      stroke: stroke || undefined,
      session: session || undefined,
      className: className || undefined,
      reservationStatus: reservationStatus || undefined,
      paymentStatus: paymentStatus || undefined,
      q: q || undefined,
      coach: coach || undefined,
      alimtalkKind: alimtalkKind || undefined,
      includeCenterTotal,
    }),
    [
      center,
      month,
      dateFrom,
      dateTo,
      date,
      program,
      stroke,
      session,
      className,
      reservationStatus,
      paymentStatus,
      q,
      coach,
      alimtalkKind,
      includeCenterTotal,
    ],
  );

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
    async (
      force = false,
      override?: Partial<Record<string, string | boolean | undefined>>,
    ) => {
      setLoading(true);
      setError("");
      setSelected(new Set());
      try {
        const merged = { ...filters, ...(override || {}) };
        const params = new URLSearchParams({ section });
        Object.entries(merged).forEach(([k, v]) => {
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

  const applyChartFilter = useCallback(
    (patch: OpsChartFilter) => {
      const next: Partial<Record<string, string | boolean | undefined>> = {};
      if (patch.center) {
        setCenter(patch.center);
        next.center = patch.center;
      }
      if (patch.program) {
        setProgram(patch.program);
        next.program = patch.program;
      }
      if (patch.stroke) {
        setStroke(patch.stroke);
        next.stroke = patch.stroke;
      }
      if (patch.className) {
        setClassName(patch.className);
        setStroke(patch.className);
        next.className = patch.className;
        next.stroke = patch.className;
      }
      if (patch.reservationStatus) {
        setReservationStatus(patch.reservationStatus);
        next.reservationStatus = patch.reservationStatus;
      }
      if (patch.date) {
        setDate(patch.date);
        setDateFrom(patch.date);
        setDateTo(patch.date);
        next.date = patch.date;
        next.dateFrom = patch.date;
        next.dateTo = patch.date;
      }
      console.log("[운영관리UI] 그래프 클릭 → 필터", patch);
      void loadSection(false, next).then(() => {
        document
          .getElementById("ops-result-table")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    },
    [loadSection],
  );

  useEffect(() => {
    void (async () => {
      try {
        console.log("[운영관리UI] 비밀번호 없이 바로 시작");
        await loadMeta();
        setReady(true);
      } catch (e: any) {
        setError(e?.message || "초기 로드 실패");
        setReady(true);
      }
    })();
  }, [loadMeta]);

  useEffect(() => {
    if (!ready) return;
    void loadSection(false);
  }, [ready, section]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const updateStatus = async (
    orderNumber: string,
    patch: Record<string, string>,
  ) => {
    setStatusBusy(true);
    setError("");
    try {
      console.log("[운영관리UI] 상태 변경", { orderNumber, patch });
      const res = await fetch("/api/ops/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, patch }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "상태 변경 실패");
        return;
      }
      await loadSection(true);
    } catch (e: any) {
      setError(e?.message || "상태 변경 오류");
    } finally {
      setStatusBusy(false);
    }
  };

  const updateFreeInvite = async (row: any) => {
    const free = window.prompt(
      `${row.center} / ${row.program} / ${row.dateLabel}\n무료초대 인원`,
      String(row.freeInvites ?? 0),
    );
    if (free == null) return;
    setStatusBusy(true);
    setError("");
    try {
      const res = await fetch("/api/ops/free-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: row.date,
          center: row.center,
          program: row.program,
          freeInvites: Number(free),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "무료초대 저장 실패");
        return;
      }
      await loadSection(true);
    } catch (e: any) {
      setError(e?.message || "무료초대 오류");
    } finally {
      setStatusBusy(false);
    }
  };

  const dryRunSend = async () => {
    if (!rows.length) return;
    const indexes =
      selected.size > 0 ? [...selected].sort((a, b) => a - b) : rows.map((_, i) => i);
    const items = indexes.map((i) => {
      const r = rows[i] as any;
      return {
        orderNumber: r.orderNumber || r.신청번호,
        phone: r.phone || r.휴대폰,
        name: r.name || r.고객명,
        date: r.date || "",
        dateLabel: r.dateLabel || r.특강일 || r.날짜,
        center: r.center || r.장소,
        className: r.className || r.클래스명,
        session: r.session || r.타임,
      };
    });
    setStatusBusy(true);
    setError("");
    try {
      console.log("[운영관리UI] 알림톡 dry-run", { count: items.length });
      const res = await fetch("/api/ops/alimtalk/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: alimtalkKind === "waitlist" ? "waitlist" : "confirm",
          live: false,
          items,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "발송 검증 실패");
        return;
      }
      alert(
        `${data.message}\n성공 ${data.successCount} / 실패 ${data.failCount}\n(실제 고객에게 보내지 않음)`,
      );
    } catch (e: any) {
      setError(e?.message || "발송 검증 오류");
    } finally {
      setStatusBusy(false);
    }
  };

  const goConfirmedFromProfit = () => {
    if (!center) {
      setError("센터를 먼저 선택해 주세요.");
      return;
    }
    setSection("confirmed");
  };

  const columns: string[] = result?.columns || [];
  const labels: Record<string, string> = result?.columnLabels || {};
  const rows: Record<string, unknown>[] = result?.rows || [];

  if (!ready) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-sm text-gray-600">
        운영 관리 불러오는 중…
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/" className="text-sm text-blue-700 underline">
            ← 스윔잇 홈
          </Link>
          <h1 className="mt-2 text-xl font-bold">스윔잇 운영 관리</h1>
          <p className="text-xs text-gray-500">
            로그인 없이 바로 사용 · 시트 수식과 같은 규칙으로 명단·손익을 계산합니다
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
            {Array.from(
              new Set([month, ...(meta?.months || [])].filter(Boolean)),
            )
              .sort()
              .reverse()
              .map((m) => (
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
        {(section === "confirmed" ||
          section === "coach" ||
          section === "alimtalk") && (
          <label className="text-xs">
            수업일(단일)
            <input
              type="date"
              className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        )}
        {(section === "profit" ||
          section === "sales" ||
          section === "students") && (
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
          section === "confirmed" ||
          section === "advance" ||
          section === "coach") && (
          <>
            <label className="text-xs">
              영법/클래스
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
        {section === "coach" && (
          <label className="text-xs">
            클래스명(코치용)
            <input
              className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="시트 I2와 같은 클래스"
            />
          </label>
        )}
        {section === "students" && (
          <>
            <label className="text-xs">
              확정예약상태
              <select
                className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
                value={reservationStatus}
                onChange={(e) => setReservationStatus(e.target.value)}
              >
                <option value="">전체</option>
                <option value="예약확정">예약확정</option>
                <option value="예약대기">예약대기</option>
                <option value="취소">취소</option>
                <option value="이월">이월</option>
              </select>
            </label>
            <label className="text-xs">
              입금상태
              <select
                className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
              >
                <option value="">전체</option>
                <option value="입금완료">입금완료</option>
                <option value="미입금">미입금</option>
                <option value="환불완료">환불완료</option>
              </select>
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
            알림톡 종류
            <select
              className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-sm"
              value={alimtalkKind}
              onChange={(e) => setAlimtalkKind(e.target.value)}
            >
              <option value="confirm">예약확정 안내 대상</option>
              <option value="waitlist">예약대기 안내 대상</option>
              <option value="sent">이미 보낸 고객</option>
              <option value="failed">발송 실패·오류</option>
            </select>
          </label>
        )}
        <label className="text-xs sm:col-span-2">
          검색 (이름·전화·신청번호)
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
        {section === "profit" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={goConfirmedFromProfit}
          >
            이 센터 확정 명단
          </Button>
        ) : null}
        {section === "alimtalk" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!rows.length || statusBusy}
            onClick={() => void dryRunSend()}
          >
            발송 검증(dry-run)
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant={showCharts ? "default" : "outline"}
          onClick={() => setShowCharts((v) => !v)}
          disabled={!rows.length}
        >
          {showCharts ? "그래프 숨기기" : "그래프로 보기"}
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
          {statusBusy ? " · 처리 중…" : ""}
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
        <p className="mt-1 text-xs text-gray-600">
          합계 기준: {result.summary.basis}
        </p>
      ) : null}

      {(section === "profit" || section === "sales") && result?.summary ? (
        <div className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {section === "sales" ? (
            <>
              <div className="rounded border bg-white px-2 py-1">
                특강 매출{" "}
                <strong>
                  {Number(result.summary.specialSales || 0).toLocaleString()}원
                </strong>
              </div>
              <div className="rounded border bg-white px-2 py-1">
                진단 매출{" "}
                <strong>
                  {Number(result.summary.diagnosisSales || 0).toLocaleString()}원
                </strong>
              </div>
              <div className="rounded border bg-white px-2 py-1">
                총매출{" "}
                <strong>
                  {Number(result.summary.totalSales || 0).toLocaleString()}원
                </strong>
              </div>
              <div className="rounded border bg-white px-2 py-1">
                실구매 건수{" "}
                <strong>{result.summary.paidEnrollmentCount}</strong>
                <div className="text-[10px] text-gray-500">
                  {result.summary.paidEnrollmentBasis}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="rounded border bg-white px-2 py-1">
                매출합{" "}
                <strong>
                  {Number(result.summary.salesSum || 0).toLocaleString()}원
                </strong>
              </div>
              <div className="rounded border bg-white px-2 py-1">
                비용합{" "}
                <strong>
                  {Number(result.summary.costSum || 0).toLocaleString()}원
                </strong>
              </div>
              <div className="rounded border bg-white px-2 py-1">
                순이익합{" "}
                <strong>
                  {Number(result.summary.profitSum || 0).toLocaleString()}원
                </strong>
              </div>
              <div className="rounded border bg-white px-2 py-1">
                실구매 인원합{" "}
                <strong>
                  {Number(result.summary.paidHeadcountSum || 0).toLocaleString()}
                  명
                </strong>
                <div className="text-[10px] text-gray-500">
                  {result.summary.paidHeadcountBasis ||
                    "수강 건수(고유 고객 수 아님)"}
                </div>
              </div>
              <div className="rounded border bg-white px-2 py-1">
                행수 <strong>{result.summary.rowCount}</strong>
              </div>
            </>
          )}
        </div>
      ) : null}

      {section === "advance" && result?.summary ? (
        <div className="mt-2 text-xs text-gray-700">
          신청 건수 {result.summary.applicationCount ?? result.summary.rowCount}
          건 · 고객 수 {result.summary.customerCount ?? "-"}명
          <br />
          센터별:{" "}
          {(result.summary.byCenter || [])
            .map((x: any) => `${x.center} ${x.count}건`)
            .join(" · ")}
          <br />
          영법별:{" "}
          {(result.summary.byStroke || [])
            .map((x: any) => `${x.stroke} ${x.count}건`)
            .join(" · ")}
        </div>
      ) : null}

      {!loading && showCharts && rows.length ? (
        <OpsCharts
          section={section}
          rows={rows}
          summary={result?.summary}
          onFilter={applyChartFilter}
        />
      ) : null}

      {loading ? (
        <p className="mt-4 text-sm text-gray-500">불러오는 중…</p>
      ) : (
        <div
          id="ops-result-table"
          className="mt-4 overflow-x-auto rounded-xl border"
        >
          <table className="min-w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-2 py-2">
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && selected.size === rows.length}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelected(new Set(rows.map((_, i) => i)));
                      } else setSelected(new Set());
                    }}
                  />
                </th>
                {columns.map((c) => (
                  <th
                    key={c}
                    className="whitespace-nowrap px-2 py-2 font-semibold"
                  >
                    {labels[c] || c}
                  </th>
                ))}
                {section === "students" || section === "profit" ? (
                  <th className="whitespace-nowrap px-2 py-2 font-semibold">
                    작업
                  </th>
                ) : null}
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
                  {section === "students" ? (
                    <td className="whitespace-nowrap px-2 py-1.5">
                      <select
                        className="rounded border px-1 py-0.5 text-xs"
                        disabled={statusBusy || String(row.source) === "vip"}
                        defaultValue=""
                        onChange={(e) => {
                          const v = e.target.value;
                          e.target.value = "";
                          if (!v) return;
                          const [field, value] = v.split(":");
                          void updateStatus(String(row.orderNumber), {
                            [field]: value,
                          });
                        }}
                      >
                        <option value="">상태 변경…</option>
                        <option value="confirmedStatus:예약확정">
                          확정→예약확정
                        </option>
                        <option value="confirmedStatus:예약대기">
                          확정→예약대기
                        </option>
                        <option value="confirmedStatus:취소">확정→취소</option>
                        <option value="confirmedStatus:이월">확정→이월</option>
                        <option value="paymentStatus:입금완료">
                          입금→입금완료
                        </option>
                        <option value="paymentStatus:미입금">입금→미입금</option>
                        <option value="paymentStatus:환불완료">
                          입금→환불완료
                        </option>
                      </select>
                    </td>
                  ) : null}
                  {section === "profit" ? (
                    <td className="whitespace-nowrap px-2 py-1.5">
                      {row.rowType === "program" ? (
                        <button
                          type="button"
                          className="text-xs text-blue-700 underline"
                          disabled={statusBusy}
                          onClick={() => void updateFreeInvite(row)}
                        >
                          무료초대
                        </button>
                      ) : (
                        "-"
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td
                    className="px-3 py-6 text-center text-gray-500"
                    colSpan={
                      columns.length +
                      1 +
                      (section === "students" || section === "profit" ? 1 : 0)
                    }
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
          표시·다운로드 열: {columns.map((c) => labels[c] || c).join(" · ")}
        </p>
      ) : null}
    </main>
  );
}
