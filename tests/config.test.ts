import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolveEnvironment } from "../scripts/build-environment";
describe("Netlify-omgevingen", () => {
  const production = {
    VITE_SUPABASE_URL: "https://prod.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_prod",
    URL: "https://progressie.netlify.app",
  };
  it("gebruikt de standaard Netlify-URL en publieke productieconfig", () => {
    expect(
      resolveEnvironment({ ...production, CONTEXT: "production" }),
    ).toEqual({
      url: production.VITE_SUPABASE_URL,
      key: production.VITE_SUPABASE_PUBLISHABLE_KEY,
      appUrl: production.URL,
    });
  });
  it("blokkeert preview zonder testconfig en gelijk project met andere schrijfwijze", () => {
    expect(() =>
      resolveEnvironment({ ...production, CONTEXT: "deploy-preview" }),
    ).toThrow("Preview geblokkeerd");
    expect(() =>
      resolveEnvironment({
        ...production,
        CONTEXT: "branch-deploy",
        PREVIEW_SUPABASE_URL: "https://PROD.supabase.co/",
        PREVIEW_SUPABASE_PUBLISHABLE_KEY: "test",
      }),
    ).toThrow();
  });
  it("kiest alleen testconfig en de actuele preview-terugkeerlink", () => {
    expect(
      resolveEnvironment({
        ...production,
        CONTEXT: "deploy-preview",
        VITE_APP_URL: production.URL,
        DEPLOY_PRIME_URL: "https://deploy-preview-1--progressie.netlify.app",
        PREVIEW_SUPABASE_URL: "https://test.supabase.co",
        PREVIEW_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      }),
    ).toEqual({
      url: "https://test.supabase.co",
      key: "sb_publishable_test",
      appUrl: "https://deploy-preview-1--progressie.netlify.app",
    });
  });
  it("publiceert dist en houdt directe routes via een SPA-rewrite bereikbaar", () => {
    const config = readFileSync(
      new URL("../netlify.toml", import.meta.url),
      "utf8",
    );
    expect(config).toContain('command = "npm run build"');
    expect(config).toContain('publish = "dist"');
    expect(config).toContain('to = "/index.html"');
    expect(config).toContain("status = 200");
  });
});
