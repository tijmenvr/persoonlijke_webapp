import { useEffect, useRef, useState } from "react";
import { Link2, RefreshCw, Unlink } from "lucide-react";
import { bankReturn, supabase, useStore } from "./store";
import { id, today } from "./domain";
import { bankChanges, isTest } from "./bankIngest";
import type { BankSync } from "./bankIngest";

type Status = { allowed: boolean; env?: "sandbox" | "production"; linked?: boolean; last_sync?: string | null };
let pendingReturn = bankReturn;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw Error("Niet verbonden.");
  const { data, error } = await supabase.functions.invoke("bank", { body });
  if (error) {
    const msg = await (error as { context?: Response }).context?.json?.().then((j: { error?: string }) => j.error).catch(() => "");
    throw Error(msg || "Bank niet bereikbaar.");
  }
  return data as T;
}

export default function BankCard() {
  const { rows, batch, userId } = useStore();
  const [st, setSt] = useState<Status | null>(null),
    [busy, setBusy] = useState(""),
    [err, setErr] = useState("");
  const txs = useRef(rows.transactions);
  txs.current = rows.transactions;

  function apply(r: BankSync & { skipped?: boolean }) {
    if (r.skipped) return;
    const out = bankChanges(r, txs.current, id, today());
    if (out.length) batch(out.map((t) => ({ kind: "transactions" as const, id: t.id, data: t })));
  }
  // Testgegevens nooit tussen echte gegevens laten staan.
  function purgeTest() {
    const test = txs.current.filter((t) => isTest(t.ref));
    if (test.length) batch(test.map((t) => ({ kind: "transactions" as const, id: t.id, data: null })));
  }
  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function sync(manual: boolean) {
    const r = await call<BankSync & { skipped?: boolean; last_sync?: string }>({ action: "sync", manual });
    apply(r);
    if (r.last_sync) setSt((s) => s && { ...s, last_sync: r.last_sync });
  }

  useEffect(() => {
    if (!supabase || userId === "local-demo") return;
    void run("", async () => {
      const ret = pendingReturn;
      pendingReturn = null;
      if (ret?.error) throw Error("Koppelen geannuleerd.");
      if (ret?.code) await call({ action: "finish", code: ret.code, state: ret.state });
      const s = await call<Status>({ action: "status" });
      setSt(s);
      if (!s.allowed) return;
      if (s.env === "production") purgeTest();
      if (s.linked) await sync(!!ret?.code);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  if (!st?.allowed) return err && bankReturn ? <p className="error">{err}</p> : null;
  const time = st.last_sync && new Date(st.last_sync).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <section className="card bank-card">
      <div className="row">
        <span className="grow">
          <strong>ABN AMRO {st.env === "sandbox" && <em className="badge">Test</em>}</strong>
          <small className="muted">{busy || (st.linked ? (time ? `Bijgewerkt ${time}` : "Gekoppeld") : "Niet gekoppeld")}</small>
        </span>
        {st.linked ? (
          <>
            <button className="icon" aria-label="Bank synchroniseren" disabled={!!busy} onClick={() => run("Bijwerken…", () => sync(true))}>
              <RefreshCw size={18} />
            </button>
            <button
              className="icon"
              aria-label="Bank ontkoppelen"
              disabled={!!busy}
              onClick={() =>
                confirm("Bankkoppeling verwijderen?") &&
                run("Ontkoppelen…", async () => {
                  await call({ action: "disconnect" });
                  purgeTest();
                  setSt({ ...st, linked: false, last_sync: null });
                })
              }
            >
              <Unlink size={18} />
            </button>
          </>
        ) : (
          <button
            className="primary"
            disabled={!!busy}
            onClick={() =>
              run("Doorsturen…", async () => {
                const { url } = await call<{ url: string }>({ action: "start" });
                if (!/^https:\/\//.test(url)) throw Error("Ongeldige bankpagina.");
                location.assign(url);
              })
            }
          >
            <Link2 size={16} /> Koppelen
          </button>
        )}
      </div>
      {err && <p className="error">{err}</p>}
    </section>
  );
}
