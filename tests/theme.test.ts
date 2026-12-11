import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
const root = new URL("../", import.meta.url),
  css = readFileSync(new URL("src/styles.css", root), "utf8");
function lum(hex: string) {
  const p = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
}
const contrast = (a: string, b: string) =>
  (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
describe("Twee centrale themapaletten en contrast", () => {
  for (const name of ["dark", "light"])
    it(`${name}: tekst, accenten, invoerranden en focus`, () => {
      const light = name === "light",
        text = light ? "#111111" : "#ffffff",
        canvas = light ? "#ffffff" : "#000000",
        surface = light ? "#f5f5f5" : "#1c1c1e",
        line = light ? "#e2e2e2" : "#343436",
        muted = light ? "#555555" : "#b3b3b8",
        accent = light ? "#a84300" : "#ff7a1a",
        border = light ? "#777777" : muted;
      for (const bg of [canvas, surface, line]) {
        expect(contrast(text, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(muted, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(accent, bg)).toBeGreaterThanOrEqual(4.5);
      }
      for (const bg of [canvas, surface])
        expect(contrast(border, bg)).toBeGreaterThanOrEqual(3);
      expect(contrast("#000000", "#ff7a1a")).toBeGreaterThanOrEqual(4.5);
    });
  it("bewaart de kleuren in CSS en past de voorkeur vóór de stylesheet toe", () => {
    expect(css).toContain("--canvas: #000000");
    expect(css).toContain("--canvas: #ffffff");
    expect(css).toContain("color-scheme: light");
    expect(css).toContain("prefers-reduced-motion");
    const html = readFileSync(new URL("index.html", root), "utf8");
    expect(html.indexOf("progressie:theme")).toBeLessThan(
      html.indexOf('rel="stylesheet"'),
    );
    for (const name of readdirSync(new URL("src", root)).filter((n) =>
      /\.tsx?$/.test(n),
    ))
      expect(readFileSync(new URL("src/" + name, root), "utf8")).not.toMatch(
        /#[\da-f]{3,8}\b/i,
      );
  });
});
