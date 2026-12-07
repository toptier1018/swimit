import { NextResponse } from "next/server";
import { getOpsBrowserAuthConfig } from "@/lib/ops-admin/auth";

export async function GET() {
  const conf = getOpsBrowserAuthConfig();
  return NextResponse.json({
    success: true,
    mode: conf.mode,
    email: conf.email,
    configured: conf.configured,
  });
}
