import { NextRequest, NextResponse } from "next/server";
import { processDueRefunds } from "@/lib/three-week/refunds";
import { processThreeWeekSheetOutbox } from "@/lib/three-week/sheet-sync";

/**
 * Vercel Cron 또는 수동 호출.
 * Authorization: Bearer $CRON_SECRET 또는 THREE_WEEK_CRON_SECRET
 */
export async function POST(request: NextRequest) {
  const secret =
    process.env.THREE_WEEK_CRON_SECRET || process.env.CRON_SECRET || "";
  const auth = request.headers.get("authorization") || "";
  const token = auth.toLowerCase().startsWith("bearer ")
    ? auth.slice(7).trim()
    : "";

  if (!secret || token !== secret) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  console.log("[3주과정Cron] 환불·시트 배치 시작");
  const refunds = await processDueRefunds("cron");
  const sheets = await processThreeWeekSheetOutbox(30);
  return NextResponse.json({ success: true, refunds, sheets });
}

export async function GET(request: NextRequest) {
  return POST(request);
}
