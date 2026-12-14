import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Repeat,
  Upload,
} from "lucide-react";
import { decimal, id, nlDate, repeats, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Field, Modal } from "./ui";
import { Sortable } from "./Sortable";
import { categories, readStatement, withRefs } from "./financeImport";
import type { Draft } from "./financeImport";
import { isDuplicate, isTest } from "./bankIngest";
import BankCard from "./Bank";
type Tx = Row<"transactions">;
const eur = (n: number) =>
  new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(n);
const repeatLabel = {
  none: "Eenmalig",
  weekly: "Wekelijks",
  monthly: "Maandelijks",
  quarterly: "Per kwartaal",
  yearly: "Jaarlijks",
};
// Kleur volgt de categorie (vaste volgorde), nooit de rang.
export const colorOf = (c: string) => {
  const i = categories.indexOf(c);
  return i >= 0 && i < 8 ? `var(--c${i + 1})` : "var(--c-other)";
};
const addDays = (d: string, n: number) => {
  const x = new Date(d + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const addMonths = (d: string, n: number) => {
  const [y, m, day] = d.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1, 12));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return t.toISOString().slice(0, 10);
};
const monthEnd = (m: string) => addDays(addMonths(m + "-01", 1), -1);
/** Data in (from, to] waarop een regel plaatsvindt. */
export function occurrences(t: Tx, from: string, to: string) {
  const out: string[] = [];
  if (t.repeat === "none") return t.date > from && t.date <= to ? [t.date] : [];
  const step = { weekly: 0, monthly: 1, quarterly: 3, yearly: 12 }[t.repeat];
  for (let i = 0, d = t.date; d <= to && i < 2000; i++) {
    d = step ? addMonths(t.date, i * step) : addDays(t.date, i * 7);
    if (d > from && d <= to) out.push(d);
  }
  return out;
}
const signed = (t: Tx) => (t.type === "expense" ? -t.amount : t.amount);
export function projection(rows: Tx[]) {
  const anchor = rows
    .filter((t) => t.type === "balance")
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const flows = rows.filter((t) => t.type !== "balance");
  const from = anchor?.date || "0000-01-01";
  return (to: string) =>
    (anchor?.amount || 0) +
    flows.reduce((n, t) => n + occurrences(t, from, to).length * signed(t), 0);
}
function Donut({ data, selected, onSelect }: {
  data: [string, number][];
  selected: string | null;
  onSelect: (c: string | null) => void;
}) {
  const total = data.reduce((n, [, v]) => n + v, 0);
  let angle = -Math.PI / 2;
  const R = 80, r = 54, gap = data.length > 1 ? 0.025 : 0;
  const sel = data.find(([c]) => c === selected);
  return (
    <svg viewBox="0 0 200 200" className="donut" role="img" aria-label="Uitgaven per categorie">
      {data.map(([c, v]) => {
        const a0 = angle + gap / 2, a1 = angle + (v / total) * Math.PI * 2 - gap / 2;
        angle += (v / total) * Math.PI * 2;
        const big = a1 - a0 > Math.PI ? 1 : 0;
        const p = (rad: number, a: number) => `${100 + rad * Math.cos(a)} ${100 + rad * Math.sin(a)}`;
        const d = data.length === 1
          ? `M ${p(R, 0)} A ${R} ${R} 0 1 1 ${p(R, Math.PI)} A ${R} ${R} 0 1 1 ${p(R, 0)} M ${p(r, 0)} A ${r} ${r} 0 1 0 ${p(r, Math.PI)} A ${r} ${r} 0 1 0 ${p(r, 0)} Z`
          : `M ${p(R, a0)} A ${R} ${R} 0 ${big} 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 ${big} 0 ${p(r, a0)} Z`;
        return (
          <path
            key={c}
            d={d}
            fill={colorOf(c)}
            fillRule="evenodd"
            opacity={selected && selected !== c ? 0.3 : 1}
            onClick={() => onSelect(selected === c ? null : c)}
          >
            <title>{`${c}: ${eur(v)}`}</title>
          </path>
        );
      })}
      <text x="100" y="94" textAnchor="middle" className="donut-label">
        {sel ? sel[0] : "Totaal"}
      </text>
      <text x="100" y="116" textAnchor="middle" className="donut-value">
        {eur(sel ? sel[1] : total)}
      </text>
    </svg>
  );
}
export default function Finance() {
  const { rows, save, remove, batch } = useStore();
  const txs = rows.transactions;
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7)),
    [edit, setEdit] = useState<Partial<Tx> | null>(null),
    [balance, setBalance] = useState(false),
    [cat, setCat] = useState<string | null>(null),
    [day, setDay] = useState<string | null>(null),
    [drafts, setDrafts] = useState<Draft[] | null>(null),
    [importing, setImporting] = useState(""),
    [saveError, setSaveError] = useState(""),
    [bar, setBar] = useState<string | null>(null);
  const at = useMemo(() => projection(txs), [txs]);
  const start = addDays(month + "-01", -1), end = monthEnd(month);
  const inMonth = txs
    .filter((t) => t.type !== "balance")
    .flatMap((t) => occurrences(t, start, end).map((d) => ({ t, d })))
    .sort((a, b) => a.d.localeCompare(b.d));
  const spend = new Map<string, number>();
  for (const { t } of inMonth)
    if (t.type === "expense") spend.set(t.category, (spend.get(t.category) || 0) + t.amount);
  const slices = [...spend.entries()].sort((a, b) => b[1] - a[1]);
  const spendTotal = slices.reduce((n, [, v]) => n + v, 0);
  const fixedPerMonth = txs
    .filter((t) => t.type === "expense" && t.repeat !== "none")
    .reduce((n, t) => n + t.amount * { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12, none: 0 }[t.repeat], 0);
  const income = inMonth.filter(({ t }) => t.type === "income").reduce((n, { t }) => n + t.amount, 0);
  const hasBalance = txs.some((t) => t.type === "balance");
  const months = Array.from({ length: 12 }, (_, i) => addMonths(now.slice(0, 7) + "-01", i).slice(0, 7));
  const ends = months.map((m) => at(monthEnd(m)));
  const max = Math.max(1, ...ends.map(Math.abs));
  const lists: [string, Tx[]][] = [
    ["Vaste lasten", txs.filter((t) => t.type === "expense" && t.repeat !== "none")],
    ["Inkomsten", txs.filter((t) => t.type === "income")],
    ["Losse uitgaven", txs.filter((t) => t.type === "expense" && t.repeat === "none" && t.date.startsWith(month))],
  ];
  const first = new Date(month + "-01T12:00:00Z");
  const offset = (first.getUTCDay() + 6) % 7;
  const days = Array.from({ length: Number(end.slice(8)) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const onDay = (d: string) => inMonth.filter((x) => x.d === d);
  async function upload(file: File) {
    setImporting("Bestand lezen…");
    try {
      if (file.size > 20 * 1024 * 1024) throw Error();
      // Nooit eindeloos laden: na 45 s stoppen met een duidelijke melding.
      const read = await Promise.race([
        readStatement(file),
        new Promise<never>((_, no) => setTimeout(() => no(Error("timeout")), 45000)),
      ]);
      const found = withRefs(read).map((d, i) => {
        const duplicate = isDuplicate(d, txs);
        return { ...d, key: String(i), keep: !duplicate, duplicate };
      });
      if (!found.length) throw Error();
      setDrafts(found);
      setImporting("");
    } catch (e) {
      setImporting(
        (e as Error)?.message === "timeout"
          ? "Inlezen duurde te lang. Probeer een kleiner bestand of CSV."
          : file.size > 20 * 1024 * 1024
            ? "Bestand is groter dan 20 MB."
            : /\.pdf$/i.test(file.name)
          ? "In deze PDF zijn geen transacties herkend (mogelijk een scan of een onbekende indeling). Download het afschrift als CSV of Excel, of voeg de regels handmatig toe."
          : "Geen bedragen en datums herkend. Controleer of het bestand een datum- en bedragkolom heeft.",
      );
    }
  }
  return (
    <>
      <header className="page-head">
        <h1>Financiën</h1>
        <div className="row">
          <label className="icon file-button" aria-label="Afschrift of loonstrook importeren">
            <Upload size={19} />
            <input
              type="file"
              accept=".csv,.txt,.xlsx,.xls,.pdf,text/csv,application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void upload(f);
              }}
            />
          </label>
          <button className="primary" onClick={() => setEdit({ type: "expense", repeat: "monthly", date: now })}>
            + Toevoegen
          </button>
        </div>
      </header>
      <BankCard />
      {importing && <p className={importing.endsWith("…") ? "muted" : "error"}>{importing}</p>}
      <div className="widgets">
        <button className="widget money w-orange" onClick={() => setBalance(true)}>
          <Landmark size={22} />
          <strong>{hasBalance ? eur(at(now)) : "Invullen"}</strong>
          <span>Verwacht saldo nu</span>
        </button>
        <button className="widget money w-blue" onClick={() => setBar(month)}>
          <CalendarClock size={22} />
          <strong>{eur(at(end))}</strong>
          <span>Eind {nlDate(month + "-15", { month: "long" })}</span>
        </button>
        <button className="widget money w-dark" onClick={() => document.getElementById("fin-Vaste lasten")?.scrollIntoView({ behavior: "smooth" })}>
          <Repeat size={22} />
          <strong>{eur(fixedPerMonth)}</strong>
          <span>Vaste lasten p/m</span>
        </button>
        <button className="widget money w-gray" onClick={() => document.getElementById("fin-Inkomsten")?.scrollIntoView({ behavior: "smooth" })}>
          <ArrowDownLeft size={22} />
          <strong>{eur(income)}</strong>
          <span>Inkomsten deze maand</span>
        </button>
      </div>
      <div className="period-nav">
        <button className="icon" aria-label="Vorige maand" onClick={() => { setMonth(addMonths(month + "-01", -1).slice(0, 7)); setDay(null); }}>
          <ChevronLeft size={20} />
        </button>
        <h2>{nlDate(month + "-15", { month: "long", year: "numeric" })}</h2>
        <button className="icon" aria-label="Volgende maand" onClick={() => { setMonth(addMonths(month + "-01", 1).slice(0, 7)); setDay(null); }}>
          <ChevronRight size={20} />
        </button>
      </div>
      <section className="card">
        <h3>Waar gaat je geld naartoe</h3>
        {slices.length ? (
          <div className="donut-wrap">
            <Donut data={slices} selected={cat} onSelect={setCat} />
            <ul className="legend">
              {slices.map(([c, v]) => (
                <li key={c}>
                  <button aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
                    <i style={{ background: colorOf(c) }} />
                    <span className="grow">{c}</span>
                    <span className="muted">{Math.round((v / spendTotal) * 100)}%</span>
                    <strong>{eur(v)}</strong>
                  </button>
                  {cat === c && (
                    <ul className="sub-list">
                      {inMonth.filter(({ t }) => t.type === "expense" && t.category === c).map(({ t, d }) => (
                        <li key={t.id + d}><span>{t.title}</span><span>{nlDate(d, { day: "numeric", month: "short" })} · {eur(t.amount)}</span></li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="muted">Nog geen uitgaven in deze maand.</p>
        )}
      </section>
      <section className="card">
        <h3>Verwacht eindsaldo per maand</h3>
        {!hasBalance && <p className="muted">Vul je banksaldo in voor een kloppende prognose.</p>}
        <div className="bars" role="list">
          {months.map((m, i) => (
            <button
              key={m}
              role="listitem"
              className={`bar ${m === month ? "current" : ""} ${ends[i] < 0 ? "neg" : ""}`}
              aria-label={`${nlDate(m + "-15", { month: "long", year: "numeric" })}: ${eur(ends[i])}`}
              onClick={() => { setMonth(m); setBar(m); }}
            >
              {bar === m && <span className="bar-tip">{eur(ends[i])}</span>}
              <span className="bar-track">
                <span style={{ height: `${Math.max(2, (Math.abs(ends[i]) / max) * 100)}%` }} />
              </span>
              <small>{nlDate(m + "-15", { month: "short" }).replace(".", "")}</small>
            </button>
          ))}
        </div>
      </section>
      <section className="card">
        <h3>Afschrijvingen</h3>
        <div className="cal">
          {["ma", "di", "wo", "do", "vr", "za", "zo"].map((d) => <span key={d} className="cal-head">{d}</span>)}
          {Array.from({ length: offset }, (_, i) => <span key={"x" + i} />)}
          {days.map((d) => {
            const items = onDay(d);
            return (
              <button
                key={d}
                className={`cal-day ${d === now ? "today" : ""} ${d === day ? "sel" : ""}`}
                aria-label={`${nlDate(d)}: ${items.length} posten`}
                onClick={() => setDay(day === d ? null : d)}
              >
                {Number(d.slice(8))}
                <span className="dots">
                  {items.slice(0, 3).map(({ t }) => <i key={t.id} className={t.type} />)}
                </span>
              </button>
            );
          })}
        </div>
        {day && (
          <ul className="sub-list">
            {onDay(day).length ? onDay(day).map(({ t }) => (
              <li key={t.id}><span>{t.title}</span><strong>{t.type === "expense" ? "−" : "+"}{eur(t.amount)}</strong></li>
            )) : <li className="muted">Geen afschrijvingen</li>}
          </ul>
        )}
      </section>
      {lists.map(([label, items]) => (
        <section className="task-group" key={label} id={`fin-${label}`}>
          <div className="row group-head"><h2>{label} <small>{items.length}</small></h2></div>
          <div className="grouped">
            {!items.length && <p className="grouped-empty">Nog leeg</p>}
            <Sortable
              items={[...items].sort((a, b) => a.date.slice(8).localeCompare(b.date.slice(8)) || a.title.localeCompare(b.title))}
              canDrag={() => false}
              onMove={() => {}}
              onSwipe={(t) => remove("transactions", t.id)}
              render={(t) => (
                <button className="money-row" onClick={() => setEdit(t)}>
                  <i style={{ background: colorOf(t.category) }} />
                  <span className="grow">
                    <strong>{t.title}{isTest(t.ref) && <em className="badge">Test</em>}</strong>
                    <small>
                      {t.category} · {t.repeat === "none" ? nlDate(t.date, { day: "numeric", month: "short" }) : `${repeatLabel[t.repeat]} op de ${Number(t.date.slice(8))}e`}
                    </small>
                  </span>
                  <span className={t.type === "income" ? "amount in" : "amount"}>
                    {t.type === "income" ? "+" : "−"}{eur(t.amount)}
                  </span>
                </button>
              )}
            />
          </div>
        </section>
      ))}
      {balance && (
        <Modal title="Banksaldo" onClose={() => setBalance(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const n = decimal(String(f.get("amount")));
              if (n === null || !Number.isFinite(n)) return;
              save("transactions", { id: id(), type: "balance", title: "Banksaldo", amount: n, category: "Saldo", date: String(f.get("date")) || now, repeat: "none", ref: null });
              setBalance(false);
            }}
          >
            <Field label="Huidig saldo (€)">
              <input name="amount" inputMode="decimal" required autoFocus placeholder="1.250,00" />
            </Field>
            <Field label="Datum">
              <input name="date" type="date" defaultValue={now} max={now} />
            </Field>
            <p className="muted">De prognose rekent vanaf dit saldo met je vaste lasten, inkomsten en uitgaven.</p>
            <button className="primary">Opslaan</button>
          </form>
        </Modal>
      )}
      {edit && (
        <Modal title={edit.id ? "Bewerken" : "Toevoegen"} onClose={() => setEdit(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const n = decimal(String(f.get("amount")));
              if (n === null || !Number.isFinite(n) || n <= 0) return;
              save("transactions", {
                id: edit.id || id(),
                type: f.get("type") as "income" | "expense",
                title: String(f.get("title")).trim(),
                amount: Math.round(n * 100) / 100,
                category: String(f.get("category")).trim() || "Overig",
                date: String(f.get("date")),
                repeat: f.get("repeat") as Tx["repeat"],
                ref: edit.ref ?? null,
              });
              setEdit(null);
            }}
          >
            <div className="mode-pick" role="radiogroup" aria-label="Soort">
              {(["expense", "income"] as const).map((k) => (
                <label key={k}>
                  <input type="radio" name="type" value={k} defaultChecked={(edit.type || "expense") === k} />
                  {k === "expense" ? "Uitgave" : "Inkomst"}
                </label>
              ))}
            </div>
            <Field label="Omschrijving">
              <input name="title" required maxLength={200} defaultValue={edit.title} placeholder="Huur, Netflix, Salaris…" />
            </Field>
            <Field label="Bedrag (€)">
              <input name="amount" inputMode="decimal" required defaultValue={edit.amount ? String(edit.amount).replace(".", ",") : ""} />
            </Field>
            <Field label="Categorie">
              <input name="category" list="fin-cats" maxLength={60} defaultValue={edit.category || ""} placeholder="Overig" />
            </Field>
            <datalist id="fin-cats">
              {[...new Set([...categories, ...txs.map((t) => t.category)])].filter((c) => c !== "Saldo").map((c) => <option key={c} value={c} />)}
            </datalist>
            <Field label="(Afschrijf)datum">
              <input name="date" type="date" required defaultValue={edit.date || now} />
            </Field>
            <Field label="Herhaling">
              <select name="repeat" defaultValue={edit.repeat || "none"}>
                {repeats.map((r) => <option key={r} value={r}>{repeatLabel[r]}</option>)}
              </select>
            </Field>
            <button className="primary">Opslaan</button>
          </form>
          {edit.id && <Delete onClick={() => { remove("transactions", edit.id!); setEdit(null); }} />}
        </Modal>
      )}
      {drafts && (
        <Modal title="Controleer import" onClose={() => { setDrafts(null); setSaveError(""); }}>
          <p className="muted">
            {drafts.length} regels herkend. Mogelijke dubbele regels staan uit. Pas aan waar nodig.
          </p>
          <div className="draft-list">
            {drafts.map((d, i) => {
              const set = (p: Partial<Draft>) => setDrafts(drafts.map((x, j) => (j === i ? { ...x, ...p } : x)));
              return (
                <div key={d.key} className={`draft ${d.keep ? "" : "off"}`}>
                  <input type="checkbox" aria-label={`${d.title} importeren`} checked={d.keep} onChange={(e) => set({ keep: e.target.checked })} />
                  <div className="grow">
                    <input aria-label="Omschrijving" value={d.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} />
                    <div className="draft-meta">
                      <input type="date" aria-label="Datum" value={d.date} onChange={(e) => set({ date: e.target.value })} />
                      <select aria-label="Categorie" value={d.category} onChange={(e) => set({ category: e.target.value })}>
                        {categories.map((c) => <option key={c}>{c}</option>)}
                      </select>
                      <input aria-label="Bedrag" inputMode="decimal" value={String(d.amount).replace(".", ",")} onChange={(e) => { const n = decimal(e.target.value); if (n !== null && Number.isFinite(n)) set({ amount: Math.abs(n) }); }} />
                    </div>
                    {d.duplicate && <small className="dup">Lijkt al opgeslagen</small>}
                  </div>
                  <button type="button" className="type-toggle" onClick={() => set({ type: d.type === "income" ? "expense" : "income" })}>
                    {d.type === "income" ? "+" : "−"}
                  </button>
                </div>
              );
            })}
          </div>
          <button
            className="primary full"
            disabled={!drafts.some((d) => d.keep && d.title.trim() && d.amount > 0)}
            onClick={() => {
              try {
              batch(
                drafts.filter((d) => d.keep && d.title.trim() && d.amount > 0).map((d) => {
                  const t: Tx = { id: id(), type: d.type, title: d.title.trim().slice(0, 200), amount: d.amount, category: d.category, date: d.date, repeat: "none", ref: d.ref.slice(0, 200) };
                  return { kind: "transactions" as const, id: t.id, data: t };
                }),
              );
              setDrafts(null);
              setSaveError("");
              } catch {
                setSaveError("Opslaan mislukt. Controleer datum, bedrag en omschrijving.");
              }
            }}
          >
            {drafts.filter((d) => d.keep).length} regels opslaan
          </button>
          {saveError && <p className="error">{saveError}</p>}
        </Modal>
      )}
    </>
  );
}
