import { useState } from "react";
import { useStore } from "./store";
import { equipmentLabels, muscles, searchExercise } from "./library";
import { typeLabels } from "./domain";
import type { Row } from "./domain";
import { Field } from "./ui";
export default function ExerciseLibrary({
  onChoose,
}: {
  onChoose: (ex: Row<"exercises">) => void;
}) {
  const { rows } = useStore();
  const [query, setQuery] = useState(""),
    [muscle, setMuscle] = useState(""),
    [equipment, setEquipment] = useState(""),
    [limit, setLimit] = useState(35);
  const recent = new Map<string, string>();
  for (const we of rows.workout_exercises) {
    const w = rows.workouts.find((w) => w.id === we.workoutId);
    if (w && (recent.get(we.exerciseId) || "") < w.startedAt)
      recent.set(we.exerciseId, w.startedAt);
  }
  const list = rows.exercises
    .filter((e) => searchExercise(e, query, muscle, equipment))
    .sort((a, b) =>
      (recent.get(b.id) || "").localeCompare(recent.get(a.id) || ""),
    );
  return (
    <>
      <Field label="Zoek een oefening">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(35);
          }}
          placeholder="Bankdrukken of bench press"
        />
      </Field>
      <div className="library-filters">
        <Field label="Spiergroep">
          <select
            value={muscle}
            onChange={(e) => {
              setMuscle(e.target.value);
              setLimit(35);
            }}
          >
            <option value="">Alle spiergroepen</option>
            {[...new Set(Object.values(muscles))].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label="Materiaal">
          <select
            value={equipment}
            onChange={(e) => {
              setEquipment(e.target.value);
              setLimit(35);
            }}
          >
            <option value="">Alle materialen</option>
            {Object.entries(equipmentLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <small>{list.length} oefeningen · recent gebruikt eerst</small>
      <div className="exercise-library">
        {list.slice(0, limit).map((e) => (
          <button
            type="button"
            className="library-item"
            key={e.id}
            onClick={() => onChoose(e)}
          >
            <strong>{e.name}</strong>
            <small>{typeLabels[e.type]}</small>
          </button>
        ))}
      </div>
      {list.length > limit && (
        <button type="button" onClick={() => setLimit(limit + 35)}>
          Meer oefeningen tonen
        </button>
      )}
    </>
  );
}
