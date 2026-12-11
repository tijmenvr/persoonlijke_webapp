import { test, expect } from "@playwright/test";
test("publicatiebuild: CSP, echte app-login, lettertypen, grafiek en directe route", async ({
  page,
  request,
}) => {
  await request.post("http://127.0.0.1:54329/__test/reset");
  await page.addInitScript(() => {
    (window as any).__violations = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as any).__violations.push({
        directive: e.violatedDirective,
        blocked: e.blockedURI,
        source: e.sourceFile,
        line: e.lineNumber,
      }),
    );
  });
  const response = await page.goto("/taken");
  expect(response!.headers()["content-security-policy"]).toContain(
    "script-src 'self'",
  );
  expect(response!.headers()["x-frame-options"]).toBe("DENY");
  expect(response!.headers()["referrer-policy"]).toBe("no-referrer");
  await page
    .getByLabel("E-mailadres", { exact: true })
    .fill("anna@example.invalid");
  await page
    .getByLabel("Wachtwoord", { exact: true })
    .fill("test-password-123");
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
  await page.goto("/fitness");
  await expect(
    page.getByRole("heading", { name: "Fitness", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
  await page.getByRole("button", { name: "Gewicht", exact: true }).click();
  await page.getByRole("button", { name: "+ Meting", exact: true }).click();
  await page.getByLabel("Lichaamsgewicht (kg)", { exact: true }).fill("87,5");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(page.locator(".weight-chart")).toBeVisible();
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
  await page
    .getByRole("button", { name: "Instellingen", exact: true })
    .last()
    .click();
  await page.getByRole("button", { name: "Licht", exact: true }).click();
  await page.getByLabel("Sluiten", { exact: true }).click();
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() =>
      [...document.fonts]
        .filter((f) => f.status === "loaded")
        .map((f) => f.family),
    ),
  ).toEqual(expect.arrayContaining(["DM Sans", "Manrope"]));
  expect(await page.evaluate(() => (window as any).__violations)).toEqual([]);
  await page.evaluate(() => {
    const s = document.createElement("script");
    s.textContent = "window.__untrustedInlineExecuted=true";
    document.body.appendChild(s);
  });
  expect(
    await page.evaluate(() => (window as any).__untrustedInlineExecuted),
  ).toBeUndefined();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
