import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
export const userA = "11111111-1111-4111-8111-111111111111";
export const userB = "22222222-2222-4222-8222-222222222222";
export async function createDatabase(
  initialOnly = false,
  supabaseDefaults = false,
) {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $fn$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $fn$;
 grant usage on schema public,auth to authenticated,anon;
 grant execute on function auth.uid() to authenticated,anon;
 insert into auth.users values('${userA}'),('${userB}');`);
  if (supabaseDefaults)
    await db.exec(
      "alter default privileges in schema public grant all on tables to anon,authenticated; alter default privileges in schema public grant all on functions to anon,authenticated;",
    );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612100001_initial.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  if (!initialOnly)
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202612110001_tasks_fitness_weight.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
  if (!initialOnly)
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202612110002_security.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
  if (!initialOnly)
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202612110003_sports_notes_ideas.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
  if (!initialOnly)
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202612140001_finance_bucketlist_books.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
  if (!initialOnly)
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/202612150001_bank_link.sql", import.meta.url),
        "utf8",
      ),
    );
  if (!initialOnly)
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/202612150002_bank_grants.sql", import.meta.url),
        "utf8",
      ),
    );
  if (!initialOnly)
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/202612160001_finance_school_extras.sql", import.meta.url),
        "utf8",
      ),
    );
  return db;
}
export async function asUser(db: PGlite, user = userA) {
  await db.exec(
    `reset role; set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`,
  );
}
export const change = (
  kind: string,
  data: { id: string } | null,
  rowId?: string,
) => ({ kind, id: data?.id || rowId!, data, opId: randomUUID() });
export async function apply(db: PGlite, changes: unknown[]) {
  return (
    await db.query<{ data: unknown }>(
      "select public.apply_changes($1::jsonb) as data",
      [JSON.stringify(changes)],
    )
  ).rows[0].data;
}
export async function get(db: PGlite) {
  return (
    await db.query<{ data: unknown }>("select public.get_progress() as data")
  ).rows[0].data;
}
