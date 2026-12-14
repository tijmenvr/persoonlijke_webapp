import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { apply, asUser, change, createDatabase, get, userB } from "./database";
const tx = (ref: string | null) => ({
  id: randomUUID(),
  type: "expense",
  title: "Huur",
  amount: 850,
  category: "Wonen",
  date: "2026-12-01",
  repeat: "monthly",
  ref,
});
describe("financiën, bucketlist en boeken", () => {
  it("slaat nieuwe soorten op, voorkomt dubbele imports en scheidt accounts", async () => {
    const db = await createDatabase();
    await asUser(db);
    const a = tx("ing:2026-12-01:-850:huur"),
      dup = tx("ing:2026-12-01:-850:huur");
    const place = {
      id: randomUUID(),
      country: "Japan",
      place: "Kyoto",
      status: "planned",
      budget: 2500,
      note: "",
      photo: null,
      lat: 35,
      lng: 135.7,
      date: null,
    };
    const book = {
      id: randomUUID(),
      title: "Boek",
      author: "",
      pages: 200,
      page: 40,
      note: "",
      status: "unfinished",
      readDate: null,
      cover: "data:image/jpeg;base64,AAAA",
    };
    const data = (await apply(db, [
      change("transactions", a),
      change("transactions", dup),
      change("destinations", place),
      change("books", book),
    ])) as Record<string, unknown[]>;
    expect(data.transactions).toHaveLength(1);
    expect(data.destinations).toEqual([place]);
    expect(data.books).toEqual([book]);
    await expect(
      apply(db, [change("transactions", { ...tx(null), repeat: "daily" })]),
    ).rejects.toThrow();
    await asUser(db, userB);
    const other = (await get(db)) as Record<string, unknown[]>;
    expect(other.transactions).toEqual([]);
    expect(other.destinations).toEqual([]);
  });
});
