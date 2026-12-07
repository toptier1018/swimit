import { NextRequest, NextResponse } from "next/server";
import { requireOpsAdmin } from "@/lib/ops-admin/auth";
import { updateFreeInvites } from "@/lib/ops-admin/free-invite-update";

export async function POST(request: NextRequest) {
  const auth = await requireOpsAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => ({}));
  try {
    const result = await updateFreeInvites({
      date: String(body.date || ""),
      center: String(body.center || ""),
      program: String(body.program || ""),
      freeInvites: Number(body.freeInvites),
      actor: auth.email,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (e: any) {
    console.error("[운영관리API] 무료초대 갱신 실패:", e?.message || e);
    return NextResponse.json(
      { success: false, error: e?.message || "무료초대 갱신 실패" },
      { status: 502 },
    );
  }
}
