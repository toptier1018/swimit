import assert from "node:assert/strict";
import {
  THREE_WEEK_AMOUNT,
  THREE_WEEK_CAPACITY,
  THREE_WEEK_MIN_OPEN,
} from "../lib/three-week/constants.ts";
import {
  buildThreeWeekSlotOptions,
  isValidSlotTriplet,
} from "../lib/three-week/schedule-options.ts";
import {
  isThreeWeekOrderId,
  validateThreeWeekApplication,
} from "../lib/three-week/validate.ts";

const slots = buildThreeWeekSlotOptions(8);
assert.ok(slots.every((s) => isValidSlotTriplet(s.week1, s.week2, s.week3)));

const bad = validateThreeWeekApplication({
  coach: "승윤",
  centerId: "eunpyeong",
  slotWeek1Dates: [slots[0].week1],
  scheduleFlexibility: "selected_only",
  name: "홍길동",
  phone: "01012345678",
  privacyAgreed: true,
  termsAgreed: false,
});
assert.equal(bad.ok, false);

const good = validateThreeWeekApplication({
  coach: "승윤",
  centerId: "eunpyeong",
  slotWeek1Dates: [slots[0].week1],
  scheduleFlexibility: "other_ok",
  name: "홍길동",
  phone: "01012345678",
  privacyAgreed: true,
  termsAgreed: true,
});
assert.equal(good.ok, true);

assert.equal(THREE_WEEK_AMOUNT, 290000);
assert.equal(THREE_WEEK_MIN_OPEN, 5);
assert.equal(THREE_WEEK_CAPACITY, 7);
assert.equal(isThreeWeekOrderId("TW3-123-4"), true);

function canApprove(paidCount: number, confirms: boolean) {
  return (
    paidCount >= THREE_WEEK_MIN_OPEN &&
    paidCount <= THREE_WEEK_CAPACITY &&
    confirms
  );
}
assert.equal(canApprove(4, true), false);
assert.equal(canApprove(5, false), false);
assert.equal(canApprove(5, true), true);
assert.equal(canApprove(5, true) && 4 >= 5, false); // applicant!=paid

console.log("verify-three-week: all passed");
