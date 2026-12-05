import { NextResponse } from "next/server";
import { buildThreeWeekSlotOptions } from "@/lib/three-week/schedule-options";
import {
  THREE_WEEK_AMOUNT,
  THREE_WEEK_CAPACITY,
  THREE_WEEK_CENTERS,
  THREE_WEEK_COACHES,
  THREE_WEEK_MIN_OPEN,
  THREE_WEEK_SESSION_TIME,
} from "@/lib/three-week/constants";
import { getThreeWeekDb } from "@/lib/three-week/db";
import { applicationsEnabled } from "@/lib/three-week/applications";
import { getThreeWeekTossConfig, paymentsEnabled } from "@/lib/three-week/payments";

export async function GET() {
  const db = getThreeWeekDb();
  const toss = getThreeWeekTossConfig();
  const applyOpen = applicationsEnabled() && db.ok;
  const payOpen = paymentsEnabled() && db.ok && toss.ok;

  console.log("[3주과정API] 슬롯/설정 조회:", {
    applyOpen,
    payOpen,
    db: db.ok ? db.projectRef : db.code,
  });

  return NextResponse.json({
    success: true,
    applicationsEnabled: applyOpen,
    paymentsEnabled: payOpen,
    readiness: {
      db: db.ok,
      dbCode: db.ok ? null : db.code,
      toss: toss.ok,
      tossCode: toss.ok ? null : toss.code,
      applyFlag: applicationsEnabled(),
      payFlag: paymentsEnabled(),
    },
    coaches: THREE_WEEK_COACHES,
    centers: THREE_WEEK_CENTERS,
    amount: THREE_WEEK_AMOUNT,
    minOpen: THREE_WEEK_MIN_OPEN,
    capacity: THREE_WEEK_CAPACITY,
    sessionTime: THREE_WEEK_SESSION_TIME,
    slots: buildThreeWeekSlotOptions(12),
    notices: [
      "사전 신청은 무료이며, 신청만으로 수업이 확정되지 않습니다.",
      `같은 코치·센터·3주 일정에 신청자가 ${THREE_WEEK_MIN_OPEN}명 이상 모이면 코치와 수영장 대관 가능 여부를 확인합니다.`,
      "일정 조율 후 결제를 안내하며, 실제 결제자 5명 이상과 대관 확인 등 모든 조건이 충족되어야 개설을 확정합니다.",
      `수강료는 ${THREE_WEEK_AMOUNT.toLocaleString()}원이며 반당 최대 정원은 ${THREE_WEEK_CAPACITY}명입니다.`,
      "센터명은 대관 후보이며, 선택 일정은 희망 일정입니다.",
      "각 일정 묶음은 세 날짜(연속 일요일) 모두 참여할 수 있을 때만 선택해 주세요.",
    ],
  });
}
