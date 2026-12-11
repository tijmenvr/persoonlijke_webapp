import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolveEnvironment } from "../scripts/build-environment";
describe("Netlify-omgevingen", () => {
  it("levert Netlify-configuratie zonder ongeldige UTF-8-BOM", () => {
    expect(readFileSync("netlify.toml", "utf8").startsWith("[build]")).toBe(true);
  });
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

it("weert service-role JWTs, secret keys en verbindingen met wachtwoorden uit alle VITE-variabelen", () => {
  const jwt = (role: string) =>
    Buffer.from("{}").toString("base64url") +
    "." +
    Buffer.from(JSON.stringify({ role })).toString("base64url") +
    ".signature";
  const env = {
    VITE_SUPABASE_URL: "https://test.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  };
  for (const value of [
    jwt("service_role"),
    "  " + "sb_secret_" + "x".repeat(30),
    "postgresql://test:fake-password@localhost/db",
  ]) {
    expect(() =>
      resolveEnvironment({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: value }),
    ).toThrow();
    expect(() => resolveEnvironment({ ...env, VITE_OTHER: value })).toThrow();
  }
  expect(
    resolveEnvironment({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon") })
      .key,
  ).toBe(jwt("anon"));
  for (const value of [
    "javascript:alert(1)",
    "https://name:password@evil.invalid",
    "https://evil.invalid/path",
    "https://evil.invalid/?next=x",
  ])
    expect(() => resolveEnvironment({ ...env, VITE_APP_URL: value })).toThrow();
  expect(() =>
    resolveEnvironment({
      ...env,
      URL: "https://own.netlify.app",
      VITE_APP_URL: "https://other.invalid",
    }),
  ).toThrow();
  expect(() =>
    resolveEnvironment({
      ...env,
      CONTEXT: "deploy-preview",
      VITE_SUPABASE_URL: "https://prod.supabase.co",
      PREVIEW_SUPABASE_URL: env.VITE_SUPABASE_URL,
      PREVIEW_SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    }),
  ).toThrow();
});
