import { useEffect, useState } from "react";
import { Hourglass, PenLine, Play, Timer } from "lucide-react";
import { decimal, sportOf, today } from "./domain";
import type { Row } from "./domain";
import { Field, Modal } from "./ui";
export type Times = { start: string; end: string; distanceKm?: number | null };
type Mode = "stopwatch" | "countdown" | "manual";
export const countdownKey = (workoutId: string) =>
  `progressie:countdown:${workoutId}`;
// Verdeelt de totale tijd gelijk over de onderdelen zodat de tussentijden een
// geldige, aaneengesloten reeks blijven.
export function finishAt(w: Row<"workouts">, t: Times): Row<"workouts"> {
  const start = Date.parse(t.start),
    end = Date.parse(t.end);
  const steps = w.steps?.map((s, i, all) => {
    const at = (k: number) =>
      new Date(
        k === all.length ? end : start + Math.round(((end - start) * k) / all.length),
      ).toISOString();
    return { ...s, startedAt: at(i), endedAt: at(i + 1), actual: s.target };
  });
  return {
    ...w,
    startedAt: new Date(start).toISOString(),
    endedAt: new Date(end).toISOString(),
    ...(steps ? { steps } : {}),
    ...(w.sport === "cardio" ? { distanceKm: t.distanceKm ?? null } : {}),
  };
}
export function StartSheet({
  routine,
  initial = "stopwatch",
  onClose,
  onStart,
}: {
  routine: Row<"routines">;
  initial?: Mode;
  onClose: () => void;
  onStart: (times?: Times, countdownSeconds?: number) => void;
}) {
  const [mode, setMode] = useState<Mode>(initial),
    [minutes, setMinutes] = useState("30"),
    [date, setDate] = useState(today()),
    [time, setTime] = useState(() =>
      new Date(Date.now() - 3600000).toTimeString().slice(0, 5),
    ),
    [duration, setDuration] = useState("45"),
    [distance, setDistance] = useState(""),
    [error, setError] = useState("");
  const cardio = sportOf(routine) === "cardio";
  function go() {
    setError("");
    if (mode === "stopwatch") return onStart();
    if (mode === "countdown") {
      const m = decimal(minutes);
      if (!m || m <= 0 || m > 1440) return setError("Kies 1 tot 1440 minuten.");
      return onStart(undefined, Math.round(m * 60));
    }
    const m = decimal(duration),
      km = decimal(distance);
    const start = new Date(`${date}T${time}:00`);
    if (!m || m <= 0 || m > 1440 || isNaN(start.getTime()))
      return setError("Vul een geldige datum, begintijd en duur in.");
    if (km !== null && (!Number.isFinite(km) || km <= 0))
      return setError("Afstand moet groter dan 0 zijn.");
    const end = new Date(start.getTime() + m * 60000);
    if (end.getTime() > Date.now() + 60000)
      return setError("Een training achteraf moet in het verleden liggen.");
    onStart({ start: start.toISOString(), end: end.toISOString(), distanceKm: km });
  }
  return (
    <Modal title={routine.name || "Training"} onClose={onClose}>
      <div className="mode-pick" role="radiogroup" aria-label="Tijdregistratie">
        {(
          [
            ["stopwatch", "Stopwatch", Timer],
            ["countdown", "Afteltimer", Hourglass],
            ["manual", "Achteraf", PenLine],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            role="radio"
            aria-checked={mode === k}
            onClick={() => setMode(k)}
          >
            <Icon size={20} />
            {label}
          </button>
        ))}
      </div>
      {mode === "stopwatch" && (
        <p className="muted">De tijd loopt vanaf nu op. Rond af wanneer je klaar bent.</p>
      )}
      {mode === "countdown" && (
        <Field label="Minuten">
          <input
            inputMode="decimal"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </Field>
      )}
      {mode === "manual" && (
        <div className="form-grid">
          <Field label="Datum">
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Begintijd">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
          <Field label="Duur (minuten)">
            <input inputMode="decimal" value={duration} onChange={(e) => setDuration(e.target.value)} />
          </Field>
          {cardio && (
            <Field label="Afstand (km)">
              <input inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} />
            </Field>
          )}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary full start-big" onClick={go}>
        <Play size={18} /> {mode === "manual" ? "Training opslaan" : "Start"}
      </button>
    </Modal>
  );
}
// Toont resterende tijd van een afteltimer; trilt eenmalig bij nul.
export function Countdown({ workout }: { workout: Row<"workouts"> }) {
  const raw = localStorage.getItem(countdownKey(workout.id));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!raw || workout.endedAt) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [raw, workout.endedAt]);
  const left = raw ? Math.ceil((Number(raw) - now) / 1000) : null;
  useEffect(() => {
    if (left === 0) navigator.vibrate?.([200, 100, 200]);
  }, [left === 0]);
  if (left === null || workout.endedAt) return null;
  const s = Math.max(0, left);
  return (
    <div className={`countdown ${s === 0 ? "done" : ""}`} role="timer">
      <span>{s === 0 ? "Tijd om!" : "Afteltimer"}</span>
      <output>
        {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
      </output>
    </div>
  );
}
