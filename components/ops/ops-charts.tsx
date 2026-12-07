"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const COLORS = ["#2563eb", "#0d9488", "#ea580c", "#7c3aed", "#db2777", "#65a30d"];

function moneyShort(n: number) {
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억`;
  if (Math.abs(n) >= 10_000) return `${Math.round(n / 10_000)}만`;
  return n.toLocaleString("ko-KR");
}

function aggregateSum(
  rows: Record<string, unknown>[],
  keyFn: (row: Record<string, unknown>) => string,
  valueFn: (row: Record<string, unknown>) => number,
) {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = keyFn(row) || "(없음)";
    map.set(key, (map.get(key) || 0) + valueFn(row));
  }
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);
}

function ChartCard(props: {
  title: string;
  children: React.ReactNode;
  empty?: boolean;
}) {
  return (
    <div className="rounded-xl border bg-white p-3">
      <h3 className="mb-2 text-sm font-semibold text-slate-800">{props.title}</h3>
      {props.empty ? (
        <p className="py-10 text-center text-xs text-gray-500">표시할 데이터가 없습니다.</p>
      ) : (
        <div className="h-64 w-full">{props.children}</div>
      )}
    </div>
  );
}

function MoneyBar(props: { data: { name: string; value: number }[]; color?: string }) {
  if (!props.data.length) return null;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={props.data} margin={{ top: 8, right: 8, left: 0, bottom: 48 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="name"
          interval={0}
          angle={-25}
          textAnchor="end"
          height={60}
          tick={{ fontSize: 11 }}
        />
        <YAxis tickFormatter={moneyShort} width={48} tick={{ fontSize: 11 }} />
        <Tooltip
          formatter={(v: number) => [`${Number(v).toLocaleString("ko-KR")}원`, "금액"]}
          labelStyle={{ fontWeight: 600 }}
        />
        <Bar dataKey="value" fill={props.color || COLORS[0]} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function CountBar(props: { data: { name: string; value: number }[]; color?: string }) {
  if (!props.data.length) return null;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={props.data} margin={{ top: 8, right: 8, left: 0, bottom: 48 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="name"
          interval={0}
          angle={-25}
          textAnchor="end"
          height={60}
          tick={{ fontSize: 11 }}
        />
        <YAxis allowDecimals={false} width={36} tick={{ fontSize: 11 }} />
        <Tooltip formatter={(v: number) => [`${v}명/건`, "수"]} />
        <Bar dataKey="value" fill={props.color || COLORS[1]} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function SimplePie(props: { data: { name: string; value: number }[] }) {
  if (!props.data.length) return null;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={props.data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          outerRadius={80}
          label={({ name, percent }) =>
            `${name} ${((percent || 0) * 100).toFixed(0)}%`
          }
        >
          {props.data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(v: number) => [`${v}`, "수"]} />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function OpsCharts(props: {
  section: string;
  rows: Record<string, unknown>[];
  summary?: any;
}) {
  const { section, rows, summary } = props;
  if (!rows.length) return null;

  if (section === "profit" || section === "sales") {
    const salesByCenter = aggregateSum(
      rows.filter((r) => r.rowType !== "center_total"),
      (r) => String(r.center || ""),
      (r) => Number(r.salesNum) || 0,
    );
    const profitByCenter = aggregateSum(
      rows.filter((r) => r.rowType !== "center_total"),
      (r) => String(r.center || ""),
      (r) => Number(r.netProfitNum) || 0,
    );
    const salesByProgram = aggregateSum(
      rows.filter((r) => r.rowType !== "center_total"),
      (r) => String(r.program || ""),
      (r) => Number(r.salesNum) || 0,
    );
    const headByDate = aggregateSum(
      rows.filter((r) => r.rowType !== "center_total"),
      (r) => String(r.dateLabel || r.date || ""),
      (r) => Number(r.headcount ?? r.paidCount) || 0,
    );

    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard title="센터별 매출" empty={!salesByCenter.length}>
          <MoneyBar data={salesByCenter} color="#2563eb" />
        </ChartCard>
        {section === "profit" ? (
          <ChartCard title="센터별 순이익" empty={!profitByCenter.length}>
            <MoneyBar data={profitByCenter} color="#0d9488" />
          </ChartCard>
        ) : (
          <ChartCard title="프로그램별 매출" empty={!salesByProgram.length}>
            <MoneyBar data={salesByProgram} color="#ea580c" />
          </ChartCard>
        )}
        <ChartCard title="프로그램별 매출 비중" empty={!salesByProgram.length}>
          <SimplePie data={salesByProgram} />
        </ChartCard>
        <ChartCard title="수업일별 인원" empty={!headByDate.length}>
          <CountBar data={headByDate} color="#7c3aed" />
        </ChartCard>
        {section === "sales" && summary ? (
          <div className="rounded-xl border bg-slate-50 p-3 text-sm lg:col-span-2">
            <strong>한눈에</strong>: 특강{" "}
            {Number(summary.specialSales || 0).toLocaleString()}원 · 진단{" "}
            {Number(summary.diagnosisSales || 0).toLocaleString()}원 · 총{" "}
            {Number(summary.totalSales || 0).toLocaleString()}원
          </div>
        ) : null}
      </div>
    );
  }

  if (section === "advance") {
    const byCenter =
      summary?.byCenter?.map((x: any) => ({
        name: x.center,
        value: Number(x.count) || 0,
      })) ||
      aggregateSum(
        rows,
        (r) => String(r.center || ""),
        () => 1,
      );
    const byStroke =
      summary?.byStroke?.map((x: any) => ({
        name: x.stroke,
        value: Number(x.count) || 0,
      })) ||
      aggregateSum(
        rows,
        (r) => String(r.stroke || ""),
        () => 1,
      );
    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard title="센터별 사전신청" empty={!byCenter.length}>
          <CountBar data={byCenter} />
        </ChartCard>
        <ChartCard title="영법별 사전신청" empty={!byStroke.length}>
          <CountBar data={byStroke} color="#ea580c" />
        </ChartCard>
      </div>
    );
  }

  if (section === "confirmed" || section === "students") {
    const byCenter = aggregateSum(
      rows,
      (r) => String(r.center || ""),
      () => 1,
    );
    const byClass = aggregateSum(
      rows,
      (r) => String(r.className || ""),
      () => 1,
    );
    const byStatus = aggregateSum(
      rows,
      (r) =>
        String(
          r.confirmedStatus || r.reservationStatus || r.paymentStatus || "기타",
        ),
      () => 1,
    );
    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard title="센터별 인원" empty={!byCenter.length}>
          <CountBar data={byCenter} />
        </ChartCard>
        <ChartCard
          title={section === "students" ? "상태별 인원" : "클래스별 인원"}
          empty={!(section === "students" ? byStatus.length : byClass.length)}
        >
          {section === "students" ? (
            <SimplePie data={byStatus} />
          ) : (
            <CountBar data={byClass} color="#db2777" />
          )}
        </ChartCard>
      </div>
    );
  }

  if (section === "alimtalk") {
    const byClass = aggregateSum(
      rows,
      (r) => String(r.className || r.클래스명 || ""),
      () => 1,
    );
    const byCenter = aggregateSum(
      rows,
      (r) => String(r.center || r.장소 || ""),
      () => 1,
    );
    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard title="장소별 대상" empty={!byCenter.length}>
          <CountBar data={byCenter} />
        </ChartCard>
        <ChartCard title="클래스별 대상" empty={!byClass.length}>
          <CountBar data={byClass} color="#0d9488" />
        </ChartCard>
      </div>
    );
  }

  if (section === "coach") {
    const byClass = aggregateSum(
      rows,
      (r) => String(r.className || ""),
      () => 1,
    );
    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard title="클래스별 인원" empty={!byClass.length}>
          <CountBar data={byClass} />
        </ChartCard>
      </div>
    );
  }

  return null;
}
