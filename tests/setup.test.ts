import { it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { syncErrorMessage } from "../src/syncErrors";
import { userA, asUser, apply, change, get } from "./database";
import { id } from "../src/domain";
it("geeft concrete instructies voor ontbrekende RPCs en tabellen", () => {
  for (const code of ["PGRST202", "PGRST205"]) {
    const text = syncErrorMessage({ code, message: "schema cache" });
    expect(text).toContain("supabase/setup.sql");
    expect(text).toContain("NOTIFY pgrst");
    expect(text).toContain("lokale wijzigingen blijven bewaard");
  }
  expect(syncErrorMessage(new Error("Netwerkfout"))).toContain("Netwerkfout");
});
it("installeert beide migraties in één transactie en weigert herinstallatie zonder data te verliezen", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon nologin; create role authenticated nologin;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $fn$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $fn$;
 grant usage on schema public,auth to authenticated,anon;
 grant execute on function auth.uid() to authenticated,anon;
 insert into auth.users values('${userA}');`);
    const sql = await readFile(
      new URL("../supabase/setup.sql", import.meta.url),
      "utf8",
    );
    await db.exec(sql);
    await asUser(db);
    await apply(db, [
      change("goals", {
        id: id(),
        title: "Bewaren",
        period: "day",
        date: "2026-12-11",
        target: null,
        count: 0,
        done: false,
      }),
      change("body_weights", { id: id(), date: "2026-12-11", kg: 87.5 }),
    ]);
    const before = await get(db);
    await db.exec("reset role");
    await expect(db.exec(sql)).rejects.toThrow(/Basistabellen bestaan al/);
    await db.exec("rollback");
    await asUser(db);
    expect(await get(db)).toEqual(before);
  } finally {
    await db.close();
  }
});
