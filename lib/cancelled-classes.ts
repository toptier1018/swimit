/** 신규 접수만 차단하고 기존 결제·예약 기록 처리는 유지합니다. */
export function isCancelledClass(classKey: string): boolean {
  const key = classKey.replace(/\s+/g, "");
  const cancelled =
    /동탄12\/27/.test(key) ||
    (/은평1\/16/.test(key) && /스타트/.test(key)) ||
    (/은평1\/16/.test(key) && /평영/.test(key)) ||
    /대구1\/9/.test(key) ||
    /부산1\/10/.test(key);
  if (cancelled) {
    console.warn("[취소수업] 신규 신청 차단:", classKey);
  }
  return cancelled;
}
