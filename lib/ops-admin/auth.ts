import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { OPS_ADMIN_COOKIE, OPS_ADMIN_EMAIL } from "@/lib/ops-admin/constants";

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12시간

/** 관리자 비밀번호 — 이메일 OTP 없이 사용 */
export function getOpsAdminPassword(): string {
  return (
    process.env.OPS_ADMIN_PASSWORD?.trim() ||
    process.env.SYNC_SHEETS_SECRET?.trim() ||
    process.env.SHEET_AUTOMATION_SECRET?.trim() ||
    ""
  );
}

function getSigningSecret() {
  return (
    process.env.OPS_ADMIN_SESSION_SECRET?.trim() ||
    getOpsAdminPassword() ||
    "swimit-ops-dev-only"
  );
}

function signPayload(payload: string) {
  return createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
}

export function createOpsAdminSessionToken(email = OPS_ADMIN_EMAIL) {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = `${email.toLowerCase()}|${exp}`;
  return `${payload}.${signPayload(payload)}`;
}

export function verifyOpsAdminSessionToken(token: string):
  | { ok: true; email: string }
  | { ok: false; error: string } {
  const raw = String(token || "").trim();
  const parts = raw.split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "세션이 올바르지 않습니다." };
  }
  const [payload, sig] = parts;
  const expected = signPayload(payload);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, error: "세션 서명이 올바르지 않습니다." };
    }
  } catch {
    return { ok: false, error: "세션 검증 실패" };
  }
  const [email, expStr] = payload.split("|");
  const exp = Number(expStr);
  if (!email || !Number.isFinite(exp) || Date.now() > exp) {
    return { ok: false, error: "세션이 만료되었습니다. 다시 로그인해 주세요." };
  }
  if (email.toLowerCase() !== OPS_ADMIN_EMAIL.toLowerCase()) {
    return { ok: false, error: "관리자 권한이 없습니다." };
  }
  return { ok: true, email };
}

export function verifyOpsAdminPassword(password: string): boolean {
  const expected = getOpsAdminPassword();
  if (!expected) {
    console.error("[운영관리] OPS_ADMIN_PASSWORD(또는 SYNC_SHEETS_SECRET) 미설정");
    return false;
  }
  const a = Buffer.from(String(password || ""));
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function getOpsBrowserAuthConfig() {
  const configured = Boolean(getOpsAdminPassword());
  if (!configured) {
    return {
      ok: false as const,
      error:
        "관리자 비밀번호가 설정되지 않았습니다. Vercel/로컬에 OPS_ADMIN_PASSWORD 를 넣어 주세요.",
    };
  }
  return {
    ok: true as const,
    mode: "password" as const,
    email: OPS_ADMIN_EMAIL,
  };
}

export async function requireOpsAdmin(request?: NextRequest): Promise<
  | { ok: true; email: string }
  | { ok: false; error: string; status: number }
> {
  const header =
    request?.headers.get("authorization") ||
    request?.headers.get("Authorization") ||
    "";
  const bearer = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(OPS_ADMIN_COOKIE)?.value || "";
  const token = bearer || cookieToken;
  if (!token) {
    return { ok: false, error: "로그인이 필요합니다.", status: 401 };
  }
  const verified = verifyOpsAdminSessionToken(token);
  if (!verified.ok) {
    return { ok: false, error: verified.error, status: 403 };
  }
  console.log("[운영관리] 인증 성공:", verified.email);
  return { ok: true, email: verified.email };
}

export { OPS_ADMIN_COOKIE };
