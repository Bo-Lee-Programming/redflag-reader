(function () {
  "use strict";
  var APP_VERSION = "1.1.0";
  var $ = function (id) { return document.getElementById(id); };
  var RF = window.RedFlag;

  var EXAMPLES = {
    job: "Hi! This is Tara from a staffing partner. We found your resume online. Remote evaluator job, 1-2 hours a day, $200-$450 per day. Reply YES if you are interested and add our coordinator on WhatsApp.",
    rental: "Hi, the 1BR is still available for $700. I'm working overseas right now so I can't show the apartment. Send the deposit through Zelle today and I'll mail you the keys.",
    check: "Welcome to the team! I'm mailing you a check for $2,400. Deposit it, keep $300 for your first week, and send the rest to our equipment vendor.",
    legit: "Hi Maya, thanks for applying to the Library Assistant job. We'd like to invite you to an in-person interview on Tuesday at 10am at the front desk. Please confirm in the student job portal."
  };

  // One plain sentence per finding: "what kind of scam is this?"
  var HEADLINES = {
    fake_check: "Looks like a fake-check scam",
    task_pay: "Looks like a task scam: pay in to 'unlock' earnings",
    pay_to_work: "Looks like a pay-to-work job scam",
    reship: "Looks like a package reshipping scam",
    sensitive_early: "Asks for your ID or bank details far too early",
    cant_show_pay: "Looks like a fake rental listing",
    credit_bait: "Looks like a credit-report rental scam",
    hard_payment: "Wants money in a way you can't get back",
    guarantee: "Looks like a fake job-placement offer",
    hold_fee: "Wants money before you've seen the place",
    keys_by_mail: "Looks like a fake rental listing",
    hijack: "Looks like a copied (hijacked) rental listing",
    chat_only: "Moves the 'job' to a chat app, a common scam setup",
    unsolicited_easy: "Looks like the opening of a task scam",
    reply_keyword: "Looks like a job-scam text",
    remote_rush: "Pressure to accept a remote job fast",
    resell: "Looks like a reselling scam",
    easy_money: "Pay that sounds too easy",
    too_cheap: "A deal that pushes you to hurry",
    urgency: "Pressure to act now",
    short_link: "Hides where its link goes"
  };

  var DO_NOW = {
    job: [
      "Don't reply YES, pay anything, or deposit any check.",
      "Find the job on the company's own careers site, not through a link in the message.",
      "Ask for an email from the company's domain and a live video interview."
    ],
    rental: [
      "Don't pay or send your ID before you or someone you trust has seen the place.",
      "Search the address and photos; copied listings often show up under another name.",
      "Pay only after signing a lease, never by Zelle, Cash App, gift card, wire, or crypto."
    ],
    any: [
      "Don't send money or personal details yet.",
      "Contact the organization through a website or number you find yourself.",
      "Ask a friend or your school's career or housing office for a second opinion."
    ]
  };
  var LOW_CHECKS = [
    "Still verify the sender through a contact you find yourself.",
    "Never pay to get a job or to see a rental.",
    "If something feels off, ask a friend or your school's career or housing office."
  ];
  var LEVEL_TAG = { high: "High risk:", caution: "Caution:", low: "" };

  $("ver").textContent = RF.version;
  $("appver").textContent = APP_VERSION;

  var current = null; // { text, res, top, phrases }

  function phrasesOf(text, hits, max) {
    var out = [];
    hits.forEach(function (h) {
      h.spans.forEach(function (s) {
        var inside = h.spans.some(function (o) { return o !== s && o.start <= s.start && o.end >= s.end && (o.end - o.start) > (s.end - s.start); });
        var w = text.slice(s.start, s.end).trim();
        if (!inside && w.length > 2 && out.indexOf(w) < 0) out.push(w);
      });
    });
    return out.slice(0, max || 99);
  }

  // Highest weight wins; ties go to the finding that names the scam most specifically.
  var PRIORITY = ["fake_check", "task_pay", "pay_to_work", "reship", "sensitive_early", "cant_show_pay", "credit_bait", "hard_payment",
    "guarantee", "hold_fee", "keys_by_mail", "hijack", "unsolicited_easy", "reply_keyword", "chat_only", "remote_rush", "resell",
    "easy_money", "too_cheap", "urgency", "short_link"];
  function rank(h) { var i = PRIORITY.indexOf(h.id); return i < 0 ? 99 : i; }
  function topHit(res) {
    var best = null;
    res.hits.forEach(function (h) { if (!best || h.weight > best.weight || (h.weight === best.weight && rank(h) < rank(best))) best = h; });
    return best;
  }

  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }

  function renderHighlighted(text, res) {
    var box = $("highlighted"); box.textContent = "";
    var pos = 0;
    RF.highlightSpans(res).forEach(function (s) {
      if (s.start > pos) box.appendChild(document.createTextNode(text.slice(pos, s.start)));
      var nums = s.ids.map(function (i) { return i + 1; });
      var m = el("mark", text.slice(s.start, s.end));
      m.appendChild(el("sup", nums.join(",")));
      m.setAttribute("aria-label", text.slice(s.start, s.end) + ", red flag " + nums.join(" and "));
      box.appendChild(m);
      pos = s.end;
    });
    if (pos < text.length) box.appendChild(document.createTextNode(text.slice(pos)));
  }

  function renderFlags(text, res) {
    var ol = $("flags"); ol.textContent = "";
    res.hits.forEach(function (h) {
      var li = el("li");
      li.appendChild(el("strong", h.label));
      li.appendChild(el("span", h.why, "why"));
      var words = phrasesOf(text, [h]);
      if (words.length) li.appendChild(el("span", "Matched: " + words.map(function (w) { return "“" + w + "”"; }).join(", "), "words"));
      ol.appendChild(li);
    });
  }

  function check(text) {
    text = String(text || "").trim();
    if (!text) { $("msg").focus(); return; }
    var res = RF.analyze(text);
    var top = topHit(res);
    var n = res.hits.length;
    current = { text: text, res: res, top: top, phrases: phrasesOf(text, top ? [top].concat(res.hits.filter(function (h) { return h !== top; })) : [], 3) };

    $("verdict-card").className = "verdict-card lvl-" + res.level;
    $("lvl-tag").textContent = LEVEL_TAG[res.level];
    if (top) {
      $("headline").textContent = HEADLINES[top.id] || top.label;
      var kr = $("key-reason"); kr.textContent = "";
      kr.appendChild(el("strong", "Why: "));
      kr.appendChild(document.createTextNode(top.why + " "));
      var q = phrasesOf(text, [top], 2);
      if (q.length) kr.appendChild(el("span", "It says: " + q.map(function (w) { return "“" + w + "”"; }).join(", ") + ".", "said"));
    } else {
      $("headline").textContent = "No known red flags";
      $("key-reason").textContent = "That isn't proof it's safe. It means none of our scam patterns matched.";
    }

    var steps = top ? DO_NOW[res.kind] : LOW_CHECKS;
    $("h-now").textContent = top ? "Do this now" : "Quick checks anyway";
    var ol = $("donow"); ol.textContent = "";
    steps.forEach(function (s) { ol.appendChild(el("li", s)); });

    $("warn").hidden = !top;
    $("card-wrap").hidden = true;
    $("d-flags").hidden = n === 0;
    $("s-flags").textContent = "All " + n + " red flag" + (n === 1 ? "" : "s") + ", highlighted in the message";
    if (n) { renderHighlighted(text, res); renderFlags(text, res); }
    var ul = $("checklist"); ul.textContent = "";
    res.checklist.forEach(function (c) { ul.appendChild(el("li", c)); });
    $("reply").value = res.reply;
    $("copy-status").textContent = "";
    $("result").hidden = false;
    $("verdict").focus({ preventScroll: true });
    $("verdict-card").scrollIntoView({ block: "start" });
  }

  // ---------- warning card ----------
  function wrap(ctx, text, maxW) {
    var words = text.split(/\s+/), lines = [], line = "";
    words.forEach(function (w) {
      var t = line ? line + " " + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    });
    if (line) lines.push(line);
    return lines;
  }
  function siteUrl() { return /^https?:$/.test(location.protocol) ? location.origin + location.pathname.replace(/index\.html$/, "") : ""; }

  function cardText() {
    var c = current, h = HEADLINES[c.top.id] || c.top.label;
    var t = "⚠️ Scam warning: " + h + ".\n";
    if (c.phrases.length) t += "Watch for messages that say: " + c.phrases.map(function (p) { return "“" + p + "”"; }).join(", ") + "\n";
    t += "What to do: " + DO_NOW[c.res.kind].join(" ") + "\n";
    t += "Checked offline with RedFlag Reader" + (siteUrl() ? ": " + siteUrl() : "") + "\n(The original message was not shared.)";
    return t;
  }

  function drawCard() {
    var c = current, W = 1080, H = 1350, P = 80;
    var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var x = cv.getContext("2d");
    var font = function (w, s) { return w + " " + s + "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; };
    x.fillStyle = "#fbfaf8"; x.fillRect(0, 0, W, H);
    x.fillStyle = "#7a1f1f"; x.fillRect(0, 0, W, 190);
    // flag mark
    x.fillStyle = "#ffffff"; x.fillRect(P, 50, 12, 92);
    x.fillStyle = "#ff6b5b"; x.beginPath(); x.moveTo(P + 16, 54); x.lineTo(P + 96, 54); x.lineTo(P + 74, 82); x.lineTo(P + 96, 110); x.lineTo(P + 16, 110); x.closePath(); x.fill();
    x.fillStyle = "#ffffff"; x.font = font("800", 64); x.fillText("SCAM WARNING", P + 130, 118);
    var y = 290;
    x.fillStyle = "#1d1b19"; x.font = font("800", 66);
    wrap(x, HEADLINES[c.top.id] || c.top.label, W - 2 * P).forEach(function (l) { x.fillText(l, P, y); y += 80; });
    y += 30;
    if (c.phrases.length) {
      x.fillStyle = "#57524c"; x.font = font("600", 40); x.fillText("Watch for messages that say:", P, y); y += 70;
      c.phrases.forEach(function (p) {
        x.font = font("600", 42);
        var q = p, maxW = W - 2 * P - 60;
        while (q.length > 4 && x.measureText("“" + q + "”").width > maxW) q = q.slice(0, -2);
        if (q !== p) q = q.replace(/s*S*$/, "") + "…";
        x.fillStyle = "#ffe08a"; x.fillRect(P, y - 56, W - 2 * P, 86);
        x.fillStyle = "#1d1b19"; x.fillText("“" + q + "”", P + 30, y);
        y += 86 + 22;
      });
      y += 20;
    }
    x.fillStyle = "#57524c"; x.font = font("600", 40); x.fillText("What to do:", P, y); y += 64;
    x.fillStyle = "#1d1b19"; x.font = font("400", 38);
    DO_NOW[c.res.kind].forEach(function (s) {
      var lines = wrap(x, s, W - 2 * P - 50);
      x.fillText("•", P, y);
      lines.forEach(function (l) { x.fillText(l, P + 44, y); y += 50; });
      y += 14;
    });
    x.fillStyle = "#d9d3cb"; x.fillRect(0, H - 150, W, 2);
    x.fillStyle = "#57524c"; x.font = font("500", 32);
    x.fillText("Checked offline with RedFlag Reader. Nothing was uploaded.", P, H - 92);
    if (siteUrl()) { x.fillStyle = "#7a1f1f"; x.font = font("700", 32); x.fillText(siteUrl().replace(/^https?:\/\//, ""), P, H - 46); }
    return cv;
  }

  function showCard() {
    var cv = drawCard(), url = cv.toDataURL("image/png"), img = $("card-img");
    img.src = url;
    img.alt = "Warning card: " + (HEADLINES[current.top.id] || current.top.label) + ". " + (current.phrases.length ? "Watch for messages that say " + current.phrases.join("; ") + ". " : "") + "What to do: " + DO_NOW[current.res.kind].join(" ");
    $("card-download").href = url;
    $("card-status").textContent = "";
    $("card-wrap").hidden = false;
    $("card-share").hidden = true;
    cv.toBlob(function (blob) {
      if (!blob || typeof File === "undefined" || !navigator.canShare) return;
      var file = new File([blob], "redflag-warning.png", { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        $("card-share").hidden = false;
        $("card-share").onclick = function () {
          navigator.share({ files: [file], text: cardText() }).catch(function () {});
        };
      }
    }, "image/png");
    $("h-card").focus();
  }

  function copyText(text, statusId, msg) {
    var done = function () { $(statusId).textContent = msg; };
    var fallback = function () {
      var t = el("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e) {} t.remove(); done();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }

  // ---------- events ----------
  $("form").addEventListener("submit", function (e) { e.preventDefault(); check($("msg").value); });
  $("clear").addEventListener("click", function () { $("msg").value = ""; $("result").hidden = true; $("msg").focus(); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-example]"), function (btn) {
    btn.addEventListener("click", function () { $("msg").value = EXAMPLES[btn.getAttribute("data-example")]; check($("msg").value); });
  });
  $("copy").addEventListener("click", function () { copyText($("reply").value, "copy-status", "Reply copied. Paste it in your chat."); });
  $("warn").addEventListener("click", showCard);
  $("card-copytext").addEventListener("click", function () { copyText(cardText(), "card-status", "Warning copied as text."); });

  if (navigator.clipboard && navigator.clipboard.readText && window.isSecureContext) {
    $("paste-check").hidden = false; $("paste-help").hidden = false;
    $("paste-check").addEventListener("click", function () {
      navigator.clipboard.readText().then(function (t) {
        if (!t || !t.trim()) { $("msg-help").textContent = "Your clipboard is empty. Copy the message first, or paste it here."; $("msg").focus(); return; }
        $("msg").value = t; check(t);
      }, function () { $("msg-help").textContent = "Paste wasn't allowed. Long-press in the box to paste instead."; $("msg").focus(); });
    });
  }

  // Android share target: the service worker stores shared text locally and redirects here with ?shared=1.
  if (/[?&]shared=1/.test(location.search) && window.caches) {
    history.replaceState(null, "", location.pathname);
    caches.open("redflag-share").then(function (c) {
      var key = new URL("__shared", location.href).href;
      return c.match(key).then(function (r) { return r ? r.text().then(function (t) { c.delete(key); return t; }) : ""; });
    }).then(function (t) { if (t) { $("msg").value = t; check(t); } });
  }

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
  window.RedFlagApp = { version: APP_VERSION, check: check };
})();
