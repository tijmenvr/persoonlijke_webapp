// Blocks before CSS so the saved theme is applied without a flash.
try {
  document.documentElement.dataset.theme =
    localStorage.getItem("progressie:theme") === "light" ? "light" : "dark";
} catch {
  document.documentElement.dataset.theme = "dark";
}
