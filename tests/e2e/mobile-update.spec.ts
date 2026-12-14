import { test, expect } from "@playwright/test";
import type { Page, APIRequestContext } from "@playwright/test";
import { builtinExercises, emptyRows, id } from "../../src/domain";
const api = "http://127.0.0.1:54329";
async function seed(request: APIRequestContext, count = 3) {
  const r = emptyRows();
  r.exercises = structuredClone(builtinExercises);
  r.routines = [
    {
      id: id(),
      name: "Maandag – Upper body",
      items: [
        { exerciseId: builtinExercises[0].id, sets: 1 },
        { exerciseId: builtinExercises[4].id, sets: 1 },
      ],
    },
  ];
  for (const [name, start, end] of [
    ["Avondtraining", "2026-11-10T22:45:00.000Z", "2026-11-11T00:30:00.000Z"],
    ["Ochtendtraining", "2026-11-10T08:00:00.000Z", "2026-11-10T09:00:00.000Z"],
    ["Upper body", "2026-12-11T08:00:00.000Z", "2026-12-11T09:00:00.000Z"],
  ]) {
    const w = {
        id: id(),
        name,
        startedAt: start,
        endedAt: end,
        routineId: r.routines[0].id,
      },
      e = {
        id: id(),
        workoutId: w.id,
        exerciseId: builtinExercises[0].id,
        position: 0,
      };
    r.workouts.push(w);
    r.workout_exercises.push(e);
    r.sets.push({
      id: id(),
      workoutExerciseId: e.id,
      position: 0,
      weight: 60,
      reps: 8,
      seconds: null,
      done: true,
    });
  }
  r.body_weights = [
    { id: id(), date: "2025-01-03", kg: 90 },
    { id: id(), date: "2026-12-09", kg: 87.5 },
    { id: id(), date: "2026-12-10", kg: 87.2 },
  ].slice(0, count);
  const a = await request.post(api + "/auth/v1/token?grant_type=password", {
      data: { email: "anna@example.invalid", password: "test-password-123" },
    }),
    { access_token } = await a.json();
  expect(
    (
      await request.post(api + "/rest/v1/rpc/apply_changes", {
        headers: { authorization: `Bearer ${access_token}` },
        data: {
          changes: Object.entries(r).flatMap(([kind, list]) =>
            list.map((data) => ({ kind, id: data.id, opId: id(), data })),
          ),
        },
      })
    ).ok(),
  ).toBe(true);
}
async function login(p: Page) {
  await p.goto("/");
  await p
    .getByLabel("E-mailadres", { exact: true })
    .fill("anna@example.invalid");
  await p.getByLabel("Wachtwoord", { exact: true }).fill("test-password-123");
  await p.getByRole("button", { name: "Inloggen", exact: true }).click();
  await sync(p);
}
async function sync(p: Page) {
  await expect(p.locator(".sync")).toHaveText("Gesynchroniseerd");
}
async function go(p: Page, name: string) {
  await p
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();
}
async function theme(p: Page, name: string) {
  await p
    .getByRole("button", { name: "Instellingen", exact: true })
    .last()
    .click();
  await p.getByRole("button", { name, exact: true }).click();
  await expect(p.getByRole("button", { name, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.getByLabel("Sluiten", { exact: true }).click();
}
async function start(p: Page) {
  await go(p, "Fitness");
  await p.getByRole("button", { name: "Trainingen", exact: true }).click();
  await p.getByRole("button", { name: "Kracht", exact: true }).click();
  await p.getByRole("button", { name: "Start", exact: true }).click();
}
test.beforeEach(async ({ request, page }) => {
  await request.post(api + "/__test/reset");
  await page.clock.install({ time: new Date("2026-12-11T12:00:00Z") });
  // Keep elapsed-time assertions independent of CI rendering/network speed.
  await page.clock.pauseAt(new Date("2026-12-11T12:00:01Z"));
});
test.afterEach(async ({ page }) => {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("mobiele update: beide thema en alle secties, agenda screenshots", async ({
  page,
  request,
}, info) => {
  await seed(request);
  await login(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  for (const [name, mode, bg, fg] of [
    ["Licht", "light", "rgb(255, 255, 255)", "rgb(17, 17, 17)"],
    ["Donker", "dark", "rgb(0, 0, 0)", "rgb(255, 255, 255)"],
  ]) {
    await theme(page, name);
    for (const section of ["Taken", "Fitness", "Boeken", "School"]) {
      await go(page, section);
      await expect(page.locator("body")).toHaveCSS("background-color", bg);
      await expect(page.locator("html")).toHaveCSS("color", fg);
      await expect(page.locator("html")).toHaveCSS("color-scheme", mode);
    }
    await page.reload();
    await sync(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
    await go(page, "Fitness");
    await expect(
      page.getByRole("button", { name: "Agenda", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    if (info.project.name === "mobiel-360")
      await page.screenshot({
        path: `docs/screenshots/fitness-agenda-${mode}-360.png`,
        fullPage: true,
      });
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
      "BODY",
    );
  }
});
test("mobiele update: maandagenda, twee sessies en swipe richting", async ({
  page,
  request,
}) => {
  await seed(request);
  await login(page);
  await go(page, "Fitness");
  await page.getByLabel("Vorige maand", { exact: true }).click();
  const day = page.getByRole("button", {
    name: /10 november 2026 · 2 trainingen/,
  });
  await day.click();
  await expect(day.locator(".training-dot")).toBeVisible();
  await expect(page.locator(".agenda-session")).toHaveCount(2);
  await expect(
    page.getByRole("region", { name: "Trainingen op geselecteerde dag" }),
  ).toContainText("23:45");
  await page.getByRole("button", { name: /Avondtraining/ }).click();
  await expect(page.locator(".exercise")).toContainText("Bankdrukken");
  await expect(page.getByLabel("Set 1 gewicht", { exact: true })).toHaveValue(
    "60",
  );
  await page.getByRole("button", { name: "Terug naar agenda" }).click();
  const c = page.getByRole("region", { name: "Trainingsagenda" });
  await c.dispatchEvent("pointerdown", { clientX: 200, clientY: 100 });
  await c.dispatchEvent("pointerup", { clientX: 190, clientY: 230 });
  await expect(
    page.getByRole("heading", { name: "november 2026", exact: true }),
  ).toBeVisible();
  await c.dispatchEvent("pointerdown", { clientX: 250, clientY: 100 });
  await c.dispatchEvent("pointerup", { clientX: 100, clientY: 110 });
  await expect(
    page.getByRole("heading", { name: "december 2026", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Vandaag", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /11 december 2026 · 1 trainingen/ }),
  ).toHaveAttribute("aria-pressed", "true");
});
test("mobiele update: workout, thema, herladen en vaste duur", async ({
  page,
  request,
}) => {
  await seed(request);
  await login(page);
  await start(page);
  await expect(page.locator(".exercise")).toHaveCount(2);
  const b = page.locator(".exercise").first();
  await b.getByLabel("Set 1 gewicht", { exact: true }).fill("65");
  await b.getByLabel("Set 1 herhalingen", { exact: true }).fill("8");
  await b.getByLabel("Set 1 afvinken", { exact: true }).click();
  await page.clock.fastForward(65000);
  await theme(page, "Licht");
  await expect(b.getByLabel("Set 1 gewicht", { exact: true })).toHaveValue(
    "65",
  );
  await sync(page);
  await page.reload();
  await sync(page);
  await expect(page.locator(".active-session")).toContainText("00:01:05");
  await page.getByRole("button", { name: "Hervat", exact: true }).click();
  await expect(page.locator(".set-done")).toHaveCount(1);
  await expect(page.locator(".previous").first()).toHaveText(
    "Vorige keer: 60 kg × 8",
  );
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Training afronden", exact: true })
    .click();
  const row = page
    .locator(".agenda-session")
    .filter({ hasText: "Maandag – Upper body" });
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(page.getByLabel("Sessieduur", { exact: true })).toHaveText(
    "00:01:05",
  );
  await page.clock.fastForward(60000);
  await expect(page.getByLabel("Sessieduur", { exact: true })).toHaveText(
    "00:01:05",
  );
  await sync(page);
  await page.reload();
  await sync(page);
  await expect(row).toHaveCount(1);
});
test("mobiele update: lopende sessie verwijderen met wachtende wijzigingen", async ({
  page,
  request,
  context,
}) => {
  await seed(request);
  await login(page);
  await start(page);
  await sync(page);
  await context.setOffline(true);
  await page
    .locator(".exercise")
    .first()
    .getByLabel("Set 1 gewicht", { exact: true })
    .fill("67,5");
  await page.getByRole("button", { name: "Trainingen", exact: true }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  await page
    .getByRole("button", { name: "Hervat huidige workout", exact: true })
    .click();
  await expect(
    page
      .locator(".exercise")
      .first()
      .getByLabel("Set 1 gewicht", { exact: true }),
  ).toHaveValue("67,5");
  for (const action of ["Verder trainen", "Verwijderen"]) {
    await page.locator(".workout-title summary").click();
    await page
      .getByRole("button", { name: "Huidige workout verwijderen", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: action, exact: true })
      .click();
  }
  await expect(page.locator(".active-session")).toHaveCount(0);
  await context.setOffline(false);
  await sync(page);
  await page.reload();
  await sync(page);
  await expect(
    page.getByRole("button", { name: "Hervat", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".agenda-session")).toHaveCount(1);
  await page.getByRole("button", { name: "Trainingen", exact: true }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  await expect(
    page.getByText("Maandag – Upper body", { exact: true }),
  ).toBeVisible();
});
for (const count of [0, 1, 3])
  test(`mobiele update: Alle metingen regressie ${count}`, async ({
    page,
    request,
  }) => {
    await seed(request, count);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await login(page);
    await go(page, "Fitness");
    await page.getByRole("button", { name: "Gewicht", exact: true }).click();
    await page
      .getByRole("button", { name: "Alle metingen", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Alle metingen", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Gewichtsgeschiedenis" })
        .locator(".open-row"),
    ).toHaveCount(count);
    if (!count)
      await expect(
        page.getByText("Nog geen metingen", { exact: true }),
      ).toBeVisible();
    if (count === 3)
      await expect(
        page
          .getByRole("region", { name: "Gewichtsgeschiedenis" })
          .locator(".open-row")
          .first(),
      ).toContainText("87,2 kg");
    await page
      .getByRole("button", { name: "Terug naar gewichtsoverzicht" })
      .click();
    await expect(page.locator(".latest-weight")).toBeVisible();
    await page.getByRole("button", { name: "+ Meting", exact: true }).click();
    await page.getByLabel("Lichaamsgewicht (kg)", { exact: true }).fill("87,5");
    await page.getByRole("button", { name: "Opslaan", exact: true }).click();
    await page
      .getByRole("button", { name: "Alle metingen", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Gewichtsgeschiedenis" }),
    ).toContainText("87,5 kg");
    expect(errors).toEqual([]);
  });
test("mobiele update: onderste taakregels en lege velden", async ({
  page,
  request,
}) => {
  await seed(request);
  await login(page);
  for (const [action, title] of [
    ["+ Dagtaak toevoegen", "Korte taak"],
    ["+ Langetermijntaak toevoegen", "Lange taak"],
  ]) {
    await page.getByRole("button", { name: action, exact: true }).click();
    expect(
      await page
        .getByLabel("Nieuwe taak", { exact: true })
        .getAttribute("placeholder"),
    ).toBeNull();
    await page.getByLabel("Nieuwe taak", { exact: true }).fill(title);
    await page.getByLabel("Nieuwe taak", { exact: true }).press("Enter");
    await page.getByLabel(title + " afvinken").click();
    await sync(page);
    await page.reload();
    await sync(page);
    await page.getByLabel(title + " heropenen").click();
    await page.getByLabel(title + " afvinken").click();
    await page.getByLabel("Taak verwijderen", { exact: true }).click();
    await expect(page.locator(".task-item")).toHaveCount(0);
  }
  await go(page, "Fitness");
  await page.getByRole("button", { name: "Trainingen", exact: true }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  await page
    .getByRole("button", { name: "Workout maken", exact: true })
    .click();
  await expect(page.getByLabel("Zoek een oefening")).toHaveValue("");
  expect(await page.locator("[placeholder]").count()).toBe(0);
});

test("mobiele update: ophalen mislukt behoudt metingen en Opnieuw proberen herstelt", async ({
  page,
  request,
}) => {
  await seed(request);
  await login(page);
  await page.route("**/rest/v1/rpc/get_progress", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        code: "PGRST002",
        message: "Database tijdelijk niet bereikbaar",
      }),
    }),
  );
  await page.reload();
  await go(page, "Fitness");
  await page.getByRole("button", { name: "Gewicht", exact: true }).click();
  await page
    .getByRole("button", { name: "Alle metingen", exact: true })
    .click();
  await expect(
    page
      .getByRole("region", { name: "Gewichtsgeschiedenis" })
      .locator(".open-row"),
  ).toHaveCount(3);
  // Een tijdelijke serverfout wordt stil opnieuw geprobeerd; geen melding.
  await expect(
    page.getByText("Gewichtsmetingen ophalen mislukt.", { exact: false }),
  ).toHaveCount(0);
  await page.unroute("**/rest/v1/rpc/get_progress");
  await page.evaluate(() => window.dispatchEvent(new Event("progress-sync")));
  await sync(page);
  await expect(
    page.getByRole("button", { name: "Opnieuw proberen", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "Gewichtsgeschiedenis" })
      .locator(".open-row"),
  ).toHaveCount(3);
});
