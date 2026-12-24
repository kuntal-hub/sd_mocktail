import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": r("./src"),
      "@messages": r("./messages"),
      // "server-only" throws outside React Server Components; tests run modules directly.
      "server-only": r("./tests/setup/empty-module.ts"),
    },
  },
  test: {
    // next-intl imports "next/server" without an extension; let Vite resolve it instead of Node's ESM loader.
    // better-auth sets its cookies through "next/headers"; inlined, it uses the one a test provides.
    server: { deps: { inline: ["next-intl", /better-auth\/dist\/integrations/] } },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts", "tests/i18n/**/*.test.ts", "tests/design/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          // React components in a browser-like DOM (jsdom), rendered with the real en/bn messages.
          name: "components",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["tests/setup/dom.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          include: ["tests/integration/**/*.test.ts", "tests/security/**/*.test.ts"],
          // One in-memory MongoDB replica set for the whole run (transactions need a replica set).
          globalSetup: ["tests/setup/mongo-global.ts"],
          setupFiles: ["tests/setup/mongo-each.ts"],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
