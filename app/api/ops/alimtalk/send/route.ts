import { NextRequest, NextResponse } from "next/server";
import { requireOpsAdmin } from "@/lib/ops-admin/auth";
import {
  sendOpsAlimtalkBatch,
  type AlimtalkSendItem,
} from "@/lib/ops-admin/alimtalk-send";

export async function POST(request: NextRequest) {
  const auth = await requireOpsAdmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => ({}));
  const kind = body.kind === "waitlist" ? "waitlist" : "confirm";
  // 기본 dry-run. 실발송은 body.live=true AND OPS_ALIMTALK_LIVE=1
  const wantLive = body.live === true;
  const dryRun = !wantLive;

  const items = (Array.isArray(body.items) ? body.items : [])
    .map((x: any) => ({
      orderNumber: String(x.orderNumber || x.신청번호 || "").trim(),
      phone: String(x.phone || x.휴대폰 || "").replace(/\D/g, ""),
      name: String(x.name || x.고객명 || "").trim(),
      date: String(x.date || "").trim(),
      dateLabel: String(x.dateLabel || x.특강일 || x.날짜 || "").trim(),
      center: String(x.center || x.장소 || "").trim(),
      className: String(x.className || x.클래스명 || "").trim(),
      session: String(x.session || x.타임 || "").trim(),
    }))
    .filter((x: AlimtalkSendItem) => x.orderNumber && x.phone) as AlimtalkSendItem[];

  if (!items.length) {
    return NextResponse.json(
      { success: false, error: "발송 대상이 없습니다." },
      { status: 400 },
    );
  }

  console.log("[운영관리API] 알림톡 발송 요청:", {
    actor: auth.email,
    kind,
    dryRun,
    count: items.length,
  });

  try {
    const result = await sendOpsAlimtalkBatch({
      items,
      kind,
      dryRun,
      actor: auth.email,
    });
    return NextResponse.json({
      success: true,
      ...result,
      message: result.dryRun
        ? "검증만 수행했습니다. 실제 고객에게 보내지 않았습니다."
        : "실발송을 수행했습니다. 성공 건만 마지막알림을 갱신했습니다.",
    });
  } catch (e: any) {
    console.error("[운영관리API] 알림톡 발송 실패:", e?.message || e);
    return NextResponse.json(
      { success: false, error: e?.message || "발송 실패" },
      { status: 502 },
    );
  }
}
