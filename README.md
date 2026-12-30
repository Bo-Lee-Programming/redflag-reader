# RedFlag Reader

Got a job or rental message that feels off? In seconds, see **what kind of scam it looks like and what to do now**, and **warn a friend** with one tap.

- **Verdict first:** the first screen names the scam ("Looks like a fake-check scam"), gives the key reason with the exact words, three things to do now, and two buttons: *Warn a friend* and *Copy a safe reply*. Details are folded below.
- **Fast to reach:** *Paste & check* turns a copied message into a verdict in one tap. On Android, install the app and share a message to it straight from your chat app (Web Share Target; not available on iPhone).
- **Warn a friend:** builds a shareable warning card (image + text) with the scam type, warning phrases, and what to do. It never includes your whole message, and you preview it before sharing.
- **Private and offline:** runs entirely in your browser. No server, no AI service, no tracking. Shared text is handled by the service worker on your device, never sent to a server or put in a URL.
- **Honest about errors:** [published test results](app/evaluation.html), including every miss.

## Run it
- Online: open the GitHub Pages site (root redirects to `app/`).
- Downloaded: unzip, then double-click `app/index.html`. (Offline install needs http/https; any static server works, e.g. `node tools/serve.cjs` then open http://127.0.0.1:8765/.)

## How it works
`app/redflag.js` is a transparent rule engine with three layers:
1. **Concepts:** groups of phrasings that mean the same thing ("money goes out", "can't show the place", "unexpected job offer").
2. **Findings:** a red flag fires only when the right concepts appear together, e.g. *money comes in* + *send part of it out* = fake-check scam.
3. **Suppressors:** signs of a normal process (official portal, in person, after an interview, roommates splitting a bill) cancel findings that would otherwise be false alarms.

Risk level: High (score ≥ 3), Caution (2), otherwise "No known red flags". The same input always gives the same result.

## Evaluation
All test messages are synthetic, written to follow the scam types in FTC consumer alerts (job scams, task scams, fake checks, reshipping, rental listing scams), plus tricky real-message examples.

| Set | Scams caught | False alarms |
|---|---|---|
| `eval/dev_v1.jsonl`: used for tuning | 30/30 | 0/24 |
| `eval/holdout_v1.jsonl`: frozen, run once | **27/30 (90%)** | **0/24** |

The hold-out set is not fully blind: it was written after an early prototype existed. That prototype caught only 9/30 and raised 7/24 false alarms on it, which is why the engine was rewritten. The final rules were tuned only on the dev set. The three missed messages and why they were missed are listed on the [evaluation page](app/evaluation.html). Reproduce with `node eval/run.mjs eval/holdout_v1.jsonl`.

The set files also contain a few Chinese lines from an early experiment. They are not scored or claimed: the app supports English only.

## Limitations
- Pattern matching, not a guarantee: new wording can slip through, and "no red flags" does not mean safe.
- English only, focused on US job and rental scams.
- The test sets are small and synthetic, not real reports collected in the wild.

## How it was built
All code, rules, and test sets were written November 8–10, 2026. v1.1 (Nov 10) redesigned the product: verdict-first results, Paste & check, Android share target, and the warning card. The rule engine and its test results are unchanged from v1.0. No pre-existing project code is used.

## Credits
- Scam types and warning signs: FTC consumer alerts (job scams; task scams; "That job offer text is probably a scam", April 2026; rental listing scams). Loss figures: FTC consumer alert, June 2025.
- No third-party libraries in the app. Accessibility testing used axe-core (testing only, not shipped).
- AI assistance: Claude (Anthropic) helped write code, rules, test messages, and copy. All of it was tested with the scripts in this repo.
