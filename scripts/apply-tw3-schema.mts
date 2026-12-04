import fs from "fs";
import path from "path";
import pg from "pg";

function loadEnv(file: string) {
  const env: Record<string, string> = {};
  if (!fs.existsSync(file)) return env;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const i = line.indexOf("=");
    let v = line.slice(i + 1);
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    env[line.slice(0, i)] = v;
  }
  return env;
}

const env = {
  ...loadEnv(".env"),
  ...loadEnv(".env.vercel.local"),
  ...loadEnv(".env.production.local"),
};

let connectionString =
  env.POSTGRES_URL_NON_POOLING ||
  env.POSTGRES_URL ||
  env.DATABASE_URL ||
  "";

if (!connectionString) {
  console.error("No POSTGRES_URL");
  process.exit(1);
}

// Force node pg SSL settings (avoid verify-full from query string)
connectionString = connectionString
  .replace(/([?&])sslmode=[^&]*/g, "$1")
  .replace(/[?&]$/, "");

const sqlPath = path.join(
  "supabase",
  "migrations",
  "20260304_tw3_public_tables.sql",
);
const sql = fs.readFileSync(sqlPath, "utf8");

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
console.log("[tw3-schema] connected");
try {
  await client.query(sql);
  const check = await client.query(`
    select table_name from information_schema.tables
    where table_schema='public' and table_name like 'tw3_%'
    order by 1
  `);
  console.log(
    "[tw3-schema] tables:",
    check.rows.map((r) => r.table_name),
  );
} finally {
  await client.end();
}
