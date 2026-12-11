import { today } from "./domain";
import type { Row, Rows } from "./domain";
import { metadata, muscles } from "./library";
export function comparisonPeriods(end = today()) {
  const shift = (n: number) => {
    const d = new Date(end + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  return {
    start: shift(-27),
    end,
    previousStart: shift(-55),
    previousEnd: shift(-28),
  };
}
export const median = (values: number[]) => {
  const a = [...values].sort((a, b) => a - b);
  return a.length
    ? (a[Math.floor((a.length - 1) / 2)] + a[Math.ceil((a.length - 1) / 2)]) / 2
    : null;
};
export function comparisons(rows: Rows, end = today()) {
  const periods = comparisonPeriods(end);
  return rows.exercises
    .map((ex) => {
      const samples = rows.sets
        .filter((s) => s.done)
        .flatMap((s) => {
          const link = rows.workout_exercises.find(
            (e) => e.id === s.workoutExerciseId && e.exerciseId === ex.id,
          );
          const w = rows.workouts.find(
            (w) => w.id === link?.workoutId && w.endedAt,
          );
          return w
            ? [{ set: s, date: today(new Date(w.startedAt)), workoutId: w.id }]
            : [];
        });
      const old = samples.filter(
        (s) => s.date >= periods.previousStart && s.date <= periods.previousEnd,
      );
      const current = samples.filter(
        (s) => s.date >= periods.start && s.date <= periods.end,
      );
      type Sample = (typeof samples)[number];
      const metrics: {
        unit: string;
        before: Sample;
        after: Sample;
        previous: number;
        latest: number;
        percent: number | null;
        condition: string;
      }[] = [];
      function compare(
        field: "weight" | "reps" | "seconds",
        unit: string,
        match?: "weight" | "reps" | "seconds",
        aggregate = false,
      ) {
        const pairs = old.flatMap((a) =>
          current
            .filter(
              (b) =>
                a.set[field] !== null &&
                b.set[field] !== null &&
                (!match ||
                  (a.set[match] !== null && a.set[match] === b.set[match])),
            )
            .map((b) => ({ a, b })),
        );
        if (!pairs.length) return;
        // Kies één vaste vergelijkingsbasis: hoogste gedeelde aantal herhalingen/gewicht/tijd.
        const basis = match
          ? Math.max(...pairs.map((p) => p.a.set[match]!))
          : null;
        const eligible = pairs.filter(
          (p) => !match || p.a.set[match] === basis,
        );
        const before = eligible
          .map((p) => p.a)
          .sort(
            (a, b) =>
              b.set[field]! - a.set[field]! || b.date.localeCompare(a.date),
          )[0];
        const after = eligible
          .map((p) => p.b)
          .sort(
            (a, b) =>
              b.set[field]! - a.set[field]! || b.date.localeCompare(a.date),
          )[0];
        const previous = before.set[field]!,
          latest = after.set[field]!;
        metrics.push({
          unit,
          before,
          after,
          previous,
          latest,
          percent:
            aggregate && previous > 0
              ? ((latest - previous) / previous) * 100
              : null,
          condition: match
            ? `${basis} ${match === "reps" ? "herhalingen" : match === "seconds" ? "seconden" : "kg"}`
            : "",
        });
      }
      if (ex.type === "weight_reps") compare("weight", "kg", "reps", true);
      if (ex.type === "bodyweight") {
        compare("reps", "herhalingen", "weight");
        compare("weight", "kg extra", "reps");
      }
      if (ex.type === "reps") compare("reps", "herhalingen");
      if (ex.type === "time") compare("seconds", "seconden");
      if (ex.type === "weight_time") {
        compare("seconds", "seconden", "weight");
        compare("weight", "kg", "seconds");
      }
      const muscle = metadata(ex)?.primaryMuscles[0];
      return {
        ex,
        group:
          muscles[muscle || ""] ||
          (/farmer|hang/i.test(ex.name) ? "Onderarmen" : "Overig"),
        metrics,
      };
    })
    .filter((e) => e.metrics.length);
}
