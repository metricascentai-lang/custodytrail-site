/* CustodyTrail — part B: sample record, scan, audit, labels, configuration, forms, boot. */
"use strict";

/* ---------- label ---------- */
function qrSvg(text) {
  const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += "M" + c + " " + r + "h1v1h-1z";
  return '<svg viewBox="-1 -1 ' + (n + 2) + ' ' + (n + 2) + '" shape-rendering="crispEdges" role="img" aria-label="QR code ' + esc(text) + '"><rect x="-1" y="-1" width="' + (n + 2) + '" height="' + (n + 2) + '" fill="#FFFFFF"/><path d="' + d + '" fill="#013C34"/></svg>';
}
function labelCard(sp) {
  const id = sp.identity || {};
  return '<div class="lab"><div class="qr">' + qrSvg(sp.id) + '</div><div class="org"><span>Biospecimen</span><span>' + esc(id.sampleType ? id.sampleType.toUpperCase() : "") + '</span></div>' +
    '<div style="min-width:0"><div class="lid">' + esc(sp.id) + '</div><div class="lm"><span title="' + esc(id.batchLot || "") + '">' + esc(id.batchLot || "LOT pending") + '</span><span>' + (id.collectedAt ? "COLL " + esc(fmtShort(id.collectedAt)) + " IST" : "COLL pending") + '</span></div></div>' +
    '<div class="bc"><svg data-barcode="' + esc(sp.id) + '"></svg></div><div class="hr">' + esc(sp.id.replace(/-/g, " ")) + '</div></div>';
}
function drawBarcodes(scope) {
  if (!window.JsBarcode) return;
  $$("svg[data-barcode]", scope).forEach(el => { try { JsBarcode(el, el.getAttribute("data-barcode"), { format: "CODE128", displayValue: false, height: 40, margin: 0, width: 1.4, background: "#FFFFFF", lineColor: "#013C34" }); el.removeAttribute("width"); el.removeAttribute("height"); el.setAttribute("preserveAspectRatio", "none"); } catch (e) {} });
}

/* ---------- sample record ---------- */
function detailView(sp) {
  const id = sp.identity || {}, c = sp.condition || {}, n = nextStep(sp), fl = flags(sp), chain = verifyChain(sp.events), vd = voidOf(sp), cl = closeOf(sp), cz = vd || cl;
  const stepEv = {}; sp.events.forEach(e => { if (e.type === "STEP") stepEv[e.step] = e; });
  const gapStep = gapStepOf(sp);
  const r = storageRange(c.storage);
  const idRows = ["sampleType", "batchLot", "site", "collectedAt"].map(k => {
    const f = fieldDef(k), v = id[k], cs = sp.events.filter(e => e.type === "CORRECTION" && e.values[k] !== undefined), corrected = cs.some(e => { const r = reviewOfEntry(sp, e.seq); return r && r.outcome === "Approved"; }), pendingC = cs.some(e => !reviewOfEntry(sp, e.seq));
    const shown = !v ? '<span class="faint">Captured at step ' + stepOfField(k).n + '</span>' : k === "sampleType" ? stype(v) : '<span class="' + (k === "batchLot" ? "mono" : "") + '">' + esc(k === "collectedAt" ? fmtDT(v) : k === "site" ? siteShort(v) : v) + '</span>';
    return '<div class="prop"><span class="pk">' + ic(IDICON[k] || "info") + '<span>' + esc(f.label) + '</span></span><span class="v">' + shown + (corrected ? ' <span class="badge b-jade" style="height:19px;font-size:11px">Corrected</span>' : '') + (pendingC ? ' <span class="badge b-amber" style="height:19px;font-size:11px" title="A correction awaits QA review. The value shown stays in effect until it is approved.">Correction pending</span>' : '') + '</span><span class="lk" title="' + (v ? "Locked after capture" : "") + '">' + (v ? ic("lock") : "") + '</span></div>';
  }).join("");
  let chip = "", gauge = '<div class="cb muted">No reading yet. Temperature is recorded from step 2.</div>';
  if (r && c.temp !== undefined) {
    const lo = r.min - (r.max - r.min) * .6, hi = r.max + (r.max - r.min) * .6, pos = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
    chip = tempInRange(c.storage, c.temp) ? '<span class="tchip ok">' + ic("check") + 'Within range</span>' : '<span class="tchip bad">' + ic("alert") + 'Out of range</span>';
    gauge = '<div class="gauge"><div class="top2"><span class="rd">' + esc(c.temp) + '<small>°C</small></span><span class="rng"><span>Allowed range</span><b>' + r.min + ' to ' + r.max + ' °C</b></span></div><div class="scale"><div class="band" style="left:' + pos(r.min) + '%;right:' + (100 - pos(r.max)) + '%"></div><div class="mk" style="left:' + pos(Number(c.temp)) + '%"></div></div><div class="ends"><span>' + ic(/room|ambient/i.test(c.storage) ? "therm" : "snow") + esc(c.storage) + '</span></div></div>';
  }
  const lastE = sp.events[sp.events.length - 1];
  const advice = { CUSTODY: "Release is blocked until QC / QA records an investigation.", TEMP: "QC / QA assesses product impact under the deviation procedure. Release waits for the investigation.", OVERDUE: (() => { if (!nextStep(sp)) return ""; const nx = nextStep(sp), who = nx ? TEAM_LABEL[nx.role] + (nx.n === 2 || nx.n === 8 ? " at " + (nx.n === 2 ? stepLoc(sp, 1) : stepLoc(sp, 7)) : "") : uname(sp.custodian); return nx && !fullAccess() && needsMe(sp) ? "It is waiting at your team's step: record step " + nx.n + " (" + nx.name + ") now." : fullAccess() ? "Follow up with the " + who + "." : "Step " + nx.n + " is due from the " + who + ". No action is needed from you; QC / QA follows it up."; })(), CHAIN: "Treat the record as compromised and escalate to QA.", REVIEW: "Release is blocked until QC / QA records an investigation.", WARMED: "Release is blocked until QC / QA assesses product impact and records an investigation." };
  return '<div style="display:grid;gap:14px"><a class="back" href="#registry">' + ic("arrow") + 'Sample registry</a>' +
    '<div class="ph" style="align-items:flex-start"><div class="t"><div class="idhead"><h1>' + esc(sp.id) + '</h1><button class="btn ghost sm" data-copy="' + esc(sp.id) + '" title="Copy ID" aria-label="Copy ID">' + ic("copy") + '</button>' + statusBadge(sp) + '</div>' +
    '<div class="metaline"><span>' + stype(id.sampleType) + '</span><span>' + ic("clock") + 'Registered ' + esc(fmtDate(sp.createdAt)) + (stepLoc(sp, 1) ? ' at ' + esc(siteShort(stepLoc(sp, 1))) : '') + '</span><span>' + ic("pin") + 'Now at ' + esc(sp.location || "—") + '</span></div></div>' +
    '<div class="acts">' + (canClose(sp) ? '<button class="btn" data-act="close" data-id="' + sp.id + '" title="Record that the sample was used up, destroyed or lost. Nothing is deleted.">' + ic("archive") + 'Close sample</button>' : '') + (canVoid() && isActive(sp) && sp.stage < 8 ? '<button class="btn danger" data-act="void" data-id="' + sp.id + '" title="Close a sample registered in error. Nothing is deleted.">' + ic("ban") + 'Void sample</button>' : '') + (canCorrect() && !cz && sp.stage < 9 && Object.keys(id).length ? '<button class="btn" data-act="correct" data-id="' + sp.id + '">' + ic("pen") + 'Correct field</button>' : '') + (n && canDo(sp, n) ? '<button class="btn pri" data-act="step" data-id="' + sp.id + '">' + ic("pen") + 'Record step ' + n.n + ': ' + esc(n.name) + '</button>' : '') + '</div></div></div>' +
    (vd ? '<div class="alert void">' + ic("ban") + '<span><b>Voided.</b> ' + esc(vd.reason) + ' Voided ' + esc(fmtDT(vd.at)) + ' by ' + esc(uname(vd.by)) + ' (' + esc(urole(vd.by)) + '). No further steps can be recorded. Every signed entry stays in the audit trail.</span></div>' : '') +
    (cl ? '<div class="alert void' + (closeLabel(cl) === "Lost" ? " lost" : "") + '">' + ic("archive") + '<span><b>Closed' + (closeLabel(cl) !== "Closed" ? ' · ' + esc(closeLabel(cl)) : '') + '.</b> ' + esc(closeReasonText(cl)) + closeExtras(cl) + ' Recorded ' + esc(fmtDT(cl.at)) + ' by ' + esc(uname(cl.by)) + ' (' + esc(urole(cl.by)) + ').</span></div>' : '') +
    fl.map(f => '<div class="alert ' + (f.sev === "critical" ? "crit" : "warn") + ' withact">' + ic("alert") + '<span><b>' + esc(FLAGNAME[f.code]) + '.</b> ' + esc(f.text) + '. ' + advice[f.code] + '</span>' + (canInvestigate(f, sp) ? '<button class="btn sm" data-act="investigate" data-id="' + esc(sp.id) + '" data-key="' + esc(f.key) + '">' + ic("search") + 'Investigate</button>' : '') + '</div>').join("") + reviewBanner(sp) +
    '<section class="card trackcard' + (cz ? ' void' : '') + '"><div class="ch tkh"><span class="hi">' + ic("link") + '</span><h2>Chain of custody</h2><span class="sub">Complete sample journey from collection to report release</span><div class="r">' + trackChip(sp, fl, n) + '</div></div><div class="track">' + STEPS.map(s => { const e = stepEv[s.n]; const cls = gapStep === s.n ? "x" : e ? "d" : n && n.n === s.n ? "cur" : ""; return '<div class="tk ' + cls + '"><span class="o">' + (cls === "d" ? ic("check") : cls === "x" ? ic("alert") : s.n) + '</span><span class="nm">' + esc(s.name).replace(" / ", '<span class="slash">&nbsp;/</span><br>') + '</span><span class="tm">' + (e ? fmtShort(e.at) : cls === "cur" ? "Next · " + esc(ROLES[s.role].short) : esc(ROLES[s.role].short)) + '</span></div>'; }).join("") + '</div>' +
    (n ? '<div class="foot nextband' + (canDo(sp, n) ? ' can' : '') + '"><span class="nb-i">' + ic(canDo(sp, n) ? "arrow" : "lock") + '</span><span class="nb-t"><b>Next: step ' + n.n + ' · ' + esc(n.name) + '</b><span>' + (canDo(sp, n) ? 'You can record it now' + (n.n !== 9 && sp.custodian && !holds(sp, S.me) ? ', after receiving the sample from ' + (isTeam(sp.custodian) ? 'the ' : '') + esc(uname(sp.custodian)) : '') + '.' : !S.canWrite ? 'You have read-only access to this workspace.' : (canStep(n) && !siteOk(sp, n) ? 'Recorded by the ' + esc(TEAM_LABEL[n.role]) + ' at ' + esc(n.n === 2 ? stepLoc(sp, 1) : stepLoc(sp, 7)) + '. You work at ' + esc(S.me.site) + '.' : 'Recorded by ' + esc(TEAM_LABEL[n.role]) + '. You are signed in as ' + esc(ROLES[S.me.role].label) + '.')) + '</span></span><span class="nb-r">' + slaCell(sp) + (canDo(sp, n) ? '<button class="btn pri" data-act="step" data-id="' + sp.id + '">' + ic("pen") + 'Record step ' + n.n + '</button>' : '') + '</span></div>' : cl ? '<div class="foot voided">' + ic("archive") + '<span><b>Closed after step ' + sp.stage + (closeLabel(cl) !== "Closed" ? ' · ' + esc(closeLabel(cl)) : '') + '.</b> The chain is finished. No further steps can be recorded.</span></div>' : vd ? '<div class="foot voided">' + ic("ban") + '<span><b>Voided after step ' + sp.stage + '.</b> The chain is closed. Register the correct sample under a new COI ID.</span></div>' : !n ? '<div class="foot done">' + ic("check") + '<span><b>All 9 steps complete.</b> Report released ' + esc(fmtDT(stepEv[9] && stepEv[9].at)) + ' by ' + esc(uname(stepEv[9] && stepEv[9].by)) + '.</span></div>' : '') + '</section>' +
    '<div class="dgrid"><section class="card logcard"><div class="ch tkh"><span class="hi">' + ic("link") + '</span><h2>Custody log</h2><span class="seq lgn" title="Signed entries">' + sp.events.length + '</span><div class="r"><a class="btn" href="#rep-' + esc(sp.id) + '" title="Chain of identity and custody report for this sample: print it or save it as PDF">' + ic("file") + 'Custody report</a><button class="btn sealbtn" data-act="verify" data-id="' + sp.id + '" title="Recalculates the SHA-256 seal of every signed entry to prove nothing was changed after signing (21 CFR 11.10(e))">' + ic("shield") + 'Verify record</button></div></div><div class="tl">' +
    sp.events.slice().reverse().map(e => timelineEntry(e, sp.events, sp)).join("") + '</div></section>' +
    '<div class="aside"><section class="card"><div class="ch tkh ach"><span class="hi">' + ic("therm") + '</span><h2>' + (cz ? 'Condition at closure' : 'Current condition') + '</h2><div class="r">' + (cz ? '' : chip) + '</div></div>' + gauge +
    '<div class="props cond"><div class="prop"><span class="pk">' + ic("user") + '<span>Custodian</span></span><span class="v">' + (!n && !cz ? '<span class="faint">None · report released</span>' : person(sp.custodian, urole(sp.custodian, sp))) + '</span><span></span></div><div class="prop"><span class="pk">' + ic("pin") + '<span>Location</span></span><span class="v">' + esc(sp.location || "—") + '</span><span></span></div><div class="prop"><span class="pk">' + ic("flask") + '<span>Volume</span></span><span class="v num">' + (c.volume !== undefined ? esc(c.volume) + " mL" : "—") + '</span><span></span></div><div class="prop"><span class="pk">' + ic("cal") + '<span>Next step due</span></span><span class="v">' + slaCell(sp) + '</span><span></span></div></div></section>' +
    '<section class="card"><div class="ch tkh ach idh"><span class="hi">' + ic("idcard") + '</span><h2>Identity</h2><span class="sub">Locked after capture</span></div><div class="props">' + idRows + '</div></section>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("tag") + '</span><h2>Label</h2><span class="sub">QR + Code 128</span>' + (cz ? '' : '<div class="r"><button class="btn sm" data-act="printone" data-id="' + esc(sp.id) + '">' + ic("printer") + 'Print</button></div>') + '</div><div class="labwrap">' + labelCard(sp) + '</div></section>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("shield") + '</span><h2>Record integrity</h2></div><div class="integrity"><div class="row' + (chain.ok ? "" : " bad") + '"><span class="shieldbox ' + (chain.ok ? "" : "bad") + '">' + ic("shield") + '</span><div><b>' + (chain.ok ? "All " + sp.events.length + " seals verified" : "Seal broken at entry #" + chain.brokenAt) + '</b><div class="muted" style="font-size:12px">Recomputed in your browser just now</div></div></div><div class="lseal"><div class="lsl">Latest seal (SHA-256)</div><div class="codebox"><code>' + esc(lastE.hash) + '</code><button class="iconbtn" data-copy="' + esc(lastE.hash) + '" title="Copy seal" aria-label="Copy latest seal">' + ic("copy") + '</button></div></div></div></section></div></div>';
}
function trackChip(sp, fl, n) {
  const crit = fl.find(f => f.sev === "critical");
  if (crit) return '<span class="tchip bad">' + ic("alert") + esc(FLAGNAME[crit.code]) + '</span>';
  if (fl.length) return '<span class="tchip warn">' + ic("alert") + esc(FLAGNAME[fl[0].code]) + '</span>';
  const cz = closureOf(sp);
  if (cz) return '<span class="tchip void">' + ic(cz.type === "VOID" ? "ban" : "archive") + esc(closeLabel(cz)) + ' after step ' + sp.stage + '</span>';
  if (!n) return '<span class="tchip ok">' + ic("check") + 'Report released</span>';
  return '<span class="tchip">' + (sp.stage || 0) + ' of 9 steps complete</span>';
}
const FICON = { storage: "snow", temp: "therm", volume: "flask", batchLot: "tag", sampleType: "vial", site: "pin", collectedAt: "clock" };
const IDICON = { sampleType: "drop", batchLot: "layers", site: "pin", collectedAt: "cal" };
/* Reason without its leading kind, so the banner does not read "Closed · Destroyed. Destroyed: ..." */
function closeReasonText(e) { const k = closeLabel(e), r = String(e.reason || ""); if (!r.toLowerCase().startsWith(k.toLowerCase())) return r; const t = r.slice(k.length).replace(/^[:\s]+/, ""); return t.charAt(0).toUpperCase() + t.slice(1); }
function closeExtras(e) {
  return (e.values && e.values.volume !== undefined ? ' Volume at closure ' + esc(e.values.volume) + ' mL.' : '') + (e.disposal ? ' Disposal: ' + esc(e.disposal) + '.' : '') + (e.deviation ? ' Deviation ' + esc(e.deviation) + '.' : '') + (e.witness ? ' Witnessed by ' + esc(uname(e.witness)) + '.' : '');
}
function timelineEntry(e, all, sp) {
  if (e.type === "INVESTIGATION" || e.type === "REVIEW") return qaEntry(e, all);
  if (e.type === "CLOSE") { const dv = (icon, label, val, mono) => '<div class="dv"><span class="dic">' + ic(icon) + '</span><span class="dt"><span>' + esc(label) + '</span><b' + (mono ? ' class="mono"' : '') + '>' + esc(val) + '</b></span></div>';
    const data = (e.values && e.values.volume !== undefined ? dv("flask", "Volume at closure", e.values.volume + " mL") : '') + (e.disposal ? dv("archive", "Disposal", e.disposal) : '') + (e.deviation ? dv("alert", "Deviation", e.deviation, true) : '') + (e.witness ? dv("user", "Witnessed by", uname(e.witness)) : '');
    return '<div class="te void"><span class="o">' + ic("archive") + '</span><div class="tcard"><div class="hd"><h3>Sample closed' + (closeLabel(e) !== "Closed" ? ' · ' + esc(closeLabel(e)) : '') + '</h3><span class="seq">#' + e.seq + '</span>' + reviewChip(e, sp) + ' <time datetime="' + esc(e.at) + '">' + ic("cal") + esc(fmtDT(e.at)) + '</time></div>' +
    '<div class="by">' + av(e.by, "sm") + '<span>' + esc(meaningOf(e)) + ' <b>' + esc(uname(e.by)) + '</b> · ' + esc(urole(e.by)) + '</span></div>' +
    '<div class="hand">' + av(e.to, "sm") + '<span>Last held by ' + esc(uname(e.to)) + '</span><span class="loc" title="' + esc(e.location) + '">' + ic("pin") + '<span>' + esc(e.location) + '</span></span></div>' +
    (data ? '<div class="data fx">' + data + '</div>' : '') +
    '<div class="rem">' + ic("info") + '<span><b>Reason</b>' + esc(e.reason) + '</span></div>' +
    '<div class="sig"><span class="ok"><i class="okc">' + ic("check") + '</i>E-signature verified</span><span class="hs">' + ic("link") + '<span class="seal mono" title="' + esc(e.hash) + '">' + esc(e.hash.slice(0, 20)) + '…</span></span></div></div></div>'; }
  if (e.type === "VOID") return '<div class="te void"><span class="o">' + ic("ban") + '</span><div class="tcard"><div class="hd"><h3>Sample voided</h3><span class="seq">#' + e.seq + '</span>' + reviewChip(e, sp) + ' <time datetime="' + esc(e.at) + '">' + ic("cal") + esc(fmtDT(e.at)) + '</time></div>' +
    '<div class="by">' + av(e.by, "sm") + '<span>' + esc(meaningOf(e)) + ' <b>' + esc(uname(e.by)) + '</b> · ' + esc(urole(e.by)) + '</span></div>' +
    '<div class="rem">' + ic("info") + '<span><b>Reason</b>' + esc(e.reason) + '</span></div>' +
    '<div class="sig"><span class="ok"><i class="okc">' + ic("check") + '</i>E-signature verified</span><span class="hs">' + ic("link") + '<span class="seal mono" title="' + esc(e.hash) + '">' + esc(e.hash.slice(0, 20)) + '…</span></span></div></div></div>';
  if (e.type === "MISSING") return '<div class="te gap"><span class="o">' + ic("alert") + '</span><div class="tcard"><div class="hd"><h3>Step ' + e.step + ' · ' + esc(e.stepName) + '</h3><span class="seq">#' + e.seq + '</span><span class="badge b-rose">Not received</span> <time datetime="' + esc(e.at) + '">' + ic("cal") + esc(fmtDT(e.at)) + '</time></div>' +
    '<div class="by">' + av(e.by, "sm") + '<span>' + esc(meaningOf(e)) + ' <b>' + esc(uname(e.by)) + '</b> · ' + esc(urole(e.by)) + '</span></div>' +
    '<div class="hand">' + av(e.from, "sm") + '<span>Expected from ' + esc(uname(e.from)) + '</span><span class="loc" title="' + esc(e.location) + '">' + ic("pin") + '<span>' + esc(e.location) + '</span></span></div>' +
    '<div class="rem dev">' + ic("alert") + '<span><b>What was checked</b>' + esc(e.reason) + '</span></div>' +
    '<div class="sig"><span class="ok"><i class="okc">' + ic("check") + '</i>E-signature verified</span><span class="hs">' + ic("link") + '<span class="seal mono" title="' + esc(e.hash) + '">' + esc(e.hash.slice(0, 20)) + '…</span></span></div></div></div>';
  const corr = e.type === "CORRECTION";
  const idx = all.indexOf(e); const prev = all.slice(0, idx).filter(x => x.type === "STEP").pop();
  const gap = isGap(e, prev);
  const data = Object.entries(e.values || {}).map(([k, v]) => { const f = fieldDef(k); const bad = (k === "temp" && !tempInRange(e.values.storage, v)) || (k === "storage" && e.storageFrom && isWarming(e.storageFrom, v)); const shown = k === "collectedAt" ? fmtDT(v) : k === "volume" ? v + " mL" : k === "temp" ? v + " °C" : k === "site" ? siteShort(v) : v; return '<div class="dv' + (bad ? " bad" : "") + '"><span class="dic">' + ic(FICON[k] || "info") + '</span><span class="dt"><span>' + esc(f ? f.label : k) + '</span><b class="' + (k === "batchLot" ? "mono" : "") + '">' + esc(shown) + '</b></span></div>'; }).join("");
  return '<div class="te ' + (corr ? "corr" : gap ? "gap" : "") + '"><span class="o">' + (corr ? ic("pen") : gap ? ic("alert") : e.step) + '</span><div class="tcard">' +
    '<div class="hd"><h3>' + (corr ? "Audited correction" : "Step " + e.step + " · " + esc(e.stepName)) + '</h3><span class="seq">#' + e.seq + '</span>' + (gap ? '<span class="badge b-rose">' + (e.received === false ? 'Not received from ' + esc(uname(e.from)) : 'Custody gap') + '</span>' : '') + lateBadge(e, all) + (corr ? reviewChip(e, sp) : '') + '<time datetime="' + esc(e.at) + '">' + ic("cal") + esc(fmtDT(e.at)) + '</time></div>' +
    '<div class="by">' + av(e.by, "sm") + '<span>' + esc(meaningOf(e)) + ' <b>' + esc(uname(e.by)) + '</b> · ' + esc(urole(e.by)) + '</span></div>' +
    (corr ? '<div class="data"><div><span>Field</span><b>' + esc(fieldDef(Object.keys(e.values)[0]).label) + '</b></div><div><span>Original value</span><b class="mono" style="text-decoration:line-through;color:var(--muted)">' + esc(idShown(Object.keys(e.values)[0], Object.values(e.old || {})[0])) + '</b></div><div><span>' + (() => { const rv = reviewOfEntry(sp, e.seq); return !rv ? "Proposed value" : rv.outcome === "Approved" ? "Corrected value" : "Rejected value"; })() + '</span><b class="mono">' + esc(idShown(Object.keys(e.values)[0], Object.values(e.values)[0])) + '</b></div></div><div class="rem">' + ic("info") + '<span><b>Reason:</b> ' + esc(e.reason) + '</span></div>'
      : e.step === 9 ? '<div class="hand">' + av(e.by, "sm") + '<span>Report released</span><span class="loc" title="' + esc(e.location) + '">' + ic("pin") + '<span>' + esc(e.location) + '</span></span></div>' + (data ? '<div class="data fx">' + data + '</div>' : '')
      : '<div class="hand">' + av(handFrom(e), "sm") + '<span>' + esc(uname(handFrom(e))) + '</span><span class="arrow">' + ic("arrow") + '</span>' + av(e.to, "sm") + '<span>' + esc(uname(e.to)) + '</span><span class="loc" title="' + esc(e.location) + '">' + ic("pin") + '<span>' + esc(e.location) + '</span></span></div>' + (data ? '<div class="data fx">' + data + '</div>' : '')) +
    (e.volumeFrom !== undefined ? '<div class="rem">' + ic("flask") + '<span><b>Volume raised from ' + esc(e.volumeFrom) + ' mL</b>' + esc(e.volumeReason || "") + '</span></div>' : '') +
    (e.storageFrom ? (() => { const w = isWarming(e.storageFrom, e.values && e.values.storage); return '<div class="rem' + (w ? " dev" : "") + '">' + ic(w ? "snow" : "info") + '<span><b>Storage changed from ' + esc(e.storageFrom) + '</b>' + esc(e.storageReason || "") + '</span></div>'; })() : '') +
    (e.remarks ? (() => { const dev = e.values && e.values.temp !== undefined && e.values.temp !== "" && !tempInRange(e.values.storage, e.values.temp);
      return '<div class="rem' + (dev ? " dev" : "") + '">' + ic(dev ? "alert" : "info") + '<span><b>' + (dev ? "Deviation remark" : "Remarks") + '</b>' + esc(e.remarks) + '</span></div>'; })() : '') +
    '<div class="sig"><span class="ok"><i class="okc">' + ic("check") + '</i>E-signature verified</span><span class="hs">' + ic("link") + '<span class="seal mono" title="' + esc(e.hash) + '">' + esc(e.hash.slice(0, 20)) + '…</span></span></div></div></div>';
}

/* ---------- scan ---------- */
function scanView() {
  const way = S.scanWay || "scanner";
  const last = S.scans.find(x => x.ok), demo = last ? S.specimens.get(last.id) : list()[0];
  const wayCard = (k, icon, t, p) => '<button type="button" class="way' + (way === k ? " on" : "") + '" data-act="way" data-way="' + k + '" aria-pressed="' + (way === k) + '"><span class="wi">' + ic(icon) + '</span><span class="wt"><b>' + esc(t) + '</b><span>' + esc(p) + '</span></span><span class="wc">' + ic("check") + '</span></button>';
  return '<div class="phx"><span class="hi">' + ic("scan") + '</span><div class="t"><h1>Scan & receive</h1><p class="sub">Scan a label to open its record and sign the next step.</p></div></div>' +
    '<section class="card scanpad"><div class="l">' +
    '<div class="vf" aria-hidden="true"><span class="tube t1"></span><span class="tube t2"></span><div class="vf-frame"><i></i><i></i><i></i><i></i><div class="vf-lab" id="vf-lab">' + (demo ? labelCard(demo) : '') + '</div><span class="vf-line"></span></div></div>' +
    '<label class="eyebrow sflab" for="bigscan">COI ID</label>' +
    '<div class="scanfield" id="scanfield"><span class="sf-ic">' + ic("barcode") + '</span><input id="bigscan" placeholder="COI-2026-0001" autocomplete="off" spellcheck="false" aria-label="COI ID" aria-describedby="scanmsg"><span class="sf-ok" title="Registered sample">' + ic("check") + '</span></div>' +
    '<div class="sacts"><button class="btn pri" data-act="find">' + ic("arrow") + 'Open record</button><label class="btn" for="camfile">' + ic("camera") + 'Upload label image</label><input type="file" id="camfile" accept="image/png,image/jpeg,image/webp" hidden></div><div id="scanmsg"></div></div>' +
    '<div class="r2"><span class="eyebrow">Three ways to capture an ID</span>' +
    wayCard("scanner", "barcode", "Handheld scanner (recommended)", "USB or Bluetooth 2D scanner reads both the QR code and the Code 128 barcode. Click the box, scan, and the record opens.") +
    wayCard("manual", "keyb", "Manual entry", "Type the full ID, or a short form such as 42 or 2026-0042, and press Enter.") +
    wayCard("image", "camera", "Label image", "Choose a photo or scan of a label saved on this computer. The QR code is read in the browser.") + '</div></section>' +
    (S.scans.length ? '<section class="card"><div class="ch"><h2>Scanned this session</h2></div><div class="feed">' + S.scans.slice(0, 8).map(x => '<div class="fi" data-open="' + x.id + '" tabindex="0"><span class="av ' + (x.ok ? "av1" : "x") + '">' + ic(x.ok ? "check" : "x") + '</span><div class="t"><span class="id">' + esc(x.id) + '</span><div>' + esc(x.via) + (x.ok ? "" : x.out ? (S.specimens.get(x.id) && !nextStep(S.specimens.get(x.id)) ? " · finished" : " · not at your step") : " · not registered") + '</div></div><time>' + ago(x.at) + '</time></div>').join("") + '</div></section>' : '');
}
function scanLive() {
  const b = $("#bigscan"); if (!b) return;
  const id = normalizeId(b.value), ok = !!id && S.specimens.has(id);
  $("#scanfield").classList.toggle("ok", ok);
  if (ok && $("#vf-lab").dataset.id !== id) { $("#vf-lab").innerHTML = labelCard(S.specimens.get(id)); $("#vf-lab").dataset.id = id; }
}
function how(i, t, p) { return '<div class="how"><span class="ic">' + ic(i) + '</span><div><b>' + esc(t) + '</b><p>' + esc(p) + '</p></div></div>'; }
function normalizeId(raw) {
  const t = String(raw || "").trim().toUpperCase(); if (!t) return "";
  let m = t.match(/^COI-?(\d{4})-?(\d{1,4})$/); if (m) return "COI-" + m[1] + "-" + m[2].padStart(4, "0");
  m = t.match(/^(\d{4})-(\d{1,4})$/); if (m) return "COI-" + m[1] + "-" + m[2].padStart(4, "0");
  m = t.match(/^\d{1,4}$/); if (m) return "COI-2026-" + t.padStart(4, "0");
  return t;
}
function findId(raw, via) {
  let id = normalizeId(raw); if (!id) return;
  if (!S.specimens.get(id) && !/^COI-\d{4}-\d{4}$/.test(id)) { toast("Not a COI ID: " + String(raw).trim() + ".", true); return; }
  const sp = S.specimens.get(id), ok = !!sp && inScope(sp); S.scans.unshift({ id, via, ok, out: !!sp && !ok, at: new Date().toISOString() });
  if (ok) return go("id-" + id);
  if (sp) { const n = nextStep(sp); toast(id + (n ? " is waiting for step " + n.n + " (" + n.name + "), recorded by " + TEAM_LABEL[n.role] + "." : voidOf(sp) ? " has been voided." : closureOf(sp) ? " has been closed" + (closeLabel(closureOf(sp)) !== "Closed" ? " (" + closeLabel(closureOf(sp)).toLowerCase() + ")" : "") + "." : " has been released.") + " You can open samples waiting at your steps, samples you hold and samples you have signed.", true); }
  else toast("No sample with ID " + id + " is registered.", true);
  if (route().view === "scan") render();
}
async function decodeImage(file) {
  const msg = $("#scanmsg"); if (msg) msg.innerHTML = '<div class="alert info">' + ic("clock") + '<span>Reading the code…</span></div>';
  try {
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
    const sc = Math.min(1, 1400 / Math.max(img.width, img.height)); const cv = document.createElement("canvas"); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
    const cx = cv.getContext("2d"); cx.drawImage(img, 0, 0, cv.width, cv.height); const px = cx.getImageData(0, 0, cv.width, cv.height);
    let text = null;
    if (window.jsQR) { const r = jsQR(px.data, cv.width, cv.height, { inversionAttempts: "attemptBoth" }); if (r) text = r.data; }
    if (!text && "BarcodeDetector" in window) { try { const f = await new BarcodeDetector({ formats: ["qr_code", "code_128"] }).detect(cv); if (f[0]) text = f[0].rawValue; } catch (e) {} }
    if (text) { if (msg) msg.innerHTML = ""; findId(text, "Label image"); }
    else if (msg) msg.innerHTML = '<div class="alert warn">' + ic("alert") + '<span>No QR code found in that image. Use a sharp, straight-on image of the label, or type the ID.</span></div>';
  } catch (e) { if (msg) msg.innerHTML = '<div class="alert crit">' + ic("alert") + '<span>That image could not be read. Try another photo.</span></div>'; }
}

/* ---------- audit ---------- */
function auditRows() {
  const q = S.auditQ.trim().toLowerCase(), st = S.auditStep || "all"; const out = [];
  list().forEach(s => s.events.forEach(e => out.push({ s, e })));
  return out.filter(x => (S.auditType === "all" || (S.auditType === "closed" ? (x.e.type === "VOID" || x.e.type === "CLOSE") : S.auditType === "review" ? (x.e.type === "INVESTIGATION" || x.e.type === "REVIEW") : S.auditType === "step" ? (x.e.type === "STEP" || x.e.type === "MISSING") : x.e.type === { corr: "CORRECTION" }[S.auditType])) && (st === "all" || String(x.e.step) === st) && (!q || [x.s.id, (x.s.identity || {}).sampleType, uname(x.e.by), x.e.stepName, x.e.location, x.e.hash].join(" ").toLowerCase().includes(q))).sort((a, b) => b.e.at.localeCompare(a.e.at));
}
function auditView() {
  const all = list(), evs = all.flatMap(s => s.events), total = evs.length, corr = evs.filter(e => e.type === "CORRECTION").length, voids = evs.filter(e => e.type === "VOID" || e.type === "CLOSE").length, reviews = evs.filter(e => e.type === "INVESTIGATION" || e.type === "REVIEW").length;
  return '<div class="phx"><span class="hi">' + ic("shield") + '</span><div class="t"><h1>Audit trail</h1><p class="sub">Every signed action on a sample: who, what, when, where and why. Entries cannot be edited or deleted.</p></div><div class="acts"><button class="btn" data-act="export">' + ic("dl") + 'Export CSV</button><button class="btn pri" data-act="verify-all" title="Recalculates the SHA-256 seal of every signed entry on every sample to prove nothing was changed after signing (21 CFR 11.10(e))">' + ic("shield") + 'Verify all records</button></div></div>' +
    '<div id="verify-out"></div><section class="card"><div class="tabs pills" role="tablist">' + [["all", "All entries", total], ["step", "Step records", total - corr - voids - reviews], ["corr", "Corrections", corr]].concat(voids || S.auditType === "closed" ? [["closed", "Closures", voids]] : []).concat(reviews || S.auditType === "review" ? [["review", "QA reviews", reviews]] : []).map(t => '<button role="tab" data-atype="' + t[0] + '" class="' + (S.auditType === t[0] ? "on" : "") + '">' + t[1] + '<span class="n">' + t[2] + '</span></button>').join("") + '</div>' +
    '<div class="toolbar auditbar"><label class="with-ic">' + ic("search") + '<input class="inp" id="a-q" placeholder="Search COI ID, material, user or seal" value="' + esc(S.auditQ) + '" aria-label="Search audit trail"></label>' +
    '<select class="inp" id="a-step" aria-label="Step"><option value="all">Any step</option>' + STEPS.map(x => '<option value="' + x.n + '"' + (String(S.auditStep) === String(x.n) ? " selected" : "") + '>Step ' + x.n + ': ' + esc(x.name) + '</option>').join("") + '</select></div><div id="audit-body">' + auditTable() + '</div></section>';
}
function auditTable() {
  const rows = auditRows(), per = 25, pages = Math.max(1, Math.ceil(rows.length / per)); if (S.auditPage >= pages) S.auditPage = pages - 1; if (S.auditPage < 0) S.auditPage = 0;
  const slice = rows.slice(S.auditPage * per, S.auditPage * per + per);
  if (!rows.length) return '<div class="empty"><div class="ill">' + ic("search") + '</div><h3>No entries match</h3><p>Clear the search or pick another step.</p></div>';
  const dkey = iso => new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
  const today = dkey(new Date().toISOString()), yest = dkey(new Date(Date.now() - 864e5).toISOString());
  const perDay = {}; rows.forEach(x => { const k = dkey(x.e.at); perDay[k] = (perDay[k] || 0) + 1; });
  let last = "";
  return '<div class="tw"><table class="aud"><colgroup><col class="c-tm"><col class="c-sm"><col class="c-en"><col class="c-by"><col class="c-xf"><col class="c-se"></colgroup><thead><tr><th>Time</th><th>Sample</th><th>Entry</th><th>Signed by</th><th class="a-xfer">Details</th><th class="a-seal">Seal</th></tr></thead><tbody>' +
    slice.map(x => { const e = x.e, corr = e.type === "CORRECTION", vo = e.type === "VOID" || e.type === "CLOSE", k = dkey(e.at);
      let head = "";
      if (k !== last) { last = k; head = '<tr class="aday"><td colspan="6"><b>' + (k === today ? "Today" : k === yest ? "Yesterday" : esc(new Date(e.at).toLocaleDateString("en-GB", { timeZone: TZ, weekday: "long" }))) + '</b><span>' + esc(k) + '</span><span class="adn">' + perDay[k] + ' entr' + (perDay[k] === 1 ? "y" : "ies") + '</span></td></tr>'; }
      if (e.type === "INVESTIGATION" || e.type === "REVIEW") return head + auditQaRow(x);
      if (e.type === "MISSING") return head + '<tr class="rowlink" data-open="' + x.s.id + '"><td class="a-time"><b>' + esc(new Date(e.at).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false })) + '</b><span>IST</span></td>' +
        '<td class="idcell"><b>' + esc(x.s.id) + '</b><span>' + esc(materialAt(x.s, e.seq)) + '</span></td>' +
        '<td class="a-entry"><div class="aen"><span class="asn v">' + ic("alert") + '</span><div><b>Not received</b><span>Step ' + e.step + ' · ' + esc(e.stepName) + ', not signed</span></div></div></td>' +
        '<td class="a-by">' + person(e.by, urole(e.by)) + '</td>' +
        '<td class="a-xfer"><div class="xf">Expected from ' + esc(uname(e.from)) + ' <span class="badge b-rose">Not received</span></div><div class="xl"><span title="' + esc(e.reason) + '">' + esc(e.reason) + '</span></div></td>' +
        '<td class="a-seal"><span class="sealok" title="SHA-256 ' + esc(e.hash) + '">' + ic("check") + '<span>' + esc(e.hash.slice(0, 8)) + '</span></span></td></tr>';
      const fk = corr ? Object.keys(e.values)[0] : null;
      return head + '<tr class="rowlink" data-open="' + x.s.id + '"><td class="a-time"><b>' + esc(new Date(e.at).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false })) + '</b><span>IST</span></td>' +
        '<td class="idcell"><b>' + esc(x.s.id) + '</b><span>' + esc(materialAt(x.s, e.seq)) + '</span></td>' +
        '<td class="a-entry"><div class="aen"><span class="asn' + (corr ? " c" : vo ? " v" : "") + '">' + (corr ? ic("pen") : vo ? ic(e.type === "VOID" ? "ban" : "archive") : e.step) + '</span><div><b>' + esc(corr ? fieldDef(fk).label : vo ? (e.type === "VOID" ? "Sample voided" : "Sample closed") : e.stepName) + '</b><span>' + (corr ? 'Correction · step ' + e.step : vo ? esc(closeLabel(e)) + ' · after step ' + e.step : 'Step ' + e.step + ' of 9') + '</span></div></div></td>' +
        '<td class="a-by">' + person(e.by, urole(e.by)) + '</td>' +
        '<td class="a-xfer">' + (vo ? '<div class="xf vo">' + (e.type === "VOID" ? "Voided" : "Closed") + ', kept on record</div><div class="xl"><span title="' + esc(e.reason) + '">' + esc(e.reason) + '</span></div>' : corr ? '<div class="xf corr"><span class="ov">' + esc(idShown(fk, (e.old || {})[fk])) + '</span> <span class="faint">→</span> <b>' + esc(idShown(fk, e.values[fk])) + '</b></div><div class="xl"><span title="' + esc(e.reason) + '">' + esc(e.reason) + '</span></div>'
          : '<div class="xf">' + esc(uname(handFrom(e))) + ' <span class="faint">→</span> ' + esc(uname(e.to)) + (isGap(e, x.s.events.filter(y => y.type === "STEP" && y.step < e.step).pop()) ? ' <span class="badge b-rose">' + (e.received === false ? 'Not received' : 'Custody gap') + '</span>' : '') + '</div><div class="xl">' + ic("pin") + '<span>' + esc(siteShort(e.location)) + '</span></div>') + '</td>' +
        '<td class="a-seal"><span class="sealok" title="SHA-256 ' + esc(e.hash) + '">' + ic("check") + '<span>' + esc(e.hash.slice(0, 8)) + '</span></span></td></tr>'; }).join("") +
    '</tbody></table></div><div class="foot afoot"><span class="num">' + (S.auditPage * per + 1) + '–' + (S.auditPage * per + slice.length) + ' of ' + rows.length + ' entries</span><div class="r"><button class="btn sm" data-apage="-1"' + (S.auditPage === 0 ? " disabled" : "") + '>Previous</button><button class="btn sm" data-apage="1"' + (S.auditPage >= pages - 1 ? " disabled" : "") + '>Next</button></div></div>';
}
async function exportRegistryCsv() {
  const q = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const head = ["coi_id", "material", "completed_step", "next_step", "custodian", "location", "storage", "temperature_c", "sla", "status"];
  const lines = [head.join(",")];
  filtered().forEach(s => { const n = nextStep(s), c = s.condition || {}, l = slaLeft(s), fl = flags(s);
    lines.push([s.id, (s.identity || {}).sampleType, s.stage + "/9", n ? n.name : closureOf(s) ? "" : "Report released", uname(s.custodian), s.location, c.storage, c.temp, l === null ? "" : l < 0 ? Math.round(-l) + "h overdue" : "Due in " + Math.round(l) + "h", fl.length ? fl.map(f => FLAGNAME[f.code]).join("; ") : closureOf(s) ? closeLabel(closureOf(s)) : s.stage === 9 ? "Released" : "In process"].map(q).join(",")); });
  const csv = "\ufeff" + lines.join("\r\n"), name = APP + "-registry-" + dayKey(Date.now()) + ".csv";
  if (S.downloads) { try { await S.downloads.save({ filename: name, data: csv }); toast("Exported " + name); } catch (e) { if (e && !/dismiss|cancel|declin/.test(e.code || "")) toast("Export did not complete (" + (e.code || "error") + ").", true); } return; }
  try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast("Exported " + name); } catch (e) { toast("Export is not available in this view.", true); }
}
function openRowMenu(btn) {
  closeRowMenu(); const id = btn.dataset.id, r = btn.getBoundingClientRect();
  const m = document.createElement("div"); m.id = "rowmenu"; m.className = "rmenu"; m.setAttribute("role", "menu");
  m.innerHTML = '<button class="mi" role="menuitem" data-open="' + esc(id) + '">' + ic("arrow") + 'Open record</button><button class="mi" role="menuitem" data-act="rowlabel" data-id="' + esc(id) + '">' + ic("tag") + 'Print label</button><button class="mi" role="menuitem" data-copy="' + esc(id) + '">' + ic("copy") + 'Copy COI ID</button>';
  $("#root").appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight; let top = r.bottom + 6; if (top + h > innerHeight - 8) top = r.top - h - 6;
  m.style.top = Math.max(8, top) + "px"; m.style.left = Math.max(8, r.right - w) + "px";
  btn.setAttribute("aria-expanded", "true"); const first = m.querySelector(".mi"); if (first) first.focus();
}
function closeRowMenu() { const m = document.getElementById("rowmenu"); if (m) m.parentNode.removeChild(m); $$('.kebab[aria-expanded="true"]').forEach(b => b.setAttribute("aria-expanded", "false")); }
async function exportCsv() {
  const head = ["entry_seq", "coi_id", "material", "type", "step", "step_name", "timestamp_utc", "timestamp_ist", "signed_by", "role", "signature_meaning", "custody_from", "custody_to", "location", "values", "remarks", "reason", "details", "prev_hash", "hash"];
  const q = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; const lines = [head.join(",")];
  list().flatMap(s => s.events.map(e => ({ s, e }))).sort((a, b) => a.e.at.localeCompare(b.e.at)).forEach(({ s, e }) => lines.push([e.seq, s.id, materialAt(s, e.seq), e.type, e.step, e.stepName, e.at, fmtDT(e.at), uname(e.by), urole(e.by), meaningOf(e), e.type === "STEP" ? uname(handFrom(e)) : "", e.type === "STEP" ? (e.step === 9 ? "Report released" : uname(e.to)) : "", e.location, JSON.stringify(e.values || {}), e.remarks, e.reason, eventDetails(e), e.prevHash, e.hash].map(q).join(",")));
  if (canSeeConfig()) (S.fieldsHistory || []).forEach(h => lines.push([h.seq, "", "", "CONFIG", "", "Field configuration", h.at, fmtDT(h.at), uname(h.by), urole(h.by), "Configuration changed by", "", "", "", "", "", h.reason, JSON.stringify(h.changes), h.prevHash, h.hash].map(q).join(",")));
  const csv = "﻿" + lines.join("\r\n"), name = APP + "-audit-trail-" + dayKey(Date.now()) + ".csv";
  if (S.downloads) { try { await S.downloads.save({ filename: name, data: csv }); toast("Exported " + name); } catch (e) { if (e && !/dismiss|cancel|declin/.test(e.code || "")) toast("Export did not complete (" + (e.code || "error") + ").", true); } return; }
  try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast("Exported " + name); } catch (e) { toast("Export is not available in this view.", true); }
}

/* ---------- labels ---------- */
function labelsView() {
  const q = S.labelQ.trim().toLowerCase(), ty = S.labelType || "all";
  const base = list().filter(s => !closureOf(s) && (S.labelStage === "all" || s.stage === Number(S.labelStage)) && (!q || s.id.toLowerCase().includes(q) || String((s.identity || {}).sampleType || "").toLowerCase().includes(q)));
  const rows = ty === "all" ? base : base.filter(s => (s.identity || {}).sampleType === ty);
  S.lastLabelRows = rows;
  const cnt = t => base.filter(s => (s.identity || {}).sampleType === t).length;
  const chip = (v, label, n, dot) => '<button class="tchip2' + (ty === v ? " on" : "") + '" data-act="ltype" data-v="' + esc(v) + '" aria-pressed="' + (ty === v) + '">' + (dot !== undefined ? '<i style="background:var(--st' + dot + ')"></i>' : '') + esc(label) + '<span class="n">' + n + '</span></button>';
  return '<div class="phx"><span class="hi">' + ic("tag") + '</span><div class="t"><h1>Labels</h1><p class="sub">50 × 25 mm thermal labels. Each carries the COI ID as a QR code, a Code 128 barcode and human-readable text.</p></div><div class="acts"><button class="btn pri" data-act="printlabels"' + (rows.length ? '' : ' disabled') + '>' + ic("printer") + 'Print ' + rows.length + ' label' + (rows.length === 1 ? '' : 's') + '</button></div></div>' +
    '<section class="card"><div class="toolbar labbar"><label class="with-ic">' + ic("search") + '<input class="inp" id="l-q" placeholder="Filter by ID or material" value="' + esc(S.labelQ) + '" aria-label="Filter labels"></label><select class="inp" id="l-stage" aria-label="Step"><option value="all">Any step</option>' + STEPS.map(s => '<option value="' + s.n + '"' + (String(S.labelStage) === String(s.n) ? " selected" : "") + '>Completed step ' + s.n + ': ' + esc(s.name) + '</option>').join("") + '</select><span class="lcount"><b class="num">' + rows.length + '</b> label' + (rows.length === 1 ? "" : "s") + '</span></div>' +
    '<div class="typechips" role="group" aria-label="Material">' + chip("all", "All materials", base.length) + materials().map((t, i) => chip(t, t, cnt(t), i)).join("") + '</div>' +
    '<div class="labels">' + (rows.length ? rows.slice(0, 48).map(labelCard).join("") : '<div class="empty" style="grid-column:1/-1"><div class="ill">' + ic("tag") + '</div><h3>No labels match</h3><p>Change the material, step or search.</p></div>') + '</div>' + (rows.length > 48 ? '<div class="foot">Showing 48 of ' + rows.length + '. Narrow the filter to see the rest.</div>' : '') + '</section>';
}

/* ---------- configuration ---------- */
function configView() {
  const isAdmin = S.me.role === "admin" && S.canWrite;
  S.cfgBase = S.fields.map(f => ({ key: f.key, label: f.label, required: f.required, options: f.options }));
  const typeName = f => ({ text: "Text", select: "List", number: "Number" + (f.unit ? " (" + f.unit + ")" : ""), datetime: "Date & time", textarea: "Long text" }[f.type]);
  const controls = [["tag", "Unique identity", "One COI ID per sample, printed as QR and Code 128 and checked against the register on every scan."], ["pen", "Electronic signatures", "Each step and correction is signed with the user's PIN and a stated meaning (21 CFR 11.50, 11.200)."], ["shield", "Audit trail", "Append-only entries with time in IST, user, old and new values and reason. Each entry is sealed with the SHA-256 hash of the previous one (21 CFR 11.10(e)). Nothing is deleted: a sample registered in error is voided, and one used up, destroyed or lost is closed, each with a signed reason."], ["layers", "Sequence and role checks", "Steps are recorded in order 1 to 9, only by the role that owns the step or an Administrator, and the report is released by someone who signed none of steps 1 to 8 (21 CFR 11.10(f), (g))."], ["users", "Custody", "Each transfer names who handed over and who received. An unconfirmed transfer is flagged as a custody gap and blocks release."], ["therm", "Condition limits", "Temperature is checked against the storage condition; an out-of-range reading needs a deviation remark."]];
  return '<div class="phx"><span class="hi">' + ic("sliders") + '</span><div class="t"><h1>Configuration</h1><p class="sub">Data fields, users and the compliance controls in this workspace.</p></div>' + (isAdmin ? '' : '<div class="acts"><span class="badge b-gray">' + ic("lock") + 'View only</span></div>') + '</div>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("layers") + '</span><h2>Data fields</h2><span class="sub">' + S.fields.length + ' fields per COI ID. Identity fields lock after their step; condition fields are recorded at every handover.</span></div><div class="tw"><table class="cfgf"><colgroup><col class="c-n"><col class="c-l"><col class="c-c"><col class="c-r"><col class="c-o"></colgroup><thead><tr><th>#</th><th>Label</th><th>Captured</th><th class="ctr">Required</th><th>Options</th></tr></thead><tbody>' +
    S.fields.map((f, i) => { const first = stepOfField(f.key);
      return '<tr><td class="muted num">' + (i + 1) + '</td>' +
        '<td>' + (isAdmin ? '<input class="inp" id="fl-' + f.key + '" value="' + esc(f.label) + '" aria-label="Label for field ' + (i + 1) + '">' : '<b style="font-weight:600">' + esc(f.label) + '</b>') + '</td>' +
        '<td class="capt">' + (f.mode === "once" ? '<span class="badge b-brand">' + ic("lock") + 'Once, locked</span>' : '<span class="badge b-sky">Every handover</span>') + '<span class="cm">' + esc(typeName(f)) + ' · ' + (first ? 'from step ' + first.n + ' (' + esc(first.name) + ')' : 'any step') + '</span></td>' +
        '<td class="ctr">' + (isAdmin && !["remarks", "sampleType", "site", "collectedAt"].includes(f.key) ? '<input type="checkbox" id="fr-' + f.key + '"' + (f.required ? " checked" : "") + ' aria-label="Required" class="cfgchk">' : '<span class="muted nw">' + (["sampleType", "site", "collectedAt"].includes(f.key) ? "Always" : f.key === "remarks" ? "If deviation" : f.required ? "Yes" : "No") + '</span>') + '</td>' +
        '<td>' + (f.type === "select" ? (isAdmin && f.key !== "storage" ? '<input class="inp" id="fo-' + f.key + '" value="' + esc(f.options.join("; ")) + '" title="Separate options with a semicolon (;)" aria-label="Options for ' + esc(f.label) + '">' : '<span class="muted optx" title="' + esc(f.options.join("; ")) + '">' + esc(f.options.join("; ")) + '</span>') : '<span class="faint">—</span>') + '</td></tr>'; }).join("") + '</tbody></table></div>' + (isAdmin ? configSignPanel() : '') + '</section>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("users") + '</span><h2>Users and roles</h2><span class="sub">20 users · ' + Object.keys(ROLES).map(r => USERS.filter(u => u.role === r).length + " " + ROLES[r].short).join(" · ") + '</span></div><div class="tw"><table class="cfgu"><thead><tr><th>User</th><th>Role</th><th>Records</th><th class="u-site">Home site</th></tr></thead><tbody>' +
    USERS.map(u => '<tr><td>' + person(u.id) + '</td><td class="nw">' + esc(ROLES[u.role].label) + '</td><td>' + (u.role === "admin" ? "All steps · corrections · voids · closures" : STEPS.filter(s => s.role === u.role).map(s => s.n + " " + s.name).join(", ") + (u.role === "qa" ? " · corrections · voids · closures" : " · closes samples they hold")) + '</td><td class="u-site muted nw">' + esc(u.site) + '</td></tr>').join("") + '</tbody></table></div></section>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("shield") + '</span><h2>Compliance controls</h2><span class="sub">21 CFR Part 11 controls built into every record</span></div><div class="ctrls">' +
      controls.map(x => '<div class="ctrl"><span class="ci">' + ic(x[0]) + '</span><div><b>' + esc(x[1]) + '</b><p>' + esc(x[2]) + '</p></div></div>').join("") + '</div></section>' + configHistoryCard() +
    (isAdmin ? '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("layers") + '</span><h2>Demonstration data</h2><span class="sub">' + S.specimens.size + ' samples in this workspace</span></div><div class="demorow"><p>Replace every record with a fresh 100-ID dataset dated to today. Run this before a client presentation.</p><div id="reset-area"><button class="btn danger" data-act="reset-ask">Reset demo dataset</button></div></div></section>' : '');
}

/* ---------- top search: opens on "COI-2026-" so only the number is typed, and lists matching samples ---------- */
const ID_PREFIX = "COI-2026-";
function searchMatches(raw) {
  const t = String(raw || "").trim().toUpperCase(), num = t.replace(/^COI-?(\d{4})?-?/, ""), low = t.toLowerCase();
  const pool = list().filter(s => inScope(s));
  if (!num) {
    const mine = pool.filter(s => { const n = nextStep(s); return n && canDo(s, n); }).sort((a, b) => holds(b, S.me) - holds(a, S.me) || slaLeft(a) - slaLeft(b));
    return { head: mine.length ? "Waiting at your steps" : "Recent samples", rows: (mine.length ? mine : pool.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))).slice(0, 6) };
  }
  const digits = /^\d+$/.test(num) ? String(Number(num)) : null;
  const rows = pool.filter(s => { const id = s.identity || {}; return s.id.includes(t) || (digits && String(Number(s.id.slice(-4))).startsWith(digits)) || (id.sampleType || "").toLowerCase().includes(low) || (id.batchLot || "").toLowerCase().includes(low); });
  return { head: rows.length ? rows.length + " match" + (rows.length === 1 ? "" : "es") : "", rows: rows.slice(0, 6) };
}
function bindSearch() {
  const gs = $("#gsearch"); if (!gs) return;
  const box = gs.closest(".search"); let pick = -1, rows0 = [];
  const close = () => { const d = $("#gsugg"); if (d) d.parentNode.removeChild(d); pick = -1; gs.setAttribute("aria-expanded", "false"); };
  const show = () => {
    const m = searchMatches(gs.value); rows0 = m.rows; pick = -1;
    let d = $("#gsugg"); if (!d) { d = document.createElement("div"); d.id = "gsugg"; d.className = "sugg"; d.setAttribute("role", "listbox"); box.appendChild(d); }
    d.innerHTML = (m.head ? '<div class="sh">' + esc(m.head) + '</div>' : '') + (m.rows.length ? m.rows.map((s, i) => { const n = nextStep(s), id = s.identity || {};
      return '<button type="button" role="option" data-i="' + i + '"><span class="id">' + esc(s.id) + '</span><span class="m">' + esc(id.sampleType || "Material pending") + ' · ' + esc(n ? "Step " + n.n + " " + n.name : closureOf(s) ? closeLabel(closureOf(s)) : "Released") + '</span></button>'; }).join("")
      : '<div class="none">No sample matches. Press Enter to look up the full ID.</div>');
    gs.setAttribute("aria-expanded", "true");
  };
  const mark = () => { $$("#gsugg button").forEach((b, i) => b.classList.toggle("on", i === pick)); };
  gs.setAttribute("aria-autocomplete", "list"); gs.setAttribute("aria-controls", "gsugg");
  /* The click or tap that focused the box would put the cursor where it landed, inside "COI-2026-": move it to the end. */
  const toEnd = () => { const n = gs.value.length; try { gs.setSelectionRange(n, n); } catch (e) {} };
  let justFocused = false;
  gs.addEventListener("focus", () => { if (!gs.value) gs.value = ID_PREFIX; justFocused = true; toEnd(); setTimeout(toEnd, 0); show(); });
  gs.addEventListener("mouseup", () => { if (justFocused && gs.selectionStart === gs.selectionEnd) toEnd(); justFocused = false; });
  gs.addEventListener("touchend", () => { if (justFocused) setTimeout(toEnd, 0); justFocused = false; });
  gs.addEventListener("input", show);
  gs.addEventListener("blur", () => setTimeout(() => { close(); if (gs.value.trim().toUpperCase() === ID_PREFIX) gs.value = ""; }, 150));
  gs.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (!rows0.length) return; e.preventDefault(); pick = (pick + (e.key === "ArrowDown" ? 1 : -1) + rows0.length) % rows0.length; mark(); return; }
    if (e.key === "Escape") { close(); gs.blur(); return; }
    if (e.key === "Enter") { e.preventDefault(); const sp = pick >= 0 ? rows0[pick] : null, v = gs.value; gs.value = ""; close(); gs.blur(); if (sp) go("id-" + sp.id); else if (v.trim().toUpperCase() !== ID_PREFIX) findId(v, "Search bar"); }
  });
  box.addEventListener("mousedown", e => { const b = e.target.closest("#gsugg button"); if (!b) return; e.preventDefault(); const sp = rows0[Number(b.dataset.i)]; gs.value = ""; close(); gs.blur(); if (sp) go("id-" + sp.id); });
}
/* ---------- bindings ---------- */
function bindCommon() {
  bindSearch();
  $("#root").onclick = onClick;
  $("#root").onkeydown = e => { if (e.key === "Enter" && e.target.matches("[data-open]") && e.target.tagName !== "INPUT") onClick(e); };
}
function bindView(r) {
  if (r.view === "registry") {
    $("#f-q").addEventListener("input", e => { S.f.q = e.target.value; S.page = 0; $("#reg-body").innerHTML = registryTable(); });
    $("#f-status").addEventListener("change", e => { S.f.status = e.target.value; S.page = 0; render(); });
    $("#f-stage").addEventListener("change", e => { S.f.stage = e.target.value; S.page = 0; $("#reg-body").innerHTML = registryTable(); });
    $("#f-type").addEventListener("change", e => { S.f.type = e.target.value; S.page = 0; $("#reg-body").innerHTML = registryTable(); });
  }
  if (r.view === "register") bindRegister();
  if (r.view === "step") bindStep(r.id);
  if (r.view === "correct") bindCorrect(r.id);
  if (r.view === "void") bindVoid(r.id);
  if (r.view === "close") bindClose(r.id);
  if (r.view === "investigate") bindInvestigate(r);
  if (r.view === "review") bindReview(r);
  if (r.view === "audit") { $("#a-q").addEventListener("input", e => { S.auditQ = e.target.value; S.auditPage = 0; $("#audit-body").innerHTML = auditTable(); });
    $("#a-step").addEventListener("change", e => { S.auditStep = e.target.value; S.auditPage = 0; $("#audit-body").innerHTML = auditTable(); }); }
  if (r.view === "labels") {
    $("#l-q").addEventListener("input", e => { S.labelQ = e.target.value; render(); });
    $("#l-stage").addEventListener("change", e => { S.labelStage = e.target.value; render(); });
  }
  if (r.view === "scan") {
    const b = $("#bigscan"); if (document.activeElement !== $("#gsearch")) b.focus();
    b.addEventListener("keydown", e => { if (e.key === "Enter") findId(b.value, "Scanner / keyboard"); });
    b.addEventListener("input", scanLive);
    $("#camfile").addEventListener("change", e => { const f = e.target.files[0]; if (f) decodeImage(f); e.target.value = ""; });
  }
  drawBarcodes($("#root"));
}
function onClick(e) {
  const um = document.getElementById("umenu"); if (um && !um.hidden && !e.target.closest(".usermenu")) um.hidden = true;
  if (document.getElementById("rowmenu") && !e.target.closest("#rowmenu, .kebab")) closeRowMenu();
  const t = e.target.closest("[data-act],[data-open],[data-go],[data-status],[data-stage],[data-atype],[data-sev],[data-page],[data-apage],[data-copy]"); if (!t || t.disabled) return;
  if (t.dataset.open) return go("id-" + t.dataset.open);
  if (t.dataset.go) return go(t.dataset.go);
  if (t.dataset.status) { S.f.status = t.dataset.status; S.page = 0; return render(); }
  if (t.dataset.atype) { S.auditType = t.dataset.atype; S.auditPage = 0; return render(); }
  if (t.dataset.sev) { S.excSev = t.dataset.sev; return render(); }
  if (t.dataset.page) { S.page += Number(t.dataset.page); $("#reg-body").innerHTML = registryTable(); return; }
  if (t.dataset.apage) { S.auditPage += Number(t.dataset.apage); $("#audit-body").innerHTML = auditTable(); return; }
  if (t.dataset.stage) { S.f = { q: "", status: "all", stage: t.dataset.stage, type: "all" }; S.page = 0; return go("registry"); }
  if (t.dataset.copy) { const v = t.dataset.copy; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast((v.length > 24 ? "Seal" : v) + " copied.")).catch(() => toast("Copy is blocked here. Select the ID to copy it.", true)); return; }
  const a = t.dataset.act;
  if (a === "rowmenu") { const open = t.getAttribute("aria-expanded") === "true"; closeRowMenu(); if (!open) openRowMenu(t); return; }
  if (a === "regexport") return exportRegistryCsv();
  if (a === "rowlabel") { closeRowMenu(); return printLabels([S.specimens.get(t.dataset.id)]); }
  if (a === "printone") return printLabels([S.specimens.get(t.dataset.id)]);
  if (a === "printlabels") return printLabels(S.lastLabelRows || []);
  if (a === "investigate") return go("inv-" + t.dataset.id + "~" + t.dataset.key);
  if (a === "review") { S.reviewBack = t.dataset.back || null; return go("rev-" + t.dataset.id + "~" + t.dataset.seq); }
  if (a === "report-print") return printReport(t.dataset.id);
  if (a === "report-download") return downloadReport(t.dataset.id);
  if (a === "ltype") { S.labelType = t.dataset.v; return render(); }
  if (a === "queue") { S.f = { q: "", status: "mine", stage: "all", type: "all" }; S.page = 0; return go("registry"); }
  if (a === "tmore") { const m = $("#tmsheet"), bk = $(".tmback"), b = $(".tmore"); if (m) { m.hidden = !m.hidden; bk.hidden = m.hidden; b.setAttribute("aria-expanded", String(!m.hidden)); } return; }
  if (a === "menu") { const m = $("#umenu"); if (m) { m.hidden = !m.hidden; t.setAttribute("aria-expanded", String(!m.hidden)); } return; }
  if (a === "signout") { S.me = null; try { sessionStorage.removeItem("ils-signed-in"); } catch (e) {} resetSession(); render(); }
  else if (a === "register") openRegister();
  else if (a === "regback") { const rt = route(); const to = rt.id ? "id-" + rt.id : S.regFrom && S.regFrom !== "register" ? S.regFrom : "registry"; go(to); }
  else if (a === "step") openStep(S.specimens.get(t.dataset.id));
  else if (a === "correct") openCorrect(S.specimens.get(t.dataset.id));
  else if (a === "void") openVoid(S.specimens.get(t.dataset.id));
  else if (a === "close") openClose(S.specimens.get(t.dataset.id));
  else if (a === "verify") { const sp = S.specimens.get(t.dataset.id), v = verifyChain(sp.events); toast(v.ok ? "Record verified: all " + sp.events.length + " signed entries of " + sp.id + " are unchanged since signing." : "Seal broken at entry #" + v.brokenAt + ": the record was changed after signing.", !v.ok); }
  else if (a === "verify-all") { const all = list(), bad = all.filter(s => !verifyChain(s.events).ok), n = all.reduce((x, s) => x + s.events.length, 0); $("#verify-out").innerHTML = '<div class="alert ' + (bad.length ? "crit" : "ok") + '">' + ic(bad.length ? "alert" : "shield") + '<span>' + (bad.length ? '<b>' + bad.length + (bad.length === 1 ? ' record failed' : ' records failed') + ' verification:</b> ' + esc(bad.map(s => s.id).join(", ")) + '. ' + (bad.length === 1 ? 'It was' : 'They were') + ' changed after signing. Escalate to QA.' : '<b>All ' + all.length + ' records verified.</b> ' + n + ' signed entries recalculated; none changed since signing. Checked ' + esc(fmtDT(new Date().toISOString())) + '.') + '</span></div>'; }
  else if (a === "export") exportCsv();
  else if (a === "find") findId($("#bigscan").value, "Scanner / keyboard");
  else if (a === "way") { S.scanWay = t.dataset.way; $$(".way").forEach(w => { const on = w === t; w.classList.toggle("on", on); w.setAttribute("aria-pressed", on); }); if (S.scanWay === "image") $("#camfile").click(); else $("#bigscan").focus(); }
  else if (a === "seed") seedDemo(false);
  else if (a === "reset-ask") $("#reset-area").innerHTML = '<div class="alert warn">' + ic("alert") + '<span>This permanently deletes all ' + S.specimens.size + ' records in this workspace, including steps users have recorded, and loads 100 new demo samples. It cannot be undone.</span></div><label class="fld" style="margin-top:10px;max-width:220px"><span>Your PIN <span class="req">*</span></span><input class="inp mono" type="password" inputmode="numeric" id="reset-pin" maxlength="8" autocomplete="off" placeholder="••••"></label><div id="reset-err"></div><div class="acts" style="margin-top:10px"><button class="btn danger" data-act="reset-do">Delete all and reload</button><button class="btn" data-act="reset-cancel">Cancel</button></div>';
  else if (a === "reset-cancel") render();
  else if (a === "reset-do") { const pe = pinError("#reset-pin"); if (pe) { $("#reset-err").innerHTML = '<div class="alert crit" style="margin-top:8px">' + ic("alert") + "<span>" + esc(pe) + "</span></div>"; return; } seedDemo(true); }
  else if (a === "save-fields") saveFieldsSigned();
}
async function seedDemo(clear, system) {
  /* Only an administrator with write access may load or wipe the dataset, whatever button or call started it.
     The one exception is the scripted refresh of untouched demo data (maybeRefreshDemo). */
  if (!S.canWrite || (!system && (!S.me || S.me.role !== "admin"))) { toast("Only an administrator can load or reset the demo dataset.", true); return; }
  const area = $("#reset-area") || $("#seed-area");
  const prog = m => { if (area) area.innerHTML = '<div class="alert info">' + ic("clock") + '<span>' + esc(m) + '</span></div>'; };
  try {
    const data = generateDemo(Date.now()), keep = new Set(data.map(d => d.id));
    for (let i = 0; i < data.length; i++) { if (i % 5 === 0) prog("Loading demo samples… " + i + " of " + data.length); await S.store.putSpecimen(data[i]); }
    if (clear) { const extra = allList().map(s => s.id).filter(id => !keep.has(id)); for (const id of extra) { prog("Removing extra records…"); await S.store.deleteSpecimen(id); } }
    toast("Loaded 100 demo samples."); render();
  } catch (e) { toast("Loading stopped (" + ((e && e.code) || "error") + "). Records loaded so far are kept.", true); render(); }
}

/* ---------- drawer forms ---------- */
function openDrawer(head, body, foot) {
  $("#drawer-root").innerHTML = '<div class="scrim" id="scrim"><aside class="drawer" role="dialog" aria-modal="true">' + head + '<form class="db" id="dform" autocomplete="off">' + body + '<div id="form-err"></div></form><div class="df">' + foot + '</div></aside></div>';
  $("#dform").addEventListener("submit", e => e.preventDefault());
  $("#scrim").addEventListener("click", e => { if (e.target.id === "scrim" || e.target.closest("[data-close]")) closeDrawer(); });
  document.addEventListener("keydown", escClose);
  const first = $("#drawer-root .db input:not([type=checkbox]):not([disabled]), #drawer-root .db select, #drawer-root .db textarea"); if (first) first.focus();
}
function escClose(e) { if (e.key === "Escape") closeDrawer(); }
function closeDrawer() { const d = $("#drawer-root"); if (d) d.innerHTML = ""; document.removeEventListener("keydown", escClose); }
const dHead = (eyebrow, title) => '<div class="dh"><div><span class="eyebrow">' + esc(eyebrow) + '</span><h2>' + title + '</h2></div><button class="btn ghost sm x" data-close aria-label="Close">' + ic("x") + '</button></div>';
const dFoot = () => '<button class="btn" data-close>Cancel</button><button class="btn pri" id="dsave" style="min-width:150px">' + ic("pen") + 'Sign and save</button>';
const sec = (n, t, body) => '<div class="sec"><div class="sec-t"><i>' + n + '</i>' + esc(t) + '</div>' + body + '</div>';
function inputFor(f, value, pre) {
  const id = (pre || "v-") + f.key, req = f.required ? ' <span class="req">*</span>' : ''; let ctl;
  if (f.type === "select") { const opts = f.key === "storage" ? STORAGE.map(s => '<option value="' + esc(s.v) + '"' + (s.v === value ? " selected" : "") + '>' + esc(s.label) + '</option>').join("") : f.options.map(o => '<option' + (o === value ? " selected" : "") + '>' + esc(o) + '</option>').join(""); ctl = '<select class="inp" id="' + id + '"><option value="">Select</option>' + opts + '</select>'; }
  else if (f.type === "number") ctl = '<div class="unit"><input class="inp num" type="number" step="0.1" id="' + id + '" value="' + esc(value === undefined ? "" : value) + '"><em>' + esc(f.unit || "") + '</em></div>';
  else if (f.type === "datetime") ctl = '<input class="inp" type="datetime-local" id="' + id + '" value="' + esc(value || "") + '">';
  else if (f.type === "textarea") ctl = '<textarea class="inp" id="' + id + '">' + esc(value || "") + '</textarea>';
  else ctl = '<input class="inp' + (f.key === "batchLot" ? " mono" : "") + '" id="' + id + '" value="' + esc(value || "") + '">';
  return '<label class="fld' + (f.type === "textarea" ? " full" : "") + '"><span>' + esc(f.label) + req + '</span>' + ctl + (f.hint ? '<small>' + esc(f.hint) + '</small>' : '') + '</label>';
}
const localDT = d => { const p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); };
const userOptions = sel => Object.keys(ROLES).map(r => '<optgroup label="' + esc(ROLES[r].label) + '">' + USERS.filter(u => u.role === r).map(u => '<option value="' + u.id + '"' + (u.id === sel ? " selected" : "") + '>' + esc(u.name) + (u.id === S.me.id ? " (you)" : "") + '</option>').join("") + '</optgroup>').join("");
const siteOptions = (sel, opts) => (opts || SITES).map(s => '<option' + (s === sel ? " selected" : "") + '>' + esc(s) + '</option>').join("");
function signBlock(meaning) {
  return '<div class="sign"><dl><dt>Signer</dt><dd>' + esc(S.me.name) + ' · ' + esc(ROLES[S.me.role].label) + '</dd><dt>Meaning</dt><dd>' + esc(meaning) + '</dd><dt>Time</dt><dd>' + esc(fmtDT(new Date().toISOString())) + ' (set on save)</dd></dl>' +
    '<label class="fld"><span>Re-enter your PIN <span class="req">*</span></span><input class="inp mono" type="password" inputmode="numeric" id="sig-pin" maxlength="8" autocomplete="off" style="max-width:180px" placeholder="••••"></label>' +
    '<p class="stmt">By signing I confirm the information above is accurate and complete. This electronic signature is the legally binding equivalent of my handwritten signature.</p></div>';
}
function formErr(msgs) { const el = $("#form-err"); if (!el) { if (msgs.length) toast(msgs[0], true); return; } el.innerHTML = msgs.length ? '<div class="alert crit">' + ic("alert") + '<span>' + msgs.map(esc).join("<br>") + '</span></div>' : ""; if (msgs.length) el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
/* Single permission gate for every signed write (21 CFR 11.10(d), (g)): the signer's role must own the step,
   corrections need QC/QA or an administrator, and a step must be the sample's next one. */
function writeAllowed(sp, event) {
  if (!S.canWrite || !S.me || event.by !== S.me.id) return "You do not have permission to change records in this workspace.";
  if (event.type === "REVIEW") return reviewDenied(sp, event);
  if (event.type === "INVESTIGATION") return investigationDenied(sp, event);
  const cz = closureOf(sp);
  if (cz) return sp.id + " is " + (cz.type === "VOID" ? "voided" : "closed") + ". No further entries can be recorded.";
  if (event.type === "CLOSE") return sp.stage >= 9 ? "A released report cannot be closed here." : !canClose(sp) ? "Only the person holding the sample, a QC / QA Reviewer or an Administrator can close it." : "";
  if (event.type === "VOID") return !canVoid() ? "Only a QC / QA Reviewer or Administrator can void a sample." : sp.stage >= 9 ? "A released report cannot be voided." : sp.stage >= 8 ? "A sample that has been administered cannot be voided. Record a correction or close it instead." : "";
  if (event.type === "MISSING" && flagsFor(sp, Date.now()).some(f => /^MISSING-/.test(f.key || "") && f.step === event.step)) return "A not-received report for step " + event.step + " is already open on " + sp.id + ". QC / QA is investigating it.";
  if (event.type === "CORRECTION") return !canCorrect() ? "Corrections need a QC / QA Reviewer or Administrator." : sp.stage >= 9 ? "The report for " + sp.id + " is released, so its identity cannot be corrected here. Raise a deviation under your quality system." : "";
  const st = STEPS[event.step - 1];
  if (st && canStep(st) && !siteOk(sp, st)) return "Step " + st.n + " is recorded by the " + TEAM_LABEL[st.role] + " at " + (st.n === 2 ? stepLoc(sp, 1) : stepLoc(sp, 7)) + ".";
  if (!st || !canStep(st)) return "Step " + event.step + " is recorded by a " + (st ? ROLES[st.role].label : "different role") + ". You are signed in as " + ROLES[S.me.role].label + ".";
  if (event.step !== (sp.events || []).filter(e => e.type === "STEP").length + 1) return "Steps must be recorded in order. Go back to the record to see the latest entry.";
  if (event.step === 9) { const b = releaseBlocks(sp); if (b.length) return "Release is blocked: " + b[0]; }
  return "";
}
async function commit(sp, event) {
  const deny = writeAllowed(sp, event); if (deny) { formErr([deny]); return null; }
  { const lastE = sp.events[sp.events.length - 1]; if (lastE && Date.parse(event.at) < Date.parse(lastE.at) - 60000) { formErr(["This computer's clock is behind the last entry on " + sp.id + " (" + fmtDT(lastE.at) + "). Correct the clock, then sign again."]); return null; } }
  const btn = $("#dsave"); if (btn) { btn.dataset.lbl = btn.innerHTML; btn.disabled = true; btn.textContent = "Saving…"; }
  const events = sp.events.slice(); events.push(sealEvent(events, Object.assign({ account: S.account || null }, event)));
  const rec = finalize({ id: sp.id, createdAt: sp.createdAt || event.at, updatedAt: event.at, events });
  try { await S.store.commitSpecimen(rec, sp.events.length); closeDrawer(); return rec; }
  catch (e) { if (btn) { btn.disabled = false; btn.innerHTML = btn.dataset.lbl; }
    if (e && e.code === "stale") { if (!sp.events.length) return { stale: true }; const le = e.current && e.current.events ? e.current.events[e.current.events.length - 1] : null; formErr(["This record changed while you were working" + (le ? ": " + uname(le.by) + " signed entry #" + le.seq + " at " + fmtDT(le.at) : "") + ". Nothing of yours was saved. Go back to the record, check the latest entry, then sign again."]); return null; }
    if (e && e.code === "busy") { formErr(["Someone else is saving to this record right now. Nothing of yours was saved. Try again in a few seconds."]); return null; }
    formErr([(e && e.code === "invalid_argument") ? "You do not have permission to change records in this workspace." : "The record could not be saved (" + ((e && e.code) || "error") + "). Nothing was recorded. Try again."]); return null; }
}
function nextCoiId() {
  const nums = allList().map(s => Number((s.id.match(/(\d{4})$/) || [])[1] || 0));
  return "COI-2026-" + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, "0");
}
function openRegister() {
  if (!canRegister()) return;
  const cur = (location.hash || "").replace(/^#/, "");
  S.regFrom = cur || "registry"; S.regRerender = true; go("register");
}
const rsec = (icon, title, sub, body) => '<div class="rsec"><div class="rsec-t"><span class="ri">' + ic(icon) + '</span><div><b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div></div>' + body + '</div>';
function registerView() {
  if (!canRegister()) return '<div class="card"><div class="empty"><div class="ill">' + ic("lock") + '</div><h3>Registering samples needs a Collector or Administrator</h3><p>You are signed in as ' + esc(ROLES[S.me.role].label) + '.</p><a class="btn" href="#registry">Back to sample registry</a></div></div>';
  const newId = nextCoiId(), loc0 = S.me.site.includes("Collection") ? S.me.site : SITES[0];
  const steps = STEPS.map(s => '<div class="tk ' + (s.n === 1 ? "cur" : "") + '"><span class="o">' + s.n + '</span><span class="nm">' + esc(s.name).replace(" / ", '<span class="slash">&nbsp;/</span><br>') + '</span><span class="tm">' + (s.n === 1 ? "Now · You" : esc(ROLES[s.role].short)) + '</span></div>').join("");
  const later = STEPS.slice(1).map(s => '<li><span class="ln">' + s.n + '</span><div><b>' + esc(s.name) + '</b><span>' + esc(ROLES[s.role].label) + ' · within ' + s.slaHours + ' h</span></div></li>').join("");
  return '<div id="regpage" class="regpage" data-key="#register">' +
    '<div class="phx reghead"><button class="btn regback" data-act="regback" aria-label="Back">' + ic("arrow") + 'Back</button><span class="vsep"></span><span class="hi">' + ic("plus") + '</span><div class="t"><h1>Register new sample</h1><p class="sub">Registration signs step 1 of 9. Each later step is signed by the team that owns it.</p></div><div class="acts"><span class="newid"><span>New COI ID</span><b class="mono">' + esc(newId) + '</b></span></div></div>' +
    '<section class="card trackcard"><div class="ch tkh"><span class="hi">' + ic("link") + '</span><h2>Chain of custody</h2><span class="sub">The full journey this sample will follow</span><div class="r"><span class="tchip">Step 1 of 9</span></div></div><div class="track">' + steps + '</div></section>' +
    '<div class="rgrid"><section class="card regform"><div class="ch tkh ach"><span class="hi">' + ic("idcard") + '</span><h2>Step 1 · Identification</h2><span class="sub">Signed by you now</span></div>' +
    '<form id="dform" class="rbody" autocomplete="off">' +
    '<div class="alert info">' + ic("tag") + '<span>The system issues the next unique COI ID, <b class="mono">' + esc(newId) + '</b>. Print and attach its label before collection.</span></div>' +
    rsec("vial", "Material", "What you are registering and where", '<div class="fg">' + inputFor(fieldDef("sampleType"), "") + '<label class="fld"><span>Location <span class="req">*</span></span><select class="inp" id="v-location">' + siteOptions(loc0, stepSites(STEPS[0], null)) + '</select></label></div>') +
    rsec("pen", "Electronic signature", "21 CFR Part 11 signature for step 1", signBlock(STEPS[0].meaning)) +
    '<div id="form-err"></div></form>' +
    '<div class="rfoot"><button class="btn" data-act="regback">Cancel</button><button class="btn pri" id="dsave">' + ic("pen") + 'Sign and register</button></div></section>' +
    '<section class="card nextcard"><div class="ch tkh ach"><span class="hi">' + ic("clock") + '</span><h2>What happens next</h2></div><ol class="nextl">' + later + '</ol><div class="nextnote">' + ic("info") + '<span>Each step opens on the sample record for its owner. The time limit runs from the previous signature.</span></div></section></div></div>';
}
function bindRegister() {
  const save = $("#dsave"); if (!save) return;
  $("#dform").addEventListener("submit", e => e.preventDefault());
  save.addEventListener("click", async () => {
    const errs = [], mat = $("#v-sampleType").value;
    if (!mat) errs.push("Choose the material.");
    { const pe = pinError(); if (pe) errs.push(pe); }
    formErr(errs); if (errs.length) return;
    /* The store refuses to write an ID that already exists, so two people registering at once never share a COI ID:
       the second signer moves on to the next free number. */
    let newId = nextCoiId(), rec = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      rec = await commit({ id: newId, events: [] }, { type: "STEP", step: 1, stepName: STEPS[0].name, at: new Date().toISOString(), by: S.me.id, from: S.me.id, to: "team:" + STEPS[1].role, location: $("#v-location").value, meaning: STEPS[0].meaning, values: { sampleType: mat }, remarks: "", reason: "" });
      if (!rec || !rec.stale) break;
      newId = "COI-2026-" + String(Number(newId.slice(-4)) + 1).padStart(4, "0");
    }
    if (rec && rec.stale) { formErr(["Could not reserve a free COI ID. Nothing was saved. Try again."]); return; }
    if (rec) { toast(newId + " registered: " + mat + "."); location.replace("#id-" + newId); }
  });
  const first = $("#v-sampleType"); if (first) first.focus({ preventScroll: true });
}
function suggestReceiver(step) {
  const nx = STEPS[step.n]; if (!nx) return S.me.id; if (nx.role === S.me.role) return S.me.id;
  const pool = USERS.filter(u => u.role === nx.role); return (pool.find(u => u.site === S.me.site) || pool[0]).id;
}
/* The places a step can physically happen. */
function stepSites(step, sp) {
  const coll = (fieldDef("site").options || []).length ? fieldDef("site").options : SITES.filter(s => /Collection/.test(s));
  if (step.n === 1) return S.me.role === "collector" ? [S.me.site] : coll;
  if (step.n === 2) return stepLoc(sp, 1) ? [stepLoc(sp, 1)] : coll;
  if (step.n === 6) return [CRYO, LAB];
  if (step.n === 7) return SITES.filter(s => /Clinical/.test(s));
  if (step.n === 8) return stepLoc(sp, 7) ? [stepLoc(sp, 7)] : SITES.filter(s => /Clinical/.test(s));
  return [LAB];
}
function defaultLocation(step, sp) {
  if (step.n <= 2) return S.me.site.includes("Collection") ? S.me.site : ((sp.identity || {}).site || SITES[0]);
  if (step.n === 9) return LAB;
  if (step.n <= 5) return LAB;
  if (step.n === 6) return CRYO;
  if (step.n === 8) { const d7 = (sp.events || []).filter(e => e.type === "STEP" && e.step === 7).pop(); if (d7) return d7.location; if (S.me.role === "receiver") return S.me.site; }
  return (USERS.find(u => u.role === "receiver") || {}).site || SITES[4];
}
/* ---------- full-page forms: record step, audited correction ---------- */
function openFormPage(hash, from) { S.regFrom = from; S.regRerender = true; go(hash); }
function openStep(sp) { if (sp && canStep(nextStep(sp))) openFormPage("step-" + sp.id, "id-" + sp.id); }
function openCorrect(sp) { if (sp && canCorrect() && !closureOf(sp)) openFormPage("fix-" + sp.id, "id-" + sp.id); }
function openClose(sp) { if (canClose(sp)) openFormPage("close-" + sp.id, "id-" + sp.id); }
function openVoid(sp) { if (sp && canVoid() && isActive(sp) && sp.stage < 8) openFormPage("void-" + sp.id, "id-" + sp.id); }
function formShell(o) {
  return '<div id="regpage" class="regpage" data-key="' + esc(o.key) + '">' +
    '<div class="phx reghead"><button class="btn regback" data-act="regback" aria-label="Back">' + ic("arrow") + 'Back</button><span class="vsep"></span><span class="hi">' + ic(o.icon) + '</span><div class="t"><h1>' + o.title + '</h1><p class="sub">' + esc(o.sub) + '</p></div><div class="acts"><span class="newid"><span>' + esc(o.chipLabel) + '</span><b class="mono">' + esc(o.chipValue) + '</b></span></div></div>' +
    (o.track || '') +
    '<div class="rgrid"><section class="card regform"><div class="ch tkh ach"><span class="hi">' + ic(o.formIcon) + '</span><h2>' + esc(o.formTitle) + '</h2><span class="sub">' + esc(o.formSub) + '</span></div>' +
    '<form id="dform" class="rbody" autocomplete="off">' + o.body + '<div id="form-err"></div></form>' +
    '<div class="rfoot"><button class="btn" data-act="regback">Cancel</button><button class="btn ' + (o.saveClass || "pri") + '" id="dsave"' + (o.saveDisabled ? ' disabled title="Release is blocked. See the reasons at the top of the form."' : '') + '>' + ic(o.saveIcon || "pen") + esc(o.saveLabel) + '</button></div></section><div class="aside">' + o.aside + '</div></div></div>';
}
function formNotice(sp, icon, title, text) {
  return '<div class="card"><div class="empty"><div class="ill">' + ic(icon) + '</div><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><a class="btn" href="#id-' + esc(sp.id) + '">Back to ' + esc(sp.id) + '</a></div></div>';
}
function chainCard(sp, sub) {
  const stepEv = {}; sp.events.forEach(e => { if (e.type === "STEP") stepEv[e.step] = e; });
  const n = nextStep(sp);
  const gapStep = gapStepOf(sp);
  return '<section class="card trackcard"><div class="ch tkh"><span class="hi">' + ic("link") + '</span><h2>Chain of custody</h2><span class="sub">' + esc(sub) + '</span><div class="r"><span class="tchip">' + (sp.stage || 0) + ' of 9 steps complete</span></div></div><div class="track">' +
    STEPS.map(s => { const e = stepEv[s.n]; const cls = gapStep === s.n ? "x" : e ? "d" : n && n.n === s.n ? "cur" : ""; return '<div class="tk ' + cls + '"><span class="o">' + (cls === "d" ? ic("check") : cls === "x" ? ic("alert") : s.n) + '</span><span class="nm">' + esc(s.name).replace(" / ", '<span class="slash">&nbsp;/</span><br>') + '</span><span class="tm">' + (e ? fmtShort(e.at) : cls === "cur" ? "Now · You" : esc(ROLES[s.role].short)) + '</span></div>'; }).join("") + '</div></section>';
}
const fprop = (icon, label, val) => '<div class="prop"><span class="pk">' + ic(icon) + '<span>' + esc(label) + '</span></span><span class="v">' + val + '</span></div>';
const idShown = (k, v) => k === "collectedAt" ? fmtDT(v) : k === "site" ? siteShort(v) : v;

/* Why a release (step 9) cannot be signed yet, shown before the form is filled. */
function releaseBlocks(sp) {
  const out = [], crit = flags(sp).filter(f => f.sev === "critical" || f.key), pend = pendingReviews([sp]);
  crit.forEach(f => out.push(FLAGNAME[f.code] + " is open. QC / QA must investigate it first (Exceptions page)."));
  pend.forEach(x => out.push(entryTitle(x.e) + " by " + (S.me && x.e.by === S.me.id ? "you" : uname(x.e.by)) + " is waiting for QA review" + (S.me && x.e.by === S.me.id ? " by another QC / QA reviewer." : ".")));
  const mineC = S.me && sp.events.some(e => e.type === "CORRECTION" && e.by === S.me.id), mineI = S.me && sp.events.some(e => e.type === "INVESTIGATION" && e.by === S.me.id);
  const own = S.me ? [...new Set(sp.events.filter(e => e.type === "STEP" && e.step < 9 && e.by === S.me.id).map(e => e.step))] : [];
  if (own.length) out.push("You signed step" + (own.length > 1 ? "s " + own.slice(0, -1).join(", ") + " and " + own[own.length - 1] : " " + own[0]) + " of this sample, so another QC / QA reviewer must release it.");
  if (mineC || mineI) out.push("You " + (mineC && mineI ? "corrected this record and investigated an exception on it" : mineC ? "made a correction on this record" : "investigated an exception on this record") + ", so another QC / QA reviewer must release it.");
  return out;
}
function stepView(sp) {
  const step = nextStep(sp);
  if (!step && closureOf(sp)) return formNotice(sp, voidOf(sp) ? "ban" : "archive", sp.id + " is " + (voidOf(sp) ? "voided" : "closed"), "No further steps can be recorded for a " + (voidOf(sp) ? "voided" : "closed") + " sample.");
  if (!step) return formNotice(sp, "check", "All 9 steps are complete", "The report for " + sp.id + " has been released. There is no step left to record.");
  if (canStep(step) && !siteOk(sp, step)) return formNotice(sp, "lock", "Step " + step.n + " is recorded at " + (step.n === 2 ? stepLoc(sp, 1) : stepLoc(sp, 7)), "You work at " + S.me.site + ". The " + TEAM_LABEL[step.role] + " there record this step.");
  if (!canStep(step)) return !S.canWrite ? formNotice(sp, "lock", "Read-only access", "You can view this sample but cannot sign steps in this workspace.") : formNotice(sp, "lock", "Step " + step.n + " is recorded by " + TEAM_LABEL[step.role], "You are signed in as " + ROLES[S.me.role].label + ".");
  const c = sp.condition || {}, fields = step.fields.map(fieldDef), notHolder = sp.custodian && sp.custodian !== S.me.id, id = sp.identity || {}, last = step.n === 9;
  const blocks = last ? releaseBlocks(sp) : [];
  const stPrev = c.storage ? sp.events.filter(e => e.type === "STEP" && e.values && e.values.storage).pop() : null;
  const defaults = { collectedAt: localDT(new Date()), site: fieldDef("site").options.includes(S.me.site) ? S.me.site : "", volume: c.volume, storage: c.storage, batchLot: "LOT-" + new Date().getFullYear() + "-" };
  const lastStep = sp.events.filter(e => e.type === "STEP").pop(), giver = lastStep ? lastStep.by : sp.custodian, holder = esc(isTeam(sp.custodian) ? uname(giver) : uname(sp.custodian)), nxTeam = STEPS[step.n] ? STEPS[step.n].role : null, selfGave = isTeam(sp.custodian) && giver === S.me.id, inTeam = isTeam(sp.custodian) && teamRole(sp.custodian) === S.me.role, teamName = isTeam(sp.custodian) ? esc(uname(sp.custodian)) : '';
  const body =
    (blocks.length ? '<div class="alert crit">' + ic("lock") + '<span><b>Release is blocked</b><ul class="blk">' + blocks.map(x => '<li>' + esc(x) + '</li>').join("") + '</ul>' +
      (() => { const mine = pendingReviews([sp]).filter(x => canCorrect() && x.e.by !== S.me.id && x.e.witness !== S.me.id); return mine.length ? '<span class="blkacts">' + mine.map(x => '<button type="button" class="btn sm" data-act="review" data-id="' + esc(sp.id) + '" data-seq="' + x.e.seq + '" data-back="step-' + esc(sp.id) + '">' + ic("shield") + (mine.length > 1 ? 'Review entry #' + x.e.seq : 'Review now') + '</button>').join("") + '</span>' : ''; })() + '</span></div>' : '') +
    (notHolder && !last ? '<div class="alert warn">' + ic("users") + '<span><b>Custody handover.</b> ' + (step.n === 2 && selfGave ? 'You registered this sample and printed its label. Confirm you have the labelled container before you collect.' : selfGave ? 'You signed step ' + lastStep.step + ' and passed this sample to the ' + teamName + '. ' + (inTeam ? 'Confirm you still have it.' : 'Confirm it is back with you.') : step.n === 2 ? holder + ' registered this sample and printed its label. Confirm you have the labelled container before you collect.' : isTeam(sp.custodian) ? holder + ' handed this sample to the ' + esc(uname(sp.custodian)) + '. Confirm you have it.' : 'This sample is with ' + holder + ' (' + esc(urole(sp.custodian, sp)) + '). Confirm you received it.') + '</span></div>' +
      '<fieldset class="rcpt"><legend>Receipt <span class="req">*</span></legend><label class="chk"><input type="radio" name="v-rcpt" value="yes"><span>' + (step.n === 2 && selfGave ? 'I have the labelled container for <b class="mono">' + esc(sp.id) + '</b>.' : selfGave ? (inTeam ? 'I still have this sample, with its label intact.' : 'I have this sample back from the ' + teamName + ', with its label intact.') : step.n === 2 ? 'I have the labelled container for <b class="mono">' + esc(sp.id) + '</b>, registered by <b>' + holder + '</b>.' : 'I have this sample, handed over by <b>' + holder + '</b>, with its label intact.') + '</span></label>' +
      '<label class="chk"><input type="radio" name="v-rcpt" value="no"><span>I do <b>not</b> have it.</span></label></fieldset>' +
      '<div id="rcpt-no" hidden><div class="alert crit">' + ic("lock") + '<span><b>You cannot record this step without the sample.</b> ' + (selfGave ? 'Check where you left it first.' : isTeam(sp.custodian) ? (inTeam ? 'Check with ' + holder + ', who handed it to your team, and with your colleagues first.' : 'Check with ' + holder + ' and the ' + teamName + ' first.') : 'Ask ' + holder + ' to hand it over to you first.') + ' If it is still missing, sign a <b>not-received report</b> below. Step ' + step.n + ' stays unsigned, QC / QA is alerted at once, and release is blocked until they investigate.</span></div>' +
        '<label class="fld full" style="margin-top:14px"><span>What did you check? <span class="req">*</span></span><textarea class="inp" id="v-missing" placeholder="Where you looked and who you asked, for example: not in the dispatch fridge; the Lab Technicians cannot find it"></textarea><small>At least 20 characters. It is signed and sealed into the custody log, the audit trail and the report.</small></label></div>' : '') +
    '<div id="step-main">' +
    (fields.length ? rsec("flask", "Sample data", "Readings and details captured at this step", '<div class="fg">' + fields.map(f => inputFor(f.key === "storage" && stPrev ? Object.assign({}, f, { hint: "Carried from step " + stPrev.step + " (" + stPrev.stepName + "). Change it only if the sample was moved to another condition." }) : f, defaults[f.key])).join("") + '</div><div id="temp-warn"></div>' +
      (stPrev && fields.some(f => f.key === "storage") ? '<div id="stor-chg" data-from="' + esc(c.storage) + '" hidden><div id="stor-msg"></div><label class="fld full"><span>Reason for the storage change <span class="req">*</span></span><textarea class="inp" id="v-storreason" placeholder="Why was the storage condition changed, and on whose instruction?"></textarea><small>At least 10 characters. It is signed with this step and shown in the custody log and the report.</small></label></div>' : '') +
      (c.volume !== undefined && fields.some(f => f.key === "volume") ? '<div id="vol-chg" data-from="' + esc(c.volume) + '" hidden><div id="vol-msg"></div><label class="fld full"><span>Reason for the higher volume <span class="req">*</span></span><textarea class="inp" id="v-volreason" placeholder="For example: cells resuspended in freezing medium"></textarea><small>At least 10 characters. It is signed with this step and shown in the custody log and the report.</small></label></div>' : ''))
      : '') +
    rsec("users", last ? "Release" : "Custody transfer", last ? "The report is released; the sample stays where it is" : "Where this step happened and who holds the sample next", '<div class="fg"><label class="fld"><span>Location of this step <span class="req">*</span></span><select class="inp" id="v-location">' + (() => { const opts = stepSites(step, sp), d = defaultLocation(step, sp); return siteOptions(opts.includes(d) ? d : opts[0], opts); })() + '</select></label>' +
      (last ? '<div class="fld"><span>Sent for release by</span><div class="inp ro">' + person(giver, urole(giver)) + '</div><small>Releasing the report does not move the sample.</small></div>'
        : '<div class="fld"><span>' + (step.n === 8 ? 'Send the record for release to' : 'Hand over to') + '</span><div class="inp ro">' + person("team:" + nxTeam, urole("team:" + nxTeam)) + '</div><small>' + (step.n === 8 ? 'The sample stays here with the Site Receivers. QC / QA reviews the record and releases the report (step 9).' : step.n === 7 ? 'The Site Receivers at the site you deliver to record step 8 (' + esc(STEPS[7].name) + ').' : 'Anyone in the ' + esc(TEAM_LABEL[nxTeam]) + ' team can pick it up for step ' + (step.n + 1) + ' (' + esc(STEPS[step.n].name) + ').') + '</small></div>') +
      '<div id="rem-wrap" class="full" hidden>' + inputFor(Object.assign({}, fieldDef("remarks"), { label: "Deviation remark", required: true, hint: "Describe the temperature deviation (at least 10 characters)" }), "") + '</div>' + '</div>' +
      (() => { const sc = S.scans.find(x => x.id === sp.id && x.ok && Date.now() - Date.parse(x.at) < 10 * 60000); return '<label class="chk"><input type="checkbox" id="v-labelcheck"' + (sc ? ' checked' : '') + '><span>I scanned or read the label and it matches <b class="mono">' + esc(sp.id) + '</b>.' + (sc ? ' <span class="faint">Ticked because you scanned this label ' + esc(ago(sc.at)) + '.</span>' : '') + '</span></label>'; })()) +
    '</div>' + rsec("pen", "Electronic signature", "21 CFR Part 11 signature for step " + step.n, signBlock(step.meaning));
  const nx = STEPS[step.n];
  const aside = '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("vial") + '</span><h2>Sample now</h2><span class="sub">Before this step</span></div><div class="props cond flat">' +
    fprop("user", "Custodian", person(sp.custodian, urole(sp.custodian, sp))) + fprop("pin", "Location", esc(sp.location || "—")) +
    fprop(/room|ambient/i.test(c.storage || "") ? "therm" : "snow", "Storage", esc(c.storage || "—")) + fprop("therm", "Temperature", c.temp !== undefined ? '<span class="num">' + esc(c.temp) + ' °C</span>' : "—") +
    fprop("flask", "Volume", c.volume !== undefined ? esc(c.volume) + " mL" : "—") + fprop("clock", "Time limit", slaCell(sp)) + '</div>' +
    '<div class="nextnote">' + ic("info") + '<span>' + (nx ? 'After you sign, step ' + nx.n + ' (' + esc(nx.name) + ') opens for the ' + esc(TEAM_LABEL[nx.role]) + '. Its time limit is ' + nx.slaHours + ' h.' : 'This is the final step. Signing releases the report and closes the chain.') + '</span></div></section>';
  return formShell({ key: "#step-" + sp.id, icon: "pen", title: "Record step " + step.n + ": " + esc(step.name), sub: id.sampleType || "Material not yet captured", chipLabel: "Sample", chipValue: sp.id,
    track: chainCard(sp, "Completed steps show who signed and when"), formIcon: "idcard", formTitle: "Step " + step.n + " · " + step.name, formSub: "Signed by you now", body, saveLabel: last ? "Sign and release" : "Sign and save", saveDisabled: blocks.length > 0, aside });
}
/* Fields that open on a fixed prefix (LOT-2026-, COI-2026-): the cursor always starts after it. */
function prefixCaret(el) {
  if (!el) return; const end = () => { const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) {} };
  let fresh = false; el.addEventListener("focus", () => { fresh = true; end(); setTimeout(end, 0); });
  el.addEventListener("mouseup", () => { if (fresh && el.selectionStart === el.selectionEnd) end(); fresh = false; });
}
function bindStep(spId) {
  const save = $("#dsave"); if (!save) return;
  $("#dform").addEventListener("submit", e => e.preventDefault());
  const step0 = nextStep(S.specimens.get(spId)), fields = step0.fields.map(fieldDef);
  prefixCaret($("#v-batchLot"));
  const tw = () => { const st = $("#v-storage"), tp = $("#v-temp"); if (!st || !tp) return; const bad = tp.value !== "" && st.value && !tempInRange(st.value, tp.value); const r = storageRange(st.value); { const rw = $("#rem-wrap"); if (rw) rw.hidden = !bad; } $("#temp-warn").innerHTML = bad ? '<div class="alert crit">' + ic("therm") + '<span><b>Out of range.</b> ' + esc(tp.value) + ' °C is outside ' + r.min + ' to ' + r.max + ' °C for ' + esc(st.value) + '. Describe it in Deviation remark below (at least 10 characters); the entry will be flagged.</span></div>' : ""; };
  /* "I do not have it" swaps the step form for a signed not-received report: same signature, different meaning. */
  const saveLbl = save.innerHTML, meaningDd = document.querySelectorAll("#dform .sign dd")[1], meaning0 = meaningDd ? meaningDd.textContent : "";
  const note = document.querySelector("#regpage .nextnote span"), note0 = note ? note.textContent : "";
  document.querySelectorAll('input[name="v-rcpt"]').forEach(r => r.addEventListener("change", () => { const no = $('input[name="v-rcpt"][value="no"]').checked, box = $("#rcpt-no"), main = $("#step-main");
    if (box) box.hidden = !no; if (main) main.hidden = no; formErr([]);
    save.innerHTML = no ? ic("alert") + "Sign not-received report" : saveLbl;
    if (meaningDd) meaningDd.textContent = no ? "Not received reported by" : meaning0;
    if (note) note.textContent = no ? "After you sign this report, step " + step0.n + " stays open. QC / QA must investigate the missing sample, and release is blocked until they do." : note0;
    if (no && $("#v-missing")) $("#v-missing").focus(); }));
  ["#v-storage", "#v-temp"].forEach(s => { const el = $(s); if (el) el.addEventListener("input", tw); });
  const sw = () => { const st = $("#v-storage"), box = $("#stor-chg"); if (!st || !box) return; const from = box.dataset.from, to = st.value, ch = !!to && to !== from; box.hidden = !ch; if (!ch) return;
    $("#stor-msg").innerHTML = isWarming(from, to) ? '<div class="alert crit">' + ic("snow") + '<span><b>Warmer than before.</b> This sample is stored ' + esc(from) + '. Moving it to ' + esc(to) + ' means it is no longer kept frozen. Give the reason below. The step will raise a critical exception, and QC / QA must investigate before the report can be released.</span></div>'
      : '<div class="alert info">' + ic("info") + '<span><b>Storage changes</b> from ' + esc(from) + ' to ' + esc(to) + '. Give the reason below.</span></div>'; };
  { const el = $("#v-storage"); if (el) { el.addEventListener("change", sw); el.addEventListener("input", sw); } }
  const vw = () => { const vo = $("#v-volume"), box = $("#vol-chg"); if (!vo || !box) return; const from = Number(box.dataset.from), to = Number(vo.value), up = vo.value !== "" && !isNaN(to) && to > from; box.hidden = !up; if (!up) return;
    $("#vol-msg").innerHTML = '<div class="alert info">' + ic("flask") + '<span><b>Volume is higher than before:</b> ' + esc(from) + ' mL at the last step, ' + esc(to) + ' mL now. A sample does not grow on its own, so give the reason below.</span></div>'; };
  { const el = $("#v-volume"); if (el) el.addEventListener("input", vw); }
  save.addEventListener("click", async () => {
    const sp = S.specimens.get(spId), step = nextStep(sp), errs = [], values = {};
    if (!step || step.n !== step0.n) { formErr(["Someone else has just signed step " + step0.n + " for this sample. Go back to the record to see the latest entry."]); return; }
    const notHolder = sp.custodian && sp.custodian !== S.me.id && step.n !== 9;
    const rc = $('input[name="v-rcpt"]:checked');
    if (notHolder && !rc) errs.push("Confirm you have the sample.");
    if (notHolder && rc && rc.value === "no") {
      const what = $("#v-missing") ? $("#v-missing").value.trim() : "", me = [];
      if (what.length < 20) me.push("Say what you checked and who you asked (at least 20 characters).");
      const pe0 = pinError(); if (pe0) me.push(pe0);
      formErr(me); if (me.length) return;
      const lastSigned = sp.events.filter(e => e.type === "STEP").pop();
      const rep = await commit(sp, { type: "MISSING", step: step.n, stepName: step.name, at: new Date().toISOString(), by: S.me.id, from: lastSigned ? lastSigned.by : sp.custodian, to: sp.custodian,
        location: lastSigned ? lastSigned.location : (sp.location || ""), meaning: "Not received reported by", values: {}, remarks: "", reason: what });
      if (rep) { toast("Not-received report signed for " + sp.id + ". QC / QA has a critical custody exception to investigate."); location.replace("#id-" + sp.id); }
      return;
    }
    fields.forEach(f => {
      let v = $("#v-" + f.key).value.trim();
      if (f.required && v === "") { errs.push(f.label + " is required."); return; } if (v === "") return;
      if (f.type === "number") { v = Number(v); if (isNaN(v)) { errs.push(f.label + " must be a number."); return; } if (f.key === "volume" && v <= 0) errs.push("Volume must be more than 0 mL."); if (f.key === "volume" && v > 1000) errs.push("A volume of " + v + " mL is not plausible for one sample. Check the unit (mL)."); if (f.key === "temp" && (v < -196 || v > 60)) errs.push("A reading of " + v + " °C is not possible for a sample in storage. Check the reading and its sign."); }
      if (f.type === "datetime") { const d = new Date(v); if (d > new Date(Date.now() + 5 * 60000)) errs.push("Collection time cannot be in the future."); else if (d < new Date(Date.parse(sp.createdAt) - 60000)) errs.push("Collection time cannot be before the sample was registered (" + fmtDT(sp.createdAt) + ")."); v = d.toISOString(); }
      if (f.key === "batchLot") { v = v.toUpperCase(); if (!/^LOT-\d{4}-\d{3,5}$/.test(v)) errs.push("Batch / Lot number must look like LOT-2026-0412."); else { const o = lotOwner(v, sp.id); if (o) errs.push(v + " is already the lot number of " + o + ". Each sample has its own lot number: check the label and the batch record."); } }
      values[f.key] = v;
    });
    if (step.n === 2) { values.site = $("#v-location").value; values.collectedAt = new Date().toISOString(); }
    const remarks = $("#rem-wrap") && $("#rem-wrap").hidden ? "" : $("#v-remarks").value.trim();
    if (values.temp !== undefined && values.temp >= -196 && values.temp <= 60 && !tempInRange(values.storage, values.temp) && remarks.length < 10) errs.push("The temperature is out of range: describe it in Deviation remark (at least 10 characters).");
    const stFrom = $("#stor-chg") ? $("#stor-chg").dataset.from : "", stChanged = !!stFrom && values.storage && values.storage !== stFrom, stWhy = stChanged ? $("#v-storreason").value.trim() : "";
    if (stChanged && stWhy.length < 10) errs.push("Give the reason for the storage change (at least 10 characters).");
    const voFrom = $("#vol-chg") ? Number($("#vol-chg").dataset.from) : null, voUp = voFrom !== null && typeof values.volume === "number" && values.volume > voFrom, voWhy = voUp ? $("#v-volreason").value.trim() : "";
    if (voUp && voWhy.length < 10) errs.push("Give the reason the volume is higher than at the last step (at least 10 characters).");
    if (step.n === 8) { const d7 = sp.events.filter(e => e.type === "STEP" && e.step === 7).pop(); if (d7 && $("#v-location").value !== d7.location) errs.push("This sample was delivered to " + d7.location + " at step 7. Administration is recorded where it was delivered."); }
    if (step.n === 9) releaseBlocks(sp).forEach(b => errs.push("Release is blocked: " + b));
    if (!$("#v-labelcheck").checked) errs.push("Confirm the label matches this sample.");
    const pe = pinError(); if (pe) errs.push(pe);
    formErr(errs); if (errs.length) return;
    const ev = { type: "STEP", step: step.n, stepName: step.name, at: new Date().toISOString(), by: S.me.id, from: sp.custodian || S.me.id, to: step.n === 9 ? (sp.custodian || S.me.id) : step.n === 8 ? "team:receiver" : "team:" + STEPS[step.n].role, location: $("#v-location").value, meaning: step.meaning, values, remarks, reason: "" };
    if (notHolder) ev.received = true;
    if (stChanged) { ev.storageFrom = stFrom; ev.storageReason = stWhy; }
    if (voUp) { ev.volumeFrom = voFrom; ev.volumeReason = voWhy; }
    const rec = await commit(sp, ev);
    if (rec) { toast("Step " + step.n + " (" + step.name + ") signed for " + sp.id + "."); location.replace("#id-" + sp.id); }
  });
  const first = $("#regpage .rbody input:not([type=checkbox]):not([type=radio]):not([disabled]), #regpage .rbody select"); if (first) first.focus({ preventScroll: true });
}

function correctView(sp) {
  if (!canCorrect()) return formNotice(sp, "lock", "Corrections need a QC / QA Reviewer or Administrator", "You are signed in as " + ROLES[S.me.role].label + ".");
  if (closureOf(sp)) return formNotice(sp, voidOf(sp) ? "ban" : "archive", sp.id + " is " + (voidOf(sp) ? "voided" : "closed"), "Its values stay as signed.");
  const id = sp.identity || {}, keys = ["sampleType", "batchLot", "site", "collectedAt"].filter(k => id[k] !== undefined && id[k] !== "");
  if (!keys.length) return formNotice(sp, "lock", "No locked fields yet", "Fields lock once they are captured at a signed step.");
  const pend = pendingCorrections(sp);
  const body = '<div class="alert warn">' + ic("lock") + '<span>Locked fields are never overwritten. The correction is a new signed entry that keeps the original value, the new value, who changed it, when and why. <b>It takes effect only after a different QC / QA Reviewer approves it.</b></span></div>' +
    (pend.length ? '<div class="alert info">' + ic("clock") + '<span>Awaiting QA review: ' + pend.map(e => esc(fieldDef(Object.keys(e.values)[0]).label)).join(", ") + '. A field with a pending correction cannot be corrected again until it is reviewed.</span></div>' : '') +
    rsec("sliders", "Change", "Pick the field, enter the corrected value and say why", '<div class="fg"><label class="fld"><span>Field <span class="req">*</span></span><select class="inp" id="c-field">' + keys.map(k => { const p = pend.some(e => e.values[k] !== undefined); return '<option value="' + k + '"' + (p ? ' disabled' : '') + '>' + esc(fieldDef(k).label) + (p ? ' (correction pending)' : '') + '</option>'; }).join("") + '</select></label><label class="fld"><span>Current value</span><input class="inp mono" id="c-old" disabled></label><div class="full" id="c-new"></div>' +
      '<label class="fld full"><span>Reason <span class="req">*</span></span><textarea class="inp" id="c-reason" placeholder="What was wrong, and which source document confirms the new value?"></textarea><small>At least 20 characters. QA reviews every correction.</small></label></div>') +
    rsec("pen", "Electronic signature", "21 CFR Part 11 signature for this correction", signBlock("Corrected by"));
  const aside = '<section class="card"><div class="ch tkh ach idh"><span class="hi">' + ic("idcard") + '</span><h2>Locked fields</h2><span class="sub">Values in effect</span></div><div class="props">' +
    keys.map(k => '<div class="prop"><span class="pk">' + ic(IDICON[k] || "info") + '<span>' + esc(fieldDef(k).label) + '</span></span><span class="v' + (k === "batchLot" ? " mono" : "") + '">' + (k === "sampleType" ? stype(id[k]) : esc(idShown(k, id[k]))) + '</span><span class="lk">' + ic("lock") + '</span></div>').join("") + '</div></section>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("shield") + '</span><h2>How corrections work</h2></div><ul class="howl"><li>' + ic("check") + '<span>The original value stays in effect until QA approves.</span></li><li>' + ic("check") + '<span>Your name, the time and the reason are sealed into the record.</span></li><li>' + ic("check") + '<span>You cannot review, investigate or release your own correction.</span></li></ul></section>';
  return formShell({ key: "#fix-" + sp.id, icon: "lock", title: "Correct a locked field", sub: "Audited correction for " + sp.id + (id.sampleType ? " · " + id.sampleType : ""), chipLabel: "Sample", chipValue: sp.id,
    track: "", formIcon: "sliders", formTitle: "Audited correction", formSub: "Signed by you now", body, saveLabel: "Sign correction", aside });
}
function bindCorrect(spId) {
  const save = $("#dsave"); if (!save) return;
  $("#dform").addEventListener("submit", e => e.preventDefault());
  const sp0 = S.specimens.get(spId);
  const sync = () => { const k = $("#c-field").value, v = sp0.identity[k]; $("#c-old").value = idShown(k, v); $("#c-new").innerHTML = inputFor(Object.assign({}, fieldDef(k), { label: "New value", hint: fieldDef(k).hint || "" }), k === "collectedAt" ? localDT(new Date(v)) : k === "batchLot" ? "LOT-" + new Date().getFullYear() + "-" : "", "cn-"); prefixCaret($("#cn-batchLot")); };
  $("#c-field").addEventListener("change", sync); sync();
  save.addEventListener("click", async () => {
    const sp = S.specimens.get(spId), k = $("#c-field").value, errs = []; let v = $("#cn-" + k).value.trim(); const reason = $("#c-reason").value.trim();
    if (!v) errs.push("Enter the new value.");
    if (k === "collectedAt" && v) { const d = new Date(v); if (d > new Date(Date.now() + 5 * 60000)) errs.push("Collection time cannot be in the future."); else if (d < new Date(Date.parse(sp.createdAt) - 60000)) errs.push("Collection time cannot be before the sample was registered."); else { const s2 = sp.events.find(e => e.type === "STEP" && e.step === 2); if (s2 && d > new Date(Date.parse(s2.at) + 60000)) errs.push("Collection time cannot be after step 2 (Collection) was signed, " + fmtDT(s2.at) + "."); } v = d.toISOString(); }
    if ((k === "batchLot") && v) v = v.toUpperCase();
    if (v && v === sp.identity[k]) errs.push("The new value is the same as the current one.");
    if (k === "batchLot" && v && !/^LOT-\d{4}-\d{3,5}$/.test(v)) errs.push("Batch / Lot number must look like LOT-2026-0412.");
    else if (k === "batchLot" && v && v !== sp.identity[k] && lotOwner(v, sp.id)) errs.push(v + " is already the lot number of " + lotOwner(v, sp.id) + ". Each sample has its own lot number.");
    if (pendingCorrections(sp).some(e => e.values[k] !== undefined)) errs.push(fieldDef(k).label + " already has a correction awaiting QA review.");
    if (reason.length < 20) errs.push("Give a reason of at least 20 characters.");
    const pe = pinError(); if (pe) errs.push(pe);
    formErr(errs); if (errs.length) return;
    const st = stepOfField(k);
    const rec = await commit(sp, { type: "CORRECTION", step: st.n, stepName: st.name, at: new Date().toISOString(), by: S.me.id, from: sp.custodian, to: sp.custodian, location: S.me.site, meaning: "Corrected by", values: { [k]: v }, old: { [k]: sp.identity[k] }, remarks: "", reason });
    if (rec) { toast(fieldDef(k).label + " correction on " + sp.id + " signed. It takes effect once another QC / QA Reviewer approves it."); location.replace("#id-" + sp.id); }
  });
}
const VOID_REASONS = ["Registered in error", "Duplicate registration", "Wrong material identified", "Collection did not take place", "Other"];
function voidView(sp) {
  const vd = voidOf(sp), id = sp.identity || {}, c = sp.condition || {};
  if (!canVoid()) return formNotice(sp, "lock", "Voiding a sample needs a QC / QA Reviewer or Administrator", "You are signed in as " + ROLES[S.me.role].label + ".");
  if (closeOf(sp)) return formNotice(sp, "archive", sp.id + " is already closed", closeLabel(closeOf(sp)) + " " + fmtDT(closeOf(sp).at) + " by " + uname(closeOf(sp).by) + ".");
  if (vd) return formNotice(sp, "ban", sp.id + " is already voided", "Voided " + fmtDT(vd.at) + " by " + uname(vd.by) + ".");
  if (sp.stage >= 9) return formNotice(sp, "lock", "A released report cannot be voided", "The chain for " + sp.id + " is complete. If a value is wrong, record a correction instead.");
  if (sp.stage >= 8) return formNotice(sp, "lock", "An administered sample cannot be voided", sp.id + " has been administered (step 8). If a value is wrong, record a correction; if the sample is gone, close it.");
  const last = sp.events.filter(e => e.type === "STEP").pop();
  const body = '<div class="alert warn">' + ic("alert") + '<span><b>Voiding cannot be undone.</b> ' + esc(sp.id) + ' leaves active lists, queues and time limits. Nothing is deleted: every signed entry stays in the audit trail together with this void.</span></div>' +
    rsec("ban", "Reason for voiding", "Why this COI ID must not continue", '<div class="fg"><label class="fld"><span>Reason <span class="req">*</span></span><select class="inp" id="x-why"><option value="">Select</option>' + VOID_REASONS.map(r => '<option>' + esc(r) + '</option>').join("") + '</select></label>' +
      '<label class="fld" id="x-dupw"><span>Duplicate of <span class="req">*</span></span><input class="inp mono" id="x-dup" value="COI-2026-" placeholder="COI-2026-0001" autocomplete="off" spellcheck="false"><small>The COI ID that stays active.</small></label>' +
      '<label class="fld full"><span>Details <span class="req">*</span></span><textarea class="inp" id="x-detail" placeholder="What happened, and which source document or record confirms it?"></textarea><small>At least 20 characters. QA reviews every void.</small></label></div>' +
      '<label class="chk"><input type="checkbox" id="x-confirm"><span>I confirm <b class="mono">' + esc(sp.id) + '</b> must not continue, and that the physical sample and its label are handled under the deviation procedure.</span></label>') +
    rsec("pen", "Electronic signature", "21 CFR Part 11 signature for this void", signBlock("Voided by"));
  const aside = '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("vial") + '</span><h2>Sample now</h2><span class="sub">Before voiding</span></div><div class="props cond flat">' +
    fprop("user", "Custodian", person(sp.custodian, urole(sp.custodian, sp))) + fprop("pin", "Location", esc(sp.location || "—")) +
    fprop("layers", "Last signed", last ? 'Step ' + last.step + ' · ' + esc(last.stepName) : "—") + fprop("clock", "Registered", esc(fmtDT(sp.createdAt))) +
    fprop("drop", "Material", stype(id.sampleType)) + '</div></section>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("shield") + '</span><h2>What voiding does</h2></div><ul class="howl">' +
    '<li>' + ic("check") + '<span>Removes the sample from active lists, queues and time limits. Exceptions already open stay open until QC / QA investigates them.</span></li>' +
    '<li>' + ic("check") + '<span>Keeps every signed entry, sealed, in the audit trail.</span></li>' +
    '<li>' + ic("check") + '<span>Never reissues the COI ID. Register the correct sample as a new ID.</span></li></ul></section>';
  return formShell({ key: "#void-" + sp.id, icon: "ban", title: "Void sample", sub: "Close " + sp.id + " without deleting it" + (id.sampleType ? " · " + id.sampleType : "") + " · " + sp.stage + " of 9 steps signed", chipLabel: "Sample", chipValue: sp.id,
    track: "", formIcon: "ban", formTitle: "Void " + sp.id, formSub: "Signed by you now", body, saveLabel: "Sign and void", saveClass: "dangerpri", saveIcon: "ban", aside });
}
function bindVoid(spId) {
  const save = $("#dsave"); if (!save) return;
  $("#dform").addEventListener("submit", e => e.preventDefault());
  const why = $("#x-why"), dupW = $("#x-dupw");
  prefixCaret($("#x-dup"));
  const sync = () => { dupW.style.display = why.value === "Duplicate registration" ? "" : "none"; };
  why.addEventListener("change", sync); sync();
  save.addEventListener("click", async () => {
    const sp = S.specimens.get(spId), errs = [], w = why.value, det = $("#x-detail").value.trim(); let dup = null;
    if (!w) errs.push("Choose why the sample is being voided.");
    if (w === "Duplicate registration") {
      dup = normalizeId($("#x-dup").value); const other = dup && S.specimens.get(dup);
      if (!dup) errs.push("Enter the COI ID this sample duplicates.");
      else if (dup === sp.id) errs.push("A sample cannot be a duplicate of itself.");
      else if (!other) errs.push("No sample with ID " + dup + " is registered.");
      else if (closureOf(other)) errs.push(dup + " is itself closed or voided. Enter the COI ID that stays active.");
    }
    if (det.length < 20) errs.push("Give details of at least 20 characters.");
    if (!$("#x-confirm").checked) errs.push("Confirm that " + sp.id + " must not continue.");
    { const pe = pinError(); if (pe) errs.push(pe); }
    formErr(errs); if (errs.length) return;
    const st = STEPS[Math.max(1, sp.stage) - 1];
    const reason = w + (dup ? " of " + dup : "") + ". " + det.replace(/\s+/g, " ") + (/[.!?]$/.test(det) ? "" : ".");
    const rec = await commit(sp, { type: "VOID", step: sp.stage, stepName: st.name, at: new Date().toISOString(), by: S.me.id, from: sp.custodian, to: sp.custodian, location: S.me.site, meaning: "Voided by", values: {}, remarks: "", reason, voidCode: w, duplicateOf: dup });
    if (rec) { toast(sp.id + " voided. Its full record stays in the audit trail."); location.replace("#id-" + sp.id); }
  });
  why.focus({ preventScroll: true });
}

/* ---------- close sample: used up, destroyed or lost ---------- */
const DISPOSAL = ["Autoclave, then biohazard waste", "Incineration", "Chemical inactivation, then biohazard waste", "Returned to sponsor"];
function closeView(sp) {
  const cl = closureOf(sp), id = sp.identity || {}, c = sp.condition || {};
  if (cl) return formNotice(sp, cl.type === "VOID" ? "ban" : "archive", sp.id + " is already closed", closeLabel(cl) + " " + fmtDT(cl.at) + " by " + uname(cl.by) + ".");
  if (sp.stage >= 9) return formNotice(sp, "lock", "A released report cannot be closed here", "The chain for " + sp.id + " is complete.");
  if (!canClose(sp)) return formNotice(sp, "lock", "Closing needs the person holding the sample, a QC / QA Reviewer or an Administrator", sp.id + " is held by " + uname(sp.custodian) + ". You are signed in as " + ROLES[S.me.role].label + ".");
  const last = sp.events.filter(e => e.type === "STEP").pop();
  const witnesses = Object.keys(ROLES).map(r => '<optgroup label="' + esc(ROLES[r].label) + '">' + USERS.filter(u => u.role === r && u.id !== S.me.id).map(u => '<option value="' + u.id + '">' + esc(u.name) + '</option>').join("") + '</optgroup>').join("");
  const body = '<div class="alert info">' + ic("archive") + '<span><b>Closing records what happened to the physical sample.</b> ' + esc(sp.id) + ' moves to Closed and leaves active lists, queues and time limits. Nothing is deleted: every signed entry stays in the audit trail with this closure.</span></div>' +
    rsec("archive", "What happened", "Used up, destroyed or lost, with the evidence", '<div class="fg">' +
      '<label class="fld full"><span>Reason <span class="req">*</span></span><select class="inp" id="k-why"><option value="">Select</option>' + CLOSE_REASONS.map(r => '<option>' + esc(r.v) + '</option>').join("") + '</select></label>' +
      '<label class="fld" id="k-volw"><span>Volume at closure <span class="req">*</span></span><div class="unit"><input class="inp num" type="number" step="0.1" min="0" id="k-vol" value=""><em>mL</em></div><small>' + (c.volume !== undefined ? "Last recorded " + esc(c.volume) + " mL. " : "") + 'Enter 0 if nothing is left.</small></label>' +
      '<label class="fld" id="k-dispw"><span>Disposal method <span class="req">*</span></span><select class="inp" id="k-disp"><option value="">Select</option>' + DISPOSAL.map(d => '<option>' + esc(d) + '</option>').join("") + '</select></label>' +
      '<label class="fld" id="k-devw"><span>Deviation reference <span class="req">*</span></span><input class="inp mono" id="k-dev" value="' + esc(nextDevRef()) + '" autocomplete="off" spellcheck="false"><small>Next free number, issued by ' + APP + '. Change it if your quality system issued another.</small></label>' +
      '<label class="fld" id="k-witw"><span>Witnessed by <span class="req">*</span></span><select class="inp" id="k-wit"><option value="">Select</option>' + witnesses + '</select><small>A second person who saw the destruction.</small></label>' +
      '<label class="fld" id="k-wpinw"><span>Witness PIN <span class="req">*</span></span><input class="inp mono" type="password" inputmode="numeric" id="k-wpin" maxlength="8" autocomplete="off" placeholder="••••" style="max-width:180px"><small>The witness enters their own PIN to co-sign.</small></label>' +
      '<label class="fld"><span>Location <span class="req">*</span></span><select class="inp" id="k-loc">' + siteOptions(sp.location || S.me.site, [sp.location || S.me.site]) + '</select><small>Where the sample was last recorded.</small></label>' +
      '<label class="fld full"><span>Details <span class="req">*</span></span><textarea class="inp" id="k-detail" placeholder="What happened, when, and which record confirms it?"></textarea><small>At least 20 characters. QA reviews every closure.</small></label></div>' +
      '<label class="chk"><input type="checkbox" id="k-confirm"><span>I confirm the physical sample <b class="mono">' + esc(sp.id) + '</b> is no longer available for use.</span></label>') +
    rsec("pen", "Electronic signature", "21 CFR Part 11 signature for this closure", signBlock("Closed by"));
  const aside = '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("vial") + '</span><h2>Sample now</h2><span class="sub">Before closing</span></div><div class="props cond flat">' +
    fprop("user", "Custodian", person(sp.custodian, urole(sp.custodian, sp))) + fprop("pin", "Location", esc(sp.location || "—")) +
    fprop("layers", "Last signed", last ? 'Step ' + last.step + ' · ' + esc(last.stepName) : "—") + fprop("flask", "Volume", c.volume !== undefined ? esc(c.volume) + " mL" : "—") +
    fprop(/room|ambient/i.test(c.storage || "") ? "therm" : "snow", "Storage", esc(c.storage || "—")) + fprop("drop", "Sample type", stype(id.sampleType)) + '</div></section>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("shield") + '</span><h2>Close or void?</h2></div><ul class="howl">' +
    '<li>' + ic("archive") + '<span><b>Close</b> when a real sample was used up, destroyed or lost. Its steps stay valid.</span></li>' +
    '<li>' + ic("ban") + '<span><b>Void</b> when the COI ID should never have existed, such as a duplicate registration.</span></li>' +
    '<li>' + ic("check") + '<span>Both keep every signed entry and appear under Closed in the registry.</span></li></ul></section>';
  return formShell({ key: "#close-" + sp.id, icon: "archive", title: "Close sample", sub: "Record that " + sp.id + " was used up, destroyed or lost" + (id.sampleType ? " · " + id.sampleType : "") + " · " + sp.stage + " of 9 steps signed", chipLabel: "Sample", chipValue: sp.id,
    track: "", formIcon: "archive", formTitle: "Close " + sp.id, formSub: "Signed by you now", body, saveLabel: "Sign and close", saveIcon: "archive", aside });
}
function bindClose(spId) {
  const save = $("#dsave"); if (!save) return;
  $("#dform").addEventListener("submit", e => e.preventDefault());
  const why = $("#k-why"), rule = () => CLOSE_REASONS.find(r => r.v === why.value) || null;
  const show = (sel, on) => { $(sel).style.display = on ? "" : "none"; };
  const sync = () => { const r = rule();
    show("#k-volw", !r || r.vol); show("#k-dispw", !!r && r.kind === "Destroyed"); show("#k-devw", !!r && r.dev); show("#k-witw", !!r && r.witness); show("#k-wpinw", !!r && r.witness);
    if (r && r.kind === "Used up" && $("#k-vol").value === "") $("#k-vol").value = "0"; };
  why.addEventListener("change", sync); sync();
  save.addEventListener("click", async () => {
    const sp = S.specimens.get(spId), r = rule(), errs = [], det = $("#k-detail").value.trim();
    let vol = null, disposal = null, deviation = null, witness = null;
    if (!r) errs.push("Choose what happened to the sample.");
    if (r && r.vol) { const raw = $("#k-vol").value.trim(); vol = Number(raw);
      if (raw === "" || isNaN(vol)) errs.push("Enter the volume at closure (0 if nothing is left).");
      else if (vol < 0) errs.push("Volume cannot be negative.");
      else if (sp.condition && sp.condition.volume !== undefined && vol > Number(sp.condition.volume)) errs.push("Volume at closure cannot be more than the last recorded " + sp.condition.volume + " mL.");
      else if (r.kind === "Used up" && vol !== 0) errs.push("A used-up sample has 0 mL left. Choose another reason if some remains."); }
    if (r && r.kind === "Destroyed") { disposal = $("#k-disp").value; if (!disposal) errs.push("Choose the disposal method."); }
    if (r && r.dev) { deviation = $("#k-dev").value.trim().toUpperCase(); if (!deviation) errs.push("Enter the deviation reference."); else if (!/^DEV-\d{4}-\d{3,5}$/.test(deviation)) errs.push("Deviation reference must look like DEV-2026-0131."); }
    if (r && r.witness) { witness = $("#k-wit").value; if (!witness) errs.push("Choose who witnessed the destruction."); else if (witness === S.me.id) errs.push("The witness must be someone other than you."); else { const wp = $("#k-wpin"), we = checkPin(witness, wp.value, "witness"); if (we) { errs.push(we); wp.value = ""; } } }
    if (det.length < 20) errs.push("Give details of at least 20 characters.");
    if (!$("#k-confirm").checked) errs.push("Confirm the sample is no longer available for use.");
    { const pe = pinError(); if (pe) errs.push(pe); }
    formErr(errs); if (errs.length) return;
    const st = STEPS[Math.max(1, sp.stage) - 1];
    const reason = r.v + ". " + det.replace(/\s+/g, " ") + (/[.!?]$/.test(det) ? "" : ".");
    const rec = await commit(sp, { type: "CLOSE", step: sp.stage, stepName: st.name, at: new Date().toISOString(), by: S.me.id, from: sp.custodian, to: sp.custodian, location: $("#k-loc").value, meaning: "Closed by",
      values: vol === null ? {} : { volume: vol }, remarks: "", reason, closeCode: r.v, disposal, deviation, witness, witnessSigned: witness ? true : null });
    if (rec) { toast(sp.id + " closed (" + r.kind.toLowerCase() + "). It is listed under Closed and stays in the audit trail."); location.replace("#id-" + sp.id); }
  });
  why.focus({ preventScroll: true });
}

/* ---------- toast + boot ---------- */
let toastT;
function toast(msg, err) { $("#toast-root").innerHTML = '<div class="toast ' + (err ? "err" : "") + '" role="status">' + ic(err ? "alert" : "check") + '<span>' + esc(msg) + '</span></div>'; clearTimeout(toastT); toastT = setTimeout(() => { $("#toast-root").innerHTML = ""; }, 4500); }

/* The demo record set is a snapshot in time: as days pass, its in-process samples cross their SLA and
   the dashboard fills with "overdue" exceptions. When the shared workspace still holds only untouched demo
   records (no entry signed by a real account) and more than the 2 scripted overdue cases show, re-anchor
   the demo timeline to now. Any record signed by a person stops this for good. */
let demoRefreshDone = false;
function maybeRefreshDemo(docs) {
  if (demoRefreshDone || S.mode !== "shared" || !S.canWrite || docs.length !== 100) return;
  if (!docs.every(d => /^COI-2026-0\d{3}$/.test(d.id) && Array.isArray(d.events) && d.events.every(e => !e.account))) return;
  const overdue = docs.reduce((n, d) => n + flagsFor(d, Date.now()).filter(f => f.code === "OVERDUE").length, 0);
  if (overdue <= 2) return;
  demoRefreshDone = true;
  if (S.me) toast("Refreshing the demo timeline to today…");
  seedDemo(true, true);
}

async function boot() {
  let db = null, user = null;
  if (window.claude && typeof window.claude.use === "function") {
    try { [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]); } catch (e) { db = null; }
    try { S.downloads = await window.claude.use("downloads"); } catch (e) { S.downloads = null; }
  }
  if (db) {
    S.mode = "shared"; S.store = sharedStore(db);
    if (user) { try { S.account = await user.id(); } catch (e) {} try { if ((await user.can("data.write")) === false) S.canWrite = false; } catch (e) {} }
  } else { S.mode = "local"; S.store = localStore(); }
  const slowTimer = setTimeout(() => { if (!S.loaded) { S.slow = true; render(); } }, 10000);
  S.store.onSpecimens((docs, meta) => {
    S.specimens = new Map(docs.map(d => [d.id, d]));
    if (!meta || !meta.fromCache) { S.loaded = true; S.slow = false; clearTimeout(slowTimer); } else if (docs.length) S.loaded = true;
    render();
    if (S.loaded && !(meta && meta.fromCache)) maybeRefreshDemo(docs);
  }, e => { S.loaded = true; clearTimeout(slowTimer); toast("Could not load records (" + (e && e.code) + "). Reopen the page to retry.", true); render(); });
  S.store.onFields((fields, history) => { S.fields = Array.isArray(fields) && fields.length ? mergeFields(fields) : DEFAULT_FIELDS; S.fieldsHistory = Array.isArray(history) ? history : []; render(); });
  startIdleWatch();
  /* A new visit always opens on the sign-in page; a refresh in the same open tab keeps the user signed in. */
  let tabUser = null; try { tabUser = sessionStorage.getItem("ils-signed-in"); } catch (e) {}
  if (tabUser === "1") tabUser = lsGet("ils-persona"); /* tabs signed in before this change */
  if (tabUser && UMAP[tabUser]) S.me = UMAP[tabUser];
  let fitT; window.addEventListener("resize", () => { clearTimeout(fitT); fitT = setTimeout(fitReport, 80); });
  window.addEventListener("hashchange", () => { closeDrawer(); render(); window.scrollTo(0, 0); });
  document.addEventListener("keydown", e => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && S.me) { e.preventDefault(); const s = $("#gsearch"); if (s) s.focus(); } });
  setInterval(() => { const c = $("#clock"); if (c) c.innerHTML = clockHtml(); }, 30000);
  render();
}
