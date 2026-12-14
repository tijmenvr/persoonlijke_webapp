import { useState } from "react";
import { CheckCircle2, CalendarCheck, Heart, ImagePlus, MapPin, Wallet } from "lucide-react";
import { decimal, id, nlDate, number } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Field, Menu, Modal } from "./ui";
import { Sortable } from "./Sortable";
import { shrinkImage } from "./files";
import WorldMap, { countryCodes } from "./WorldMap";
type Place = Row<"destinations">;
type Status = Place["status"];
const labels: Record<Status, string> = {
  wish: "Wil ik bezoeken",
  planned: "Gepland",
  visited: "Bezocht",
};
const eur = (n: number) => `€ ${number(n)}`;
export default function Bucketlist() {
  const { rows, save, remove } = useStore();
  const places = rows.destinations;
  const [filter, setFilter] = useState<Status | null>(null),
    [open, setOpen] = useState<string | null>(null),
    [edit, setEdit] = useState<Partial<Place> | null>(null),
    [pick, setPick] = useState<string | null>(null);
  const shown = places
    .filter((p) => !filter || p.status === filter)
    .sort(
      (a, b) =>
        ["planned", "wish", "visited"].indexOf(a.status) - ["planned", "wish", "visited"].indexOf(b.status) ||
        (a.date || "9").localeCompare(b.date || "9") ||
        a.country.localeCompare(b.country),
    );
  const budget = places.filter((p) => p.status !== "visited").reduce((n, p) => n + (p.budget || 0), 0);
  return (
    <>
      <header className="page-head">
        <h1>Bucketlist</h1>
        <button className="primary" onClick={() => setEdit({ status: "wish" })}>
          + Bestemming
        </button>
      </header>
      <div className="widgets">
        {(
          [
            ["wish", Heart, "w-blue"],
            ["planned", CalendarCheck, "w-orange"],
            ["visited", CheckCircle2, "w-gray"],
          ] as const
        ).map(([s, Icon, c]) => (
          <button key={s} className={`widget ${c}`} aria-pressed={filter === s} onClick={() => setFilter(filter === s ? null : s)}>
            <Icon size={22} />
            <strong>{places.filter((p) => p.status === s).length}</strong>
            <span>{labels[s]}</span>
          </button>
        ))}
        <div className="widget money w-dark">
          <Wallet size={22} />
          <strong>{eur(budget)}</strong>
          <span>Budget nog te gaan</span>
        </div>
      </div>
      <section className="card map-card">

          <WorldMap
            places={places}
            picking={!!pick}
            onOpen={(id) => {
              setFilter(null);
              setOpen(id);
              document.getElementById(`plek-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
            onPick={({ lat, lng }) => {
              const p = places.find((x) => x.id === pick);
              if (p) save("destinations", { ...p, lat, lng });
              setPick(null);
            }}
          />

        <div className="map-legend">
          {(["wish", "planned", "visited"] as const).map((s) => (
            <span key={s}><i className={`pin ${s}`} />{labels[s]}</span>
          ))}
        </div>
      </section>
      <div className="row group-head">
        <h2>{filter ? labels[filter] : "Alle bestemmingen"} <small>{shown.length}</small></h2>
      </div>
      <div className="grouped">
        {!shown.length && <p className="grouped-empty">Nog geen bestemmingen</p>}
        <Sortable
          items={shown}
          canDrag={() => false}
          onMove={() => {}}
          onSwipe={(p) => remove("destinations", p.id)}
          render={(p) => (
            <article id={`plek-${p.id}`} className={`place ${open === p.id ? "open" : ""}`}>
              <button className="place-main" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                {p.photo ? <img className="thumb" src={p.photo} alt="" /> : <span className="thumb thumb-blank"><MapPin size={18} /></span>}
                <span className="grow">
                  <strong>{p.place ? `${p.place}, ${p.country}` : p.country}</strong>
                  <small>
                    {[p.date && nlDate(p.date, { day: "numeric", month: "short", year: "numeric" }), p.budget !== null && eur(p.budget)].filter(Boolean).join(" · ")}
                  </small>
                </span>
                <span className={`status-chip ${p.status}`}>{labels[p.status]}</span>
              </button>
              {open === p.id && (
                <div className="place-detail">
                  {p.photo && <img className="photo" src={p.photo} alt={p.place || p.country} />}
                  {p.note && <p className="note-text">{p.note}</p>}
                  <div className="chip-row">
                    {(["wish", "planned", "visited"] as const).map((s) => (
                      <button key={s} aria-pressed={p.status === s} onClick={() => save("destinations", { ...p, status: s })}>
                        {labels[s]}
                      </button>
                    ))}
                    <Menu>
                      <button onClick={() => setEdit(p)}>Bewerken</button>
                      <button onClick={() => { setPick(p.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Pin op kaart plaatsen</button>
                      <Delete onClick={() => remove("destinations", p.id)} />
                    </Menu>
                  </div>
                </div>
              )}
            </article>
          )}
        />
      </div>
      {edit && (
        <Modal title={edit.id ? "Bestemming bewerken" : "Nieuwe bestemming"} onClose={() => setEdit(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const b = decimal(String(f.get("budget") || ""));
              const country = String(f.get("country")).trim();
              save("destinations", {
                id: edit.id || id(),
                country,
                place: String(f.get("place")).trim(),
                status: f.get("status") as Status,
                budget: b !== null && Number.isFinite(b) && b >= 0 ? Math.min(b, 1000000) : null,
                note: String(f.get("note")),
                photo: edit.photo ?? null,
                // Ander land: pin opnieuw op het land centreren.
                lat: edit.country === country ? edit.lat ?? null : null,
                lng: edit.country === country ? edit.lng ?? null : null,
                date: String(f.get("date")) || null,
              });
              setEdit(null);
            }}
          >
            <label className="upload">
              {edit.photo ? <img src={edit.photo} alt="" /> : <ImagePlus size={20} />}
              <span>{edit.photo ? "Andere foto kiezen" : "Foto toevoegen"}</span>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setEdit({ ...edit, photo: await shrinkImage(file, 720, 0.72) });
                }}
              />
            </label>
            <Field label="Land">
              <input name="country" required maxLength={200} list="landen" defaultValue={edit.country} autoComplete="off" />
            </Field>
            <datalist id="landen">
              {countryCodes.map((c) => <option key={c.code} value={c.nl} />)}
            </datalist>
            <Field label="Plaats">
              <input name="place" maxLength={200} defaultValue={edit.place} />
            </Field>
            <Field label="Status">
              <select name="status" defaultValue={edit.status}>
                {(["wish", "planned", "visited"] as const).map((s) => <option key={s} value={s}>{labels[s]}</option>)}
              </select>
            </Field>
            <div className="form-grid">
              <Field label="Budget (€)">
                <input name="budget" inputMode="decimal" defaultValue={edit.budget ?? ""} />
              </Field>
              <Field label="Datum">
                <input name="date" type="date" defaultValue={edit.date ?? ""} />
              </Field>
            </div>
            <Field label="Notities">
              <textarea name="note" maxLength={50000} defaultValue={edit.note} />
            </Field>
            <button className="primary">Opslaan</button>
          </form>
        </Modal>
      )}
    </>
  );
}
