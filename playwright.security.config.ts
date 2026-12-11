import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: "security-build.spec.ts",
  use: { ...base.use, baseURL: "http://127.0.0.1:5194" },
  webServer: [
    {
      command: "node --experimental-strip-types scripts/test-api.ts",
      url: "http://127.0.0.1:54329",
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: "node scripts/serve-security-build.mjs",
      url: "http://127.0.0.1:5194",
      reuseExistingServer: false,
      timeout: 60000,
    },
  ],
});
