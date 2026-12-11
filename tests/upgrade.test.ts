import { it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import {
  createDatabase,
  asUser,
  apply,
  change,
  get,
  userA,
  userB,
} from "./database";
import { builtinExercises, id } from "../src/domain";
import type { Rows } from "../src/domain";
it("additieve migratie behoudt bestaande gegevens, valideert metingen en beschermt alle nieuwe eigenaargegevens", async () => {
  const db = await createDatabase(true);
  try {
    await asUser(db);
    const goal = {
      id: id(),
      title: "Bestaand maanddoel",
      period: "month",
      date: "2026-12-01",
      target: 5,
      count: 5,
      done: true,
    };
    const book = {
      id: id(),
      title: "Bestaand boek",
      author: "Auteur",
      pages: 300,
      page: 90,
      note: "Bewaren",
      status: "reading",
      readDate: null,
    };
    const routine = {
      id: id(),
      name: "Bestaande workout",
      items: [{ exerciseId: builtinExercises[0].id, sets: 3 }],
    };
    const workout = {
      id: id(),
      name: "Oude sessie",
      startedAt: "2026-11-10T09:00:00.000Z",
      endedAt: "2026-11-10T10:00:00.000Z",
      routineId: routine.id,
    };
    const we = {
      id: id(),
      workoutId: workout.id,
      exerciseId: builtinExercises[0].id,
      position: 0,
    };
    const set = {
      id: id(),
      workoutExerciseId: we.id,
      position: 0,
      weight: 60,
      reps: 8,
      seconds: null,
      done: true,
    };
    await apply(db, [
      change("goals", goal),
      change("books", book),
      change("exercises", builtinExercises[0]),
      change("routines", routine),
      change("workouts", workout),
      change("workout_exercises", we),
      change("sets", set),
    ]);
    const before = (await get(db)) as Rows;
    await db.exec("reset role");
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202612110001_tasks_fitness_weight.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await asUser(db);
    const after = (await get(db)) as Rows;
    expect(after).toEqual({ ...before, body_weights: [] });
    const measurement = { id: id(), date: "2026-12-11", kg: 87.5 };
    await apply(db, [
      change("body_weights", measurement),
      change("goals", { ...goal, position: 1 }),
    ]);
    await expect(
      apply(db, [change("body_weights", { ...measurement, id: id() })]),
    ).rejects.toThrow(/unique/);
    for (const kg of [0, -5, 1001, "87,5"])
      await expect(
        apply(db, [change("body_weights", { ...measurement, kg })]),
      ).rejects.toThrow();
    await asUser(db, userB);
    for (const kind of [
      "goals",
      "routines",
      "workouts",
      "workout_exercises",
      "sets",
      "body_weights",
    ]) {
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
    }
    await expect(
      db.query(
        "insert into public.body_weights(id,user_id,data) values($1,$2,$3)",
        [id(), userA, JSON.stringify({ ...measurement, id: id() })],
      ),
    ).rejects.toThrow();
    await apply(db, [change("body_weights", { ...measurement, kg: 70 })]);
    await asUser(db);
    expect(((await get(db)) as Rows).body_weights).toEqual([measurement]);
  } finally {
    await db.close();
  }
});
