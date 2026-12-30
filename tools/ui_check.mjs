// End-to-end check of the app in headless Edge (DevTools protocol, no extra packages).
// Checks: service worker + offline, share target (POST handled locally), Paste & check,
// verdict-first layout on a phone screen, warning card, and saves screenshots.
// Usage: node tools/ui_check.mjs http://127.0.0.1:8781/ <outDir>
import { spawn, execSync } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv[2] || "http://127.0.0.1:8781/";
const outDir = process.argv[3] || "shots";
mkdirSync(outDir, { recursive: true });
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9400 + Math.floor(Math.random() * 500), profile = mkdtempSync(join(tmpdir(), "rfr-edge-"));
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = {};
let ws;
try {
  let targets;
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  const page = targets.find(t => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  const view = async (w, h, dark = false) => {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await sleep(250);
  };
  const shot = async (name, full) => {
    const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!full });
    writeFileSync(join(outDir, name), Buffer.from(r.result.data, "base64"));
  };
  const go = async u => { await send("Page.navigate", { url: u }); await sleep(1200); };

  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Browser.grantPermissions", { origin: new URL(url).origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await view(1280, 900);
  await go(url);
  results.sw = await js(`navigator.serviceWorker.ready.then(r => !!r.active)`);
  await sleep(800);
  results.appVersion = await js(`window.RedFlagApp && window.RedFlagApp.version`);

  // 1. Share target: POST like Android would; the SW must handle it (no network) and the page must show a result.
  await go(url);
  results.shareTarget = await js(`(async () => {
    const fd = new FormData(); fd.append("text", "Welcome aboard! I'm mailing you a check. Deposit it and send the rest to our equipment vendor.");
    const r = await fetch("share-target", { method: "POST", body: fd });
    return { status: r.status, redirected: r.redirected, finalUrl: new URL(r.url).pathname + new URL(r.url).search };
  })()`);
  await go(new URL("index.html?shared=1", url).href);
  results.shareTarget.page = await js(`(async () => ({ url: location.pathname + location.search, headline: document.getElementById('headline').textContent,
    leftover: await caches.open('redflag-share').then(c => c.keys()).then(k => k.length) }))()`);

  // 2. Paste & check on a phone: one tap from clipboard to verdict; verdict + actions within the first screen.
  await view(390, 844);
  await go(url);
  await js(`navigator.clipboard.writeText("Hi! This is Tara from a staffing partner. We found your resume online. Remote evaluator job, 1-2 hours a day, $200-$450 per day. Reply YES if you are interested and add our coordinator on WhatsApp.")`);
  results.pasteButtonVisible = await js(`!document.getElementById('paste-check').hidden`);
  await shot("01_home_mobile.png", false);
  await js(`document.getElementById('paste-check').click(); true`);
  await sleep(600);
  results.pasteCheck = await js(`(() => { const r = id => document.getElementById(id).getBoundingClientRect();
    return { headline: document.getElementById('headline').textContent, tag: document.getElementById('lvl-tag').textContent,
      verdictTop: Math.round(r('verdict-card').top), warnBottom: Math.round(r('warn').bottom), viewport: innerHeight,
      firstScreenHasActions: r('warn').bottom <= innerHeight && r('copy').bottom <= innerHeight, focus: document.activeElement.id,
      pageHeight: document.documentElement.scrollHeight }; })()`);
  await shot("02_result_first_screen_mobile.png", false);

  // 3. Warning card
  await js(`document.getElementById('warn').click(); true`);
  await sleep(800);
  results.card = await js(`(() => { const img = document.getElementById('card-img');
    return { shown: !document.getElementById('card-wrap').hidden, w: img.naturalWidth, h: img.naturalHeight, alt: img.alt,
      shareButton: !document.getElementById('card-share').hidden }; })()`);
  const dataUrl = await js(`document.getElementById('card-img').src`);
  writeFileSync(join(outDir, "03_warning_card.png"), Buffer.from(dataUrl.split(",")[1], "base64"));
  await js(`document.getElementById('card-copytext').click(); true`); await sleep(300);
  results.cardText = await js(`navigator.clipboard.readText()`);
  await js(`document.getElementById('card-wrap').scrollIntoView(); true`);
  await shot("04_card_preview_mobile.png", false);

  // 4. Desktop shots: examples, full page, dark mode, real invite
  await view(1280, 900);
  for (const [ex, name] of [["rental", "05_rental_desktop.png"], ["check", "06_fake_check_desktop.png"], ["legit", "07_real_invite_desktop.png"]]) {
    await go(url); await js(`document.querySelector('[data-example=${ex}]').click(); true`); await sleep(300);
    await shot(name, false);
  }
  await go(url); await js(`document.querySelector('[data-example=job]').click(); document.querySelectorAll('details').forEach(d => d.open = true); true`);
  await shot("08_job_all_details_desktop.png", true);
  await view(390, 844, true);
  await go(url); await js(`document.querySelector('[data-example=rental]').click(); true`); await sleep(300);
  await shot("09_rental_mobile_dark.png", false);
  await view(1280, 900);
  await go(new URL("evaluation.html", url).href);
  await shot("10_evaluation.png", true);

  // 5. Offline: reload with network off, check still works
  await go(url);
  await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await send("Page.reload", {}); await sleep(1200);
  results.offline = await js(`(() => { document.querySelector('[data-example=check]').click(); return { online: navigator.onLine, headline: document.getElementById('headline').textContent }; })()`);
  await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
} catch (e) {
  results.error = String(e && e.stack || e);
} finally {
  console.log(JSON.stringify(results, null, 1));
  try { ws && ws.close(); } catch {}
  try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: "ignore" }); } catch { edge.kill(); }
}
