import { NextRequest, NextResponse } from "next/server";
import { requireOpsAdmin } from "@/lib/ops-admin/auth";
import type { OpsFilters } from "@/lib/ops-admin/queries";
import {
  queryAdvance,
  queryAlimtalk,
  queryCoach,
  queryConfirmed,
  queryMeta,
  queryProfit,
  querySales,
  queryStudents,
} from "@/lib/ops-admin/queries";
import { clearOpsSheetCache } from "@/lib/ops-admin/sheets-client";

export async function GET(request: NextRequest) {
  const auth = await requireOpsAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }

  const sp = request.nextUrl.searchParams;
  const section = sp.get("section") || "meta";
  const filters: OpsFilters = {
    center: sp.get("center") || undefined,
    dateFrom: sp.get("dateFrom") || undefined,
    dateTo: sp.get("dateTo") || undefined,
    date: sp.get("date") || undefined,
    month: sp.get("month") || undefined,
    program: sp.get("program") || undefined,
    stroke: sp.get("stroke") || undefined,
    session: sp.get("session") || undefined,
    className: sp.get("className") || undefined,
    reservationStatus: sp.get("reservationStatus") || undefined,
    paymentStatus: sp.get("paymentStatus") || undefined,
    lastNotify: sp.get("lastNotify") || undefined,
    q: sp.get("q") || undefined,
    coach: sp.get("coach") || undefined,
    alimtalkSheet: sp.get("alimtalkSheet") || undefined,
    alimtalkKind: (sp.get("alimtalkKind") as OpsFilters["alimtalkKind"]) || undefined,
    includeCenterTotal: sp.get("includeCenterTotal") === "1",
    force: sp.get("refresh") === "1",
  };

  console.log("[운영관리API] 조회:", { section, actor: auth.email, filters });

  try {
    if (filters.force) clearOpsSheetCache();
    let data;
    switch (section) {
      case "meta":
        data = await queryMeta(Boolean(filters.force));
        break;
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
          { success: false, error: "알 수 없는 section" },
          { status: 400 },
        );
    }
    return NextResponse.json({ success: true, ...data });
  } catch (e: any) {
    console.error("[운영관리API] 조회 실패:", e?.message || e);
    return NextResponse.json(
      {
        success: false,
        error:
          e?.message ||
          "시트 데이터를 불러오지 못했습니다. 연결·권한·탭 이름을 확인해 주세요.",
      },
      { status: 502 },
    );
  }
}
