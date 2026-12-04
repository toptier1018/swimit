import "server-only";
import { createClient } from "@supabase/supabase-js";
import {
  THREE_WEEK_REQUIRED_PROJECT_REF,
} from "@/lib/three-week/constants";

/** public.tw3_* 테이블 — 생성 타입 없음 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ThreeWeekClient = any;

export type ThreeWeekDbReady =
  | { ok: true; client: ThreeWeekClient; projectRef: string }
  | { ok: false; error: string; code: string; projectRef?: string };

function extractProjectRef(url: string): string | null {
  const m = String(url || "").match(/^https:\/\/([a-z0-9]+)\.supabase\.co/i);
  return m?.[1] || null;
}

/**
 * 의도 프로젝트:
 * - THREE_WEEK_SUPABASE_PROJECT_REF 가 있으면 그 값
 * - 없으면 swimit_schedule(ezksfg…)
 */
export function getThreeWeekIntendedProjectRef(): string {
  return (
    process.env.THREE_WEEK_SUPABASE_PROJECT_REF ||
    THREE_WEEK_REQUIRED_PROJECT_REF
  );
}

export function getThreeWeekDb(): ThreeWeekDbReady {
  const url =
    process.env.THREE_WEEK_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "";
  const serviceKey =
    process.env.THREE_WEEK_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    "";

  if (!url || !serviceKey) {
    console.error("[3주과정DB] URL/서비스키 미설정");
    return {
      ok: false,
      error:
        "3주 과정 데이터베이스가 아직 연결되지 않았습니다. 운영자에게 문의해 주세요.",
      code: "DB_NOT_CONFIGURED",
    };
  }

  const projectRef =
    extractProjectRef(url) ||
    process.env.THREE_WEEK_SUPABASE_PROJECT_REF ||
    process.env.SUPABASE_PROJECT_REF ||
    "";
  const intended = getThreeWeekIntendedProjectRef();

  if (!projectRef || projectRef !== intended) {
    console.error("[3주과정DB] 프로젝트 불일치 차단:", {
      projectRef,
      intended,
    });
    return {
      ok: false,
      error:
        "3주 과정 저장소 프로젝트가 설정과 다릅니다. 결제를 열 수 없습니다.",
      code: "WRONG_PROJECT",
      projectRef,
    };
  }

  const client: ThreeWeekClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log("[3주과정DB] 클라이언트 준비:", { projectRef, intended });
  return { ok: true, client, projectRef };
}

export async function logThreeWeekEvent(params: {
  actor?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  detail?: Record<string, unknown>;
}) {
  const db = getThreeWeekDb();
  if (!db.ok) return;
  const { error } = await db.client.from("tw3_events").insert({
    actor: params.actor || null,
    action: params.action,
    entity_type: params.entityType || null,
    entity_id: params.entityId || null,
    detail: params.detail || null,
  });
  if (error) {
    console.error("[3주과정DB] 이벤트 기록 실패:", error.message);
  }
}
