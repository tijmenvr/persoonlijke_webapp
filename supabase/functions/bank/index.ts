// Enable Banking — uitsluitend Account Information (leestoegang). Geen betaalfuncties.
// Secrets (Supabase → Edge Functions → Secrets): ENABLE_BANKING_PRIVATE_KEY, ENABLE_BANKING_APP_ID,
// ENABLE_BANKING_ENV (sandbox|production), BANK_OWNER_ID, ALLOWED_ORIGINS, BANK_REDIRECT_URL.
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://api.enablebanking.com";
const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const MODE = env("ENABLE_BANKING_ENV", "sandbox") === "production" ? "production" : "sandbox";
const REDIRECT = env("BANK_REDIRECT_URL", "https://persoonlijke-webapp.netlify.app/");
const ORIGINS = env("ALLOWED_ORIGINS", "https://persoonlijke-webapp.netlify.app").split(",").map((s) => s.trim());
const AUTO_MS = 6 * 3600e3, MANUAL_MS = 15 * 60e3;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

let signing: CryptoKey | null = null;
const b64url = (b: Uint8Array | string) =>
  btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
async function jwt() {
  if (!signing) {
    const pem = env("ENABLE_BANKING_PRIVATE_KEY").replace(/-----[^-]+-----|\s/g, "");
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    signing = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  }
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ typ: "JWT", alg: "RS256", kid: env("ENABLE_BANKING_APP_ID") }));
  const body = b64url(JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 300 }));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signing, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}
class Fail extends Error { constructor(msg: string, public status = 400) { super(msg); } }
async function eb(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(API + path, {
    method: init.method || "GET",
    headers: { Authorization: `Bearer ${await jwt()}`, "Content-Type": "application/json", ...init.headers },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Alleen status + foutcode loggen, nooit tokens of rekeninggegevens.
    console.error("enablebanking", res.status, data?.error ?? "");
    throw new Fail(res.status === 401 || res.status === 403 ? "Koppeling verlopen. Koppel opnieuw." : "Bank tijdelijk niet bereikbaar.", 502);
  }
  return data;
}

function cors(req: Request) {
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
    "Cache-Control": "no-store",
  };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
type BankTx = { id: string; date: string; amount: number; title: string; raw: string };

async function sync(link: Record<string, any>, req: Request, manual: boolean) {
  const since = link.last_sync ? Date.now() - new Date(link.last_sync).getTime() : Infinity;
  if (since < (manual ? MANUAL_MS : AUTO_MS)) return { skipped: true, last_sync: link.last_sync };
  const psu: Record<string, string> = {};
  const want: string[] = link.psu_headers || [];
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  const have: Record<string, string> = { "psu-ip-address": ip, "psu-user-agent": req.headers.get("user-agent") || "" };
  // Alle verplichte PSU-headers of geen enkele (anders weigert de bank).
  if (manual && want.length && want.every((h) => have[h.toLowerCase()])) for (const h of want) psu[h] = have[h.toLowerCase()];
  const uid = encodeURIComponent(link.account_uid);
  const bal = await eb(`/accounts/${uid}/balances`, { headers: psu });
  const order = ["CLAV", "ITAV", "ITBD", "CLBD", "XPCD", "OTHR"];
  const b = [...(bal.balances || [])].sort((x, y) => order.indexOf(x.balance_type) - order.indexOf(y.balance_type))[0];
  const from = new Date(link.last_sync ? new Date(link.last_sync).getTime() - 10 * 864e5 : Date.now() - 90 * 864e5);
  const txs: BankTx[] = [];
  let key = "";
  for (let page = 0; page < 20; page++) {
    const q = new URLSearchParams({ date_from: iso(from) });
    if (key) q.set("continuation_key", key);
    const r = await eb(`/accounts/${uid}/transactions?${q}`, { headers: psu });
    for (const t of r.transactions || []) {
      if (t.status && t.status !== "BOOK") continue;
      const amt = Number(t.transaction_amount?.amount);
      const date = t.booking_date || t.value_date || t.transaction_date;
      if (!Number.isFinite(amt) || !date) continue;
      const credit = t.credit_debit_indicator === "CRDT";
      const party = credit ? t.debtor?.name : t.creditor?.name;
      const info = (t.remittance_information || []).join(" ");
      const title = String(party || info || (credit ? "Bijschrijving" : "Afschrijving")).replace(/\s+/g, " ").trim().slice(0, 200);
      const id = String(t.entry_reference || t.transaction_id || `${date}|${amt}|${title}`).slice(0, 150);
      const code = [t.bank_transaction_code?.description, t.bank_transaction_code?.code].filter(Boolean).join(" ");
      const raw = [party, info, code].filter(Boolean).join(" · ").replace(/\s+/g, " ").slice(0, 500);
      txs.push({ id, date, amount: credit ? Math.abs(amt) : -Math.abs(amt), title, raw });
    }
    key = r.continuation_key || "";
    if (!key) break;
  }
  const last_sync = new Date().toISOString();
  await db.from("bank_links").update({ last_sync }).eq("user_id", link.user_id);
  return {
    last_sync,
    balance: b ? { amount: Number(b.balance_amount?.amount), date: (b.reference_date || last_sync).slice(0, 10) } : null,
    transactions: txs,
  };
}

Deno.serve(async (req) => {
  const headers = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { headers });
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
  try {
    if (req.method !== "POST") throw new Fail("Niet toegestaan", 405);
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
    const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } };
    const user = auth.user;
    if (!user) throw new Fail("Log opnieuw in.", 401);
    const owner = env("BANK_OWNER_ID");
    // Bankkoppeling voorlopig alleen voor de eigenaar met bevestigd e-mailadres.
    if (!owner || user.id !== owner || !user.email_confirmed_at) return reply({ allowed: false });
    const { action, code, state, manual } = await req.json().catch(() => ({}));
    const { data: link } = await db.from("bank_links").select("*").eq("user_id", user.id).maybeSingle();

    if (action === "status")
      return reply({ allowed: true, env: MODE, linked: !!link && link.env === MODE, last_sync: link?.last_sync ?? null, valid_until: link?.valid_until ?? null });

    if (action === "start") {
      const list: any[] = (await eb(`/aspsps?country=NL`)).aspsps || [];
      // Productie: uitsluitend ABN AMRO. Sandbox: ABN AMRO of anders de testbank.
      const aspsp = list.find((a) => /abn ?amro/i.test(a.name)) ||
        (MODE === "sandbox" ? list.find((a) => /mock|sandbox|test/i.test(a.name)) || list[0] : null);
      if (!aspsp) throw new Fail("ABN AMRO is nu niet beschikbaar.", 502);
      if (MODE === "sandbox") console.log("sandbox aspsp:", aspsp.name, "| beschikbaar:", list.map((a) => a.name).join(", ").slice(0, 500));
      const days = Math.min(90, Math.floor((aspsp.maximum_consent_validity || 7776000) / 86400));
      const st = `eb-${crypto.randomUUID()}`;
      await db.from("bank_states").delete().eq("user_id", user.id);
      const { error } = await db.from("bank_states").insert({ state: st, user_id: user.id });
      if (error) throw new Fail("Probeer het opnieuw.", 500);
      const r = await eb("/auth", {
        method: "POST",
        body: {
          access: { valid_until: new Date(Date.now() + days * 864e5).toISOString() },
          aspsp: { name: aspsp.name, country: aspsp.country },
          state: st,
          redirect_url: REDIRECT,
          psu_type: "personal",
        },
      });
      return reply({ url: r.url });
    }

    if (action === "finish") {
      if (typeof code !== "string" || typeof state !== "string" || !/^eb-[0-9a-f-]{36}$/.test(state)) throw new Fail("Ongeldige terugkoppeling.");
      // Eenmalige state: hoort bij deze gebruiker, ongebruikt, max. 15 minuten oud.
      const { data: used } = await db.from("bank_states").update({ used: true })
        .eq("state", state).eq("user_id", user.id).eq("used", false)
        .gt("created_at", new Date(Date.now() - 15 * 60e3).toISOString()).select("state");
      if (!used?.length) throw new Fail("Koppelen verlopen. Probeer opnieuw.");
      const s = await eb("/sessions", { method: "POST", body: { code } });
      const acc = s.accounts?.[0];
      if (!acc?.uid) throw new Fail("Geen rekening ontvangen.", 502);
      const list = await eb(`/aspsps?country=NL`).catch(() => ({}));
      const meta = (list.aspsps || []).find((a: any) => a.name === s.aspsp?.name);
      if (link?.session_id) await eb(`/sessions/${encodeURIComponent(link.session_id)}`, { method: "DELETE" }).catch(() => {});
      await db.from("bank_links").upsert({
        user_id: user.id, env: MODE, session_id: s.session_id, account_uid: acc.uid,
        psu_headers: meta?.required_psu_headers || [], valid_until: s.access?.valid_until ?? null, last_sync: null,
      });
      await db.from("bank_states").delete().eq("user_id", user.id);
      return reply({ linked: true, env: MODE });
    }

    if (action === "sync") {
      if (!link || link.env !== MODE) throw new Fail("Geen bank gekoppeld.");
      return reply({ env: MODE, ...(await sync(link, req, manual === true)) });
    }

    if (action === "disconnect") {
      if (link?.session_id) await eb(`/sessions/${encodeURIComponent(link.session_id)}`, { method: "DELETE" }).catch(() => {});
      await db.from("bank_links").delete().eq("user_id", user.id);
      return reply({ linked: false });
    }
    throw new Fail("Onbekende actie.");
  } catch (e) {
    const f = e instanceof Fail ? e : new Fail("Er ging iets mis.", 500);
    if (!(e instanceof Fail)) console.error("bank", (e as Error)?.name);
    return reply({ error: f.message }, f.status);
  }
});
