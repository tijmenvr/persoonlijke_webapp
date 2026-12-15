import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
const synced = (p: Page) =>
  expect(p.locator(".sync")).toHaveText("Gesynchroniseerd", { timeout: 15000 });
async function login(page: Page) {
  await page.goto("/");
  await page.getByLabel("E-mailadres", { exact: true }).fill("anna@example.invalid");
  await page.getByLabel("Wachtwoord", { exact: true }).fill("test-password-123");
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await synced(page);
}
test("bankafschrift importeren (CSV en PDF) slaat op in Supabase zonder dubbelen", async ({ page }, info) => {
  // Gedeelde testgebruiker: één schermformaat, anders ziet de tweede run terecht alleen dubbelen.
  test.skip(info.project.name !== info.config.projects[0].name);
  await page.clock.setFixedTime(new Date("2026-12-15T12:00:00"));
  await login(page);
  await page.goto("/financien");
  const file = page.getByLabel("Afschrift of loonstrook importeren");
  for (const f of ["afschrift.csv", "afschrift.pdf"]) {
    await file.setInputFiles(`tests/e2e/fixtures/${f}`);
    const save = page.locator("dialog[open] .primary.full");
    await expect(save).toContainText(/[1-9] regels opslaan/, { timeout: 15000 });
    await save.click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
  await synced(page);
  await page.reload();
  await synced(page);
  // December: 4 regels (Albert Heijn, Huur, Zilveren Kruis, Salaris); november: 1 (Werkgever).
  await page.locator(".fin-link", { hasText: "Transacties" }).click();
  await expect(page.locator("dialog[open] .money-row")).toHaveCount(4);
  await expect(page.locator("dialog[open]")).toContainText("Albert Heijn");
  await page.getByRole("button", { name: "Sluiten" }).click();
  await expect(page.locator(".fin-hero")).toContainText("Resterend budget");
  // Hetzelfde bestand opnieuw: niets nieuws.
  await file.setInputFiles("tests/e2e/fixtures/afschrift.csv");
  await expect(page.locator("dialog[open] .primary.full")).toContainText("0 regels opslaan");
});
