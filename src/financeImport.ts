// Lokale herkenning van bankafschriften (CSV/Excel/PDF) en loonstroken (PDF).
import { pdfText } from "./files";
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
export function fromPdfLines(lines: string[]) {
  const all = lines.join("\n").toLowerCase();
  // Loonstrook: één inkomstenregel met het nettobedrag.
  if (/loonstrook|salarisstrook|loonheffing|bruto ?loon/.test(all)) {
    const line = lines.find((l) =>
      /netto ?(loon|salaris|uit te betalen)|uit te betalen|uitbetaald/i.test(l),
    );
    const amounts = (line?.match(/-?\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+\.\d{2}/g) || [])
      .map(parseAmount)
      .filter((n): n is number => n !== null && n > 0);
    const date =
      lines.map((l) => l.match(/\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{4}-\d{2}-\d{2}/)?.[0])
        .map((d) => parseDate(d))
        .filter(Boolean)
        .pop() || new Date().toISOString().slice(0, 10);
    if (amounts.length)
      return [
        {
          type: "income" as const,
          title: "Salaris",
          amount: amounts[amounts.length - 1],
          category: "Inkomen",
          date: date!,
        },
      ];
  }
  const table = lines
    .filter((l) => /\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}-\d{2}-\d{2}/.test(l) && /\d,\d{2}|\d\.\d{2}/.test(l))
    .map((l) => l.split(/\s{2,}/));
  return fromTable(table);
}
export async function readStatement(file: File) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return fromPdfLines(await pdfText(await file.arrayBuffer()));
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
