import { NextRequest, NextResponse } from "next/server";
import { requireThreeWeekAdmin } from "@/lib/three-week/admin-auth";
import { invitePayment, proposeAlternateSchedule } from "@/lib/three-week/matching";

export async function POST(request: NextRequest) {
  const auth = await requireThreeWeekAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "invite");
  const applicationIds = Array.isArray(body.applicationIds)
    ? body.applicationIds.map((v: unknown) => String(v))
    : [];
  const week1 = String(body.week1 || "");

  console.log("[3주과정관리자] invite/propose:", {
    action,
    actor: auth.email,
    week1,
    count: applicationIds.length,
  });

  if (action === "propose") {
    const result = await proposeAlternateSchedule({
      applicationIds,
      week1,
      actor: auth.email,
    });
    return NextResponse.json({ success: result.ok, ...result });
  }

  const result = await invitePayment({
    applicationIds,
    week1,
    paymentDeadlineAt: String(body.paymentDeadlineAt || ""),
    actor: auth.email,
  });
  return NextResponse.json({ success: result.ok, ...result }, { status: result.ok ? 200 : 400 });
}
