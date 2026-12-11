import { useEffect, useState } from "react";
import { complete, id, periodStart, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Field, Form, Menu, Modal, text } from "./ui";
export default function Goals() {
  const { rows, save, remove } = useStore();
  const [adding, setAdding] = useState<string | null>(null);
  const [edit, setEdit] = useState<Row<"goals"> | null>(null);
  const [deleted, setDeleted] = useState<Row<"goals"> | null>(null);
  useEffect(() => {
    if (!deleted) return;
    const t = setTimeout(() => setDeleted(null), 7000);
    return () => clearTimeout(t);
  }, [deleted]);
  const group = (g: Row<"goals">) =>
    ["month", "year"].includes(g.period) ? "long" : "short";
  return (
    <>
      <header className="page-head">
        <h1>Taken</h1>
      </header>
      {deleted && (
        <div role="status" className="banner">
          Taak verwijderd{" "}
          <button
            onClick={() => {
              save("goals", deleted);
              setDeleted(null);
            }}
          >
            Ongedaan maken
          </button>
        </div>
      )}
      {(
        [
          ["short", "Taken"],
          ["long", "Langetermijntaken"],
        ] as const
      ).map(([key, label]) => (
        <section className="task-group" key={key} aria-label={label}>
          <div className="row group-head">
            <h2>{label}</h2>
          </div>
          {rows.goals
            .filter((g) => group(g) === key)
            .sort(
              (a, b) =>
                (a.position ?? 0) - (b.position ?? 0) ||
                a.id.localeCompare(b.id),
            )
            .map((g) => (
              <article
                className={`item task-item ${complete(g) ? "task-done" : ""}`}
                key={g.id}
              >
                <button
                  className={`check ${complete(g) ? "checked" : ""}`}
                  aria-label={`${g.title} ${complete(g) ? "heropenen" : "afvinken"}`}
                  onClick={() =>
                    save("goals", {
                      ...g,
                      done: !complete(g),
                      ...(g.target
                        ? {
                            count: complete(g)
                              ? Math.max(0, g.target - 1)
                              : g.target,
                          }
                        : {}),
                    })
                  }
                >
                  {complete(g) ? "✓" : ""}
                </button>
                <button
                  className="link grow align-left task-title"
                  onClick={() => setEdit(g)}
                >
                  {g.title}
                  {g.target && (
                    <small>
                      {g.count} van {g.target}
                    </small>
                  )}
                </button>
                {complete(g) ? (
                  <button
                    className="icon"
                    aria-label="Taak verwijderen"
                    onClick={() => {
                      remove("goals", g.id);
                      setDeleted(g);
                    }}
                  >
                    ×
                  </button>
                ) : (
                  <Menu>
                    <button onClick={() => setEdit(g)}>
                      Bewerken of verplaatsen
                    </button>
                    <button
                      onClick={() => {
                        remove("goals", g.id);
                        setDeleted(g);
                      }}
                    >
                      Taak verwijderen
                    </button>
                  </Menu>
                )}
              </article>
            ))}
          <button className="task-add link" onClick={() => setAdding(key)}>
            {key === "long"
              ? "+ Langetermijntaak toevoegen"
              : "+ Taak toevoegen"}
          </button>
          {adding === key && (
            <Form
              onSubmit={(f) => {
                save("goals", {
                  id: id(),
                  title: text(f, "title"),
                  period: key === "long" ? "month" : "day",
                  date: periodStart(today(), key === "long" ? "month" : "day"),
                  target: null,
                  count: 0,
                  done: false,
                  position:
                    Math.max(0, ...rows.goals.map((g) => g.position ?? 0)) + 1,
                });
                setAdding(null);
              }}
            >
              <div className="inline-form">
                <Field label="Nieuwe taak">
                  <input
                    aria-label="Nieuwe taak"
                    name="title"
                    autoFocus
                    required
                    maxLength={200}
                    enterKeyHint="done"
                  />
                </Field>
                <button>Toevoegen</button>
              </div>
            </Form>
          )}
        </section>
      ))}
      {edit && (
        <Modal title="Taak bewerken" onClose={() => setEdit(null)}>
          <Form
            onSubmit={(f) => {
              const period = text(f, "group") === "long" ? "month" : "day";
              save("goals", {
                ...edit,
                title: text(f, "title"),
                period,
                date: periodStart(edit.date, period),
              });
              setEdit(null);
            }}
          >
            <Field label="Titel">
              <input
                name="title"
                required
                maxLength={200}
                defaultValue={edit.title}
              />
            </Field>
            <Field label="Groep">
              <select name="group" defaultValue={group(edit)}>
                <option value="short">Taken</option>
                <option value="long">Langetermijntaken</option>
              </select>
            </Field>
            {edit.target && (
              <Field label="Teller">
                <input
                  type="number"
                  min={0}
                  value={edit.count}
                  onChange={(e) =>
                    setEdit({ ...edit, count: Number(e.target.value) })
                  }
                />
              </Field>
            )}
            <button className="primary">Opslaan</button>
          </Form>
        </Modal>
      )}
    </>
  );
}
