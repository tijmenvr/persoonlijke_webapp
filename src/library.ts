import source from "./data/exercises-source.json" with { type: "json" };
import { builtinExercises } from "./domain";
import type { Row, Rows } from "./domain";
export const muscles: Record<string, string> = {
  chest: "Borst",
  lats: "Rug",
  "middle back": "Rug",
  "lower back": "Rug",
  traps: "Rug",
  quadriceps: "Benen",
  hamstrings: "Benen",
  calves: "Benen",
  glutes: "Benen",
  abdominals: "Buik",
  shoulders: "Schouders",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Onderarmen",
  abductors: "Benen",
  adductors: "Benen",
  neck: "Nek",
};
export const equipmentLabels: Record<string, string> = {
  barbell: "Halterstang",
  dumbbell: "Halters",
  cable: "Kabels",
  machine: "Machines",
  "body only": "Lichaamsgewicht",
  kettlebells: "Kettlebells",
  bands: "Elastieken",
  "exercise ball": "Fitnessbal",
  "e-z curl bar": "EZ-stang",
  "foam roll": "Foamroller",
  medicine_ball: "Medicijnbal",
  other: "Overig",
};
const legacy: Record<string, number> = {
  "Barbell_Bench_Press_-_Medium_Grip": 0,
  Barbell_Full_Squat: 1,
  Barbell_Deadlift: 2,
  Dumbbell_Bench_Press: 3,
  Pullups: 4,
  Pushups: 5,
  "Dips_-_Triceps_Version": 6,
  Plank: 7,
  Dumbbell_Lunges: 10,
  Bodyweight_Squat: 11,
};
function stableId(s: string) {
  let out = "";
  for (let i = 0; i < 4; i++) {
    let h = 2166136261 + i;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    out += (h >>> 0).toString(16).padStart(8, "0");
  }
  return `${out.slice(0, 8)}-${out.slice(8, 12)}-4${out.slice(13, 16)}-8${out.slice(17, 20)}-${out.slice(20)}`;
}
export const catalog = source.map((s) => {
  const old =
    legacy[s.id] === undefined ? undefined : builtinExercises[legacy[s.id]];
  const timed =
    /plank|hold|hang|stretch|balance|isometric|farmer/i.test(s.name) ||
    ["cardio", "stretching"].includes(s.category);
  const body = s.equipment === "body only";
  const row: Row<"exercises"> = old || {
    id: stableId(s.id),
    name: s.name,
    type: timed
      ? body || s.category === "stretching" || s.category === "cardio"
        ? "time"
        : "weight_time"
      : body
        ? /pull.?up|chin.?up|dip/i.test(s.name)
          ? "bodyweight"
          : "reps"
        : "weight_reps",
    weightMode:
      body && /pull.?up|chin.?up|dip/i.test(s.name)
        ? "extra"
        : s.equipment === "dumbbell" || s.equipment === "kettlebells"
          ? "per_hand"
          : "total",
    custom: false,
  };
  return { ...s, row };
});
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
const byId = new Map(catalog.map((c) => [c.row.id, c]));
const byName = new Map(
  catalog.flatMap(
    (c) =>
      [
        [normalize(c.name), c],
        [normalize(c.row.name), c],
      ] as const,
  ),
);
export function metadata(ex: Row<"exercises">) {
  return byId.get(ex.id) || byName.get(normalize(ex.name));
}
export function missingCatalog(existing: Rows["exercises"]) {
  return [...catalog.map((c) => c.row), ...builtinExercises].filter(
    (e, i, a) =>
      a.findIndex((x) => x.id === e.id) === i &&
      !existing.some(
        (x) =>
          x.id === e.id ||
          (x.type === e.type &&
            x.weightMode === e.weightMode &&
            (normalize(x.name) === normalize(e.name) ||
              metadata(x)?.row.id === e.id)),
      ),
  );
}
const terms: Record<string, string> = {
  "bench press": "bankdrukken borst",
  pullup: "pull-ups optrekken rug",
  "pull-up": "optrekken rug",
  chin: "optrekken",
  pushup: "opdrukken",
  squat: "kniebuigen benen",
  deadlift: "rug benen",
  plank: "planken buik",
  row: "roeien rug",
  curl: "biceps",
  press: "drukken",
  lunge: "uitstappen benen",
  calf: "kuiten",
  fly: "borst",
  raise: "heffen schouders",
  hold: "vasthouden",
  farm: "farmer holds grip",
  hang: "hangen grip",
};
export function searchExercise(
  ex: Row<"exercises">,
  query: string,
  muscle = "",
  equipment = "",
) {
  const m = metadata(ex);
  const names = `${ex.name} ${m?.name || ""}`.toLowerCase();
  const aliases = Object.entries(terms)
    .filter(([k]) => names.includes(k))
    .map(([, v]) => v)
    .join(" ");
  const group =
    m?.primaryMuscles.map((p) => muscles[p] || p) ||
    (/farmer|hang/i.test(ex.name) ? ["Onderarmen"] : []);
  const material = m?.equipment || (/farmer/i.test(ex.name) ? "dumbbell" : "");
  return (
    (!muscle || group.includes(muscle)) &&
    (!equipment || equipment === material) &&
    query
      .toLowerCase()
      .split(/\s+/)
      .every((t) =>
        normalize(
          `${names} ${aliases} ${group.join(" ")} ${equipmentLabels[material] || ""}`,
        ).includes(normalize(t)),
      )
  );
}
