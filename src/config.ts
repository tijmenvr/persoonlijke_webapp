export const APP_NAME = "Mijn progressie";
export const TIME_ZONE = "Europe/Amsterdam";
export const appUrl =
  import.meta.env?.VITE_APP_URL ||
  (typeof window === "undefined" ? "" : window.location.origin);

export function authRedirect() {
  const base = new URL(appUrl);
  if (
    base.origin !== window.location.origin ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== "/"
  )
    throw Error("De ingestelde terugkeerlink hoort niet bij deze app.");
  return new URL("/taken", base.origin).href;
}
