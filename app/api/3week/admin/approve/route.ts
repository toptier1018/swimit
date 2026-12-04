import { NextRequest, NextResponse } from "next/server";
import { requireThreeWeekAdmin } from "@/lib/three-week/admin-auth";
import { approveCourse } from "@/lib/three-week/matching";
import { processThreeWeekSheetOutbox } from "@/lib/three-week/sheet-sync";

export async function POST(request: NextRequest) {
  const auth = await requireThreeWeekAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => ({}));
  const applicationIds = Array.isArray(body.applicationIds)
    ? body.applicationIds.map((v: unknown) => String(v))
    : [];

  console.log("[3주과정관리자] 개설 승인 요청:", {
    actor: auth.email,
    coach: body.coach,
    center: body.center,
    week1: body.week1,
    count: applicationIds.length,
  });

  const result = await approveCourse({
    coach: String(body.coach || ""),
    center: String(body.center || ""),
    week1: String(body.week1 || ""),
    applicationIds,
    coachConfirmed: Boolean(body.coachConfirmed),
    venueWeek1Confirmed: Boolean(body.venueWeek1Confirmed),
    venueWeek2Confirmed: Boolean(body.venueWeek2Confirmed),
    venueWeek3Confirmed: Boolean(body.venueWeek3Confirmed),
    actor: auth.email,
  });

  if (!result.ok) {
    return NextResponse.json(
      { success: false, error: result.error, code: result.code },
      { status: 400 },
    );
  }

  try {
    await processThreeWeekSheetOutbox(10);
  } catch (e) {
    console.error("[3주과정관리자] 승인 후 시트 동기화 실패:", e);
  }

  return NextResponse.json({ success: true, courseId: result.courseId });
}
