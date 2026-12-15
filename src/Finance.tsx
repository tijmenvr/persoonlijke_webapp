import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Plus, Upload } from "lucide-react";
import { decimal, id, nlDate, repeats, today } from "./domain";
import type { Row } from "./domain";
import { useStore } from "./store";
import { Delete, Field, Modal } from "./ui";
import { Sortable } from "./Sortable";
import { readStatement, withRefs } from "./financeImport";
import type { Draft } from "./financeImport";
import { isDuplicate, isTest } from "./bankIngest";
import { categories, categoryOf, learned, merchantKey, spendCategories, titleOf } from "./merchants";
import { budget, isFixed, isManualIncome, monthSpending, perMonth } from "./budget";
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
  const i = spendCategories.indexOf(c);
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
/** Verwacht banksaldo: laatste saldo + posten erna (inkomsten uit afschrift/bank zijn al in het saldo verwerkt). */
export function projection(rows: Tx[]) {
  const anchor = rows
    .filter((t) => t.type === "balance")
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const flows = rows.filter((t) => t.type !== "balance" && !(t.type === "income" && t.ref));
  const from = anchor?.date || "0000-01-01";
  return (to: string) =>
    (anchor?.amount || 0) +
    flows.reduce((n, t) => n + occurrences(t, from, to).length * signed(t), 0);
}
function Donut({ data, selected, onSelect }: {
  data: [string, number][];
  selected: string | null;
  onSelect: (c: string) => void;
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
          <path key={c} d={d} fill={colorOf(c)} fillRule="evenodd" opacity={selected && selected !== c ? 0.3 : 1} onClick={() => onSelect(c)}>
            <title>{`${c}: ${eur(v)}`}</title>
          </path>
        );
      })}
      <text x="100" y="94" textAnchor="middle" className="donut-label">{sel ? sel[0] : "Totaal"}</text>
      <text x="100" y="116" textAnchor="middle" className="donut-value">{eur(sel ? sel[1] : total)}</text>
    </svg>
  );
}
function TxRow({ t, d, onOpen }: { t: Tx; d?: string; onOpen: (t: Tx) => void }) {
  const c = categoryOf(t);
  return (
    <button className="money-row" onClick={() => onOpen(t)}>
      <i style={{ background: colorOf(c) }} />
      <span className="grow">
        <strong>{titleOf(t)}{isTest(t.ref) && <em className="badge">Test</em>}</strong>
        <small>
          {c} · {t.repeat === "none" || d ? nlDate(d || t.date, { day: "numeric", month: "short" }) : `${repeatLabel[t.repeat]} op de ${Number(t.date.slice(8))}e`}
        </small>
      </span>
      <span className={t.type === "income" ? "amount in" : "amount"}>
        {t.type === "income" ? "+" : "−"}{eur(t.amount)}
      </span>
    </button>
  );
}
function Stat({ label, value, onClick, tone }: { label: string; value: number; onClick?: () => void; tone?: string }) {
  return (
    <button className={`fin-stat ${tone || ""}`} onClick={onClick} disabled={!onClick}>
      <span>{label}</span>
      <strong>{eur(value)}</strong>
    </button>
  );
}
function Link({ label, value, count, onClick }: { label: string; value?: string; count?: number; onClick: () => void }) {
  return (
    <button className="fin-link" onClick={onClick}>
      <span className="grow">{label}{count !== undefined && <small> {count}</small>}</span>
      {value && <strong>{value}</strong>}
      <ChevronRight size={18} />
    </button>
  );
}
type Sheet = { kind: "fixed" | "income" | "month" | "check" | "cat"; cat?: string } | null;
export default function Finance() {
  const { rows, save, remove, batch } = useStore();
  const txs = rows.transactions;
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7)),
    [edit, setEdit] = useState<Partial<Tx> | null>(null),
    [sheet, setSheet] = useState<Sheet>(null),
    [balance, setBalance] = useState(false),
    [day, setDay] = useState<string | null>(null),
    [drafts, setDrafts] = useState<Draft[] | null>(null),
    [importing, setImporting] = useState(""),
    [saveError, setSaveError] = useState(""),
    [bars, setBars] = useState(false);
  const at = useMemo(() => projection(txs), [txs]);
  const b = useMemo(() => budget(txs, month, occurrences), [txs, month]);
  const spending = useMemo(() => monthSpending(txs, month, occurrences), [txs, month]);
  const end = monthEnd(month);
  const byCat = new Map<string, number>();
  for (const s of spending) byCat.set(s.category, (byCat.get(s.category) || 0) + s.amount);
  const slices = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const spendTotal = slices.reduce((n, [, v]) => n + v, 0);
  const fixed = txs.filter(isFixed).sort((a, b) => b.amount * perMonth[b.repeat] - a.amount * perMonth[a.repeat]);
  const incomes = txs.filter(isManualIncome);
  const recurringIncome = incomes.filter((t) => t.repeat !== "none");
  const workIncome = incomes.filter((t) => t.repeat === "none" && t.date.startsWith(month));
  const monthTx = txs.filter((t) => t.type !== "balance" && t.repeat === "none" && t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  const toCheck = txs.filter((t) => t.type !== "balance" && categoryOf(t) === "Te controleren");
  const hasBalance = txs.some((t) => t.type === "balance");
  const months = Array.from({ length: 12 }, (_, i) => addMonths(now.slice(0, 7) + "-01", i).slice(0, 7));
  const ends = months.map((m) => at(monthEnd(m)));
  const max = Math.max(1, ...ends.map(Math.abs));
  const first = new Date(month + "-01T12:00:00Z");
  const offset = (first.getUTCDay() + 6) % 7;
  const days = Array.from({ length: Number(end.slice(8)) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const onDay = (d: string) => spending.filter((s) => s.d === d);
  const used = b.available > 0 ? Math.min(100, (b.other / b.available) * 100) : b.other > 0 ? 100 : 0;
  async function upload(file: File) {
    setImporting("Bestand lezen…");
    try {
      if (file.size > 20 * 1024 * 1024) throw Error();
      // Nooit eindeloos laden: na 45 s stoppen met een duidelijke melding.
      const read = await Promise.race([
        readStatement(file),
        new Promise<never>((_, no) => setTimeout(() => no(Error("timeout")), 45000)),
      ]);
      const memory = learned(txs);
      const found = withRefs(read).map((d, i) => {
        const duplicate = isDuplicate(d, txs);
        return { ...d, category: memory(d.title, d.type) || d.category, key: String(i), keep: !duplicate, duplicate };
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
              ? "Geen transacties herkend in deze PDF. Probeer CSV of Excel."
              : "Geen bedragen en datums herkend.",
      );
    }
  }
  /** Opslaan; een gewijzigde categorie geldt ook voor ongecontroleerde regels van dezelfde tegenpartij. */
  function store(t: Tx, before: Partial<Tx>) {
    const changes = [{ kind: "transactions" as const, id: t.id, data: t }];
    if (before.id && categoryOf(before as Tx) !== t.category) {
      const key = merchantKey(titleOf(t));
      for (const o of txs)
        if (o.id !== t.id && o.type === t.type && merchantKey(titleOf(o)) === key && ["Te controleren", "Overig"].includes(categoryOf(o)))
          changes.push({ kind: "transactions", id: o.id, data: { ...o, category: t.category } });
    }
    batch(changes);
  }
  const list = (items: Tx[], empty = "Nog leeg") => (
    <div className="grouped">
      {!items.length && <p className="grouped-empty">{empty}</p>}
      <Sortable items={items} canDrag={() => false} onMove={() => {}} onSwipe={(t) => remove("transactions", t.id)} render={(t) => <TxRow t={t} onOpen={setEdit} />} />
    </div>
  );
  const monthName = nlDate(month + "-15", { month: "long" });
  let sheetBody: ReactNode = null, sheetTitle = "";
  if (sheet?.kind === "fixed") {
    sheetTitle = "Vaste lasten";
    sheetBody = <>{list(fixed)}<p className="sheet-total">Per maand <strong>{eur(b.fixed)}</strong></p></>;
  } else if (sheet?.kind === "income") {
    sheetTitle = "Inkomsten";
    sheetBody = (
      <>
        <h3 className="sheet-h">Terugkerend</h3>
        {list(recurringIncome, "Bijv. studiefinanciering of toeslag")}
        <h3 className="sheet-h">Werk · {monthName}</h3>
        {list(workIncome, "Nog niets ingevuld")}
        <div className="sheet-actions">
          <button onClick={() => setEdit({ type: "income", repeat: "monthly", date: now, category: "Inkomen" })}>+ Terugkerend</button>
          <button className="primary" onClick={() => setEdit({ type: "income", repeat: "none", date: month === now.slice(0, 7) ? now : month + "-01", title: "Werk", category: "Inkomen" })}>+ Werkinkomen</button>
        </div>
      </>
    );
  } else if (sheet?.kind === "month") {
    sheetTitle = `Transacties ${monthName}`;
    sheetBody = list(monthTx, "Geen transacties");
  } else if (sheet?.kind === "check") {
    sheetTitle = "Te controleren";
    sheetBody = list(toCheck, "Alles is gecontroleerd");
  } else if (sheet?.kind === "cat") {
    const items = spending.filter((s) => s.category === sheet.cat);
    sheetTitle = sheet.cat!;
    sheetBody = (
      <>
        <div className="grouped">{items.map((s) => <TxRow key={s.t.id + s.d} t={s.t} d={s.d} onOpen={setEdit} />)}</div>
        <p className="sheet-total">Totaal <strong>{eur(items.reduce((n, s) => n + s.amount, 0))}</strong></p>
      </>
    );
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
            <Plus size={16} /> Toevoegen
          </button>
        </div>
      </header>
      <BankCard />
      {importing && <p className={importing.endsWith("…") ? "muted" : "error"}>{importing}</p>}
      <div className="period-nav">
        <button className="icon" aria-label="Vorige maand" onClick={() => { setMonth(addMonths(month + "-01", -1).slice(0, 7)); setDay(null); }}>
          <ChevronLeft size={20} />
        </button>
        <h2>{nlDate(month + "-15", { month: "long", year: "numeric" })}</h2>
        <button className="icon" aria-label="Volgende maand" onClick={() => { setMonth(addMonths(month + "-01", 1).slice(0, 7)); setDay(null); }}>
          <ChevronRight size={20} />
        </button>
      </div>
      <section className="fin-dash">
        <button className="fin-dash-top" onClick={() => setSheet({ kind: "month" })}>
          <span>Resterend budget</span>
          <strong className={b.remaining < 0 ? "neg" : ""}>{eur(b.remaining)}</strong>
          <span className="fin-meter" aria-hidden="true"><span style={{ width: `${used}%` }} /></span>
          <small>{eur(b.other)} uitgegeven · {eur(b.available)} beschikbaar</small>
        </button>
        <div className="fin-grid">
          <Stat label="Terugkerend inkomen" value={b.recurring} onClick={() => setSheet({ kind: "income" })} />
          <Stat label="Vaste lasten" value={b.fixed} onClick={() => setSheet({ kind: "fixed" })} />
          <Stat label="Verschil" value={b.diff} tone={b.diff < 0 ? "neg" : ""} />
          <Stat label={`Werk ${monthName}`} value={b.work} onClick={() => setSheet({ kind: "income" })} />
          <Stat label="Beschikbaar" value={b.available} tone="strong" />
          <Stat label="Overige uitgaven" value={b.other} onClick={() => setSheet({ kind: "month" })} />
        </div>
        <div className="fin-grid two">
          <Stat label="Banksaldo" value={hasBalance ? at(now) : 0} onClick={() => setBalance(true)} />
          <Stat label={`Verwacht eind ${monthName}`} value={at(end)} onClick={() => setBars(!bars)} />
        </div>
      </section>
      {bars && (
        <section className="card">
          <h3>Verwacht banksaldo</h3>
          {!hasBalance && <p className="muted">Vul je banksaldo in voor een kloppende prognose.</p>}
          <div className="bars" role="list">
            {months.map((m, i) => (
              <button key={m} role="listitem" className={`bar ${m === month ? "current" : ""} ${ends[i] < 0 ? "neg" : ""}`} aria-label={`${nlDate(m + "-15", { month: "long", year: "numeric" })}: ${eur(ends[i])}`} onClick={() => setMonth(m)}>
                {m === month && <span className="bar-tip">{eur(ends[i])}</span>}
                <span className="bar-track"><span style={{ height: `${Math.max(2, (Math.abs(ends[i]) / max) * 100)}%` }} /></span>
                <small>{nlDate(m + "-15", { month: "short" }).replace(".", "")}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="card">
        <h3>Waar gaat je geld naartoe</h3>
        {slices.length ? (
          <div className="donut-wrap">
            <Donut data={slices} selected={null} onSelect={(c) => setSheet({ kind: "cat", cat: c })} />
            <ul className="legend">
              {slices.map(([c, v]) => (
                <li key={c}>
                  <button onClick={() => setSheet({ kind: "cat", cat: c })}>
                    <i style={{ background: colorOf(c) }} />
                    <span className="grow">{c}</span>
                    <span className="muted">{Math.round((v / spendTotal) * 100)}%</span>
                    <strong>{eur(v)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="muted">Nog geen uitgaven in deze maand.</p>
        )}
      </section>
      <section className="card">
        <h3>Afschrijvingen</h3>
        <div className="cal">
          {["ma", "di", "wo", "do", "vr", "za", "zo"].map((d) => <span key={d} className="cal-head">{d}</span>)}
          {Array.from({ length: offset }, (_, i) => <span key={"x" + i} />)}
          {days.map((d) => {
            const items = onDay(d);
            return (
              <button key={d} className={`cal-day ${d === now ? "today" : ""} ${d === day ? "sel" : ""}`} aria-label={`${nlDate(d)}: ${items.length} posten`} onClick={() => setDay(day === d ? null : d)}>
                {Number(d.slice(8))}
                <span className="dots">{items.slice(0, 3).map((s, i) => <i key={i} className="expense" />)}</span>
              </button>
            );
          })}
        </div>
        {day && (
          <div className="day-detail">
            <p className="sheet-total">{nlDate(day, { weekday: "long", day: "numeric", month: "long" })} <strong>{eur(onDay(day).reduce((n, s) => n + s.amount, 0))}</strong></p>
            <div className="grouped">
              {onDay(day).length ? onDay(day).map((s, i) => <TxRow key={i} t={s.t} d={s.d} onOpen={setEdit} />) : <p className="grouped-empty">Geen afschrijvingen</p>}
            </div>
          </div>
        )}
      </section>
      <div className="grouped fin-links">
        <Link label="Vaste lasten" count={fixed.length} value={eur(b.fixed)} onClick={() => setSheet({ kind: "fixed" })} />
        <Link label="Inkomsten" count={recurringIncome.length + workIncome.length} value={eur(b.recurring + b.work)} onClick={() => setSheet({ kind: "income" })} />
        <Link label="Transacties" count={monthTx.length} onClick={() => setSheet({ kind: "month" })} />
        {toCheck.length > 0 && <Link label="Te controleren" count={toCheck.length} onClick={() => setSheet({ kind: "check" })} />}
      </div>
      {sheet && !edit && (
        <Modal title={sheetTitle} onClose={() => setSheet(null)}>
          {sheetBody}
        </Modal>
      )}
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
            <button className="primary">Opslaan</button>
          </form>
        </Modal>
      )}
      {edit && (
        <Modal
          title={edit.id ? titleOf(edit as Tx) : edit.type === "income" ? (edit.repeat === "none" ? "Werkinkomen" : "Terugkerend inkomen") : "Toevoegen"}
          onClose={() => setEdit(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const n = decimal(String(f.get("amount")));
              if (n === null || !Number.isFinite(n) || n <= 0) return;
              const type = f.get("type") as "income" | "expense";
              store(
                {
                  id: edit.id || id(),
                  type,
                  title: String(f.get("title")).trim(),
                  amount: Math.round(n * 100) / 100,
                  category: String(f.get("category") || "").trim() || (type === "income" ? "Inkomen" : "Overig"),
                  date: String(f.get("date")),
                  repeat: f.get("repeat") as Tx["repeat"],
                  ref: edit.ref ?? null,
                  ...(edit.raw ? { raw: edit.raw } : {}),
                },
                edit,
              );
              setEdit(null);
            }}
          >
            {edit.id || edit.type === "income" ? (
              <input type="hidden" name="type" value={edit.type} />
            ) : (
              <div className="mode-pick" role="radiogroup" aria-label="Soort">
                {(["expense", "income"] as const).map((k) => (
                  <label key={k}>
                    <input type="radio" name="type" value={k} defaultChecked={(edit.type || "expense") === k} />
                    {k === "expense" ? "Uitgave" : "Inkomst"}
                  </label>
                ))}
              </div>
            )}
            <Field label="Omschrijving">
              <input name="title" required maxLength={200} defaultValue={edit.id ? titleOf(edit as Tx) : edit.title} placeholder="Huur, Stufi, Werk…" />
            </Field>
            <div className="form-grid">
              <Field label="Bedrag (€)">
                <input name="amount" inputMode="decimal" required defaultValue={edit.amount ? String(edit.amount).replace(".", ",") : ""} />
              </Field>
              <Field label={edit.type === "income" ? "Ontvangen op" : "(Afschrijf)datum"}>
                <input name="date" type="date" required defaultValue={edit.date || now} />
              </Field>
              <Field label="Categorie">
                <input name="category" list="fin-cats" maxLength={60} defaultValue={edit.id ? categoryOf(edit as Tx) : edit.category || ""} placeholder="Overig" />
              </Field>
              <Field label="Herhaling">
                <select name="repeat" defaultValue={edit.repeat || "none"}>
                  {repeats.map((r) => <option key={r} value={r}>{repeatLabel[r]}</option>)}
                </select>
              </Field>
            </div>
            <datalist id="fin-cats">
              {[...new Set([...categories, ...txs.map((t) => t.category)])].filter((c) => c !== "Saldo").map((c) => <option key={c} value={c} />)}
            </datalist>
            {edit.id && (edit.raw || titleOf(edit as Tx) !== edit.title) && (
              <details className="raw">
                <summary>Originele omschrijving</summary>
                <p>{edit.raw || edit.title}</p>
              </details>
            )}
            <button className="primary">Opslaan</button>
          </form>
          {edit.id && <Delete onClick={() => { remove("transactions", edit.id!); setEdit(null); }} />}
        </Modal>
      )}
      {drafts && (
        <Modal title="Controleer import" onClose={() => { setDrafts(null); setSaveError(""); }}>
          <p className="muted">{drafts.length} regels · dubbele staan uit</p>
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
                    const t: Tx = { id: id(), type: d.type, title: d.title.trim().slice(0, 200), amount: d.amount, category: d.category, date: d.date, repeat: "none", ref: d.ref.slice(0, 200), ...(d.raw ? { raw: d.raw.slice(0, 500) } : {}) };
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
