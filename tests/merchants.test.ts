import { describe, expect, it } from "vitest";
import { learned, normCategory, parseDescription } from "../src/merchants";
import { budget, monthSpending } from "../src/budget";
import { occurrences } from "../src/Finance";
import type { Row } from "../src/domain";
type Tx = Row<"transactions">;
let n = 0;
const tx = (p: Partial<Tx>): Tx => ({ id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, type: "expense", title: "X", amount: 10, category: "Overig", date: "2026-12-01", repeat: "none", ref: null, ...p });

describe("herkenning van tegenpartijen", () => {
  it("leest ABN AMRO/SEPA-, betaalpas- en providerformaten", () => {
    expect(parseDescription("/TRTP/SEPA Incasso algemeen doorlopend/CSID/NL12ZZZ/NAME/Ziggo Services BV/MARF/123/REMI/Factuur 12/IBAN/NL00ABNA0123456789/BIC/ABNANL2A/EREF/9")).toMatchObject({ title: "Ziggo", category: "Abonnementen", kind: "debit" });
    expect(parseDescription("BEA, Betaalpas  ALBERT HEIJN 1234,PAS123 NR:ABC, 01.12.26/12:34 EINDHOVEN")).toMatchObject({ title: "Albert Heijn", category: "Boodschappen", kind: "card" });
    expect(parseDescription("/TRTP/iDEAL/IBAN/NL00/BIC/X/NAME/Thuisbezorgd.nl via Adyen/REMI/Bestelling 88/EREF/1").title).toBe("Thuisbezorgd");
    expect(parseDescription("/TRTP/iDEAL/IBAN/NL00/BIC/X/NAME/Stichting Mollie Payments/REMI/Bol.com bestelling 4471/EREF/1")).toMatchObject({ title: "bol", category: "Winkelen" });
    expect(parseDescription("GEA, Betaalpas  GELDAUTOMAAT EINDHOVEN,PAS123").category).toBe("Overig");
  });
  it("scheidt overboekingen, terugbetalingen en onbekende posten", () => {
    expect(parseDescription("/TRTP/SEPA OVERBOEKING/IBAN/NL00/NAME/J Jansen/REMI/Tikkie pizza", true).category).toBe("Terugbetaling");
    expect(parseDescription("/TRTP/SEPA OVERBOEKING/IBAN/NL00/NAME/T Vroomans/REMI/Naar spaarrekening").category).toBe("Overboeking");
    expect(parseDescription("/TRTP/SEPA OVERBOEKING/IBAN/NL00/NAME/DUO/REMI/Studiefinanciering", true).category).toBe("Inkomen");
    expect(parseDescription("Onbekende Winkel Xyz").category).toBe("Te controleren");
    expect(normCategory("Eten & drinken")).toBe("Horeca");
  });
  it("onthoudt handmatige correcties per tegenpartij", () => {
    const memory = learned([tx({ title: "Kapsalon Knip", category: "Winkelen", date: "2026-11-01" }), tx({ title: "Kapsalon Knip", category: "Sport & gezondheid", date: "2026-12-01" })]);
    expect(memory("Kapsalon knip", "expense")).toBe("Sport & gezondheid");
    expect(memory("Iets anders", "expense")).toBeUndefined();
  });
});
describe("maandbudget", () => {
  it("telt alleen handmatige inkomsten en vaste lasten één keer", () => {
    const rows = [
      tx({ type: "income", title: "Stufi", amount: 500, repeat: "monthly", category: "Inkomen" }),
      tx({ type: "income", title: "Werk", amount: 300, date: "2026-12-20", category: "Inkomen" }),
      tx({ type: "income", title: "Salaris", amount: 999, date: "2026-12-21", category: "Inkomen", ref: "eb:1" }),
      tx({ title: "Huur", amount: 400, repeat: "monthly", date: "2026-01-03", category: "Wonen" }),
      tx({ title: "Huur", amount: 400, date: "2026-12-03", category: "Wonen", ref: "eb:2" }),
      tx({ title: "Albert Heijn", amount: 50, date: "2026-12-05", category: "Boodschappen", ref: "eb:3" }),
      tx({ title: "Spaarrekening", amount: 100, date: "2026-12-06", category: "Overboeking", ref: "eb:4" }),
      tx({ type: "income", title: "Tikkie", amount: 10, date: "2026-12-07", category: "Terugbetaling", ref: "eb:5" }),
    ];
    expect(budget(rows, "2026-12", occurrences)).toEqual({ recurring: 500, fixed: 400, diff: 100, work: 300, available: 400, other: 50, refunds: 10, remaining: 360 });
    const spend = monthSpending(rows, "2026-12", occurrences);
    expect(spend.map((s) => [s.t.title, s.amount])).toEqual([["Huur", 400], ["Albert Heijn", 50]]);
  });
});
