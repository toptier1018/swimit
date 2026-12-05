import "server-only";
import { google } from "googleapis";
import {
  THREE_WEEK_OPS_SPREADSHEET_ID,
  THREE_WEEK_SESSION_TIME,
  THREE_WEEK_SHEET_TAB,
} from "@/lib/three-week/constants";
import { getThreeWeekDb } from "@/lib/three-week/db";

const APPLICATION_TAB = THREE_WEEK_SHEET_TAB || "신청결제";
const OPS_TAB = "운영기준";

/** 신청결제 시트 헤더 (B5:N5) */
const APPLICATION_HEADERS = [
  "신청 ID",
  "고객명",
  "연락처",
  "코치",
  "센터",
  "가능 시간대",
  "주문 ID",
  "결제 상태",
  "결제일시",
  "60일 환불 기준일",
  "과정 ID",
  "환불 상태",
  "비고",
] as const;

function getSheetsClient() {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey) {
    throw new Error("GOOGLE_CLIENT_EMAIL / GOOGLE_PRIVATE_KEY 미설정");
  }
  const auth = new google.auth.GoogleAuth({
    credentials: { client_email: clientEmail, private_key: privateKey },
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

function statusLabel(status: string): string {
  switch (status) {
    case "pre_applied":
      return "사전신청완료·개설검토중";
    case "under_review":
      return "개설검토중";
    case "payment_invited":
      return "결제안내됨";
    case "pending_payment":
      return "결제대기";
    case "paid_waiting":
      return "결제완료·개설대기";
    case "assigned":
      return "개설확정";
    case "open_failed":
      return "개설실패";
    case "refund_needed":
      return "환불필요";
    case "refund_processing":
      return "환불처리중";
    case "refunded":
      return "환불완료";
    case "refund_failed":
      return "환불실패";
    case "cancelled":
      return "취소";
    default:
      return status;
  }
}

export async function ensureThreeWeekSheetHeader() {
  const sheets = getSheetsClient();
  const range = `'${APPLICATION_TAB}'!B5:N5`;
  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
    range,
  });
  const row = existing.data.values?.[0] || [];
  const ok = APPLICATION_HEADERS.every((h, i) => row[i] === h);
  if (!ok) {
    console.warn("[3주과정시트] 신청결제 헤더가 예상과 다름 — 기존 헤더 유지:", row);
  }
}

async function markOpsLinked(message: string) {
  const sheets = getSheetsClient();
  // 운영기준!C11 = 연동 상태 값
  await sheets.spreadsheets.values.update({
    spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
    range: `'${OPS_TAB}'!C11`,
    valueInputOption: "RAW",
    requestBody: { values: [[message]] },
  });
  console.log("[3주과정시트] 운영기준 연동 상태 갱신:", message);
}

export async function enqueueThreeWeekSheetSync(params: {
  eventType: string;
  applicationId?: string;
  courseId?: string;
  payload?: Record<string, unknown>;
}) {
  const db = getThreeWeekDb();
  if (!db.ok) {
    console.error("[3주과정시트] 큐 등록 불가:", db.code);
    return;
  }
  const { error } = await db.client.from("tw3_sheet_outbox").insert({
    application_id: params.applicationId || null,
    course_id: params.courseId || null,
    event_type: params.eventType,
    payload: params.payload || {},
    status: "pending",
  });
  if (error) {
    console.error("[3주과정시트] outbox insert 실패:", error.message);
  }
}

async function buildApplicationRow(applicationId: string) {
  const db = getThreeWeekDb();
  if (!db.ok) throw new Error(db.error);
  const { data: app, error } = await db.client
    .from("tw3_applications")
    .select("*")
    .eq("id", applicationId)
    .single();
  if (error || !app) throw new Error(error?.message || "application missing");

  const { data: slots } = await db.client
    .from("tw3_application_slots")
    .select("week1_date,week2_date,week3_date")
    .eq("application_id", applicationId)
    .order("week1_date");

  const { data: refund } = await db.client
    .from("tw3_refunds")
    .select("status")
    .eq("application_id", applicationId)
    .maybeSingle();

  const slotText = (slots || [])
    .map(
      (s: { week1_date: string; week2_date: string; week3_date: string }) =>
        `${s.week1_date} / ${s.week2_date} / ${s.week3_date} (${THREE_WEEK_SESSION_TIME})`,
    )
    .join(" | ");

  const phone = String(app.customer_phone || "").replace(/\D/g, "");
  // B~N만 기록 (A열은 운영표에서 비워 둠). 전화번호는 텍스트 강제.
  return [
    app.id,
    app.customer_name || "",
    phone ? `'${phone}` : "",
    app.coach || "",
    app.center || "",
    slotText,
    app.order_number || "",
    statusLabel(String(app.status || "")),
    app.paid_at || "",
    // 기존 시트 열명「60일 환불 기준일」유지. 신규는 결제마감일, 레거시는 60일 기준일.
    app.refund_policy === "legacy_60_days"
      ? app.refund_deadline_at || ""
      : app.payment_deadline_at || app.refund_deadline_at || "",
    app.course_id || "",
    refund?.status ? statusLabel(String(refund.status)) : "",
    [
      app.schedule_flexibility
        ? `조율=${app.schedule_flexibility}`
        : "",
      app.refund_policy ? `환불정책=${app.refund_policy}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
  ];
}

async function upsertApplicationRow(row: string[]) {
  const sheets = getSheetsClient();
  const orderId = String(row[6] || ""); // G열(주문 ID) — B시작 기준 index 6
  const list = await sheets.spreadsheets.values.get({
    spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
    range: `'${APPLICATION_TAB}'!B5:N`,
  });
  const values = list.data.values || [];
  // row 0 = header at sheet row 5
  let targetRow: number | null = null;
  for (let i = 1; i < values.length; i += 1) {
    const orderCell = values[i]?.[6]; // 주문 ID
    if (orderCell && String(orderCell) === orderId) {
      targetRow = 5 + i;
      break;
    }
  }

  if (targetRow) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
      range: `'${APPLICATION_TAB}'!B${targetRow}:N${targetRow}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [row] },
    });
    console.log("[3주과정시트] 신청결제 행 갱신:", { orderId, targetRow });
    return;
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
    range: `'${APPLICATION_TAB}'!B5:N`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [row] },
  });
  console.log("[3주과정시트] 신청결제 행 추가:", { orderId });
}

/** outbox 1건 처리 — 실패해도 결제는 유지 */
export async function processThreeWeekSheetOutbox(limit = 20) {
  const db = getThreeWeekDb();
  if (!db.ok) {
    return { ok: false as const, error: db.error, code: db.code };
  }

  const { data: rows, error } = await db.client
    .from("tw3_sheet_outbox")
    .select("*")
    .in("status", ["pending", "failed"])
    .lte("next_retry_at", new Date().toISOString())
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) {
    return { ok: false as const, error: error.message, code: "QUERY" };
  }

  let done = 0;
  let failed = 0;

  for (const row of rows || []) {
    await db.client
      .from("tw3_sheet_outbox")
      .update({ status: "processing", updated_at: new Date().toISOString() })
      .eq("id", row.id)
      .in("status", ["pending", "failed"]);

    try {
      await ensureThreeWeekSheetHeader();
      if (!row.application_id) {
        throw new Error("application_id 없음");
      }
      const values = await buildApplicationRow(row.application_id);
      await upsertApplicationRow(values);
      await markOpsLinked(
        `연동됨 · 마지막 동기화 ${new Date().toISOString()}`,
      );

      await db.client
        .from("tw3_sheet_outbox")
        .update({
          status: "done",
          updated_at: new Date().toISOString(),
          last_error: null,
        })
        .eq("id", row.id);

      await db.client
        .from("tw3_applications")
        .update({
          sheet_synced_at: new Date().toISOString(),
          sheet_sync_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.application_id);

      done += 1;
      console.log("[3주과정시트] 반영 완료:", row.application_id);
    } catch (e: any) {
      failed += 1;
      const message =
        e?.response?.data?.error?.message || e?.message || "sheet sync failed";
      const attempt = Number(row.attempt_count || 0) + 1;
      const next = new Date();
      next.setMinutes(next.getMinutes() + Math.min(60, attempt * 5));
      await db.client
        .from("tw3_sheet_outbox")
        .update({
          status: attempt >= 8 ? "failed" : "pending",
          attempt_count: attempt,
          last_error: message,
          next_retry_at: next.toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (row.application_id) {
        await db.client
          .from("tw3_applications")
          .update({
            sheet_sync_error: message,
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.application_id);
      }
      console.error("[3주과정시트] 반영 실패:", message);
    }
  }

  return { ok: true as const, done, failed, scanned: (rows || []).length };
}
