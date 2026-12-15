// Alleen tijdelijke lokale gegevens; geen productie-URL, sleutel of sessie nodig.
import { spawn } from "node:child_process";
import { emptyRows, builtinExercises, id, today } from "../src/domain.ts";
const api = "http://127.0.0.1:54329";
const children = [];
function stop() {
  for (const child of children) child.kill();
}
process.on("SIGINT", () => {
  stop();
  process.exit();
});
process.on("SIGTERM", () => {
  stop();
  process.exit();
});
process.on("exit", stop);
async function wait(url) {
  for (let i = 0; i < 150; i++) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw Error("Lokale preview kon niet starten.");
}
try {
  try {
    await fetch(api);
    throw Error("Poort 54329 is bezet. Sluit de andere testserver eerst.");
  } catch (e) {
    if (e.message.startsWith("Poort")) throw e;
  }
  children.push(
    spawn(
      process.execPath,
      ["--experimental-strip-types", "scripts/test-api.ts"],
      { stdio: "inherit" },
    ),
  );
  await wait(api);
  const rows = emptyRows();
  rows.exercises = structuredClone(builtinExercises);
  const strength = {
    id: id(),
    name: "Maandag – Upper body",
    items: [
      { exerciseId: builtinExercises[0].id, sets: 3 },
      { exerciseId: builtinExercises[4].id, sets: 3 },
    ],
  };
  rows.routines = [
    strength,
    {
      id: id(),
      name: "Rondje hardlopen",
      sport: "cardio",
      items: [],
      activity: "run",
      distanceKm: 5,
    },
    {
      id: id(),
      name: "Korte HYROX",
      sport: "hyrox",
      items: [],
      steps: [
        { id: id(), activity: "run", target: 1000, unit: "m", weight: null },
        { id: id(), activity: "row", target: 500, unit: "m", weight: null },
      ],
    },
  ];
  const endedAt = new Date(Date.now() - 3600000).toISOString();
  rows.workouts = [
    {
      id: id(),
      name: "Hardlopen",
      sport: "cardio",
      activity: "run",
      distanceKm: 5,
      routineId: null,
      startedAt: new Date(Date.parse(endedAt) - 1500000).toISOString(),
      endedAt,
    },
  ];
  rows.body_weights = [{ id: id(), date: today(), kg: 87.5 }];
  rows.books = [
    {
      id: id(),
      title: "Een gelezen boek",
      author: "Testauteur",
      pages: 200,
      page: 200,
      note: "Notities staan in het detail.",
      status: "read",
      readDate: today(),
    },
  ];
  // Voorbeelddata voor Financiën, School en Taken (fictief).
  const m = today().slice(0, 7);
  const tx = (p) => ({ id: id(), type: "expense", title: "X", amount: 10, category: "Overig", date: m + "-02", repeat: "none", ref: null, ...p });
  rows.transactions = [
    tx({ type: "balance", title: "Banksaldo", amount: 1234.56, category: "Saldo", date: today() }),
    tx({ type: "income", title: "Studiefinanciering", amount: 520, repeat: "monthly", date: m + "-01", category: "Inkomen" }),
    tx({ type: "income", title: "Zorgtoeslag", amount: 131, repeat: "monthly", date: m + "-20", category: "Inkomen" }),
    tx({ type: "income", title: "Werk", amount: 412.5, date: m + "-10", category: "Inkomen" }),
    tx({ type: "income", title: "Salaris (bank)", amount: 412.5, date: m + "-11", category: "Inkomen", ref: "voorbeeld-1" }),
    tx({ title: "Huur", amount: 545, repeat: "monthly", date: "2026-01-01", category: "Wonen" }),
    tx({ title: "Huur", amount: 545, date: m + "-01", category: "Wonen", ref: "voorbeeld-2" }),
    tx({ title: "Zilveren Kruis", amount: 148, repeat: "monthly", date: "2026-01-05", category: "Verzekeringen" }),
    tx({ title: "Spotify", amount: 11.99, repeat: "monthly", date: "2026-01-12", category: "Abonnementen" }),
    tx({ title: "Albert Heijn", amount: 43.2, date: m + "-04", category: "Boodschappen", ref: "voorbeeld-3", raw: "BEA, Betaalpas ALBERT HEIJN 1234,PAS123 NR:ABC EINDHOVEN" }),
    tx({ title: "/TRTP/iDEAL/IBAN/NL00/BIC/X/NAME/Thuisbezorgd.nl via Adyen/REMI/Bestelling 88", amount: 24.5, date: m + "-06", category: "Overig", ref: "voorbeeld-4" }),
    tx({ title: "Onbekende Winkel", amount: 15, date: m + "-08", category: "Te controleren", ref: "voorbeeld-5" }),
    tx({ title: "Naar spaarrekening", amount: 100, date: m + "-09", category: "Overboeking", ref: "voorbeeld-6" }),
  ];
  const vak = { id: id(), name: "Marketing", archived: false, color: "blue" };
  rows.subjects = [vak, { id: id(), name: "Onderzoek", archived: false }];
  rows.deadlines = [{ id: id(), subjectId: vak.id, title: "Onderzoeksrapport inleveren", date: m + "-28", time: "17:00", done: false }];
  rows.tasks = ["Interviews uitwerken", "Bronnenlijst maken", "Enquête opstellen"].map((title) => ({ id: id(), subjectId: vak.id, title, done: false, deadlineId: null }));
  rows.notes = [{ id: id(), subjectId: vak.id, title: "Feedback", text: "Vraag goed door naar het gedrag van klanten.", updatedAt: new Date().toISOString() }];
  rows.goals = [
    { id: id(), title: "Hardlopen", period: "day", date: today(), target: null, count: 0, done: false, position: 1 },
    { id: id(), title: "Studieplan maken", period: "month", date: m + "-01", target: null, count: 0, done: false, position: 1 },
  ];
  rows.books.push({ id: id(), title: "De ontdekking", author: "Voorbeeldauteur", pages: 300, page: 120, note: "", status: "reading", readDate: null });
  const auth = await (
    await fetch(api + "/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({
        email: "anna@example.invalid",
        password: "test-password-123",
      }),
    })
  ).json();
  const response = await fetch(api + "/rest/v1/rpc/apply_changes", {
    method: "POST",
    headers: {
      authorization: `Bearer ${auth.access_token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      changes: Object.entries(rows).flatMap(([kind, list]) =>
        list.map((data) => ({ kind, id: data.id, opId: id(), data })),
      ),
    }),
  });
  if (!response.ok)
    throw Error("Voorbeeldgegevens konden niet worden klaargezet.");
  children.push(
    spawn(process.execPath, ["scripts/serve-security-build.mjs"], {
      stdio: "inherit",
    }),
  );
  await wait("http://127.0.0.1:5194");
  console.log(
    "Lokale preview: http://127.0.0.1:5194/financien\nTijdelijk testaccount: anna@example.invalid / test-password-123\nOf kies Lokaal verdergaan. Deze preview benadert geen productiegegevens.",
  );
} catch (e) {
  console.error(e.message);
  stop();
  process.exitCode = 1;
}
