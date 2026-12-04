import { NextRequest, NextResponse } from "next/server";
import { requireThreeWeekAdmin } from "@/lib/three-week/admin-auth";
import { processThreeWeekSheetOutbox } from "@/lib/three-week/sheet-sync";

export async function POST(request: NextRequest) {
  const auth = await requireThreeWeekAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }
  console.log("[3주과정관리자] 시트 재시도:", auth.email);
  const result = await processThreeWeekSheetOutbox(30);
  return NextResponse.json({ success: result.ok, ...result });
}
