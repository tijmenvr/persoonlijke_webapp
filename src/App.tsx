import { Appearance } from "./theme";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  BookOpen,
  Dumbbell,
  GraduationCap,
  Settings,
  Plane,
  Target,
  Wallet,
  Sparkles,
} from "lucide-react";
import { APP_NAME, authRedirect } from "./config";
import { kinds, parseBackup, today, nlDate } from "./domain";
import type { Rows } from "./domain";
import { DataProvider, supabase, useStore, authLinkRejected } from "./store";
import { Field, Form, Modal, text } from "./ui";
import Goals from "./Goals";
import Fitness from "./Fitness";
import Books from "./Books";
import School from "./School";
import Updates from "./Updates";
import Finance from "./Finance";
import Bucketlist from "./Bucketlist";
import Intro, { markIntroSeen, useIntroGate } from "./Intro";
import { useKeyboardViewport } from "./useKeyboardViewport";
const tabs = [
  { key: "taken", label: "Taken", icon: Target },
  { key: "fitness", label: "Fitness", icon: Dumbbell },
  { key: "boeken", label: "Boeken", icon: BookOpen },
  { key: "school", label: "School", icon: GraduationCap },
  { key: "financien", label: "Financiën", icon: Wallet },
  { key: "bucketlist", label: "Bucketlist", icon: Plane },
];
function SettingsPanel({
  onClose,
  onUpdates,
  onIntro,
}: {
  onClose: () => void;
  onUpdates: () => void;
  onIntro: () => void;
}) {
  const { rows, importRows, logout, demo } = useStore();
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
          ? "Gegevens worden lokaal in deze browser bewaard."
          : "Je gegevens zijn privé en gekoppeld aan je account."}
      </p>
      <Appearance />
      <button className="open-row row-main" onClick={onUpdates}>
        Updates <span aria-hidden="true">›</span>
      </button>
      <button className="open-row row-main" onClick={onIntro}>
        Uitleg app <span aria-hidden="true">›</span>
      </button>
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
                      goals: "taken",
                      exercises: "oefeningen",
                      routines: "workouts",
                      body_weights: "gewichtsmetingen",
                      workouts: "trainingen",
                      workout_exercises: "trainingsoefeningen",
                      sets: "sets",
                      books: "boeken",
                      subjects: "vakken",
                      tasks: "taken",
                      deadlines: "deadlines",
                      notes: "notities",
                      ideas: "verbeterideeën",
                      transactions: "financiële regels",
                      destinations: "bestemmingen",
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
  const { rows, status, error, feedback, userId } = useStore();
  const [settings, setSettings] = useState(false);
  const [intro, setIntro] = useIntroGate(userId);
  const [resumeFitness, setResumeFitness] = useState(false);
  const lastKey = `progressie:tab:${userId}`;
  const fromPath = () => {
    let p = location.pathname.split("/")[1];
    if (p === "doelen") {
      p = "taken";
      history.replaceState(null, "", "/taken");
    }
    const saved = localStorage.getItem(lastKey);
    return p === "updates" || tabs.some((t) => t.key === p)
      ? p
      : tabs.some((t) => t.key === saved)
        ? saved!
        : "taken";
  };
  const [section, setSection] = useState(fromPath);
  useEffect(() => {
    localStorage.setItem(lastKey, section);
  }, [lastKey, section]);
  function go(key: string) {
    setResumeFitness(false);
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
          href="/taken"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            go("taken");
          }}
        >
          <span>{APP_NAME}</span>
        </a>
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
          <button onClick={() => setIntro(true)}>
            <Sparkles size={19} /> Uitleg app
          </button>
          <button onClick={() => setSettings(true)}>
            <Settings size={19} /> Instellingen
          </button>
        </div>
      </aside>
      <div className="main-wrap">
        <div className="topbar">
          <span className="topbar-title">
            <span className="only-mobile">{APP_NAME}</span>
            <time className="only-desktop" dateTime={today()}>
              {nlDate(today(), {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </time>
          </span>
          <div className="row">
            {/* Onzichtbaar en niet voorgelezen; alleen voor diagnose en tests. */}
            <span className="sync" role="status" hidden>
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
          {active && section !== "fitness" && (
            <button
              className="resume"
              onClick={() => {
                go("fitness");
                setResumeFitness(true);
              }}
            >
              <Dumbbell size={19} />
              <span>
                Hervat training <strong>{active.name}</strong>
              </span>
              <span>Hervatten</span>
            </button>
          )}
          {section === "taken" ? (
            <Goals />
          ) : section === "fitness" ? (
            <Fitness resumeOnOpen={resumeFitness} />
          ) : section === "boeken" ? (
            <Books />
          ) : section === "updates" ? (
            <Updates />
          ) : section === "financien" ? (
            <Finance />
          ) : section === "bucketlist" ? (
            <Bucketlist />
          ) : (
            <School />
          )}
        </main>
      </div>
      {settings && (
        <SettingsPanel
          onClose={() => setSettings(false)}
          onUpdates={() => {
            setSettings(false);
            go("updates");
          }}
          onIntro={() => {
            setSettings(false);
            setIntro(true);
          }}
        />
      )}
      {intro && (
        <Intro
          onDone={() => {
            setIntro(false);
            void markIntroSeen(userId);
          }}
        />
      )}
    </div>
  );
}
export default function App() {
  useKeyboardViewport();
  const [session, setSession] = useState<Session | null>(null),
    [loading, setLoading] = useState(!!supabase),
    [demo, setDemo] = useState(
      localStorage.getItem("progressie:local") === "true",
    ),
    [mode, setMode] = useState<"login" | "signup" | "reset" | "password">(
      "login",
    ),
    [message, setMessage] = useState(
      authLinkRejected
        ? "Deze gedeelde aanmeldlink is niet geaccepteerd. Log zelf in of vraag in deze browser een nieuwe herstellink aan."
        : "",
    ),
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
      if (session) {
        setDemo(false);
        localStorage.removeItem("progressie:local");
      }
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
        demo={demo && !session}
        exit={() => {
          setSession(null);
          setDemo(false);
          localStorage.removeItem("progressie:local");
          setMode("login");
        }}
      >
        <Shell />
      </DataProvider>
    );
  return (
    <div className="auth">
      <div className="auth-intro">
        <h1>{APP_NAME}</h1>
        <div className="auth-sections">
          Taken · Fitness · Boeken · School · Financiën · Bucketlist
        </div>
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
                  password = String(f.get("password") ?? "");
                const result =
                  mode === "signup"
                    ? await supabase!.auth.signUp({
                        email,
                        password,
                        options: { emailRedirectTo: authRedirect() },
                      })
                    : mode === "reset"
                      ? await supabase!.auth.resetPasswordForEmail(email, {
                          redirectTo: authRedirect(),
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
        <button
          className="secondary full"
          onClick={() => {
            localStorage.setItem("progressie:local", "true");
            setDemo(true);
          }}
        >
          Lokaal verdergaan
        </button>
        <small>Lokaal bewaard op dit apparaat.</small>
      </section>
    </div>
  );
}
