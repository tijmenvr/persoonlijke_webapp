import { useState } from "react";
import { usePreference } from "./preferences";
import { complete, id, movePeriod, nlDate, periodStart, today } from "./domain";
import type { Period, Row } from "./domain";
import { useStore } from "./store";
import { Delete, Empty, Field, Form, Menu, Modal, text } from "./ui";
const periods = { day: "Dag", week: "Week", month: "Maand", year: "Jaar" };
export default function Goals() {
  const { rows, save, remove } = useStore();
  const [period, setPeriod] = usePreference<Period>("goals-period", "week"),
    [date, setDate] = usePreference("goals-date", today()),
    [edit, setEdit] = useState<Row<"goals"> | null | undefined>();
  const start = periodStart(date, period),
    list = rows.goals.filter((g) => g.period === period && g.date === start);
  const label =
    period === "year"
      ? start.slice(0, 4)
      : period === "month"
        ? nlDate(start, { month: "long", year: "numeric" })
        : period === "week"
          ? `${nlDate(start, { day: "numeric", month: "short" })} – ${nlDate(movePeriod(start, "day", 6))}`
          : nlDate(start);
  function item(g: Row<"goals">) {
    return (
      <article className="item" key={g.id}>
        <button
          className={`check ${complete(g) ? "checked" : ""}`}
          aria-label={
            complete(g) ? `${g.title} heropenen` : `${g.title} afvinken`
          }
          onClick={() =>
            save("goals", {
              ...g,
              ...(g.target
                ? { count: complete(g) ? Math.max(0, g.target - 1) : g.target }
                : { done: !g.done }),
            })
          }
        >
          {complete(g) ? "✓" : ""}
        </button>
        <div className="grow">
          <strong>{g.title}</strong>
          <p>
            {g.target
              ? `${g.count} van ${g.target}`
              : complete(g)
                ? "Afgerond"
                : "Nog te doen"}
          </p>
          {g.target && <progress value={g.count} max={g.target} />}
        </div>
        {g.target && (
          <div className="stepper">
            <button
              aria-label={`${g.title} één minder`}
              disabled={!g.count}
              onClick={() => save("goals", { ...g, count: g.count - 1 })}
            >
              −
            </button>
            <button
              aria-label={`${g.title} één meer`}
              onClick={() => save("goals", { ...g, count: g.count + 1 })}
            >
              +
            </button>
          </div>
        )}
        <Menu>
          <button onClick={() => setEdit(g)}>Bewerken / verplaatsen</button>
          <Delete onClick={() => remove("goals", g.id)} />
        </Menu>
      </article>
    );
  }
  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Kleine stappen, zichtbaar resultaat</p>
          <h1>Doelen</h1>
          <p>Kies wat je aandacht verdient.</p>
        </div>
        <button className="primary" onClick={() => setEdit(null)}>
          + Doel toevoegen
        </button>
      </header>
      <div className="segmented">
        {Object.entries(periods).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={period === k}
            onClick={() => setPeriod(k as Period)}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="period-nav">
        <button
          aria-label="Vorige periode"
          onClick={() => setDate(movePeriod(start, period, -1))}
        >
          ‹
        </button>
        <div>
          <h2>{label}</h2>
          <button className="link" onClick={() => setDate(today())}>
            Huidige {periods[period].toLowerCase()}
          </button>
        </div>
        <button
          aria-label="Volgende periode"
          onClick={() => setDate(movePeriod(start, period, 1))}
        >
          ›
        </button>
      </div>
      <section className="panel">
        <div className="section-title">
          <h2>Hier werk ik aan</h2>
          <span>{list.filter((g) => !complete(g)).length} actief</span>
        </div>
        {list.filter((g) => !complete(g)).map(item)}
        {!list.some((g) => !complete(g)) && (
          <Empty>
            Ruimte voor een nieuwe stap. Voeg een doel voor deze periode toe.
          </Empty>
        )}
        <details className="completed">
          <summary>Afgerond ({list.filter(complete).length})</summary>
          {list.filter(complete).map(item)}
        </details>
      </section>
      <p className="muted">
        Eerdere doelen blijven bewaard. Blader terug om ze te bekijken of te
        verplaatsen.
      </p>
      {edit !== undefined && (
        <Modal
          title={edit ? "Doel bewerken" : "Nieuw doel"}
          onClose={() => setEdit(undefined)}
        >
          <Form
            onSubmit={(f) => {
              const target = Number(text(f, "target")) || null;
              const p = text(f, "period") as Period;
              save("goals", {
                id: edit?.id || id(),
                title: text(f, "title"),
                period: p,
                date: periodStart(text(f, "date"), p),
                target,
                count: edit?.count || 0,
                done: edit?.done || false,
              });
              setEdit(undefined);
            }}
          >
            <Field label="Titel">
              <input
                name="title"
                required
                maxLength={200}
                defaultValue={edit?.title}
                autoFocus
              />
            </Field>
            <Field label="Periode">
              <select name="period" defaultValue={edit?.period || period}>
                {Object.entries(periods).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Datum in de gewenste periode">
              <input
                type="date"
                name="date"
                required
                defaultValue={edit?.date || start}
              />
            </Field>
            <Field label="Streefwaarde (leeg voor afvinken)">
              <input
                type="number"
                name="target"
                min="1"
                max="1000000"
                step="1"
                defaultValue={edit?.target || ""}
              />
            </Field>
            <button className="primary">Opslaan</button>
          </Form>
        </Modal>
      )}
    </>
  );
}
