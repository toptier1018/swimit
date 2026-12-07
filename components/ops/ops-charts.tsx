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

export type OpsChartFilter = {
  center?: string;
  program?: string;
  stroke?: string;
  date?: string;
  className?: string;
  reservationStatus?: string;
};

type ChartPoint = {
  name: string;
  value: number;
  filter?: OpsChartFilter;
};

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
  filterFn?: (row: Record<string, unknown>, key: string) => OpsChartFilter,
): ChartPoint[] {
  const map = new Map<string, { value: number; filter?: OpsChartFilter }>();
  for (const row of rows) {
    const key = keyFn(row) || "(없음)";
    const prev = map.get(key) || { value: 0 };
    prev.value += valueFn(row);
    if (!prev.filter && filterFn) prev.filter = filterFn(row, key);
    map.set(key, prev);
  }
  return [...map.entries()]
    .map(([name, v]) => ({ name, value: v.value, filter: v.filter }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);
}

function ChartCard(props: {
  title: string;
  hint?: string;
  children: React.ReactNode;
  empty?: boolean;
}) {
  return (
    <div className="rounded-xl border bg-white p-3">
      <h3 className="mb-0.5 text-sm font-semibold text-slate-800">{props.title}</h3>
      {props.hint ? (
        <p className="mb-2 text-[11px] text-blue-700">{props.hint}</p>
      ) : null}
      {props.empty ? (
        <p className="py-10 text-center text-xs text-gray-500">
          표시할 데이터가 없습니다.
        </p>
      ) : (
        <div className="h-64 w-full">{props.children}</div>
      )}
    </div>
  );
}

function MoneyBar(props: {
  data: ChartPoint[];
  color?: string;
  onSelect?: (point: ChartPoint) => void;
}) {
  if (!props.data.length) return null;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={props.data}
        margin={{ top: 8, right: 8, left: 0, bottom: 48 }}
      >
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
          formatter={(v: number) => [
            `${Number(v).toLocaleString("ko-KR")}원`,
            "금액",
          ]}
          labelStyle={{ fontWeight: 600 }}
        />
        <Bar
          dataKey="value"
          fill={props.color || COLORS[0]}
          radius={[4, 4, 0, 0]}
          cursor={props.onSelect ? "pointer" : "default"}
          onClick={(data: any) => {
            if (!props.onSelect) return;
            const point = data?.payload as ChartPoint | undefined;
            if (point?.name) props.onSelect(point);
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

function CountBar(props: {
  data: ChartPoint[];
  color?: string;
  onSelect?: (point: ChartPoint) => void;
}) {
  if (!props.data.length) return null;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={props.data}
        margin={{ top: 8, right: 8, left: 0, bottom: 48 }}
      >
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
        <Bar
          dataKey="value"
          fill={props.color || COLORS[1]}
          radius={[4, 4, 0, 0]}
          cursor={props.onSelect ? "pointer" : "default"}
          onClick={(data: any) => {
            if (!props.onSelect) return;
            const point = data?.payload as ChartPoint | undefined;
            if (point?.name) props.onSelect(point);
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

function SimplePie(props: {
  data: ChartPoint[];
  onSelect?: (point: ChartPoint) => void;
}) {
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
          cursor={props.onSelect ? "pointer" : "default"}
          label={({ name, percent }) =>
            `${name} ${((percent || 0) * 100).toFixed(0)}%`
          }
          onClick={(_data: any, index: number) => {
            if (!props.onSelect) return;
            const point = props.data[index];
            if (point) props.onSelect(point);
          }}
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
  onFilter?: (filter: OpsChartFilter) => void;
}) {
  const { section, rows, summary, onFilter } = props;
  if (!rows.length) return null;

  const select = (point: ChartPoint, fallback: OpsChartFilter) => {
    const filter = { ...fallback, ...(point.filter || {}) };
    console.log("[운영관리그래프] 클릭 필터:", filter);
    onFilter?.(filter);
  };

  if (section === "profit" || section === "sales") {
    const programRows = rows.filter((r) => r.rowType !== "center_total");
    const salesByCenter = aggregateSum(
      programRows,
      (r) => String(r.center || ""),
      (r) => Number(r.salesNum) || 0,
      (_r, key) => ({ center: key }),
    );
    const profitByCenter = aggregateSum(
      programRows,
      (r) => String(r.center || ""),
      (r) => Number(r.netProfitNum) || 0,
      (_r, key) => ({ center: key }),
    );
    const salesByProgram = aggregateSum(
      programRows,
      (r) => String(r.program || ""),
      (r) => Number(r.salesNum) || 0,
      (_r, key) => ({ program: key }),
    );
    const headByDate = aggregateSum(
      programRows,
      (r) => String(r.dateLabel || r.date || ""),
      (r) => Number(r.headcount ?? r.paidCount) || 0,
      (r) => ({ date: String(r.date || "") }),
    );

    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard
          title="센터별 매출"
          hint="막대를 누르면 해당 센터만 봅니다"
          empty={!salesByCenter.length}
        >
          <MoneyBar
            data={salesByCenter}
            color="#2563eb"
            onSelect={(p) => select(p, { center: p.name })}
          />
        </ChartCard>
        {section === "profit" ? (
          <ChartCard
            title="센터별 순이익"
            hint="막대를 누르면 해당 센터만 봅니다"
            empty={!profitByCenter.length}
          >
            <MoneyBar
              data={profitByCenter}
              color="#0d9488"
              onSelect={(p) => select(p, { center: p.name })}
            />
          </ChartCard>
        ) : (
          <ChartCard
            title="프로그램별 매출"
            hint="막대를 누르면 해당 프로그램만 봅니다"
            empty={!salesByProgram.length}
          >
            <MoneyBar
              data={salesByProgram}
              color="#ea580c"
              onSelect={(p) => select(p, { program: p.name })}
            />
          </ChartCard>
        )}
        <ChartCard
          title="프로그램별 매출 비중"
          hint="조각을 누르면 해당 프로그램만 봅니다"
          empty={!salesByProgram.length}
        >
          <SimplePie
            data={salesByProgram}
            onSelect={(p) => select(p, { program: p.name })}
          />
        </ChartCard>
        <ChartCard
          title="수업일별 인원"
          hint="막대를 누르면 해당 수업일만 봅니다"
          empty={!headByDate.length}
        >
          <CountBar
            data={headByDate}
            color="#7c3aed"
            onSelect={(p) => select(p, p.filter || {})}
          />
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
    const byCenter: ChartPoint[] =
      summary?.byCenter?.map((x: any) => ({
        name: x.center,
        value: Number(x.count) || 0,
        filter: { center: x.center },
      })) ||
      aggregateSum(
        rows,
        (r) => String(r.center || ""),
        () => 1,
        (_r, key) => ({ center: key }),
      );
    const byStroke: ChartPoint[] =
      summary?.byStroke?.map((x: any) => ({
        name: x.stroke,
        value: Number(x.count) || 0,
        filter: { stroke: x.stroke },
      })) ||
      aggregateSum(
        rows,
        (r) => String(r.stroke || ""),
        () => 1,
        (_r, key) => ({ stroke: key }),
      );
    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard
          title="센터별 사전신청"
          hint="클릭하면 해당 센터만"
          empty={!byCenter.length}
        >
          <CountBar
            data={byCenter}
            onSelect={(p) => select(p, { center: p.name })}
          />
        </ChartCard>
        <ChartCard
          title="영법별 사전신청"
          hint="클릭하면 해당 영법만"
          empty={!byStroke.length}
        >
          <CountBar
            data={byStroke}
            color="#ea580c"
            onSelect={(p) => select(p, { stroke: p.name })}
          />
        </ChartCard>
      </div>
    );
  }

  if (section === "confirmed" || section === "students") {
    const byCenter = aggregateSum(
      rows,
      (r) => String(r.center || ""),
      () => 1,
      (_r, key) => ({ center: key }),
    );
    const byClass = aggregateSum(
      rows,
      (r) => String(r.className || ""),
      () => 1,
      (_r, key) => ({ className: key }),
    );
    const byStatus = aggregateSum(
      rows,
      (r) =>
        String(
          r.confirmedStatus || r.reservationStatus || r.paymentStatus || "기타",
        ),
      () => 1,
      (_r, key) => ({ reservationStatus: key }),
    );
    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard
          title="센터별 인원"
          hint="클릭하면 해당 센터만"
          empty={!byCenter.length}
        >
          <CountBar
            data={byCenter}
            onSelect={(p) => select(p, { center: p.name })}
          />
        </ChartCard>
        <ChartCard
          title={section === "students" ? "상태별 인원" : "클래스별 인원"}
          hint="클릭하면 해당 항목만"
          empty={!(section === "students" ? byStatus.length : byClass.length)}
        >
          {section === "students" ? (
            <SimplePie
              data={byStatus}
              onSelect={(p) => select(p, { reservationStatus: p.name })}
            />
          ) : (
            <CountBar
              data={byClass}
              color="#db2777"
              onSelect={(p) => select(p, { className: p.name })}
            />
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
      (_r, key) => ({ className: key }),
    );
    const byCenter = aggregateSum(
      rows,
      (r) => String(r.center || r.장소 || ""),
      () => 1,
      (_r, key) => ({ center: key }),
    );
    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard
          title="장소별 대상"
          hint="클릭하면 해당 센터만"
          empty={!byCenter.length}
        >
          <CountBar
            data={byCenter}
            onSelect={(p) => select(p, { center: p.name })}
          />
        </ChartCard>
        <ChartCard
          title="클래스별 대상"
          hint="클릭하면 해당 클래스만"
          empty={!byClass.length}
        >
          <CountBar
            data={byClass}
            color="#0d9488"
            onSelect={(p) => select(p, { className: p.name })}
          />
        </ChartCard>
      </div>
    );
  }

  if (section === "coach") {
    const byClass = aggregateSum(
      rows,
      (r) => String(r.className || ""),
      () => 1,
      (_r, key) => ({ className: key }),
    );
    return (
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ChartCard
          title="클래스별 인원"
          hint="클릭하면 해당 클래스만"
          empty={!byClass.length}
        >
          <CountBar
            data={byClass}
            onSelect={(p) => select(p, { className: p.name })}
          />
        </ChartCard>
      </div>
    );
  }

  return null;
}
