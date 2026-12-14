// Terugkeer van de bank (?code&state=eb-…) opvangen vóórdat Supabase de URL leest,
// zodat de bankcode nooit als inlogcode wordt gebruikt. Daarna de URL opschonen.
export type BankReturn = { code?: string; state: string; error?: string };
function capture(): BankReturn | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const state = q.get("state") || "";
  if (!/^eb-[0-9a-f-]{36}$/.test(state)) return null;
  history.replaceState(null, "", "/financien");
  return { state, code: q.get("code") || undefined, error: q.get("error") || undefined };
}
export const bankReturn = capture();
