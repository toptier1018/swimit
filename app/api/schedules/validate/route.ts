import { NextRequest, NextResponse } from "next/server";
import { checkNewBookingOnServer } from "@/lib/schedule-error-log";

/** 신청 정보를 저장하기 전에 서버 기준으로 일정을 확인한다. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const check = await checkNewBookingOnServer("신청 전 확인", {
    classKey: String(body.classKey || ""),
    scheduleId: body.scheduleId,
    classDate: body.classDate,
  });
  if (!check.ok) return NextResponse.json({ success: false, error: check.error, code: check.code }, { status: 400 });
  return NextResponse.json({ success: true, scheduleId: check.scheduleId, classDate: check.classDate });
}
