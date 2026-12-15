import { z } from "zod";
// Valideer zonder runtime codegeneratie, zodat script-src self voldoende blijft.
z.config({ jitless: true });
export const id = () => crypto.randomUUID();
const uuid = z.uuid();
const title = z.string().trim().min(1).max(200);
const date = z.iso.date();
const num = z.number().finite().min(0).max(1000000);
const base = { id: uuid };
const image = z.string().startsWith("data:image/");
export const repeats = ["none", "weekly", "monthly", "quarterly", "yearly"] as const;
export const sports = ["strength", "cardio", "hyrox"] as const;
export const cardioActivities = [
  "run",
  "treadmill",
  "cycle",
  "bike",
  "row",
  "ski",
  "elliptical",
  "stairs",
  "walk",
] as const;
export const stationActivities = [
  "ski",
  "sled_push",
  "sled_pull",
  "burpees",
  "row",
  "carry",
  "lunges",
  "wall_balls",
] as const;
export const blockSchema = z
  .strictObject({
    id: uuid,
    activity: z.enum(["run", ...stationActivities]),
    target: num.positive(),
    unit: z.enum(["m", "reps"]),
    weight: num.nullable(),
  })
  .refine(
    (b) => b.unit === (b.activity === "wall_balls" ? "reps" : "m"),
    "Controleer de eenheid van het onderdeel.",
  );
export const splitSchema = blockSchema.safeExtend({
  startedAt: z.iso.datetime().nullable(),
  endedAt: z.iso.datetime().nullable(),
  actual: num.nullable(),
});
const sportFields = {
  sport: z.enum(sports).optional(),
  activity: z.enum(cardioActivities).optional(),
  distanceKm: num.positive().nullable().optional(),
};
export const sportOf = (r: { sport?: (typeof sports)[number] }) =>
  r.sport || "strength";
export const exerciseTypes = [
  "weight_reps",
  "reps",
  "bodyweight",
  "time",
  "weight_time",
] as const;
export const typeLabels = {
  weight_reps: "Gewicht en herhalingen",
  reps: "Alleen herhalingen",
  bodyweight: "Lichaamsgewicht + extra",
  time: "Alleen tijd",
  weight_time: "Gewicht en tijd",
};
export const schemas = {
  body_weights: z.strictObject({
    ...base,
    date,
    kg: z.number().finite().positive().max(1000),
    note: z.string().max(50000).optional(),
  }),
  ideas: z.strictObject({
    ...base,
    title,
    details: z.string().max(50000),
    done: z.boolean(),
  }),
  goals: z.strictObject({
    ...base,
    title,
    position: num.optional(),
    period: z.enum(["day", "week", "month", "year"]),
    date,
    target: z.number().int().min(1).max(1000000).nullable(),
    count: z.number().int().min(0).max(1000000),
    done: z.boolean(),
  }),
  exercises: z.strictObject({
    ...base,
    name: title,
    type: z.enum(exerciseTypes),
    weightMode: z.enum(["total", "per_hand", "extra"]),
    custom: z.boolean(),
  }),
  routines: z.strictObject({
    ...base,
    name: title,
    ...sportFields,
    steps: z.array(blockSchema).min(1).max(100).optional(),
    items: z
      .array(
        z.strictObject({
          exerciseId: uuid,
          sets: z.number().int().min(1).max(100),
        }),
      )
      .max(100),
  }),
  workouts: z
    .strictObject({
      ...base,
      name: title,
      ...sportFields,
      steps: z.array(splitSchema).min(1).max(100).optional(),
      startedAt: z.iso.datetime(),
      endedAt: z.iso.datetime().nullable(),
      routineId: uuid.nullable(),
    })
    .refine(
      (w) =>
        w.endedAt === null || Date.parse(w.endedAt) >= Date.parse(w.startedAt),
      "De eindtijd mag niet vóór de begintijd liggen.",
    ),
  workout_exercises: z.strictObject({
    ...base,
    workoutId: uuid,
    exerciseId: uuid,
    position: num,
  }),
  sets: z.strictObject({
    ...base,
    workoutExerciseId: uuid,
    position: num,
    weight: num.nullable(),
    reps: num.int().nullable(),
    seconds: num.int().nullable(),
    done: z.boolean(),
  }),
  books: z
    .strictObject({
      ...base,
      title,
      author: z.string().max(200),
      pages: num.int().min(1).nullable(),
      page: num.int(),
      note: z.string().max(50000),
      status: z.enum(["wish", "reading", "read", "unfinished"]),
      readDate: date.nullable(),
      cover: image.max(300000).optional(),
    })
    .refine(
      (b) =>
        (b.pages === null || b.page <= b.pages) &&
        (b.status !== "read" || b.readDate !== null),
      "Controleer pagina’s en leesdatum.",
    ),
  subjects: z.strictObject({
    ...base,
    name: title,
    archived: z.boolean(),
    color: z
      .union([z.enum(["blue", "green", "purple", "pink", "yellow", "red", "gray"]), z.string().regex(/^#[0-9a-f]{6}$/)])
      .optional(),
  }),
  transactions: z.strictObject({
    ...base,
    type: z.enum(["balance", "income", "expense"]),
    title,
    amount: z.number().finite().min(-100000000).max(100000000),
    category: z.string().trim().min(1).max(60),
    date,
    repeat: z.enum(repeats),
    ref: z.string().max(200).nullable(),
    raw: z.string().max(500).optional(),
  }),
  destinations: z.strictObject({
    ...base,
    country: title,
    place: z.string().trim().max(200),
    status: z.enum(["wish", "planned", "visited"]),
    budget: num.nullable(),
    note: z.string().max(50000),
    photo: image.max(400000).nullable(),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    date: date.nullable(),
  }),
  deadlines: z.strictObject({
    ...base,
    subjectId: uuid,
    title,
    date,
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable(),
    done: z.boolean(),
  }),
  tasks: z.strictObject({
    ...base,
    subjectId: uuid,
    title,
    done: z.boolean(),
    deadlineId: uuid.nullable(),
  }),
  notes: z.strictObject({
    ...base,
    subjectId: uuid,
    title: z.string().max(200),
    text: z.string().min(1).max(50000),
    updatedAt: z.iso.datetime(),
  }),
};
export type Kind = keyof typeof schemas;
export type Rows = { [K in Kind]: z.infer<(typeof schemas)[K]>[] };
export type Row<K extends Kind> = Rows[K][number];
export const kinds = Object.keys(schemas) as Kind[];
export const emptyRows = (): Rows =>
  Object.fromEntries(kinds.map((k) => [k, []])) as unknown as Rows;
export type Period = Row<"goals">["period"];
export const today = (now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
export function periodStart(value: string, period: Period) {
  const d = new Date(value + "T12:00:00Z");
  if (period === "week")
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  if (period === "month") d.setUTCDate(1);
  if (period === "year") {
    d.setUTCMonth(0);
    d.setUTCDate(1);
  }
  return d.toISOString().slice(0, 10);
}
export function movePeriod(value: string, period: Period, delta: number) {
  const d = new Date(periodStart(value, period) + "T12:00:00Z");
  if (period === "day" || period === "week")
    d.setUTCDate(d.getUTCDate() + delta * (period === "week" ? 7 : 1));
  if (period === "month") d.setUTCMonth(d.getUTCMonth() + delta);
  if (period === "year") d.setUTCFullYear(d.getUTCFullYear() + delta);
  return d.toISOString().slice(0, 10);
}
export const nlDate = (
  s: string,
  opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    year: "numeric",
  },
) =>
  new Intl.DateTimeFormat("nl-NL", {
    ...opts,
    timeZone: "Europe/Amsterdam",
  }).format(new Date(s.length === 10 ? s + "T12:00:00Z" : s));
export const decimal = (s: string) =>
  s.trim() === "" ? null : Number(s.replace(",", "."));
export const number = (n: number) => n.toLocaleString("nl-NL");
export const complete = (g: Row<"goals">) =>
  g.target !== null ? g.count >= g.target : g.done;
export const sorted = <T extends { position: number }>(items: T[]) =>
  [...items].sort((a, b) => a.position - b.position);
export function performance(s: Row<"sets">, ex: Row<"exercises">) {
  const weight = `${number(s.weight ?? 0)} kg${ex.weightMode === "per_hand" ? " per hand" : ex.weightMode === "extra" ? " extra" : ""}`;
  const time = `${Math.floor((s.seconds ?? 0) / 60)}:${String((s.seconds ?? 0) % 60).padStart(2, "0")} min`;
  return ex.type === "time"
    ? time
    : ex.type === "reps"
      ? `${s.reps ?? 0} herh.`
      : ex.type === "weight_time"
        ? `${weight} · ${time}`
        : `${weight} × ${s.reps ?? 0}`;
}
export function previousSets(
  rows: Rows,
  exerciseId: string,
  excludeWorkout: string,
) {
  const workouts = rows.workouts
    .filter((w) => w.endedAt && w.id !== excludeWorkout)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const w of workouts) {
    const e = rows.workout_exercises.find(
      (e) => e.workoutId === w.id && e.exerciseId === exerciseId,
    );
    if (e)
      return sorted(rows.sets.filter((s) => s.workoutExerciseId === e.id)).map(
        (s) => (s.done ? s : undefined),
      );
  }
  return [];
}
export function validateRelations(rows: Rows) {
  if (
    new Set(rows.body_weights.map((w) => w.date)).size !==
    rows.body_weights.length
  )
    throw Error("Er bestaat al een gewichtsmeting voor deze dag.");
  const has = (k: Kind, v: string) => rows[k].some((r) => r.id === v);
  for (const g of rows.goals)
    if (g.date !== periodStart(g.date, g.period))
      throw Error("Taakperiode moet op de eerste dag beginnen.");
  if (rows.workouts.filter((w) => !w.endedAt).length > 1)
    throw Error("Er mag maar één actieve training zijn.");
  for (const r of rows.routines) validateSport(r);
  for (const r of rows.workouts) validateSport(r);
  for (const r of rows.routines)
    for (const e of r.items)
      if (!has("exercises", e.exerciseId))
        throw Error("Routine verwijst naar onbekende oefening.");
  for (const w of rows.workouts)
    if (w.routineId && !has("routines", w.routineId))
      throw Error("Onbekende routine.");
  for (const e of rows.workout_exercises)
    if (!has("workouts", e.workoutId) || !has("exercises", e.exerciseId))
      throw Error("Onbekende training/oefening.");
  for (const s of rows.sets) {
    const link = rows.workout_exercises.find(
      (e) => e.id === s.workoutExerciseId,
    );
    const ex = rows.exercises.find((e) => e.id === link?.exerciseId);
    if (!ex) throw Error("Onbekende setoefening.");
    if (s.done) {
      const timed = ["time", "weight_time"].includes(ex.type);
      const weighted = ["weight_reps", "bodyweight", "weight_time"].includes(
        ex.type,
      );
      if (
        (weighted && s.weight === null) ||
        (!timed && (s.reps === null || s.reps < 1)) ||
        (timed && (s.seconds === null || s.seconds < 1))
      )
        throw Error("Een afgeronde set mist een geldige prestatie.");
    }
  }
  for (const k of ["tasks", "deadlines", "notes"] as const)
    for (const r of rows[k])
      if (!has("subjects", r.subjectId)) throw Error("Onbekend vak.");
  for (const t of rows.tasks)
    if (
      t.deadlineId &&
      !rows.deadlines.some(
        (d) => d.id === t.deadlineId && d.subjectId === t.subjectId,
      )
    )
      throw Error("Taak en deadline moeten bij hetzelfde vak horen.");
}
function validateSport(r: Row<"routines"> | Row<"workouts">) {
  const sport = sportOf(r);
  if (
    (sport === "cardio" && !r.activity) ||
    (sport !== "cardio" &&
      (r.activity !== undefined || r.distanceKm !== undefined)) ||
    (sport === "hyrox" && !r.steps?.length) ||
    (sport !== "hyrox" && r.steps !== undefined) ||
    (sport !== "strength" && "items" in r && r.items.length)
  )
    throw Error("Controleer het sporttype en de onderdelen.");
  if (r.steps && new Set(r.steps.map((s) => s.id)).size !== r.steps.length)
    throw Error("Dubbele onderdelen.");
  if (sport === "hyrox" && "startedAt" in r) {
    let cursor = r.startedAt,
      pending = false;
    for (const s of r.steps || []) {
      if (!("startedAt" in s)) throw Error("Onderdeel mist tijden.");
      if (pending) {
        if (s.startedAt || s.endedAt)
          throw Error("Onderdelen moeten op volgorde staan.");
      } else {
        if (
          s.startedAt !== cursor ||
          (s.endedAt && Date.parse(s.endedAt) < Date.parse(cursor))
        )
          throw Error("Ongeldige tussentijd.");
        if (s.endedAt) cursor = s.endedAt;
        else pending = true;
      }
    }
    if (
      (r.endedAt && (pending || cursor !== r.endedAt)) ||
      (!r.endedAt && !pending)
    )
      throw Error("Controleer de eindtijd van de training.");
  }
}
export const MAX_BACKUP_ROWS = 20000;
export function parseBackup(value: unknown): Rows {
  const data = (value as { data?: Record<string, unknown> })?.data;
  if (
    data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    Object.values(data).reduce<number>(
      (n, list) => n + (Array.isArray(list) ? list.length : 0),
      0,
    ) > MAX_BACKUP_ROWS
  )
    throw Error("Back-up bevat meer dan 20000 records.");
  const root = z
    .strictObject({
      version: z.literal(1),
      exportedAt: z.iso.datetime(),
      data: z
        .strictObject(
          Object.fromEntries(
            kinds.map((k) => [
              k,
              ["body_weights", "ideas", "transactions", "destinations"].includes(k)
                ? z.array(schemas[k]).max(MAX_BACKUP_ROWS).default([])
                : z.array(schemas[k]).max(MAX_BACKUP_ROWS),
            ]),
          ) as unknown as {
            [K in Kind]: z.ZodArray<(typeof schemas)[K]>;
          },
        )
        .strict(),
    })
    .strict()
    .parse(value);
  const rows = root.data as Rows;
  for (const k of kinds)
    if (new Set(rows[k].map((r) => r.id)).size !== rows[k].length)
      throw Error("Dubbele ID’s in back-up.");
  validateRelations(rows);
  return rows;
}
export const builtinExercises: Rows["exercises"] = [
  ["Bankdrukken", "weight_reps", "total"],
  ["Squat", "weight_reps", "total"],
  ["Deadlift", "weight_reps", "total"],
  ["Dumbbell press", "weight_reps", "per_hand"],
  ["Pull-ups", "bodyweight", "extra"],
  ["Push-ups", "reps", "total"],
  ["Dips", "bodyweight", "extra"],
  ["Plank", "time", "total"],
  ["Dead hang", "time", "total"],
  ["Farmer hold", "weight_time", "per_hand"],
  ["Lunges", "weight_reps", "per_hand"],
  ["Bodyweight squat", "reps", "total"],
].map(([name, type, weightMode], i) => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  name,
  type,
  weightMode,
  custom: false,
})) as Rows["exercises"];
