import { useEffect, useRef, useState } from "react";
import { BookOpen, CalendarDays, Dumbbell, GraduationCap, Mountain, Play, Wallet } from "lucide-react";
import { supabase } from "./store";

// Introductie verschijnt automatisch alleen voor accounts die na deze datum zijn aangemaakt.
const INTRO_SINCE = "2026-12-16T00:00:00Z";
const localKey = (uid: string) => `progressie:intro:${uid}`;

/** Moet de introductie automatisch verschijnen? Status staat per gebruiker in Supabase (user metadata). */
export function useIntroGate(userId: string) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!supabase || userId === "local-demo" || localStorage.getItem(localKey(userId))) return;
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (alive && u && !u.user_metadata?.intro_done && u.created_at >= INTRO_SINCE) setShow(true);
    });
    return () => { alive = false; };
  }, [userId]);
  return [show, setShow] as const;
}
export async function markIntroSeen(userId: string) {
  localStorage.setItem(localKey(userId), "1");
  if (supabase && userId !== "local-demo") await supabase.auth.updateUser({ data: { intro_done: true } }).catch(() => {});
}

const scenes = [
  { key: "start", title: "Al je voortgang op één plek", text: "Taken, sport, boeken, school en geld. Scroll om te zien hoe het werkt." },
  { key: "tasks", title: "Afvinken voelt goed", text: "Dagtaken en lange termijn. Klaar? Tik en hij zakt vanzelf naar beneden." },
  { key: "fitness", title: "Start een workout", text: "Kies je sport, start de timer en houd sets bij." },
  { key: "books", title: "Houd je boeken bij", text: "Werk je pagina bij en zie je voortgang groeien." },
  { key: "finance", title: "Zie waar je geld heen gaat", text: "Budget, vaste lasten en uitgaven per categorie in één oogopslag." },
  { key: "school", title: "School overzichtelijk", text: "Per vak je opdrachten en de eerstvolgende deadline." },
  { key: "end", title: "Klaar voor de start", text: "Je kunt deze uitleg altijd terugvinden via Uitleg app." },
] as const;

function Demo({ k }: { k: string }) {
  if (k === "start")
    return (
      <div className="intro-icons" aria-hidden="true">
        {[CalendarDays, Dumbbell, BookOpen, Wallet, GraduationCap].map((I, i) => (
          <span key={i} style={{ animationDelay: `${i * 90}ms` }}><I size={26} /></span>
        ))}
      </div>
    );
  if (k === "tasks")
    return (
      <div className="grouped intro-tasks" aria-hidden="true">
        {["Hardlopen 5 km", "Hoofdstuk 3 lezen", "Boodschappen doen"].map((t, i) => (
          <div key={t} className={`item task-item ${i === 0 ? "intro-done" : ""}`}>
            <span className="check" />
            <span className="grow"><strong>{t}</strong></span>
          </div>
        ))}
      </div>
    );
  if (k === "fitness")
    return (
      <div className="intro-card" aria-hidden="true">
        <span className="start-pill"><Play size={14} /> Start</span>
        <strong className="intro-timer">24:18</strong>
        <small>Kracht · Bovenlichaam</small>
      </div>
    );
  if (k === "books")
    return (
      <div className="grouped" aria-hidden="true">
        <div className="book-line-main intro-book">
          <span className="cover cover-blank">D</span>
          <span className="grow">
            <strong>De ontdekking</strong>
            <small>Voorbeeldauteur</small>
            <span className="mini-bar"><span /></span>
          </span>
          <span className="pct">p. 184</span>
        </div>
      </div>
    );
  if (k === "finance")
    return (
      <div aria-hidden="true">
        <div className="fin-hero intro-hero">
          <span>Resterend budget</span>
          <strong>€ 312,40</strong>
          <span className="fin-meter"><span /></span>
        </div>
        <svg viewBox="0 0 120 120" className="intro-donut">
          {[["var(--c1)", 0, 40], ["var(--c2)", 42, 24], ["var(--c3)", 68, 18], ["var(--c4)", 88, 10]].map(([c, o, l], i) => (
            <circle key={i} cx="60" cy="60" r="44" pathLength={100} stroke={c as string} strokeDasharray={`${l} ${100 - (l as number)}`} strokeDashoffset={-(o as number)} style={{ animationDelay: `${i * 120}ms` }} />
          ))}
        </svg>
      </div>
    );
  if (k === "school")
    return (
      <section className="subject-card" aria-hidden="true">
        <div className="subject-head">
          <span className="subject-icon">M</span>
          <strong className="grow">Marketing</strong>
          <span className="subject-count">2</span>
        </div>
        <p className="subject-next"><span>Onderzoeksrapport</span><time>12 jan</time></p>
        <ul className="subject-tasks">
          <li><span className="check" /><span>Interviews uitwerken</span></li>
          <li><span className="check" /><span>Bronnenlijst maken</span></li>
        </ul>
      </section>
    );
  return <div className="intro-icons" aria-hidden="true"><span><Mountain size={30} /></span></div>;
}

export default function Intro({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const root = ref.current!;
    document.body.style.overflow = "hidden";
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            e.target.classList.add("in");
            setStep(Number((e.target as HTMLElement).dataset.i));
          }
      },
      { root, threshold: 0.55 },
    );
    root.querySelectorAll(".intro-scene").forEach((s) => io.observe(s));
    root.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && done.current();
    window.addEventListener("keydown", esc);
    return () => {
      io.disconnect();
      document.body.style.overflow = "";
      window.removeEventListener("keydown", esc);
    };
  }, []);
  return (
    <div className="intro" ref={ref} role="dialog" aria-modal="true" aria-label="Uitleg app" tabIndex={-1}>
      <button className="intro-skip" onClick={onDone}>Overslaan</button>
      <div className="intro-dots" aria-hidden="true">
        {scenes.map((s, i) => <i key={s.key} className={i === step ? "on" : ""} />)}
      </div>
      {scenes.map((s, i) => (
        <section key={s.key} className={`intro-scene s-${s.key}`} data-i={i}>
          <div className="intro-copy">
            <h2>{s.title}</h2>
            <p>{s.text}</p>
          </div>
          <div className="intro-demo"><Demo k={s.key} /></div>
          {s.key === "end" && (
            <button className="primary intro-go" onClick={onDone}>Aan de slag</button>
          )}
        </section>
      ))}
    </div>
  );
}
