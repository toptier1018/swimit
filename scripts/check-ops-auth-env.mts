import fs from "fs";

function load(p: string) {
  const e: Record<string, string> = {};
  if (!fs.existsSync(p)) return e;
  const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i++];
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const eq = line.indexOf("=");
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1);
    if (v.startsWith('"')) {
      if (v.length >= 2 && v.endsWith('"')) v = v.slice(1, -1);
      else {
        v = v.slice(1);
        while (i < lines.length) {
          const n = lines[i++];
          if (n.endsWith('"')) {
            v += "\n" + n.slice(0, -1);
            break;
          }
          v += "\n" + n;
        }
      }
    }
    e[k] = v;
  }
  return e;
}

for (const p of [".env", ".env.local", ".env.vercel.local", ".env.production.local"]) {
  const e = load(p);
  const url =
    e.NEXT_PUBLIC_SUPABASE_URL ||
    e.SUPABASE_URL ||
    e.NEXT_PUBLIC_THREE_WEEK_SUPABASE_URL ||
    "";
  const anon =
    e.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    e.SUPABASE_ANON_KEY ||
    e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    e.NEXT_PUBLIC_THREE_WEEK_SUPABASE_ANON_KEY ||
    "";
  console.log(
    p,
    "exists",
    fs.existsSync(p),
    "url",
    url ? url.slice(0, 36) : "(none)",
    "anonLen",
    anon ? anon.length : 0,
  );
}
