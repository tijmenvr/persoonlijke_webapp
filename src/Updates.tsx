import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { id } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Field, Form, Modal, text } from "./ui";
export default function Updates() {
  const { rows, save, remove } = useStore(),
    [edit, setEdit] = useState<Row<"ideas"> | null | undefined>();
  const item = (r: Row<"ideas">) => (
    <button className="open-row row-main" key={r.id} onClick={() => setEdit(r)}>
      <span className={r.done ? "completed-title" : ""}>{r.title}</span>
      <ChevronRight size={18} />
    </button>
  );
  return (
    <>
      <header className="page-head">
        <h1>Updates</h1>
        <button className="primary" onClick={() => setEdit(null)}>
          + Idee
        </button>
      </header>
      <section className="row-list" aria-label="Openstaande ideeën">
        {rows.ideas.filter((r) => !r.done).map(item)}
        {!rows.ideas.some((r) => !r.done) && <p>Nog geen openstaande ideeën</p>}
      </section>
      {rows.ideas.some((r) => r.done) && (
        <details className="completed">
          <summary>Afgerond</summary>
          <div className="row-list">
            {rows.ideas.filter((r) => r.done).map(item)}
          </div>
        </details>
      )}
      {edit !== undefined && (
        <Modal
          title={edit ? "Idee" : "Nieuw idee"}
          onClose={() => setEdit(undefined)}
        >
          <Form
            onSubmit={(f) => {
              save("ideas", {
                id: edit?.id || id(),
                title: text(f, "title"),
                details: text(f, "details"),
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
            {edit && (
              <Field label="Details">
                <textarea
                  name="details"
                  maxLength={50000}
                  defaultValue={edit.details}
                />
              </Field>
            )}
            <button className="primary">Opslaan</button>
          </Form>
          {edit && (
            <div className="row wrap">
              <button
                onClick={() => {
                  save("ideas", { ...edit, done: !edit.done });
                  setEdit(undefined);
                }}
              >
                {edit.done ? "Heropenen" : "Als afgerond markeren"}
              </button>
              <Delete
                label="Idee verwijderen"
                onClick={() => {
                  remove("ideas", edit.id);
                  setEdit(undefined);
                }}
              />
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
