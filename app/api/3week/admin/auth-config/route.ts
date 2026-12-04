import { NextResponse } from "next/server";
import { getThreeWeekBrowserAuthConfig } from "@/lib/three-week/admin-auth";
import { THREE_WEEK_ADMIN_EMAIL } from "@/lib/three-week/constants";

/** 공개 anon 키만 반환 (service role 절대 노출 금지) */
export async function GET() {
  const conf = getThreeWeekBrowserAuthConfig();
  if (!conf.ok) {
    return NextResponse.json(
      { success: false, error: conf.error },
      { status: 503 },
    );
  }
  return NextResponse.json({
    success: true,
    url: conf.url,
    anonKey: conf.anonKey,
    adminEmail: THREE_WEEK_ADMIN_EMAIL,
  });
}
