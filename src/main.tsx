import { applyTheme } from "./theme";
import { createRoot } from "react-dom/client";
import App from "./App";
applyTheme(
  document.documentElement.dataset.theme === "light" ? "light" : "dark",
);
createRoot(document.getElementById("root")!).render(<App />);
