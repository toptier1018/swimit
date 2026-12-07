import { NextResponse } from "next/server";
import { OPS_ADMIN_EMAIL } from "@/lib/ops-admin/constants";

/** 비밀번호 없이 바로 사용 — 세션 API는 호환용으로 유지 */
export async function GET() {
  return NextResponse.json({
    success: true,
    email: OPS_ADMIN_EMAIL,
    open: true,
  });
}

export async function POST() {
  return NextResponse.json({
    success: true,
    email: OPS_ADMIN_EMAIL,
    open: true,
  });
}

export async function DELETE() {
  return NextResponse.json({ success: true });
}
