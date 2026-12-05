/**
 * 로컬에서 3주 과정 시트 outbox/신청 건 즉시 동기화
 */
import fs from "fs";
import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

function load(p: string) {
  const e: Record<string, string> = {};
  if (!fs.existsSync(p)) return e;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const i = line.indexOf("=");
    let v = line.slice(i + 1);
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    e[line.slice(0, i)] = v;
  }
  return e;
}

const local = load(".env");
const vercel = { ...load(".env.vercel.local"), ...load(".env.production.local") };
const sheetId = "1CGfA4dXFLW1D1MY546cDWhvR_L2SSxyhUwCkvAplC2M";
const tab = "신청결제";

const sb = createClient(
  vercel.THREE_WEEK_SUPABASE_URL || vercel.SUPABASE_URL,
  vercel.THREE_WEEK_SUPABASE_SERVICE_ROLE_KEY || vercel.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: local.GOOGLE_CLIENT_EMAIL,
    private_key: String(local.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  },
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    pending_payment: "결제대기",
    paid_waiting: "결제완료·개설대기",
    assigned: "개설배정",
    open_failed: "개설실패",
    refund_needed: "환불필요",
    refund_processing: "환불처리중",
    refunded: "환불완료",
    refund_failed: "환불실패",
    cancelled: "취소",
  };
  return map[status] || status;
}

const { data: apps, error } = await sb
  .from("tw3_applications")
  .select("*")
  .neq("status", "pending_payment")
  .order("created_at", { ascending: true });
if (error) throw error;
console.log("apps", apps?.length || 0);

for (const app of apps || []) {
  const { data: slots } = await sb
    .from("tw3_application_slots")
    .select("week1_date,week2_date,week3_date")
    .eq("application_id", app.id)
    .order("week1_date");
  const { data: refund } = await sb
    .from("tw3_refunds")
    .select("status")
    .eq("application_id", app.id)
    .maybeSingle();

  const slotText = (slots || [])
    .map(
      (s) =>
        `${s.week1_date} / ${s.week2_date} / ${s.week3_date} (14:00~17:00)`,
    )
    .join(" | ");
  const phone = String(app.customer_phone || "").replace(/\D/g, "");

  const row = [
    app.id,
    app.customer_name || "",
    phone ? `'${phone}` : "",
    app.coach || "",
    app.center || "",
    slotText,
    app.order_number || "",
    statusLabel(String(app.status || "")),
    app.paid_at || "",
    app.refund_deadline_at || "",
    app.course_id || "",
    refund?.status ? statusLabel(String(refund.status)) : "",
    "",
  ];

  const list = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `'${tab}'!B5:N`,
  });
  const values = list.data.values || [];
  let targetRow: number | null = null;
  for (let i = 1; i < values.length; i += 1) {
    const orderCell = String(values[i]?.[6] || "");
    const idCell = String(values[i]?.[0] || "");
    if (orderCell === String(app.order_number) || idCell === String(app.id)) {
      targetRow = 5 + i;
      break;
    }
    // 이전에 한 칸 밀린 행 보정
    if (String(values[i]?.[7] || "") === String(app.order_number)) {
      targetRow = 5 + i;
      break;
    }
  }

  if (targetRow) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `'${tab}'!B${targetRow}:N${targetRow}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [row] },
    });
    // A열에 잘못 들어간 값 정리
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `'${tab}'!A${targetRow}`,
      valueInputOption: "RAW",
      requestBody: { values: [[""]] },
    });
    console.log("updated row", targetRow, app.order_number);
  } else {
    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId,
      range: `'${tab}'!B5:N`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row] },
    });
    console.log("appended", app.order_number);
  }

  await sb
    .from("tw3_applications")
    .update({
      sheet_synced_at: new Date().toISOString(),
      sheet_sync_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", app.id);
}

await sheets.spreadsheets.values.update({
  spreadsheetId: sheetId,
  range: `'운영기준'!C11`,
  valueInputOption: "RAW",
  requestBody: {
    values: [[`연동됨 · 마지막 동기화 ${new Date().toISOString()}`]],
  },
});

await sb
  .from("tw3_sheet_outbox")
  .update({
    status: "done",
    last_error: null,
    updated_at: new Date().toISOString(),
  })
  .in("status", ["pending", "failed", "processing"]);

const verify = await sheets.spreadsheets.values.get({
  spreadsheetId: sheetId,
  range: `'${tab}'!A5:N8`,
});
console.log("sheet rows", JSON.stringify(verify.data.values || [], null, 2));
