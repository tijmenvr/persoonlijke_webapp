// Lokale herkenning van bankafschriften (CSV/Excel/PDF) en loonstroken (PDF).
import { pdfLines } from "./files";
import type { PdfItem } from "./files";
export type Draft = {
  key: string;
  type: "income" | "expense";
  title: string;
  amount: number;
  category: string;
  date: string;
  ref: string;
  keep: boolean;
  duplicate: boolean;
};
export const categories = [
  "Wonen",
  "Boodschappen",
  "Vervoer",
  "Abonnementen",
  "Eten & drinken",
  "Verzekeringen",
  "Winkelen",
  "Energie & water",
  "Gezondheid & sport",
  "Onderwijs",
  "Belastingen",
  "Sparen",
  "Inkomen",
  "Overig",
];
const rules: [string, RegExp][] = [
  ["Inkomen", /salaris|loon\b|nettoloon|werkgever|toeslag|stufi|vakantiegeld/],
  ["Wonen", /huur|hypotheek|\bvve\b|woning|woonstichting/],
  ["Energie & water", /vattenfall|eneco|essent|energie|greenchoice|waterbedrijf|vitens|evides|brabant water|oasen|dunea/],
  ["Boodschappen", /albert heijn|\bah\b|jumbo|lidl|aldi|plus\b|dirk|\bcoop\b|spar\b|picnic|vomar|hoogvliet|ekoplaza/],
  ["Vervoer", /\bns\b|ns groep|ov-?chip|shell|\bbp\b|esso|tango|tinq|parkeren|q-park|uber(?! eats)|\bgvb\b|\bret\b|arriva|connexxion|hermes|\banwb\b|swapfiets/],
  ["Verzekeringen", /verzeker|zilveren kruis|\bcz\b|\bvgz\b|menzis|\bohra\b|centraal beheer|fbto|interpolis|unive|ditzo/],
  ["Abonnementen", /netflix|spotify|disney|videoland|apple\.com|icloud|google|youtube|prime video|\bhbo\b|\bkpn\b|vodafone|t-mobile|odido|ziggo|simyo|lebara|chatgpt|openai|adobe/],
  ["Eten & drinken", /thuisbezorgd|uber eats|deliveroo|restaurant|caf[eé]|mcdonald|burger king|kfc|starbucks|bakker|snackbar|eetcaf/],
  ["Winkelen", /bol\.com|coolblue|zalando|action|hema|ikea|kruidvat|etos|amazon|primark|h&m|mediamarkt|decathlon/],
  ["Gezondheid & sport", /basic-?fit|sportschool|apotheek|tandarts|fysio|trainmore|fit for free|anytime fitness|huisarts/],
  ["Onderwijs", /\bduo\b|fontys|hogeschool|universiteit|collegegeld|studie/],
  ["Belastingen", /belastingdienst|gemeente|waterschap|gemeentelijke/],
  ["Sparen", /spaarrekening|sparen|oranje spaar|beleggen|degiro|meesman/],
];
export function categorize(text: string, income: boolean) {
  const t = text.toLowerCase();
  for (const [c, r] of rules) if (r.test(t)) return c;
  return income ? "Inkomen" : "Overig";
}
export function parseAmount(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let s = String(raw ?? "").replace(/[€\s]|EUR/gi, "");
  if (!/\d/.test(s)) return null;
  let sign = 1;
  if (/^-|-$|^\(.*\)$/.test(s)) sign = -1;
  if (/^\+/.test(s)) sign = 1;
  s = s.replace(/[-+()]/g, "");
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return sign * Number(s);
}
export function parseDate(raw: unknown): string | null {
  if (raw instanceof Date && !isNaN(raw.getTime()))
    return raw.toISOString().slice(0, 10);
  const s = String(raw ?? "").trim();
  let m = s.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return valid(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  return null;
}
function valid(y: number, mo: number, d: number) {
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
export function parseCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [";", "\t", ","].sort(
    (a, b) => first.split(b).length - first.split(a).length,
  )[0];
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
// Zet tabelrijen om: kolommen via kopnamen, anders per cel herkennen.
export function fromTable(table: unknown[][]): Omit<Draft, "key" | "keep" | "duplicate" | "ref">[] {
  const head = (table[0] || []).map((c) => norm(String(c ?? "")));
  const find = (r: RegExp) => head.findIndex((h) => r.test(h));
  const hasHeader = head.some((h) => /datum|date|bedrag|amount/.test(h));
  const col = {
    date: find(/^(boek|transactie|rente)?datum|^date|transactiondate/),
    amount: find(/bedrag|amount/),
    sign: find(/af bij|af\/bij|debet|credit|^d\/c$/),
    text: [
      ...new Set([
        find(/naam|name|tegenpartij|counterparty/),
        find(/omschrijving|description|mededeling/),
      ]),
    ].filter((i) => i >= 0),
  };
  const out = [];
  for (const raw of hasHeader ? table.slice(1) : table) {
    const cells = raw.map((c) => (c instanceof Date ? c : String(c ?? "").trim()));
    let date = col.date >= 0 ? parseDate(cells[col.date]) : null;
    let amount = col.amount >= 0 ? parseAmount(raw[col.amount]) : null;
    if (!date) for (const c of cells) if ((date = parseDate(c))) break;
    if (amount === null)
      for (const c of [...raw].reverse())
        if (/[.,]\d{2}\b/.test(String(c)) && (amount = parseAmount(c)) !== null) break;
    if (!date || amount === null || amount === 0) continue;
    if (col.sign >= 0 && /^(af|d|debet)/i.test(String(cells[col.sign])))
      amount = -Math.abs(amount);
    const text =
      (col.text.length
        ? col.text.map((i) => String(cells[i] || "")).filter(Boolean).join(" · ")
        : cells
            .map(String)
            .filter((c) => !parseDate(c) && parseAmount(c) === null)
            .sort((a, b) => b.length - a.length)[0]) || "Transactie";
    const title = text.replace(/\s+/g, " ").slice(0, 120);
    out.push({
      type: amount > 0 ? ("income" as const) : ("expense" as const),
      title,
      amount: Math.round(Math.abs(amount) * 100) / 100,
      category: categorize(text, amount > 0),
      date,
    });
  }
  return out;
}
const monthWords: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2,
  mrt: 3, maart: 3, mar: 3, march: 3, apr: 4, april: 4, mei: 5, may: 5,
  jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, aug: 8, augustus: 8,
  august: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10,
  october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
function findDate(text: string, year: number, atStart = false) {
  let m = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) return { iso: valid(+m[1], +m[2], +m[3]), raw: m[0] };
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/);
  if (m) return { iso: valid(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]), raw: m[0] };
  m = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s+(\d{4}))?\b/);
  if (m && monthWords[m[2].toLowerCase()])
    return { iso: valid(m[3] ? +m[3] : year, monthWords[m[2].toLowerCase()], +m[1]), raw: m[0] };
  m = text.match(/^(\d{1,2})[-/](\d{1,2})(?![-/.\d])/);
  if (atStart && m) return { iso: valid(year, +m[2], +m[1]), raw: m[0] };
  return null;
}
// Bedrag-tokens: "-23,45", "+ € 2.100,00", "23,45-", "€ 9.99".
function amountOf(s: string) {
  const t = s.replace(/\s+/g, "").replace(/EUR/i, "");
  if (!/^[-+−–]?€?[-+−–]?\d[\d.,]*[,.]\d{2}[-+−–]?$/.test(t)) return null;
  const sign = /[-−–]/.test(t) ? -1 : /\+/.test(t) ? 1 : 0;
  const value = parseAmount(t.replace(/[-+−–€]/g, ""));
  return value === null ? null : { value, sign };
}
type Col = { kind: "out" | "in" | "signed" | "balance"; c: number };
function headerOf(items: PdfItem[]): Col[] | null {
  const cols: Col[] = [];
  for (const it of items) {
    const w = it.s.toLowerCase();
    const kind = /^(af|debet|uitgaven)\b/.test(w) ? "out"
      : /^(bij|credit|inkomsten)\b/.test(w) ? "in"
      : /^bedrag\b/.test(w) ? "signed"
      : /^saldo\b/.test(w) ? "balance" : null;
    if (kind) cols.push({ kind, c: it.x + it.w / 2 });
  }
  return cols.length >= 2 && cols.some((c) => c.kind !== "balance") ? cols : null;
}
export function fromPdfItems(lines: PdfItem[][]) {
  const texts = lines.map((l) => l.map((i) => i.s).join("  "));
  const all = texts.join("\n").toLowerCase();
  // Loonstrook: één inkomstenregel met het nettobedrag.
  if (/loonstrook|salarisstrook|loonheffing|bruto ?loon/.test(all)) {
    const line = texts.find((l) =>
      /netto ?(loon|salaris|uit te betalen)|uit te betalen|uitbetaald/i.test(l),
    );
    const amounts = (line?.match(/-?\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+\.\d{2}/g) || [])
      .map(parseAmount)
      .filter((n): n is number => n !== null && n > 0);
    const date =
      texts.map((l) => findDate(l, new Date().getFullYear())?.iso).filter(Boolean).pop() ||
      new Date().toISOString().slice(0, 10);
    if (amounts.length)
      return [{ type: "income" as const, title: "Salaris", amount: amounts[amounts.length - 1], category: "Inkomen", date: date! }];
  }
  const year = +(all.match(/\b(20\d{2})\b/)?.[1] || new Date().getFullYear());
  const out: { type: "income" | "expense"; title: string; amount: number; category: string; date: string }[] = [];
  let cols: Col[] | null = null,
    current: string | null = null;
  for (const raw of lines) {
    // Losse tekens (−, +, €) horen bij het volgende fragment.
    const items: PdfItem[] = [];
    for (const it of raw) {
      const prev = items[items.length - 1];
      if (prev && /^[-+−–€]+$/.test(prev.s)) items[items.length - 1] = { s: prev.s + it.s, x: prev.x, w: it.x + it.w - prev.x };
      else items.push(it);
    }
    const text = items.map((i) => i.s).join(" ");
    const header = headerOf(items);
    if (header && !items.some((i) => amountOf(i.s))) { cols = header; continue; }
    if (/(begin|eind|openings|slot)saldo|totaal|total\b|saldo (per|op|na)/i.test(text)) continue;
    const found = findDate(text, year, true);
    const amounts = items.map((i) => ({ i, a: amountOf(i.s) })).filter((x) => x.a);
    if (found?.iso && !amounts.length) { current = found.iso; continue; }
    const date = found?.iso || current;
    if (!amounts.length || !date) continue;
    let pick: { i: PdfItem; a: { value: number; sign: number } } | undefined;
    let type: "income" | "expense" = "expense";
    if (cols) {
      const near = amounts.map((x) => ({ x, col: cols!.reduce((b, c) => Math.abs(c.c - (x.i.x + x.i.w / 2)) < Math.abs(b.c - (x.i.x + x.i.w / 2)) ? c : b) }))
        .find((n) => n.col.kind !== "balance");
      if (!near) continue;
      pick = near.x as typeof pick;
      type = near.col.kind === "in" ? "income" : near.col.kind === "out" ? "expense" : near.x.a!.sign < 0 ? "expense" : "income";
    } else {
      pick = amounts[0] as typeof pick;
      const sign = pick!.a.sign;
      type = sign < 0 ? "expense" : sign > 0 ? "income" : /\b(bij|credit|cr)\b/i.test(text) && !/\baf\b/i.test(text) ? "income" : "expense";
    }
    const amount = Math.abs(pick!.a.value);
    if (!amount) continue;
    const title = items
      .filter((i) => i !== pick!.i && !amountOf(i.s))
      .map((i) => i.s)
      .join(" ")
      .replace(found?.raw || "\u0000", "")
      .replace(/\b(af|bij)\b/gi, "")
      .replace(/\s+/g, " ")
      .replace(/^[\s·|,;:-]+|[\s·|,;:-]+$/g, "")
      .slice(0, 120) || "Transactie";
    out.push({ type, title, amount, category: categorize(title, type === "income"), date });
  }
  return out;
}
// Tekstregels (zonder kolomposities), o.a. voor tests.
export const fromPdfLines = (lines: string[]) =>
  fromPdfItems(lines.map((l) => l.split(/\s{2,}/).map((s, i) => ({ s, x: i * 150, w: 100 }))));
export async function readStatement(file: File) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return fromPdfItems(await pdfLines(await file.arrayBuffer()));
  if (/\.xlsx?$/.test(name)) {
    const { readSheet } = await import("read-excel-file/browser");
    return fromTable((await readSheet(file)) as unknown[][]);
  }
  const buf = await file.arrayBuffer();
  let text = new TextDecoder("utf-8").decode(buf);
  if (text.includes("�")) text = new TextDecoder("windows-1252").decode(buf);
  return fromTable(parseCsv(text));
}
// Vingerafdruk + volgnummer voor identieke regels binnen één bestand.
export function withRefs<T extends { date: string; amount: number; type: string; title: string }>(items: T[]) {
  const seen = new Map<string, number>();
  return items.map((d) => {
    const base = `${d.date}|${d.type === "expense" ? -d.amount : d.amount}|${norm(d.title).slice(0, 80)}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return { ...d, ref: `${base}|${n}` };
  });
}
