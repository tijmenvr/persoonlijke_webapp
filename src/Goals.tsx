import { useState } from "react";
import { CalendarDays, CheckCircle2, ListTodo, Mountain } from "lucide-react";
import { Sortable, reorder } from "./Sortable";
import { complete, id, periodStart, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Field, Form, Menu, Modal, text } from "./ui";
export default function Goals() {
  const { rows, save, remove, batch, userId } = useStore();
  const hideKey = `progressie:hide-done:${userId}`;
  const [hideDone, setHideDone] = useState(
    () => localStorage.getItem(hideKey) === "1",
  );
  const [adding, setAdding] = useState<string | null>(null);
  const [edit, setEdit] = useState<Row<"goals"> | null>(null);
  const group = (g: Row<"goals">) =>
    ["month", "year"].includes(g.period) ? "long" : "short";
  // Open taken op gekozen volgorde, afgevinkte taken altijd onderaan.
  const ordered = (key: string) =>
    rows.goals
      .filter((g) => group(g) === key)
      .sort(
        (a, b) =>
          Number(complete(a)) - Number(complete(b)) ||
          (a.position ?? 0) - (b.position ?? 0) ||
          a.id.localeCompare(b.id),
      );
  const open = (key: string) =>
    rows.goals.filter((g) => group(g) === key && !complete(g)).length;
  const done = rows.goals.filter(complete).length;
  const scroll = (key: string) =>
    document
      .getElementById(`groep-${key}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <>
      <header className="page-head">
        <h1>Taken</h1>
      </header>
      <div className="widgets">
        <button className="widget w-blue" onClick={() => scroll("short")}>
          <CalendarDays size={22} />
          <strong>{open("short")}</strong>
          <span>Dagtaken</span>
        </button>
        <button className="widget w-orange" onClick={() => scroll("long")}>
          <Mountain size={22} />
          <strong>{open("long")}</strong>
          <span>Lange termijn</span>
        </button>
        <button
          className="widget w-gray"
          aria-pressed={hideDone}
          onClick={() => {
            setHideDone(!hideDone);
            localStorage.setItem(hideKey, hideDone ? "0" : "1");
          }}
        >
          <CheckCircle2 size={22} />
          <strong>{done}</strong>
          <span>{hideDone ? "Voltooid · verborgen" : "Voltooid"}</span>
        </button>
        <button className="widget w-dark" onClick={() => scroll("short")}>
          <ListTodo size={22} />
          <strong>{rows.goals.length}</strong>
          <span>Alle</span>
        </button>
      </div>
      {(
        [
          ["short", "Dagtaken"],
          ["long", "Langetermijntaken"],
        ] as const
      ).map(([key, label]) => (
        <section
          className="task-group"
          key={key}
          id={`groep-${key}`}
          aria-label={label}
        >
          <div className="row group-head">
            <h2>{label}</h2>
          </div>
          <Sortable
            items={ordered(key).filter((g) => !hideDone || !complete(g))}
            canDrag={(g) => !complete(g)}
            onSwipe={(g) => remove("goals", g.id)}
            onMove={(from, to) => {
              const list = ordered(key).filter(
                (g) => !hideDone || !complete(g),
              );
              const openCount = list.filter((g) => !complete(g)).length;
              const next = reorder(list, from, Math.min(to, openCount - 1));
              batch(
                next.map((g, i) => ({
                  kind: "goals" as const,
                  id: g.id,
                  data: { ...g, position: i + 1 },
                })),
              );
            }}
            render={(g) => (
              <article
                className={`item task-item ${complete(g) ? "task-done" : ""}`}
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
                    onClick={() => remove("goals", g.id)}
                  >
                    ×
                  </button>
                ) : (
                  <Menu>
                    <button onClick={() => setEdit(g)}>
                      Bewerken of verplaatsen
                    </button>
                    <button onClick={() => remove("goals", g.id)}>
                      Taak verwijderen
                    </button>
                  </Menu>
                )}
              </article>
            )}
          />
          <button className="task-add link" onClick={() => setAdding(key)}>
            {key === "long"
              ? "+ Langetermijntaak toevoegen"
              : "+ Dagtaak toevoegen"}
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
                <option value="short">Dagtaken</option>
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
