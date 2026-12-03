/* CustodyTrail — core logic shared by the web app and the seed script.
   Steps, roles, users, field configuration, SHA-256 hash chain,
   flag rules and the deterministic demo-data generator. */
(function (root) {
  "use strict";

  /* ---------- SHA-256 (pure JS, identical in browser and Node) ---------- */
  function sha256(str) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const bytes = [];
    const s = unescape(encodeURIComponent(str));
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255,
               (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const w = new Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = (bytes[off + 4 * i] << 24) | (bytes[off + 4 * i + 1] << 16) | (bytes[off + 4 * i + 2] << 8) | bytes[off + 4 * i + 3];
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h = [(h[0] + a) | 0, (h[1] + b) | 0, (h[2] + c) | 0, (h[3] + d) | 0,
           (h[4] + e) | 0, (h[5] + f) | 0, (h[6] + g) | 0, (h[7] + hh) | 0];
    }
    return h.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }

  /* Canonical JSON: keys sorted, so the hash never depends on key order. */
  function canonical(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
    return "{" + Object.keys(v).sort().filter(k => v[k] !== undefined)
      .map(k => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  }

  function hashEvent(ev, prevHash) {
    const core = Object.assign({}, ev);
    delete core.hash;
    core.prevHash = prevHash;
    return sha256(canonical(core));
  }

  /* Append an event to a specimen's chain: sets seq, prevHash, hash. */
  function sealEvent(events, ev) {
    const prev = events.length ? events[events.length - 1].hash : "GENESIS";
    const sealed = Object.assign({}, ev, { seq: events.length + 1, prevHash: prev });
    sealed.hash = hashEvent(sealed, prev);
    return sealed;
  }

  /* Recompute every hash. Returns {ok, brokenAt (seq) }. */
  function verifyChain(events) {
    let prev = "GENESIS";
    for (const ev of events) {
      if (ev.prevHash !== prev || hashEvent(ev, prev) !== ev.hash) return { ok: false, brokenAt: ev.seq };
      prev = ev.hash;
    }
    return { ok: true, brokenAt: null };
  }

  /* ---------- Process definition ---------- */
  const ROLES = {
    admin: { label: "Administrator", short: "Admin" },
    collector: { label: "Collector", short: "Collector" },
    labtech: { label: "Lab Technician", short: "Lab Tech" },
    qa: { label: "QC / QA Reviewer", short: "QC/QA" },
    courier: { label: "Courier / Logistics", short: "Courier" },
    receiver: { label: "Site Receiver", short: "Site Receiver" }
  };

  const STEPS = [
    { n: 1, key: "identification", name: "Identification", role: "collector", meaning: "Material identified by", slaHours: 24,
      fields: ["sampleType"] },
    { n: 2, key: "collection", name: "Collection", role: "collector", meaning: "Collected by", slaHours: 24,
      fields: ["volume", "storage", "temp"] },
    { n: 3, key: "labeling", name: "Labeling", role: "labtech", meaning: "Labelled and verified by", slaHours: 24,
      fields: ["batchLot", "storage", "temp"] },
    { n: 4, key: "processing", name: "Processing", role: "labtech", meaning: "Processed by", slaHours: 48,
      fields: ["volume", "storage", "temp"] },
    { n: 5, key: "testing", name: "Testing", role: "labtech", meaning: "Tested by", slaHours: 72,
      fields: ["volume", "storage", "temp"] },
    { n: 6, key: "storage", name: "Storage / Transport", role: "courier", meaning: "Dispatched by", slaHours: 48,
      fields: ["storage", "temp"] },
    { n: 7, key: "delivery", name: "Delivery", role: "courier", meaning: "Delivered by", slaHours: 24,
      fields: ["storage", "temp"] },
    { n: 8, key: "administration", name: "Administration / Use", role: "receiver", meaning: "Administered or used by", slaHours: 48,
      fields: ["volume", "storage", "temp"] },
    { n: 9, key: "report", name: "Report", role: "qa", meaning: "Reviewed and released by", slaHours: 72,
      fields: [] }
  ];

  const SITES = [
    "Hinjawadi Collection Centre, Pune",
    "Kothrud Collection Centre, Pune",
    "Bhosari Central Laboratory, Pune",
    "Chakan Cryo Store, Pune",
    "Clinical Site, Mumbai",
    "Clinical Site, Nashik"
  ];

  const STORAGE = [
    { v: "Room temperature", min: 15, max: 25, label: "Room temperature (15 to 25 °C)" },
    { v: "Refrigerated", min: 2, max: 8, label: "Refrigerated (2 to 8 °C)" },
    { v: "Frozen −80 °C", min: -90, max: -60, label: "Frozen (−90 to −60 °C)" },
    { v: "Cryogenic LN₂", min: -196, max: -150, label: "Cryogenic LN₂ (−196 to −150 °C)" }
  ];

  /* The 10 configurable fields. mode "once" = identity (COI, locked after its step);
     mode "each" = condition (COC, recorded at every handover). */
  const DEFAULT_FIELDS = [
    { key: "sampleType", label: "Material", type: "select", mode: "once", required: true,
      options: ["Whole blood", "Plasma", "Serum", "PBMC", "Leukapheresis", "Tissue biopsy"] },
    { key: "batchLot", label: "Batch / Lot number", type: "text", mode: "once", required: true, hint: "Format LOT-YYYY-NNNN" },
    { key: "site", label: "Collection site", type: "select", mode: "once", required: true, options: SITES.slice(0, 2).concat(SITES.slice(4)) },
    { key: "collectedAt", label: "Collection date and time", type: "datetime", mode: "once", required: true },
    { key: "volume", label: "Volume / quantity", type: "number", unit: "mL", mode: "each", required: true },
    { key: "storage", label: "Storage condition", type: "select", mode: "each", required: true, options: STORAGE.map(s => s.v) },
    { key: "temp", label: "Temperature reading", type: "number", unit: "°C", mode: "each", required: true },
    { key: "remarks", label: "Remarks / deviation", type: "textarea", mode: "each", required: false, hint: "Required when a reading is out of range" }
  ];

  const USERS = [
    { id: "U01", name: "Dr. Meera Deshpande", role: "admin", site: "Bhosari Central Laboratory, Pune" },
    { id: "U02", name: "Rohan Kulkarni", role: "admin", site: "Bhosari Central Laboratory, Pune" },
    { id: "U03", name: "Ananya Gokhale", role: "collector", site: "Hinjawadi Collection Centre, Pune" },
    { id: "U04", name: "Vikram Pawar", role: "collector", site: "Hinjawadi Collection Centre, Pune" },
    { id: "U05", name: "Priya Nair", role: "collector", site: "Kothrud Collection Centre, Pune" },
    { id: "U06", name: "Arjun Mehta", role: "collector", site: "Kothrud Collection Centre, Pune" },
    { id: "U07", name: "Dr. Kavya Joshi", role: "labtech", site: "Bhosari Central Laboratory, Pune" },
    { id: "U08", name: "Sandeep Bhide", role: "labtech", site: "Bhosari Central Laboratory, Pune" },
    { id: "U09", name: "Neha Gupta", role: "labtech", site: "Bhosari Central Laboratory, Pune" },
    { id: "U10", name: "Amit Kale", role: "labtech", site: "Bhosari Central Laboratory, Pune" },
    { id: "U11", name: "Lakshmi Menon", role: "labtech", site: "Bhosari Central Laboratory, Pune" },
    { id: "U12", name: "Dr. Sanjay Apte", role: "qa", site: "Bhosari Central Laboratory, Pune" },
    { id: "U13", name: "Ritu Sharma", role: "qa", site: "Bhosari Central Laboratory, Pune" },
    { id: "U14", name: "Thomas D'Souza", role: "qa", site: "Bhosari Central Laboratory, Pune" },
    { id: "U15", name: "Mahesh Shinde", role: "courier", site: "Chakan Cryo Store, Pune" },
    { id: "U16", name: "Deepak Jadhav", role: "courier", site: "Chakan Cryo Store, Pune" },
    { id: "U17", name: "Kiran Patil", role: "courier", site: "Chakan Cryo Store, Pune" },
    { id: "U18", name: "Dr. Anjali Bapat", role: "receiver", site: "Clinical Site, Mumbai" },
    { id: "U19", name: "Rahul Wagh", role: "receiver", site: "Clinical Site, Nashik" },
    { id: "U20", name: "Sunita Pillai", role: "receiver", site: "Clinical Site, Mumbai" }
  ];

  function storageRange(v) { return STORAGE.find(s => s.v === v) || null; }
  /* A frozen (or cryogenic) sample moved to a warmer condition: it is no longer held at the temperature it was frozen at. */
  function isWarming(from, to) { const a = storageRange(from), b = storageRange(to); return !!(a && b && a.max < 0 && b.min > a.max); }
  function tempInRange(storage, temp) {
    const r = storageRange(storage);
    if (!r || temp === null || temp === undefined || temp === "" || isNaN(Number(temp))) return true;
    return Number(temp) >= r.min && Number(temp) <= r.max;
  }

  /* ---------- Flags (computed from the record, never stored) ---------- */
  /* Every flag that QA can investigate carries a key. A signed INVESTIGATION entry naming that key resolves it;
     the record keeps both the flag's cause and the investigation. A broken seal (CHAIN) can never be resolved. */
  function flagsFor(sp, now) {
    const out = [];
    const ev = sp.events || [];
    const chain = verifyChain(ev);
    if (!chain.ok) out.push({ code: "CHAIN", sev: "critical", text: "Entry #" + chain.brokenAt + " no longer matches its seal" });
    const resolved = new Set(ev.filter(e => e.type === "INVESTIGATION").map(e => e.flagKey));
    const add = f => { if (!resolved.has(f.key)) out.push(f); };
    /* QA did not approve a correction, void or closure: open until investigated, even on a closed sample. */
    for (const e of ev) {
      if (e.type === "REVIEW" && e.outcome === "Not approved") {
        const t = ev.find(x => x.seq === e.reviewOf);
        add({ code: "REVIEW", sev: "critical", key: "REVIEW-" + e.reviewOf, step: e.step, at: e.at, text: "QA did not approve " + (t ? ({ CORRECTION: "the correction", VOID: "the void", CLOSE: "the closure" }[t.type] || "entry") : "entry") + " (entry #" + e.reviewOf + ")" });
      }
    }
    /* A voided or closed sample is finished: its time limit stops. Deviations already raised stay open until
       QC / QA investigates them; disposing of a sample never erases one. */
    const rejected = new Set(ev.filter(e => e.type === "REVIEW" && e.outcome === "Not approved").map(e => e.reviewOf));
    const finished = ev.some(e => (e.type === "VOID" || e.type === "CLOSE") && !rejected.has(e.seq));
    let prevTo = null, prevStorage = null;
    for (const e of ev) {
      if (e.type === "STEP" && e.values && e.values.storage && prevStorage && isWarming(prevStorage, e.values.storage)) {
        add({ code: "WARMED", sev: "critical", key: "WARMED-" + e.step, step: e.step, at: e.at, text: "Moved from " + prevStorage + " to " + e.values.storage + " at step " + e.step + " (" + STEPS[e.step - 1].name + ")" });
      }
      if (e.type === "STEP" && e.values && e.values.storage) prevStorage = e.values.storage;
      if (e.type === "STEP" && (e.received === false || (prevTo && e.from !== prevTo))) {
        add({ code: "CUSTODY", sev: "critical", key: "CUSTODY-" + e.step, step: e.step, at: e.at, text: "Step " + e.step + " (" + STEPS[e.step - 1].name + ") signed without receiving the sample from its holder" });
      }
      /* A signed "not received" report: the next person could not find the sample, so the step stays unsigned
         and the missing handover becomes a critical exception for QC / QA. */
      if (e.type === "MISSING") {
        add({ code: "CUSTODY", sev: "critical", key: "MISSING-" + e.seq, step: e.step, at: e.at, text: "Sample not received for step " + e.step + " (" + STEPS[e.step - 1].name + ")" });
      }
      if (e.type === "STEP" && e.values && e.values.temp !== undefined && !tempInRange(e.values.storage, e.values.temp)) {
        add({ code: "TEMP", sev: "warning", key: "TEMP-" + e.step, step: e.step, at: e.at, text: e.values.temp + " °C at step " + e.step + " (" + STEPS[e.step - 1].name + ")" });
      }
      if (e.type === "STEP") prevTo = e.to;
    }
    /* The time limit runs from the last signed step, not from later corrections or reviews. */
    const lastStep = ev.filter(e => e.type === "STEP").pop();
    if (!finished && sp.stage < 9 && lastStep) {
      const next = STEPS[sp.stage];
      const hrs = (now - Date.parse(lastStep.at)) / 3600000;
      if (next && hrs > next.slaHours) out.push({ code: "OVERDUE", sev: "warning", at: new Date(Date.parse(lastStep.at) + next.slaHours * 3600000).toISOString(), text: next.name + " overdue by " + Math.round(hrs - next.slaHours) + " h" });
    }
    return out;
  }

  /* ---------- Deterministic demo dataset ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateDemo(anchorMs) {
    const rnd = mulberry32(2026);
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const byRole = r => USERS.filter(u => u.role === r);
    const pad = (n, l) => String(n).padStart(l, "0");
    // how many steps each of the 100 IDs has completed (sum = 100)
    const plan = [].concat(
      Array(6).fill(1), Array(9).fill(2), Array(10).fill(3), Array(12).fill(4), Array(11).fill(5),
      Array(9).fill(6), Array(8).fill(7), Array(9).fill(8), Array(26).fill(9));
    for (let i = plan.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [plan[i], plan[j]] = [plan[j], plan[i]]; }

    const specimens = [];
    for (let i = 0; i < 100; i++) {
      const id = "COI-2026-" + pad(i + 1, 4);
      const stage = plan[i];
      pick(["Refrigerated", "Frozen −80 °C", "Frozen −80 °C", "Cryogenic LN₂", "Room temperature"]); /* drawn but unused: keeps the demo data stable */
      const sampleType = pick(DEFAULT_FIELDS.find(f => f.key === "sampleType").options);
      /* Long-term storage by material: cells in liquid nitrogen, plasma, serum and tissue at −80 °C, whole blood refrigerated. */
      const storage = { "Whole blood": "Refrigerated", "Plasma": "Frozen −80 °C", "Serum": "Frozen −80 °C", "PBMC": "Cryogenic LN₂", "Leukapheresis": "Cryogenic LN₂", "Tissue biopsy": "Frozen −80 °C" }[sampleType] || "Frozen −80 °C";
      const r = storageRange(storage);
      const container = sampleType === "Leukapheresis" ? "Blood bag 300 mL" : sampleType === "Tissue biopsy" ? "Sterile container 50 mL" : pick(["EDTA tube 10 mL", "Heparin tube 6 mL"]);
      const collStorage = sampleType === "Leukapheresis" || sampleType === "Tissue biopsy" ? "Refrigerated" : "Room temperature";
      const site = pick(["Hinjawadi Collection Centre, Pune", "Kothrud Collection Centre, Pune"]);
      const collector = pick(byRole("collector").filter(u => u.site === site));
      const lab = pick(byRole("labtech"));
      const courier = pick(byRole("courier"));
      const receiver = pick(byRole("receiver"));
      const qa = pick(byRole("qa"));
      const performer = [null, collector, collector, lab, lab, lab, courier, courier, receiver, qa];
      const locationFor = [null, site, site, "Bhosari Central Laboratory, Pune", "Bhosari Central Laboratory, Pune",
        "Bhosari Central Laboratory, Pune", "Chakan Cryo Store, Pune", receiver.site, receiver.site, "Bhosari Central Laboratory, Pune"];

      // timeline: walk backwards from "recent" so in-progress items are mostly within SLA
      const gaps = [];
      for (let s = 1; s <= stage; s++) gaps.push((0.15 + rnd() * 0.55) * STEPS[s - 1].slaHours);
      const sinceLast = stage < 9 ? rnd() * 0.3 * STEPS[stage].slaHours : 24 + rnd() * 200;
      let t = anchorMs - sinceLast * 3600000;
      const times = [];
      for (let s = stage; s >= 1; s--) { times[s] = t; t -= gaps[s - 1] * 3600000; }

      const volume0 = sampleType === "Leukapheresis" ? 250 : sampleType === "Tissue biopsy" ? 1.5 : container.startsWith("Heparin") ? 5.5 : 8.5;
      let volume = volume0;
      const events = [];
      let custodian = null;
      for (let s = 1; s <= stage; s++) {
        const step = STEPS[s - 1];
        const values = {};
        if (s === 1) values.sampleType = sampleType;
        if (s === 2) {
          Object.assign(values, { site, collectedAt: new Date(times[2] - 20 * 60000).toISOString() });
        }
        if (s === 3) { rnd(); values.batchLot = "LOT-2026-" + pad(1000 + 7 * i, 4); }
        if (step.fields.includes("volume")) {
          if (s === 4 || s === 5) volume = Math.round(volume * (0.82 + rnd() * 0.1) * 10) / 10;
          if (s === 8) volume = Math.round(volume * 0.1 * 10) / 10;
          values.volume = volume;
        }
        if (step.fields.includes("storage")) {
          const st = s === 2 ? collStorage : storage, rr = storageRange(st);
          values.storage = st;
          values.temp = Math.round((rr.min + (rr.max - rr.min) * (0.2 + rnd() * 0.6)) * 10) / 10;
        }
        const ev = {
          type: "STEP", step: s, stepName: step.name, at: new Date(times[s]).toISOString(),
          by: performer[s].id, from: custodian || performer[s].id, to: s === 9 ? (custodian || performer[s].id) : s === 8 ? "team:receiver" : "team:" + STEPS[s].role,
          location: locationFor[s], meaning: step.meaning, values, remarks: "", reason: "", account: null
        };
        events.push(sealEvent(events, ev));
        custodian = ev.to;
      }
      specimens.push({ id, stage, custodian, createdAt: events[0].at, updatedAt: events[events.length - 1].at, events });
    }

    const used = new Set();
    const take = st => { const sp = specimens.find(x => !used.has(x) && x.stage === st); used.add(sp); return sp; };
    function reseal(sp, fn) {
      const raw = sp.events.map(e => { const c = JSON.parse(JSON.stringify(e)); delete c.hash; delete c.prevHash; delete c.seq; fn(c); return c; });
      const out = [];
      raw.forEach(e => out.push(sealEvent(out, e)));
      sp.events = out;
      sp.createdAt = out[0].at; sp.updatedAt = out[out.length - 1].at;
    }
    // Scenario 1: temperature excursion during transport (a -80 °C item read at -52.4 °C)
    reseal(take(7), ev => {
      if (ev.values.storage && ev.step >= 3) { ev.values.storage = "Frozen −80 °C"; ev.values.temp = [-79.2, -78.1, -77.4, -78.8, -79.6, -78.3, -77.9][ev.step % 7]; }
      if (ev.step === 6) { ev.values.temp = -52.4; ev.remarks = "Dry-ice top-up delayed 3 h at transit hub. Deviation DEV-2026-0118 raised."; }
    });
    // Scenario 2: custody gap. The Lab Technicians signed step 5 and handed the sample to the Couriers, but the
    // courier who came to collect it for step 6 could not find it and signed a "not received" report instead.
    {
      const sp = take(6), s6 = sp.events.find(e => e.step === 6);
      sp.events = sp.events.filter(e => e.type === "STEP" && e.step <= 5);
      reseal(sp, ev => { if (ev.step === 5) ev.by = "U10"; });
      const s5 = sp.events[sp.events.length - 1];
      sp.events.push(sealEvent(sp.events, {
        type: "MISSING", step: 6, stepName: STEPS[5].name, at: s6.at, by: s6.by, from: s5.by, to: s5.to,
        location: s5.location, meaning: "Not received reported by", values: {}, remarks: "",
        reason: "Not in the dispatch fridge or on the hand-over shelf at Bhosari Central Laboratory. The Lab Technicians say it was handed over but cannot find it.", account: null
      }));
      sp.stage = 5; sp.custodian = s5.to; sp.updatedAt = s6.at;
    }
    // Scenario 3: audited correction of a locked field (lot number typo)
    const sc = take(5);
    const wrongLot = sc.events.find(e => e.step === 3).values.batchLot;
    const rightLot = wrongLot.replace(/\d$/, d => String((Number(d) + 1) % 10));
    const lastAt = Date.parse(sc.events[sc.events.length - 1].at);
    sc.events.push(sealEvent(sc.events, {
      type: "CORRECTION", step: 3, stepName: "Labeling", at: new Date(Math.min(lastAt + 40 * 60000, anchorMs - 60000)).toISOString(),
      by: "U12", from: sc.custodian, to: sc.custodian, location: "Bhosari Central Laboratory, Pune",
      meaning: "Corrected by", values: { batchLot: rightLot }, old: { batchLot: wrongLot },
      remarks: "", reason: "Transcription error in last digit of lot number at labeling. Verified against batch record.", account: null
    }));
    sc.updatedAt = sc.events[sc.events.length - 1].at;
    // Scenario 4: two shipments in transit past their 24 h delivery window
    [take(6), take(6)].forEach(sp => {
      const shift = 52 * 3600000 - (anchorMs - Date.parse(sp.events[sp.events.length - 1].at));
      reseal(sp, ev => {
        ev.at = new Date(Date.parse(ev.at) - shift).toISOString();
        if (ev.values.collectedAt) ev.values.collectedAt = new Date(Date.parse(ev.values.collectedAt) - shift).toISOString();
      });
    });
    return specimens.map(finalize);
  }

  /* Derive the current snapshot (identity, condition, custodian) from the event chain. */
  function finalize(sp) {
    const identity = {}, condition = {};
    let stage = 0, custodian = null, location = null;
    /* A correction changes the record only after a different QC / QA reviewer approves it (four-eyes). */
    const approved = new Set(sp.events.filter(e => e.type === "REVIEW" && e.outcome === "Approved").map(e => e.reviewOf));
    for (const e of sp.events) {
      if (e.type === "CORRECTION" && !approved.has(e.seq)) continue;
      for (const [k, v] of Object.entries(e.values || {})) {
        const f = DEFAULT_FIELDS.find(x => x.key === k);
        if (f && f.mode === "once") identity[k] = v; else condition[k] = v;
      }
      if (e.type === "STEP") { stage = e.step; custodian = e.to; location = e.location; }
    }
    const rejected = new Set(sp.events.filter(e => e.type === "REVIEW" && e.outcome === "Not approved").map(e => e.reviewOf));
    const v = sp.events.find(e => e.type === "VOID" && !rejected.has(e.seq)), cl = sp.events.find(e => e.type === "CLOSE" && !rejected.has(e.seq));
    return Object.assign({}, sp, { stage, custodian, location, identity, condition,
      voided: v ? { at: v.at, by: v.by, reason: v.reason } : null,
      closed: cl ? { at: cl.at, by: cl.by, reason: cl.reason, code: cl.closeCode } : null,
      status: v ? "Voided" : cl ? "Closed" : stage === 9 ? "Released" : "In process" });
  }

  const api = { sha256, canonical, hashEvent, sealEvent, verifyChain, ROLES, STEPS, SITES, STORAGE,
    DEFAULT_FIELDS, USERS, storageRange, tempInRange, isWarming, flagsFor, generateDemo, finalize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ILS = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
