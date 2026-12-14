import { useEffect, useRef, useState } from "react";
import { decimal, nlDate, number } from "./domain";
import type { Row } from "./domain";
import { activities, blockName, pace } from "./sports";
import { durationLabel, sessionDuration } from "./FitnessAgenda";
import { useStore } from "./store";
import { Field, Menu } from "./ui";
import { Countdown } from "./FitnessStart";
export default function SportSession({
  workout: w,
  onDelete,
  onClose,
}: {
  workout: Row<"workouts">;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { save } = useStore();
  const [now, setNow] = useState(Date.now()),
    [locked, setLocked] = useState(false),
    lock = useRef(false);
  const [distance, setDistance] = useState(
    w.distanceKm == null ? "" : String(w.distanceKm).replace(".", ","),
  );
  useEffect(() => {
    if (w.endedAt) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [w.id, w.endedAt]);
  const seconds = sessionDuration(w),
    current = w.steps?.findIndex((s) => !s.endedAt) ?? -1,
    step = w.steps?.[current];
  const metric = w.activity ? pace(w.activity, seconds, w.distanceKm) : null;
  const invalidDistance =
    distance.trim() !== "" &&
    (!Number.isFinite(decimal(distance)) ||
      (decimal(distance) ?? 0) <= 0 ||
      (decimal(distance) ?? 0) > 1000000);
  function finish() {
    if (lock.current || w.endedAt) return;
    lock.current = true;
    setLocked(true);
    const end = new Date().toISOString();
    try {
      if (w.sport === "hyrox" && step) {
        const steps = w.steps!.map((s, i) =>
          i === current
            ? { ...s, endedAt: end }
            : i === current + 1
              ? { ...s, startedAt: end }
              : s,
        );
        save("workouts", {
          ...w,
          steps,
          endedAt: current === steps.length - 1 ? end : null,
        });
      } else save("workouts", { ...w, endedAt: end });
    } finally {
      setTimeout(() => {
        lock.current = false;
        setLocked(false);
      }, 500);
    }
  }
  return (
    <>
      <div className="row group-head">
        <h2>{w.name}</h2>
        <Menu>
          <button onClick={onDelete}>
            {w.endedAt ? "Training verwijderen" : "Huidige workout verwijderen"}
          </button>
        </Menu>
      </div>
      <div className="session-timer">
        <span>Sessieduur</span>
        <output aria-label="Sessieduur">{durationLabel(seconds)}</output>
        {w.endedAt && <span>Afgerond</span>}
      </div>
      <Countdown workout={w} />
      {w.endedAt && <p className="muted">{nlDate(w.startedAt)}</p>}
      {w.sport === "cardio" ? (
        <section className="session-panel">
          {w.name !== activities[w.activity!] && (
            <p className="muted">{activities[w.activity!]}</p>
          )}
          <Field label="Afstand (km, optioneel)">
            <input
              inputMode="decimal"
              aria-label="Afstand (km, optioneel)"
              value={distance}
              onChange={(e) => {
                setDistance(e.target.value);
                const n = decimal(e.target.value);
                if (n === null || (Number.isFinite(n) && n > 0 && n <= 1000000))
                  save("workouts", { ...w, distanceKm: n });
              }}
            />
          </Field>
          {metric && (
            <p className="performance" aria-label="Tempo">
              {metric}
            </p>
          )}
          {invalidDistance && (
            <p role="alert">
              Vul een afstand groter dan 0 in, of laat het veld leeg.
            </p>
          )}
          {!w.endedAt && (
            <button
              className="primary full"
              disabled={locked || invalidDistance}
              onClick={finish}
            >
              Training afronden
            </button>
          )}
        </section>
      ) : w.endedAt ? (
        <section className="row-list" aria-label="Tussentijden">
          {w.steps?.map((s, i) => (
            <div className="open-row split-result" key={s.id}>
              <span>
                {i + 1}. {blockName(s)}
                <small>
                  {s.actual === null ? "Doel: " : ""}
                  {number(s.actual ?? s.target)}{" "}
                  {s.unit === "reps" ? "herhalingen" : "m"}
                  {s.weight != null ? ` · ${number(s.weight)} kg` : ""}
                </small>
              </span>
              <strong>
                {durationLabel(
                  Math.floor(
                    (Date.parse(s.endedAt!) - Date.parse(s.startedAt!)) / 1000,
                  ),
                )}
              </strong>
            </div>
          ))}
        </section>
      ) : (
        step && (
          <section className="session-panel" key={step.id}>
            {(w.steps?.length ?? 0) > 1 && (
              <p className="eyebrow">
                Onderdeel {current + 1} / {w.steps?.length}
              </p>
            )}
            {w.name !== blockName(step) && <h2>{blockName(step)}</h2>}
            <p className="step-target">
              {number(step.target)} {step.unit === "reps" ? "herhalingen" : "m"}
            </p>
            <output className="step-time" aria-label="Onderdeeltijd">
              {durationLabel(
                Math.max(
                  0,
                  Math.floor((now - Date.parse(step.startedAt!)) / 1000),
                ),
              )}
            </output>
            <div className="two-fields">
              <Field label={step.unit === "m" ? "Afgelegd (m)" : "Herhalingen"}>
                <input
                  inputMode="decimal"
                  defaultValue={step.actual ?? ""}
                  onChange={(e) => {
                    const n = decimal(e.target.value);
                    if (n === null || (Number.isFinite(n) && n >= 0))
                      save("workouts", {
                        ...w,
                        steps: w.steps!.map((s, i) =>
                          i === current ? { ...s, actual: n } : s,
                        ),
                      });
                  }}
                />
              </Field>
              <Field label="Gebruikt gewicht (kg)">
                <input
                  inputMode="decimal"
                  defaultValue={step.weight ?? ""}
                  onChange={(e) => {
                    const n = decimal(e.target.value);
                    if (n === null || (Number.isFinite(n) && n >= 0))
                      save("workouts", {
                        ...w,
                        steps: w.steps!.map((s, i) =>
                          i === current ? { ...s, weight: n } : s,
                        ),
                      });
                  }}
                />
              </Field>
            </div>
            <details>
              <summary>Doel aanpassen</summary>
              <Field
                label={step.unit === "m" ? "Doel (m)" : "Doel (herhalingen)"}
              >
                <input
                  inputMode="decimal"
                  defaultValue={step.target}
                  onChange={(e) => {
                    const n = decimal(e.target.value);
                    if (n && n > 0 && Number.isFinite(n))
                      save("workouts", {
                        ...w,
                        steps: w.steps!.map((s, i) =>
                          i === current ? { ...s, target: n } : s,
                        ),
                      });
                  }}
                />
              </Field>
            </details>
            <button
              className="primary full complete-step"
              disabled={locked}
              onClick={finish}
            >
              Onderdeel afronden
            </button>
          </section>
        )
      )}
      <button className="add-row" onClick={onClose}>
        Terug naar agenda
      </button>
    </>
  );
}
