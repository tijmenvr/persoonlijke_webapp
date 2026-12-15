import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BookCheck, BookOpen, BookX, Bookmark, Upload } from "lucide-react";
import { id, nlDate, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Field, Form, Menu, Modal, text } from "./ui";
import { readBook } from "./files";
type Book = Row<"books">;
type Status = Book["status"];
const lists: Record<Status, string> = {
  reading: "Aan het lezen",
  wish: "Wil ik lezen",
  read: "Gelezen",
  unfinished: "Niet uitgelezen",
};
const icons = {
  reading: BookOpen,
  wish: Bookmark,
  read: BookCheck,
  unfinished: BookX,
};
const pct = (b: Book) =>
  b.pages ? Math.round((b.page / b.pages) * 100) : null;
function Notes({ book }: { book: Book }) {
  const { save } = useStore();
  const [value, setValue] = useState(book.note);
  const latest = useRef(book);
  latest.current = book;
  const area = useRef<HTMLTextAreaElement>(null);
  // Meegroeien met de tekst: geen interne scroll of verspringen.
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(72, el.scrollHeight)}px`;
  }, [value]);
  useEffect(() => {
    if (value === latest.current.note) return;
    const t = setTimeout(
      () => save("books", { ...latest.current, note: value }),
      700,
    );
    return () => clearTimeout(t);
  }, [value]);
  return (
    <textarea
      ref={area}
      rows={2}
      className="book-notes"
      aria-label={`Notities ${book.title}`}
      placeholder="Notities, citaten, gedachten…"
      value={value}
      maxLength={50000}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() =>
        value !== latest.current.note &&
        save("books", { ...latest.current, note: value })
      }
    />
  );
}
export default function Books() {
  const { rows, save, remove } = useStore();
  const [open, setOpen] = useState<string | null>(null),
    [edit, setEdit] = useState<Partial<Book> | undefined>(),
    [reading, setReading] = useState(false),
    [fileError, setFileError] = useState(""),
    [expanded, setExpanded] = useState<Status[]>([]);
  const order: Status[] = ["reading", "wish", "read", "unfinished"];
  const status = (b: Book, s: Status) =>
    save("books", {
      ...b,
      status: s,
      readDate: s === "read" ? b.readDate || today() : null,
      ...(s === "read" && b.pages ? { page: b.pages } : {}),
    });
  return (
    <>
      <header className="page-head">
        <h1>Boeken</h1>
        <button className="primary" onClick={() => setEdit({})}>
          + Boek
        </button>
      </header>
      <div className="count-chips">
        {order.map((s) => {
          const Icon = icons[s];
          return (
            <button
              key={s}
              className={`count-chip ${s}`}
              onClick={() =>
                document
                  .getElementById(`boeken-${s}`)
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              <Icon size={15} />
              <strong>{rows.books.filter((b) => b.status === s).length}</strong>
              <span>{lists[s]}</span>
            </button>
          );
        })}
      </div>
      {order.map((s) => {
        const books = rows.books
          .filter((b) => b.status === s)
          .sort(
            (a, b) =>
              (b.readDate || "").localeCompare(a.readDate || "") ||
              a.title.localeCompare(b.title),
          );
        if (!books.length && s === "unfinished") return null;
        const shown = expanded.includes(s) ? books : books.slice(0, 6);
        return (
          <section
            className="book-group"
            key={s}
            id={`boeken-${s}`}
            aria-label={lists[s]}
          >
            <div className="row group-head">
              <h2>
                {lists[s]} <small>{books.length}</small>
              </h2>
            </div>
            <div className="grouped">
              {!books.length && <p className="grouped-empty">Nog leeg</p>}
              {shown.map((b) => {
                const p = pct(b);
                return (
                  <article
                    key={b.id}
                    className={`book-line ${open === b.id ? "open" : ""}`}
                  >
                    <button
                      className="book-line-main"
                      aria-expanded={open === b.id}
                      onClick={() => setOpen(open === b.id ? null : b.id)}
                    >
                      {b.cover ? (
                        <img className="cover" src={b.cover} alt="" />
                      ) : (
                        <span className="cover cover-blank" aria-hidden="true">
                          {b.title[0]}
                        </span>
                      )}
                      <span className="grow">
                        <strong>{b.title}</strong>
                        <small>
                          {[
                            b.author,
                            s === "read" && b.readDate
                              ? nlDate(b.readDate, {
                                  month: "short",
                                  year: "numeric",
                                })
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        {s === "reading" && p !== null && (
                          <span className="mini-bar" aria-hidden="true">
                            <span style={{ width: `${p}%` }} />
                          </span>
                        )}
                      </span>
                      {(s === "reading" || s === "unfinished") && (
                        <span className="pct">
                          {p !== null ? `${p}%` : `p. ${b.page}`}
                        </span>
                      )}
                    </button>
                    {open === b.id && (
                      <div className="book-detail">
                        <Notes book={b} />
                        {s === "reading" && (
                          <Form
                            onSubmit={(f) =>
                              save("books", {
                                ...b,
                                page: Number(text(f, "page")),
                              })
                            }
                          >
                            <div className="inline-form">
                              <input
                                name="page"
                                aria-label={`Huidige pagina ${b.title}`}
                                type="number"
                                inputMode="numeric"
                                min="0"
                                max={b.pages ?? 1000000}
                                defaultValue={b.page}
                                required
                              />
                              <button
                                className="secondary"
                                aria-label="Pagina bijwerken"
                              >
                                {b.pages
                                  ? `van ${b.pages} · Opslaan`
                                  : "Pagina opslaan"}
                              </button>
                            </div>
                          </Form>
                        )}
                        <div className="chip-row">
                          {s === "wish" && (
                            <button onClick={() => status(b, "reading")}>
                              Start met lezen
                            </button>
                          )}
                          {s === "reading" && (
                            <>
                              <button onClick={() => status(b, "read")}>
                                Uitgelezen
                              </button>
                              <button onClick={() => status(b, "unfinished")}>
                                Niet uitgelezen
                              </button>
                            </>
                          )}
                          {(s === "unfinished" || s === "read") && (
                            <button onClick={() => status(b, "reading")}>
                              Weer lezen
                            </button>
                          )}
                          <Menu>
                            <button onClick={() => setEdit(b)}>
                              Gegevens bewerken
                            </button>
                            <Delete
                              label="Boek verwijderen"
                              onClick={() => remove("books", b.id)}
                            />
                          </Menu>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            {books.length > 6 && (
              <button
                className="link"
                onClick={() =>
                  setExpanded(
                    expanded.includes(s)
                      ? expanded.filter((x) => x !== s)
                      : [...expanded, s],
                  )
                }
              >
                {expanded.includes(s)
                  ? "Toon minder"
                  : `Toon alle ${books.length}`}
              </button>
            )}
          </section>
        );
      })}
      {edit && (
        <Modal
          title={edit.id ? "Boek bewerken" : "Nieuw boek"}
          onClose={() => {
            setEdit(undefined);
            setFileError("");
          }}
        >
          {!edit.id && (
            <label className="upload">
              <Upload size={18} />
              <span>
                {reading ? "Bestand lezen…" : "EPUB of PDF uploaden"}
                <small>
                  Titel, auteur, omslag en pagina’s worden lokaal herkend
                </small>
              </span>
              <input
                type="file"
                aria-label="EPUB of PDF uploaden"
                accept=".epub,.pdf,application/epub+zip,application/pdf"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setReading(true);
                  setFileError("");
                  try {
                    if (file.size > 100 * 1024 * 1024) throw Error("te groot");
                    setEdit({ ...edit, ...(await readBook(file)) });
                  } catch {
                    setFileError(
                      "Dit bestand kon niet worden gelezen. Vul de gegevens hieronder zelf in.",
                    );
                  } finally {
                    setReading(false);
                  }
                }}
              />
            </label>
          )}
          {fileError && <p className="error">{fileError}</p>}
          <Form
            key={`${edit.title}-${edit.author}-${edit.pages}`}
            onSubmit={(f) => {
              const st = text(f, "status") as Status;
              const pages = text(f, "pages") ? Number(text(f, "pages")) : null;
              save("books", {
                id: edit.id || id(),
                title: text(f, "title"),
                author: text(f, "author"),
                pages,
                page: Math.min(edit.page || 0, pages ?? Infinity),
                note: edit.note || "",
                status: st,
                readDate: st === "read" ? text(f, "date") || today() : null,
                ...(edit.cover ? { cover: edit.cover } : {}),
              });
              setEdit(undefined);
            }}
          >
            {edit.cover && (
              <div className="cover-preview">
                <img src={edit.cover} alt="Omslag" />
                <button
                  type="button"
                  className="link"
                  onClick={() => setEdit({ ...edit, cover: undefined })}
                >
                  Omslag verwijderen
                </button>
              </div>
            )}
            <Field label="Titel">
              <input
                name="title"
                required
                maxLength={200}
                defaultValue={edit.title}
              />
            </Field>
            <Field label="Auteur">
              <input name="author" maxLength={200} defaultValue={edit.author} />
            </Field>
            <Field label="Totaal pagina’s">
              <input
                name="pages"
                type="number"
                inputMode="numeric"
                min={Math.max(1, edit.page || 0)}
                max="1000000"
                defaultValue={edit.pages || ""}
              />
            </Field>
            <Field label="Leeslijst">
              <select name="status" defaultValue={edit.status || "reading"}>
                {order.map((k) => (
                  <option key={k} value={k}>
                    {lists[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Leesdatum (bij gelezen)">
              <input
                name="date"
                type="date"
                defaultValue={edit.readDate || today()}
              />
            </Field>
            <button className="primary" disabled={reading}>
              Opslaan
            </button>
          </Form>
        </Modal>
      )}
    </>
  );
}
