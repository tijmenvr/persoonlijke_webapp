import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { builtinExercises, emptyRows, id } from "../../src/domain";
import { comparisonPeriods } from "../../src/fitnessProgress";
const api = "http://127.0.0.1:54329";
async function login(page: Page) {
  await page.goto("/");
  await page
    .getByLabel("E-mailadres", { exact: true })
    .fill("anna@example.invalid");
  await page
    .getByLabel("Wachtwoord", { exact: true })
    .fill("test-password-123");
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await synced(page);
}
async function synced(page: Page) {
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
}
async function go(page: Page, name: string) {
  await page
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();
}
async function pick(page: Page, name: string) {
  await page.getByRole("dialog").getByLabel("Zoek een oefening").fill(name);
  await page
    .getByRole("dialog")
    .getByRole("button")
    .filter({ has: page.getByText(name, { exact: true }) })
    .click();
}
test.beforeEach(async ({ request }) => {
  await request.post(api + "/__test/reset");
});
test.afterEach(async ({ page }, info) => {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("scherm.png"),
    fullPage: true,
  });
});
test("workout samenstellen, dupliceren, timer hervatten en vaste eindduur", async ({
  page,
}) => {
  await login(page);
  await page.clock.install();
  await go(page, "Fitness");
  await page.getByRole("button", { name: "Workouts", exact: true }).click();
  await page
    .getByRole("button", { name: "+ Workout maken", exact: true })
    .click();
  await page.getByLabel("Workoutnaam").fill("Maandag – Upper body");
  await pick(page, "Bankdrukken");
  await page.getByLabel("Geplande sets oefening 1").fill("1");
  await pick(page, "Pull-ups");
  await page.getByLabel("Geplande sets oefening 2").fill("1");
  await page
    .getByRole("button", { name: "Workout opslaan", exact: true })
    .click();
  const routine = page
    .locator(".item")
    .filter({ hasText: "Maandag – Upper body" });
  await routine.locator("summary").click();
  await routine
    .getByRole("button", { name: "Dupliceren", exact: true })
    .click();
  await expect(
    page.locator(".item").filter({ hasText: "(kopie)" }),
  ).toHaveCount(1);
  await routine
    .filter({ hasNotText: "(kopie)" })
    .getByRole("button", { name: "Start workout", exact: true })
    .click();
  for (const e of await page.locator(".exercise").all()) {
    await e.getByLabel("Set 1 gewicht", { exact: true }).fill("60");
    await e.getByLabel("Set 1 herhalingen", { exact: true }).fill("8");
    await e.getByLabel("Set 1 afvinken", { exact: true }).click();
  }
  await page.clock.fastForward(65000);
  await go(page, "School");
  await page.clock.fastForward(60000);
  await page.getByRole("button", { name: /Hervat training/ }).click();
  await expect(page.getByLabel("Sessieduur", { exact: true })).toHaveText(
    "00:02:05",
  );
  await synced(page);
  await page.reload();
  await expect(page.getByLabel("Sessieduur", { exact: true })).toHaveText(
    "00:02:05",
  );
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Training afronden", exact: true })
    .click();
  await expect(page.getByLabel("Sessieduur", { exact: true })).toHaveText(
    "00:02:05",
  );
  await page.clock.fastForward(60000);
  await expect(page.getByLabel("Sessieduur", { exact: true })).toHaveText(
    "00:02:05",
  );
  await synced(page);
  await page.reload();
  await page
    .getByRole("button", { name: "Maandag – Upper body", exact: false })
    .filter({ has: page.locator("strong") })
    .first()
    .click();
  await expect(page.getByLabel("Sessieduur", { exact: true })).toHaveText(
    "00:02:05",
  );
  await page.getByRole("button", { name: "Workouts", exact: true }).click();
  await page
    .locator(".item")
    .filter({ hasText: "Maandag – Upper body", hasNotText: "(kopie)" })
    .getByRole("button", { name: "Start workout", exact: true })
    .click();
  await expect(page.locator(".previous").first()).toHaveText(
    "Vorige keer: 60 kg × 8",
  );
});
test("Nederlandse en Engelse catalogus, filters en idempotente herimport", async ({
  page,
}) => {
  await login(page);
  await go(page, "Fitness");
  await page.getByRole("button", { name: "+ Training starten" }).click();
  await page
    .getByRole("button", { name: "+ Oefening toevoegen", exact: true })
    .click();
  for (const query of ["bankdrukken", "bench press"]) {
    await page.getByLabel("Zoek een oefening").fill(query);
    await expect(
      page.getByRole("dialog").getByText("Bankdrukken", { exact: true }),
    ).toBeVisible();
  }
  await page.getByLabel("Spiergroep", { exact: true }).selectOption("Borst");
  await page.getByLabel("Materiaal", { exact: true }).selectOption("barbell");
  await expect(
    page.getByRole("dialog").getByText("Bankdrukken", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Sluiten", { exact: true }).click();
  await synced(page);
  const count = await page.evaluate(() => {
    const k = Object.keys(localStorage).find((k) =>
      k.startsWith("progressie:v1:"),
    )!;
    return JSON.parse(localStorage.getItem(k)!).rows.exercises.length;
  });
  await page.reload();
  await synced(page);
  const next = await page.evaluate(() => {
    const k = Object.keys(localStorage).find((k) =>
      k.startsWith("progressie:v1:"),
    )!;
    return JSON.parse(localStorage.getItem(k)!).rows.exercises.length;
  });
  expect(next).toBe(count);
  expect(count).toBeGreaterThanOrEqual(880);
});
test("progressie +8,3% met onderliggende sets; correctie en verwijdering werken door", async ({
  page,
  request,
}) => {
  const p = comparisonPeriods(),
    rows = emptyRows();
  rows.exercises = [builtinExercises[0]];
  for (const [date, weight] of [
    [p.previousStart, 60],
    [p.end, 65],
  ] as const) {
    const w = {
      id: id(),
      name: "Tijdelijke vergelijking",
      startedAt: date + "T12:00:00.000Z",
      endedAt: date + "T13:00:00.000Z",
      routineId: null,
    };
    const e = {
      id: id(),
      workoutId: w.id,
      exerciseId: builtinExercises[0].id,
      position: 0,
    };
    rows.workouts.push(w);
    rows.workout_exercises.push(e);
    rows.sets.push({
      id: id(),
      workoutExerciseId: e.id,
      position: 0,
      weight,
      reps: 8,
      seconds: null,
      done: true,
    });
  }
  const auth = await request.post(api + "/auth/v1/token?grant_type=password", {
    data: { email: "anna@example.invalid", password: "test-password-123" },
  });
  const { access_token } = await auth.json();
  const headers = { authorization: `Bearer ${access_token}` };
  await request.post(api + "/rest/v1/rpc/apply_changes", {
    headers,
    data: {
      changes: Object.entries(rows).flatMap(([kind, list]) =>
        list.map((data) => ({ kind, id: data.id, data, opId: id() })),
      ),
    },
  });
  await login(page);
  await go(page, "Fitness");
  await page.getByRole("button", { name: "Progressie", exact: true }).click();
  await page
    .getByRole("button", { name: /Borst · prestatie-indicatie \+8,3%/ })
    .click();
  await expect(
    page.getByText("Gebaseerd op 1 oefening", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("(65 − 60) / 60 × 100 = 8,3%", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(new RegExp(rows.sets[0].id))).toBeVisible();
  await request.post(api + "/rest/v1/rpc/apply_changes", {
    headers,
    data: {
      changes: [
        {
          kind: "sets",
          id: rows.sets[1].id,
          opId: id(),
          data: { ...rows.sets[1], weight: 66 },
        },
      ],
    },
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Borst · prestatie-indicatie \+10%/ }),
  ).toBeVisible();
  await request.post(api + "/rest/v1/rpc/apply_changes", {
    headers,
    data: {
      changes: [{ kind: "sets", id: rows.sets[1].id, opId: id(), data: null }],
    },
  });
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: /Borst · Nog geen vergelijking mogelijk/,
    }),
  ).toBeVisible();
});
test("87,5 kg, bijwerken op dezelfde dag, grafiek, export en verwijderen", async ({
  page,
}) => {
  await login(page);
  await go(page, "Fitness");
  await page.getByRole("button", { name: "Gewicht", exact: true }).click();
  await page.getByRole("button", { name: "+ Meting", exact: true }).click();
  await page.getByLabel("Lichaamsgewicht (kg)", { exact: true }).fill("87,5");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(page.locator(".latest-weight")).toHaveText("87,5 kg");
  await page.getByRole("button", { name: "+ Meting", exact: true }).click();
  await page.getByLabel("Lichaamsgewicht (kg)", { exact: true }).fill("87,2");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Gewichtsgeschiedenis" }).locator(".item"),
  ).toHaveCount(1);
  await page
    .getByRole("region", { name: "Gewichtsgeschiedenis" })
    .getByRole("button", { name: /87,2 kg/ })
    .click();
  await page.getByLabel("Lichaamsgewicht (kg)", { exact: true }).fill("87,1");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(page.locator(".latest-weight")).toHaveText("87,1 kg");
  await page.locator(".weight-chart g").click();
  await expect(
    page.getByRole("status").filter({ hasText: "87,1 kg" }),
  ).toBeVisible();
  await synced(page);
  await page.reload();
  await expect(page.locator(".latest-weight")).toHaveText("87,1 kg");
  await page
    .getByRole("button", { name: "Instellingen", exact: true })
    .last()
    .click();
  const dl = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "Alle gegevens exporteren (JSON)",
      exact: true,
    })
    .click();
  const download = await dl;
  const backup = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(backup.data.body_weights).toHaveLength(1);
  expect(backup.data.body_weights[0].kg).toBe(87.1);
  await page.getByLabel("Sluiten", { exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Meting verwijderen", exact: true })
    .click();
  await expect(page.locator(".latest-weight")).toHaveText("Nog geen meting");
});

test("ontbrekende Supabase-functie bewaart lokale wijzigingen en synchroniseert na herstel", async ({
  page,
}) => {
  await login(page);
  await page.route("**/rest/v1/rpc/apply_changes", (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({
        code: "PGRST202",
        message:
          "Could not find the function public.apply_changes(changes) in the schema cache",
      }),
    }),
  );
  await page.getByLabel("Taken toevoegen", { exact: true }).click();
  await page.getByLabel("Nieuwe taak").fill("Bewaren bij ontbrekende RPC");
  await page.getByLabel("Nieuwe taak").press("Enter");
  await expect(page.getByRole("alert")).toContainText("supabase/setup.sql");
  await expect(page.getByRole("alert")).toContainText(
    "lokale wijzigingen blijven bewaard",
  );
  const pending = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) =>
      k.startsWith("progressie:v1:"),
    )!;
    return JSON.parse(localStorage.getItem(key)!).pending;
  });
  expect(pending).toHaveLength(1);
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("supabase/setup.sql");
  await expect(page.locator(".task-item")).toContainText(
    "Bewaren bij ontbrekende RPC",
  );
  await page.unroute("**/rest/v1/rpc/apply_changes");
  await page
    .getByRole("button", { name: "Synchroniseer", exact: true })
    .click();
  await synced(page);
  await page.reload();
  await synced(page);
  await expect(page.locator(".task-item")).toHaveCount(1);
  await expect(page.locator(".task-item")).toContainText(
    "Bewaren bij ontbrekende RPC",
  );
});
