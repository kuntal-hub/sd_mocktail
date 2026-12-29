import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";

/**
 * Layer rules from docs/ARCHITECTURE.md §3, enforced here so later sessions cannot drift:
 * - core/ is pure: no database, network, framework or React imports (ARCH-02).
 * - Only modules/<name>/service.ts writes to the database (ARCH-03); lib/db, scripts and tests are infrastructure.
 * - Pages, components and actions never import models directly; pages never import services.
 * - Three.js only in components/three (public pages, lazy loaded).
 * - No hard-coded visible text in public, customer and vendor UI (LANG-01).
 */

const WRITE_METHODS =
  "create|insertMany|insertOne|updateOne|updateMany|findOneAndUpdate|findByIdAndUpdate|deleteOne|deleteMany|findOneAndDelete|findByIdAndDelete|replaceOne|findOneAndReplace|bulkWrite|save";

const noWrites = {
  // Object.create and GSAP's CustomEase.create and ScrollTrigger.create share a method name with Model.create; they are not writes.
  selector: `CallExpression[callee.property.name=/^(${WRITE_METHODS})$/]:not([callee.object.name=/^(Object|CustomEase|ScrollTrigger)$/])`,
  message:
    "Database writes belong in modules/<name>/service.ts (ARCHITECTURE §3). Call a service instead.",
};

const threeImports = {
  group: ["three", "three/*", "@react-three/*"],
  message: "Three.js is only allowed in src/components/three (public pages, lazy loaded).",
};

const modelImports = {
  group: ["@/modules/*/model", "**/model"],
  message: "Read through modules/<name>/queries.ts and write through service.ts, not the model.",
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Full jsx-a11y recommended set (eslint-config-next enables only a few of its rules).
    files: ["**/*.{jsx,tsx}"],
    rules: jsxA11y.flatConfigs.recommended.rules,
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" },
      ],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "no-restricted-imports": ["error", { patterns: [threeImports] }],
    },
  },
  {
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "mongoose",
                "mongodb",
                "next",
                "next/*",
                "next-intl",
                "next-intl/*",
                "react",
                "react-dom",
                "react/*",
                "@/lib/*",
                "@/modules/*",
                "@/components/*",
                "@/app/*",
                "node:*",
              ],
              message: "core/ is pure (ARCH-02): no database, network, framework or React imports.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "core/ is pure: no network calls." },
        { name: "localStorage", message: "core/ is pure: no browser storage." },
        { name: "document", message: "core/ is pure: no DOM access." },
      ],
    },
  },
  {
    files: [
      "src/app/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
      "src/store/**/*.ts",
      "src/modules/*/queries.ts",
      "src/modules/*/dto.ts",
      "src/modules/*/actions.ts",
      "src/modules/*/model.ts",
      "src/modules/*/components/**/*.{ts,tsx}",
      "src/lib/**/*.ts",
    ],
    ignores: ["src/lib/db/**"],
    rules: {
      "no-restricted-syntax": ["error", noWrites],
    },
  },
  {
    files: [
      "src/app/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
      "src/modules/*/actions.ts",
      "src/modules/*/components/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": ["error", { patterns: [threeImports, modelImports] }],
    },
  },
  {
    files: [
      "src/app/**/page.tsx",
      "src/app/**/layout.tsx",
      "src/components/**/*.{ts,tsx}",
      "src/modules/*/components/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            threeImports,
            modelImports,
            {
              group: ["@/modules/*/service", "**/service"],
              message: "Pages and components read through queries.ts; writes go through actions.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/components/three/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    // LANG-01: public, auth, customer, vendor and builder UI text comes from messages/<locale>/*.json.
    files: [
      "src/app/[[]locale]/**/*.tsx",
      "src/components/**/*.tsx",
      "src/modules/*/components/**/*.tsx",
    ],
    ignores: ["src/modules/*/components/admin/**", "src/components/admin/**"],
    rules: {
      "react/jsx-no-literals": [
        "error",
        {
          noStrings: false,
          ignoreProps: true,
          allowedStrings: ["·", "—", "–", "-", "/", "|", "×", "+", "₹", ":", "(", ")", "%", "…", "*", "&"],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    ".claude/**",
    ".local-storage/**",
  ]),
]);
