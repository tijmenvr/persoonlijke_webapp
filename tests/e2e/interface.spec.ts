import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  builtinExercises,
  emptyRows,
  id,
  kinds,
  movePeriod,
  periodStart,
  today,
} from "../../src/domain";
const api = "http://127.0.0.1:54329";
const longGoal =
  "Een onderbouwd studieplan maken en iedere week rustig terugkijken op mijn persoonlijke ontwikkeling en leerdoelen";
function fixture() {
  const rows = emptyRows();
  rows.exercises = structuredClone(builtinExercises);
  const previous = {
    id: id(),
    name: "Bovenlichaam vorige keer",
    startedAt: "2026-12-03T09:00:00.000Z",
    endedAt: "2026-12-03T10:00:00.000Z",
    routineId: null,
  };
  const active = {
    id: id(),
    name: "Bovenlichaam · donderdag",
    startedAt: new Date().toISOString(),
    endedAt: null,
    routineId: null,
  };
  rows.workouts = [previous, active];
  for (const [index, name] of [
    "Bankdrukken",
    "Pull-ups",
    "Plank",
    "Farmer hold",
    "Push-ups",
  ].entries()) {
    const ex = rows.exercises.find((e) => e.name === name)!;
    for (const w of [previous, active]) {
      const link = {
        id: id(),
        workoutId: w.id,
        exerciseId: ex.id,
        position: index,
      };
      rows.workout_exercises.push(link);
      for (let pos = 0; pos < (name === "Bankdrukken" ? 3 : 1); pos++)
        rows.sets.push({
          id: id(),
          workoutExerciseId: link.id,
          position: pos,
          weight:
            ex.type === "bodyweight" ? 10 : ex.type === "weight_time" ? 24 : 60,
          reps: ex.type === "reps" ? 12 : 8,
          seconds: ex.type === "time" ? 45 : 40,
          done: w.id === previous.id || (name === "Bankdrukken" && pos === 0),
        });
    }
  }
  rows.goals = [
    {
      id: id(),
      title: longGoal,
      period: "week",
      date: periodStart(today(), "week"),
      target: null,
      count: 0,
      done: false,
    },
    {
      id: id(),
      title: "3 keer trainen",
      period: "week",
      date: periodStart(today(), "week"),
      target: 3,
      count: 2,
      done: false,
    },
  ];
  rows.books = [
    {
      id: id(),
      title: "Een kleine geschiedenis van bijna alles",
      author: "Bill Bryson",
      status: "reading",
      pages: 540,
      page: 80,
      note: "",
      readDate: null,
    },
  ];
  const commerce = { id: id(), name: "E-commerce", archived: false },
    research = { id: id(), name: "Onderzoeksvaardigheden", archived: false };
  rows.subjects = [commerce, research];
  rows.deadlines = [
    {
      id: id(),
      subjectId: commerce.id,
      title: "Onderzoeksrapport inleveren",
      date: movePeriod(today(), "day", -1),
      time: null,
      done: false,
    },
    {
      id: id(),
      subjectId: research.id,
      title: "Interviewvragen en onderzoeksopzet bespreken",
      date: movePeriod(today(), "day", 1),
      time: "13:30",
      done: false,
    },
    {
      id: id(),
      subjectId: commerce.id,
      title: "Presentatie voorbereiden",
      date: movePeriod(today(), "day", 4),
      time: null,
      done: false,
    },
  ];
  rows.tasks = [
    {
      id: id(),
      subjectId: commerce.id,
      title: "Twee kiters interviewen",
      deadlineId: rows.deadlines[0].id,
      done: false,
    },
    {
      id: id(),
      subjectId: commerce.id,
      title: "Feedback in het rapport verwerken",
      deadlineId: null,
      done: false,
    },
  ];
  rows.notes = [
    {
      id: id(),
      subjectId: commerce.id,
      title: "Feedback docent",
      text: "Vraag door naar het gedrag van klanten.\nBeschrijf per interview wat je hebt geleerd en welke keuzes je daardoor aanpast.",
      updatedAt: new Date().toISOString(),
    },
  ];
  return rows;
}
async function login(page: Page) {
  await page.goto("/");
  await page
    .getByLabel("E-mailadres", { exact: true })
    .fill("anna@example.invalid");
  await page
    .getByLabel("Wachtwoord", { exact: true })
    .fill("test-password-123");
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
}
async function go(page: Page, label: string) {
  await page
    .getByRole("navigation")
    .getByRole("button", { name: label, exact: true })
    .click();
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
test.beforeEach(async ({ request, page }) => {
  await request.post(api + "/__test/reset");
  const auth = await request.post(api + "/auth/v1/token?grant_type=password", {
    data: { email: "anna@example.invalid", password: "test-password-123" },
  });
  const { access_token } = await auth.json();
  const data = fixture();
  const result = await request.post(api + "/rest/v1/rpc/apply_changes", {
    headers: { authorization: `Bearer ${access_token}` },
    data: {
      changes: kinds.flatMap((kind) =>
        data[kind].map((row) => ({ kind, id: row.id, data: row, opId: id() })),
      ),
    },
  });
  expect(result.ok()).toBe(true);
  await page.emulateMedia({ colorScheme: "light" });
});
test("donker thema · login, foutmelding, lege lijst, instellingen en toetsenbordfocus", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page
    .getByLabel("E-mailadres", { exact: true })
    .fill("anna@example.invalid");
  await page
    .getByLabel("Wachtwoord", { exact: true })
    .fill("verkeerd-wachtwoord");
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Dit is niet gelukt");
  await page.screenshot({ path: info.outputPath("login-fout.png") });
  await login(page);
  const nav = page
    .getByRole("navigation")
    .getByRole("button", { name: "Taken", exact: true });
  await page.keyboard.press("Tab");
  await nav.focus();
  expect(await nav.evaluate((e) => e.matches(":focus-visible"))).toBe(true);
  await expect(nav).toHaveCSS("outline-style", "solid");
  await page
    .getByRole("button", { name: "Instellingen", exact: true })
    .last()
    .click();
  await expect(page.getByRole("dialog")).toHaveCSS(
    "background-color",
    await page
      .locator("html")
      .evaluate((e) => getComputedStyle(e).getPropertyValue("--surface").trim())
      .then((hex) => {
        const n = parseInt(hex.slice(1), 16);
        return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
      }),
  );
  await page.getByLabel("Back-up importeren").setInputFiles({
    name: "ongeldig.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Er is niets gewijzigd",
  );
  await page.screenshot({ path: info.outputPath("instellingen.png") });
  await page.getByLabel("Sluiten", { exact: true }).click();
  await go(page, "Boeken");
  await expect(
    page.getByRole("region", { name: "Gelezen", exact: true }).locator(".book"),
  ).toHaveCount(0);
  await noOverflow(page);
});
test("donker thema · vijf settypen, vorige prestatie, volgende set, invoer en offline", async ({
  page,
  context,
}, info) => {
  await login(page);
  await go(page, "Fitness");
  await page.getByRole("button", { name: "Hervat", exact: true }).click();
  const bank = page.locator(".exercise").filter({
    has: page.getByRole("heading", { name: "Bankdrukken", exact: true }),
  });
  await expect(bank.locator(".set-next")).toContainText("Nu");
  await expect(bank.locator(".previous").nth(1)).toHaveText(
    "Vorige keer: 60 kg × 8",
  );
  const inputs = page.locator(".set-inputs input");
  for (const input of await inputs.all()) {
    const box = await input.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(48);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath("training.png"),
    fullPage: true,
  });
  if (info.project.name === "mobiel-360")
    await page.screenshot({ path: "docs/screenshots/training-360.png" });
  await bank.getByLabel("Set 2 gewicht", { exact: true }).fill("22,5");
  await bank.getByLabel("Set 2 herhalingen", { exact: true }).fill("9");
  await context.setOffline(true);
  await bank.getByLabel("Set 2 afvinken", { exact: true }).click();
  await expect(page.locator(".sync")).toContainText("Lokaal bewaard");
  await expect(bank.getByLabel("Set 2 heropenen", { exact: true })).toHaveText(
    "✓",
  );
  await expect(bank.locator(".set-next")).toContainText("3");
  await page.screenshot({ path: info.outputPath("offline.png") });
  await context.setOffline(false);
  await expect(page.locator(".sync")).toHaveText("Gesynchroniseerd");
  await noOverflow(page);
});
test("donker thema · doel afvinken, lange titel en pagina bijwerken met toetsenbordruimte", async ({
  page,
}, info) => {
  await login(page);
  const goal = page.locator(".task-item").filter({ hasText: longGoal });
  await expect(goal.getByText(longGoal, { exact: true })).toBeVisible();
  await goal
    .getByRole("button", { name: `${longGoal} afvinken`, exact: true })
    .click();
  await expect(goal).toHaveClass(/task-done/);
  await noOverflow(page);
  await go(page, "Boeken");
  await page
    .getByRole("button", { name: /Een kleine geschiedenis van bijna alles/ })
    .click();
  const input = page.getByLabel(
    "Huidige pagina Een kleine geschiedenis van bijna alles",
  );
  await input.fill("90");
  if (info.project.name === "mobiel-360") {
    await page.setViewportSize({ width: 360, height: 420 });
    await expect(page.locator("html")).toHaveClass(/keyboard-open/);
    await expect(page.locator(".sidebar")).toBeHidden();
    const button = page.getByRole("button", {
      name: "Pagina bijwerken",
      exact: true,
    });
    await expect(button).toBeInViewport();
    const box = await input.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(420);
  }
  await page
    .getByRole("button", { name: "Pagina bijwerken", exact: true })
    .click();
  await expect(page.locator(".book-line.open .pct")).toHaveText("17%");
  if (info.project.name === "mobiel-360") {
    await input.blur();
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(page.locator(".sidebar")).toBeVisible();
  }
  await noOverflow(page);
});
test("donker thema · schooldatums, Verlopen, Ingeleverd, taak en notitie", async ({
  page,
}, info) => {
  await login(page);
  await go(page, "School");
  await expect(page.locator(".overdue")).toContainText("Verlopen");
  await expect(page.locator(".deadline-date")).toHaveCount(3);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("school.png") });
  if (info.project.name === "desktop")
    await page.screenshot({ path: "docs/screenshots/school-desktop.png" });
  await page.getByRole("button", { name: /E-commerce.*open taken/ }).click();
  await page.getByLabel("Twee kiters interviewen afvinken").click();
  await expect(page.getByLabel("Twee kiters interviewen heropenen")).toHaveText(
    "✓",
  );
  await page.getByRole("button", { name: "Deadlines", exact: true }).click();
  const deadline = page
    .locator(".deadline-item")
    .filter({ hasText: "Onderzoeksrapport inleveren" });
  await deadline.getByLabel("Als ingeleverd markeren", { exact: true }).click();
  await expect(deadline).toContainText("Ingeleverd");
  await page.getByRole("button", { name: "Notities", exact: true }).click();
  await expect(page.getByText(/Vraag door naar het gedrag/)).toBeVisible();
  await noOverflow(page);
});
