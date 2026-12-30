/* RedFlag Reader rule engine. Plain script: works from file://, a web server, or Node (require).
 * Three layers:
 *   1. CONCEPTS  - groups of phrasings that mean the same thing ("money goes out", "can't show the place").
 *   2. FINDINGS  - a red flag fires only when the right concepts appear together.
 *   3. SUPPRESSORS - signs of a normal process (official portal, in person, roommate split) cancel some findings.
 * No network, no model. Same input -> same output. */
(function (root) {
  "use strict";

  // ---------- Layer 1: concepts ----------
  // Each entry: list of regex sources. English patterns use word boundaries; Chinese patterns do not.
  var C = {
    payOut: [
      "\\b(send|pay|paying|deposit|transfer|wire|top ?up|recharge|purchase|buy|make (it|this) up|cover the (shortfall|difference)|return the (extra|rest|difference)|pass the (remaining|rest))\\b",
      "(转账|转给我|转过来|先转|充值|垫付|先交|交\\s*\\d+|付款|打款)"
    ],
    payRail: [
      "\\b(zelle|cash ?app|venmo(ed)?|apple pay|paypal friends|western union|moneygram|money order|gift ?cards?|(itunes|google play|steam|apple|amazon) cards?|bitcoin|btc|usdt|crypto(currency)?|wire transfer)\\b",
      "(礼品卡|比特币|虚拟币|泰达币)"
    ],
    moneyIn: [
      "\\b(cashier'?s check|check|cheque|money order)\\b[^.?!\\n]{0,80}\\b(mail|mailed|send|sending|sent|deposit|enclosed|in the mail)\\b",
      "\\b(mail|mailed|send|sending|sent)\\b[^.?!\\n]{0,40}\\b(check|cheque|payment|funds)\\b",
      "\\b(enclosed is|in the mail|deposit(ing)? (it|the check|funds)|funds into your account|receive funds|payment (in advance|ahead of time)|ahead of time)\\b",
      "\\bmobile-?deposit(ing)?\\b"
    ],
    forward: [
      "\\b(the )?(rest|remaining|remainder|difference|extra|excess|balance|supply money)\\b",
      "\\b(to|through) (our|my|the) (vendor|supplier|mover|nurse|partner|business partner|agent|furniture mover|equipment vendor)\\b",
      "\\bkeep (\\$\\s?\\d+|\\d+%)",
      "\\btake (your|the) (salary|pay|first)"
    ],
    feeItem: [
      "\\b(fee|kit|certification course|certification fee|training course|software license|license|onboarding software|enrollment|registration|membership|processing charge|exam slot|placement fee|starter kit)\\b",
      "(会员费|服务费|保证金|押金费|激活费|入会费)"
    ],
    feeBeforeWork: [
      "\\b(before (your|you) (first|start|begin)|to (begin|start) (training|earning|working)?|to release|to access|to get access|gets you listed|to secure|to activate|you can start|is (needed|required) to)\\b",
      "\\b(must (purchase|pay|complete)|is required|reimbursed|refunded|refundable)\\b",
      "(开通|激活|才能|需要先)"
    ],
    jobContext: [
      "\\b(job|jobs|hire|hired|hiring|recruit(er|ing|ment)?|interview(ed)?|position|role|offer|onboarding|payroll|employer|employee|assistant|salary|work|staff|internship|shopper|agency|program|placement|opening|openings|candidate|applicant|vip)\\b",
      "(兼职|招聘|入职|面试|实习|工作|offer|内推|任务)"
    ],
    rentalContext: [
      "\\b(apartment|apt|studio|room|house|home|unit|condo|townhouse|rent|rental|lease|landlord|owner|tenant|move[ -]in|keys?|door code|lockbox|sublet|property|\\d ?br|bedroom|viewing|showing|tour)\\b",
      "(房子|房租|看房|钥匙|定金|押金|房东|租房|带看)"
    ],
    taskWords: [
      "\\b(tasks?|set of \\d+|orders?|optimi[sz]ation|boosting|ratings?|reviews?|reviewers?|submit (app )?data|level ?up|vip level|combo order|commission|work wallet|training account|mentor|receptionist)\\b",
      "(刷单|点赞|关注|返佣|佣金|任务|提现|做单)"
    ],
    taskMoney: [
      "\\b(negative balance|balance is negative|shortfall|make (it|this) up|deposit the difference|recharge|top ?up|deposit \\d+|unlock|release your (commission|earnings)|withdraw (your )?(salary|earnings)|premium set)\\b",
      "(充值|垫付|先交|连本带利|返还)"
    ],
    unsolicited: [
      "\\b(found your (resume|profile|cv)|saw your (profile|resume)|came across your|your (resume|profile) (was|has been) (shortlisted|selected)|we found your resume|are you (still )?(looking for a job|open to|interested in)|still looking for a job|side job|flexible side job|staffing (firm|partner)|recruitment agency|marketing (firm|agency)|digital marketing)\\b",
      "\\bhi,? this is [a-z]+ from\\b",
      "\\b(hello|hi)!? i'?m [a-z]+ (with|from)\\b"
    ],
    remoteWork: [
      "\\b(remote|work from home|from home|from your phone|only needs a phone|part-?time|online (job|work|assessor|evaluator)|evaluator|assessor|flexible( hours)?|1-2 hours|minutes a day)\\b",
      "(在家|手机|兼职)"
    ],
    easyMoney: [
      "\\$\\s?\\d{2,4}\\s?(-|to)\\s?\\$?\\s?\\d{2,4}\\s?(a|per|/)\\s?day\\b",
      "\\b(daily pay|paid (every|each) day|paid daily|earn[^.?!\\n]{0,25}(a|per) day|passive income|double (their|your) money|no experience (needed|required))\\b",
      "(日结|日赚|躺赚)"
    ],
    replyKeyword: [
      "\\breply (with )?\"?(yes|interested|1)\"?\\b[^.?!\\n]{0,30}\\b(interested|learn|receive|details|info|information|more|start)\\b",
      "\\breply (with )?\"?(yes|interested)\"?\\s+(if|to)\\b",
      "\\breply \"?(interested|yes)\"?[.!]?$"
    ],
    chatApp: [
      "\\b(telegram|whatsapp|signal|teams chat|hangouts|wickr|wechat|line app)\\b",
      "(微信|电报|飞机号)"
    ],
    chatOnlyInterview: [
      "\\b(chat interview|text interview|interview (over|via|on|through) (text|chat|signal|telegram|whatsapp|teams chat)|interview will be conducted on [a-z ]*chat|no video|over signal text|text messages tomorrow)\\b"
    ],
    jobAsk: [
      "\\b(add (me|our|the|my)\\b|contact our|message (our|the)|talk through the details|receive the offer|to activate your account|download (the app|teams))\\b"
    ],
    sensitive: [
      "\\b(ssn|social security( number)?|your social\\b|bank (username|login|password)|online banking|banking username|routing number|date of birth|pay stubs|selfie (holding|with) your id|(photo|picture|copy|selfie) of your (id|passport|driver'?s? licen[sc]e)|driver'?s? licen[sc]e front and back|passport photo|photo of your passport)\\b",
      "(社安号|社保号|护照照片|银行密码|身份证照片)"
    ],
    creditBait: [
      "\\b(credit (score|report) screenshot|screenshot of your credit|credit score screenshot|send me a credit report)\\b",
      "\\bscreenshot\\b[^.?!\\n]{0,30}\\bcredit (score|report)\\b"
    ],
    cantShow: [
      "\\b(can'?t|cannot|can not|unable to) (show|meet)\\b",
      "\\b(no need to meet|look through the windows|tour the home yourself|tour it yourself|out of the country|overseas|abroad|deployed|on a (medical )?mission|relocated|moved to [A-Z][a-z]+ for work)\\b",
      "(不在美国|在国外|人在国外|没法带看|没办法带你看|没办法带看|不能带看)"
    ],
    keysShip: [
      "\\b(mail|ship|courier|send) (you )?(the )?(keys?|paperwork)\\b",
      "\\b(keys? (shipped|mailed|by mail))\\b",
      "\\b(door code|lockbox code|access code)\\b",
      "(钥匙寄|钥匙快递|寄钥匙|把钥匙寄)"
    ],
    holdFee: [
      "\\b(holding fee|viewing fee|hold (it|the room|the unit) for you|to reserve it|reserve it before|before the viewing|to pre-?(qualify|approve)|pre-?approve you|before we meet|before i can schedule)\\b",
      "(先转定金|先交定金)"
    ],
    lowRent: [
      "\\b(half the price|instead of \\$|great deal|lots of people want|many (students|people) are asking|before anyone else)\\b"
    ],
    hijack: [
      "\\b(ignore the other ad|don'?t contact the (realtor|agent)|no longer represents me|not working for me anymore|the other site)\\b"
    ],
    urgency: [
      "\\b(urgent|final notice|last chance|expires (at|tonight|today)|within (the next )?(hour|24 hours|48 hours)|only \\d+ (spots|openings|slots)|spots left|openings remain|before anyone else|tonight|today)\\b"
    ],
    reship: [
      "\\b(receive (items|merchandise|packages|deliveries|parcels)|packages will arrive at your home|accept deliveries|repack|new (shipping )?labels|attach the new shipping labels|forward them|send them on|parcel agent|merchandise coordinator|prepaid labels|reship(ping)?)\\b",
      "\\b(receive|accept)\\b[^.?!\\n]{0,40}\\b(merchandise|packages|parcels)\\b"
    ],
    guarantee: [
      "\\bguarantee(s|d)? (you )?(a |an )?(job|placement|federal job|offer|interview|position)\\b",
      "\\b(exclusive|unlisted) (internship |government )?openings\\b",
      "(保证拿到|内推名额|包offer|包过)"
    ],
    resell: [
      "\\b(resell(ing)?|designer handbags|% off retail|first batch)\\b"
    ],
    shortLink: [
      "\\b(bit\\.ly|tinyurl\\.com|cutt\\.ly|rb\\.gy|is\\.gd|shorturl\\.at|t\\.co)\\/\\S+"
    ],
    oddDomain: [
      "\\b[a-z0-9]+-[a-z0-9-]+\\.(net|co|info|top|xyz|site|online)\\b"
    ],
    // ---------- Layer 3 inputs: normal-process signals ----------
    legitProcess: [
      "\\b(portal|workday|w-4|i-9|orientation|in person|on the spot|at (our|the) (office|leasing office|front desk)|leasing (office|agent|website)|property manager|after (your|the) interview|offer letter|careers page|handshake|official|resident portal|screening (company|service|partner)|included in the application fee|company covers|no cost to you|is free|free for|signed|sign the lease|lease is signed|reimburse the course)\\b",
      "(签合同|签约|管理处|视频面试)"
    ],
    roommateSplit: [
      "\\b(roommate|your half|split|owe me|you owe|i paid the|electric bill|internet|groceries|venmoed you|zelle me whenever)\\b",
      "(一半|网费|电费|转我)"
    ],
    agentShows: [
      "\\b(leasing agent|property manager|my roommate can show|will show you|can show you)\\b"
    ]
  };

  var compiled = {};
  Object.keys(C).forEach(function (k) {
    compiled[k] = C[k].map(function (src) { return new RegExp(src, "gi"); });
  });

  function scan(text) {
    var found = {};
    Object.keys(compiled).forEach(function (k) {
      var spans = [];
      compiled[k].forEach(function (re) {
        re.lastIndex = 0;
        var m;
        while ((m = re.exec(text)) !== null) {
          if (m[0].length === 0) { re.lastIndex++; continue; }
          spans.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
        }
      });
      if (spans.length) found[k] = spans;
    });
    return found;
  }

  // ---------- Layer 2: findings ----------
  // kind: "job" | "rental" | "any" picks which checklist and reply to show.
  var FINDINGS = [
    { id: "fake_check", weight: 3, kind: "job",
      label: "Money comes in, then you send part of it out",
      why: "This is the fake-check pattern. The check or transfer looks real for a few days, then bounces, and you owe the bank what you sent.",
      when: function (f) { return f.moneyIn && (f.forward || f.payOut); },
      mark: ["moneyIn", "forward"] },
    { id: "task_pay", weight: 3, kind: "job",
      label: "Pay in to unlock 'tasks' or earnings",
      why: "Task jobs (ratings, 'optimization', 'boosting') that ask you to deposit money to continue or withdraw are a fast-growing scam. You will not get it back.",
      when: function (f) { return f.taskWords && f.taskMoney; },
      mark: ["taskMoney", "taskWords"] },
    { id: "pay_to_work", weight: 3, kind: "job",
      label: "Asks you to pay before you start",
      why: "Real employers do not charge for training, kits, software, placement, or a guaranteed job.",
      when: function (f) { return f.feeItem && f.feeBeforeWork && f.jobContext && !f.rentalOnly; },
      suppressBy: ["legitProcess"],
      mark: ["feeItem", "feeBeforeWork"] },
    { id: "hard_payment", weight: 3, kind: "any",
      label: "Gift cards, crypto, or instant payment apps",
      why: "Payment apps, gift cards, wires, and crypto are almost impossible to reverse, which is why scammers ask for them.",
      when: function (f) { return f.payRail && (f.jobContext || f.rentalContext || f.feeItem || f.holdFee); },
      suppressBy: ["roommateSplit", "legitProcess"],
      mark: ["payRail"] },
    { id: "reship", weight: 3, kind: "job",
      label: "Receive and reship packages",
      why: "'Quality control' or 'parcel agent' jobs often use you to forward goods bought with stolen cards. The pay never arrives.",
      when: function (f) { return f.reship; },
      mark: ["reship"] },
    { id: "sensitive_early", weight: 3, kind: "any",
      label: "Asks for your SSN, bank login, or ID photo",
      why: "Nobody needs your SSN, bank password, or a photo of your ID before a signed offer or lease. Real employers collect tax forms through an HR system after you are hired.",
      when: function (f) { return f.sensitive; },
      suppressBy: ["legitProcess"],
      mark: ["sensitive"] },
    { id: "cant_show_pay", weight: 3, kind: "rental",
      label: "Can't show the place, but wants money",
      why: "'I'm away, send the deposit and I'll mail the keys' is the classic rental scam. Never pay for a place you or someone you trust has not seen.",
      when: function (f) { return f.cantShow && (f.payOut || f.keysShip || f.payRail || f.rentalContext); },
      suppressBy: ["agentShows"],
      mark: ["cantShow", "keysShip"] },
    { id: "credit_bait", weight: 3, kind: "rental",
      label: "Wants a credit score screenshot from their link",
      why: "Fake landlords send you to a site that signs you up for a paid credit service or steals your details. Real landlords run the check themselves.",
      when: function (f) { return f.creditBait; },
      mark: ["creditBait", "oddDomain"] },
    { id: "guarantee", weight: 2, kind: "job",
      label: "Guaranteed job or 'exclusive' openings",
      why: "No one can guarantee you a job. Government and most company openings are free to apply for on their official sites.",
      when: function (f) { return f.guarantee; },
      mark: ["guarantee"] },
    { id: "hold_fee", weight: 2, kind: "rental",
      label: "Pay or share details before a viewing",
      why: "Holding or viewing fees before you have seen the place or signed anything are a common way to take money and disappear.",
      when: function (f) { return f.holdFee && (f.payOut || f.feeItem || f.sensitive || f.payRail); },
      mark: ["holdFee"] },
    { id: "keys_by_mail", weight: 2, kind: "rental",
      label: "Keys or door code only after you pay",
      why: "Getting keys or a code by mail or text after paying, without meeting anyone, is how fake rentals work.",
      when: function (f) { return f.keysShip && (f.payOut || f.payRail); },
      suppressBy: ["legitProcess"],
      mark: ["keysShip"] },
    { id: "hijack", weight: 2, kind: "rental",
      label: "Says to ignore the other listing",
      why: "Scammers copy real listings and claim the real agent no longer works for them. Check who owns the property through the county records or the agent.",
      when: function (f) { return f.hijack; },
      mark: ["hijack"] },
    { id: "chat_only", weight: 2, kind: "job",
      label: "Moves the 'job' to a chat app",
      why: "Real employers rarely recruit or interview only over Telegram, WhatsApp, Signal, or text chat.",
      when: function (f) { return (f.chatApp && f.jobContext && (f.jobAsk || f.unsolicited || f.taskWords || f.chatOnlyInterview)) || f.chatOnlyInterview; },
      mark: ["chatApp", "chatOnlyInterview"] },
    { id: "unsolicited_easy", weight: 2, kind: "job",
      label: "Unexpected job offer with easy pay",
      why: "A stranger offering flexible remote work with daily pay is how task scams usually start.",
      when: function (f) { return f.unsolicited && (f.remoteWork || f.easyMoney || f.replyKeyword); },
      mark: ["unsolicited", "easyMoney", "remoteWork"] },
    { id: "reply_keyword", weight: 2, kind: "job",
      label: "Asks you to reply YES / INTERESTED",
      why: "The FTC warns that new job-scam texts skip the link and just ask you to reply, to confirm your number is active.",
      when: function (f) { return f.replyKeyword && f.jobContext; },
      mark: ["replyKeyword"] },
    { id: "easy_money", weight: 1, kind: "job",
      label: "Pay that sounds too easy",
      why: "Daily pay, big ranges per day, or 'passive income' for simple work are common hooks.",
      when: function (f) { return f.easyMoney && !f.legitProcess; },
      mark: ["easyMoney"] },
    { id: "resell", weight: 2, kind: "job",
      label: "Buy stock to resell",
      why: "Reselling 'deals' ask you to pay first. The goods are fake or never arrive.",
      when: function (f) { return f.resell && (f.payOut || f.easyMoney); },
      mark: ["resell"] },
    { id: "too_cheap", weight: 1, kind: "rental",
      label: "Price or demand that pushes you to hurry",
      why: "Rent far below the area, or 'lots of people want it', is used to rush you into paying.",
      when: function (f) { return f.lowRent && f.rentalContext; },
      mark: ["lowRent"] },
    { id: "remote_rush", weight: 2, kind: "job",
      label: "Pushes you to accept a remote job fast",
      why: "Deadlines like 'expires tonight' or 'only 2 spots left' on a remote job you never interviewed for are a pressure tactic.",
      when: function (f) { return f.urgency && f.remoteWork && f.jobContext && !f.legitProcess; },
      mark: ["urgency", "remoteWork"] },
    { id: "urgency", weight: 1, kind: "any",
      label: "Pressure to act now",
      why: "Rushing stops you from checking. A real offer can wait a day.",
      when: function (f) { return f.urgency && (f.jobContext || f.rentalContext) && !f.legitProcess && !f.roommateSplit; },
      mark: ["urgency"] },
    { id: "short_link", weight: 1, kind: "any",
      label: "Shortened or look-alike link",
      why: "Short links and odd domains hide where they go. Type the company's official site yourself instead.",
      when: function (f) { return (f.shortLink && !f.legitProcess) || (f.oddDomain && !f.creditBait); },
      mark: ["shortLink", "oddDomain"] }
  ];

  var CHECKS = {
    job: [
      "Find the job on the company's official careers page yourself. Don't use a link from the message.",
      "Ask for an email from the company's own domain and a live video interview.",
      "Never pay for training, equipment, software, or placement.",
      "Never deposit a check and send money back, or buy gift cards or crypto for an employer.",
      "Share your SSN and bank details only on official tax/payroll forms after a signed offer."
    ],
    rental: [
      "See the place in person, or by live video with someone you can verify, before paying anything.",
      "Search the address online. If the same photos appear under another name or a much higher price, it is likely copied.",
      "Check the owner in your county's property records, or call the listed agent directly.",
      "Pay only after signing a lease, using a traceable method (not cash apps, wires, gift cards, or crypto).",
      "Don't send your SSN or ID before a real application through the landlord or management company."
    ],
    any: [
      "Stop and don't send money or personal information yet.",
      "Verify the person through a contact you find yourself, not one in the message.",
      "Report scams at ReportFraud.ftc.gov and forward scam texts to 7726 (SPAM)."
    ]
  };

  var REPLIES = {
    job: "Thanks for reaching out. Before we go further, please send me the job posting on your company's official careers site and email me from your company address. I don't pay any fees, deposit checks, or share my SSN or bank details before a signed offer.",
    rental: "Thanks. I'd like to see the place in person (or on a live video tour) and see proof that you own or manage it. I'll only pay after we sign a lease, by check or through the property's official portal.",
    any: "Thanks, but I need to verify this first. I'll contact the organization directly through its official website before sending any money or personal information."
  };

  function analyze(text) {
    text = String(text || "");
    var f = scan(text);
    f.rentalOnly = f.rentalContext && !f.jobContext;
    var hits = [];
    FINDINGS.forEach(function (rule) {
      if (!rule.when(f)) return;
      if (rule.suppressBy && rule.suppressBy.some(function (k) { return f[k]; })) return;
      var spans = [];
      rule.mark.forEach(function (k) { (f[k] || []).forEach(function (s) { spans.push(s); }); });
      hits.push({ id: rule.id, label: rule.label, why: rule.why, weight: rule.weight, kind: rule.kind, spans: spans });
    });
    var score = hits.reduce(function (s, h) { return s + h.weight; }, 0);
    var level = score >= 3 ? "high" : score >= 2 ? "caution" : "low";
    // Which checklist: the kind with the most weight; rental wins ties when rental words appear.
    var w = { job: 0, rental: 0 };
    hits.forEach(function (h) { if (h.kind !== "any") w[h.kind] += h.weight; });
    var kind = w.job === 0 && w.rental === 0 ? (f.rentalContext && !f.jobContext ? "rental" : f.jobContext ? "job" : "any")
      : (w.rental >= w.job ? "rental" : "job");
    return {
      score: score,
      level: level,
      kind: kind,
      hits: hits,
      checklist: CHECKS[kind].concat(CHECKS.any),
      reply: REPLIES[kind]
    };
  }

  // Merge overlapping spans for highlighting; returns [{start,end,ids:[...]}] sorted.
  function highlightSpans(result) {
    var all = [];
    result.hits.forEach(function (h, i) {
      h.spans.forEach(function (s) { all.push({ start: s.start, end: s.end, ids: [i] }); });
    });
    all.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    var out = [];
    all.forEach(function (s) {
      var last = out[out.length - 1];
      if (last && s.start < last.end) {
        last.end = Math.max(last.end, s.end);
        s.ids.forEach(function (id) { if (last.ids.indexOf(id) < 0) last.ids.push(id); });
      } else out.push({ start: s.start, end: s.end, ids: s.ids.slice() });
    });
    return out;
  }

  var api = { analyze: analyze, highlightSpans: highlightSpans, FINDINGS: FINDINGS, version: "1.0.0" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.RedFlag = api;
})(typeof window !== "undefined" ? window : globalThis);
