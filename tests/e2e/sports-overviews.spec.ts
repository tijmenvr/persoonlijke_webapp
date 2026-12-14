import { test, expect } from "@playwright/test";
import type { Page, APIRequestContext } from "@playwright/test";
import { builtinExercises, id } from "../../src/domain";
const api = "http://127.0.0.1:54329";
async function seed(request: APIRequestContext, kind: string, data: any) {
  const a = await request.post(api + "/auth/v1/token", {
      data: { email: "anna@example.invalid", password: "test-password-123" },
    }),
    token = (await a.json()).access_token;
  expect(
    (
      await request.post(api + "/rest/v1/rpc/apply_changes", {
        headers: { authorization: `Bearer ${token}` },
        data: { changes: [{ kind, id: data.id, opId: id(), data }] },
      })
    ).ok(),
  ).toBe(true);
}
async function sync(p: Page) {
  await expect(p.locator(".sync")).toHaveText("Gesynchroniseerd");
}
async function login(p: Page) {
  await p.goto("/fitness");
  await p
    .getByLabel("E-mailadres", { exact: true })
    .fill("anna@example.invalid");
  await p.getByLabel("Wachtwoord", { exact: true }).fill("test-password-123");
  await p.getByRole("button", { name: "Inloggen", exact: true }).click();
  await sync(p);
}
async function training(p: Page, type: string) {
  await p.getByRole("button", { name: "Trainingen", exact: true }).click();
  await p.getByRole("button", { name: type, exact: true }).click();
}
async function settings(p: Page) {
  await p
    .getByRole("button", { name: "Instellingen", exact: true })
    .last()
    .click();
}
test.beforeEach(async ({ request, page }) => {
  await request.post(api + "/__test/reset");
  await page.clock.install({ time: new Date("2026-12-11T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-12-11T12:00:01Z"));
});
test.afterEach(async ({ page }) => {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("sportkeuze, cardio 5 km / 25 min, afstand optioneel en herbruikbaar schema", async ({
  page,
  request,
}) => {
  await login(page);
  await page.getByRole("button", { name: "Trainingen", exact: true }).click();
  for (const name of ["Kracht", "Cardio", "HYROX"])
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await page.clock.fastForward(250);
  await page.screenshot({ path: test.info().outputPath("sportkeuze.png") });
  await page.getByRole("button", { name: "Cardio", exact: true }).click();
  await page
    .getByRole("button", { name: "Buiten hardlopen", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Start", exact: true }).click();
  await page.getByLabel("Afstand (km, optioneel)").fill("5,0");
  await page.clock.fastForward(1500000);
  await sync(page);
  await page.reload();
  await sync(page);
  await page.getByRole("button", { name: "Hervat", exact: true }).click();
  await expect(page.getByLabel("Afstand (km, optioneel)")).toHaveValue("5");
  await page
    .getByRole("button", { name: "Training afronden", exact: true })
    .click();
  await expect(page.getByLabel("Tempo")).toHaveText("5:00 min/km");
  await page.clock.fastForward(60000);
  await expect(page.getByLabel("Sessieduur")).toHaveText("25:00 min");
  await page.getByRole("button", { name: "Terug naar agenda" }).click();
  await expect(page.locator(".agenda-session")).toHaveCount(1);
  await training(page, "Cardio");
  await page
    .getByRole("button", { name: "Cardioworkout opslaan", exact: false })
    .click();
  await page.getByLabel("Workoutnaam").fill("Rondje fietsen");
  await page.getByLabel("Activiteit").selectOption("cycle");
  await page
    .getByRole("button", { name: "Workout opslaan", exact: true })
    .click();
  await page.getByRole("button", { name: /Rondje fietsen/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start", exact: true }).click();
  await page.clock.fastForward(1200000);
  await page
    .getByRole("button", { name: "Training afronden", exact: true })
    .click();
  await expect(page.getByLabel("Tempo")).toHaveCount(0);
});
test("HYROX volledige simulatie hervat en rondt 16 onderdelen eenmaal af", async ({
  page,
}) => {
  await login(page);
  await training(page, "HYROX");
  await page.getByRole("button", { name: /Volledige simulatie/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start", exact: true }).click();
  for (let i = 0; i < 16; i++) {
    await expect(page.locator(".eyebrow")).toHaveText(
      `Onderdeel ${i + 1} / 16`,
    );
    await page.clock.fastForward(60000);
    if (i === 2) {
      await sync(page);
      await page.reload();
      await sync(page);
      await page.getByRole("button", { name: "Hervat", exact: true }).click();
      await expect(page.locator(".eyebrow")).toHaveText("Onderdeel 3 / 16");
    }
    await page
      .getByRole("button", { name: "Onderdeel afronden", exact: true })
      .dblclick();
    await page.clock.fastForward(600);
  }
  await expect(page.locator(".split-result")).toHaveCount(16);
  await sync(page);
  await page.getByRole("button", { name: "Terug naar agenda" }).click();
  await expect(page.locator(".agenda-session")).toHaveCount(1);
  await page.locator(".agenda-session").click();
  await expect(page.locator(".split-result")).toHaveCount(16);
});
test("HYROX los station en eigen schema met doelen, gewicht en volgorde", async ({
  page,
}) => {
  await login(page);
  await training(page, "HYROX");
  await page.getByRole("button", { name: "Los station", exact: true }).click();
  await page.getByRole("button", { name: /Farmers Carry/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start", exact: true }).click();
  await page.getByLabel("Gebruikt gewicht (kg)").fill("24,5");
  await page.getByLabel("Afgelegd (m)").fill("200");
  await page.clock.fastForward(120000);
  await page.getByRole("button", { name: "Onderdeel afronden" }).click();
  await expect(page.locator(".split-result")).toContainText("24,5 kg");
  await page.getByRole("button", { name: "Terug naar agenda" }).click();
  await training(page, "HYROX");
  await page
    .getByRole("button", { name: "Eigen HYROX-workout", exact: true })
    .click();
  await page.getByLabel("Workoutnaam").fill("Mijn combinatie");
  await page.getByLabel("Onderdeel toevoegen").selectOption("ski");
  await page.getByLabel("Onderdeel 2 doel", { exact: true }).fill("500");
  await page.getByLabel("Onderdeel 2 omhoog").click();
  await page
    .getByRole("button", { name: "Workout opslaan", exact: true })
    .click();
  await page.getByRole("button", { name: /Mijn combinatie/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "SkiErg", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".step-target")).toHaveText("500 m");
});
test("één van twee afgeronde trainingen verwijderen behoudt markering, schema en tweede browsersessie", async ({
  page,
  request,
  browser,
}) => {
  const r = {
    id: id(),
    name: "Kracht oud",
    items: [{ exerciseId: builtinExercises[0].id, sets: 1 }],
  };
  await seed(request, "exercises", builtinExercises[0]);
  await seed(request, "routines", r);
  for (const name of ["Eerste", "Tweede"])
    await seed(request, "workouts", {
      id: id(),
      name,
      startedAt: "2026-12-11T10:00:00Z",
      endedAt: "2026-12-11T11:00:00Z",
      routineId: r.id,
    });
  await login(page);
  await expect(page.locator(".agenda-session")).toHaveCount(2);
  await page.locator(".agenda-session").filter({ hasText: "Eerste" }).click();
  await page.locator(".workout-title summary").click();
  await page
    .getByRole("button", { name: "Training verwijderen", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Eerste · 11 december 2026",
  );
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Verwijderen", exact: true }).click();
  await expect(page.locator(".agenda-session")).toHaveCount(1);
  await page.context().setOffline(false);
  await page.reload();
  await sync(page);
  await expect(page.locator(".agenda-session")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: /11 december 2026 · 1 trainingen/ }),
  ).toBeVisible();
  const ctx = await browser.newContext();
  const second = await ctx.newPage();
  await second.clock.install({ time: new Date("2026-12-11T12:00:00Z") });
  await login(second);
  await expect(second.locator(".agenda-session")).toHaveCount(1);
  await training(second, "Kracht");
  await expect(second.getByText("Kracht oud", { exact: true })).toBeVisible();
  await ctx.close();
});
for (const count of [0, 1, 3])
  test(`gewicht ${count}: compacte grafiek, meetnotitie en export/import`, async ({
    page,
    request,
  }) => {
    for (let i = 0; i < count; i++)
      await seed(request, "body_weights", {
        id: id(),
        date: `2026-12-${String(9 + i).padStart(2, "0")}`,
        kg: 87.5 + i,
      });
    await login(page);
    await page.getByRole("button", { name: "Gewicht", exact: true }).click();
    await expect(page.getByLabel("Periode", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Verandering:/)).toHaveCount(0);
    if (count) {
      await expect(page.locator(".compact-chart g")).toHaveCount(count);
      await page.locator(".compact-chart g").first().focus();
      await page.keyboard.press("Enter");
      await page
        .getByRole("button", { name: "Notitie toevoegen", exact: true })
        .click();
      await page.getByLabel("Notitie", { exact: true }).fill("Na hardlopen");
      await page
        .getByRole("button", { name: "Notitie opslaan", exact: true })
        .click();
      await page.getByLabel("Sluiten", { exact: true }).click();
      await sync(page);
      await page.reload();
      await sync(page);
      await page.getByRole("button", { name: "Gewicht", exact: true }).click();
      await page.locator(".compact-chart g").first().click();
      await expect(
        page.getByText("Na hardlopen", { exact: true }),
      ).toBeVisible();
      await page.getByLabel("Sluiten", { exact: true }).click();
    }
    await page.screenshot({
      path: test.info().outputPath(`gewicht-${count}.png`),
    });
    await page
      .getByRole("button", { name: "Alle metingen", exact: true })
      .click();
    await expect(
      page
        .getByRole("region", { name: "Gewichtsgeschiedenis" })
        .locator(".open-row"),
    ).toHaveCount(count);
    await page
      .getByRole("button", { name: "Terug naar gewichtsoverzicht" })
      .click();
    if (count) {
      await settings(page);
      const event = page.waitForEvent("download");
      await page
        .getByRole("button", {
          name: "Alle gegevens exporteren (JSON)",
          exact: true,
        })
        .click();
      const download = await event;
      const fs = await import("node:fs/promises");
      const bytes = await fs.readFile((await download.path())!);
      expect(
        JSON.parse(bytes.toString()).data.body_weights.some(
          (w: any) => w.note === "Na hardlopen",
        ),
      ).toBe(true);
      await page
        .getByLabel("Back-up importeren")
        .setInputFiles({
          name: "backup.json",
          mimeType: "application/json",
          buffer: bytes,
        });
      await page
        .getByRole("button", { name: "Deze gegevens importeren" })
        .click();
      await sync(page);
    }
  });
test("gelezen boek toont alleen titel; Updates privé toevoegen, details bewerken en afronden", async ({
  page,
  request,
}) => {
  await seed(request, "books", {
    id: id(),
    title: "Mijn boek",
    author: "Verborgen auteur",
    pages: 200,
    page: 200,
    note: "Mijn notitie",
    status: "read",
    readDate: "2026-12-10",
  });
  await login(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Boeken", exact: true })
    .click();
  const row = page.getByRole("region", { name: "Gelezen", exact: true });
  await expect(row.locator(".book-line-main strong")).toHaveText("Mijn boek");
  await row.getByRole("button", { name: /Mijn boek/ }).click();
  await expect(page.getByLabel("Notities Mijn boek")).toHaveValue("Mijn notitie");
  await page.getByLabel("Notities Mijn boek").fill("Aangevuld");
  await row.getByRole("button", { name: /Mijn boek/ }).click();
  await row.getByRole("button", { name: /Mijn boek/ }).click();
  await expect(page.getByLabel("Notities Mijn boek")).toHaveValue("Aangevuld");
  await settings(page);
  await page.getByRole("button", { name: "Updates", exact: true }).click();
  await page.getByRole("button", { name: "+ Idee", exact: true }).click();
  await page.getByLabel("Titel", { exact: true }).fill("Mijn verbetering");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page
    .getByRole("button", { name: "Mijn verbetering", exact: true })
    .click();
  await page.getByLabel("Details", { exact: true }).fill("Meer sporten");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page
    .getByRole("button", { name: "Mijn verbetering", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Als afgerond markeren", exact: true })
    .click();
  await page.getByText("Afgerond", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Mijn verbetering", exact: true }),
  ).toBeVisible();
  await sync(page);
  await page.reload();
  await sync(page);
  await expect(
    page.getByRole("heading", { name: "Updates", exact: true }),
  ).toBeVisible();
});
test("sportkeuze en compact gewicht in beide thema's zonder bedekte acties", async ({
  page,
  request,
}) => {
  await seed(request, "body_weights", { id: id(), date: "2026-12-11", kg: 92 });
  await login(page);
  for (const [label, key] of [
    ["Donker", "dark"],
    ["Licht", "light"],
  ]) {
    await settings(page);
    await page.getByRole("button", { name: label, exact: true }).click();
    await page.getByLabel("Sluiten", { exact: true }).click();
    await page.getByRole("button", { name: "Trainingen", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", key);
    await page.clock.fastForward(250);
    await page.screenshot({
      path:
        test.info().project.name === "mobiel-360"
          ? `docs/screenshots/sportkeuze-${key}-mobiel-360.png`
          : test.info().outputPath(`sportkeuze-${key}.png`),
    });
    await page.getByRole("button", { name: "Gewicht", exact: true }).click();
    await expect(page.locator(".compact-chart text")).toHaveCount(1);
    await expect(page.getByText(/Verandering:/)).toHaveCount(0);
    await page
      .getByRole("button", { name: "Alle metingen", exact: true })
      .scrollIntoViewIfNeeded();
    if (test.info().project.name === "mobiel-360") {
      const action = await page
          .getByRole("button", { name: "Alle metingen", exact: true })
          .boundingBox(),
        nav = await page.getByRole("navigation").boundingBox();
      expect(action!.y + action!.height).toBeLessThanOrEqual(nav!.y);
    }
    await page.clock.fastForward(250);
    await page.screenshot({
      path:
        test.info().project.name === "mobiel-360"
          ? `docs/screenshots/gewicht-${key}-mobiel-360.png`
          : test.info().outputPath(`gewicht-${key}.png`),
    });
    await sync(page);
    await page.reload();
    await sync(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", key);
  }
});
