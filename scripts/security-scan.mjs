import { execFileSync } from "node:child_process";
import fs from "node:fs";
const git = (...args) =>
  execFileSync(
    "git",
    ["-c", `safe.directory=${process.cwd().replaceAll("\\", "/")}`, ...args],
    { encoding: "utf8", maxBuffer: 24 * 1024 * 1024 },
  );
const findings = [];
let checked = 0;
function scan(file, text, commit = "working") {
  checked++;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    const types = [];
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(line))
      types.push("Private key material");
    if (
      /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/.test(line)
    )
      types.push("GitHub access token");
    if (/\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/.test(line))
      types.push("Secret API key");
    if (/sb_secret_[A-Za-z0-9_-]{20,}/.test(line))
      types.push("Supabase secret key");
    for (const match of line.matchAll(
      /postgres(?:ql)?:\/\/[^\s:@]+:([^\s@]+)@[^\s"']+/gi,
    )) {
      const password = match[1];
      const placeholder =
        /^(?:\[YOUR-DATABASE-PASSWORD\]|<[^>]+>|\$\{[^}]+\})$/.test(password);
      const fixture =
        file === "tests/config.test.ts" &&
        new URL(match[0]).hostname === "localhost" &&
        new URL(match[0]).username === "test" &&
        password === "fake-password" &&
        new URL(match[0]).pathname === "/db";
      if (!placeholder && !fixture)
        types.push("Database connection with password");
    }
    for (const token of line.match(
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
    ) || []) {
      try {
        if (
          JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString())
            .role === "service_role"
        )
          types.push("service_role JWT");
      } catch {}
    }
    if (types.length) findings.push({ file, line: i + 1, commit, types });
  });
}
const commits = git("rev-list", "--all").trim().split("\n");
for (const commit of commits) {
  const files = git("ls-tree", "-r", "--name-only", commit)
    .trim()
    .split("\n")
    .filter(
      (f) => !/^src\/data\//.test(f) && !/\.(png|jpg|gif|woff2?)$/.test(f),
    );
  for (const file of files)
    scan(file, git("show", `${commit}:${file}`), commit.slice(0, 7));
}
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = dir + "/" + e.name;
    if (e.isDirectory()) walk(p);
    else if (!/\.(png|jpg|gif|woff2?)$/.test(p))
      scan(p, fs.readFileSync(p, "utf8"));
  }
}
for (const file of git("ls-files", "--cached", "--others", "--exclude-standard")
  .trim()
  .split("\n")
  .filter((f) => !/^src\/data\//.test(f) && !/\.(png|jpg|gif|woff2?)$/.test(f)))
  if (fs.existsSync(file)) scan(file, fs.readFileSync(file, "utf8"));
walk("dist");
if (fs.existsSync(".env.local"))
  scan(".env.local", fs.readFileSync(".env.local", "utf8"));
console.log(
  JSON.stringify(
    { commits: commits.length, filesOrRevisions: checked, findings },
    null,
    2,
  ),
);
if (findings.length) process.exitCode = 1;
