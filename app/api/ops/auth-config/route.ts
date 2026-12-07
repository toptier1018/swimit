import { NextResponse } from "next/server";
import { getOpsBrowserAuthConfig } from "@/lib/ops-admin/auth";

export async function GET() {
  const conf = getOpsBrowserAuthConfig();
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
    email: conf.email,
  });
}
