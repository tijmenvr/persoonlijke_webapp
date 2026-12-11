import { describe, expect, it } from "vitest";
import {
  builtinExercises,
  complete,
  decimal,
  emptyRows,
  movePeriod,
  parseBackup,
  periodStart,
  previousSets,
  today,
} from "../src/domain";
describe("Nederlandse perioden en back-ups", () => {
  it("gebruikt Amsterdam rond middernacht en begint weken op maandag", () => {
    expect(today(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(today(new Date("2026-07-01T22:30:00Z"))).toBe("2026-07-02");
    expect(periodStart("2027-01-03", "week")).toBe("2026-12-28");
    expect(movePeriod("2026-12-14", "week", -1)).toBe("2026-12-07");
    expect(movePeriod("2026-12-31", "month", 1)).toBe("2027-01-01");
    expect(movePeriod("2024-02-29", "year", 1)).toBe("2025-01-01");
  });
  it("accepteert komma’s en heropent een gecorrigeerd teldoel", () => {
    expect(decimal("22,5")).toBe(22.5);
    const g = {
      id: crypto.randomUUID(),
      title: "3 keer trainen",
      period: "week" as const,
      date: "2026-12-14",
      target: 3,
      count: 3,
      done: false,
    };
    expect(complete(g)).toBe(true);
    expect(complete({ ...g, count: 2 })).toBe(false);
  });
  it("bewaart de setpositie inclusief onvoltooide tussenliggende sets", () => {
    const r = emptyRows(),
      wid = crypto.randomUUID(),
      eid = crypto.randomUUID();
    r.workouts = [
      {
        id: wid,
        name: "Vorige",
        startedAt: "2026-12-10T08:00:00.000Z",
        endedAt: "2026-12-10T09:00:00.000Z",
        routineId: null,
      },
    ];
    r.workout_exercises = [
      {
        id: eid,
        workoutId: wid,
        exerciseId: builtinExercises[0].id,
        position: 0,
      },
    ];
    r.sets = [0, 1, 2].map((position) => ({
      id: crypto.randomUUID(),
      workoutExerciseId: eid,
      position,
      weight: 60,
      reps: 8 + position,
      seconds: null,
      done: position !== 1,
    }));
    expect(
      previousSets(r, builtinExercises[0].id, "new").map((s) => s?.reps),
    ).toEqual([8, undefined, 10]);
  });
  it("valideert het hele bestand vóór wijzigen", () => {
    const data = emptyRows();
    data.books = [
      {
        id: crypto.randomUUID(),
        title: "Boek",
        author: "",
        pages: 240,
        page: 80,
        note: "",
        status: "reading",
        readDate: null,
      },
    ];
    const backup = { version: 1, exportedAt: new Date().toISOString(), data };
    expect(parseBackup(backup)).toEqual(data);
    expect(() =>
      parseBackup({
        ...backup,
        data: { ...data, books: [{ ...data.books[0], page: 241 }] },
      }),
    ).toThrow();
    expect(() =>
      parseBackup({
        ...backup,
        data: { ...data, books: [data.books[0], data.books[0]] },
      }),
    ).toThrow();
    expect(() =>
      parseBackup({
        ...backup,
        data: {
          ...data,
          tasks: [
            {
              id: crypto.randomUUID(),
              title: "Los",
              subjectId: crypto.randomUUID(),
              done: false,
              deadlineId: null,
            },
          ],
        },
      }),
    ).toThrow();
    expect(data.books[0].page).toBe(80);
  });
});
