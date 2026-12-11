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
    "Lokale preview: http://127.0.0.1:5194/fitness\nTijdelijk testaccount: anna@example.invalid / test-password-123\nOf kies Lokaal verdergaan. Deze preview benadert geen productiegegevens.",
  );
} catch (e) {
  console.error(e.message);
  stop();
  process.exitCode = 1;
}
