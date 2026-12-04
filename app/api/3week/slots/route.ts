import { NextResponse } from "next/server";
import { buildThreeWeekSlotOptions } from "@/lib/three-week/schedule-options";
import {
  THREE_WEEK_AMOUNT,
  THREE_WEEK_CAPACITY,
  THREE_WEEK_CENTERS,
  THREE_WEEK_COACHES,
  THREE_WEEK_MIN_OPEN,
  THREE_WEEK_REFUND_DAYS,
  THREE_WEEK_SESSION_TIME,
} from "@/lib/three-week/constants";
import { getThreeWeekDb } from "@/lib/three-week/db";
import { getThreeWeekTossConfig, paymentsEnabled } from "@/lib/three-week/payments";

export async function GET() {
  const db = getThreeWeekDb();
  const toss = getThreeWeekTossConfig();
  const enabled = paymentsEnabled() && db.ok && toss.ok;

  console.log("[3주과정API] 슬롯/설정 조회:", {
    paymentsEnabled: enabled,
    db: db.ok ? db.projectRef : db.code,
    toss: toss.ok ? toss.mode : toss.code,
  });

  return NextResponse.json({
    success: true,
    paymentsEnabled: enabled,
    readiness: {
      db: db.ok,
      dbCode: db.ok ? null : db.code,
      toss: toss.ok,
      tossCode: toss.ok ? null : toss.code,
      flag: paymentsEnabled(),
    },
    coaches: THREE_WEEK_COACHES,
    centers: THREE_WEEK_CENTERS,
    amount: THREE_WEEK_AMOUNT,
    minOpen: THREE_WEEK_MIN_OPEN,
    capacity: THREE_WEEK_CAPACITY,
    refundDays: THREE_WEEK_REFUND_DAYS,
    sessionTime: THREE_WEEK_SESSION_TIME,
    slots: buildThreeWeekSlotOptions(12),
    notices: [
      `같은 코치·센터·3주 일정에 참여할 수 있는 결제자 ${THREE_WEEK_MIN_OPEN}명 이상이 필요합니다.`,
      "코치와 센터의 1레인 대관이 3주 모두 확인되고 운영자가 승인해야 개설됩니다.",
      `결제일부터 ${THREE_WEEK_REFUND_DAYS}일 이내에 개설되지 않거나 개설이 불가능하면 전액 환불합니다.`,
      `반당 최대 정원은 ${THREE_WEEK_CAPACITY}명입니다.`,
      "센터명은 대관 후보이며, 선택 일정은 희망 일정입니다. 코치/센터 확정 일정이 아닙니다.",
      "결제 완료는 수업 개설이나 날짜 확정을 의미하지 않습니다.",
    ],
  });
}
