import { useRef, useState } from "react";
import type { Row } from "./domain";
import { nlDate, today } from "./domain";
export const sessionDuration = (w: Row<"workouts">) =>
  Math.max(
    0,
    Math.floor(
      (Date.parse(w.endedAt || new Date().toISOString()) -
        Date.parse(w.startedAt)) /
        1000,
    ),
  );
export function durationLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} min`;
}
export function monthDays(month: string) {
  const first = new Date(month + "-01T12:00:00Z"),
    offset = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(first);
    d.setUTCDate(i - offset + 1);
    return d.toISOString().slice(0, 10);
  });
}
export function shiftMonth(month: string, delta: number) {
  const d = new Date(month + "-01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}
export default function FitnessAgenda({
  workouts,
  onOpen,
  selected,
  setSelected,
}: {
  workouts: Row<"workouts">[];
  onOpen: (w: Row<"workouts">) => void;
  selected: string;
  setSelected: (date: string) => void;
}) {
  const [month, setMonth] = useState(selected.slice(0, 7));
  const gesture = useRef<{ x: number; y: number } | null>(null),
    swiped = useRef(false);
  const move = (delta: number) => setMonth(shiftMonth(month, delta));
  const completed = workouts.filter((w) => w.endedAt),
    byDate = new Map<string, Row<"workouts">[]>();
  for (const w of completed) {
    const date = today(new Date(w.startedAt));
    byDate.set(date, [...(byDate.get(date) || []), w]);
  }
  const list = [...(byDate.get(selected) || [])].sort((a, b) =>
    a.startedAt.localeCompare(b.startedAt),
  );
  return (
    <>
      <section
        className="calendar"
        aria-label="Trainingsagenda"
        onPointerDown={(e) => {
          gesture.current = { x: e.clientX, y: e.clientY };
          swiped.current = false;
        }}
        onPointerCancel={() => {
          gesture.current = null;
        }}
        onPointerUp={(e) => {
          const start = gesture.current;
          gesture.current = null;
          if (!start) return;
          const dx = e.clientX - start.x,
            dy = e.clientY - start.y;
          if (Math.abs(dx) >= 65 && Math.abs(dx) > Math.abs(dy) * 1.8) {
            swiped.current = true;
            move(dx < 0 ? 1 : -1);
          }
        }}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.preventDefault();
            e.stopPropagation();
            swiped.current = false;
          }
        }}
      >
        <div className="calendar-head">
          <button
            className="icon"
            aria-label="Vorige maand"
            onClick={() => move(-1)}
          >
            ‹
          </button>
          <h2 aria-live="polite">
            {nlDate(month + "-01", { month: "long", year: "numeric" })}
          </h2>
          <button
            className="icon"
            aria-label="Volgende maand"
            onClick={() => move(1)}
          >
            ›
          </button>
        </div>
        <button
          className="link calendar-today"
          onClick={() => {
            setMonth(today().slice(0, 7));
            setSelected(today());
          }}
        >
          Vandaag
        </button>
        <div className="calendar-week" aria-hidden="true">
          {["ma", "di", "wo", "do", "vr", "za", "zo"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="calendar-days">
          {monthDays(month).map((date) => (
            <button
              key={date}
              className={`calendar-day ${date.slice(0, 7) !== month ? "other-month" : ""}`}
              aria-label={`${nlDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${byDate.has(date) ? ` · ${byDate.get(date)!.length} trainingen` : ""}`}
              aria-current={date === today() ? "date" : undefined}
              aria-pressed={selected === date}
              onClick={() => setSelected(date)}
            >
              <span>{Number(date.slice(-2))}</span>
              {byDate.has(date) && (
                <span className="training-dot" aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      </section>
      <section
        aria-label="Trainingen op geselecteerde dag"
        className="agenda-sessions"
      >
        <h2>
          {nlDate(selected, { weekday: "long", day: "numeric", month: "long" })}
        </h2>
        {list.length ? (
          list.map((w) => (
            <button
              className="agenda-session"
              key={w.id}
              onClick={() => onOpen(w)}
            >
              <strong>{w.name}</strong>
              <span>
                {nlDate(w.startedAt, { hour: "2-digit", minute: "2-digit" })} ·{" "}
                {durationLabel(sessionDuration(w))}
              </span>
              <span aria-hidden="true">›</span>
            </button>
          ))
        ) : (
          <p className="muted">Geen trainingen</p>
        )}
      </section>
    </>
  );
}
