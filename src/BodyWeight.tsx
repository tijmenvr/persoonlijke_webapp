import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { decimal, id, nlDate, number, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Field, Form, Modal, text } from "./ui";
export default function BodyWeight() {
  const { rows, save, remove, error } = useStore();
  const [edit, setEdit] = useState<Row<"body_weights"> | null | undefined>(),
    [trend, setTrend] = useState(false),
    [days, setDays] = useState("28"),
    [showAll, setShowAll] = useState(false),
    [point, setPoint] = useState(""),
    [noteEdit, setNoteEdit] = useState(false);
  const all = [...rows.body_weights].sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
    last = all.at(-1);
  const cutoff = new Date(today() + "T12:00:00Z");
  cutoff.setUTCDate(
    cutoff.getUTCDate() - Number(days === "all" ? 28 : days) + 1,
  );
  const list = trend
      ? all.filter(
          (w) => days === "all" || w.date >= cutoff.toISOString().slice(0, 10),
        )
      : all.slice(-12),
    first = list[0],
    end = list.at(-1);
  const min = Math.min(...list.map((w) => w.kg)) - 0.5,
    max = Math.max(...list.map((w) => w.kg)) + 0.5;
  const x = (date: string) =>
    list.length === 1
      ? 180
      : 30 +
        ((Date.parse(date) - Date.parse(first.date)) /
          Math.max(86400000, Date.parse(end!.date) - Date.parse(first.date))) *
          300;
  const y = (kg: number) => 100 - ((kg - min) / (max - min)) * 65;
  const selected = rows.body_weights.find((w) => w.id === point);
  return (
    <>
      {error && (
        <p role="alert">
          Gewichtsmetingen ophalen mislukt. Je lokaal bewaarde metingen blijven
          zichtbaar.{" "}
          <button
            onClick={() => window.dispatchEvent(new Event("progress-sync"))}
          >
            Opnieuw proberen
          </button>
        </p>
      )}
      <div className="row group-head">
        <h2>Lichaamsgewicht</h2>
        <button onClick={() => setEdit(null)}>+ Meting</button>
      </div>
      {showAll ? (
        <>
          <button className="add-row" onClick={() => setShowAll(false)}>
            Terug naar gewichtsoverzicht
          </button>
          <h2>Alle metingen</h2>
          <section className="row-list" aria-label="Gewichtsgeschiedenis">
            {!all.length && <p>Nog geen metingen</p>}
            {[...all].reverse().map((w) => (
              <div className="open-row" key={w.id}>
                <button className="row-main" onClick={() => setEdit(w)}>
                  <span>{nlDate(w.date)}</span>
                  <strong>{number(w.kg)} kg</strong>
                  <ChevronRight size={16} />
                </button>
                <Delete
                  label="Meting verwijderen"
                  onClick={() => remove("body_weights", w.id)}
                />
              </div>
            ))}
          </section>
        </>
      ) : (
        <>
          <p className="latest-weight">
            {last ? `${number(last.kg)} kg` : "Nog geen meting"}
          </p>
          {trend && (
            <section className="trend-controls">
              <Field label="Periode">
                <select value={days} onChange={(e) => setDays(e.target.value)}>
                  <option value="28">Laatste 4 weken</option>
                  <option value="90">Laatste 3 maanden</option>
                  <option value="all">Alle metingen</option>
                </select>
              </Field>
              {list.length > 1 ? (
                <p>
                  Verandering:{" "}
                  {number(Math.round((end!.kg - first.kg) * 10) / 10)} kg
                </p>
              ) : (
                <p>
                  {list.length
                    ? "Nog geen trend beschikbaar"
                    : "Geen metingen in deze periode"}
                </p>
              )}
            </section>
          )}
          {list.length > 0 && (
            <svg
              className="weight-chart compact-chart"
              viewBox="0 0 360 150"
              role="img"
              aria-label="Lichaamsgewicht in kilogram"
            >
              {list.length > 1 && (
                <polyline
                  points={list.map((w) => `${x(w.date)},${y(w.kg)}`).join(" ")}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2"
                />
              )}
              {list.map((w) => (
                <g
                  key={w.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${nlDate(w.date)}: ${number(w.kg)} kg`}
                  onClick={() => {
                    setPoint(w.id);
                    setNoteEdit(false);
                  }}
                  onKeyDown={(e) => {
                    if (["Enter", " "].includes(e.key)) {
                      e.preventDefault();
                      setPoint(w.id);
                      setNoteEdit(false);
                    }
                  }}
                >
                  <circle
                    cx={x(w.date)}
                    cy={y(w.kg)}
                    r="27"
                    fill="transparent"
                  />
                  <circle
                    cx={x(w.date)}
                    cy={y(w.kg)}
                    r="5"
                    fill="var(--accent)"
                  />
                </g>
              ))}
              {list.length === 1 ? (
                <text x="180" y="139" textAnchor="middle">
                  {nlDate(first.date)}
                </text>
              ) : (
                <>
                  <text x="10" y="139">
                    {nlDate(first.date, { day: "numeric", month: "short" })}
                  </text>
                  <text x="350" y="139" textAnchor="end">
                    {nlDate(end!.date, { day: "numeric", month: "short" })}
                  </text>
                </>
              )}
            </svg>
          )}
          <div className="row compact-actions">
            <button aria-pressed={trend} onClick={() => setTrend(!trend)}>
              Trend
            </button>
            <button onClick={() => setShowAll(true)}>Alle metingen</button>
          </div>
        </>
      )}
      {selected && (
        <Modal title="Gewichtsmeting" onClose={() => setPoint("")}>
          <p>
            {nlDate(selected.date)} · <strong>{number(selected.kg)} kg</strong>
          </p>
          {selected.note && !noteEdit && (
            <p className="measurement-note">{selected.note}</p>
          )}
          {noteEdit ? (
            <Form
              onSubmit={(f) => {
                save("body_weights", { ...selected, note: text(f, "note") });
                setNoteEdit(false);
              }}
            >
              <Field label="Notitie">
                <textarea
                  name="note"
                  maxLength={50000}
                  defaultValue={selected.note}
                  autoFocus
                />
              </Field>
              <button className="primary">Notitie opslaan</button>
            </Form>
          ) : (
            <button onClick={() => setNoteEdit(true)}>
              {selected.note ? "Notitie bewerken" : "Notitie toevoegen"}
            </button>
          )}
          {selected.note && (
            <button
              className="danger"
              onClick={() => {
                save("body_weights", { ...selected, note: "" });
                setNoteEdit(false);
              }}
            >
              Notitie wissen
            </button>
          )}
        </Modal>
      )}
      {edit !== undefined && (
        <Modal
          title={edit ? "Meting bewerken" : "Lichaamsgewicht toevoegen"}
          onClose={() => setEdit(undefined)}
        >
          <Form
            onSubmit={(f) => {
              const date = text(f, "date"),
                kg = decimal(text(f, "kg"));
              if (kg === null || !Number.isFinite(kg) || kg <= 0 || kg > 1000)
                throw Error("Vul een geldig lichaamsgewicht in.");
              const existing = rows.body_weights.find(
                (w) => w.date === date && w.id !== edit?.id,
              );
              if (existing) {
                if (
                  !confirm("Er staat al een meting voor deze dag. Bijwerken?")
                )
                  return;
                save("body_weights", { ...existing, kg });
                if (edit) remove("body_weights", edit.id);
              } else
                save("body_weights", {
                  ...edit,
                  id: edit?.id || id(),
                  date,
                  kg,
                });
              setEdit(undefined);
            }}
          >
            <Field label="Datum">
              <input
                type="date"
                name="date"
                required
                max={today()}
                defaultValue={edit?.date || today()}
              />
            </Field>
            <Field label="Lichaamsgewicht (kg)">
              <input
                name="kg"
                inputMode="decimal"
                required
                defaultValue={edit ? String(edit.kg).replace(".", ",") : ""}
              />
            </Field>
            <button className="primary">Opslaan</button>
          </Form>
        </Modal>
      )}
    </>
  );
}
