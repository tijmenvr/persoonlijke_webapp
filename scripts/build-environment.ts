export function resolveEnvironment(env: Record<string, string | undefined>) {
  const preview = ["deploy-preview", "branch-deploy"].includes(
    env.CONTEXT || "",
  );
  const url = preview ? env.PREVIEW_SUPABASE_URL : env.VITE_SUPABASE_URL;
  const key = preview
    ? env.PREVIEW_SUPABASE_PUBLISHABLE_KEY
    : env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const sameProject = (a: string, b: string) =>
    new URL(a).hostname === new URL(b).hostname;
  if (
    preview &&
    (!url ||
      !key ||
      (env.VITE_SUPABASE_URL && sameProject(url, env.VITE_SUPABASE_URL)))
  )
    throw Error(
      "Preview geblokkeerd: configureer een APARTE PREVIEW_SUPABASE_URL en PREVIEW_SUPABASE_PUBLISHABLE_KEY.",
    );
  const appUrl = preview
    ? env.DEPLOY_PRIME_URL || env.VITE_APP_URL || ""
    : env.VITE_APP_URL || env.URL || "";
  if (key?.startsWith("sb_secret_"))
    throw Error("Gebruik uitsluitend de publieke Supabase publishable key.");
  return { url: url || "", key: key || "", appUrl };
}
