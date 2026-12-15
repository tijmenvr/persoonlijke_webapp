// Maandbudget: alleen handmatige inkomsten tellen mee; vaste lasten één keer (regel óf afschrijving).
import type { Row } from "./domain";
import { categoryOf, merchantKey, neutral, titleOf } from "./merchants";
type Tx = Row<"transactions">;
export const perMonth = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12, none: 0 };
const day = (d: string) => Number(d.slice(8));
const sum = (xs: number[]) => Math.round(xs.reduce((n, x) => n + x, 0) * 100) / 100;
export const isManualIncome = (t: Tx) =>
  t.type === "income" && !t.ref && categoryOf(t) !== "Terugbetaling" && categoryOf(t) !== "Overboeking";
export const isFixed = (t: Tx) => t.type === "expense" && t.repeat !== "none";
/** Is deze losse afschrijving de daadwerkelijke betaling van een vaste last? */
export function fixedMatch(t: Tx, rules: Tx[]) {
  return rules.find(
    (r) =>
      merchantKey(titleOf(r)) === merchantKey(titleOf(t)) ||
      (Math.abs(r.amount - t.amount) <= Math.max(0.01, r.amount * 0.01) &&
        Math.min(Math.abs(day(r.date) - day(t.date)), 31 - Math.abs(day(r.date) - day(t.date))) <= 4),
  );
}
export type Spend = { t: Tx; d: string; amount: number; category: string };
/** Werkelijke en nog verwachte uitgaven in een maand, zonder dubbeltelling. */
export function monthSpending(txs: Tx[], month: string, occ: (t: Tx, from: string, to: string) => string[]) {
  const [y, m] = month.split("-").map(Number);
  const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const start = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
  const rules = txs.filter(isFixed);
  const actual = txs.filter(
    (t) => t.type === "expense" && t.repeat === "none" && t.date.startsWith(month) && !neutral.includes(categoryOf(t)),
  );
  const paid = new Set(actual.map((t) => fixedMatch(t, rules)?.id).filter(Boolean));
  const out: Spend[] = actual.map((t) => ({ t, d: t.date, amount: t.amount, category: categoryOf(t) }));
  for (const r of rules)
    if (!paid.has(r.id))
      for (const d of occ(r, start, end)) out.push({ t: r, d, amount: r.amount, category: categoryOf(r) });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
export function budget(txs: Tx[], month: string, occ: (t: Tx, from: string, to: string) => string[]) {
  const income = txs.filter(isManualIncome);
  const rules = txs.filter(isFixed);
  const recurring = sum(income.filter((t) => t.repeat !== "none").map((t) => t.amount * perMonth[t.repeat]));
  const fixed = sum(rules.map((t) => t.amount * perMonth[t.repeat]));
  const work = sum(income.filter((t) => t.repeat === "none" && t.date.startsWith(month)).map((t) => t.amount));
  const refunds = sum(
    txs.filter((t) => t.type === "income" && categoryOf(t) === "Terugbetaling" && t.date.startsWith(month)).map((t) => t.amount),
  );
  // Overige uitgaven: losse afschrijvingen die geen betaling van een vaste last zijn.
  const other = sum(
    monthSpending(txs, month, occ)
      .filter((s) => s.t.repeat === "none" && !fixedMatch(s.t, rules))
      .map((s) => s.amount),
  );
  const available = sum([recurring, -fixed, work]);
  return { recurring, fixed, diff: sum([recurring, -fixed]), work, available, other, refunds, remaining: sum([available, -other, refunds]) };
}
