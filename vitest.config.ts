import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
        test: {
          name: "site",
          environment: "jsdom",
          globals: true,
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.{test,spec}.{ts,tsx}", "worker/**/*.test.ts"],
        },
      },
      {
        plugins: [cloudflareTest({
          main: "./worker/index.ts",
          // No Wrangler config here: tests must never load a developer's credentials.
          miniflare: {
            compatibilityDate: "2026-12-26",
            durableObjects: {
              CONTACT_GATE: { className: "ContactGate", useSQLite: true },
              EVENTS_REFRESH: { className: "EventsRefresh", useSQLite: true },
            },
            d1Databases: ["DB"],
            bindings: {
              CHMEETINGS_API: "https://crm.example.org/testing/v1/",
              CHMEETINGS_API_KEY: "test-key",
              CONTACT_GATE_KEY: "b".repeat(64),
              CONTACT_SEND_TO: "inbox@example.org",
              TURNSTILE_HOSTNAMES: "www.kqdm.org,kqdm.org",
              TURNSTILE_SECRET: "synthetic-verification-secret",
            },
            outboundService: () => { throw new Error("Unexpected outbound request in a Worker test."); },
          },
        })],
        test: { name: "workers", include: ["worker/**/*.spec.ts"] },
      },
    ],
  },
});
