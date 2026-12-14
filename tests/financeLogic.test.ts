import { describe, expect, it } from "vitest";
import { fromPdfItems, fromPdfLines, fromTable, parseAmount, parseCsv, withRefs } from "../src/financeImport";
import { occurrences, projection } from "../src/Finance";
const tx = (p: object) => ({ id: crypto.randomUUID(), title: "x", category: "Overig", ref: null, repeat: "none", ...p }) as never;
describe("financiën", () => {
  it("herkent bedragen, ING-CSV, categorieën en dubbele regels", () => {
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("-12,50")).toBe(-12.5);
    expect(parseAmount("€ 9.99")).toBe(9.99);
    const csv = `"Datum";"Naam / Omschrijving";"Rekening";"Af Bij";"Bedrag (EUR)"\n"20261201";"Albert Heijn 1234";"NL01";"Af";"23,45"\n"20261125";"Werkgever BV salaris";"NL01";"Bij";"2.100,00"\n"20261201";"Albert Heijn 1234";"NL01";"Af";"23,45"`;
    const rows = withRefs(fromTable(parseCsv(csv)));
    expect(rows.map((r) => [r.type, r.amount, r.category, r.date])).toEqual([
      ["expense", 23.45, "Boodschappen", "2026-12-01"],
      ["income", 2100, "Inkomen", "2026-11-25"],
      ["expense", 23.45, "Boodschappen", "2026-12-01"],
    ]);
    expect(new Set(rows.map((r) => r.ref)).size).toBe(3);
    expect(fromPdfLines(["Loonstrook november", "Loonheffing  312,00", "Netto uit te betalen  1.987,65", "Datum 25-11-2026"])).toEqual([
      { type: "income", title: "Salaris", amount: 1987.65, category: "Inkomen", date: "2026-11-25" },
    ]);
  });
  it("rekent herhalingen en verwacht saldo vanaf het laatste banksaldo", () => {
    const rent = tx({ type: "expense", amount: 800, date: "2026-01-31", repeat: "monthly" });
    expect(occurrences(rent, "2026-01-31", "2026-04-30")).toEqual(["2026-02-28", "2026-03-31", "2026-04-30"]);
    const at = projection([
      tx({ type: "balance", amount: 1000, date: "2026-02-01" }),
      rent,
      tx({ type: "income", amount: 2000, date: "2026-02-25", repeat: "monthly" }),
      tx({ type: "expense", amount: 50, date: "2026-01-15" }),
    ]);
    expect(at("2026-02-28")).toBe(2200);
    expect(at("2026-03-31")).toBe(3400);
  });
  it("herkent PDF-afschriften met datumkoppen, Af/Bij-kolommen en tekens", () => {
    const it = (s: string, x: number, w = 60) => ({ s, x, w });
    const rows = fromPdfItems([
      [it("Datum", 10), it("Omschrijving", 80), it("Af", 300, 30), it("Bij", 400, 30), it("Saldo", 500, 40)],
      [it("Beginsaldo", 80), it("1.000,00", 500)],
      [it("maandag 1 december 2026", 10, 200)],
      [it("Albert Heijn", 80), it("23,45", 290, 40), it("976,55", 500)],
      [it("5 dec 2026", 10), it("Salaris Werkgever", 80), it("2.100,00", 380, 50), it("3.076,55", 500)],
      [it("08-12-2026", 10), it("Netflix", 80), it("-", 290, 5), it("13,99", 296, 30)],
    ]);
    expect(rows.map((r) => [r.title, r.type, r.amount, r.date])).toEqual([
      ["Albert Heijn", "expense", 23.45, "2026-12-01"],
      ["Salaris Werkgever", "income", 2100, "2026-12-05"],
      ["Netflix", "expense", 13.99, "2026-12-08"],
    ]);
  });
});
