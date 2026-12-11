import ExerciseLibrary from "./ExerciseLibrary";
import Progress from "./Progress";
import BodyWeight from "./BodyWeight";
import { useEffect, useState } from "react";
import { usePreference } from "./preferences";
import {
  decimal,
  exerciseTypes,
  id,
  nlDate,
  performance,
  previousSets,
  sorted,
  typeLabels,
} from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Empty, Field, Form, Menu, Modal, text } from "./ui";
const modes = {
  total: "Totaalgewicht",
  per_hand: "Gewicht per hand",
  extra: "Extra gewicht",
};
const blankSet = (
  workoutExerciseId: string,
  position: number,
): Row<"sets"> => ({
  id: id(),
  workoutExerciseId,
  position,
  weight: null,
  reps: null,
  seconds: null,
  done: false,
});
export function Timer({
  storageKey,
  kind,
  onUse,
}: {
  storageKey: string;
  kind: "exercise" | "rest";
  onUse?: (seconds: number) => void;
}) {
  const load = () => {
    try {
      return (
        JSON.parse(localStorage.getItem(storageKey) || "null") || {
          start: null,
          elapsed: 0,
          duration: 90,
          enabled: true,
        }
      );
    } catch {
      return { start: null, elapsed: 0, duration: 90, enabled: true };
    }
  };
  const [timer, setTimer] = useState<{
      start: number | null;
      elapsed: number;
      duration: number;
      enabled: boolean;
    }>(load),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const update = (patch: Partial<typeof timer>) => {
    const next = { ...timer, ...patch };
    localStorage.setItem(storageKey, JSON.stringify(next));
    setTimer(next);
    setNow(Date.now());
  };
  const elapsed =
    timer.elapsed +
    (timer.start ? Math.max(0, Math.floor((now - timer.start) / 1000)) : 0);
  const seconds =
    kind === "rest" ? Math.max(0, timer.duration - elapsed) : elapsed;
  return (
    <div className="timer">
      <div className="row">
        <strong>
          {kind === "rest" ? "Rusttimer" : "Stopwatch · oefening"}
        </strong>
        {kind === "rest" && (
          <label className="toggle">
            <input
              type="checkbox"
              checked={timer.enabled}
              onChange={(e) =>
                update({ enabled: e.target.checked, start: null, elapsed: 0 })
              }
            />{" "}
            Aan
          </label>
        )}
      </div>
      {timer.enabled && (
        <>
          <div className="row">
            <output
              aria-label={
                kind === "rest" ? "Resterende rust" : "Verstreken oefentijd"
              }
            >
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </output>
            {kind === "rest" && (
              <label>
                Rust (sec)
                <input
                  aria-label="Rustduur in seconden"
                  type="number"
                  min="1"
                  max="3600"
                  value={timer.duration}
                  onChange={(e) =>
                    update({
                      duration: Math.max(1, Number(e.target.value)),
                      elapsed: 0,
                      start: null,
                    })
                  }
                />
              </label>
            )}
          </div>
          <div className="row wrap">
            <button
              type="button"
              onClick={() =>
                update(
                  timer.start
                    ? { elapsed, start: null }
                    : { start: Date.now() },
                )
              }
            >
              {timer.start ? "Pauze" : "Start"}
            </button>
            <button
              type="button"
              onClick={() => update({ elapsed: 0, start: null })}
            >
              {kind === "rest" ? "Overslaan / reset" : "Reset"}
            </button>
            {onUse && (
              <button
                type="button"
                onClick={() => {
                  onUse(elapsed);
                  update({ elapsed: 0, start: null });
                }}
              >
                Gebruik tijd
              </button>
            )}
          </div>
          {kind === "rest" && elapsed >= timer.duration && (
            <p role="status">Rust voorbij. Klaar voor je volgende set.</p>
          )}
        </>
      )}
    </div>
  );
}
function SetRow({
  set,
  ex,
  index,
  previous,
  onMove,
  onRemove,
  timerKey,
  next,
}: {
  set: Row<"sets">;
  ex: Row<"exercises">;
  index: number;
  previous?: Row<"sets">;
  onMove: (d: number) => void;
  onRemove: () => void;
  timerKey: string;
  next: boolean;
}) {
  const { save, notice } = useStore();
  const [weight, setWeight] = useState(
      set.weight === null ? "" : String(set.weight).replace(".", ","),
    ),
    [reps, setReps] = useState(set.reps === null ? "" : String(set.reps)),
    [seconds, setSeconds] = useState(String((set.seconds ?? 0) % 60)),
    [minutes, setMinutes] = useState(
      String(Math.floor((set.seconds ?? 0) / 60)),
    ),
    [watch, setWatch] = useState(false);
  const timed = ["time", "weight_time"].includes(ex.type),
    weighted = ["weight_reps", "bodyweight", "weight_time"].includes(ex.type);
  function change(patch: Partial<Row<"sets">>) {
    save("sets", { ...set, ...patch, done: false });
  }
  function check() {
    const kg = decimal(weight),
      duration = Number(minutes) * 60 + Number(seconds);
    const invalidWeight =
      weighted &&
      (kg === null || !Number.isFinite(kg) || kg < 0 || kg > 1000000);
    const invalidReps =
      !timed &&
      (!/^\d+$/.test(reps) || Number(reps) < 1 || Number(reps) > 1000000);
    const invalidTime =
      timed &&
      (!/^\d*$/.test(minutes) ||
        !/^\d*$/.test(seconds) ||
        Number(seconds) > 59 ||
        duration < 1 ||
        duration > 1000000);
    if (!set.done && (invalidWeight || invalidReps || invalidTime)) {
      notice(
        "Vul geldige gewichten, herhalingen of minuten en seconden (0–59) in voordat je de set afvinkt.",
      );
      return;
    }
    save("sets", { ...set, done: !set.done });
  }
  return (
    <div
      className={`set-block ${set.done ? "set-done" : ""} ${next ? "set-next" : ""}`}
      aria-current={next ? "step" : undefined}
    >
      <div className="set-row">
        <span className="set-number">
          <span className="sr-only">Set </span>
          {index + 1}
          {next && <small>Nu</small>}
        </span>
        <div className="set-inputs">
          {weighted && (
            <label>
              <span>
                {ex.weightMode === "per_hand"
                  ? "kg/hand"
                  : ex.weightMode === "extra"
                    ? "kg extra"
                    : "kg"}
              </span>
              <input
                aria-label={`Set ${index + 1} gewicht`}
                inputMode="decimal"
                value={weight}
                onChange={(e) => {
                  setWeight(e.target.value);
                  const n = decimal(e.target.value);
                  if (
                    n === null ||
                    (Number.isFinite(n) && n >= 0 && n <= 1000000)
                  )
                    change({ weight: n });
                }}
                onBlur={() => {
                  if (
                    weight !== "" &&
                    (decimal(weight) === null ||
                      !Number.isFinite(decimal(weight)) ||
                      decimal(weight)! < 0)
                  )
                    setWeight(String(set.weight ?? ""));
                }}
              />
            </label>
          )}
          {!timed && (
            <label>
              <span>herhalingen</span>
              <input
                aria-label={`Set ${index + 1} herhalingen`}
                inputMode="numeric"
                value={reps}
                onChange={(e) => {
                  setReps(e.target.value);
                  const n = decimal(e.target.value);
                  if (
                    n === null ||
                    (Number.isInteger(n) && n >= 0 && n <= 1000000)
                  )
                    change({ reps: n });
                }}
              />
            </label>
          )}
          {timed && (
            <>
              <label>
                <span>min</span>
                <input
                  aria-label={`Set ${index + 1} minuten`}
                  inputMode="numeric"
                  value={minutes}
                  onChange={(e) => {
                    setMinutes(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isInteger(n) && n >= 0 && n <= 10000)
                      change({ seconds: n * 60 + Number(seconds) });
                  }}
                />
              </label>
              <label>
                <span>sec</span>
                <input
                  aria-label={`Set ${index + 1} seconden`}
                  inputMode="numeric"
                  value={seconds}
                  onChange={(e) => {
                    setSeconds(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isInteger(n) && n >= 0 && n < 60)
                      change({ seconds: Number(minutes) * 60 + n });
                  }}
                />
              </label>
            </>
          )}
        </div>
        <button
          className={`check ${set.done ? "checked" : ""}`}
          aria-label={`Set ${index + 1} ${set.done ? "heropenen" : "afvinken"}`}
          onClick={check}
        >
          {set.done ? "✓" : ""}
        </button>
        <Menu>
          {timed && <button onClick={() => setWatch(!watch)}>Stopwatch</button>}
          <button disabled={index === 0} onClick={() => onMove(-1)}>
            Omhoog
          </button>
          <button onClick={() => onMove(1)}>Omlaag</button>
          <Delete onClick={onRemove} />
        </Menu>
      </div>
      <p className="previous">
        Vorige keer: {previous ? performance(previous, ex) : "—"}
      </p>
      {watch && (
        <Timer
          key={set.id}
          storageKey={`${timerKey}:set:${set.id}`}
          kind="exercise"
          onUse={(n) => {
            setMinutes(String(Math.floor(n / 60)));
            setSeconds(String(n % 60));
            change({ seconds: n });
          }}
        />
      )}
    </div>
  );
}
function SessionTimer({ workout }: { workout: Row<"workouts"> }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (workout.endedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [workout.id, workout.endedAt]);
  const seconds = Math.max(
    0,
    Math.floor(
      ((workout.endedAt ? Date.parse(workout.endedAt) : now) -
        Date.parse(workout.startedAt)) /
        1000,
    ),
  );
  return (
    <div className="session-timer">
      <span>Sessieduur</span>
      <output aria-label="Sessieduur">
        {String(Math.floor(seconds / 3600)).padStart(2, "0")}:
        {String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:
        {String(seconds % 60).padStart(2, "0")}
      </output>
      {workout.endedAt && <small>Afgerond</small>}
    </div>
  );
}
export default function Fitness() {
  const { rows, save, batch, remove, userId } = useStore();
  const [view, setView] = usePreference<
      "workouts" | "routines" | "history" | "progress" | "weight"
    >("fitness-view", "workouts"),
    [editWorkout, setEditWorkout] = useState<string | null>(null),
    [picker, setPicker] = useState<{
      workoutId: string;
      swapId?: string;
    } | null>(null),
    [exerciseEdit, setExerciseEdit] = useState<
      Row<"exercises"> | null | undefined
    >(),
    [routineEdit, setRoutineEdit] = useState<
      Row<"routines"> | null | undefined
    >(),
    [routineItems, setRoutineItems] = useState<Row<"routines">["items"]>([]),
    [historyId, setHistoryId] = useState(""),
    [point, setPoint] = useState<string | null>(null),
    [updateRoutine, setUpdateRoutine] = useState(false);
  const active = rows.workouts.find((w) => !w.endedAt),
    workout = rows.workouts.find((w) => w.id === (editWorkout || active?.id));
  const timerKey = `progressie:timer:${userId}`;
  useEffect(() => {
    const resume = () => {
      setEditWorkout(null);
      setView("workouts");
    };
    window.addEventListener("resume-workout", resume);
    return () => window.removeEventListener("resume-workout", resume);
  }, []);
  function start(routine?: Row<"routines">, repeat?: Row<"workouts">) {
    if (active) {
      setEditWorkout(null);
      return;
    }
    const w: Row<"workouts"> = {
      id: id(),
      name: routine?.name || repeat?.name || "Vrije training",
      startedAt: new Date().toISOString(),
      endedAt: null,
      routineId: routine?.id || null,
    };
    const changes: {
      kind: "workouts" | "workout_exercises" | "sets";
      id: string;
      data: unknown;
    }[] = [{ kind: "workouts", id: w.id, data: w }];
    const items =
      routine?.items ||
      sorted(
        rows.workout_exercises.filter((e) => e.workoutId === repeat?.id),
      ).map((e) => ({
        exerciseId: e.exerciseId,
        sets: rows.sets.filter((s) => s.workoutExerciseId === e.id).length || 1,
      }));
    items.forEach((item, i) => {
      const e = {
        id: id(),
        workoutId: w.id,
        exerciseId: item.exerciseId,
        position: i,
      };
      changes.push({ kind: "workout_exercises", id: e.id, data: e });
      for (let j = 0; j < item.sets; j++) {
        const s = blankSet(e.id, j);
        changes.push({ kind: "sets", id: s.id, data: s });
      }
    });
    batch(changes);
    setUpdateRoutine(false);
    setEditWorkout(null);
    setView("workouts");
  }
  function deleteWorkout(w: Row<"workouts">) {
    const es = rows.workout_exercises.filter((e) => e.workoutId === w.id);
    batch([
      ...rows.sets
        .filter((s) => es.some((e) => e.id === s.workoutExerciseId))
        .map((s) => ({ kind: "sets" as const, id: s.id, data: null })),
      ...es.map((e) => ({
        kind: "workout_exercises" as const,
        id: e.id,
        data: null,
      })),
      { kind: "workouts", id: w.id, data: null },
    ]);
    setEditWorkout(null);
  }
  function removeExercise(e: Row<"workout_exercises">) {
    batch([
      ...rows.sets
        .filter((s) => s.workoutExerciseId === e.id)
        .map((s) => ({ kind: "sets" as const, id: s.id, data: null })),
      { kind: "workout_exercises", id: e.id, data: null },
    ]);
  }
  function addExercise(ex: Row<"exercises">) {
    if (!picker) return;
    if (picker.swapId) {
      const e = rows.workout_exercises.find((e) => e.id === picker.swapId)!;
      batch([
        {
          kind: "workout_exercises",
          id: e.id,
          data: { ...e, exerciseId: ex.id },
        },
        ...rows.sets
          .filter((s) => s.workoutExerciseId === e.id)
          .map((s) => ({
            kind: "sets" as const,
            id: s.id,
            data: { ...blankSet(e.id, s.position), id: s.id },
          })),
      ]);
    } else {
      const e = {
        id: id(),
        workoutId: picker.workoutId,
        exerciseId: ex.id,
        position:
          Math.max(
            -1,
            ...rows.workout_exercises
              .filter((x) => x.workoutId === picker.workoutId)
              .map((x) => x.position),
          ) + 1,
      };
      const s = blankSet(e.id, 0);
      batch([
        { kind: "workout_exercises", id: e.id, data: e },
        { kind: "sets", id: s.id, data: s },
      ]);
    }
    setPicker(null);
  }
  function move<K extends "sets" | "workout_exercises">(
    kind: K,
    list: Row<K>[],
    index: number,
    d: number,
  ) {
    const a = list[index],
      b = list[index + d];
    if (a && b)
      batch([
        { kind, id: a.id, data: { ...a, position: b.position } },
        { kind, id: b.id, data: { ...b, position: a.position } },
      ]);
  }
  function openRoutine(r: Row<"routines"> | null) {
    setRoutineItems(r?.items || []);
    setRoutineEdit(r);
  }
  function fromWorkout(w: Row<"workouts">) {
    return sorted(
      rows.workout_exercises.filter((e) => e.workoutId === w.id),
    ).map((e) => ({
      exerciseId: e.exerciseId,
      sets: Math.max(
        1,
        rows.sets.filter((s) => s.workoutExerciseId === e.id).length,
      ),
    }));
  }
  const historyEx = rows.exercises.find((e) => e.id === historyId);
  const history = historyEx
    ? rows.workouts
        .filter((w) => w.endedAt)
        .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
        .map((w) => {
          const es = rows.workout_exercises.filter(
            (e) => e.workoutId === w.id && e.exerciseId === historyEx.id,
          );
          const sets = es.flatMap((e) =>
            sorted(
              rows.sets.filter((s) => s.workoutExerciseId === e.id && s.done),
            ),
          );
          return {
            w,
            sets,
            value: Math.max(
              0,
              ...sets.map((s) =>
                historyEx.type === "reps"
                  ? s.reps || 0
                  : historyEx.type === "time"
                    ? s.seconds || 0
                    : s.weight || 0,
              ),
            ),
          };
        })
        .filter((p) => p.sets.length)
    : [];
  const metric =
    historyEx?.type === "reps"
      ? "Meeste herhalingen (herhalingen)"
      : historyEx?.type === "time"
        ? "Langste tijd (seconden)"
        : `Hoogste gewicht (kg · ${historyEx ? modes[historyEx.weightMode].toLowerCase() : ""})`;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Fitness</h1>
        </div>
        {!active && (
          <button className="primary" onClick={() => start()}>
            + Training starten
          </button>
        )}
      </header>
      <div className="segmented fitness-tabs">
        {(
          ["workouts", "routines", "history", "progress", "weight"] as const
        ).map((k) => (
          <button key={k} aria-pressed={view === k} onClick={() => setView(k)}>
            {
              {
                workouts: "Trainingen",
                routines: "Workouts",
                progress: "Progressie",
                weight: "Gewicht",
                history: "Geschiedenis",
              }[k]
            }
          </button>
        ))}
      </div>
      {view === "progress" && <Progress />}
      {view === "weight" && <BodyWeight />}
      {view === "workouts" && (
        <>
          {workout ? (
            <>
              <SessionTimer workout={workout} />
              <section className="workout-title">
                <div>
                  <input
                    aria-label="Trainingsnaam"
                    value={workout.name}
                    maxLength={200}
                    onChange={(e) => {
                      if (e.target.value.trim())
                        save("workouts", { ...workout, name: e.target.value });
                    }}
                  />
                  <p>
                    {nlDate(workout.startedAt, {
                      day: "numeric",
                      month: "long",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    ·{" "}
                    {workout.endedAt
                      ? `${Math.max(0, Math.round((Date.parse(workout.endedAt) - Date.parse(workout.startedAt)) / 60000))} min · afgerond`
                      : "Actieve training"}
                  </p>
                </div>
                <Menu>
                  <button
                    onClick={() => {
                      setRoutineItems(fromWorkout(workout));
                      setRoutineEdit(null);
                    }}
                  >
                    Als workout opslaan
                  </button>
                  <Delete
                    label="Training verwijderen"
                    onClick={() => deleteWorkout(workout)}
                  />
                </Menu>
              </section>
              {sorted(
                rows.workout_exercises.filter(
                  (e) => e.workoutId === workout.id,
                ),
              ).map((e, i, list) => {
                const ex = rows.exercises.find((x) => x.id === e.exerciseId)!;
                const sets = sorted(
                  rows.sets.filter((s) => s.workoutExerciseId === e.id),
                );
                const prev = previousSets(rows, ex.id, workout.id);
                return (
                  <section className="panel exercise" key={e.id}>
                    <div className="section-title">
                      <div>
                        <h2>{ex.name}</h2>
                        <p>
                          {typeLabels[ex.type]}
                          {[
                            "weight_reps",
                            "bodyweight",
                            "weight_time",
                          ].includes(ex.type)
                            ? ` · ${modes[ex.weightMode]}`
                            : ""}
                        </p>
                      </div>
                      <Menu>
                        <button
                          onClick={() => {
                            setPicker({ workoutId: workout.id, swapId: e.id });
                          }}
                        >
                          Oefening omwisselen
                        </button>
                        <button onClick={() => setExerciseEdit(ex)}>
                          Oefening bewerken
                        </button>
                        <button
                          disabled={i === 0}
                          onClick={() => move("workout_exercises", list, i, -1)}
                        >
                          Omhoog
                        </button>
                        <button
                          disabled={i === list.length - 1}
                          onClick={() => move("workout_exercises", list, i, 1)}
                        >
                          Omlaag
                        </button>
                        <Delete onClick={() => removeExercise(e)} />
                      </Menu>
                    </div>
                    {sets.map((s, j) => (
                      <SetRow
                        key={`${s.id}:${ex.id}`}
                        set={s}
                        ex={ex}
                        index={j}
                        previous={prev[j]}
                        onMove={(d) => move("sets", sets, j, d)}
                        onRemove={() => remove("sets", s.id)}
                        timerKey={timerKey}
                        next={j === sets.findIndex((s) => !s.done)}
                      />
                    ))}
                    <button
                      className="add-set"
                      onClick={() =>
                        save(
                          "sets",
                          blankSet(
                            e.id,
                            Math.max(-1, ...sets.map((s) => s.position)) + 1,
                          ),
                        )
                      }
                    >
                      + Set toevoegen
                    </button>
                  </section>
                );
              })}
              <button
                className="secondary full"
                onClick={() => {
                  setPicker({ workoutId: workout.id });
                }}
              >
                + Oefening toevoegen
              </button>
              {!workout.endedAt && (
                <>
                  <Timer
                    storageKey={`${timerKey}:rest:${workout.id}`}
                    kind="rest"
                  />
                  {workout.routineId && (
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={updateRoutine}
                        onChange={(e) => setUpdateRoutine(e.target.checked)}
                      />{" "}
                      Ook de routine bijwerken met deze oefeningen en sets
                    </label>
                  )}
                  <button
                    className="primary full"
                    onClick={() => {
                      if (
                        !confirm(
                          "Training afronden? Alleen afgevinkte sets tellen mee.",
                        )
                      )
                        return;
                      const changes: {
                        kind: "workouts" | "routines";
                        id: string;
                        data: unknown;
                      }[] = [
                        {
                          kind: "workouts",
                          id: workout.id,
                          data: {
                            ...workout,
                            endedAt: new Date().toISOString(),
                          },
                        },
                      ];
                      if (updateRoutine && workout.routineId) {
                        const r = rows.routines.find(
                          (r) => r.id === workout.routineId,
                        );
                        if (r)
                          changes.push({
                            kind: "routines",
                            id: r.id,
                            data: { ...r, items: fromWorkout(workout) },
                          });
                      }
                      batch(changes);
                      setEditWorkout(workout.id);
                    }}
                  >
                    Training afronden
                  </button>
                </>
              )}
              {workout.endedAt && (
                <>
                  <p className="banner">
                    {
                      rows.sets.filter(
                        (s) =>
                          s.done &&
                          rows.workout_exercises.some(
                            (e) =>
                              e.id === s.workoutExerciseId &&
                              e.workoutId === workout.id,
                          ),
                      ).length
                    }{" "}
                    afgeronde sets. Correcties worden ook in de geschiedenis
                    verwerkt.
                  </p>
                  <button onClick={() => setEditWorkout(null)}>
                    Terug naar trainingen
                  </button>
                </>
              )}
            </>
          ) : (
            <section className="panel">
              <Empty>Begin met een vrije training of kies een workout.</Empty>
            </section>
          )}
          <h2 className="section-heading">Eerdere trainingen</h2>
          <section className="panel">
            {rows.workouts
              .filter((w) => w.endedAt)
              .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
              .map((w) => (
                <article className="item" key={w.id}>
                  <button
                    className="link grow align-left"
                    onClick={() => {
                      setEditWorkout(w.id);
                      window.scrollTo(0, 0);
                    }}
                  >
                    <strong>{w.name}</strong>
                    <p>
                      {nlDate(w.startedAt)} ·{" "}
                      {Math.round(
                        (Date.parse(w.endedAt!) - Date.parse(w.startedAt)) /
                          60000,
                      )}{" "}
                      min ·{" "}
                      {
                        rows.sets.filter(
                          (s) =>
                            s.done &&
                            rows.workout_exercises.some(
                              (e) =>
                                e.id === s.workoutExerciseId &&
                                e.workoutId === w.id,
                            ),
                        ).length
                      }{" "}
                      sets
                    </p>
                  </button>
                  <Menu>
                    <button
                      disabled={!!active}
                      onClick={() => start(undefined, w)}
                    >
                      Training herhalen
                    </button>
                    <button
                      onClick={() => {
                        setRoutineItems(fromWorkout(w));
                        setRoutineEdit(null);
                      }}
                    >
                      Als workout opslaan
                    </button>
                    <Delete onClick={() => deleteWorkout(w)} />
                  </Menu>
                </article>
              ))}
            {!rows.workouts.some((w) => w.endedAt) && (
              <Empty>Je afgeronde trainingen komen hier.</Empty>
            )}
          </section>
        </>
      )}
      {view === "routines" && (
        <>
          <div className="row">
            <h2>Mijn workouts</h2>
            <button className="secondary" onClick={() => openRoutine(null)}>
              + Workout maken
            </button>
          </div>
          <section className="panel">
            {rows.routines.map((r) => (
              <article className="item" key={r.id}>
                <div className="grow">
                  <strong>{r.name}</strong>
                  <p>
                    {r.items.length} oefeningen ·{" "}
                    {r.items.reduce((n, e) => n + e.sets, 0)} sets
                  </p>
                </div>
                <button disabled={!!active} onClick={() => start(r)}>
                  Start workout
                </button>
                <Menu>
                  <button onClick={() => openRoutine(r)}>Bewerken</button>
                  <button
                    onClick={() =>
                      save("routines", {
                        ...r,
                        id: id(),
                        name: r.name + " (kopie)",
                      })
                    }
                  >
                    Dupliceren
                  </button>
                  <Delete
                    onClick={() =>
                      batch([
                        ...rows.workouts
                          .filter((w) => w.routineId === r.id)
                          .map((w) => ({
                            kind: "workouts" as const,
                            id: w.id,
                            data: { ...w, routineId: null },
                          })),
                        { kind: "routines", id: r.id, data: null },
                      ])
                    }
                  />
                </Menu>
              </article>
            ))}
            {!rows.routines.length && (
              <Empty>Sla je vaste oefeningen en sets op als workout.</Empty>
            )}
          </section>
        </>
      )}
      {view === "history" && (
        <>
          <Field label="Oefening">
            <select
              value={historyId}
              onChange={(e) => {
                setHistoryId(e.target.value);
                setPoint(null);
              }}
            >
              <option value="">Kies een oefening</option>
              {rows.exercises.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </Field>
          {historyEx && (
            <>
              <section className="panel chart">
                <h2>{historyEx.name}</h2>
                <p>{metric}</p>
                {history.length ? (
                  <>
                    <svg
                      viewBox="0 0 600 220"
                      role="img"
                      aria-label={`${metric} per trainingsdag`}
                    >
                      <line
                        x1="30"
                        y1="180"
                        x2="570"
                        y2="180"
                        stroke="var(--line)"
                      />
                      <polyline
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="3"
                        points={history
                          .map(
                            (p, i) =>
                              `${40 + i * (520 / Math.max(1, history.length - 1))},${170 - (p.value / Math.max(1, ...history.map((p) => p.value))) * 140}`,
                          )
                          .join(" ")}
                      />
                      {history.map((p, i) => (
                        <g
                          key={p.w.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`${nlDate(p.w.startedAt)}: ${p.value}. Toon sets`}
                          onClick={() => setPoint(p.w.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setPoint(p.w.id);
                            }
                          }}
                        >
                          <circle
                            cx={
                              40 + i * (520 / Math.max(1, history.length - 1))
                            }
                            cy={
                              170 -
                              (p.value /
                                Math.max(1, ...history.map((p) => p.value))) *
                                140
                            }
                            r="14"
                            fill="var(--canvas)"
                            fillOpacity="0"
                          />
                          <circle
                            cx={
                              40 + i * (520 / Math.max(1, history.length - 1))
                            }
                            cy={
                              170 -
                              (p.value /
                                Math.max(1, ...history.map((p) => p.value))) *
                                140
                            }
                            r="5"
                            fill="var(--accent)"
                          />
                          <title>
                            {nlDate(p.w.startedAt)}: {p.value}
                          </title>
                        </g>
                      ))}
                      <text x="30" y="207">
                        {nlDate(history[0].w.startedAt, {
                          day: "numeric",
                          month: "short",
                        })}
                      </text>
                      <text x="570" y="207" textAnchor="end">
                        {nlDate(history[history.length - 1].w.startedAt, {
                          day: "numeric",
                          month: "short",
                        })}
                      </text>
                    </svg>
                    <p className="muted">
                      Tik op een punt om de sets van die dag te bekijken.
                    </p>
                  </>
                ) : (
                  <Empty>Nog geen afgeronde sets voor deze oefening.</Empty>
                )}
              </section>
              {[...history]
                .reverse()
                .filter((p) => !point || p.w.id === point)
                .map((p) => (
                  <section className="panel" key={p.w.id}>
                    <div className="row">
                      <h2>{nlDate(p.w.startedAt)}</h2>
                      {point && (
                        <button onClick={() => setPoint(null)}>
                          Alle dagen
                        </button>
                      )}
                    </div>
                    {p.sets.map((s, i) => (
                      <p key={s.id}>
                        Set {i + 1} · {performance(s, historyEx)}
                      </p>
                    ))}
                    <button
                      onClick={() => {
                        setEditWorkout(p.w.id);
                        setView("workouts");
                      }}
                    >
                      Training corrigeren
                    </button>
                  </section>
                ))}
            </>
          )}
        </>
      )}
      {picker && (
        <Modal
          title={picker.swapId ? "Oefening omwisselen" : "Oefening toevoegen"}
          onClose={() => setPicker(null)}
        >
          <ExerciseLibrary onChoose={addExercise} />
          <button className="secondary" onClick={() => setExerciseEdit(null)}>
            + Eigen oefening maken
          </button>
        </Modal>
      )}
      {exerciseEdit !== undefined && (
        <Modal
          title={exerciseEdit ? "Oefening bewerken" : "Eigen oefening"}
          onClose={() => setExerciseEdit(undefined)}
        >
          <Form
            onSubmit={(f) => {
              save("exercises", {
                id: exerciseEdit?.id || id(),
                name: text(f, "name"),
                type: text(f, "type") as Row<"exercises">["type"],
                weightMode:
                  text(f, "type") === "bodyweight"
                    ? "extra"
                    : (text(f, "mode") as Row<"exercises">["weightMode"]),
                custom: exerciseEdit?.custom ?? true,
              });
              setExerciseEdit(undefined);
            }}
          >
            <Field label="Naam">
              <input
                name="name"
                required
                autoFocus
                defaultValue={exerciseEdit?.name}
              />
            </Field>
            <Field label="Registratietype">
              <select
                name="type"
                defaultValue={exerciseEdit?.type || "weight_reps"}
                disabled={!!exerciseEdit}
              >
                {exerciseTypes.map((t) => (
                  <option key={t} value={t}>
                    {typeLabels[t]}
                  </option>
                ))}
              </select>
              {exerciseEdit && (
                <input type="hidden" name="type" value={exerciseEdit.type} />
              )}
            </Field>
            <Field label="Betekenis van het gewicht">
              <select
                name="mode"
                defaultValue={exerciseEdit?.weightMode || "total"}
                disabled={!!exerciseEdit}
              >
                {Object.entries(modes).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              {exerciseEdit && (
                <input
                  type="hidden"
                  name="mode"
                  value={exerciseEdit.weightMode}
                />
              )}
            </Field>
            {exerciseEdit && (
              <p className="muted">
                De naam kan wijzigen; ID, type en gewichtseenheid blijven
                behouden voor je geschiedenis. Maak voor een ander type een
                nieuwe oefening.
              </p>
            )}
            <button className="primary">Opslaan</button>
          </Form>
        </Modal>
      )}
      {routineEdit !== undefined && (
        <Modal
          title={routineEdit ? "Workout bewerken" : "Workout maken"}
          onClose={() => setRoutineEdit(undefined)}
        >
          <Form
            onSubmit={(f) => {
              save("routines", {
                id: routineEdit?.id || id(),
                name: text(f, "name"),
                items: routineItems,
              });
              setRoutineEdit(undefined);
            }}
          >
            <Field label="Workoutnaam">
              <input
                name="name"
                required
                autoFocus
                defaultValue={routineEdit?.name}
              />
            </Field>
            {routineItems.map((item, i) => (
              <div className="routine-row" key={i}>
                <select
                  aria-label={`Oefening ${i + 1}`}
                  value={item.exerciseId}
                  onChange={(e) =>
                    setRoutineItems(
                      routineItems.map((r, j) =>
                        i === j ? { ...r, exerciseId: e.target.value } : r,
                      ),
                    )
                  }
                >
                  {rows.exercises
                    .filter((e) => e.id === item.exerciseId)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                </select>
                <label>
                  Sets
                  <input
                    aria-label={`Geplande sets oefening ${i + 1}`}
                    type="number"
                    min="1"
                    max="100"
                    value={item.sets}
                    onChange={(e) =>
                      setRoutineItems(
                        routineItems.map((r, j) =>
                          i === j ? { ...r, sets: Number(e.target.value) } : r,
                        ),
                      )
                    }
                  />
                </label>
                <Menu>
                  <button
                    type="button"
                    disabled={!i}
                    onClick={() => {
                      const a = [...routineItems];
                      [a[i - 1], a[i]] = [a[i], a[i - 1]];
                      setRoutineItems(a);
                    }}
                  >
                    Omhoog
                  </button>
                  <button
                    type="button"
                    disabled={i === routineItems.length - 1}
                    onClick={() => {
                      const a = [...routineItems];
                      [a[i + 1], a[i]] = [a[i], a[i + 1]];
                      setRoutineItems(a);
                    }}
                  >
                    Omlaag
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRoutineItems(routineItems.filter((_, j) => j !== i))
                    }
                  >
                    Verwijderen
                  </button>
                </Menu>
              </div>
            ))}
            <ExerciseLibrary
              onChoose={(ex) =>
                setRoutineItems([
                  ...routineItems,
                  { exerciseId: ex.id, sets: 3 },
                ])
              }
            />
            <button className="primary">Workout opslaan</button>
          </Form>
        </Modal>
      )}
    </>
  );
}
