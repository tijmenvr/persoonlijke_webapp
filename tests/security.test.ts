import { it, expect } from "vitest";
import {
  createDatabase,
  asUser,
  apply,
  change,
  get,
  userA,
  userB,
} from "./database";
import { emptyRows, id, builtinExercises, parseBackup } from "../src/domain";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
it("eigen CRUD slaagt, B en anoniem krijgen geen A-data of schrijfrechten op A, inclusief onderliggende records", async () => {
  const db = await createDatabase();
  try {
    await asUser(db);
    const r = emptyRows(),
      subject = { id: id(), name: "Alleen A", archived: false },
      w = {
        id: id(),
        name: "A training",
        startedAt: "2026-12-11T09:00:00.000Z",
        endedAt: "2026-12-11T10:00:00.000Z",
        routineId: null,
      },
      we = {
        id: id(),
        exerciseId: builtinExercises[0].id,
        workoutId: w.id,
        position: 0,
      },
      d = {
        id: id(),
        subjectId: subject.id,
        title: "A deadline",
        date: "2026-12-11",
        time: null,
        done: false,
      };
    r.exercises = [builtinExercises[0]];
    r.goals = [
      {
        id: id(),
        title: "A taak",
        period: "day",
        date: "2026-12-11",
        target: null,
        count: 0,
        done: false,
      },
    ];
    r.routines = [
      {
        id: id(),
        name: "A schema",
        items: [{ exerciseId: r.exercises[0].id, sets: 1 }],
      },
    ];
    r.workouts = [w];
    r.ideas = [
      { id: id(), title: "Idee van A", details: "Privé", done: false },
    ];
    r.workout_exercises = [we];
    r.sets = [
      {
        id: id(),
        workoutExerciseId: we.id,
        position: 0,
        weight: 60,
        reps: 8,
        seconds: null,
        done: true,
      },
    ];
    r.body_weights = [{ id: id(), date: "2026-12-11", kg: 87.5 }];
    r.books = [
      {
        id: id(),
        title: "A boek",
        author: "",
        pages: 100,
        page: 10,
        note: "",
        status: "reading",
        readDate: null,
      },
    ];
    r.subjects = [subject];
    r.transactions = [
      {
        id: id(),
        type: "expense",
        title: "Huur",
        amount: 850,
        category: "Wonen",
        date: "2026-12-01",
        repeat: "monthly",
        ref: null,
      },
    ];
    r.destinations = [
      {
        id: id(),
        country: "Japan",
        place: "",
        status: "wish",
        budget: null,
        note: "",
        photo: null,
        lat: null,
        lng: null,
        date: null,
      },
    ];
    r.deadlines = [d];
    r.tasks = [
      {
        id: id(),
        subjectId: subject.id,
        title: "A schooltaak",
        done: false,
        deadlineId: d.id,
      },
    ];
    r.notes = [
      {
        id: id(),
        subjectId: subject.id,
        title: "A notitie",
        text: "Fictieve tekst",
        updatedAt: "2026-12-11T12:00:00.000Z",
      },
    ];
    const ops = Object.entries(r).flatMap(([kind, list]) =>
      list.map((data) => change(kind, data)),
    );
    await apply(db, ops);
    const before = await get(db);
    await expect(
      apply(db, [
        change("books", { ...r.books[0], note: "x".repeat(10485760) }),
      ]),
    ).rejects.toThrow(/Ongeldige wijzigingslijst/);
    await expect(
      apply(db, Array(20001).fill(change("goals", r.goals[0]))),
    ).rejects.toThrow(/Ongeldige wijzigingslijst/);
    await asUser(db, userB);
    for (const [kind, list] of Object.entries(r)) {
      const row = list[0];
      expect(
        (
          await db.query(`select * from public.${kind} where user_id=$1`, [
            userA,
          ])
        ).rows,
      ).toEqual([]);
      expect(
        (
          await db.query(
            `update public.${kind} set data=data where user_id=$1 returning id`,
            [userA],
          )
        ).rows,
      ).toEqual([]);
      expect(
        (
          await db.query(
            `delete from public.${kind} where user_id=$1 returning id`,
            [userA],
          )
        ).rows,
      ).toEqual([]);
      await expect(
        db.query(
          `insert into public.${kind}(id,user_id,data) values($1,$2,$3)`,
          [row.id, userA, JSON.stringify(row)],
        ),
      ).rejects.toThrow(/row-level security/);
    }
    for (const [kind, data] of [
      ["workouts", { ...w, id: id(), routineId: r.routines[0].id }],
      ["workout_exercises", { ...we, id: id() }],
      ["sets", { ...r.sets[0], id: id() }],
      ["routines", { ...r.routines[0], id: id() }],
      ["tasks", { ...r.tasks[0], id: id() }],
      ["deadlines", { ...d, id: id() }],
      ["notes", { ...r.notes[0], id: id() }],
    ] as const)
      await expect(apply(db, [change(kind, data)])).rejects.toThrow();
    await apply(db, [
      change("goals", { ...r.goals[0], title: "Eigen B-kopie" }),
    ]);
    await expect(
      db.query("update public.goals set user_id=$1 where user_id=$2", [
        userA,
        userB,
      ]),
    ).rejects.toThrow(/row-level security/);
    await asUser(db);
    expect(await get(db)).toEqual(before);
    const again = await apply(db, ops);
    expect(again).toEqual(before);
    for (const malformed of [
      null,
      {},
      [{ ...change("goals", r.goals[0]), user_id: userB }],
    ])
      await expect(
        db.query("select public.apply_changes($1::jsonb)", [
          JSON.stringify(malformed),
        ]),
      ).rejects.toThrow();
    expect(await get(db)).toEqual(before);
    await db.exec("reset role; set role anon;");
    await expect(get(db)).rejects.toThrow(/permission denied/);
    await expect(apply(db, [])).rejects.toThrow(/permission denied/);
    for (const kind of [...Object.keys(r), "sync_receipts"])
      await expect(db.query(`select * from public.${kind}`)).rejects.toThrow(
        /permission denied/,
      );
  } finally {
    await db.close();
  }
});
it("setup en losse migraties hebben dezelfde tabellen, RLS en functieprivileges", async () => {
  const migrated = await createDatabase(false, true),
    fresh = new PGlite();
  try {
    await fresh.exec(
      `create role anon nologin;create role authenticated nologin;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $f$;grant usage on schema public,auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`,
    );
    await fresh.exec(
      await readFile(new URL("../supabase/setup.sql", import.meta.url), "utf8"),
    );
    const queries = [
      `select c.relname,c.relrowsecurity,c.relacl::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by c.relname`,
      `select tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' order by tablename,policyname`,
      `select p.proname,p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'execute') as anon,has_function_privilege('authenticated',p.oid,'execute') as authenticated from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by p.proname`,
    ];
    for (const sql of queries)
      expect((await fresh.query(sql)).rows).toEqual(
        (await migrated.query(sql)).rows,
      );
    expect(
      (
        await migrated.query(
          "select has_table_privilege('authenticated','public.sync_receipts','DELETE') as can_delete,has_table_privilege('anon','public.goals','SELECT') as can_read",
        )
      ).rows,
    ).toEqual([{ can_delete: false, can_read: false }]);
    const perms = await migrated.query<{
      proname: string;
      anon: boolean;
      authenticated: boolean;
      prosecdef: boolean;
    }>(queries[2]);
    expect(perms.rows.every((p) => !p.anon && !p.prosecdef)).toBe(true);
    expect(
      perms.rows.filter((p) => p.authenticated).map((p) => p.proname),
    ).toEqual([
      "apply_changes",
      "get_progress",
      "valid_progress_data",
      "valid_record",
    ]);
  } finally {
    await migrated.close();
    await fresh.close();
  }
});
it("imports weigeren eigenaarvelden, onbekende versies, dubbele ids, fouten en meer dan 20000 records", () => {
  const r = emptyRows(),
    row = {
      id: id(),
      title: "Eigen taak",
      period: "day",
      date: "2026-12-11",
      target: null,
      count: 0,
      done: false,
    };
  const backup = (data: unknown) => ({
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  });
  for (const goals of [
    [{ ...row, user_id: userB }],
    [{ ...row, owner: userB }],
    [row, row],
    [{ ...row, done: "yes" }],
  ])
    expect(() => parseBackup(backup({ ...r, goals }))).toThrow();
  expect(() => parseBackup({ ...backup(r), version: 2 })).toThrow();
  expect(() =>
    parseBackup(backup({ ...r, goals: Array(20001).fill(row) })),
  ).toThrow();
  expect(parseBackup(backup(r))).toEqual(r);
});
