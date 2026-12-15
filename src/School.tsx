import { useRef, useState } from "react";
import type { CSSProperties } from "react";
import { id, nlDate, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Empty, Field, Form, Menu, Modal, text } from "./ui";
const subjectColors = ["blue", "green", "purple", "pink", "yellow", "red", "gray"] as const;
const colorNames: Record<string, string> = { blue: "Blauw", green: "Groen", purple: "Paars", pink: "Roze", yellow: "Geel", red: "Rood", gray: "Grijs" };
const isHex = (c?: string) => !!c && c.startsWith("#");
/** Vaste kleuren via het thema; eigen kleuren (hex) direct als accent. */
const colorProps = (c?: string) =>
  isHex(c) ? { "data-color": "custom", style: { "--sc": c } as CSSProperties } : { "data-color": c };
const accentHex = () =>
  getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "";
type Editor = {
  kind: "subjects" | "tasks" | "deadlines" | "notes";
  row?: Row<"subjects"> | Row<"tasks"> | Row<"deadlines"> | Row<"notes">;
};
export default function School() {
  const { rows, save, batch } = useStore();
  const [subjectId, setSubjectId] = useState<string | null>(null),
    [tab, setTab] = useState<"tasks" | "deadlines" | "notes">("tasks"),
    [editor, setEditor] = useState<Editor | null>(null);
  const taskInput = useRef<HTMLInputElement>(null);
  const subject = rows.subjects.find((s) => s.id === subjectId);
  const deadlines = rows.deadlines
    .filter(
      (d) =>
        !d.done &&
        rows.subjects.some((s) => s.id === d.subjectId && !s.archived),
    )
    .sort((a, b) =>
      (a.date + (a.time || "23:59")).localeCompare(
        b.date + (b.time || "23:59"),
      ),
    );
  function removeDeadline(d: Row<"deadlines">) {
    batch([
      ...rows.tasks
        .filter((t) => t.deadlineId === d.id)
        .map((t) => ({
          kind: "tasks" as const,
          id: t.id,
          data: { ...t, deadlineId: null },
        })),
      { kind: "deadlines", id: d.id, data: null },
    ]);
  }
  const deadlineItem = (d: Row<"deadlines">) => {
    const localTime = new Intl.DateTimeFormat("nl-NL", {
      timeZone: "Europe/Amsterdam",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date());
    const overdue =
      !d.done &&
      (d.date < today() ||
        (d.date === today() && d.time !== null && d.time < localTime));
    return (
      <article
        className={`item deadline-item ${overdue ? "overdue" : ""}`}
        key={d.id}
      >
        <div className="deadline-date">
          <time dateTime={d.date}>
            {nlDate(d.date, { day: "2-digit", month: "short" })}
          </time>
          <span>{d.date.slice(0, 4)}</span>
          <span>{d.time || "Hele dag"}</span>
        </div>
        <div className="grow">
          <strong>{d.title}</strong>
          <p>{rows.subjects.find((s) => s.id === d.subjectId)?.name}</p>
          <p className="deadline-state">
            {d.done ? "Ingeleverd" : overdue ? "Verlopen" : "Open"}
          </p>
        </div>
        <button
          className={`check ${d.done ? "checked" : ""}`}
          aria-label={d.done ? "Deadline heropenen" : "Als ingeleverd markeren"}
          onClick={() => save("deadlines", { ...d, done: !d.done })}
        >
          {d.done ? "✓" : ""}
        </button>
        <Menu>
          <button onClick={() => setEditor({ kind: "deadlines", row: d })}>
            Bewerken
          </button>
          <Delete onClick={() => removeDeadline(d)} />
        </Menu>
      </article>
    );
  };
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{subject?.name || "School"}</h1>
        </div>
        <button
          className={subject && tab === "tasks" ? "secondary" : "primary"}
          onClick={() => setEditor({ kind: subject ? tab : "subjects" })}
        >
          +{" "}
          {subject
            ? { tasks: "Taak", deadlines: "Deadline", notes: "Notitie" }[tab]
            : "Vak"}{" "}
          toevoegen
        </button>
      </header>
      {!subject ? (
        <>
          <section className="panel school-list">
            <div className="section-title">
              <h2>Openstaande deadlines</h2>
              <span>{deadlines.length}</span>
            </div>
            {deadlines.map(deadlineItem)}
            {!deadlines.length && <Empty>Geen openstaande deadlines.</Empty>}
          </section>
          <h2 className="section-heading">Mijn vakken</h2>
          <div className="subject-grid">
            {rows.subjects
              .filter((s) => !s.archived)
              .map((s) => {
                const open = rows.tasks.filter((t) => t.subjectId === s.id && !t.done);
                const next = deadlines.find((d) => d.subjectId === s.id);
                const notes = rows.notes.filter((n) => n.subjectId === s.id);
                return (
                  <section
                    className="subject-card"
                    key={s.id}
                    {...colorProps(s.color)}
                  >
                    <button
                      className="subject-head"
                      aria-label={`${s.name}, ${open.length} open taken`}
                      onClick={() => setSubjectId(s.id)}
                    >
                      <span className="subject-icon" aria-hidden="true">{s.name.slice(0, 1).toUpperCase()}</span>
                      <strong className="grow">{s.name}</strong>
                      <span className="subject-count">{open.length}</span>
                    </button>
                    {next && (
                      <p className="subject-next">
                        <span>{next.title}</span>
                        <time dateTime={next.date}>{nlDate(next.date, { day: "numeric", month: "short" })}{next.time ? ` · ${next.time}` : ""}</time>
                      </p>
                    )}
                    {open.length > 0 && (
                      <ul className="subject-tasks">
                        {open.slice(0, 5).map((t) => (
                          <li key={t.id}>
                            <button
                              className="check"
                              aria-label={`${t.title} afvinken`}
                              onClick={() => save("tasks", { ...t, done: true })}
                            />
                            <span>{t.title}</span>
                          </li>
                        ))}
                        {open.length > 5 && (
                          <li className="muted">
                            <button className="link" onClick={() => setSubjectId(s.id)}>+{open.length - 5} meer</button>
                          </li>
                        )}
                      </ul>
                    )}
                    {notes.length > 0 && (
                      <details className="subject-notes">
                        <summary>Notities <small>{notes.length}</small></summary>
                        {notes
                          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                          .slice(0, 3)
                          .map((n) => (
                            <p key={n.id}>
                              {n.title && <strong>{n.title} </strong>}
                              {n.text.length > 220 ? n.text.slice(0, 220) + "…" : n.text}
                            </p>
                          ))}
                      </details>
                    )}
                  </section>
                );
              })}
          </div>
          {!rows.subjects.some((s) => !s.archived) && (
            <Empty>Voeg je eerste vak toe om te beginnen.</Empty>
          )}
          <details className="completed">
            <summary>Gearchiveerde vakken</summary>
            {rows.subjects
              .filter((s) => s.archived)
              .map((s) => (
                <div className="item" key={s.id}>
                  <button
                    className="link grow"
                    onClick={() => setSubjectId(s.id)}
                  >
                    {s.name}
                  </button>
                  <button
                    onClick={() => save("subjects", { ...s, archived: false })}
                  >
                    Terugzetten
                  </button>
                </div>
              ))}
          </details>
        </>
      ) : (
        <>
          <div className="row">
            <button onClick={() => setSubjectId(null)}>Alle vakken</button>
            <Menu>
              <button
                onClick={() => setEditor({ kind: "subjects", row: subject })}
              >
                Vak bewerken
              </button>
              <button
                onClick={() => {
                  save("subjects", { ...subject, archived: !subject.archived });
                  setSubjectId(null);
                }}
              >
                {subject.archived ? "Terugzetten" : "Vak archiveren"}
              </button>
            </Menu>
          </div>
          {subject.archived && (
            <p className="banner">
              Dit vak is gearchiveerd. Alle gegevens blijven bewaard.
            </p>
          )}
          <div className="segmented">
            {(["tasks", "deadlines", "notes"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => setTab(k)}
              >
                {
                  { tasks: "Taken", deadlines: "Deadlines", notes: "Notities" }[
                    k
                  ]
                }
              </button>
            ))}
          </div>
          <section className="panel subject-detail" {...colorProps(subject.color)}>
            {tab === "tasks" && (
              <>
                <Form
                  onSubmit={(f) => {
                    save("tasks", {
                      id: id(),
                      subjectId: subject.id,
                      title: text(f, "title"),
                      done: false,
                      deadlineId: null,
                    });
                    taskInput.current!.value = "";
                    taskInput.current!.focus();
                  }}
                >
                  <div className="inline-form">
                    <Field label="Snel een taak toevoegen">
                      <input
                        ref={taskInput}
                        name="title"
                        required
                        maxLength={200}
                      />
                    </Field>
                    <button className="primary">Toevoegen</button>
                  </div>
                </Form>
                {[...rows.tasks]
                  .filter((t) => t.subjectId === subject.id)
                  .sort((a, b) => Number(a.done) - Number(b.done))
                  .map((t) => (
                    <article className="item" key={t.id}>
                      <button
                        className={`check ${t.done ? "checked" : ""}`}
                        aria-label={
                          t.done
                            ? `${t.title} heropenen`
                            : `${t.title} afvinken`
                        }
                        onClick={() => save("tasks", { ...t, done: !t.done })}
                      >
                        {t.done ? "✓" : ""}
                      </button>
                      <div className="grow">
                        <strong className={t.done ? "strike" : ""}>
                          {t.title}
                        </strong>
                        {t.deadlineId && (
                          <p>
                            {
                              rows.deadlines.find((d) => d.id === t.deadlineId)
                                ?.title
                            }
                          </p>
                        )}
                      </div>
                      <Menu>
                        <button
                          onClick={() => setEditor({ kind: "tasks", row: t })}
                        >
                          Bewerken / koppelen
                        </button>
                        <Delete
                          onClick={() =>
                            batch([{ kind: "tasks", id: t.id, data: null }])
                          }
                        />
                      </Menu>
                    </article>
                  ))}
              </>
            )}
            {tab === "deadlines" &&
              rows.deadlines
                .filter((d) => d.subjectId === subject.id)
                .sort(
                  (a, b) =>
                    Number(a.done) - Number(b.done) ||
                    a.date.localeCompare(b.date),
                )
                .map(deadlineItem)}
            {tab === "notes" &&
              rows.notes
                .filter((n) => n.subjectId === subject.id)
                .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                .map((n) => (
                  <article className="note" key={n.id}>
                    <div className="row">
                      <h2>{n.title || "Notitie"}</h2>
                      <Menu>
                        <button
                          onClick={() => setEditor({ kind: "notes", row: n })}
                        >
                          Aanvullen / bewerken
                        </button>
                        <Delete
                          onClick={() =>
                            batch([{ kind: "notes", id: n.id, data: null }])
                          }
                        />
                      </Menu>
                    </div>
                    <p className="note-text">{n.text}</p>
                    <small>
                      Bijgewerkt{" "}
                      {nlDate(n.updatedAt, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </small>
                  </article>
                ))}
            {tab !== "tasks" &&
              !rows[tab].some((r) => r.subjectId === subject.id) && (
                <Empty>
                  Nog geen {tab === "notes" ? "notities" : "deadlines"} voor dit
                  vak.
                </Empty>
              )}
          </section>
        </>
      )}
      {editor && (
        <Modal
          title={`${editor.row ? "Bewerken" : "Toevoegen"} · ${{ subjects: "vak", tasks: "taak", deadlines: "deadline", notes: "notitie" }[editor.kind]}`}
          onClose={() => setEditor(null)}
        >
          <Form
            onSubmit={(f) => {
              const key = editor.row?.id || id(),
                title = text(f, "title");
              if (editor.kind === "subjects")
                save("subjects", {
                  id: key,
                  name: title,
                  archived: (editor.row as Row<"subjects">)?.archived || false,
                  ...(text(f, "color") ? { color: text(f, "color") === "custom" ? text(f, "customColor").toLowerCase() : text(f, "color") } : {}),
                });
              if (editor.kind === "tasks")
                save("tasks", {
                  id: key,
                  subjectId: subject!.id,
                  title,
                  done: (editor.row as Row<"tasks">)?.done || false,
                  deadlineId: text(f, "deadlineId") || null,
                });
              if (editor.kind === "deadlines")
                save("deadlines", {
                  id: key,
                  subjectId:
                    (editor.row as Row<"deadlines">)?.subjectId || subject!.id,
                  title,
                  date: text(f, "date"),
                  time: text(f, "time") || null,
                  done: (editor.row as Row<"deadlines">)?.done || false,
                });
              if (editor.kind === "notes")
                save("notes", {
                  id: key,
                  subjectId: subject!.id,
                  title,
                  text: text(f, "body"),
                  updatedAt: new Date().toISOString(),
                });
              setEditor(null);
            }}
          >
            <Field
              label={
                editor.kind === "subjects"
                  ? "Vaknaam"
                  : editor.kind === "notes"
                    ? "Titel (optioneel)"
                    : "Titel"
              }
            >
              <input
                autoFocus
                name="title"
                required={editor.kind !== "notes"}
                maxLength={200}
                defaultValue={
                  editor.kind === "subjects"
                    ? (editor.row as Row<"subjects">)?.name
                    : (editor.row as Row<"tasks">)?.title
                }
              />
            </Field>
            {editor.kind === "subjects" && (
              <fieldset className="swatches">
                <legend>Kleur</legend>
                {(["", ...subjectColors] as const).map((c) => (
                  <label key={c || "std"} data-color={c || undefined} title={c ? colorNames[c] : "Standaard"}>
                    <input
                      type="radio"
                      name="color"
                      value={c}
                      aria-label={c ? colorNames[c] : "Standaardkleur"}
                      defaultChecked={((editor.row as Row<"subjects">)?.color || "") === c}
                    />
                  </label>
                ))}
                <label
                  className="swatch-custom"
                  title="Eigen kleur"
                  style={isHex((editor.row as Row<"subjects">)?.color) ? ({ "--sc": (editor.row as Row<"subjects">)!.color } as CSSProperties) : undefined}
                >
                  <input
                    type="radio"
                    name="color"
                    value="custom"
                    aria-label="Eigen kleur"
                    defaultChecked={isHex((editor.row as Row<"subjects">)?.color)}
                  />
                  <input
                    type="color"
                    name="customColor"
                    aria-label="Kies eigen kleur"
                    defaultValue={isHex((editor.row as Row<"subjects">)?.color) ? (editor.row as Row<"subjects">)!.color : accentHex()}
                    onInput={(e) => {
                      const label = e.currentTarget.parentElement!;
                      label.style.setProperty("--sc", e.currentTarget.value);
                      (label.querySelector("input[type=radio]") as HTMLInputElement).checked = true;
                    }}
                  />
                </label>
              </fieldset>
            )}
            {editor.kind === "deadlines" && (
              <>
                <Field label="Datum">
                  <input
                    type="date"
                    name="date"
                    required
                    defaultValue={
                      (editor.row as Row<"deadlines">)?.date || today()
                    }
                  />
                </Field>
                <Field label="Tijdstip (optioneel)">
                  <input
                    type="time"
                    name="time"
                    defaultValue={(editor.row as Row<"deadlines">)?.time || ""}
                  />
                </Field>
              </>
            )}
            {editor.kind === "tasks" && (
              <Field label="Koppelen aan deadline (optioneel)">
                <select
                  name="deadlineId"
                  defaultValue={(editor.row as Row<"tasks">)?.deadlineId || ""}
                >
                  <option value="">Geen koppeling</option>
                  {rows.deadlines
                    .filter((d) => d.subjectId === subjectId)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                </select>
              </Field>
            )}
            {editor.kind === "notes" && (
              <Field label="Notitie">
                <textarea
                  name="body"
                  required
                  defaultValue={(editor.row as Row<"notes">)?.text}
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
