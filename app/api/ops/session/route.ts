import { NextRequest, NextResponse } from "next/server";
import {
  OPS_ADMIN_COOKIE,
  createOpsAdminSessionToken,
  requireOpsAdmin,
  verifyOpsAdminPassword,
} from "@/lib/ops-admin/auth";
import { OPS_ADMIN_EMAIL } from "@/lib/ops-admin/constants";

/** 비밀번호로 로그인 → httpOnly 세션 쿠키 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";

  console.log("[운영관리] 비밀번호 로그인 시도");
  if (!verifyOpsAdminPassword(password)) {
    return NextResponse.json(
      { success: false, error: "비밀번호가 올바르지 않습니다." },
      { status: 401 },
    );
  }

  const token = createOpsAdminSessionToken(OPS_ADMIN_EMAIL);
  const res = NextResponse.json({
    success: true,
    email: OPS_ADMIN_EMAIL,
  });
  res.cookies.set(OPS_ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  console.log("[운영관리] 세션 쿠키 발급:", OPS_ADMIN_EMAIL);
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
