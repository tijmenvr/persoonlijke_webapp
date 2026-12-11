import { useState } from "react";
import { decimal, id, nlDate, number, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Field, Form, Modal, text } from "./ui";
export default function BodyWeight() {
  const { rows, save, remove, error } = useStore();
  const [edit, setEdit] = useState<Row<"body_weights"> | null | undefined>(),
    [days, setDays] = useState("28"),
    [showAll, setShowAll] = useState(false),
    [point, setPoint] = useState("");
  const all = [...rows.body_weights].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const cutoff = new Date(today() + "T12:00:00Z");
  cutoff.setUTCDate(
    cutoff.getUTCDate() - (days === "all" ? 28 : Number(days)) + 1,
  );
  const start = cutoff.toISOString().slice(0, 10),
    list = all.filter((w) => days === "all" || w.date >= start),
    last = all.at(-1),
    first = list[0],
    end = list.at(-1);
  const min = Math.min(...list.map((w) => w.kg)) - 0.5,
    max = Math.max(...list.map((w) => w.kg)) + 0.5;
  const x = (date: string) =>
    40 +
    ((Date.parse(date) - Date.parse(days === "all" ? list[0].date : start)) /
      Math.max(
        86400000,
        Date.parse(today()) - Date.parse(days === "all" ? list[0].date : start),
      )) *
      520;
  const y = (kg: number) => 170 - ((kg - min) / (max - min)) * 130;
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
      {showAll && (
        <button
          className="link"
          onClick={() => {
            setShowAll(false);
            setDays("28");
            setPoint("");
          }}
        >
          Terug naar gewichtsoverzicht
        </button>
      )}
      {!showAll && (
        <>
          <p className="latest-weight">
            {last ? `${number(last.kg)} kg` : "Nog geen meting"}
          </p>
          {last && <p>Laatste meting · {nlDate(last.date)}</p>}
          <Field label="Periode">
            <select
              value={days}
              onChange={(e) => {
                setDays(e.target.value);
                if (e.target.value === "all") setShowAll(true);
                setPoint("");
              }}
            >
              <option value="28">Laatste 4 weken</option>
              <option value="90">Laatste 3 maanden</option>
              <option value="all">Alle metingen</option>
            </select>
          </Field>
          {list.length > 0 && (
            <>
              <p>
                Verandering:{" "}
                {number(Math.round((end!.kg - first.kg) * 10) / 10)} kg ·{" "}
                {nlDate(first.date)} – {nlDate(end!.date)}
              </p>
              <svg
                className="weight-chart"
                viewBox="0 0 600 220"
                role="img"
                aria-label="Lichaamsgewicht in kilogram"
              >
                <line x1="40" x2="560" y1="180" y2="180" stroke="var(--line)" />
                {list.map((w) => (
                  <g
                    key={w.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${nlDate(w.date)}: ${number(w.kg)} kg`}
                    onClick={() => setPoint(w.id)}
                    onKeyDown={(e) => {
                      if (["Enter", " "].includes(e.key)) {
                        e.preventDefault();
                        setPoint(w.id);
                      }
                    }}
                  >
                    <circle
                      cx={x(w.date)}
                      cy={y(w.kg)}
                      r="18"
                      fill="transparent"
                    />
                    <circle
                      cx={x(w.date)}
                      cy={y(w.kg)}
                      r="5"
                      fill="var(--accent)"
                    />
                    <title>
                      {w.date}: {w.kg} kg
                    </title>
                  </g>
                ))}
                <text x="40" y="210">
                  {nlDate(first.date)}
                </text>
                <text x="560" y="210" textAnchor="end">
                  {nlDate(end!.date)}
                </text>
              </svg>
              <p className="muted">
                Tik op een meetpunt. Dagen zonder meting blijven leeg.
              </p>
            </>
          )}
          <button
            className="link"
            onClick={() => {
              setDays("all");
              setShowAll(true);
              setPoint("");
            }}
          >
            Alle metingen
          </button>
        </>
      )}
      {point && (
        <p role="status">
          {nlDate(rows.body_weights.find((w) => w.id === point)!.date)} ·{" "}
          {number(rows.body_weights.find((w) => w.id === point)!.kg)} kg
        </p>
      )}
      {showAll && <h2>Alle metingen</h2>}
      <section aria-label="Gewichtsgeschiedenis">
        {all.length === 0 && <p>Nog geen metingen</p>}
        {[...list].reverse().map((w) => (
          <article className="item" key={w.id}>
            <button className="link grow align-left" onClick={() => setEdit(w)}>
              {nlDate(w.date)} · {number(w.kg)} kg
            </button>
            <Delete
              label="Meting verwijderen"
              onClick={() => {
                remove("body_weights", w.id);
                setPoint("");
              }}
            />
          </article>
        ))}
      </section>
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
                throw Error(
                  "Vul een geldig lichaamsgewicht in (bijvoorbeeld 87,5).",
                );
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
              } else save("body_weights", { id: edit?.id || id(), date, kg });
              setEdit(undefined);
              setPoint("");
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
