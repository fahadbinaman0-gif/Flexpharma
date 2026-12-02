/**
 * One-time import of the BDMedData JSON files into medicine_catalog.
 *
 * Run from the code root:  node scripts/import-bdmeddata.ts [--dry-run] [--force]
 *   --dry-run  map + dedupe + print counts, write nothing.
 *   --force    empty the catalog first (refuses to run on a non-empty
 *              table without it, so a re-run can never duplicate rows).
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from the
 * environment or from .env.local (the service-role key lives in the
 * Vercel project env; run `vercel env pull` if .env.local lacks it).
 * The service role bypasses RLS — the catalog has no write policy
 * for anyone else, by design (migration 0023).
 *
 * RPC mode (used for the first import, because the Vercel CLI will
 * not pull Secret values to this machine): set BDMEDDATA_RPC_TOKEN
 * to the one-time token of the temporary `import_catalog_batch`
 * loader RPC (created in the SQL Editor, dropped right after the
 * import — it is NOT in the repo). The script then inserts through
 * that RPC with the anon key instead of the service role.
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  CATALOG_SYSTEMS,
  mapBdMedDataRow,
  catalogDedupeKey,
  type CatalogInsert,
} from "../src/lib/catalog/bdmeddata.ts";

const BATCH = 500;

function loadEnv(): Record<string, string> {
  const env: Record<string, string> = { ...process.env } as Record<
    string,
    string
  >;
  const envFile = path.resolve(import.meta.dirname, "..", ".env.local");
  if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, "utf8").split("\n")) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match && env[match[1]] === undefined) {
        env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
      }
    }
  }
  return env;
}

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const force = args.has("--force");
const dataDir =
  process.env.BDMEDDATA_DIR ??
  path.resolve(
    import.meta.dirname,
    "..",
    "..",
    "..",
    "data",
    "bdmeddata",
    "BDMedData",
  );

const env = loadEnv();
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const rpcToken = env.BDMEDDATA_RPC_TOKEN;

let totalRead = 0;
let totalSkipped = 0;
const seen = new Set<string>();
const rows: CatalogInsert[] = [];
const perSystem: Record<string, { read: number; kept: number }> = {};

for (const { system, file } of CATALOG_SYSTEMS) {
  const filePath = path.join(dataDir, file);
  if (!existsSync(filePath)) {
    console.error(`Missing file: ${filePath}`);
    process.exit(1);
  }
  const parsed = JSON.parse(readFileSync(filePath, "utf8")) as Record<
    string,
    unknown
  >[];
  perSystem[system] = { read: parsed.length, kept: 0 };
  totalRead += parsed.length;
  for (const raw of parsed) {
    const mapped = mapBdMedDataRow(system, raw);
    if (!mapped) {
      totalSkipped++;
      continue;
    }
    const key = catalogDedupeKey(mapped);
    if (seen.has(key)) {
      totalSkipped++;
      continue;
    }
    seen.add(key);
    rows.push(mapped);
    perSystem[system].kept++;
  }
}

console.log(`Read ${totalRead} rows, skipped ${totalSkipped} (no brand or exact duplicate), keeping ${rows.length}.`);
for (const [system, counts] of Object.entries(perSystem)) {
  console.log(`  ${system}: read ${counts.read}, kept ${counts.kept}`);
}

if (dryRun) {
  console.log("Dry run — nothing written.");
  console.log("Sample:", JSON.stringify(rows[0]));
  process.exit(0);
}

// The key is only needed when writing. (It lives in the Vercel
// project env; run `vercel env pull` if .env.local lacks it.)
// In RPC mode the anon key + the one-time loader token are enough.
if (!rpcToken && (!url || !serviceKey)) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. " +
      "Run `vercel env pull` from the code root first, or set BDMEDDATA_RPC_TOKEN for RPC mode.",
  );
  process.exit(1);
}
if (rpcToken && (!url || !anonKey)) {
  console.error(
    "RPC mode needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  );
  process.exit(1);
}
const supabase = createClient(url, rpcToken ? anonKey : serviceKey, {
  auth: { persistSession: false },
});

if (rpcToken) {
  console.log("RPC mode: inserting through import_catalog_batch.");
  let inserted = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const { data, error } = await supabase.rpc("import_catalog_batch", {
      p_token: rpcToken,
      p_rows: batch,
      // The loader RPC refuses a non-empty table unless p_force:
      // only the first batch must prove the table was empty —
      // later batches of the SAME import run see the rows the
      // earlier batches just wrote, so they pass p_force.
      p_force: force || i > 0,
    });
    if (error) {
      console.error(`RPC insert failed at row ${i}:`, error.message);
      process.exit(1);
    }
    inserted += data ?? 0;
    console.log(`  inserted ${inserted}/${rows.length}`);
  }
  console.log(`Done. RPC reported ${inserted} rows inserted.`);
  console.log("Verify the count in the SQL Editor (the anon key cannot count this table).");
  process.exit(0);
}

const { count: existing, error: countError } = await supabase
  .from("medicine_catalog")
  .select("id", { count: "exact", head: true });
if (countError) {
  console.error("Could not check medicine_catalog:", countError.message);
  process.exit(1);
}
if ((existing ?? 0) > 0) {
  if (!force) {
    console.error(
      `medicine_catalog already has ${existing} rows. Re-run with --force to empty it first.`,
    );
    process.exit(1);
  }
  console.log(`--force: deleting ${existing} existing rows…`);
  const { error: deleteError } = await supabase
    .from("medicine_catalog")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");
  if (deleteError) {
    console.error("Delete failed:", deleteError.message);
    process.exit(1);
  }
}

let inserted = 0;
for (let i = 0; i < rows.length; i += BATCH) {
  const batch = rows.slice(i, i + BATCH);
  const { error } = await supabase.from("medicine_catalog").insert(batch);
  if (error) {
    console.error(`Insert failed at row ${i}:`, error.message);
    process.exit(1);
  }
  inserted += batch.length;
  console.log(`  inserted ${inserted}/${rows.length}`);
}

const { count: finalCount } = await supabase
  .from("medicine_catalog")
  .select("id", { count: "exact", head: true });
console.log(`Done. medicine_catalog now holds ${finalCount} rows.`);
