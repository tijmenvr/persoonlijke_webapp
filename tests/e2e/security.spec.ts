import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { emptyRows, id, builtinExercises } from "../../src/domain";
const api = "http://127.0.0.1:54329";
async function login(p: Page, email = "anna@example.invalid") {
  await p.goto("/");
  await p.getByLabel("E-mailadres", { exact: true }).fill(email);
  await p.getByLabel("Wachtwoord", { exact: true }).fill("test-password-123");
  await p.getByRole("button", { name: "Inloggen", exact: true }).click();
  await expect(p.locator(".sync")).toHaveText("Gesynchroniseerd");
}
async function settings(p: Page) {
  await p
    .getByRole("button", { name: "Instellingen", exact: true })
    .last()
    .click();
}
test.beforeEach(async ({ request }) => {
  await request.post(api + "/__test/reset");
});
test("security: gedeelde tokenlink neemt geen account over", async ({
  page,
  request,
}) => {
  const auth = await request.post(api + "/auth/v1/token?grant_type=password", {
    data: { email: "bas@example.invalid", password: "test-password-123" },
  });
  const session = await auth.json();
  await page.goto(
    "/taken#" +
      new URLSearchParams({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: "3600",
        token_type: "bearer",
        type: "signup",
      }),
  );
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByLabel("E-mailadres", { exact: true })).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
});
test("security: late import herstelt accountcache niet na uitloggen", async ({
  page,
}) => {
  await login(page);
  const data = emptyRows();
  data.goals = [
    {
      id: id(),
      title: "Import van account A",
      period: "day",
      date: "2026-12-11",
      target: null,
      count: 0,
      done: false,
    },
  ];
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let delivered!: () => void;
  const delivery = new Promise<void>((r) => (delivered = r));
  let received!: () => void;
  const ready = new Promise<void>((r) => (received = r));
  await page.route("**/rest/v1/rpc/apply_changes", async (route) => {
    if (
      !route
        .request()
        .postDataJSON()
        .changes?.some(
          (c: { data?: { title?: string } }) =>
            c.data?.title === "Import van account A",
        )
    )
      return route.continue();
    const response = await route.fetch();
    received();
    await gate;
    try {
      await route.fulfill({ response });
    } catch {
    } finally {
      delivered();
    }
  });
  await settings(page);
  await page.getByLabel("Back-up importeren").setInputFiles({
    name: "security.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        data,
      }),
    ),
  });
  await page.getByRole("button", { name: "Deze gegevens importeren" }).click();
  await ready;
  await page.getByRole("button", { name: "Uitloggen", exact: true }).click();
  await login(page, "bas@example.invalid");
  release();
  await delivery;
  // Laat de gecontroleerd vertraagde respons ook door de browser verwerken.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 150)));
  await page.unroute("**/rest/v1/rpc/apply_changes");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          Object.keys(localStorage).filter(
            (k) =>
              k.startsWith("progressie:v1:") &&
              k.endsWith("11111111-1111-4111-8111-111111111111"),
          ).length,
      ),
    )
    .toBe(0);
});

test("security: PKCE-herstellink blijft in dezelfde browser en werkt met eigen account", async ({
  page,
  request,
}) => {
  const fixture = await (
    await request.post(api + "/auth/v1/token?grant_type=password", {
      data: { email: "anna@example.invalid", password: "test-password-123" },
    })
  ).json();
  let redirect = "";
  let exchanged = false,
    updated = false;
  await page.route("**/auth/v1/recover*", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.code_challenge_method).toBe("s256");
    expect(body.code_challenge.length).toBeGreaterThan(20);
    redirect = new URL(route.request().url()).searchParams.get("redirect_to")!;
    await route.fulfill({ json: {} });
  });
  await page.route("**/auth/v1/token?grant_type=pkce", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.code_verifier.length).toBeGreaterThan(20);
    expect(body.auth_code).toBe("security-code");
    exchanged = true;
    await route.fulfill({ json: fixture });
  });
  await page.route("**/auth/v1/user", async (route) => {
    if (route.request().method() === "PUT") {
      updated = true;
      await route.fulfill({ json: fixture.user });
    } else await route.continue();
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Wachtwoord vergeten?", exact: true })
    .click();
  await page
    .getByLabel("E-mailadres", { exact: true })
    .fill("anna@example.invalid");
  await page
    .getByRole("button", { name: "Stuur herstellink", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Controleer je e-mail");
  const callback = new URL(redirect);
  expect(callback.origin).toBe("http://127.0.0.1:5184");
  expect(callback.pathname).toBe("/taken");
  callback.searchParams.set("code", "security-code");
  await page.goto(callback.href);
  await expect(
    page.getByRole("heading", { name: "Nieuw wachtwoord", exact: true }),
  ).toBeVisible();
  expect(exchanged).toBe(true);
  await page
    .getByLabel("Wachtwoord", { exact: true })
    .fill("new-test-password-only");
  await page
    .getByRole("button", { name: "Wachtwoord opslaan", exact: true })
    .click();
  await expect(page.getByRole("navigation")).toBeVisible();
  expect(updated).toBe(true);
});
test("security: geimporteerde HTML blijft tekst en export bevat alleen het eigen account", async ({
  page,
}) => {
  await login(page);
  const r = emptyRows(),
    payload = '<img src=x onerror="window.__xss=true">';
  r.goals = [
    {
      id: id(),
      title: payload,
      period: "day",
      date: "2026-12-11",
      target: null,
      count: 0,
      done: false,
    },
  ];
  r.exercises = [builtinExercises[0]];
  r.body_weights = [{ id: id(), date: "2025-01-03", kg: 87.5 }];
  r.workouts = [
    {
      id: id(),
      name: "Oude training",
      startedAt: "2025-01-03T09:00:00.000Z",
      endedAt: "2025-01-03T10:00:00.000Z",
      routineId: null,
    },
  ];
  r.workout_exercises = [
    {
      id: id(),
      workoutId: r.workouts[0].id,
      exerciseId: r.exercises[0].id,
      position: 0,
    },
  ];
  r.sets = [
    {
      id: id(),
      workoutExerciseId: r.workout_exercises[0].id,
      position: 0,
      weight: 60,
      reps: 8,
      seconds: null,
      done: true,
    },
  ];
  await settings(page);
  await page.getByLabel("Back-up importeren").setInputFiles({
    name: "text.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        data: r,
      }),
    ),
  });
  await page.getByRole("button", { name: "Deze gegevens importeren" }).click();
  await expect(page.getByText(payload, { exact: true })).toBeVisible();
  expect(await page.locator("main img").count()).toBe(0);
  expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
  await settings(page);
  const dl = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "Alle gegevens exporteren (JSON)",
      exact: true,
    })
    .click();
  const file = await dl;
  const exported = JSON.parse(
    await (
      await import("node:fs/promises")
    ).readFile((await file.path())!, "utf8"),
  );
  expect(exported.data.goals.map((g: { title: string }) => g.title)).toEqual([
    payload,
  ]);
  expect(exported.data.body_weights).toEqual(r.body_weights);
  expect(exported.data.workouts).toEqual(r.workouts);
  await page.getByLabel("Back-up importeren").setInputFiles({
    name: "roundtrip.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await page.getByRole("button", { name: "Deze gegevens importeren" }).click();
  await expect(page.getByText(payload, { exact: true })).toHaveCount(1);
  await settings(page);
  await page.getByLabel("Sluiten", { exact: true }).click();
});

test("security: schoolrecords afzonderlijk bewerken behoudt de overige gegevens", async ({
  page,
}) => {
  await login(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "School", exact: true })
    .click();
  await page
    .getByRole("button", { name: "+ Vak toevoegen", exact: true })
    .click();
  await page.getByLabel("Vaknaam", { exact: true }).fill("Securityvak");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page.getByRole("button", { name: /Securityvak.*open taken/ }).click();
  await page.getByLabel("Snel een taak toevoegen").fill("Eerste schooltaak");
  await page.getByRole("button", { name: "Toevoegen", exact: true }).click();
  const task = page.locator("article").filter({ hasText: "Eerste schooltaak" });
  await task.locator("summary").click();
  await task
    .getByRole("button", { name: "Bewerken / koppelen", exact: true })
    .click();
  await page.getByLabel("Titel", { exact: true }).fill("Gewijzigde schooltaak");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page.getByRole("button", { name: "Deadlines", exact: true }).click();
  await page
    .getByRole("button", { name: "+ Deadline toevoegen", exact: true })
    .click();
  await page.getByLabel("Titel", { exact: true }).fill("Eerste deadline");
  await page.getByLabel("Datum", { exact: true }).fill("2026-12-15");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  const deadline = page
    .locator("article")
    .filter({ hasText: "Eerste deadline" });
  await deadline.locator("summary").click();
  await deadline.getByRole("button", { name: "Bewerken", exact: true }).click();
  await page.getByLabel("Titel", { exact: true }).fill("Gewijzigde deadline");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page.getByRole("button", { name: "Notities", exact: true }).click();
  await page
    .getByRole("button", { name: "+ Notitie toevoegen", exact: true })
    .click();
  await page.getByLabel("Notitie", { exact: true }).fill("Eerste notitie");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  const note = page.locator("article").filter({ hasText: "Eerste notitie" });
  await note.locator("summary").click();
  await note
    .getByRole("button", { name: "Aanvullen / bewerken", exact: true })
    .click();
  await page.getByLabel("Notitie", { exact: true }).fill("Gewijzigde notitie");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page.locator("main > .row .menu summary").click();
  await page
    .getByRole("button", { name: "Vak hernoemen", exact: true })
    .click();
  await page
    .getByLabel("Vaknaam", { exact: true })
    .fill("Gewijzigd securityvak");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
  await page.reload();
  await page
    .getByRole("button", { name: /Gewijzigd securityvak.*open taken/ })
    .click();
  await expect(
    page.getByText("Gewijzigde schooltaak", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Deadlines", exact: true }).click();
  await expect(
    page.getByText("Gewijzigde deadline", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Notities", exact: true }).click();
  await expect(
    page.getByText("Gewijzigde notitie", { exact: true }),
  ).toBeVisible();
});

test("security: offline wijzigingen van A verschijnen niet bij B na accountwissel in een tweede tab", async ({
  page,
  context,
  request,
}) => {
  await login(page);
  await context.route("**/rest/v1/rpc/apply_changes", async (route) => {
    const bearer = route.request().headers().authorization?.split(" ")[1];
    let sub = "";
    try {
      sub = JSON.parse(
        Buffer.from(bearer!.split(".")[1], "base64url").toString(),
      ).sub;
    } catch {}
    if (sub === "11111111-1111-4111-8111-111111111111")
      return route.abort("internetdisconnected");
    await route.continue();
  });
  await page
    .getByRole("button", { name: "+ Dagtaak toevoegen", exact: true })
    .click();
  await page
    .getByLabel("Nieuwe taak", { exact: true })
    .fill("Alleen A offline");
  await page.getByLabel("Nieuwe taak", { exact: true }).press("Enter");
  await expect(page.locator(".sync")).toContainText("Lokaal bewaard");
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByRole("navigation")).toBeVisible();
  await settings(other);
  other.once("dialog", (d) => d.accept());
  await other.getByRole("button", { name: "Uitloggen", exact: true }).click();
  await login(other, "bas@example.invalid");
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByText("Alleen A offline", { exact: true })).toHaveCount(
    0,
  );
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
  const auth = await request.post(api + "/auth/v1/token?grant_type=password", {
      data: { email: "bas@example.invalid", password: "test-password-123" },
    }),
    b = await auth.json();
  const data = await (
    await request.post(api + "/rest/v1/rpc/get_progress", {
      headers: { authorization: `Bearer ${b.access_token}` },
      data: {},
    })
  ).json();
  expect(data.goals).toEqual([]);
  await other.close();
});
test("security: geweigerde sessie bewaart wachtrij en retry schrijft maar eenmaal", async ({
  page,
}) => {
  await login(page);
  await page.route("**/rest/v1/rpc/apply_changes", (r) =>
    r.fulfill({
      status: 401,
      json: { code: "PGRST303", message: "JWT expired" },
    }),
  );
  await page
    .getByRole("button", { name: "+ Dagtaak toevoegen", exact: true })
    .click();
  await page
    .getByLabel("Nieuwe taak", { exact: true })
    .fill("Wacht op geldige sessie");
  await page.getByLabel("Nieuwe taak", { exact: true }).press("Enter");
  await expect(page.locator(".sync")).toContainText("Lokaal bewaard");
  expect(
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) =>
        k.startsWith("progressie:v1:"),
      )!;
      return JSON.parse(localStorage.getItem(key)!).pending.length;
    }),
  ).toBe(1);
  await page.unroute("**/rest/v1/rpc/apply_changes");
  await page
    .getByRole("button", { name: "Synchroniseer", exact: true })
    .click();
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
  await page.reload();
  await expect(page.locator(".task-item")).toHaveCount(1);
});
test("security: wachtwoorden worden zonder stilzwijgend trimmen verstuurd", async ({
  page,
  request,
}) => {
  const fixture = await (
    await request.post(api + "/auth/v1/token?grant_type=password", {
      data: { email: "anna@example.invalid", password: "test-password-123" },
    })
  ).json();
  let checked = false;
  await page.route("**/auth/v1/token?grant_type=password", async (r) => {
    expect(r.request().postDataJSON().password).toBe(" test-password-123 ");
    checked = true;
    await r.fulfill({ json: fixture });
  });
  await page.goto("/");
  await page
    .getByLabel("E-mailadres", { exact: true })
    .fill("anna@example.invalid");
  await page
    .getByLabel("Wachtwoord", { exact: true })
    .fill(" test-password-123 ");
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await expect(page.getByRole("navigation")).toBeVisible();
  expect(checked).toBe(true);
});
