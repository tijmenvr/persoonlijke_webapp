import { it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import {
  builtinExercises,
  emptyRows,
  id,
  parseBackup,
  sportOf,
  validateRelations,
} from "../src/domain";
import type { Rows, Row } from "../src/domain";
import {
  block,
  newSportSession,
  pace,
  simulation,
  sessionDeletion,
} from "../src/sports";
import {
  apply,
  asUser,
  change,
  createDatabase,
  get,
  userA,
  userB,
} from "./database";
it("berekent tempo met ontbrekende afstand als ontbrekend; legacy is Kracht", () => {
  expect(sportOf({})).toBe("strength");
  expect(pace("run", 1500, 5)).toBe("5:00 min/km");
  expect(pace("cycle", 1800, 15)).toBe("30 km/u");
  expect(pace("row", 240, 1)).toBe("2:00 min/500 m");
  expect(pace("ski", 1200, null)).toBeNull();
  expect(simulation()).toHaveLength(16);
  expect(
    simulation()
      .filter((s) => s.activity !== "run")
      .map((s) => s.target),
  ).toEqual([1000, 50, 50, 80, 1000, 200, 100, 100]);
});
it("verwijderde training en sets keren niet terug door achterstallige nieuwe of oude kindrecords van een ander apparaat", async () => {
  const db = await createDatabase();
  try {
    await asUser(db);
    const w = {
      id: id(),
      name: "Te verwijderen",
      startedAt: "2026-12-11T10:00:00Z",
      endedAt: "2026-12-11T11:00:00Z",
      routineId: null,
    };
    const e = {
      id: id(),
      workoutId: w.id,
      exerciseId: builtinExercises[0].id,
      position: 0,
    };
    const s = {
      id: id(),
      workoutExerciseId: e.id,
      position: 0,
      weight: 60,
      reps: 8,
      seconds: null,
      done: true,
    };
    await apply(db, [
      change("exercises", builtinExercises[0]),
      change("workouts", w),
      change("workout_exercises", e),
      change("sets", s),
    ]);
    await apply(
      db,
      sessionDeletion((await get(db)) as Rows, w.id).map((d) =>
        change(d.kind, null, d.id),
      ),
    );
    const newE = { ...e, id: id() },
      newS = { ...s, id: id(), workoutExerciseId: newE.id };
    await apply(db, [
      change("workouts", w),
      change("workout_exercises", e),
      change("sets", s),
      change("workout_exercises", newE),
      change("sets", newS),
    ]);
    const rows = (await get(db)) as Rows;
    expect(rows.workouts).toEqual([]);
    expect(rows.workout_exercises).toEqual([]);
    expect(rows.sets).toEqual([]);
    await asUser(db, userB);
    expect(
      (await db.query("select * from app_private.deleted_training_records"))
        .rows,
    ).toEqual([]);
    await expect(
      db.query(
        "insert into app_private.deleted_training_records(user_id,kind,id) values($1,'workouts',$2)",
        [userA, id()],
      ),
    ).rejects.toThrow(/row-level security/);
    await apply(db, [change("workouts", w)]);
    expect(((await get(db)) as Rows).workouts).toEqual([w]);
  } finally {
    await db.close();
  }
});
it("bewaart de schema-snapshot en weigert ongeldige tussentijden en oude back-ups blijven leesbaar", () => {
  const r: Row<"routines"> = {
    id: id(),
    name: "HYROX",
    sport: "hyrox",
    items: [],
    steps: [block("run"), block("ski")],
  };
  const w = newSportSession(r),
    rows = emptyRows();
  rows.routines = [r];
  rows.workouts = [w];
  r.steps![0].target = 500;
  expect(w.steps![0].target).toBe(1000);
  validateRelations(rows);
  w.steps![1].startedAt = w.startedAt;
  expect(() => validateRelations(rows)).toThrow("volgorde");
  const old = emptyRows();
  const { ideas, ...data } = old;
  expect(
    parseBackup({ version: 1, exportedAt: new Date().toISOString(), data })
      .ideas,
  ).toEqual([]);
});
it("migreert bestaande records zonder wijziging; sportdata, meetnotities en ideeën zijn privé en retries/deleties blijven correct", async () => {
  const db = await createDatabase(true);
  try {
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202612110001_tasks_fitness_weight.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202612110002_security.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await asUser(db);
    const old = {
      id: id(),
      name: "Oude krachttraining",
      startedAt: "2026-01-01T10:00:00Z",
      endedAt: "2026-01-01T11:00:00Z",
      routineId: null,
    };
    await apply(db, [change("workouts", old)]);
    await db.exec("reset role");
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202612110003_sports_notes_ideas.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await asUser(db);
    expect(((await get(db)) as Rows).workouts).toEqual([old]);
    const r: Row<"routines"> = {
      id: id(),
      name: "Los station",
      sport: "hyrox",
      items: [],
      steps: [block("carry")],
    };
    const w = newSportSession(r),
      measurement = {
        id: id(),
        date: "2026-12-11",
        kg: 87.5,
        note: "Alleen A",
      },
      idea = {
        id: id(),
        title: "Verbetering",
        details: "Alleen A",
        done: false,
      };
    const ops = [
      change("routines", r),
      change("workouts", w),
      change("body_weights", measurement),
      change("ideas", idea),
    ];
    await apply(db, ops);
    await apply(db, ops);
    const a = (await get(db)) as Rows;
    expect(a.workouts).toHaveLength(2);
    expect(a.ideas).toEqual([idea]);
    await expect(
      apply(db, [
        change("workouts", {
          ...w,
          steps: [{ ...w.steps![0], endedAt: "2020-01-01T00:00:00Z" }],
        }),
      ]),
    ).rejects.toThrow();
    await expect(
      apply(db, [change("ideas", { ...idea, user_id: userB })]),
    ).rejects.toThrow();
    await asUser(db, userB);
    expect(((await get(db)) as Rows).ideas).toEqual([]);
    expect(((await get(db)) as Rows).body_weights).toEqual([]);
    expect(((await get(db)) as Rows).workouts).toEqual([]);
    await expect(
      apply(db, [change("workouts", { ...w, id: id() })]),
    ).rejects.toThrow(/foreign key/);
    await expect(
      db.query(
        "update public.body_weights set data=$1 where user_id=$2 and id=$3 returning id",
        [JSON.stringify({ ...measurement, note: "B" }), userA, measurement.id],
      ),
    ).resolves.toMatchObject({ rows: [] });
    await asUser(db);
    expect(((await get(db)) as Rows).body_weights).toEqual([measurement]);
    const exported = {
      version: 1,
      exportedAt: new Date().toISOString(),
      data: await get(db),
    };
    expect(parseBackup(exported).body_weights[0].note).toBe("Alleen A");
    const deletes = sessionDeletion(a, w.id).map((d) =>
      change(d.kind, null, d.id),
    );
    await apply(db, deletes);
    await apply(db, deletes);
    // Een tweede apparaat verzendt een oude upsert met NIEUWE operatie-ID's.
    await apply(db, [change("workouts", w)]);
    const after = (await get(db)) as Rows;
    expect(after.routines).toEqual([r]);
    expect(after.workouts).toEqual([old]);
  } finally {
    await db.close();
  }
});
