import { id, sportOf } from "./domain";
import type { Row, Rows, Kind } from "./domain";
export const sportLabels = {
  strength: "Kracht",
  cardio: "Cardio",
  hyrox: "HYROX",
};
export const activities = {
  run: "Buiten hardlopen",
  treadmill: "Loopband",
  cycle: "Buiten fietsen",
  bike: "Hometrainer",
  row: "Roeien",
  ski: "SkiErg",
  elliptical: "Crosstrainer",
  stairs: "Stairclimber",
  walk: "Wandelen",
};
export const stations = {
  ski: ["SkiErg", 1000],
  sled_push: ["Sled Push", 50],
  sled_pull: ["Sled Pull", 50],
  burpees: ["Burpee Broad Jumps", 80],
  row: ["Roeien", 1000],
  carry: ["Farmers Carry", 200],
  lunges: ["Sandbag Lunges", 100],
  wall_balls: ["Wall Balls", 100],
} as const;
export type Block = NonNullable<Row<"routines">["steps"]>[number];
export function block(activity: Block["activity"]): Block {
  return {
    id: id(),
    activity,
    target: activity === "run" ? 1000 : stations[activity][1],
    unit: activity === "wall_balls" ? "reps" : "m",
    weight: null,
  };
}
export const blockName = (b: Block) =>
  b.activity === "run" ? "Hardlopen" : stations[b.activity][0];
export const simulation = () =>
  Object.keys(stations).flatMap((a) => [
    block("run"),
    block(a as keyof typeof stations),
  ]);
export function pace(
  activity: keyof typeof activities,
  seconds: number,
  km?: number | null,
) {
  if (!km || !Number.isFinite(km) || seconds <= 0) return null;
  if (["cycle", "bike"].includes(activity))
    return `${((km * 3600) / seconds).toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km/u`;
  const value = Math.round(
    (seconds / km) * (["row", "ski"].includes(activity) ? 0.5 : 1),
  );
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")} ${["row", "ski"].includes(activity) ? "min/500 m" : "min/km"}`;
}
export function newSportSession(r: Row<"routines">): Row<"workouts"> {
  const startedAt = new Date().toISOString();
  return {
    id: id(),
    name: r.name,
    sport: sportOf(r),
    routineId: r.id,
    startedAt,
    endedAt: null,
    ...(r.activity
      ? { activity: r.activity, distanceKm: r.distanceKm ?? null }
      : {}),
    ...(r.steps
      ? {
          steps: r.steps.map((s, i) => ({
            ...s,
            startedAt: i === 0 ? startedAt : null,
            endedAt: null,
            actual: null,
          })),
        }
      : {}),
  };
}
export function sessionDeletion(
  rows: Rows,
  workoutId: string,
): { kind: Kind; id: string; data: null }[] {
  const es = rows.workout_exercises.filter((e) => e.workoutId === workoutId);
  return [
    ...rows.sets
      .filter((s) => es.some((e) => e.id === s.workoutExerciseId))
      .map((s) => ({ kind: "sets" as const, id: s.id, data: null })),
    ...es.map((e) => ({
      kind: "workout_exercises" as const,
      id: e.id,
      data: null,
    })),
    { kind: "workouts", id: workoutId, data: null },
  ];
}
