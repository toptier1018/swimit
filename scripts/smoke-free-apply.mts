import fs from "fs";
import { createClient } from "@supabase/supabase-js";
import { buildThreeWeekSlotOptions } from "../lib/three-week/schedule-options.ts";
import { THREE_WEEK_AMOUNT, THREE_WEEK_ORDER_PREFIX } from "../lib/three-week/constants.ts";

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

const env = {
  ...load(".env"),
  ...load(".env.vercel.local"),
  ...load(".env.production.local"),
};

const url =
  env.THREE_WEEK_SUPABASE_URL ||
  env.SUPABASE_URL ||
  env.NEXT_PUBLIC_SUPABASE_URL ||
  "";
const key =
  env.THREE_WEEK_SUPABASE_SERVICE_ROLE_KEY ||
  env.SUPABASE_SERVICE_ROLE_KEY ||
  "";

if (!url || !key) {
  console.error("missing supabase url/key");
  process.exit(1);
}

const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const slots = buildThreeWeekSlotOptions(3);
const orderNumber = `${THREE_WEEK_ORDER_PREFIX}-APP-${Date.now()}-9001`;
const nowIso = new Date().toISOString();

const { data: app, error } = await client
  .from("tw3_applications")
  .insert({
    order_number: orderNumber,
    toss_order_id: null,
    coach: "준희",
    center: "동탄 스윔스튜디오제이",
    customer_name: "스모크테스트",
    customer_phone: "01077776666",
    amount: THREE_WEEK_AMOUNT,
    status: "pre_applied",
    schedule_flexibility: "selected_only",
    refund_policy: "payment_deadline",
    privacy_agreed_at: nowIso,
    terms_agreed_at: nowIso,
  })
  .select("id,status,toss_order_id,amount,schedule_flexibility,refund_policy")
  .single();

if (error || !app) {
  console.error("insert failed", error);
  process.exit(1);
}

const { error: slotError } = await client.from("tw3_application_slots").insert({
  application_id: app.id,
  week1_date: slots[0].week1,
  week2_date: slots[0].week2,
  week3_date: slots[0].week3,
});

if (slotError) {
  console.error("slot failed", slotError);
  process.exit(1);
}

console.log("saved app:", app);
console.log("order:", orderNumber);
if (app.status !== "pre_applied" || app.toss_order_id) {
  console.error("free apply invariants failed");
  process.exit(1);
}
console.log("smoke-free-apply: OK (no Toss payment, status=pre_applied)");
