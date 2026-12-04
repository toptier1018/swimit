import { NextRequest, NextResponse } from "next/server";
import {
  requireThreeWeekAdmin,
  THREE_WEEK_ADMIN_COOKIE,
} from "@/lib/three-week/admin-auth";
import { THREE_WEEK_ADMIN_EMAIL } from "@/lib/three-week/constants";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const accessToken =
    typeof body.accessToken === "string" ? body.accessToken.trim() : "";
  if (!accessToken) {
    return NextResponse.json(
      { success: false, error: "accessToken이 필요합니다." },
      { status: 400 },
    );
  }

  const fakeReq = new NextRequest(request.url, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const auth = await requireThreeWeekAdmin(fakeReq);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }

  const res = NextResponse.json({
    success: true,
    email: auth.email,
    allowedEmail: THREE_WEEK_ADMIN_EMAIL,
  });
  res.cookies.set(THREE_WEEK_ADMIN_COOKIE, accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  console.log("[3주과정관리자] 세션 쿠키 발급:", auth.email);
  return res;
}

export async function GET(request: NextRequest) {
  const auth = await requireThreeWeekAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }
  return NextResponse.json({ success: true, email: auth.email });
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(THREE_WEEK_ADMIN_COOKIE, "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
  });
  return res;
}
