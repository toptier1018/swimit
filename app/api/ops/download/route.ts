import { NextRequest, NextResponse } from "next/server";
import { requireOpsAdmin } from "@/lib/ops-admin/auth";
import {
  buildCsv,
  buildDownloadFilename,
  buildXlsxBuffer,
} from "@/lib/ops-admin/export";
import type { OpsFilters } from "@/lib/ops-admin/queries";
import {
  queryAdvance,
  queryAlimtalk,
  queryCoach,
  queryConfirmed,
  queryProfit,
  querySales,
  queryStudents,
} from "@/lib/ops-admin/queries";

export async function POST(request: NextRequest) {
  const auth = await requireOpsAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => ({}));
  const section = String(body.section || "");
  const format = body.format === "xlsx" ? "xlsx" : "csv";
  const selectedIds = Array.isArray(body.selectedIndexes)
    ? body.selectedIndexes.map((n: unknown) => Number(n)).filter((n: number) =>
        Number.isFinite(n),
      )
    : null;
  const filters = (body.filters || {}) as OpsFilters;

  console.log("[운영관리API] 다운로드:", {
    section,
    format,
    actor: auth.email,
    selected: selectedIds?.length ?? "all",
  });

  try {
    let data:
      | Awaited<ReturnType<typeof queryProfit>>
      | Awaited<ReturnType<typeof querySales>>
      | Awaited<ReturnType<typeof queryStudents>>
      | Awaited<ReturnType<typeof queryConfirmed>>
      | Awaited<ReturnType<typeof queryAdvance>>
      | Awaited<ReturnType<typeof queryCoach>>
      | Awaited<ReturnType<typeof queryAlimtalk>>;

    switch (section) {
      case "profit":
        data = await queryProfit(filters);
        break;
      case "sales":
        data = await querySales(filters);
        break;
      case "students":
        data = await queryStudents(filters);
        break;
      case "confirmed":
        data = await queryConfirmed(filters);
        break;
      case "advance":
        data = await queryAdvance(filters);
        break;
      case "coach":
        data = await queryCoach(filters);
        break;
      case "alimtalk":
        data = await queryAlimtalk(filters);
        break;
      default:
        return NextResponse.json(
          { success: false, error: "지원하지 않는 section" },
          { status: 400 },
        );
    }

    let rows = (data.rows as Record<string, unknown>[]).map((row) => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        out[k] = v == null ? "" : v;
      }
      return out;
    });
    if (selectedIds && selectedIds.length > 0) {
      rows = selectedIds
        .map((i: number) => rows[i])
        .filter(Boolean) as Record<string, unknown>[];
    }

    const filename = buildDownloadFilename({
      kind: section,
      center: filters.center,
      month: filters.month,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      ext: format,
    });

    if (format === "csv") {
      const csv = buildCsv({
        columns: data.columns,
        columnLabels: data.columnLabels as Record<string, string>,
        rows,
      });
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        },
      });
    }

    const buf = await buildXlsxBuffer({
      sheetName: section,
      columns: data.columns,
      columnLabels: data.columnLabels as Record<string, string>,
      rows,
    });
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (e: any) {
    console.error("[운영관리API] 다운로드 실패:", e?.message || e);
    return NextResponse.json(
      { success: false, error: e?.message || "다운로드 실패" },
      { status: 502 },
    );
  }
}
