import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { randomUUID as uuid } from "node:crypto";
import {
  apply,
  asUser,
  change,
  createDatabase,
  get,
  userA,
  userB,
} from "./database";
import { builtinExercises, emptyRows, parseBackup } from "../src/domain";
import type { Rows } from "../src/domain";
describe("Echte PostgreSQL-engine, gesimuleerde Supabase-identiteit", () => {
  let db: PGlite;
  const subject = { id: uuid(), name: "E-commerce", archived: false };
  const goal = {
    id: uuid(),
    title: "3 keer trainen",
    period: "week",
    date: "2026-12-14",
    target: 3,
    count: 2,
    done: false,
  };
  beforeAll(async () => {
    db = await createDatabase();
    await asUser(db);
  });
  afterAll(async () => {
    await db?.close();
  });
  it("past de migratie toe en bewaart weekdoelen", async () => {
    const rows = (await apply(db, [
      change("goals", goal),
      change("subjects", subject),
    ])) as Rows;
    expect(rows.goals[0]).toEqual(goal);
    expect(((await get(db)) as Rows).goals).toEqual([goal]);
  });
  it("dedupliceert een opnieuw verstuurde set exact één keer", async () => {
    const w = {
      id: uuid(),
      name: "Testtraining",
      startedAt: "2026-12-10T10:00:00.000Z",
      endedAt: null,
      routineId: null,
    };
    const ex = {
      id: uuid(),
      workoutId: w.id,
      exerciseId: builtinExercises[0].id,
      position: 0,
    };
    const s = {
      id: uuid(),
      workoutExerciseId: ex.id,
      position: 0,
      weight: 60,
      reps: 8,
      seconds: null,
      done: true,
    };
    const ops = [
      change("exercises", builtinExercises[0]),
      change("workouts", w),
      change("workout_exercises", ex),
      change("sets", s),
    ];
    await apply(db, ops);
    await apply(db, ops);
    await apply(db, [change("sets", s)]);
    const rows = (await get(db)) as Rows;
    expect(rows.sets).toEqual([s]);
    const receipt = await db.query<{ n: number }>(
      "select count(*)::int as n from sync_receipts",
    );
    expect(receipt.rows[0].n).toBe(7);
  });
  it("houdt taken, deadlines en notities onafhankelijk en bewaart archief", async () => {
    const d = {
      id: uuid(),
      subjectId: subject.id,
      title: "Onderzoeksrapport inleveren",
      date: "2026-12-11",
      time: null,
      done: false,
    };
    const t = {
      id: uuid(),
      subjectId: subject.id,
      title: "Twee kiters interviewen",
      deadlineId: d.id,
      done: false,
    };
    const t2 = { ...t, id: uuid(), title: "Rapport schrijven" };
    const n = {
      id: uuid(),
      subjectId: subject.id,
      title: "Lesfeedback",
      text: "Vraag door naar hun ervaring.",
      updatedAt: "2026-12-10T10:00:00.000Z",
    };
    await apply(db, [
      change("deadlines", d),
      change("tasks", t),
      change("tasks", t2),
      change("notes", n),
    ]);
    await apply(db, [
      change("tasks", { ...t, done: true }),
      change("subjects", { ...subject, archived: true }),
    ]);
    const rows = (await get(db)) as Rows;
    expect(rows.deadlines).toEqual([d]);
    expect(rows.notes).toEqual([n]);
    expect(rows.tasks.find((x) => x.id === t2.id)).toEqual(t2);
    await apply(db, [change("subjects", subject)]);
  });
  it("toont dezelfde opslag bij een tweede sessie en schermt elk tabeltype af", async () => {
    const first = await get(db);
    await asUser(db, userB);
    const other = (await get(db)) as Rows;
    for (const rows of Object.values(other)) expect(rows).toEqual([]);
    for (const kind of Object.keys(emptyRows())) {
      const result = await db.query(
        `select * from public.${kind} where user_id=$1`,
        [userA],
      );
      expect(result.rows).toHaveLength(0);
      const write = await db.query(
        `update public.${kind} set data=data where user_id=$1 returning id`,
        [userA],
      );
      expect(write.rows).toHaveLength(0);
      const remove = await db.query(
        `delete from public.${kind} where user_id=$1 returning id`,
        [userA],
      );
      expect(remove.rows).toHaveLength(0);
    }
    await expect(
      db.query("insert into public.goals(id,user_id,data) values($1,$2,$3)", [
        goal.id,
        userA,
        JSON.stringify(goal),
      ]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      apply(db, [
        change("tasks", {
          id: uuid(),
          subjectId: subject.id,
          title: "Verboden koppeling",
          done: false,
          deadlineId: null,
        }),
      ]),
    ).rejects.toThrow(/foreign key/);
    await asUser(db);
    expect(await get(db)).toEqual(first);
  });
  it("weigert koppeling aan een deadline van een ander vak", async () => {
    const other = { id: uuid(), name: "Statistiek", archived: false };
    await apply(db, [change("subjects", other)]);
    const rows = (await get(db)) as Rows;
    await expect(
      apply(db, [
        change("tasks", {
          id: uuid(),
          subjectId: other.id,
          title: "Verkeerd",
          done: false,
          deadlineId: rows.deadlines[0].id,
        }),
      ]),
    ).rejects.toThrow(/foreign key/);
  });
  it("importeert tweemaal zonder dubbelen en rolt late fouten volledig terug", async () => {
    const data = (await get(db)) as Rows;
    const valid = parseBackup({
      version: 1,
      exportedAt: new Date().toISOString(),
      data,
    });
    const importOps = () =>
      Object.entries(valid).flatMap(([k, list]) =>
        list.map((r) => change(k, r)),
      );
    await apply(db, importOps());
    await apply(db, importOps());
    expect(await get(db)).toEqual(data);
    const before = await get(db),
      receiptBefore = await db.query(
        "select * from sync_receipts order by op_id",
      );
    await expect(
      apply(db, [
        change("goals", { ...goal, count: 999 }),
        change("books", { id: uuid(), title: "Ongeldig" }),
      ]),
    ).rejects.toThrow();
    expect(await get(db)).toEqual(before);
    expect(
      await db.query("select * from sync_receipts order by op_id"),
    ).toEqual(receiptBefore);
    await expect(
      apply(db, [
        change("goals", { ...goal, count: 100 }),
        change("notes", {
          id: uuid(),
          subjectId: uuid(),
          title: "Los",
          text: "Foute verwijzing",
          updatedAt: new Date().toISOString(),
        }),
      ]),
    ).rejects.toThrow(/foreign key/);
    expect(await get(db)).toEqual(before);
  });
  it("weigert ongeldige datums, perioden en anonieme RPC-toegang", async () => {
    for (const data of [
      { ...goal, date: "2026-02-30" },
      { ...goal, date: "2026-12-15" },
      { ...goal, count: -1 },
    ])
      await expect(apply(db, [change("goals", data)])).rejects.toThrow();
    await db.exec("reset role; set role anon;");
    await expect(get(db)).rejects.toThrow(/permission denied/);
    await asUser(db);
  });
  it("bewaart oefening-ID bij hernoemen en weigert een andere gewichtbetekenis", async () => {
    const ex = builtinExercises[0];
    await apply(db, [
      change("exercises", { ...ex, name: "Barbell bankdrukken" }),
    ]);
    expect(((await get(db)) as Rows).sets[0].weight).toBe(60);
    await expect(
      apply(db, [change("exercises", { ...ex, weightMode: "per_hand" })]),
    ).rejects.toThrow(/nieuwe oefening/);
    await apply(db, [change("exercises", ex)]);
  });
  it("weigert afgeronde sets zonder de prestatievelden van het oefeningstype", async () => {
    const rows = (await get(db)) as Rows;
    const set = rows.sets[0];
    await expect(
      apply(db, [change("sets", { ...set, reps: null })]),
    ).rejects.toThrow(/geldige prestatie/);
    expect(((await get(db)) as Rows).sets[0]).toEqual(set);
  });
});
