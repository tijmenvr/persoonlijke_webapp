export const APP_NAME = "Mijn progressie";
export const TIME_ZONE = "Europe/Amsterdam";
export const appUrl =
  import.meta.env?.VITE_APP_URL ||
  (typeof window === "undefined" ? "" : window.location.origin);
