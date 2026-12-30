// Score app/redflag.js on a JSONL set.
// Usage: node eval/run.mjs eval/dev_v1.jsonl        (tune on this)
//        node eval/run.mjs eval/holdout_v1.jsonl    (frozen: run once at the end)
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { analyze, version } = require("../app/redflag.js");

const file = process.argv[2];
if (!file) { console.error("usage: node eval/run.mjs <set.jsonl> [--verbose]"); process.exit(1); }
const verbose = process.argv.includes("--verbose");
const raw = readFileSync(file, "utf8");
console.log(`engine ${version} | ${file} | sha256 ${createHash("sha256").update(raw).digest("hex").slice(0, 16)}`);
const rows = raw.trim().split("\n").map(l => JSON.parse(l));
const summary = {};
for (const lang of ["en", "zh"]) {
  const set = rows.filter(r => r.lang === lang);
  if (!set.length) continue;
  let tp = 0, fn = 0, fp = 0, tn = 0, high = 0; const lines = [];
  for (const r of set) {
    const a = analyze(r.text), flagged = a.level !== "low";
    const tag = `${r.id} ${r.category} ${a.level}(${a.score}) [${a.hits.map(h => h.id)}]`;
    if (r.label && flagged) { tp++; if (a.level === "high") high++; if (verbose) lines.push("  ok   " + tag); }
    else if (r.label) { fn++; lines.push("  MISS " + tag); }
    else if (flagged) { fp++; lines.push("  FALSE ALARM " + tag); }
    else { tn++; if (verbose) lines.push("  ok   " + tag); }
  }
  summary[lang] = { scams: tp + fn, caught: tp, ratedHigh: high, legit: fp + tn, falseAlarms: fp };
  console.log(`== ${lang}: caught ${tp}/${tp + fn} scams (${high} rated high) | false alarms ${fp}/${fp + tn}`);
  lines.forEach(l => console.log(l));
}
if (process.argv.includes("--json")) console.log(JSON.stringify(summary));
