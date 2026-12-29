import { NextResponse } from "next/server";
import {
  getFunnelDailyTotals,
  getFunnelInboundTotal,
} from "@/app/actions/notion";
import { SUPPLIES_COUNT_PATH, SUPPLIES_FUNNEL_KEY } from "@/lib/supplies-link";

export const dynamic = "force-dynamic";

const getKoreanDateString = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(
    new Date(),
  );

/** 개발자 모드에서 수영준비물 자료 링크 클릭 수를 보여 준다. 숫자는 올리지 않는다. */
export async function GET() {
  const dateKey = getKoreanDateString();
  const [todayResult, totalResult] = await Promise.all([
    getFunnelDailyTotals(dateKey, SUPPLIES_FUNNEL_KEY),
    getFunnelInboundTotal(SUPPLIES_FUNNEL_KEY),
  ]);

  const today = todayResult.success ? todayResult.totals[0] || 0 : 0;
  const total = totalResult.success ? totalResult.total : today;

  console.log("[수영준비물] 클릭 수 조회", { dateKey, today, total });

  return NextResponse.json({
    date: dateKey,
    today,
    total,
    path: SUPPLIES_COUNT_PATH,
  });
}
