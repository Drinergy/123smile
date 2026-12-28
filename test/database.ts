import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const folder = new URL("../supabase/migrations/", import.meta.url);
export const SQL = readdirSync(folder).sort().map((file) => readFileSync(new URL(file, folder), "utf8")).join("\n");

/** The real SQL in a Postgres that lives in memory, with the public access a Supabase project starts with. */
export async function openDatabase() {
  const db = await PGlite.create();
  await db.exec(`create role anon; create role authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  await db.exec(SQL);
  return db;
}

/** Calls a function the way a browser does: as the public, with named arguments. */
export function callAs(db: PGlite, address: string) {
  return (name: string, args: Record<string, unknown>) =>
    db.transaction(async (tx) => {
      await tx.exec("set local role anon");
      await tx.query("select set_config('request.headers', $1, true)", [JSON.stringify({ "cf-connecting-ip": address })]);
      const keys = Object.keys(args);
      const { rows } = await tx.query<{ v: unknown }>(`select public.${name}(${keys.map((key, i) => `${key} => $${i + 1}`)}) as v`, Object.values(args));
      return rows[0].v;
    });
}
