import { NextRequest, NextResponse } from "next/server";
import {
  createOpsSessionToken,
  getOpsSessionCookieOptions,
  readOpsSessionToken,
  requireOpsAdmin,
  verifyOpsPassword,
  OPS_ADMIN_COOKIE,
} from "@/lib/ops-admin/auth";
import { OPS_ADMIN_EMAIL } from "@/lib/ops-admin/constants";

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

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const password = String(body.password || "");
  console.log("[운영관리] 로그인 시도");

  if (!verifyOpsPassword(password)) {
    return NextResponse.json(
      { success: false, error: "비밀번호가 올바르지 않습니다." },
      { status: 401 },
    );
  }

  const token = createOpsSessionToken(OPS_ADMIN_EMAIL);
  const cookie = getOpsSessionCookieOptions(token);
  const res = NextResponse.json({
    success: true,
    email: OPS_ADMIN_EMAIL,
  });
  res.cookies.set(cookie);
  console.log("[운영관리] 로그인 성공");
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set({
    name: OPS_ADMIN_COOKIE,
    value: "",
    httpOnly: true,
    path: "/",
    maxAge: 0,
  });
  console.log("[운영관리] 로그아웃");
  return res;
}

/** 세션 유효성만 확인할 때 쿠키 직접 읽기용 */
export function peekOpsSession(request: NextRequest) {
  return readOpsSessionToken(request.cookies.get(OPS_ADMIN_COOKIE)?.value);
}
