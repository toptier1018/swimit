import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { OPS_ADMIN_COOKIE, OPS_ADMIN_EMAIL } from "@/lib/ops-admin/constants";

function getAuthEnv() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_THREE_WEEK_SUPABASE_URL ||
    process.env.THREE_WEEK_SUPABASE_URL ||
    "";
  const anon =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_THREE_WEEK_SUPABASE_ANON_KEY ||
    process.env.THREE_WEEK_SUPABASE_ANON_KEY ||
    "";
  const service =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.THREE_WEEK_SUPABASE_SERVICE_ROLE_KEY ||
    "";
  return { url, anon, service };
}

export function getOpsBrowserAuthConfig() {
  const { url, anon } = getAuthEnv();
  if (!url || !anon) {
    console.error("[운영관리] Supabase URL/Anon Key 없음 — .env.local 확인 필요");
    return {
      ok: false as const,
      error:
        "관리자 로그인용 Supabase URL/Anon Key가 없습니다. 배포 사이트(https://swimit.vercel.app/ops)를 쓰거나, 로컬에서는 .env.local에 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY를 넣은 뒤 개발 서버를 다시 시작해 주세요.",
    };
  }
  return { ok: true as const, url, anonKey: anon, email: OPS_ADMIN_EMAIL };
}

async function verifyAccessToken(accessToken: string) {
  const { url, anon, service } = getAuthEnv();
  const key = service || anon;
  if (!url || !key) return { ok: false as const, error: "인증 서버 설정 오류" };
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user?.email) {
    return { ok: false as const, error: "인증 정보가 유효하지 않습니다." };
  }
  const email = data.user.email.trim().toLowerCase();
  if (email !== OPS_ADMIN_EMAIL.toLowerCase()) {
    console.warn("[운영관리] 허용되지 않은 이메일:", email);
    return { ok: false as const, error: "관리자 권한이 없습니다." };
  }
  return { ok: true as const, email };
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
  const verified = await verifyAccessToken(token);
  if (!verified.ok) {
    return { ok: false, error: verified.error, status: 403 };
  }
  console.log("[운영관리] 인증 성공:", verified.email);
  return { ok: true, email: verified.email };
}

export { OPS_ADMIN_COOKIE };
