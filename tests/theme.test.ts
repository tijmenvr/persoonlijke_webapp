import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
const root = new URL("../", import.meta.url);
const css = readFileSync(new URL("src/styles.css", root), "utf8");
const palette = Object.fromEntries(
  [
    ...css.matchAll(/--(canvas|surface|line|accent|text):\s*(#[\da-f]{6})/gi),
  ].map((m) => [m[1], m[2]]),
);
function luminance(hex: string) {
  const parts = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
}
function contrast(a: string, b: string) {
  const l = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (l[0] + 0.05) / (l[1] + 0.05);
}
describe("Vast donker palet en AA-kleurcontrast", () => {
  it("definieert precies vijf kleuren; componenten voegen geen eigen kleuren toe", () => {
    expect(Object.keys(palette).sort()).toEqual([
      "accent",
      "canvas",
      "line",
      "surface",
      "text",
    ]);
    expect(css.match(/#[\da-f]{3,8}\b/gi)).toHaveLength(5);
    expect(css).toMatch(/color-scheme:\s*dark/);
    expect(css).not.toMatch(/(?:rgba?\(|hsla?\(|gradient|box-shadow)/);
    for (const name of readdirSync(new URL("src", root)).filter((n) =>
      /\.tsx?$/.test(n),
    )) {
      const source = readFileSync(new URL(join("src", name), root), "utf8");
      expect(source, `${name} bevat een hardgecodeerde kleur`).not.toMatch(
        /#[\da-f]{3,8}\b|rgba?\(|hsla?\(/i,
      );
    }
  });
  it("haalt minimaal 4,5:1 voor tekst en primaire knoppen", () => {
    for (const bg of ["canvas", "surface", "line"]) {
      expect(
        contrast(palette.text, palette[bg]),
        `tekst op ${bg}`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(palette.accent, palette[bg]),
        `accenttekst op ${bg}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(palette.canvas, palette.accent)).toBeGreaterThanOrEqual(
      4.5,
    );
  });
  it("haalt minimaal 3:1 voor veldranden, vinkjes en focus", () => {
    for (const bg of ["canvas", "surface", "line"])
      expect(
        contrast(palette.accent, palette[bg]),
        `rand op ${bg}`,
      ).toBeGreaterThanOrEqual(3);
  });
});
