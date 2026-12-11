import { describe, expect, it } from "vitest";
import {
  builtinExercises,
  emptyRows,
  id,
  parseBackup,
  today,
} from "../src/domain";
import {
  catalog,
  metadata,
  missingCatalog,
  searchExercise,
} from "../src/library";
import { comparisons, comparisonPeriods, median } from "../src/fitnessProgress";
function fixture() {
  const rows = emptyRows(),
    p = comparisonPeriods("2026-12-11");
  rows.exercises = [...builtinExercises];
  for (const [date, weight] of [
    [p.previousStart, 60],
    [p.end, 65],
  ] as const) {
    const w = {
      id: id(),
      name: "Vergelijking",
      startedAt: date + "T12:00:00.000Z",
      endedAt: date + "T13:00:00.000Z",
      routineId: null,
    };
    const e = {
      id: id(),
      workoutId: w.id,
      exerciseId: rows.exercises[0].id,
      position: 0,
    };
    rows.workouts.push(w);
    rows.workout_exercises.push(e);
    rows.sets.push({
      id: id(),
      workoutExerciseId: e.id,
      position: 0,
      weight,
      reps: 8,
      seconds: null,
      done: true,
    });
  }
  return rows;
}
describe("Catalogus en transparante progressie", () => {
  it("importeert alle 880 bronrecords idempotent en bewaart bestaande IDs", () => {
    expect(catalog).toHaveLength(880);
    expect(new Set(catalog.map((c) => c.row.id)).size).toBe(880);
    const first = missingCatalog(builtinExercises);
    expect(missingCatalog([...builtinExercises, ...first])).toEqual([]);
    const bench = builtinExercises[0];
    expect(searchExercise(bench, "bankdrukken")).toBe(true);
    expect(searchExercise(bench, "bench press", "Borst", "barbell")).toBe(true);
    const renamed = {
      ...bench,
      id: id(),
      name: "Barbell Bench Press - Medium Grip",
    };
    expect(missingCatalog([renamed])).not.toContainEqual(bench);
    expect(metadata(bench)?.primaryMuscles).toEqual(["chest"]);
    expect(builtinExercises[4].type).toBe("bodyweight");
    expect(builtinExercises[7].type).toBe("time");
    expect(builtinExercises[9].type).toBe("weight_time");
  });
  it("rekent 60 × 8 naar 65 × 8 als +8,3%, met één bijdrage en de echte sets", () => {
    const rows = fixture(),
      result = comparisons(rows, "2026-12-11");
    expect(result).toHaveLength(1);
    expect(result[0].group).toBe("Borst");
    expect(result[0].metrics[0].percent).toBeCloseTo(8.33333);
    expect(result[0].metrics[0].before.set.id).toBe(rows.sets[0].id);
    rows.sets.push({ ...rows.sets[1], id: id(), position: 1 });
    expect(comparisons(rows, "2026-12-11")).toHaveLength(1);
    rows.sets[1].weight = 66;
    rows.sets[2].weight = 66;
    expect(comparisons(rows, "2026-12-11")[0].metrics[0].percent).toBe(10);
    expect(median([-10, 8, 90])).toBe(8);
  });
  it("sluit ontbrekende, niet-afgevinkte, onvoltooide en onvergelijkbare sets uit", () => {
    for (const mutation of [
      (r: ReturnType<typeof fixture>) => {
        r.sets[1].done = false;
      },
      (r: ReturnType<typeof fixture>) => {
        r.workouts[1].endedAt = null as unknown as string;
      },
      (r: ReturnType<typeof fixture>) => {
        r.sets[1].reps = 9;
      },
      (r: ReturnType<typeof fixture>) => {
        r.sets[1].weight = null;
      },
    ]) {
      const rows = fixture();
      mutation(rows);
      expect(comparisons(rows, "2026-12-11")).toEqual([]);
    }
  });
  it("houdt lichaamsgewicht en tijd buiten het gezamenlijke gewichtspercentage", () => {
    for (const ex of [
      builtinExercises[4],
      builtinExercises[7],
      builtinExercises[9],
    ]) {
      const rows = fixture();
      rows.workout_exercises.forEach((e) => (e.exerciseId = ex.id));
      rows.sets.forEach((s, i) => {
        s.seconds = 40 + i * 5;
        s.weight = 10;
      });
      const data = comparisons(rows, "2026-12-11");
      expect(data.length).toBe(1);
      expect(data[0].metrics.every((m) => m.percent === null)).toBe(true);
    }
  });
  it("leest oude exports zonder lichaamsgewicht en behoudt nieuwe metingen", () => {
    const data = emptyRows();
    const legacy = { ...data } as Partial<typeof data>;
    delete legacy.body_weights;
    expect(
      parseBackup({
        version: 1,
        exportedAt: new Date().toISOString(),
        data: legacy,
      }).body_weights,
    ).toEqual([]);
    data.body_weights = [{ id: id(), date: today(), kg: 87.5 }];
    expect(
      parseBackup({ version: 1, exportedAt: new Date().toISOString(), data })
        .body_weights[0].kg,
    ).toBe(87.5);
  });
});
