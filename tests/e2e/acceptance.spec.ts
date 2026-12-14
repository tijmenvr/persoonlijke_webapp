import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { builtinExercises, emptyRows, id } from "../../src/domain";
const api = "http://127.0.0.1:54329";
async function login(page: Page, email = "anna@example.invalid") {
  await page.goto("/");
  await page.getByLabel("E-mailadres", { exact: true }).fill(email);
  await page
    .getByLabel("Wachtwoord", { exact: true })
    .fill("test-password-123");
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await expect(page.getByRole("navigation")).toBeVisible();
  await synced(page);
}
test.afterEach(async ({ page }, info) => {
  if (!page.isClosed()) {
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath("scherm.png"),
      fullPage: true,
    });
  }
});
async function synced(page: Page) {
  await expect(page.locator(".sync[role=status]")).toHaveText(
    "Gesynchroniseerd",
    { timeout: 20000 },
  );
}
async function go(page: Page, name: string) {
  await page
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();
}
async function menu(item: ReturnType<Page["locator"]>) {
  await item.locator("summary").first().click();
}
async function addExercise(page: Page, name: string) {
  await page
    .getByRole("button", { name: "+ Oefening toevoegen", exact: true })
    .click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Zoek een oefening").fill(name);
  await modal
    .getByRole("button")
    .filter({ has: page.getByText(name, { exact: true }) })
    .click();
  return page
    .locator(".exercise")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
}
test.beforeEach(async ({ request, page }) => {
  await request.post(api + "/__test/reset");
  page.on("pageerror", (error) => console.error("Browserfout:", error.message));
  page.on("console", (message) => {
    if (message.type() === "error") console.error(message.text());
  });
});
test("1 · taken blijven op dezelfde plek na afvinken en herladen, heropenen en verwijderen", async ({
  page,
}) => {
  await login(page);
  await page.goto("/doelen");
  await expect(page).toHaveURL(/\/taken$/);
  for (const title of ["Eerste taak", "Tweede taak"]) {
    await page
      .getByRole("button", { name: "+ Dagtaak toevoegen", exact: true })
      .click();
    await page.getByLabel("Nieuwe taak").fill(title);
    await page.getByLabel("Nieuwe taak").press("Enter");
  }
  await page.getByLabel("Eerste taak afvinken").click();
  // Afgevinkte taken zakken automatisch naar onderen binnen de groep.
  await expect(page.locator(".task-item").last()).toHaveClass(/task-done/);
  await expect(page.locator(".task-item").last()).toContainText("Eerste taak");
  await synced(page);
  await page.reload();
  await expect(page.locator(".task-item").last()).toContainText("Eerste taak");
  await expect(page.locator(".task-item").last()).toHaveClass(/task-done/);
  await page.getByLabel("Eerste taak heropenen").click();
  await expect(page.locator(".task-item").first()).toContainText("Eerste taak");
  await expect(page.locator(".task-item").first()).not.toHaveClass(/task-done/);
  await page.getByLabel("Eerste taak afvinken").click();
  await page.getByLabel("Taak verwijderen", { exact: true }).click();
  await expect(page.locator(".task-item")).toHaveCount(1);
  // Geen terugkerende melding meer na verwijderen.
  await expect(page.getByRole("button", { name: "Ongedaan maken" })).toHaveCount(0);
  await page.getByRole("button", { name: "Tweede taak", exact: true }).click();
  await page.getByLabel("Groep").selectOption("long");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Langetermijntaken", exact: true }),
  ).toContainText("Tweede taak");
});

test("2 · bankdrukken, extra gewicht, plank, hervatten en vorige prestaties", async ({
  page,
}) => {
  await login(page);
  await go(page, "Fitness");
  await page.getByRole("button", { name: "+ Training starten" }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  await page
    .getByRole("button", { name: "Vrije krachttraining starten", exact: true })
    .click();
  const bench = await addExercise(page, "Bankdrukken");
  await bench.getByLabel("Set 1 gewicht", { exact: true }).fill("60");
  await bench.getByLabel("Set 1 herhalingen", { exact: true }).fill("8");
  await bench.getByLabel("Set 1 afvinken", { exact: true }).click();
  const pulls = await addExercise(page, "Pull-ups");
  await pulls.getByLabel("Set 1 gewicht", { exact: true }).fill("10");
  await pulls.getByLabel("Set 1 herhalingen", { exact: true }).fill("6");
  await pulls.getByLabel("Set 1 afvinken", { exact: true }).click();
  const plank = await addExercise(page, "Plank");
  await plank.getByLabel("Set 1 seconden", { exact: true }).fill("45");
  await plank.getByLabel("Set 1 afvinken", { exact: true }).click();
  await synced(page);
  await go(page, "School");
  await page.getByRole("button", { name: /Hervat training|^Hervat$/ }).click();
  await expect(page.locator(".exercise")).toHaveCount(3);
  await expect(page.locator(".set-done")).toHaveCount(3);
  await page.reload();
  await page.getByRole("button", { name: "Hervat", exact: true }).click();
  await expect(page.locator(".set-done")).toHaveCount(3);
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Training afronden", exact: true })
    .click();
  await synced(page);
  await page
    .locator(".agenda-session")
    .filter({ hasText: "Vrije training" })
    .click();
  const earlier = page.locator(".workout-title");
  await menu(earlier);
  await earlier
    .getByRole("button", { name: "Training herhalen", exact: true })
    .click();
  await expect(page.locator(".previous").nth(0)).toHaveText(
    "Vorige keer: 60 kg × 8",
  );
  await expect(page.locator(".previous").nth(1)).toHaveText(
    "Vorige keer: 10 kg extra × 6",
  );
  await expect(page.locator(".previous").nth(2)).toHaveText(
    "Vorige keer: 0:45 min",
  );
  await page.getByRole("button", { name: "Agenda", exact: true }).click();
  await page
    .locator(".agenda-session")
    .filter({ hasText: "Vrije training" })
    .click();
  const corrected = page.locator(".exercise").filter({
    has: page.getByRole("heading", { name: "Bankdrukken", exact: true }),
  });
  await corrected.getByLabel("Set 1 gewicht", { exact: true }).fill("65");
  await corrected.getByLabel("Set 1 herhalingen", { exact: true }).fill("9");
  await corrected.getByLabel("Set 1 afvinken", { exact: true }).click();
  await synced(page);
  await page.reload();
  await synced(page);
  await page
    .locator(".agenda-session")
    .filter({ hasText: "Vrije training" })
    .click();
  await expect(
    page
      .locator(".exercise")
      .first()
      .getByLabel("Set 1 gewicht", { exact: true }),
  ).toHaveValue("65");
});
test("3 · offline afgevinkte set komt eenmaal in PostgreSQL", async ({
  page,
  context,
  request,
}) => {
  await login(page);
  await go(page, "Fitness");
  await page.getByRole("button", { name: "+ Training starten" }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  await page
    .getByRole("button", { name: "Vrije krachttraining starten", exact: true })
    .click();
  const ex = await addExercise(page, "Bankdrukken");
  await ex.getByLabel("Set 1 gewicht", { exact: true }).fill("22,5");
  await ex.getByLabel("Set 1 herhalingen", { exact: true }).fill("9");
  await synced(page);
  await context.setOffline(true);
  await ex.getByLabel("Set 1 afvinken", { exact: true }).click();
  await expect(page.locator(".sync[role=status]")).toContainText(
    "Lokaal bewaard",
  );
  await go(page, "School");
  await page.getByRole("button", { name: /Hervat training|^Hervat$/ }).click();
  await expect(page.locator(".set-done")).toHaveCount(1);
  await context.setOffline(false);
  await synced(page);
  await page.evaluate(() => window.dispatchEvent(new Event("progress-sync")));
  await synced(page);
  const token = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) =>
      k.endsWith("-auth-token"),
    )!;
    return JSON.parse(localStorage.getItem(key)!).access_token;
  });
  const result = await request.post(api + "/rest/v1/rpc/get_progress", {
    headers: { authorization: `Bearer ${token}` },
    data: {},
  });
  const data = await result.json();
  expect(data.sets).toHaveLength(1);
  expect(data.sets[0]).toMatchObject({ done: true, weight: 22.5, reps: 9 });
});
test("4 · wishlist, pagina 80, eigen leesdatum, jaarfilter en terugdraaien", async ({
  page,
}) => {
  await login(page);
  await go(page, "Boeken");
  await page.getByRole("button", { name: "+ Boek" }).click();
  await page.getByLabel("Titel", { exact: true }).fill("De ontdekking");
  await page.getByLabel("Totaal pagina’s").fill("240");
  await page.getByLabel("Leeslijst").selectOption("wish");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  // Tikken op een boek klapt notities en acties direct onder de titel uit.
  await page.getByRole("button", { name: /De ontdekking/ }).click();
  await expect(page.getByLabel("Notities De ontdekking")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Start met lezen" }).click();
  await page.getByLabel("Huidige pagina De ontdekking").fill("80");
  await page
    .getByRole("button", { name: "Pagina bijwerken", exact: true })
    .click();
  await expect(page.locator(".book-line.open .pct")).toHaveText("33%");
  await page
    .getByRole("button", { name: "Niet uitgelezen", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Niet uitgelezen", exact: true }),
  ).toContainText("De ontdekking");
  await page.getByRole("button", { name: "Weer lezen" }).click();
  await page.getByRole("button", { name: "Uitgelezen", exact: true }).click();
  await page.locator(".book-line.open").getByLabel("Meer acties").click();
  await page.getByRole("button", { name: "Gegevens bewerken" }).click();
  await page.getByLabel("Leesdatum (bij gelezen)").fill("2025-11-02");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  for (const name of ["Aan het lezen", "Wil ik lezen", "Gelezen"])
    await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Gelezen", exact: true }),
  ).toContainText("nov 2025");
  await page.getByRole("button", { name: "Weer lezen" }).click();
  await expect(page.locator(".book-line.open .pct")).toHaveText("100%");
});
test("5 · vak, deadline, onafhankelijke taken, notitie, archiveren en terugzetten", async ({
  page,
}) => {
  await login(page);
  await go(page, "School");
  await page.getByRole("button", { name: "+ Vak toevoegen" }).click();
  await page.getByLabel("Vaknaam").fill("E-commerce");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page.getByRole("button", { name: /E-commerce.*open taken/ }).click();
  await page
    .getByLabel("Snel een taak toevoegen")
    .fill("Twee kiters interviewen");
  await page.getByRole("button", { name: "Toevoegen", exact: true }).click();
  await expect(page.getByLabel("Snel een taak toevoegen")).toHaveValue("");
  await page.getByLabel("Snel een taak toevoegen").fill("Rapport schrijven");
  await page.getByRole("button", { name: "Toevoegen", exact: true }).click();
  await page.getByLabel("Twee kiters interviewen afvinken").click();
  await page.getByRole("button", { name: "Deadlines", exact: true }).click();
  await page.getByRole("button", { name: "+ Deadline toevoegen" }).click();
  await page
    .getByLabel("Titel", { exact: true })
    .fill("Onderzoeksrapport inleveren");
  await page.getByLabel("Datum", { exact: true }).fill("2026-12-01");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page.getByRole("button", { name: "Notities", exact: true }).click();
  await page.getByRole("button", { name: "+ Notitie toevoegen" }).click();
  await page
    .getByLabel("Notitie", { exact: true })
    .fill("Docent: vraag goed door.");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await synced(page);
  await page.reload();
  await page.getByRole("button", { name: /E-commerce.*open taken/ }).click();
  await expect(page.getByLabel("Rapport schrijven afvinken")).toBeVisible();
  await page.getByRole("button", { name: "Deadlines", exact: true }).click();
  await expect(
    page.getByText("Onderzoeksrapport inleveren", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Notities", exact: true }).click();
  await expect(
    page.getByText("Docent: vraag goed door.", { exact: true }),
  ).toBeVisible();
  await page.locator("main > .row .menu summary").click();
  await page.getByRole("button", { name: "Vak archiveren" }).click();
  await expect(page.locator(".subject-card")).toHaveCount(0);
  await page.getByText("Gearchiveerde vakken", { exact: true }).click();
  await page.getByRole("button", { name: "Terugzetten", exact: true }).click();
  await expect(page.locator(".subject-card")).toContainText("E-commerce");
});
test("6 · onafhankelijke browsersessie, tweede account en uitloggen", async ({
  page,
  browser,
}) => {
  await login(page);
  await page
    .getByRole("button", { name: "+ Dagtaak toevoegen", exact: true })
    .click();
  await page.getByLabel("Nieuwe taak").fill("Privédoel Anna");
  await page.getByLabel("Nieuwe taak").press("Enter");
  await synced(page);
  const second = await browser.newContext();
  const other = await second.newPage();
  await login(other);
  await expect(
    other.getByText("Privédoel Anna", { exact: true }),
  ).toBeVisible();
  await other
    .getByRole("button", { name: "Instellingen", exact: true })
    .last()
    .click();
  await other.getByRole("button", { name: "Uitloggen", exact: true }).click();
  await login(other, "bas@example.invalid");
  await expect(other.getByText("Privédoel Anna", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    other.getByRole("heading", { name: "Langetermijntaken", exact: true }),
  ).toBeVisible();
  await second.close();
});
test("7 · identieke back-up tweemaal en ongeldig bestand laat data intact", async ({
  page,
}) => {
  await login(page);
  const data = emptyRows();
  data.books = [
    {
      id: id(),
      title: "Back-up boek",
      author: "",
      pages: null,
      page: 0,
      note: "",
      status: "wish",
      readDate: null,
    },
  ];
  const file = {
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        data,
      }),
    ),
  };
  for (let i = 0; i < 2; i++) {
    await page
      .getByRole("button", { name: "Instellingen", exact: true })
      .last()
      .click();
    await page.getByLabel("Back-up importeren").setInputFiles(file);
    await page
      .getByRole("button", { name: "Deze gegevens importeren" })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await go(page, "Boeken");
  await expect(
    page.getByRole("button", { name: "Back-up boek", exact: true }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Instellingen", exact: true })
    .last()
    .click();
  await page
    .getByLabel("Back-up importeren")
    .setInputFiles({ ...file, buffer: Buffer.from('{"version":1,"data":{}}') });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Er is niets gewijzigd",
  );
  await page.getByLabel("Sluiten", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Back-up boek", exact: true }),
  ).toHaveCount(1);
});
test("8 · vier directe routes, herladen, toetsenbord en schermbreedte", async ({
  page,
}) => {
  await login(page);
  for (const section of ["doelen", "fitness", "boeken", "school"]) {
    await page.goto("/" + section);
    await page.reload();
    await expect(page.getByRole("navigation")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      section === "doelen"
        ? "Taken"
        : section[0].toUpperCase() + section.slice(1),
    );
  }
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
    "BODY",
  );
});
test("extra · routines, vijf typen, omwisselen en afzonderlijk routine bijwerken", async ({
  page,
}) => {
  await login(page);
  await go(page, "Fitness");
  await page.getByRole("button", { name: "Trainingen", exact: true }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  await page
    .getByRole("button", { name: "Workout maken", exact: true })
    .click();
  await page.getByLabel("Workoutnaam").fill("Full-body maandag");
  const names = ["Bankdrukken", "Push-ups", "Pull-ups", "Plank", "Farmer hold"];
  for (let i = 0; i < names.length; i++) {
    await page
      .getByRole("dialog")
      .getByLabel("Zoek een oefening")
      .fill(names[i]);
    await page
      .getByRole("dialog")
      .getByRole("button")
      .filter({ has: page.getByText(names[i], { exact: true }) })
      .click();
    await page.getByLabel(`Geplande sets oefening ${i + 1}`).fill("1");
  }
  await page
    .getByRole("button", { name: "Workout opslaan", exact: true })
    .click();
  await page
    .locator(".open-row")
    .filter({ hasText: "Full-body maandag" })
    .getByRole("button", { name: "Start", exact: true })
    .click();
  await expect(page.locator(".exercise")).toHaveCount(5);
  const bench = page.locator(".exercise").filter({
    has: page.getByRole("heading", { name: "Bankdrukken", exact: true }),
  });
  await bench.locator(".section-title summary").click();
  await bench
    .getByRole("button", { name: "Oefening omwisselen", exact: true })
    .click();
  await page.getByLabel("Zoek een oefening").fill("Dumbbell press");
  await page
    .getByRole("dialog")
    .getByRole("button")
    .filter({ has: page.getByText("Dumbbell press", { exact: true }) })
    .click();
  const dumbbell = page.locator(".exercise").filter({
    has: page.getByRole("heading", { name: "Dumbbell press", exact: true }),
  });
  await dumbbell.getByLabel("Set 1 gewicht", { exact: true }).fill("22,5");
  await dumbbell.getByLabel("Set 1 herhalingen", { exact: true }).fill("8");
  await dumbbell.getByLabel("Set 1 afvinken", { exact: true }).click();
  const push = page.locator(".exercise").filter({
    has: page.getByRole("heading", { name: "Push-ups", exact: true }),
  });
  await expect(push.getByLabel("Set 1 gewicht", { exact: true })).toHaveCount(
    0,
  );
  await push.getByLabel("Set 1 herhalingen", { exact: true }).fill("12");
  await push.getByLabel("Set 1 afvinken", { exact: true }).click();
  const pull = page.locator(".exercise").filter({
    has: page.getByRole("heading", { name: "Pull-ups", exact: true }),
  });
  await pull.getByLabel("Set 1 gewicht", { exact: true }).fill("10");
  await pull.getByLabel("Set 1 herhalingen", { exact: true }).fill("6");
  await pull.getByLabel("Set 1 afvinken", { exact: true }).click();
  const plank = page
    .locator(".exercise")
    .filter({ has: page.getByRole("heading", { name: "Plank", exact: true }) });
  await plank.getByLabel("Set 1 minuten", { exact: true }).fill("1");
  await plank.getByLabel("Set 1 seconden", { exact: true }).fill("5");
  await plank.getByLabel("Set 1 afvinken", { exact: true }).click();
  const farmer = page.locator(".exercise").filter({
    has: page.getByRole("heading", { name: "Farmer hold", exact: true }),
  });
  await farmer.getByLabel("Set 1 gewicht", { exact: true }).fill("24");
  await farmer.getByLabel("Set 1 seconden", { exact: true }).fill("40");
  await farmer.getByLabel("Set 1 afvinken", { exact: true }).click();
  await page.screenshot({
    path: test.info().outputPath("vijf-typen.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Trainingen", exact: true }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  const routine = page
    .locator(".open-row")
    .filter({ hasText: "Full-body maandag" });
  await menu(routine);
  await routine.getByRole("button", { name: "Bewerken", exact: true }).click();
  await expect(page.getByLabel("Oefening 1", { exact: true })).toHaveValue(
    builtinExercises[0].id,
  );
  await page.getByLabel("Sluiten", { exact: true }).click();
  await page.getByRole("button", { name: /Hervat training|^Hervat$/ }).click();
  await page.getByLabel("Ook de routine bijwerken").check();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Training afronden", exact: true })
    .click();
  await page
    .locator(".agenda-session")
    .filter({ hasText: "Full-body maandag" })
    .click();
  await expect(page.getByText(/5 afgeronde sets/)).toBeVisible();
  await page.getByRole("button", { name: "Trainingen", exact: true }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  await menu(routine);
  await routine.getByRole("button", { name: "Bewerken", exact: true }).click();
  await expect(page.getByLabel("Oefening 1", { exact: true })).toHaveValue(
    builtinExercises.find((e) => e.name === "Dumbbell press")!.id,
  );
});
test("extra · stopwatch en rusttimer hervatten op basis van werkelijke tijd", async ({
  page,
}) => {
  await login(page);
  await page.clock.install();
  await go(page, "Fitness");
  await page.getByRole("button", { name: "+ Training starten" }).click();
  await page.getByRole("button", { name: "Kracht", exact: true }).click();
  await page
    .getByRole("button", { name: "Vrije krachttraining starten", exact: true })
    .click();
  const plank = await addExercise(page, "Plank");
  await plank.locator(".set-row summary").click();
  await plank.getByRole("button", { name: "Stopwatch", exact: true }).click();
  await plank
    .locator(".timer")
    .getByRole("button", { name: "Start", exact: true })
    .click();
  await page.clock.fastForward(65000);
  await go(page, "School");
  await page.getByRole("button", { name: /Hervat training|^Hervat$/ }).click();
  const resumed = page.locator(".exercise");
  await resumed.locator(".set-row summary").click();
  await resumed.getByRole("button", { name: "Stopwatch", exact: true }).click();
  await expect(page.getByLabel("Verstreken oefentijd")).toHaveText("1:05");
  await resumed
    .getByRole("button", { name: "Gebruik tijd", exact: true })
    .click();
  await expect(
    resumed.getByLabel("Set 1 minuten", { exact: true }),
  ).toHaveValue("1");
  await expect(
    resumed.getByLabel("Set 1 seconden", { exact: true }),
  ).toHaveValue("5");
  await resumed.getByLabel("Set 1 afvinken", { exact: true }).click();
  const rest = page.locator(".timer").filter({ hasText: "Rusttimer" });
  await rest.getByLabel("Rustduur in seconden").fill("10");
  await rest.getByRole("button", { name: "Start", exact: true }).click();
  await page.clock.fastForward(11000);
  await expect(
    rest.getByText("Rust voorbij. Klaar voor je volgende set."),
  ).toBeVisible();
  await rest
    .getByRole("button", { name: "Overslaan / reset", exact: true })
    .click();
  await rest.getByLabel("Aan", { exact: true }).uncheck();
  await expect(page.getByLabel("Resterende rust")).toHaveCount(0);
});
