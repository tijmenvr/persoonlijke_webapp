import { describe, expect, it } from "vitest";
import { bankChanges, isDuplicate } from "../src/bankIngest";
import { readFile } from "node:fs/promises";
import type { Row } from "../src/domain";
type Tx = Row<"transactions">;
let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const tx = (p: Partial<Tx>): Tx => ({ id: newId(), type: "expense", title: "X", amount: 10, category: "Overig", date: "2026-12-01", repeat: "none", ref: null, ...p });

describe("bankverwerking", () => {
  it("herkent dubbelen tussen bestandsimport en bank, niet binnen dezelfde bron", () => {
    const file = tx({ ref: "2026-12-01|-10|albert heijn|1" });
    expect(isDuplicate({ ref: "eb:abc", date: "2026-12-02", amount: 10, type: "expense" }, [file])).toBe(true);
    expect(isDuplicate({ ref: "eb:abc", date: "2026-12-05", amount: 10, type: "expense" }, [file])).toBe(false);
    expect(isDuplicate({ ref: "eb:x2", date: "2026-12-01", amount: 10, type: "expense" }, [tx({ ref: "eb:x1" })])).toBe(false);
    expect(isDuplicate({ ref: "eb:x1", date: "2026-12-01", amount: 10, type: "expense" }, [tx({ ref: "eb:x1" })])).toBe(true);
  });
  it("maakt saldo, categorieën en vaste lasten; sandbox apart gemarkeerd", () => {
    const months = ["2026-09-01", "2026-10-01", "2026-11-01", "2026-12-01"];
    const out = bankChanges(
      {
        env: "sandbox",
        balance: { amount: 1234.5, date: "2026-12-14" },
        transactions: [
          ...months.map((d, i) => ({ id: "huur" + i, date: d, amount: -875, title: "Woonstichting Huur" })),
          { id: "ah", date: "2026-12-10", amount: -23.45, title: "Albert Heijn 1234" },
        ],
      },
      [],
      newId,
      "2026-12-14",
    );
    expect(out.every((t) => t.ref!.startsWith("ebs:"))).toBe(true);
    expect(out.find((t) => t.type === "balance")?.amount).toBe(1234.5);
    expect(out.find((t) => t.ref === "ebs:ah")?.category).toBe("Boodschappen");
    const rule = out.find((t) => t.repeat === "monthly")!;
    expect(rule).toMatchObject({ amount: 875, date: "2027-01-01", category: "Wonen" });
    // Tweede synchronisatie: niets dubbel, saldo bijgewerkt op dezelfde regel.
    const again = bankChanges({ env: "sandbox", balance: { amount: 1000, date: "2026-12-14" }, transactions: [{ id: "ah", date: "2026-12-10", amount: -23.45, title: "Albert Heijn" }] }, out, newId, "2026-12-14");
    expect(again).toEqual([{ ...out.find((t) => t.type === "balance")!, amount: 1000 }]);
  });
  it("Edge Function bevat geen betaalfuncties en geen sleutels", async () => {
    const src = await readFile(new URL("../supabase/functions/bank/index.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\/payments|payment_type|BEGIN (RSA )?PRIVATE KEY-----\s*[A-Za-z0-9+/]/);
    expect(src).toMatch(/user\.id !== owner/);
  });
});
import { asUser, createDatabase } from "./database";
it("banktabellen zijn onbereikbaar voor ingelogde en anonieme gebruikers", async () => {
  const db = await createDatabase();
  await asUser(db);
  for (const t of ["bank_links", "bank_states"])
    await expect(db.query(`select * from public.${t}`)).rejects.toThrow(/permission denied/);
  await db.exec("reset role; set role anon;");
  await expect(db.query("select * from public.bank_links")).rejects.toThrow(/permission denied/);
});
