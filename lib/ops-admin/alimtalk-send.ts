import "server-only";
import { sendReservationConfirmationAlimtalk } from "@/lib/nhn-reservation-confirm-alimtalk";
import { updateOpsStatusByOrderNumber } from "@/lib/ops-admin/status-update";
import { normalizeScheduleDate } from "@/lib/class-schedule-validation";
import { loadStoredSchedules } from "@/lib/schedule-recovery";

const inFlight = new Set<string>();

export type AlimtalkSendItem = {
  orderNumber: string;
  phone: string;
  name: string;
  date: string;
  dateLabel: string;
  center: string;
  className: string;
  session: string;
};

/**
 * 알림톡 발송.
 * - dryRun=true(기본): 실제 발송 없이 대상만 검증
 * - dryRun=false && OPS_ALIMTALK_LIVE=1 일 때만 실발송
 * - 성공 시에만 마지막알림(T) 갱신
 */
export async function sendOpsAlimtalkBatch(params: {
  items: AlimtalkSendItem[];
  kind: "confirm" | "waitlist";
  dryRun?: boolean;
  actor: string;
}) {
  const liveFlag = process.env.OPS_ALIMTALK_LIVE === "1";
  const dryRun = params.dryRun !== false || !liveFlag;
  const results: Array<{
    orderNumber: string;
    ok: boolean;
    dryRun: boolean;
    error?: string;
    requestId?: string;
  }> = [];

  console.log("[운영엔진] 알림톡 배치:", {
    actor: params.actor,
    kind: params.kind,
    count: params.items.length,
    dryRun,
    liveFlag,
  });

  const stored = await loadStoredSchedules();

  for (const item of params.items) {
    const lockKey = `${params.kind}:${item.orderNumber}`;
    if (inFlight.has(lockKey)) {
      results.push({
        orderNumber: item.orderNumber,
        ok: false,
        dryRun,
        error: "이미 처리 중인 요청입니다(중복 방지).",
      });
      continue;
    }
    inFlight.add(lockKey);
    try {
      // 화면에 보인 날짜가 아니라 시트에 저장된 일정을 기준으로 검증·발송한다.
      const row = stored.get(String(item.orderNumber || ""));
      if (!String(item.orderNumber || "").startsWith("VIP-")) {
        const shown = normalizeScheduleDate(item.date || item.dateLabel);
        const problem = !row
          ? "시트에서 신청번호를 찾지 못했습니다."
          : row.error
            ? `일정 오류: ${row.error.detail}`
            : shown && shown !== row.classDate
              ? `일정 오류: 화면 날짜 ${shown} ≠ 시트 날짜 ${row.classDate}`
              : "";
        if (problem) {
          console.warn("[운영엔진] 알림톡 일정 검증 실패:", { orderNumber: item.orderNumber, problem });
          results.push({ orderNumber: item.orderNumber, ok: false, dryRun, error: problem });
          continue;
        }
      }

      if (params.kind === "waitlist") {
        if (!dryRun) {
          results.push({
            orderNumber: item.orderNumber,
            ok: false,
            dryRun: false,
            error:
              "예약대기 실발송은 템플릿 연동 확인 후 활성화됩니다. 지금은 dry-run만 가능합니다.",
          });
          continue;
        }
        results.push({
          orderNumber: item.orderNumber,
          ok: true,
          dryRun: true,
        });
        continue;
      }

      if (dryRun) {
        results.push({
          orderNumber: item.orderNumber,
          ok: true,
          dryRun: true,
        });
        continue;
      }

      if (item.orderNumber.startsWith("VIP-")) {
        results.push({
          orderNumber: item.orderNumber,
          ok: false,
          dryRun: false,
          error: "VIP는 신청번호 기준 자동 발송·상태갱신 대상이 아닙니다.",
        });
        continue;
      }

      if (!row) throw new Error("시트에서 신청번호를 찾지 못했습니다.");
      const sent = await sendReservationConfirmationAlimtalk({
        orderId: item.orderNumber,
        customerName: item.name,
        phone: item.phone,
        classDate: row.classDate,
        center: row.center,
        className: row.className,
        actualClassName: row.className,
        session: row.session,
      });

      if (!sent.success) {
        results.push({
          orderNumber: item.orderNumber,
          ok: false,
          dryRun: false,
          error: sent.error || "발송 실패",
        });
        continue;
      }

      await updateOpsStatusByOrderNumber({
        orderNumber: item.orderNumber,
        patch: { lastNotify: "예약확정" },
        actor: params.actor,
      });

      results.push({
        orderNumber: item.orderNumber,
        ok: true,
        dryRun: false,
        requestId: sent.requestId,
      });
    } catch (e: any) {
      results.push({
        orderNumber: item.orderNumber,
        ok: false,
        dryRun,
        error: e?.message || "발송 오류",
      });
    } finally {
      inFlight.delete(lockKey);
    }
  }

  return {
    dryRun,
    liveEnabled: liveFlag,
    results,
    successCount: results.filter((r) => r.ok).length,
    failCount: results.filter((r) => !r.ok).length,
  };
}
