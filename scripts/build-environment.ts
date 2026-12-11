function origin(value: string) {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    throw Error("Ongeldige project- of app-URL; controleer de configuratie.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (
    (u.protocol !== "https:" && !(local && u.protocol === "http:")) ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== "/"
  )
    throw Error(
      "Gebruik uitsluitend een HTTPS-origin of lokale ontwikkel-URL, zonder wachtwoord, pad of parameters.",
    );
  return u.origin;
}
function privileged(value: string) {
  const text = value.trim();
  if (
    /sb_secret_|postgres(?:ql)?:\/\/|-----BEGIN .*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}|\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/i.test(
      text,
    )
  )
    return true;
  try {
    return (
      JSON.parse(Buffer.from(text.split(".")[1], "base64url").toString())
        .role === "service_role"
    );
  } catch {
    return false;
  }
}
export function resolveEnvironment(env: Record<string, string | undefined>) {
  const preview = ["deploy-preview", "branch-deploy"].includes(
    env.CONTEXT || "",
  );
  for (const [name, value] of Object.entries(env))
    if (name.startsWith("VITE_") && value && privileged(value))
      throw Error(`Geheime waarde geweigerd in publieke variabele ${name}.`);
  const url = preview ? env.PREVIEW_SUPABASE_URL : env.VITE_SUPABASE_URL;
  const key = preview
    ? env.PREVIEW_SUPABASE_PUBLISHABLE_KEY
    : env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const sameProject = (a: string, b: string) =>
    new URL(origin(a)).hostname === new URL(origin(b)).hostname;
  if (
    preview &&
    (!url ||
      !key ||
      (env.VITE_SUPABASE_URL && sameProject(url, env.VITE_SUPABASE_URL)))
  )
    throw Error(
      "Preview geblokkeerd: configureer een APARTE PREVIEW_SUPABASE_URL en PREVIEW_SUPABASE_PUBLISHABLE_KEY.",
    );
  if (preview && !env.DEPLOY_PRIME_URL)
    throw Error("Preview geblokkeerd: DEPLOY_PRIME_URL ontbreekt.");
  const appUrl = preview
    ? env.DEPLOY_PRIME_URL!
    : env.URL || env.VITE_APP_URL || "";
  if (
    !preview &&
    env.URL &&
    env.VITE_APP_URL &&
    origin(env.URL) !== origin(env.VITE_APP_URL)
  )
    throw Error(
      "De Auth-terugkeerlink moet bij de eigen publicatie-URL horen.",
    );
  if (url) origin(url);
  if (appUrl) origin(appUrl);
  const publicKey = key?.trim() || "";
  if (
    publicKey &&
    publicKey !== "VUL_HIER_JE_PUBLISHABLE_KEY_IN" &&
    !publicKey.startsWith("sb_publishable_")
  ) {
    let anon = false;
    try {
      anon =
        JSON.parse(Buffer.from(publicKey.split(".")[1], "base64url").toString())
          .role === "anon";
    } catch {}
    if (
      !anon &&
      !(
        url &&
        ["localhost", "127.0.0.1"].includes(new URL(url).hostname) &&
        publicKey === "local-test-key"
      )
    )
      throw Error("Gebruik uitsluitend een publishable key of oude anon-key.");
  }
  if (
    (preview || env.CONTEXT === "production") &&
    (!url ||
      !publicKey ||
      publicKey === "VUL_HIER_JE_PUBLISHABLE_KEY_IN" ||
      !appUrl ||
      new URL(url).protocol !== "https:" ||
      new URL(appUrl).protocol !== "https:")
  )
    throw Error(
      "Publicatie geblokkeerd: configureer de eigen HTTPS-backend, publishable key en terugkeer-URL.",
    );
  return { url: url || "", key: publicKey, appUrl };
}
