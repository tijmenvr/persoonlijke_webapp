import { useEffect } from "react";

// Mobiele browsers kunnen alleen de visual viewport verkleinen voor het toetsenbord.
export function useKeyboardViewport() {
  useEffect(() => {
    let baseline = window.innerHeight;
    const viewport = window.visualViewport;
    let frame = 0,
      deferred = 0;
    const update = () => {
      const active = document.activeElement;
      const editing =
        active instanceof HTMLElement &&
        active.matches(
          "textarea,input:not([type=checkbox]):not([type=button]):not([type=file])",
        );
      const height = viewport?.height ?? window.innerHeight;
      const open =
        matchMedia("(max-width: 700px)").matches &&
        editing &&
        (viewport?.scale ?? 1) === 1 &&
        height < baseline - 140;
      document.documentElement.classList.toggle("keyboard-open", !!open);
      if (open) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() =>
          active?.scrollIntoView({ block: "center", inline: "nearest" }),
        );
      }
      if (!editing) baseline = window.innerHeight;
    };
    const focus = () => {
      clearTimeout(deferred);
      deferred = window.setTimeout(update, 0);
    };
    window.addEventListener("resize", update);
    viewport?.addEventListener("resize", update);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", focus);
    return () => {
      window.removeEventListener("resize", update);
      viewport?.removeEventListener("resize", update);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", focus);
      cancelAnimationFrame(frame);
      clearTimeout(deferred);
      document.documentElement.classList.remove("keyboard-open");
    };
  }, []);
}
