// Eén verwerking voor bestandsimport én bankkoppeling: dubbelen herkennen, categoriseren,
// vaste lasten afleiden en het banksaldo bijwerken.
import { learned, parseDescription } from "./merchants";
import type { Row } from "./domain";
type Tx = Row<"transactions">;
export type BankTx = { id: string; date: string; amount: number; title: string; raw?: string };
export type BankSync = { env: "sandbox" | "production"; balance: { amount: number; date: string } | null; transactions: BankTx[] };

export const bankPrefix = (env: string) => (env === "production" ? "eb:" : "ebs:");
export const isBank = (ref?: string | null) => !!ref && /^ebs?:/.test(ref);
export const isTest = (ref?: string | null) => !!ref && ref.startsWith("ebs:");
const dayDiff = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const norm = (s: string) =>
  s.toLowerCase().replace(/\d{4,}|[^a-z ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);

/** Dubbel: zelfde ref, of zelfde bedrag/soort uit een andere bron (bank ↔ bestand) binnen 1 dag. */
export function isDuplicate(d: { ref?: string | null; date: string; amount: number; type: string }, txs: Tx[]) {
  return txs.some(
    (t) =>
      (!!d.ref && t.ref === d.ref) ||
      (t.type === d.type &&
        t.repeat === "none" &&
        Math.abs(t.amount - d.amount) < 0.005 &&
        (!t.ref || isBank(t.ref) !== isBank(d.ref)) &&
        dayDiff(t.date, d.date) <= (t.ref ? 1 : 0)),
  );
}

const nextMonth = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  const t = new Date(Date.UTC(y, m, 1, 12));
  t.setUTCDate(Math.min(day, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()));
  return t.toISOString().slice(0, 10);
};

export function bankChanges(sync: BankSync, txs: Tx[], newId: () => string, today: string) {
  const p = bankPrefix(sync.env);
  const out: Tx[] = [];
  const all = [...txs];
  const memory = learned(txs);
  if (sync.balance && Number.isFinite(sync.balance.amount)) {
    const old = txs.find((t) => t.ref === p + "balance");
    out.push({ id: old?.id || newId(), type: "balance", title: "Banksaldo", amount: Math.round(sync.balance.amount * 100) / 100, category: "Saldo", date: today, repeat: "none", ref: p + "balance" });
  }
  for (const b of sync.transactions) {
    if (!b.amount || !b.date) continue;
    const type = b.amount > 0 ? "income" : "expense";
    const parsed = parseDescription(b.raw || b.title || "", type === "income");
    const title = b.raw && b.title ? parseDescription(b.title, type === "income").title : parsed.title;
    const t: Tx = { id: newId(), type, title, amount: Math.round(Math.abs(b.amount) * 100) / 100, category: memory(title, type) || parsed.category, date: b.date, repeat: "none", ref: (p + b.id).slice(0, 200), raw: (b.raw || b.title || "").slice(0, 500) };
    if (isDuplicate(t, all)) continue;
    out.push(t);
    all.push(t);
  }
  // Vaste lasten/inkomsten: ≥3 maanden met zelfde tegenpartij, vergelijkbaar bedrag en dag.
  const groups = new Map<string, Tx[]>();
  for (const t of all)
    if (t.repeat === "none" && t.type === "expense" && !["Overboeking", "Terugbetaling"].includes(t.category) && isBank(t.ref) && t.ref!.startsWith(p) && norm(t.title))
      groups.set(t.type + norm(t.title), [...(groups.get(t.type + norm(t.title)) || []), t]);
  for (const [key, list] of groups) {
    const months = new Set(list.map((t) => t.date.slice(0, 7)));
    if (months.size < 3) continue;
    const last = [...list].sort((a, b) => b.date.localeCompare(a.date))[0];
    const recent = list.filter((t) => dayDiff(t.date, last.date) <= 100);
    const day = (t: Tx) => Number(t.date.slice(8));
    if (new Set(recent.map((t) => t.date.slice(0, 7))).size < 3) continue;
    if (!recent.every((t) => Math.abs(t.amount - last.amount) <= last.amount * 0.15 && Math.min(Math.abs(day(t) - day(last)), 31 - Math.abs(day(t) - day(last))) <= 4)) continue;
    const ref = (p + "rec:" + key).slice(0, 200);
    const manual = txs.some((t) => t.repeat !== "none" && !isBank(t.ref) && t.type === last.type && Math.abs(t.amount - last.amount) <= last.amount * 0.15);
    if (manual) continue;
    const old = txs.find((t) => t.ref === ref);
    // Startdatum = volgende verwachte keer, zodat geboekte en verwachte posten niet dubbel tellen.
    let date = nextMonth(last.date);
    while (date <= today && dayDiff(date, today) > 5) date = nextMonth(date);
    const rule: Tx = { id: old?.id || newId(), type: last.type, title: last.title, amount: last.amount, category: old?.category || last.category, date, repeat: "monthly", ref };
    if (!old || old.date !== rule.date || old.amount !== rule.amount) out.push(rule);
  }
  return out;
}
