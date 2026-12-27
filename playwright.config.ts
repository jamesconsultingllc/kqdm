import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL },
  webServer: {
    // Never leave a synthetic site key in the deployable dist directory.
    env: { VITE_TURNSTILE_SITE_KEY: "synthetic-site-key" },
    command: "npm run build -- --outDir .playwright-site.local && npm run preview -- --outDir .playwright-site.local --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL,
  },
});
