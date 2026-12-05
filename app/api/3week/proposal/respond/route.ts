import { NextRequest, NextResponse } from "next/server";
import { respondProposedSchedule } from "@/lib/three-week/matching";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const result = await respondProposedSchedule({
    applicationId: String(body.applicationId || ""),
    phone: String(body.phone || ""),
    accept: Boolean(body.accept),
  });
  if (!result.ok) {
    return NextResponse.json(
      { success: false, error: result.error },
      { status: 400 },
    );
  }
  return NextResponse.json({ success: true, ...result });
}
