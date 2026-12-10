import { createRoot } from "react-dom/client";
import App from "./App";
document
  .querySelector('meta[name="theme-color"]')
  ?.setAttribute(
    "content",
    getComputedStyle(document.documentElement)
      .getPropertyValue("--canvas")
      .trim(),
  );
createRoot(document.getElementById("root")!).render(<App />);
