#!/usr/bin/env node
/**
 * Keeps docs/COVERAGE.md honest across sessions (D-075). Fails when:
 * - an ID from requirements.md (e.g. SEC-04, MB-07) is missing from docs/COVERAGE.md;
 * - a coverage row has no phase, too few columns, or an unknown status;
 * - a row ID appears twice.
 * Usage: pnpm check:coverage
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const req = readFileSync(`${root}requirements.md`, "utf8");
const cov = readFileSync(`${root}docs/COVERAGE.md`, "utf8");

const STATUSES = new Set(["PLANNED", "IN PROGRESS", "DONE", "PARTIAL", "BLOCKED"]);

const specIds = [...new Set([...req.matchAll(/\b([A-Z]{2,4})-(\d{2})\b/g)].map((m) => m[0]))].sort();
const missing = specIds.filter((id) => !new RegExp(`\\b${id}\\b`).test(cov));

const rows = cov.split(/\r?\n/).filter((l) => /^\| [A-Z][A-Z0-9]*(-[A-Z0-9.]+)+ \|/.test(l));
const problems = [];
const seen = new Map();
const perPhase = {};
const perStatus = {};

for (const line of rows) {
  const cells = line.split("|").map((c) => c.trim());
  const [, id, , , phase, status] = cells;
  seen.set(id, (seen.get(id) ?? 0) + 1);
  if (cells.length < 9) problems.push(`${id}: only ${cells.length - 2} columns`);
  if (!/(\d|every)/.test(phase ?? "")) problems.push(`${id}: no phase ("${phase}")`);
  if (!STATUSES.has(status ?? "")) problems.push(`${id}: unknown status "${status}"`);
  for (const p of (phase ?? "").match(/\d+|every/g) ?? []) perPhase[p] = (perPhase[p] ?? 0) + 1;
  perStatus[status] = (perStatus[status] ?? 0) + 1;
}
const dupes = [...seen].filter(([, n]) => n > 1).map(([id]) => id);

console.log(`Spec IDs in requirements.md: ${specIds.length}`);
console.log(`Coverage rows:               ${rows.length}`);
console.log(`Missing spec IDs:            ${missing.length ? missing.join(", ") : "none"}`);
console.log(`Row problems:                ${problems.length ? "\n  " + problems.join("\n  ") : "none"}`);
console.log(`Duplicate row IDs:           ${dupes.length ? dupes.join(", ") : "none"}`);
console.log(`Rows per status:             ${JSON.stringify(perStatus)}`);
console.log(`Rows touching each phase:    ${JSON.stringify(perPhase)}`);
process.exit(missing.length || problems.length || dupes.length ? 1 : 0);
