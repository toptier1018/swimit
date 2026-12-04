import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import {
  THREE_WEEK_ADMIN_EMAIL,
  THREE_WEEK_REQUIRED_PROJECT_REF,
} from "@/lib/three-week/constants";

const COOKIE_NAME = "swimit_tw3_admin";

function getAuthClients() {
  const url =
    process.env.THREE_WEEK_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_THREE_WEEK_SUPABASE_URL ||
    "";
  const anon =
    process.env.THREE_WEEK_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_THREE_WEEK_SUPABASE_ANON_KEY ||
    "";
  const service =
    process.env.THREE_WEEK_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "";
  const projectRef =
    process.env.THREE_WEEK_SUPABASE_PROJECT_REF ||
    process.env.SUPABASE_PROJECT_REF ||
    "";

  return { url, anon, service, projectRef };
}

export function getThreeWeekBrowserAuthConfig() {
  const { url, anon } = getAuthClients();
  if (!url || !anon) {
    return { ok: false as const, error: "관리자 인증용 Supabase 설정이 없습니다." };
  }
  const intended =
    process.env.THREE_WEEK_SUPABASE_PROJECT_REF ||
    THREE_WEEK_REQUIRED_PROJECT_REF;
  if (!url.includes(intended)) {
    return {
      ok: false as const,
      error: `관리자 인증은 설정된 Supabase 프로젝트(${intended})로만 가능합니다.`,
    };
  }
  return { ok: true as const, url, anonKey: anon };
}

async function verifyAccessToken(accessToken: string): Promise<
  | { ok: true; email: string }
  | { ok: false; error: string }
> {
  const { url, anon, service } = getAuthClients();
  const key = service || anon;
  if (!url || !key) {
    return { ok: false, error: "인증 서버 설정 오류" };
  }
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user?.email) {
    return { ok: false, error: "인증 정보가 유효하지 않습니다." };
  }
  const email = data.user.email.trim().toLowerCase();
  if (email !== THREE_WEEK_ADMIN_EMAIL.toLowerCase()) {
    console.warn("[3주과정관리자] 허용되지 않은 이메일:", email);
    return { ok: false, error: "관리자 권한이 없습니다." };
  }
  return { ok: true, email };
}

export async function requireThreeWeekAdmin(request?: NextRequest): Promise<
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
  const cookieToken = cookieStore.get(COOKIE_NAME)?.value || "";
  const token = bearer || cookieToken;

  if (!token) {
    return { ok: false, error: "로그인이 필요합니다.", status: 401 };
  }

  const verified = await verifyAccessToken(token);
  if (!verified.ok) {
    return { ok: false, error: verified.error, status: 403 };
  }

  console.log("[3주과정관리자] 인증 성공:", verified.email);
  return { ok: true, email: verified.email };
}

export { COOKIE_NAME as THREE_WEEK_ADMIN_COOKIE };
