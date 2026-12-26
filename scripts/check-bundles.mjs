/**
 * pnpm check:bundles   (after a build)
 *
 * Reads what the last build really made and checks the promises of §5.7 and §19.1:
 *  - three.js can be reached only from public pages, never from the owner, vendor or customer panel;
 *  - the 3D code is under 450 KB, and no public page loads it before it is needed;
 *  - the first load of the landing page is under 200 KB of JavaScript.
 * Sizes are gzip, as a browser receives them.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const NEXT = ".next";
const KB = 1000;
const LANDING = "/[locale]/(site)/page";
const LIMITS = { landing: 200 * KB, three: 450 * KB };

if (!existsSync(path.join(NEXT, "build-manifest.json"))) {
  console.error("There is no build. Run pnpm build first.");
  process.exit(1);
}

const text = new Map();
const sizes = new Map();
const read = (file) => {
  if (!text.has(file)) text.set(file, readFileSync(path.join(NEXT, file), "utf8"));
  return text.get(file);
};
const size = (file) => {
  if (!sizes.has(file)) sizes.set(file, gzipSync(read(file), { level: 9 }).length);
  return sizes.get(file);
};
const sum = (files) => [...files].reduce((n, f) => n + size(f), 0);
const clean = (file) => decodeURIComponent(file).replace(/^\/?_next\//, "").replace(/^\//, "");
const isScript = (file) => file.endsWith(".js") && existsSync(path.join(NEXT, file));

/** The scripts a script may fetch later: the build writes their names into it. */
const later = (file) => [...read(file).matchAll(/static\/chunks\/[\w.~-]+\.js/g)].map((m) => m[0]).filter(isScript);
function reachable(first) {
  const seen = new Set(first);
  const queue = [...first];
  while (queue.length > 0) {
    for (const next of later(queue.pop())) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

const shared = JSON.parse(readFileSync(path.join(NEXT, "build-manifest.json"), "utf8")).rootMainFiles.map(clean).filter(isScript);

const pages = readdirSync(path.join(NEXT, "server/app"), { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith("page_client-reference-manifest.js"))
  .map((file) => {
    const scope = {};
    new Function("globalThis", readFileSync(path.join(NEXT, "server/app", file), "utf8"))(scope);
    const [name, manifest] = Object.entries(scope.__RSC_MANIFEST)[0];
    // The "not found" screens are listed with every page, but a page that exists does not load them.
    const entries = Object.entries(manifest.entryJSFiles ?? {}).filter(([entry]) => !/\/app\/.*not-found$/.test(entry));
    const first = new Set([...shared, ...entries.flatMap(([, files]) => files).map(clean).filter(isScript)]);
    // Client parts of the page that are not in its first files still belong to it.
    const all = new Set([...first, ...Object.values(manifest.clientModules ?? {}).flatMap((m) => m.chunks ?? []).filter((c) => typeof c === "string").map(clean).filter(isScript)]);
    return { name, first, all: reachable(all) };
  })
  .sort((a, b) => sum(b.first) - sum(a.first));

const hasThree = (file) => /WebGLRenderer/.test(read(file));
const isPublic = (name) => name.startsWith("/[locale]/(site)");
const problems = [];
const kb = (n) => `${(n / KB).toFixed(1)} KB`;

console.log("First load of JavaScript, largest pages first:");
for (const p of pages.slice(0, 12)) console.log(`  ${kb(sum(p.first)).padStart(9)}  ${p.name}`);

for (const p of pages) {
  if ([...p.first].some(hasThree)) problems.push(`${p.name} loads three.js at once`);
  if (!isPublic(p.name) && [...p.all].some(hasThree)) problems.push(`${p.name} can load three.js, but only public pages may`);
}

const landing = pages.find((p) => p.name === LANDING);
if (!landing) problems.push(`the landing page ${LANDING} was not found`);
else {
  const first = sum(landing.first);
  console.log(`\nLanding page, first load: ${kb(first)} (limit ${kb(LIMITS.landing)})`);
  if (first > LIMITS.landing) problems.push(`the landing page loads ${kb(first)} at first, more than ${kb(LIMITS.landing)}`);
  const three = [...landing.all].filter(hasThree);
  if (three.length === 0) problems.push("the 3D code was not found behind the landing page: this check no longer sees it");
  // Everything the scene brings along that the page does not have yet.
  const scene = reachable([...landing.all].filter((f) => !landing.first.has(f) && (hasThree(f) || later(f).some(hasThree))));
  const extra = [...scene].filter((f) => !landing.first.has(f));
  console.log(`3D scene, fetched later:  ${kb(sum(extra))} in ${extra.length} files (limit ${kb(LIMITS.three)})`);
  if (sum(extra) > LIMITS.three) problems.push(`the 3D scene is ${kb(sum(extra))}, more than ${kb(LIMITS.three)}`);
}
console.log(`${pages.length} pages read, ${pages.filter((p) => !isPublic(p.name)).length} of them panels or sign-in.`);

if (problems.length > 0) {
  console.error(`\n${problems.map((p) => `Problem: ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("\nAll bundle checks passed.");
