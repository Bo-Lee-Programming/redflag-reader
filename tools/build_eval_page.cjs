// Run the engine on the evaluation sets and publish app/evaluation.html + eval/results.json.
// Usage: node tools/build_eval_page.cjs eval/dev_v1.jsonl[:label] [eval/holdout_v1.jsonl[:label]] ...
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const { analyze, version } = require(path.join(root, "app", "redflag.js"));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Why each hold-out miss happened (diagnosed from the concepts each message matched; the rules were NOT changed afterwards).
const MISS_REASONS = {
  "holdout_v1:s04": "Only one weak signal fired: \"daily pay\" (score 1; Caution starts at 2). The message also says remote, \"only needs a phone\", and \"message our coordinator\", but the unexpected-offer rule needs a cold-contact phrase (\"we found your resume\", \"are you still looking\"...) and none matched. No chat app is named and no money is requested yet.",
  "holdout_v1:s05": "We recognized a cold contact (\"marketing agency\") and task words (\"ratings\", \"review\"). But the task-scam rule waits for a request to pay in, and the easy-pay rule does not read \"$0.80 per review, 30 per day\" as easy money. This is the friendly first message of a task scam, before any money is mentioned.",
  "holdout_v1:s14": "We saw the fee (\"certification course\") and the pressure (\"must complete\", \"reimbursed\"). But the pay-to-work rule also needs a job word, and \"assignment\" and \"paycheck\" are not in our job vocabulary, so it never fired."
};
const NOTES = {
  dev_v1: "Development set. Written by us and used to tune the rules, so these numbers are optimistic by design.",
  holdout_v1: "Hold-out set, frozen on 2026-11-08 before the rules were rewritten and run once at the end. It is not fully blind: it was written after an early prototype existed, and we saw that prototype's misses on it. The rewritten rules were tuned only on the development set."
};

const sets = process.argv.slice(2).map(arg => {
  const [file, label] = arg.split(":");
  const raw = fs.readFileSync(path.join(root, file), "utf8");
  const name = label || path.basename(file, ".jsonl");
  const rows = raw.trim().split("\n").map(l => JSON.parse(l)).map(r => {
    const a = analyze(r.text);
    return { ...r, level: a.level, score: a.score, flags: a.hits.map(h => h.id), flagged: a.level !== "low" };
  });
  const stats = {};
  for (const lang of ["en"]) { // English only: the app makes no claims about other languages
    const s = rows.filter(r => r.lang === lang); if (!s.length) continue;
    const scams = s.filter(r => r.label), legit = s.filter(r => !r.label);
    stats[lang] = { scams: scams.length, caught: scams.filter(r => r.flagged).length, ratedHigh: scams.filter(r => r.level === "high").length,
      legit: legit.length, falseAlarms: legit.filter(r => r.flagged).length };
  }
  return { name, file, sha256: crypto.createHash("sha256").update(raw).digest("hex"), rows, stats };
});

fs.writeFileSync(path.join(root, "eval", "results.json"), JSON.stringify({ engine: version, date: new Date().toISOString(), sets: sets.map(s => ({ name: s.name, file: s.file, sha256: s.sha256, stats: s.stats, errors: s.rows.filter(r => r.flagged !== !!r.label).map(r => ({ id: r.id, label: r.label, category: r.category, level: r.level, flags: r.flags })) })) }, null, 1));

const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "–";
let body = "";
for (const s of sets) {
  body += `<h2>${esc(s.name)}</h2><p>${esc(NOTES[s.name] || "")}</p><table><thead><tr><th>Set</th><th>Scam messages caught</th><th>Rated high risk</th><th>Real messages wrongly flagged</th></tr></thead><tbody>`;
  for (const [lang, t] of Object.entries(s.stats)) {
    body += `<tr><td>English</td><td>${t.caught} / ${t.scams} (${pct(t.caught, t.scams)})</td><td>${t.ratedHigh} / ${t.scams}</td><td>${t.falseAlarms} / ${t.legit} (${pct(t.falseAlarms, t.legit)})</td></tr>`;
  }
  body += `</tbody></table>`;
  const errs = s.rows.filter(r => r.lang === "en" && r.flagged !== !!r.label);
  body += `<h3>Every error in this set (${errs.length})</h3>`;
  if (!errs.length) body += `<p>None.</p>`;
  else {
    body += `<table><thead><tr><th>Type</th><th>Message (exact text)</th><th>Our result</th><th>Why we missed it</th></tr></thead><tbody>`;
    for (const r of errs) body += `<tr><td>${r.label ? "Missed scam" : "False alarm"} <br><small>${esc(r.category)}</small></td><td>${esc(r.text)}</td><td>${esc(r.level)}${r.flags.length ? "<br><small>" + esc(r.flags.join(", ")) + "</small>" : ""}</td><td>${esc(MISS_REASONS[s.name + ":" + r.id] || "")}</td></tr>`;
    body += `</tbody></table>`;
  }
  if (errs.length && s.name.startsWith("holdout")) body += `<p>We did not change the rules after seeing these misses. Fixing them now would make this set useless as a test; they go into the next version, which will be checked on a new, unseen set.</p>`;
  body += `<p class="help">File <code>${esc(s.file)}</code>, sha256 <code>${s.sha256.slice(0, 16)}</code>.</p>`;
}

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RedFlag Reader: test results</title><link rel="stylesheet" href="styles.css"><link rel="icon" href="icon.svg" type="image/svg+xml"></head>
<body><main id="main" class="wrap">
<p><a href="index.html">← Back to the checker</a></p>
<h1>How well does it work?</h1>
<p>Engine v${esc(version)}. A message counts as "flagged" when the result is Caution or High risk. All test messages are synthetic: we wrote them following the scam types in FTC consumer alerts (job scams, task scams, fake checks, reshipping, rental listing scams). Real-message examples include tricky cases such as real offers, roommates splitting bills by Zelle, and legitimate application fees. RedFlag Reader supports English only, so only English messages are scored here.</p>
<p><strong>What this does not show:</strong> performance on real scam messages collected in the wild, and messages with new wording. Treat these numbers as a check on the rules, not a guarantee.</p>
${body}
</main><footer class="wrap foot"><p>Generated by <code>tools/build_eval_page.cjs</code>.</p></footer></body></html>
`;
fs.writeFileSync(path.join(root, "app", "evaluation.html"), html);
for (const s of sets) console.log(s.name, JSON.stringify(s.stats));
