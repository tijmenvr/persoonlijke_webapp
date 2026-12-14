import { bankReturn } from "./bankRedirect";
import { rejectImplicitAuthLink } from "./authLinks";
import { syncErrorMessage } from "./syncErrors";
import { missingCatalog } from "./library";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createClient } from "@supabase/supabase-js";
import { ZodError } from "zod";
import type { Session } from "@supabase/supabase-js";
import { emptyRows, id, kinds, schemas, validateRelations } from "./domain";
import type { Kind, Row, Rows } from "./domain";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const authLinkRejected = rejectImplicitAuthLink();
export { bankReturn };
export const supabase =
  url && key && key !== "VUL_HIER_JE_PUBLISHABLE_KEY_IN"
    ? createClient(url, key, { auth: { flowType: "pkce" } })
    : null;
export type Change = {
  opId: string;
  kind: Kind;
  id: string;
  data: unknown | null;
};
type Cache = { rows: Rows; pending: Change[] };
export function overlay(rows: Rows, pending: Change[]): Rows {
  const next = structuredClone(rows);
  for (const p of pending) {
    const list = next[p.kind] as { id: string }[];
    const i = list.findIndex((r) => r.id === p.id);
    if (i >= 0) {
      if (p.data) list[i] = p.data as { id: string };
      else list.splice(i, 1);
    } else if (p.data) list.push(p.data as { id: string });
  }
  return next;
}
const Context = createContext<{
  rows: Rows;
  save: <K extends Kind>(kind: K, row: Row<K>) => void;
  remove: (kind: Kind, id: string) => void;
  batch: (changes: { kind: Kind; id: string; data: unknown | null }[]) => void;
  importRows: (rows: Rows) => Promise<void>;
  status: string;
  error: string;
  feedback: string;
  notice: (s: string) => void;
  demo: boolean;
  userId: string;
  logout: () => Promise<void>;
}>(null!);
export const useStore = () => useContext(Context);
export function DataProvider({
  session,
  demo,
  exit,
  children,
}: {
  session: Session | null;
  demo: boolean;
  exit: () => void;
  children: ReactNode;
}) {
  const userId = session?.user.id || "local-demo";
  const cacheKey = `progressie:v1:${url || "demo"}:${userId}`;
  const read = (): Cache => {
    try {
      const c = JSON.parse(
        localStorage.getItem(cacheKey) ||
          (demo
            ? localStorage.getItem("progressie:v1:demo:local-demo")
            : null) ||
          "null",
      );
      if (c) return { ...c, rows: { ...emptyRows(), ...c.rows } };
    } catch {}
    const rows = emptyRows();
    return { rows, pending: [] };
  };
  const current = useRef<Cache>(read());
  const [rows, setRows] = useState(current.current.rows);
  const [status, setStatus] = useState("Gegevens laden…");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const busy = useRef(false),
    alive = useRef(true),
    failures = useRef(0),
    retry = useRef<ReturnType<typeof setTimeout>>(undefined);
  const controller = useRef(new AbortController());
  function clearAccountCache() {
    localStorage.removeItem(cacheKey);
    for (const key of Object.keys(localStorage))
      if (key.startsWith(`progressie:timer:${userId}:`))
        localStorage.removeItem(key);
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(`progressie:view:${userId}:`))
        sessionStorage.removeItem(key);
  }
  async function ownedRpc(
    name: "get_progress" | "apply_changes",
    args?: { changes: Change[] },
  ) {
    const { data, error } = await supabase!.auth.getSession();
    if (
      error ||
      !alive.current ||
      controller.current.signal.aborted ||
      data.session?.user.id !== userId
    )
      throw Error(
        "Je sessie is veranderd of verlopen. Log opnieuw in; lokale wijzigingen blijven bij het oorspronkelijke account.",
      );
    const result = await supabase!
      .rpc(name, args)
      .setHeader("Authorization", `Bearer ${data.session.access_token}`)
      .abortSignal(controller.current.signal);
    if (!alive.current || controller.current.signal.aborted)
      throw new DOMException("Account gesloten", "AbortError");
    if (result.status === 401)
      throw Error(
        "Je sessie is verlopen of geweigerd. Log opnieuw in; je wijzigingen blijven lokaal bewaard bij dit account.",
      );
    return result;
  }
  function persist(c: Cache) {
    if (!alive.current) return;
    localStorage.setItem(cacheKey, JSON.stringify(c));
    current.current = c;
    setRows(c.rows);
  }
  async function sync() {
    if (busy.current || !alive.current) return;
    if (demo) {
      setStatus("Lokaal bewaard");
      return;
    }
    if (!navigator.onLine) {
      setStatus("Lokaal bewaard · offline");
      return;
    }
    busy.current = true;
    let succeeded = false;
    try {
      const pending = [...current.current.pending];
      setStatus(pending.length ? "Synchroniseren…" : "Gegevens ophalen…");
      const result = pending.length
        ? await ownedRpc("apply_changes", { changes: pending })
        : await ownedRpc("get_progress");
      if (result.error) throw result.error;
      if (!alive.current) return;
      const remote = { ...emptyRows(), ...result.data } as Rows;
      const sent = new Set(pending.map((p) => p.opId));
      const remaining = current.current.pending.filter(
        (p) => !sent.has(p.opId),
      );
      persist({ rows: overlay(remote, remaining), pending: remaining });
      succeeded = true;
      failures.current = 0;
      setStatus(remaining.length ? "Lokaal bewaard" : "Gesynchroniseerd");
      setError("");
      if (!remaining.length && missingCatalog(remote.exercises).length)
        batch(
          missingCatalog(current.current.rows.exercises).map((e) => ({
            kind: "exercises",
            id: e.id,
            data: e,
          })),
        );
    } catch (e) {
      if (alive.current) {
        setStatus("Lokaal bewaard · synchronisatie mislukt");
        // Netwerkfouten worden stil opnieuw geprobeerd; alleen bij een sessie-,
        // schema- of herhaalde serverfout moet de gebruiker iets doen.
        const err = e as { name?: string; code?: string; message?: string };
        const network =
          !navigator.onLine ||
          err?.name === "AbortError" ||
          e instanceof TypeError ||
          /fetch|network|load failed/i.test(err?.message || "");
        const session = /sessie/i.test(err?.message || "");
        // Ontbrekend schema vraagt direct actie van de eigenaar.
        const schema = err?.code === "PGRST202" || err?.code === "PGRST205";
        failures.current++;
        if (session || schema || (!network && failures.current >= 3))
          setError(session ? err.message! : syncErrorMessage(e));
        clearTimeout(retry.current);
        retry.current = setTimeout(
          () => void sync(),
          Math.min(60000, 2000 * 2 ** Math.min(failures.current, 5)),
        );
      }
    } finally {
      busy.current = false;
      if (succeeded && alive.current && current.current.pending.length)
        queueMicrotask(() => void sync());
    }
  }
  function batch(changes: { kind: Kind; id: string; data: unknown | null }[]) {
    if (!alive.current) return;
    setError("");
    try {
      const ops = changes.map((p) => ({
        ...p,
        opId: id(),
        data: p.data ? schemas[p.kind].parse(p.data) : null,
      }));
      const next = overlay(current.current.rows, ops);
      validateRelations(next);
      persist({
        rows: next,
        pending: demo ? [] : [...current.current.pending, ...ops],
      });
      setStatus("Lokaal bewaard");
      if (!demo) queueMicrotask(() => void sync());
    } catch (e) {
      setStatus("Opslaan mislukt");
      setError(
        e instanceof ZodError
          ? "Controleer de ingevoerde waarden. " +
              e.issues.map((i) => i.path.join(".")).join(", ")
          : (e as Error).message,
      );
      throw e;
    }
  }
  async function importRows(imported: Rows) {
    if (busy.current) throw Error("Wacht tot de synchronisatie klaar is.");
    const merged = structuredClone(current.current.rows);
    for (const k of kinds)
      for (const r of imported[k]) {
        const list = merged[k] as { id: string }[];
        const i = list.findIndex((x) => x.id === r.id);
        if (i >= 0) list[i] = r;
        else list.push(r);
      }
    validateRelations(merged);
    if (!demo && (!navigator.onLine || current.current.pending.length))
      throw Error(
        "Synchroniseer eerst alle lokale wijzigingen vóór importeren.",
      );
    const ops = kinds.flatMap((k) =>
      (k === "workouts"
        ? [...imported.workouts].sort(
            (a, b) => Number(!a.endedAt) - Number(!b.endedAt),
          )
        : imported[k]
      ).map((r) => ({ opId: id(), kind: k, id: r.id, data: r })),
    );
    if (demo) {
      persist({ rows: merged, pending: [] });
      return;
    }
    busy.current = true;
    try {
      const result = await ownedRpc("apply_changes", { changes: ops });
      if (result.error) throw result.error;
      persist({
        rows: { ...emptyRows(), ...result.data } as Rows,
        pending: [],
      });
      setStatus("Gesynchroniseerd");
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    alive.current = true;
    controller.current = new AbortController();
    const subscription = !demo
      ? supabase!.auth.onAuthStateChange((_event, next) => {
          if (next?.user.id !== userId) {
            alive.current = false;
            controller.current.abort();
            clearAccountCache();
          }
        }).data.subscription
      : null;
    if (demo && missingCatalog(current.current.rows.exercises).length)
      batch(
        missingCatalog(current.current.rows.exercises).map((e) => ({
          kind: "exercises",
          id: e.id,
          data: e,
        })),
      );
    void sync();
    const interval = setInterval(() => void sync(), 12000);
    const run = () => void sync();
    window.addEventListener("online", run);
    window.addEventListener("focus", run);
    window.addEventListener("progress-sync", run);
    return () => {
      alive.current = false;
      controller.current.abort();
      subscription?.unsubscribe();
      clearInterval(interval);
      clearTimeout(retry.current);
      window.removeEventListener("online", run);
      window.removeEventListener("focus", run);
      window.removeEventListener("progress-sync", run);
    };
  }, []);
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(""), 6000);
    return () => clearTimeout(t);
  }, [feedback]);
  const save = <K extends Kind>(kind: K, row: Row<K>) =>
    batch([{ kind, id: row.id, data: row }]);
  const logout = async () => {
    if (
      current.current.pending.length &&
      !confirm(
        "Er zijn lokale wijzigingen die nog niet zijn gesynchroniseerd. Uitloggen verwijdert de lokale kopie. Toch uitloggen?",
      )
    )
      return;
    alive.current = false;
    controller.current.abort();
    if (!demo) {
      const { error } = await supabase!.auth.signOut({ scope: "local" });
      if (error) {
        alive.current = true;
        controller.current = new AbortController();
        setError("Uitloggen mislukt. Probeer opnieuw.");
        return;
      }
    }
    clearAccountCache();
    exit();
  };
  return (
    <Context.Provider
      value={{
        rows,
        save,
        remove: (kind, id) => batch([{ kind, id, data: null }]),
        batch,
        importRows,
        status,
        error,
        feedback,
        notice: setFeedback,
        demo,
        userId,
        logout,
      }}
    >
      {children}
    </Context.Provider>
  );
}
