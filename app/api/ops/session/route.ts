import { NextRequest, NextResponse } from "next/server";
import { OPS_ADMIN_COOKIE, requireOpsAdmin } from "@/lib/ops-admin/auth";
import { OPS_ADMIN_EMAIL } from "@/lib/ops-admin/constants";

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
  const auth = await requireOpsAdmin(fakeReq);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }
  const res = NextResponse.json({
    success: true,
    email: auth.email,
    allowedEmail: OPS_ADMIN_EMAIL,
  });
  res.cookies.set(OPS_ADMIN_COOKIE, accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  console.log("[운영관리] 세션 쿠키 발급:", auth.email);
  return res;
}

export async function GET(request: NextRequest) {
  const auth = await requireOpsAdmin(request);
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
  res.cookies.set(OPS_ADMIN_COOKIE, "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
  });
  return res;
}
