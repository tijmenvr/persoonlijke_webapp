import { useState } from "react";
import { comparisons, comparisonPeriods, median } from "./fitnessProgress";
import { muscles } from "./library";
import { nlDate, number, performance } from "./domain";
import { useStore } from "./store";
export default function Progress() {
  const { rows } = useStore(),
    data = comparisons(rows),
    p = comparisonPeriods();
  const [open, setOpen] = useState("");
  return (
    <>
      <h2>Progressie</h2>
      <p>
        {nlDate(p.start)} – {nlDate(p.end)} tegenover {nlDate(p.previousStart)}{" "}
        – {nlDate(p.previousEnd)}
      </p>
      <p className="muted">
        Alleen afgevinkte werksets uit afgeronde trainingen. Mediaan per
        oefening; gewicht bij gelijke herhalingen. Dit is een
        prestatie-indicatie.
      </p>
      {[
        ...new Set([...Object.values(muscles), ...data.map((e) => e.group)]),
      ].map((group) => {
        const list = data.filter((d) => d.group === group),
          values = list.flatMap((d) =>
            d.metrics.filter((m) => m.percent !== null).map((m) => m.percent!),
          ),
          value = median(values);
        return (
          <section className="progress-group" key={group}>
            <button
              className="progress-heading"
              aria-expanded={open === group}
              onClick={() => setOpen(open === group ? "" : group)}
            >
              <strong>
                {group} ·{" "}
                {value === null
                  ? "Nog geen vergelijking mogelijk"
                  : `prestatie-indicatie ${value >= 0 ? "+" : ""}${number(Math.round(value * 10) / 10)}%`}
              </strong>
              {value !== null && (
                <small>
                  Gebaseerd op {values.length}{" "}
                  {values.length === 1 ? "oefening" : "oefeningen"}
                </small>
              )}
              {list.length > 0 && <small>Bekijk onderliggende sets</small>}
            </button>
            {open === group &&
              (list.length ? (
                list.map((d) => (
                  <div className="comparison" key={d.ex.id}>
                    <h3>{d.ex.name}</h3>
                    {d.metrics.map((m) => (
                      <div key={m.unit}>
                        <p>
                          {number(m.previous)} → {number(m.latest)} {m.unit}
                          {m.condition && ` · bij ${m.condition}`}
                          {m.percent !== null &&
                            ` · ${m.percent >= 0 ? "+" : ""}${number(Math.round(m.percent * 10) / 10)}%`}
                        </p>
                        <p>
                          {nlDate(m.before.date)}:{" "}
                          {performance(m.before.set, d.ex)}
                          <br />
                          {nlDate(m.after.date)}:{" "}
                          {performance(m.after.set, d.ex)}
                        </p>
                        <small>
                          Sets: {m.before.set.id} / {m.after.set.id}
                        </small>
                        {m.percent !== null && (
                          <p>
                            ({number(m.latest)} − {number(m.previous)}) /{" "}
                            {number(m.previous)} × 100 ={" "}
                            {number(Math.round(m.percent * 10) / 10)}%
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ))
              ) : (
                <p>Nog geen vergelijking mogelijk</p>
              ))}
          </section>
        );
      })}
    </>
  );
}
