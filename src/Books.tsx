import { useState } from "react";
import { id, nlDate, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Empty, Field, Form, Menu, Modal, text } from "./ui";
const lists = {
  wish: "Wil ik lezen",
  reading: "Aan het lezen",
  read: "Gelezen",
};
export default function Books() {
  const { rows, save, remove } = useStore();
  const [tab, setTab] = useState<Row<"books">["status"]>("reading"),
    [year, setYear] = useState("all"),
    [edit, setEdit] = useState<Row<"books"> | null | undefined>(),
    [finish, setFinish] = useState<Row<"books"> | null>(null);
  const books = rows.books
    .filter(
      (b) =>
        b.status === tab &&
        (tab !== "read" || year === "all" || b.readDate?.startsWith(year)),
    )
    .sort((a, b) => (b.readDate || "").localeCompare(a.readDate || ""));
  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Een pagina tegelijk</p>
          <h1>Boeken</h1>
          <p>Geef je volgende verhaal een plek.</p>
        </div>
        <button className="primary" onClick={() => setEdit(null)}>
          + Boek toevoegen
        </button>
      </header>
      <div className="segmented">
        {Object.entries(lists).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={tab === k}
            onClick={() => setTab(k as typeof tab)}
          >
            {v} <span>{rows.books.filter((b) => b.status === k).length}</span>
          </button>
        ))}
      </div>
      {tab === "read" && (
        <Field label="Leesjaar">
          <select value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="all">Alle jaren</option>
            {[
              ...new Set(
                rows.books.map((b) => b.readDate?.slice(0, 4)).filter(Boolean),
              ),
            ]
              .sort()
              .reverse()
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
        </Field>
      )}
      <section className="book-grid">
        {books.map((b) => (
          <article className="panel book" key={b.id}>
            <div className="book-spine" aria-hidden="true">
              {b.title.slice(0, 1)}
            </div>
            <div className="grow">
              <div className="row">
                <h2>{b.title}</h2>
                <Menu>
                  <button onClick={() => setEdit(b)}>Bewerken</button>
                  {b.status !== "wish" && (
                    <button
                      onClick={() =>
                        save("books", {
                          ...b,
                          status: b.status === "read" ? "reading" : "wish",
                          readDate: null,
                        })
                      }
                    >
                      Status terugdraaien
                    </button>
                  )}
                  <Delete onClick={() => remove("books", b.id)} />
                </Menu>
              </div>
              {b.author && <p>{b.author}</p>}
              {b.note && <p className="note-preview">{b.note}</p>}
              {b.status === "wish" && (
                <button
                  className="secondary"
                  onClick={() => save("books", { ...b, status: "reading" })}
                >
                  Start met lezen
                </button>
              )}
              {b.status === "reading" && (
                <>
                  <p>
                    {b.pages
                      ? `${b.page} van ${b.pages} pagina’s · ${Math.round((b.page / b.pages) * 100)}%`
                      : `Pagina ${b.page}`}
                  </p>
                  {b.pages && <progress value={b.page} max={b.pages} />}
                  <Form
                    onSubmit={(f) =>
                      save("books", { ...b, page: Number(text(f, "page")) })
                    }
                  >
                    <div className="inline-form">
                      <Field label="Huidige pagina">
                        <input
                          name="page"
                          aria-label={`Huidige pagina ${b.title}`}
                          type="number"
                          min="0"
                          max={b.pages ?? 1000000}
                          step="1"
                          defaultValue={b.page}
                          required
                        />
                      </Field>
                      <button>Opslaan</button>
                    </div>
                  </Form>
                  <button className="link" onClick={() => setFinish(b)}>
                    Markeer als gelezen
                  </button>
                </>
              )}
              {b.status === "read" && (
                <p className="tag">Gelezen op {nlDate(b.readDate!)}</p>
              )}
            </div>
          </article>
        ))}
        {!books.length && <Empty>Deze leeslijst is nog leeg.</Empty>}
      </section>
      {edit !== undefined && (
        <Modal
          title={edit ? "Boek bewerken" : "Nieuw boek"}
          onClose={() => setEdit(undefined)}
        >
          <Form
            onSubmit={(f) => {
              const status = text(f, "status") as typeof tab;
              save("books", {
                id: edit?.id || id(),
                title: text(f, "title"),
                author: text(f, "author"),
                pages: text(f, "pages") ? Number(text(f, "pages")) : null,
                page: edit?.page || 0,
                note: text(f, "note"),
                status,
                readDate: status === "read" ? text(f, "date") : null,
              });
              setEdit(undefined);
            }}
          >
            <Field label="Titel">
              <input
                name="title"
                required
                autoFocus
                defaultValue={edit?.title}
              />
            </Field>
            <Field label="Auteur">
              <input name="author" defaultValue={edit?.author} />
            </Field>
            <Field label="Totaal pagina’s">
              <input
                name="pages"
                type="number"
                min={Math.max(1, edit?.page || 0)}
                max="1000000"
                step="1"
                defaultValue={edit?.pages || ""}
              />
            </Field>
            <Field label="Leeslijst">
              <select name="status" defaultValue={edit?.status || tab}>
                {Object.entries(lists).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Leesdatum (voor gelezen boeken)">
              <input
                name="date"
                type="date"
                required
                defaultValue={edit?.readDate || today()}
              />
            </Field>
            <Field label="Eigen notitie">
              <textarea name="note" defaultValue={edit?.note} />
            </Field>
            <button className="primary">Opslaan</button>
          </Form>
        </Modal>
      )}
      {finish && (
        <Modal title="Boek uitgelezen" onClose={() => setFinish(null)}>
          <Form
            onSubmit={(f) => {
              save("books", {
                ...finish,
                status: "read",
                readDate: text(f, "date"),
                page: finish.page,
              });
              setFinish(null);
              setTab("read");
            }}
          >
            <Field label="Leesdatum">
              <input type="date" name="date" required defaultValue={today()} />
            </Field>
            <button className="primary">Markeer als gelezen</button>
          </Form>
        </Modal>
      )}
    </>
  );
}
