import "server-only";
import { NextRequest } from "next/server";
import {
  OPS_ADMIN_COOKIE,
  OPS_ADMIN_EMAIL,
} from "@/lib/ops-admin/constants";

/**
 * 운영 관리(/ops)는 내부용으로 비밀번호 없이 사용합니다.
 * URL을 아는 사람은 접근 가능하니, 링크 공유에만 주의하세요.
 */
export async function requireOpsAdmin(_request?: NextRequest): Promise<
  | { ok: true; email: string }
  | { ok: false; error: string; status: number }
> {
  console.log("[운영관리] 비밀번호 없이 접근 허용:", OPS_ADMIN_EMAIL);
  return { ok: true, email: OPS_ADMIN_EMAIL };
}

export function getOpsBrowserAuthConfig() {
  return {
    ok: true as const,
    mode: "open" as const,
    email: OPS_ADMIN_EMAIL,
    configured: true,
  };
}

export function verifyOpsPassword(_password: string): boolean {
  return true;
}

export function createOpsSessionToken(email = OPS_ADMIN_EMAIL): string {
  return Buffer.from(`${email}|open`).toString("base64url");
}

export function readOpsSessionToken(
  _token?: string | null,
): { ok: true; email: string } | { ok: false } {
  return { ok: true, email: OPS_ADMIN_EMAIL };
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

export { OPS_ADMIN_COOKIE };
