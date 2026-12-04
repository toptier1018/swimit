import "server-only";
import { createClient } from "@supabase/supabase-js";
import {
  THREE_WEEK_REQUIRED_PROJECT_REF,
} from "@/lib/three-week/constants";

/** three_week 스키마는 생성 타입이 없어 any 클라이언트 사용 */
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
 * 3주 과정 전용 DB 클라이언트.
 * - THREE_WEEK_SUPABASE_* 우선 (swimit_schedule 권장)
 * - 없으면 SUPABASE_* 를 쓰되, project ref 가 ezksfg… 가 아니면 거부
 * - Vercel에 연결된 swimit-three-week(esvhyd…) 로는 신청 데이터를 쓰지 않음
 */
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
    process.env.THREE_WEEK_SUPABASE_PROJECT_REF ||
    process.env.SUPABASE_PROJECT_REF ||
    extractProjectRef(url) ||
    "";

  if (projectRef !== THREE_WEEK_REQUIRED_PROJECT_REF) {
    console.error("[3주과정DB] 잘못된 Supabase 프로젝트 차단:", {
      projectRef,
      required: THREE_WEEK_REQUIRED_PROJECT_REF,
    });
    return {
      ok: false,
      error:
        "3주 과정 저장소가 지정된 swimit_schedule 프로젝트가 아닙니다. 결제를 열 수 없습니다.",
      code: "WRONG_PROJECT",
      projectRef,
    };
  }

  const client: ThreeWeekClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: "three_week" },
  });

  console.log("[3주과정DB] 클라이언트 준비:", { projectRef });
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
  const { error } = await db.client.from("events").insert({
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
