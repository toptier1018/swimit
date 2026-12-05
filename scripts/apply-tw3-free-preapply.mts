import fs from "fs";
import path from "path";
import pg from "pg";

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
let connectionString =
  env.POSTGRES_URL_NON_POOLING || env.POSTGRES_URL || "";
connectionString = connectionString
  .replace(/([?&])sslmode=[^&]*/g, "$1")
  .replace(/[?&]$/, "");

const sql = fs.readFileSync(
  path.join("supabase", "migrations", "20260305_tw3_free_preapply.sql"),
  "utf8",
);
const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});
await client.connect();
try {
  await client.query(sql);
  const cols = await client.query(`
    select column_name from information_schema.columns
    where table_name='tw3_applications'
      and column_name in ('schedule_flexibility','payment_deadline_at','refund_policy','candidate_id')
    order by 1
  `);
  console.log(
    "ok columns",
    cols.rows.map((r) => r.column_name),
  );
} finally {
  await client.end();
}
