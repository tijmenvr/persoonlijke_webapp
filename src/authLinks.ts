// A shared URL must never supply an already authenticated session.
export function rejectImplicitAuthLink() {
  if (typeof window === "undefined") return false;
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  if (!["access_token", "refresh_token"].some((k) => fragment.has(k)))
    return false;
  history.replaceState(
    null,
    "",
    window.location.pathname + window.location.search,
  );
  return true;
}
