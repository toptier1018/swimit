import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import {
  OPS_ADMIN_COOKIE,
  OPS_ADMIN_EMAIL,
} from "@/lib/ops-admin/constants";

function getPassword(): string {
  return process.env.OPS_ADMIN_PASSWORD?.trim() || "";
}

function getSigningSecret(): string {
  return (
    process.env.OPS_ADMIN_SESSION_SECRET?.trim() ||
    process.env.OPS_ADMIN_PASSWORD?.trim() ||
    ""
  );
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function verifyOpsPassword(password: string): boolean {
  const expected = getPassword();
  if (!expected) {
    console.error("[운영관리] OPS_ADMIN_PASSWORD 환경변수가 없습니다.");
    return false;
  }
  return safeEqual(String(password || ""), expected);
}

export function createOpsSessionToken(email = OPS_ADMIN_EMAIL): string {
  const secret = getSigningSecret();
  if (!secret) throw new Error("세션 서명 비밀키가 없습니다.");
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12시간
  const payload = `${email}|${exp}`;
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  return Buffer.from(`${payload}|${sig}`).toString("base64url");
}

export function readOpsSessionToken(
  token: string | undefined | null,
): { ok: true; email: string } | { ok: false } {
  if (!token) return { ok: false };
  const secret = getSigningSecret();
  if (!secret) return { ok: false };
  try {
    const raw = Buffer.from(token, "base64url").toString("utf8");
    const parts = raw.split("|");
    if (parts.length !== 3) return { ok: false };
    const [email, expStr, sig] = parts;
    const payload = `${email}|${expStr}`;
    const expected = createHmac("sha256", secret).update(payload).digest("hex");
    if (!safeEqual(sig, expected)) return { ok: false };
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return { ok: false };
    return { ok: true, email };
  } catch {
    return { ok: false };
  }
}

export function getOpsSessionCookieOptions(token: string) {
  return {
    name: OPS_ADMIN_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  };
}

/**
 * 조회·수정·발송 API 공통 권한 검사.
 * 쿠키 세션 또는 개발용 헤더 x-ops-admin-password.
 */
export async function requireOpsAdmin(request?: NextRequest): Promise<
  | { ok: true; email: string }
  | { ok: false; error: string; status: number }
> {
  if (!getPassword()) {
    return {
      ok: false,
      error:
        "서버에 OPS_ADMIN_PASSWORD가 설정되지 않았습니다. 관리자에게 문의하세요.",
      status: 503,
    };
  }

  const cookieToken = request?.cookies.get(OPS_ADMIN_COOKIE)?.value;
  const fromCookie = readOpsSessionToken(cookieToken);
  if (fromCookie.ok) {
    return { ok: true, email: fromCookie.email };
  }

  const headerPw = request?.headers.get("x-ops-admin-password") || "";
  if (headerPw && verifyOpsPassword(headerPw)) {
    console.log("[운영관리] 헤더 비밀번호로 접근 허용");
    return { ok: true, email: OPS_ADMIN_EMAIL };
  }

  return {
    ok: false,
    error: "관리자 로그인이 필요합니다.",
    status: 401,
  };
}

export function getOpsBrowserAuthConfig() {
  const configured = Boolean(getPassword());
  return {
    ok: true as const,
    mode: "password" as const,
    email: OPS_ADMIN_EMAIL,
    configured,
  };
}

export { OPS_ADMIN_COOKIE };
