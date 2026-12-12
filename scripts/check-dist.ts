/**
 * Gate over the production build: bundle budget and client leakage.
 * Run after `vite build`: `bun run check:dist`.
 * Budgets (gzip) come from .claude/skills/website-performance/SKILL.md.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const KB = 1000; // same unit Vite reports
const BUDGET = { entryJs: 30 * KB, chunkJs: 25 * KB, totalCss: 20 * KB };

const dist = join(import.meta.dirname, "..", "dist");
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name));
const html = readFileSync(join(dist, "index.html"), "utf8");
const problems: string[] = [];

// ---------------------------------------------------------------- budget
let css = 0;
for (const file of files) {
  const name = file.slice(dist.length + 1);
  const size = gzipSync(readFileSync(file)).length;
  if (name.endsWith(".css")) css += size;
  if (!name.endsWith(".js")) continue;
  const entry = html.includes(name);
  const limit = entry ? BUDGET.entryJs : BUDGET.chunkJs;
  if (entry) console.log(`entry ${name}: ${(size / KB).toFixed(2)} kB of ${limit / KB}`);
  if (size > limit) problems.push(`${name}: ${(size / KB).toFixed(2)} kB gzip, budget ${limit / KB} kB`);
}
console.log(`css total: ${(css / KB).toFixed(2)} kB of ${BUDGET.totalCss / KB}`);
if (css > BUDGET.totalCss) problems.push(`CSS total: ${(css / KB).toFixed(2)} kB gzip, budget ${BUDGET.totalCss / KB} kB`);

// ---------------------------------------------------------------- leakage
const FORBIDDEN: [string, RegExp][] = [
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\./],
  ["AWS key", /\bAKIA[0-9A-Z]{16}\b/],
  ["provider secret key", /\bsk[-_](?:live|test|ant)[-_][A-Za-z0-9_-]{10,}/],
  ["Intelligence token", /\bint_(?:rt|mcp)_[A-Za-z0-9_-]{8,}/],
  ["mock API or fictional data", /mock\.local|mock network failure|example\.test/],
  ["console output", /\bconsole\.(?:log|debug|info|table|dir)\(/],
  ["raw HTML injection", /dangerouslySetInnerHTML\s*[:=]\s*\{\s*__html\s*:/],
];
for (const file of files) {
  if (file.endsWith(".map")) problems.push(`${file.slice(dist.length + 1)}: source map in the build`);
  const text = readFileSync(file, "utf8");
  for (const [what, pattern] of FORBIDDEN) {
    // The match itself is never printed: it could be a secret.
    if (pattern.test(text)) problems.push(`${file.slice(dist.length + 1)}: ${what}`);
  }
}

if (problems.length > 0) {
  console.error(`\ncheck-dist failed:\n${problems.map((p) => `- ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("check-dist ok");
