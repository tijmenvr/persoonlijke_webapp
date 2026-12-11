// UITSLUITEND lokale tests. Auth is gesimuleerd; de SQL-migratie draait in PGlite.
import { createServer } from "node:http";
import {
  apply,
  asUser,
  createDatabase,
  get,
  userA,
  userB,
} from "../tests/database.ts";
const db = await createDatabase();
let serial = Promise.resolve();
const users = [
  { id: userA, email: "anna@example.invalid" },
  { id: userB, email: "bas@example.invalid" },
];
const userData = (u: (typeof users)[number]) => ({
  ...u,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00.000Z",
});
function token(u: (typeof users)[number]) {
  const encode = (v: unknown) =>
    Buffer.from(JSON.stringify(v)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: u.id, exp: Math.floor(Date.now() / 1000) + 3600, role: "authenticated" })}.local-test-signature`;
}
const server = createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "authorization,apikey,content-type,content-profile,accept-profile,prefer,x-client-info,x-supabase-api-version",
  );
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  serial = serial.then(async () => {
    try {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      const send = (data: unknown, status = 200) => {
        res.writeHead(status);
        res.end(JSON.stringify(data));
      };
      if (req.url === "/__test/reset") {
        await db.exec(
          "reset role; truncate public.goals,public.exercises,public.routines,public.workouts,public.workout_exercises,public.sets,public.books,public.subjects,public.deadlines,public.tasks,public.notes,public.body_weights,public.ideas,public.sync_receipts;",
        );
        send({ ok: true });
        return;
      }
      if (req.url?.startsWith("/auth/v1/token")) {
        const u =
          users.find((u) => u.email === body.email) ||
          (body.refresh_token
            ? users.find((u) => u.id === body.refresh_token)
            : undefined);
        if (
          !u ||
          (!body.refresh_token && body.password !== "test-password-123")
        ) {
          send(
            {
              error: "invalid_grant",
              error_description: "Ongeldig testaccount",
            },
            400,
          );
          return;
        }
        send({
          access_token: token(u),
          refresh_token: u.id,
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: "bearer",
          user: userData(u),
        });
        return;
      }
      const auth = req.headers.authorization?.replace("Bearer ", "");
      let sub = "";
      try {
        sub = JSON.parse(
          Buffer.from(auth!.split(".")[1], "base64url").toString(),
        ).sub;
      } catch {}
      const u = users.find((u) => u.id === sub);
      if (!u) {
        send({ message: "Testlogin vereist" }, 401);
        return;
      }
      if (req.url === "/auth/v1/user") {
        send(userData(u));
        return;
      }
      if (req.url?.startsWith("/auth/v1/logout")) {
        send({});
        return;
      }
      await asUser(db, u.id);
      if (req.url === "/rest/v1/rpc/get_progress") {
        send(await get(db));
        return;
      }
      if (req.url === "/rest/v1/rpc/apply_changes") {
        send(await apply(db, body.changes));
        return;
      }
      send({ message: "Onbekende test-API" }, 404);
    } catch (e) {
      res.writeHead(400);
      res.end(
        JSON.stringify({
          message: (e as Error).message,
          code: "LOCAL_TEST_ERROR",
        }),
      );
    }
  });
});
server.listen(54329, "127.0.0.1", () =>
  console.log(
    "Lokale test-API op http://127.0.0.1:54329 — GEEN echte Supabase Auth.",
  ),
);
