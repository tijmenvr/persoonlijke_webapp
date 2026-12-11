import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { spawnSync } from "node:child_process";
// Alleen lokale acceptatie van de productiebuild; gebruikt nooit het echte project.
const build = spawnSync(
  process.platform === "win32" ? process.env.ComSpec || "cmd.exe" : "npm",
  process.platform === "win32"
    ? ["/d", "/s", "/c", "npm.cmd run build"]
    : ["run", "build"],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      CONTEXT: "",
      URL: "",
      VITE_SUPABASE_URL: "http://127.0.0.1:54329",
      VITE_SUPABASE_PUBLISHABLE_KEY: "local-test-key",
      VITE_APP_URL: "http://127.0.0.1:5194",
    },
    encoding: "utf8",
  },
);
if (build.status !== 0)
  throw Error("Geisoleerde productiebuild mislukt: " + build.stderr);
const dir = resolve("dist");
const headers = {};
let section = "";
for (const line of (await readFile(resolve(dir, "_headers"), "utf8")).split(
  /\r?\n/,
)) {
  if (!line.startsWith(" ")) {
    section = line;
    continue;
  }
  if (section !== "/*") continue;
  const i = line.indexOf(":");
  if (i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
}
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(
      new URL(req.url, "http://127.0.0.1").pathname,
    );
    let file = resolve(dir, "." + pathname);
    if (!file.startsWith(dir + sep) && file !== dir) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (file === dir) file = resolve(dir, "index.html");
    let bytes;
    try {
      bytes = await readFile(file);
    } catch {
      if (extname(file)) {
        res.writeHead(404);
        res.end();
        return;
      }
      file = resolve(dir, "index.html");
      bytes = await readFile(file);
    }
    const mime =
      {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".png": "image/png",
      }[extname(file)] || "application/octet-stream";
    res.writeHead(200, { ...headers, "Content-Type": mime });
    res.end(bytes);
  } catch {
    res.writeHead(400);
    res.end();
  }
}).listen(5194, "127.0.0.1", () =>
  console.log(
    "Geisoleerde publicatiebuild met beveiligingsheaders op poort 5194.",
  ),
);
