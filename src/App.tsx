import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  BookOpen,
  Dumbbell,
  GraduationCap,
  Settings,
  Target,
  Leaf,
} from "lucide-react";
import { APP_NAME, appUrl } from "./config";
import { kinds, parseBackup, today } from "./domain";
import type { Rows } from "./domain";
import { DataProvider, supabase, useStore } from "./store";
import { Field, Form, Modal, text } from "./ui";
import Goals from "./Goals";
import Fitness from "./Fitness";
import Books from "./Books";
import School from "./School";
const tabs = [
  { key: "doelen", label: "Doelen", icon: Target },
  { key: "fitness", label: "Fitness", icon: Dumbbell },
  { key: "boeken", label: "Boeken", icon: BookOpen },
  { key: "school", label: "School", icon: GraduationCap },
];
function SettingsPanel({ onClose }: { onClose: () => void }) {
  const { rows, importRows, logout, demo, notice } = useStore();
  const [backup, setBackup] = useState<Rows | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  function download() {
    const blob = new Blob(
      [
        JSON.stringify(
          { version: 1, exportedAt: new Date().toISOString(), data: rows },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `progressie-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <Modal title="Instellingen" onClose={onClose}>
      <p>
        {demo
          ? "Proefmodus: gegevens staan alleen in deze browser."
          : "Je gegevens zijn privé en gekoppeld aan je account."}
      </p>
      <h3>Back-up</h3>
      <button className="secondary" onClick={download}>
        Alle gegevens exporteren (JSON)
      </button>
      <Field label="Back-up importeren">
        <input
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            setError("");
            setBackup(null);
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 10 * 1024 * 1024)
                throw Error("Bestand is groter dan 10 MB.");
              setBackup(parseBackup(JSON.parse(await file.text())));
            } catch {
              setError(
                "Ongeldige back-up: controleer bestandsformaat, velden en verwijzingen. Er is niets gewijzigd.",
              );
            }
          }}
        />
      </Field>
      {backup && (
        <>
          <p>Deze back-up bevat:</p>
          <ul>
            {kinds
              .filter((k) => backup[k].length)
              .map((k) => (
                <li key={k}>
                  {
                    {
                      goals: "doelen",
                      exercises: "oefeningen",
                      routines: "routines",
                      workouts: "trainingen",
                      workout_exercises: "trainingsoefeningen",
                      sets: "sets",
                      books: "boeken",
                      subjects: "vakken",
                      tasks: "taken",
                      deadlines: "deadlines",
                      notes: "notities",
                    }[k]
                  }
                  : {backup[k].length}
                </li>
              ))}
          </ul>
          <p>
            Gelijke ID’s worden bijgewerkt, nieuwe ID’s toegevoegd. Andere
            gegevens blijven bewaard. Een identieke back-up opnieuw importeren
            voegt geen duplicaten toe.
          </p>
          <button
            disabled={busy}
            className="primary"
            onClick={async () => {
              setBusy(true);
              try {
                await importRows(backup);
                setBackup(null);
                notice("Back-up geïmporteerd.");
                onClose();
              } catch (e) {
                setError(
                  `Import mislukt: ${(e as Error).message}. Er wordt nooit gedeeltelijk geïmporteerd. Bij een verbindingsfout kan de bevestiging ontbreken; synchroniseer en controleer de gegevens vóór je opnieuw probeert.`,
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Importeren…" : "Deze gegevens importeren"}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <hr />
      <button className="danger" onClick={() => void logout()}>
        Uitloggen
      </button>
    </Modal>
  );
}
function Shell() {
  const { rows, status, error, feedback, demo, userId } = useStore();
  const [settings, setSettings] = useState(false);
  const lastKey = `progressie:tab:${userId}`;
  const fromPath = () => {
    const p = location.pathname.split("/")[1];
    const saved = localStorage.getItem(lastKey);
    return tabs.some((t) => t.key === p)
      ? p
      : tabs.some((t) => t.key === saved)
        ? saved!
        : "doelen";
  };
  const [section, setSection] = useState(fromPath);
  useEffect(() => {
    localStorage.setItem(lastKey, section);
  }, [lastKey, section]);
  function go(key: string) {
    setSection(key);
    localStorage.setItem(lastKey, key);
    history.pushState(null, "", `/${key}`);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const pop = () => setSection(fromPath());
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const active = rows.workouts.find((w) => !w.endedAt);
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          href="/doelen"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            go("doelen");
          }}
        >
          <span className="brand-mark">
            <Leaf size={22} />
          </span>
          <span>{APP_NAME}</span>
        </a>
        <p className="nav-caption">MIJN RUIMTE</p>
        <nav aria-label="Hoofdnavigatie">
          {tabs.map((t) => (
            <button
              key={t.key}
              aria-current={section === t.key ? "page" : undefined}
              onClick={() => go(t.key)}
            >
              <t.icon size={21} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <p>
            Vooruitgang begint
            <br />
            met even stilstaan.
          </p>
          <button onClick={() => setSettings(true)}>
            <Settings size={19} /> Instellingen
          </button>
        </div>
      </aside>
      <div className="main-wrap">
        <div className="topbar">
          <span>
            {nlGreeting()} <span aria-hidden="true">☀</span>
          </span>
          <div className="row">
            <span className="sync" role="status">
              {status}
            </span>
            <button
              className="icon"
              aria-label="Instellingen"
              onClick={() => setSettings(true)}
            >
              <Settings size={19} />
            </button>
          </div>
        </div>
        <main id="main">
          {demo && (
            <p className="banner demo">
              Lokale proefmodus · geen account of synchronisatie tussen
              apparaten.
            </p>
          )}
          {feedback && (
            <p className="banner" role="status">
              {feedback}
            </p>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
              <button
                onClick={() => window.dispatchEvent(new Event("progress-sync"))}
              >
                Synchroniseer
              </button>
            </div>
          )}
          {active && (
            <button
              className="resume"
              onClick={() => {
                go("fitness");
                window.dispatchEvent(new Event("resume-workout"));
              }}
            >
              <Dumbbell size={19} />
              <span>
                Hervat training <strong>{active.name}</strong>
              </span>
              <span>Hervatten</span>
            </button>
          )}
          {section === "doelen" ? (
            <Goals />
          ) : section === "fitness" ? (
            <Fitness />
          ) : section === "boeken" ? (
            <Books />
          ) : (
            <School />
          )}
        </main>
      </div>
      {settings && <SettingsPanel onClose={() => setSettings(false)} />}
    </div>
  );
}
function nlGreeting() {
  const h = Number(
    new Intl.DateTimeFormat("nl-NL", {
      timeZone: "Europe/Amsterdam",
      hour: "numeric",
      hourCycle: "h23",
    }).format(new Date()),
  );
  return h < 12 ? "Goedemorgen" : h < 18 ? "Goedemiddag" : "Goedenavond";
}
export default function App() {
  const [session, setSession] = useState<Session | null>(null),
    [loading, setLoading] = useState(!!supabase),
    [demo, setDemo] = useState(false),
    [mode, setMode] = useState<"login" | "signup" | "reset" | "password">(
      "login",
    ),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    document.title = APP_NAME;
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data, error }) => {
      setSession(data.session);
      setLoading(false);
      if (error) setMessage(error.message);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === "PASSWORD_RECOVERY") setMode("password");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (loading)
    return (
      <div className="auth">
        <p>Account laden…</p>
      </div>
    );
  if ((session && mode !== "password") || demo)
    return (
      <DataProvider
        key={session?.user.id || "demo"}
        session={session}
        demo={demo}
        exit={() => {
          setSession(null);
          setDemo(false);
          setMode("login");
        }}
      >
        <Shell />
      </DataProvider>
    );
  return (
    <div className="auth">
      <div className="auth-intro">
        <span className="brand-mark">
          <Leaf size={28} />
        </span>
        <h1>{APP_NAME}</h1>
        <p>
          Meer overzicht.
          <br />
          Ruimte om te groeien.
        </p>
        <div className="auth-sections">Doelen · Fitness · Boeken · School</div>
      </div>
      <section className="auth-card">
        <h2>
          {mode === "signup"
            ? "Maak je account"
            : mode === "reset"
              ? "Wachtwoord herstellen"
              : mode === "password"
                ? "Nieuw wachtwoord"
                : "Welkom terug"}
        </h2>
        <p>
          {mode === "login"
            ? "Log in en pak de draad weer op."
            : "Je persoonlijke gegevens blijven van jou."}
        </p>
        {!supabase ? (
          <div className="banner">
            <strong>Supabase is nog niet ingesteld.</strong>
            <p>
              Vul VITE_SUPABASE_URL en VITE_SUPABASE_PUBLISHABLE_KEY in
              .env.local in en pas de SQL-migratie toe. De README bevat alle
              stappen.
            </p>
          </div>
        ) : (
          <Form
            onSubmit={async (f) => {
              setBusy(true);
              setMessage("");
              try {
                const email = text(f, "email"),
                  password = text(f, "password");
                const result =
                  mode === "signup"
                    ? await supabase!.auth.signUp({
                        email,
                        password,
                        options: { emailRedirectTo: appUrl + "/doelen" },
                      })
                    : mode === "reset"
                      ? await supabase!.auth.resetPasswordForEmail(email, {
                          redirectTo: appUrl + "/doelen",
                        })
                      : mode === "password"
                        ? await supabase!.auth.updateUser({ password })
                        : await supabase!.auth.signInWithPassword({
                            email,
                            password,
                          });
                if (result.error) throw result.error;
                if (mode === "password") {
                  setMode("login");
                  setMessage("Wachtwoord bijgewerkt.");
                } else if (mode !== "login")
                  setMessage("Controleer je e-mail voor de bevestigingslink.");
              } catch (e) {
                setMessage(`Dit is niet gelukt: ${(e as Error).message}`);
              } finally {
                setBusy(false);
              }
            }}
          >
            {mode !== "password" && (
              <Field label="E-mailadres">
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  autoFocus
                />
              </Field>
            )}
            {mode !== "reset" && (
              <Field label="Wachtwoord">
                <input
                  name="password"
                  type="password"
                  minLength={8}
                  required
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                />
              </Field>
            )}
            <button disabled={busy} className="primary full">
              {busy
                ? "Even geduld…"
                : mode === "login"
                  ? "Inloggen"
                  : mode === "signup"
                    ? "Account maken"
                    : mode === "reset"
                      ? "Stuur herstellink"
                      : "Wachtwoord opslaan"}
            </button>
          </Form>
        )}
        {message && (
          <p role="alert" className="banner">
            {message}
          </p>
        )}
        {supabase && (
          <div className="auth-links">
            <button
              className="link"
              onClick={() => {
                setMode(mode === "signup" ? "login" : "signup");
                setMessage("");
              }}
            >
              {mode === "signup" ? "Ik heb al een account" : "Account aanmaken"}
            </button>
            <button
              className="link"
              onClick={() => setMode(mode === "reset" ? "login" : "reset")}
            >
              {mode === "reset"
                ? "Terug naar inloggen"
                : "Wachtwoord vergeten?"}
            </button>
          </div>
        )}
        <hr />
        <button className="secondary full" onClick={() => setDemo(true)}>
          Bekijk lokale proefmodus
        </button>
        <small>Proefgegevens staan alleen op dit apparaat.</small>
      </section>
    </div>
  );
}
