import { useState } from "react";
export type Theme = "dark" | "light";
export const themeKey = "progressie:theme";
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute(
      "content",
      getComputedStyle(document.documentElement)
        .getPropertyValue("--canvas")
        .trim(),
    );
}
export function Appearance() {
  const [theme, setTheme] = useState<Theme>(
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );
  return (
    <section aria-label="Weergave">
      <h3>Weergave</h3>
      <div className="theme-options">
        {(["dark", "light"] as const).map((value) => (
          <button
            key={value}
            className="theme-choice"
            aria-pressed={theme === value}
            onClick={() => {
              try {
                localStorage.setItem(themeKey, value);
              } catch {}
              applyTheme(value);
              setTheme(value);
            }}
          >
            <span className={`theme-swatch ${value}`} aria-hidden="true">
              <i />
            </span>
            <span>{value === "dark" ? "Donker" : "Licht"}</span>
            <span className="theme-check" aria-hidden="true">
              {theme === value ? "✓" : ""}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
