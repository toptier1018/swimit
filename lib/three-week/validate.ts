import {
  THREE_WEEK_CENTERS,
  THREE_WEEK_COACHES,
  THREE_WEEK_ORDER_PREFIX,
  type ThreeWeekCoach,
} from "@/lib/three-week/constants";
import { isValidSlotTriplet } from "@/lib/three-week/schedule-options";

export function isThreeWeekOrderId(orderId: string): boolean {
  return new RegExp(`^${THREE_WEEK_ORDER_PREFIX}-\\d+-\\d+$`).test(
    String(orderId || "").trim(),
  );
}

export type ThreeWeekApplicationInput = {
  coach: string;
  centerId: string;
  slotWeek1Dates: string[];
  name: string;
  phone: string;
  privacyAgreed: boolean;
  termsAgreed: boolean;
};

function normalizePhoneDigits(value: string): string {
  return String(value || "").replace(/\D/g, "");
}

export function validateThreeWeekApplication(
  input: Partial<ThreeWeekApplicationInput> | null | undefined,
):
  | {
      ok: true;
      data: {
        coach: ThreeWeekCoach;
        centerId: string;
        centerLabel: string;
        slots: { week1: string; week2: string; week3: string }[];
        name: string;
        phone: string;
      };
    }
  | { ok: false; error: string } {
  const coach = String(input?.coach || "").trim() as ThreeWeekCoach;
  const centerId = String(input?.centerId || "").trim();
  const name = String(input?.name || "").trim();
  const phone = normalizePhoneDigits(String(input?.phone || ""));
  const slotWeek1Dates = Array.isArray(input?.slotWeek1Dates)
    ? [
        ...new Set(
          input!.slotWeek1Dates.map((v) => String(v || "").trim()).filter(Boolean),
        ),
      ]
    : [];

  if (!THREE_WEEK_COACHES.includes(coach)) {
    return { ok: false, error: "코치를 선택해 주세요." };
  }
  const center = THREE_WEEK_CENTERS.find((c) => c.id === centerId);
  if (!center) {
    return { ok: false, error: "센터(대관 후보)를 선택해 주세요." };
  }
  if (slotWeek1Dates.length === 0) {
    return {
      ok: false,
      error: "참여 가능한 3주 일정을 1개 이상 선택해 주세요.",
    };
  }
  const slots: { week1: string; week2: string; week3: string }[] = [];
  for (const week1 of slotWeek1Dates) {
    const d1 = new Date(`${week1}T00:00:00`);
    if (Number.isNaN(d1.getTime())) {
      return { ok: false, error: "일정 형식이 올바르지 않습니다." };
    }
    const week2Date = new Date(d1);
    week2Date.setDate(week2Date.getDate() + 7);
    const week3Date = new Date(d1);
    week3Date.setDate(week3Date.getDate() + 14);
    const pad = (n: number) => String(n).padStart(2, "0");
    const week2 = `${week2Date.getFullYear()}-${pad(week2Date.getMonth() + 1)}-${pad(week2Date.getDate())}`;
    const week3 = `${week3Date.getFullYear()}-${pad(week3Date.getMonth() + 1)}-${pad(week3Date.getDate())}`;
    if (!isValidSlotTriplet(week1, week2, week3)) {
      return { ok: false, error: "선택할 수 없는 일정이 포함되어 있습니다." };
    }
    slots.push({ week1, week2, week3 });
  }
  if (!name || name.length < 2) {
    return { ok: false, error: "성함을 입력해 주세요." };
  }
  if (phone.length < 10 || phone.length > 11) {
    return { ok: false, error: "휴대폰 번호를 정확히 입력해 주세요." };
  }
  if (!input?.privacyAgreed || !input?.termsAgreed) {
    return {
      ok: false,
      error: "개인정보 동의와 환불·개설 대기 안내를 확인해 주세요.",
    };
  }

  return {
    ok: true,
    data: {
      coach,
      centerId: center.id,
      centerLabel: center.label,
      slots,
      name,
      phone,
    },
  };
}
