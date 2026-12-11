import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { id, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Field, Form, Modal, text } from "./ui";
const lists = {
  wish: "Wil ik lezen",
  reading: "Aan het lezen",
  read: "Gelezen",
};
export default function Books() {
  const { rows, save, remove } = useStore();
  const [tab, setTab] = useState<Row<"books">["status"]>("reading"),
    [expanded, setExpanded] = useState<string[]>([]),
    [edit, setEdit] = useState<Row<"books"> | null | undefined>(),
    [finish, setFinish] = useState<Row<"books"> | null>(null);
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Boeken</h1>
        </div>
        <button className="primary" onClick={() => setEdit(null)}>
          + Boek toevoegen
        </button>
      </header>
      <div className="book-groups">
        {(["reading", "wish", "read"] as const).map((status) => {
          const books = rows.books
            .filter((b) => b.status === status)
            .sort((a, b) => (b.readDate || "").localeCompare(a.readDate || ""));
          return (
            <section
              className="book-group"
              key={status}
              aria-label={lists[status]}
            >
              <div className="row group-head">
                <h2>
                  {lists[status]} <small>{books.length}</small>
                </h2>
                <button
                  className="icon"
                  aria-label={lists[status] + " boek toevoegen"}
                  onClick={() => {
                    setTab(status);
                    setEdit(null);
                  }}
                >
                  +
                </button>
              </div>
              {(expanded.includes(status) ? books : books.slice(0, 4)).map(
                (b) =>
                  b.status === "read" ? (
                    <button
                      className="open-row row-main read-book"
                      key={b.id}
                      onClick={() => setEdit(b)}
                    >
                      <span>{b.title}</span>
                      <ChevronRight size={18} />
                    </button>
                  ) : (
                    <article className="book book-row" key={b.id}>
                      <div className="grow">
                        <button className="row-main" onClick={() => setEdit(b)}>
                          <span>
                            <strong>{b.title}</strong>
                            {b.author && <small>{b.author}</small>}
                          </span>
                          <ChevronRight size={18} />
                        </button>
                        {b.status === "wish" && (
                          <button
                            className="secondary"
                            onClick={() =>
                              save("books", { ...b, status: "reading" })
                            }
                          >
                            Start met lezen
                          </button>
                        )}
                        {b.status === "reading" && (
                          <>
                            <p className="book-progress">
                              {b.pages
                                ? `${b.page} van ${b.pages} pagina’s · ${Math.round((b.page / b.pages) * 100)}%`
                                : `Pagina ${b.page}`}
                            </p>
                            {b.pages && (
                              <progress value={b.page} max={b.pages} />
                            )}
                            <Form
                              onSubmit={(f) =>
                                save("books", {
                                  ...b,
                                  page: Number(text(f, "page")),
                                })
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
                                <button className="secondary">
                                  Pagina bijwerken
                                </button>
                              </div>
                            </Form>
                            <button
                              className="link"
                              onClick={() => setFinish(b)}
                            >
                              Markeer als gelezen
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  ),
              )}
              {books.length > 4 && (
                <button
                  className="link"
                  onClick={() =>
                    setExpanded(
                      expanded.includes(status)
                        ? expanded.filter((s) => s !== status)
                        : [...expanded, status],
                    )
                  }
                >
                  {expanded.includes(status)
                    ? "Toon minder boeken"
                    : "Toon alle boeken"}
                </button>
              )}
            </section>
          );
        })}
      </div>
      {edit !== undefined && (
        <Modal
          title={edit ? edit.title : "Nieuw boek"}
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
          {edit && (
            <div className="row wrap">
              <button
                onClick={() => {
                  save("books", {
                    ...edit,
                    status: edit.status === "read" ? "reading" : "wish",
                    readDate: null,
                  });
                  setEdit(undefined);
                }}
              >
                Status terugdraaien
              </button>
              <Delete
                onClick={() => {
                  remove("books", edit.id);
                  setEdit(undefined);
                }}
              />
            </div>
          )}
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
