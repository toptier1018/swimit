import "server-only";
import { google } from "googleapis";
import {
  THREE_WEEK_OPS_SPREADSHEET_ID,
  THREE_WEEK_SHEET_TAB,
} from "@/lib/three-week/constants";
import { getThreeWeekDb } from "@/lib/three-week/db";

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

const HEADER = [
  "접수일시",
  "신청번호",
  "상태",
  "코치",
  "센터(대관후보)",
  "희망일정",
  "고객명",
  "연락처",
  "결제금액",
  "결제일",
  "60일기준일",
  "배정반ID",
  "환불상태",
  "시트동기화",
  "비고",
];

export async function ensureThreeWeekSheetHeader() {
  const sheets = getSheetsClient();
  const range = `'${THREE_WEEK_SHEET_TAB}'!A1:O1`;
  try {
    const existing = await sheets.spreadsheets.values.get({
      spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
      range,
    });
    const row = existing.data.values?.[0];
    if (row && row[0] === HEADER[0]) return;
  } catch (e: any) {
    console.warn("[3주과정시트] 헤더 조회 실패(탭 생성 필요할 수 있음):", e?.message);
  }

  // 탭이 없으면 생성 시도
  try {
    const meta = await sheets.spreadsheets.get({
      spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
    });
    const hasTab = meta.data.sheets?.some(
      (s) => s.properties?.title === THREE_WEEK_SHEET_TAB,
    );
    if (!hasTab) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
        requestBody: {
          requests: [
            { addSheet: { properties: { title: THREE_WEEK_SHEET_TAB } } },
          ],
        },
      });
      console.log("[3주과정시트] 탭 생성:", THREE_WEEK_SHEET_TAB);
    }
  } catch (e: any) {
    console.error("[3주과정시트] 탭 확인/생성 실패:", e?.response?.data || e.message);
    throw e;
  }

  await sheets.spreadsheets.values.update({
    spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
    range,
    valueInputOption: "RAW",
    requestBody: { values: [HEADER] },
  });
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

async function buildRowForApplication(applicationId: string) {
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
        `${s.week1_date}/${s.week2_date}/${s.week3_date}`,
    )
    .join(" | ");

  return [
    app.created_at || "",
    app.order_number || "",
    app.status || "",
    app.coach || "",
    app.center || "",
    slotText,
    app.customer_name || "",
    app.customer_phone || "",
    String(app.amount ?? ""),
    app.paid_at || "",
    app.refund_deadline_at || "",
    app.course_id || "",
    refund?.status || "",
    new Date().toISOString(),
    "",
  ];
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
    .eq("status", "pending")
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
      .eq("status", "pending");

    try {
      await ensureThreeWeekSheetHeader();
      if (!row.application_id) {
        throw new Error("application_id 없음");
      }
      const values = await buildRowForApplication(row.application_id);
      const sheets = getSheetsClient();
      await sheets.spreadsheets.values.append({
        spreadsheetId: THREE_WEEK_OPS_SPREADSHEET_ID,
        range: `'${THREE_WEEK_SHEET_TAB}'!A:O`,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [values] },
      });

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
