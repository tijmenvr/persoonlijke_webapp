import { defineConfig, loadEnv } from "vite";
import { securityHeaders } from "./scripts/security-headers";
import react from "@vitejs/plugin-react";
import { resolveEnvironment } from "./scripts/build-environment";
import { APP_NAME } from "./src/config";
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  const { url, key, appUrl } = resolveEnvironment(env);
  return {
    plugins: [
      react(),
      {
        name: "security-headers",
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "_headers",
            source: securityHeaders(url),
          });
        },
      },
      {
        name: "app-title",
        transformIndexHtml: {
          order: "pre",
          handler: (html) =>
            html.replace(
              "%APP_NAME%",
              APP_NAME.replaceAll("&", "&amp;")
                .replaceAll("<", "&lt;")
                .replaceAll(">", "&gt;"),
            ),
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          // .mjs-assets (pdf-worker) als .js uitleveren: elke host stuurt dan het juiste MIME-type.
          assetFileNames: (info: { names?: string[] }) =>
            info.names?.[0]?.endsWith(".mjs")
              ? "assets/[name]-[hash].js"
              : "assets/[name]-[hash][extname]",
        },
      },
    },
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(url),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
      "import.meta.env.VITE_APP_URL": JSON.stringify(appUrl),
    },
  };
});
