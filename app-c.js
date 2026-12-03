/* CustodyTrail — part C: exception investigations, QA review, chain of custody report, label printing,
   configuration change log, inactivity sign-out, and boot. */
"use strict";

const canSeeConfig = () => !!S.me && (S.me.role === "admin" || S.me.role === "qa");
const REVIEWABLE = ["CORRECTION", "VOID", "CLOSE"];
const pendingCorrections = sp => (sp.events || []).filter(e => e.type === "CORRECTION" && !reviewOfEntry(sp, e.seq));
/* Older entries carried "... approved by" as the meaning of the author's own signature; show what it means. */
const MEANING_FIX = { "Correction approved by": "Corrected by", "Investigation approved by": "Investigated by" };
const meaningOf = e => MEANING_FIX[e.meaning] || e.meaning;
/* A custody gap: the signer said they did not receive the sample, or (older records) the holder does not match. */
const isGap = (e, prev) => !!e && e.type === "STEP" && (e.received === false || (!!prev && prev.to !== e.from));
function gapStepOf(sp) { let prev = null; for (const e of sp.events) { if (e.type !== "STEP") continue; if (isGap(e, prev)) return e.step; prev = e; }
  /* A "not received" report marks its step until that step is finally signed with the sample in hand. */
  const miss = sp.events.filter(e => e.type === "MISSING").pop();
  return miss && !sp.events.some(e => e.type === "STEP" && e.step === miss.step) ? miss.step : null; }
const missingOf = (sp, f) => f && /^MISSING-/.test(f.key || "") ? (sp.events || []).find(e => "MISSING-" + e.seq === f.key) || null : null;
/* Hours a step was signed after its time limit, measured from the previous step's signature. */
function lateHours(e, all) {
  if (!e || e.type !== "STEP" || e.step < 2) return 0;
  const prev = all.filter(x => x.type === "STEP" && x.step === e.step - 1).pop(); if (!prev) return 0;
  const h = (Date.parse(e.at) - Date.parse(prev.at)) / 3600000 - STEPS[e.step - 1].slaHours;
  return h > 0 ? Math.max(1, Math.round(h)) : 0;
}
const lateBadge = (e, all) => { const h = lateHours(e, all); return h ? '<span class="badge b-amber" title="Time limit ' + STEPS[e.step - 1].slaHours + ' h from step ' + (e.step - 1) + '">Signed ' + h + ' h late</span>' : ''; };
/* Material in effect when an entry was signed (a correction counts once approved). */
function materialAt(sp, seq) {
  const ok = new Set(sp.events.filter(e => e.type === "REVIEW" && e.outcome === "Approved" && e.seq <= seq).map(e => e.reviewOf)); let v = "";
  for (const e of sp.events) { if (e.seq > seq) break; if (e.values && e.values.sampleType !== undefined && (e.type === "STEP" || ok.has(e.seq))) v = e.values.sampleType; }
  return v;
}

/* ---------- signing PIN: five wrong tries lock signing and sign-in for five minutes ---------- */
const PIN_MAX = 5, PIN_LOCK_MS = 5 * 60000, PINMEM = {};
function pinState(uid) { try { const v = JSON.parse(localStorage.getItem("ct-pin-" + uid) || "null"); if (v) return v; } catch (e) {} return PINMEM[uid] || { n: 0, until: 0 }; }
function pinSave(uid, st) { PINMEM[uid] = st; try { localStorage.setItem("ct-pin-" + uid, JSON.stringify(st)); } catch (e) {} }
function checkPin(uid, val, ctx) {
  const st = pinState(uid), now = Date.now(), who = ctx === "witness" ? "The witness's " : "";
  if (st.until > now) { const m = Math.ceil((st.until - now) / 60000); return (ctx === "witness" ? uname(uid) + "'s PIN is" : "Signing and sign-in are") + " locked after " + PIN_MAX + " wrong PINs. Try again in " + m + " minute" + (m === 1 ? "" : "s") + "."; }
  if (!val) return ctx === "login" ? "Enter your PIN." : ctx === "witness" ? "The witness must enter their PIN to co-sign." : "Enter your PIN to sign.";
  if (val === DEMO_PIN) { if (st.n) pinSave(uid, { n: 0, until: 0 }); return ""; }
  const n = (st.n || 0) + 1;
  if (n >= PIN_MAX) { pinSave(uid, { n: 0, until: now + PIN_LOCK_MS }); return ctx === "witness" ? uname(uid) + "'s PIN was wrong " + PIN_MAX + " times. " + uname(uid) + "'s signing and sign-in are locked for 5 minutes." : "PIN was wrong " + PIN_MAX + " times. Signing and sign-in are locked for 5 minutes."; }
  pinSave(uid, { n, until: 0 }); const left = PIN_MAX - n;
  return (ctx === "login" ? "That PIN is not correct." : ctx === "witness" ? "The witness's PIN is not correct." : "The PIN is not correct, so the signature was not applied.") + " " + left + " attempt" + (left === 1 ? "" : "s") + " left.";
}
function pinError(sel) { const el = $(sel || "#sig-pin"), m = checkPin(S.me.id, el ? el.value : "", "sign"); if (m && el) el.value = ""; return m; }
const reviewOfEntry = (sp, seq) => (sp.events || []).find(e => e.type === "REVIEW" && e.reviewOf === seq) || null;
function pendingReviews(arr) {
  const out = []; (arr || list()).forEach(s => (s.events || []).forEach(e => { if (REVIEWABLE.includes(e.type) && !reviewOfEntry(s, e.seq)) out.push({ s, e }); }));
  return out.sort((a, b) => a.e.at.localeCompare(b.e.at));
}
function resolvedEntries() {
  const out = []; list().forEach(s => (s.events || []).forEach(e => { if (e.type === "INVESTIGATION" || e.type === "REVIEW") out.push({ s, e }); }));
  return out.sort((a, b) => b.e.at.localeCompare(a.e.at));
}
const entryTitle = e => e.type === "CORRECTION" ? "Correction · " + fieldDef(Object.keys(e.values || {})[0] || "sampleType").label
  : e.type === "VOID" ? "Sample voided" : e.type === "CLOSE" ? "Sample closed · " + closeLabel(e)
  : e.type === "MISSING" ? "Not received · step " + e.step + " (" + e.stepName + ")"
  : e.type === "INVESTIGATION" ? "Investigation · " + (FLAGNAME[e.flagCode] || "Exception") : e.type === "REVIEW" ? "QA review · " + e.outcome : e.stepName;
const entrySummary = e => {
  if (e.type === "CORRECTION") { const k = Object.keys(e.values || {})[0]; return idShown(k, (e.old || {})[k]) + " → " + idShown(k, (e.values || {})[k]) + ". " + (e.reason || ""); }
  return e.reason || "";
};
const BASE_KEYS = ["type", "step", "stepName", "at", "by", "from", "to", "location", "meaning", "values", "remarks", "reason", "account", "seq", "prevHash", "hash"];
function eventDetails(e) { const o = {}; Object.keys(e).forEach(k => { if (!BASE_KEYS.includes(k) && e[k] !== null && e[k] !== undefined && e[k] !== "") o[k] = e[k]; }); return Object.keys(o).length ? JSON.stringify(o) : ""; }

/* ---------- write gates for QA entries (called from writeAllowed) ---------- */
function reviewDenied(sp, ev) {
  if (!canCorrect()) return "QA review needs a QC / QA Reviewer or Administrator.";
  const t = (sp.events || []).find(x => x.seq === ev.reviewOf);
  if (!t || !REVIEWABLE.includes(t.type)) return "Only corrections, voids and closures are reviewed.";
  if (t.by === S.me.id) return "You made this entry. A different QC / QA Reviewer or Administrator must review it.";
  if (t.witness === S.me.id) return "You witnessed this closure. A different QC / QA Reviewer or Administrator must review it.";
  if (reviewOfEntry(sp, ev.reviewOf)) return "This entry has already been reviewed.";
  return "";
}
function investigationDenied(sp, ev) {
  if (!canCorrect()) return "Investigations need a QC / QA Reviewer or Administrator.";
  const f = flagsFor(sp, Date.now()).find(x => x.key === ev.flagKey);
  if (!f) return "This exception is already resolved or no longer open.";
  const st = (sp.events || []).find(x => x.type === "STEP" && x.step === f.step), miss = missingOf(sp, f);
  if (miss && (miss.by === S.me.id || miss.from === S.me.id)) return "You are part of this missing handover. A different QC / QA Reviewer or Administrator must investigate it.";
  if (!miss && f.code !== "REVIEW" && st && st.by === S.me.id) return "You signed the step that raised this exception. A different QC / QA Reviewer or Administrator must investigate it.";
  if (f.code === "REVIEW") { const r = (sp.events || []).find(x => x.type === "REVIEW" && "REVIEW-" + x.reviewOf === f.key); if (r && r.by === S.me.id) return "You recorded the review that raised this exception. A different QC / QA Reviewer or Administrator must investigate it.";
    const t = r && (sp.events || []).find(x => x.seq === r.reviewOf); if (t && t.by === S.me.id) return "You made the entry that was not approved. A different QC / QA Reviewer or Administrator must investigate it."; }
  return "";
}

/* ---------- record page pieces ---------- */
function reviewChip(e, sp) {
  if (!sp) return "";
  const r = reviewOfEntry(sp, e.seq);
  if (r) return r.outcome === "Approved" ? '<span class="badge b-jade" title="Reviewed by ' + esc(uname(r.by)) + ', ' + esc(fmtDT(r.at)) + '">' + ic("check") + 'QA approved</span>' : '<span class="badge b-rose" title="Reviewed by ' + esc(uname(r.by)) + ', ' + esc(fmtDT(r.at)) + '">Not approved</span>';
  return '<span class="badge b-amber">Awaiting QA review</span>' + (canCorrect() && e.by !== S.me.id && e.witness !== S.me.id ? '<button class="btn sm" data-act="review" data-id="' + esc(sp.id) + '" data-seq="' + e.seq + '">' + ic("shield") + 'Review</button>' : '');
}
function reviewBanner(sp) {
  const n = pendingReviews([sp]).length; if (!n) return "";
  return '<div class="alert info">' + ic("shield") + '<span><b>Awaiting QA review.</b> ' + n + ' correction, void or closure entr' + (n === 1 ? "y has" : "ies have") + ' not been reviewed yet' + (isActive(sp) ? '. Release is blocked until QC / QA reviews ' + (n === 1 ? "it" : "them") : '') + '.</span></div>';
}
function qaEntry(e, all) {
  const inv = e.type === "INVESTIGATION", t = inv ? null : all.find(x => x.seq === e.reviewOf);
  const dv = (icon, label, val, mono) => '<div class="dv"><span class="dic">' + ic(icon) + '</span><span class="dt"><span>' + esc(label) + '</span><b' + (mono ? ' class="mono"' : '') + '>' + esc(val) + '</b></span></div>';
  const data = inv ? dv("alert", "Exception", e.flagText || FLAGNAME[e.flagCode]) + dv("search", "Root cause", e.rootCause) + dv("check", "Outcome", e.outcome) + (e.deviation ? dv("layers", "Deviation", e.deviation, true) : '') + (e.capa ? dv("pen", "Corrective action", e.capa) : '')
    : dv("layers", "Entry reviewed", "#" + e.reviewOf + (t ? " · " + entryTitle(t) : "")) + dv(e.outcome === "Approved" ? "check" : "alert", "Decision", e.outcome);
  return '<div class="te qa' + (!inv && e.outcome !== "Approved" ? " rej" : "") + '"><span class="o">' + ic(inv ? "search" : "shield") + '</span><div class="tcard"><div class="hd"><h3>' + esc(entryTitle(e)) + '</h3><span class="seq">#' + e.seq + '</span><time datetime="' + esc(e.at) + '">' + ic("cal") + esc(fmtDT(e.at)) + '</time></div>' +
    '<div class="by">' + av(e.by, "sm") + '<span>' + esc(meaningOf(e)) + ' <b>' + esc(uname(e.by)) + '</b> · ' + esc(urole(e.by)) + '</span></div>' +
    '<div class="data fx">' + data + '</div>' +
    '<div class="rem">' + ic("info") + '<span><b>' + (inv ? "Summary" : "Comment") + '</b>' + esc(e.reason) + '</span></div>' +
    '<div class="sig"><span class="ok"><i class="okc">' + ic("check") + '</i>E-signature verified</span><span class="hs">' + ic("link") + '<span class="seal mono" title="' + esc(e.hash) + '">' + esc(e.hash.slice(0, 20)) + '…</span></span></div></div></div>';
}
/* Custody report preview: the A4 sheet keeps its print size and is zoomed down to fit narrow screens, so it reads as the real page. */
function fitReport() {
  const st = document.querySelector(".rp-stage"), sh = st && st.querySelector(".rp-sheet"); if (!sh) return;
  sh.style.zoom = ""; const cs = getComputedStyle(st), room = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2, w = sh.offsetWidth;
  if (w > room && room > 0) sh.style.zoom = String(Math.max(0.35, room / w));
}
function auditQaRow(x) {
  const e = x.e, inv = e.type === "INVESTIGATION", rej = !inv && e.outcome !== "Approved";
  return '<tr class="rowlink" data-open="' + x.s.id + '"><td class="a-time"><b>' + esc(new Date(e.at).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false })) + '</b><span>IST</span></td>' +
    '<td class="idcell"><b>' + esc(x.s.id) + '</b><span>' + esc((x.s.identity || {}).sampleType || "") + '</span></td>' +
    '<td class="a-entry"><div class="aen"><span class="asn q' + (rej ? " r" : "") + '">' + ic(inv ? "search" : "shield") + '</span><div><b>' + esc(inv ? "Investigation" : "QA review") + '</b><span>' + esc(inv ? (FLAGNAME[e.flagCode] || "Exception") : "Entry #" + e.reviewOf + " · " + e.outcome) + '</span></div></div></td>' +
    '<td class="a-by">' + person(e.by, urole(e.by)) + '</td>' +
    '<td class="a-xfer"><div class="xf vo">' + esc(inv ? e.outcome : e.outcome) + '</div><div class="xl"><span title="' + esc(e.reason) + '">' + esc(e.reason) + '</span></div></td>' +
    '<td class="a-seal"><span class="sealok" title="SHA-256 ' + esc(e.hash) + '">' + ic("check") + '<span>' + esc(e.hash.slice(0, 8)) + '</span></span></td></tr>';
}

/* ---------- exceptions page: QA review and resolved tabs ---------- */
function qaRowCell(cls, icon, title, text) { return '<td class="sev ' + cls + '"><div class="sevw"><span class="sx">' + ic(icon) + '</span><div class="sevc"><b>' + esc(title) + '</b><div class="sevt" title="' + esc(text) + '">' + esc(text) + '</div></div></div></td>'; }
function reviewTable(rows) {
  if (!rows.length) return '<div class="empty"><div class="ill">' + ic("check") + '</div><h3>Nothing awaits QA review</h3><p>Every correction, void and closure has been reviewed.</p></div>';
  return '<div class="tw"><table class="exc full"><thead><tr><th>Entry</th><th>Sample</th><th class="hide-md">Made by</th><th class="hide-md">When</th><th class="xact"><span class="sr-only">Action</span></th></tr></thead><tbody>' +
    rows.map(x => '<tr class="rowlink" data-open="' + x.s.id + '">' + qaRowCell("warn", x.e.type === "CORRECTION" ? "pen" : x.e.type === "VOID" ? "ban" : "archive", entryTitle(x.e), entrySummary(x.e)) +
      '<td class="idcell"><b>' + esc(x.s.id) + '</b><span>' + esc((x.s.identity || {}).sampleType || "") + '</span></td><td class="hide-md cust">' + person(x.e.by, urole(x.e.by)) + '</td><td class="hide-md muted nw">' + ago(x.e.at) + '</td>' +
      '<td class="xact">' + (canCorrect() ? (x.e.by === S.me.id || x.e.witness === S.me.id ? '<span class="faint xnote">Another reviewer needed</span>' : '<button class="btn sm" data-act="review" data-id="' + esc(x.s.id) + '" data-seq="' + x.e.seq + '">' + ic("shield") + 'Review</button>') : '<span class="faint xnote">QC / QA reviews</span>') + '</td></tr>').join("") + '</tbody></table></div>';
}
function resolvedTable(rows) {
  if (!rows.length) return '<div class="empty"><div class="ill">' + ic("shield") + '</div><h3>No investigations or reviews yet</h3><p>Signed investigations and QA reviews appear here.</p></div>';
  return '<div class="tw"><table class="exc full"><thead><tr><th>Entry</th><th>Sample</th><th class="hide-md">Signed by</th><th class="hide-md">When</th><th class="xact">Outcome</th></tr></thead><tbody>' +
    rows.map(x => { const inv = x.e.type === "INVESTIGATION", rej = !inv && x.e.outcome !== "Approved";
      return '<tr class="rowlink" data-open="' + x.s.id + '">' + qaRowCell(rej ? "crit" : "ok", inv ? "search" : "shield", entryTitle(x.e), (inv ? (x.e.flagText || "") + ". " : "Entry #" + x.e.reviewOf + ". ") + x.e.reason) +
        '<td class="idcell"><b>' + esc(x.s.id) + '</b><span>' + esc((x.s.identity || {}).sampleType || "") + '</span></td><td class="hide-md cust">' + person(x.e.by, urole(x.e.by)) + '</td><td class="hide-md muted nw">' + ago(x.e.at) + '</td>' +
        '<td class="xact">' + (rej ? '<span class="badge b-rose">Not approved</span>' : '<span class="badge b-jade">' + ic("check") + (inv ? "Resolved" : "Approved") + '</span>') + '</td></tr>'; }).join("") + '</tbody></table></div>';
}

/* ---------- deviation references: proposed by the system, editable if the quality system issued another ---------- */
const DEV_RE = /DEV-(\d{4})-(\d{3,5})/g;
function nextDevRef() {
  const yr = String(new Date().getFullYear()); let max = 0;
  allList().forEach(s => (s.events || []).forEach(e => [e.deviation, e.remarks, e.reason, e.capa].forEach(t => String(t || "").replace(DEV_RE, (m, y, n) => { if (y === yr) max = Math.max(max, Number(n)); return m; }))));
  return "DEV-" + yr + "-" + String(max + 1).padStart(4, "0");
}
/* The deviation already named when the step was signed, if any; otherwise the next free number. */
function devRefFor(sp, f) {
  const st = f && f.step ? (sp.events || []).find(x => x.type === "STEP" && x.step === f.step) : null;
  const m = st && String(st.remarks || "").match(/DEV-\d{4}-\d{3,5}/);
  return m ? { ref: m[0], note: "Taken from the remark at step " + f.step + ". Change it if your quality system uses another number." } : { ref: nextDevRef(), note: "Next free number, issued by " + APP + ". Change it if your quality system issued another." };
}

/* ---------- investigate an exception ---------- */
const ROOT_CAUSES = ["Handover not recorded at the time", "Documentation error", "Equipment or packaging failure", "Transport or shipping delay", "Process not followed", "Other"];
const INV_OUTCOMES = ["No impact on sample quality or identity", "Impact assessed and accepted under the deviation", "Sample not usable: closed under the deviation"];
function sampleNowCard(sp, sub) {
  const c = sp.condition || {}, last = sp.events.filter(e => e.type === "STEP").pop();
  return '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("vial") + '</span><h2>Sample now</h2><span class="sub">' + esc(sub) + '</span></div><div class="props cond flat">' +
    fprop("user", "Custodian", person(sp.custodian, urole(sp.custodian, sp))) + fprop("pin", "Location", esc(sp.location || "—")) +
    fprop("layers", "Last signed", last ? 'Step ' + last.step + ' · ' + esc(last.stepName) : "—") + fprop("therm", "Condition", c.temp !== undefined ? '<span class="num">' + esc(c.temp) + ' °C</span> · ' + esc(c.storage || "") : "—") + '</div></section>';
}
function flagEvidence(sp, f) {
  const miss = missingOf(sp, f);
  if (miss) { const hand = sp.events.filter(x => x.type === "STEP" && x.step < miss.step).pop();
    return '<b>' + esc(uname(miss.by)) + '</b> (' + esc(urole(miss.by)) + ') reported on ' + esc(fmtDT(miss.at)) + ' that the sample was not received for step ' + miss.step + ' (' + esc(miss.stepName) + ').' + (hand ? ' It was last signed for by <b>' + esc(uname(hand.by)) + '</b> at step ' + hand.step + ' (' + esc(hand.stepName) + '), who handed it to the ' + esc(uname(hand.to)) + '.' : '') + ' What was checked: “' + esc(miss.reason) + '”'; }
  const st = sp.events.find(x => x.type === "STEP" && x.step === f.step);
  if (f.code === "CUSTODY" && st) { const prev = sp.events.filter(x => x.type === "STEP" && x.step < f.step).pop();
    return 'Step ' + f.step + ' (' + esc(st.stepName) + ') was signed by <b>' + esc(uname(st.by)) + '</b> on ' + esc(fmtDT(st.at)) + ', but the sample was last handed to <b>' + esc(uname(prev ? prev.to : null)) + '</b>.' + (st.remarks ? ' Remark at signing: “' + esc(st.remarks) + '”' : ''); }
  if (f.code === "TEMP" && st) { const r = storageRange(st.values.storage);
    return 'Reading of <b>' + esc(st.values.temp) + ' °C</b> at step ' + f.step + ' (' + esc(st.stepName) + ') by ' + esc(uname(st.by)) + '. Allowed for ' + esc(st.values.storage) + ': ' + (r ? r.min + ' to ' + r.max + ' °C' : '—') + '.' + (st.remarks ? ' Remark: “' + esc(st.remarks) + '”' : ''); }
  if (f.code === "WARMED" && st) { const prev = sp.events.filter(x => x.type === "STEP" && x.step < f.step && x.values && x.values.storage).pop();
    return 'Stored <b>' + esc(prev ? prev.values.storage : st.storageFrom || "frozen") + '</b> up to step ' + (prev ? prev.step : f.step - 1) + '. At step ' + f.step + ' (' + esc(st.stepName) + ') ' + esc(uname(st.by)) + ' recorded it as <b>' + esc(st.values.storage) + '</b>' + (st.values.temp !== undefined ? ', reading ' + esc(st.values.temp) + ' °C' : '') + '.' + (st.storageReason ? ' Reason given: “' + esc(st.storageReason) + '”' : ''); }
  if (f.code === "REVIEW") { const r = sp.events.find(x => x.type === "REVIEW" && "REVIEW-" + x.reviewOf === f.key);
    return r ? esc(uname(r.by)) + ' did not approve entry #' + r.reviewOf + ' on ' + esc(fmtDT(r.at)) + ': “' + esc(r.reason) + '”' : esc(f.text); }
  return esc(f.text);
}
function investigateView(sp, key) {
  if (!canCorrect()) return formNotice(sp, "lock", "Investigations need a QC / QA Reviewer or Administrator", "You are signed in as " + ROLES[S.me.role].label + ".");
  const f = flags(sp).find(x => x.key === key);
  if (!f) { const done = sp.events.find(e => e.type === "INVESTIGATION" && e.flagKey === key);
    return formNotice(sp, "check", done ? "This exception is resolved" : "No open exception here", done ? "Investigated by " + uname(done.by) + " on " + fmtDT(done.at) + "." : "It may have been resolved already."); }
  const deny = investigationDenied(sp, { flagKey: key }); if (deny) return formNotice(sp, "lock", "Another reviewer must investigate this", deny);
  const body = '<div class="alert ' + (f.sev === "critical" ? "crit" : "warn") + '">' + ic(FLAGICON[f.code] || "alert") + '<span><b>' + esc(FLAGNAME[f.code]) + '.</b> ' + flagEvidence(sp, f) + '</span></div>' +
    rsec("search", "Investigation", "Root cause, impact and the deviation record", '<div class="fg">' +
      '<label class="fld"><span>Root cause <span class="req">*</span></span><select class="inp" id="i-cause"><option value="">Select</option>' + ROOT_CAUSES.map(r => '<option>' + esc(r) + '</option>').join("") + '</select></label>' +
      (() => { const d = devRefFor(sp, f); return '<label class="fld"><span>Deviation reference <span class="req">*</span></span><input class="inp mono" id="i-dev" value="' + esc(d.ref) + '" autocomplete="off" spellcheck="false"><small>' + esc(d.note) + '</small></label>'; })() +
      '<label class="fld full"><span>Outcome <span class="req">*</span></span><select class="inp" id="i-out"><option value="">Select</option>' + INV_OUTCOMES.map(r => '<option>' + esc(r) + '</option>').join("") + '</select><small>If the sample cannot be used, choose “Sample not usable” and close the sample as well. Closing alone does not resolve this exception.' + (canClose(sp) ? ' <a href="#close-' + esc(sp.id) + '">Close ' + esc(sp.id) + '</a>' : '') + '</small></label>' +
      '<label class="fld full"><span>Investigation summary <span class="req">*</span></span><textarea class="inp" id="i-sum" placeholder="What happened, what evidence was checked, and why the sample can continue"></textarea><small>At least 30 characters.</small></label>' +
      '<label class="fld full"><span>Corrective and preventive action</span><textarea class="inp" id="i-capa" placeholder="Optional: CAPA reference or action taken"></textarea></label></div>') +
    rsec("pen", "Electronic signature", "21 CFR Part 11 signature for this investigation", signBlock("Investigated by"));
  const aside = sampleNowCard(sp, "Current state") +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("shield") + '</span><h2>After you sign</h2></div><ul class="howl">' +
    '<li>' + ic("check") + '<span>The exception moves to Resolved. Its cause stays on the record.</span></li>' +
    '<li>' + ic("check") + '<span>' + (f.sev === "critical" ? "Release is no longer blocked by this exception." : "The warning clears from the open list.") + '</span></li>' +
    '<li>' + ic("check") + '<span>The investigation is sealed into the audit trail.</span></li></ul></section>';
  return formShell({ key: "#inv-" + sp.id + "~" + key, icon: "search", title: "Investigate exception", sub: FLAGNAME[f.code] + " on " + sp.id + ((sp.identity || {}).sampleType ? " · " + sp.identity.sampleType : ""), chipLabel: "Sample", chipValue: sp.id,
    track: "", formIcon: "search", formTitle: f.text, formSub: "Signed by you now", body, saveLabel: "Sign investigation", saveIcon: "search", aside });
}
function bindInvestigate(r) {
  const save = $("#dsave"); if (!save) return;
  $("#dform").addEventListener("submit", e => e.preventDefault());
  save.addEventListener("click", async () => {
    const sp = S.specimens.get(r.id), f = flags(sp).find(x => x.key === r.key), errs = [];
    if (!f) { formErr(["This exception was resolved by someone else just now. Go back to the record."]); return; }
    const cause = $("#i-cause").value, out = $("#i-out").value, dev = $("#i-dev").value.trim().toUpperCase(), sum = $("#i-sum").value.trim(), capa = $("#i-capa").value.trim();
    if (!cause) errs.push("Choose the root cause.");
    if (!dev) errs.push("Enter the deviation reference."); else if (!/^DEV-\d{4}-\d{3,5}$/.test(dev)) errs.push("Deviation reference must look like DEV-2026-0131.");
    if (!out) errs.push("Choose the outcome.");
    if (sum.length < 30) errs.push("Give an investigation summary of at least 30 characters.");
    { const pe = pinError(); if (pe) errs.push(pe); }
    formErr(errs); if (errs.length) return;
    const n = f.step || sp.stage || 1;
    const rec = await commit(sp, { type: "INVESTIGATION", step: n, stepName: STEPS[n - 1].name, at: new Date().toISOString(), by: S.me.id, from: sp.custodian, to: sp.custodian, location: S.me.site, meaning: "Investigated by", values: {}, remarks: "", reason: sum.replace(/\s+/g, " "),
      flagKey: f.key, flagCode: f.code, flagText: f.text, rootCause: cause, outcome: out, deviation: dev, capa: capa || null });
    if (rec) { toast(FLAGNAME[f.code] + " on " + sp.id + " resolved. The investigation is in the audit trail."); location.replace("#id-" + sp.id); }
  });
  $("#i-cause").focus({ preventScroll: true });
}

/* ---------- QA review of a correction, void or closure ---------- */
function reviewView(sp, seqStr) {
  const seq = Number(seqStr), t = sp.events.find(e => e.seq === seq);
  if (!canCorrect()) return formNotice(sp, "lock", "QA review needs a QC / QA Reviewer or Administrator", "You are signed in as " + ROLES[S.me.role].label + ".");
  if (!t || !REVIEWABLE.includes(t.type)) return formNotice(sp, "search", "Nothing to review", "Entry #" + seqStr + " is not a correction, void or closure.");
  const done = reviewOfEntry(sp, seq); if (done) return formNotice(sp, "check", "Entry #" + seq + " is already reviewed", done.outcome + " by " + uname(done.by) + " on " + fmtDT(done.at) + ".");
  if (t.by === S.me.id) return formNotice(sp, "users", "Another reviewer must review this", "You made entry #" + seq + ". A different QC / QA Reviewer or Administrator reviews it, so no one approves their own change.");
  if (t.witness === S.me.id) return formNotice(sp, "users", "Another reviewer must review this", "You witnessed entry #" + seq + ". A different QC / QA Reviewer or Administrator reviews it.");
  const k = t.type === "CORRECTION" ? Object.keys(t.values || {})[0] : null;
  const what = t.type === "CORRECTION" ? fprop("layers", "Field", esc(fieldDef(k).label)) + fprop("ban", "Original value", '<span class="mono" style="text-decoration:line-through;color:var(--muted)">' + esc(idShown(k, (t.old || {})[k])) + '</span>') + fprop("check", "Corrected value", '<span class="mono">' + esc(idShown(k, t.values[k])) + '</span>')
    : t.type === "CLOSE" ? fprop("archive", "Closed as", esc(closeLabel(t))) + (t.values && t.values.volume !== undefined ? fprop("flask", "Volume at closure", esc(t.values.volume) + " mL") : '') + (t.disposal ? fprop("archive", "Disposal", esc(t.disposal)) : '') + (t.deviation ? fprop("layers", "Deviation", '<span class="mono">' + esc(t.deviation) + '</span>') : '') + (t.witness ? fprop("user", "Witnessed by", esc(uname(t.witness))) : '')
    : fprop("ban", "Void reason", esc(t.voidCode || "")) + (t.duplicateOf ? fprop("link", "Duplicate of", '<span class="mono">' + esc(t.duplicateOf) + '</span>') : '');
  const body = '<div class="alert info">' + ic("shield") + '<span><b>Four-eyes review.</b> Check the entry against its source record. Approve it, or record that it is not approved: that opens a critical exception until QC / QA investigates.</span></div>' +
    rsec("layers", "Entry #" + seq + " · " + entryTitle(t), "Made by " + uname(t.by) + ", " + urole(t.by) + " · " + fmtDT(t.at), '<div class="props cond flat rvprops">' + what + fprop("info", "Reason given", esc(t.reason || "—")) + '</div>') +
    rsec("shield", "Decision", "Your conclusion after checking the source record", '<div class="fg"><label class="fld full"><span>Decision <span class="req">*</span></span><select class="inp" id="q-out"><option value="">Select</option><option>Approved</option><option>Not approved</option></select></label>' +
      '<label class="fld full"><span>Comment <span class="req">*</span></span><textarea class="inp" id="q-com" placeholder="What you checked and what you concluded"></textarea><small>At least 10 characters; at least 20 if not approved.</small></label></div>') +
    rsec("pen", "Electronic signature", "21 CFR Part 11 signature for this review", signBlock("Reviewed by"));
  const aside = sampleNowCard(sp, isActive(sp) ? "In process" : closeLabel(closureOf(sp)) || "Released") +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("shield") + '</span><h2>Why QA reviews</h2></div><ul class="howl">' +
    '<li>' + ic("check") + '<span>No one approves their own correction, void or closure.</span></li>' +
    '<li>' + ic("check") + '<span>Release waits until every such entry is reviewed.</span></li>' +
    '<li>' + ic("check") + '<span>The review is signed and sealed into the audit trail.</span></li></ul></section>';
  return formShell({ key: "#rev-" + sp.id + "~" + seq, icon: "shield", title: "QA review", sub: entryTitle(t) + " on " + sp.id, chipLabel: "Sample", chipValue: sp.id,
    track: "", formIcon: "shield", formTitle: "Review entry #" + seq, formSub: "Signed by you now", body, saveLabel: "Sign review", saveIcon: "shield", aside });
}
function bindReview(r) {
  const save = $("#dsave"); if (!save) return;
  $("#dform").addEventListener("submit", e => e.preventDefault());
  save.addEventListener("click", async () => {
    const sp = S.specimens.get(r.id), seq = Number(r.key), t = sp.events.find(e => e.seq === seq), errs = [];
    const out = $("#q-out").value, com = $("#q-com").value.trim();
    if (!out) errs.push("Choose a decision.");
    if (out === "Approved" && t.type === "CORRECTION" && (t.values || {}).batchLot && lotOwner(t.values.batchLot, sp.id)) errs.push(t.values.batchLot + " is now the lot number of " + lotOwner(t.values.batchLot, sp.id) + ". This correction cannot be approved: record it as not approved.");
    if (com.length < (out === "Not approved" ? 20 : 10)) errs.push(out === "Not approved" ? "Explain why it is not approved (at least 20 characters)." : "Add a comment of at least 10 characters.");
    { const pe = pinError(); if (pe) errs.push(pe); }
    formErr(errs); if (errs.length) return;
    const rec = await commit(sp, { type: "REVIEW", step: t.step, stepName: t.stepName, at: new Date().toISOString(), by: S.me.id, from: sp.custodian, to: sp.custodian, location: S.me.site, meaning: "Reviewed by", values: {}, remarks: "", reason: com.replace(/\s+/g, " "), reviewOf: seq, outcome: out });
    if (rec) { toast("Entry #" + seq + " on " + sp.id + (out === "Approved" ? " approved." : " not approved. A critical exception is open until QC / QA investigates."), out !== "Approved"); const back = S.reviewBack; S.reviewBack = null; location.replace(back ? "#" + back : "#id-" + sp.id); }
  });
  $("#q-out").focus({ preventScroll: true });
}

/* ---------- printing: one engine for labels and reports ---------- */
/* Prints the given HTML on its own; if the browser view blocks printing (some embedded views do), the same
   content is offered as a print-ready file instead. */
function printHtml(html, fallbackName, fallbackDoc) {
  ensurePrintCss();
  let root = document.getElementById("print-root"); if (root) root.remove();
  root = document.createElement("div"); root.id = "print-root"; root.innerHTML = html; document.body.appendChild(root);
  drawBarcodes(root);
  let fired = false; const on = () => { fired = true; };
  window.addEventListener("beforeprint", on, { once: true });
  const cleanup = () => { const r = document.getElementById("print-root"); if (r) r.remove(); };
  window.addEventListener("afterprint", cleanup, { once: true });
  try { window.print(); } catch (e) {}
  setTimeout(() => { window.removeEventListener("beforeprint", on); if (!fired) { cleanup(); saveFile(fallbackName, fallbackDoc(), "Printing is blocked in this view, so a print-ready file was downloaded instead. Open it and print."); } }, 900);
}
async function saveFile(name, data, okMsg) {
  if (S.downloads) { try { await S.downloads.save({ filename: name, data }); toast(okMsg || ("Saved " + name)); } catch (e) { if (e && !/dismiss|cancel|declin/.test(e.code || "")) toast("The file was not saved (" + (e.code || "error") + ").", true); } return; }
  try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type: "text/html" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast(okMsg || ("Saved " + name)); } catch (e) { toast("Saving files is not available in this view.", true); }
}
function standaloneDoc(title, inner) {
  const box = document.createElement("div"); box.innerHTML = inner; drawBarcodes(box);
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title>' +
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Inter+Tight:wght@600;700&family=JetBrains+Mono:wght@500;700&display=swap"><style>' + PRINT_CSS + ' body{margin:0;background:#E9EEEB} @media screen{#print-root{display:block}.rp-sheet{margin:24px auto} .plabs{display:flex;flex-wrap:wrap;gap:6mm;padding:10mm;background:#E9EEEB} .plab{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.15)}}</style></head><body><div id="print-root">' + box.innerHTML + '</div></body></html>';
}

/* ---------- labels: 50 × 25 mm, one per page ---------- */
const LABEL_TYPE = { "Whole blood": "WB", "Plasma": "PLASMA", "Serum": "SERUM", "PBMC": "PBMC", "Leukapheresis": "LEUKO", "Tissue biopsy": "TISSUE" };
function printLabelHtml(sp) {
  const id = sp.identity || {};
  return '<div class="plab"><div class="pq">' + qrSvg(sp.id) + '</div><div class="pt"><b class="pid">' + esc(sp.id) + '</b>' +
    '<span>' + esc(id.sampleType || "Material pending") + '</span>' +
    '<span>' + esc(id.batchLot || "LOT pending") + '</span>' +
    '<span>' + (id.collectedAt ? 'COLL ' + esc(fmtShort(id.collectedAt).replace(",", "")) + ' IST' : 'COLL pending') + '</span>' +
    '<svg class="pbc" data-barcode="' + esc(sp.id) + '"></svg></div></div>';
}
function printLabels(rows) {
  rows = (rows || []).filter(Boolean); if (!rows.length) { toast("No labels to print.", true); return; }
  const html = '<div class="plabs">' + rows.map(printLabelHtml).join("") + '</div>';
  const name = rows.length === 1 ? APP + "-label-" + rows[0].id + ".html" : APP + "-labels-" + rows.length + "-" + dayKey(Date.now()) + ".html";
  printHtml(html, name, () => standaloneDoc(rows.length === 1 ? rows[0].id + " label" : rows.length + " labels", html));
}

/* ---------- chain of identity and custody report (A4) ---------- */
function reportHtml(sp) {
  const id = sp.identity || {}, c = sp.condition || {}, chain = verifyChain(sp.events), fl = flags(sp), cz = closureOf(sp);
  const steps = sp.events.filter(e => e.type === "STEP"), other = sp.events.filter(e => e.type !== "STEP");
  const status = cz ? closeLabel(cz) : sp.stage === 9 ? "Released" : "In process";
  const now = new Date().toISOString();
  const kv = (k, v, mono) => '<div class="rp-kv"><span>' + esc(k) + '</span><b' + (mono ? ' class="m"' : '') + '>' + (v === undefined || v === null || v === "" ? "—" : esc(v)) + '</b></div>';
  const corrected = k => { const cs = sp.events.filter(e => e.type === "CORRECTION" && e.values[k] !== undefined); if (!cs.length) return ""; const ok = cs.some(e => { const r = reviewOfEntry(sp, e.seq); return r && r.outcome === "Approved"; }), pend = cs.some(e => !reviewOfEntry(sp, e.seq)); return ok && pend ? " (corrected; another correction pending)" : ok ? " (corrected)" : pend ? " (correction pending)" : ""; };
  const cond = v => [v.storage, v.temp !== undefined ? v.temp + " °C" : "", v.volume !== undefined ? v.volume + " mL" : ""].filter(Boolean).join(" · ");
  const stepRows = steps.map(e => { const warm = !!e.storageFrom && isWarming(e.storageFrom, e.values && e.values.storage), bad = (e.values && e.values.temp !== undefined && !tempInRange(e.values.storage, e.values.temp)) || warm; const prev = steps.filter(x => x.step < e.step).pop(), gap = isGap(e, prev), late = lateHours(e, sp.events);
    return '<tr' + (bad || gap ? ' class="flag"' : '') + '><td class="n">' + e.step + '</td><td><b>' + esc(e.stepName) + '</b><i>' + esc(meaningOf(e)) + ' ' + esc(uname(e.by)) + ', ' + esc(urole(e.by)) + '</i>' + (e.remarks ? '<i class="rm">“' + esc(e.remarks) + '”</i>' : '') + (e.volumeFrom !== undefined ? '<i class="rm">Volume raised from ' + esc(e.volumeFrom) + ' mL: “' + esc(e.volumeReason || "") + '”</i>' : '') + (e.storageFrom ? '<i class="rm">Storage changed from ' + esc(e.storageFrom) + ': “' + esc(e.storageReason || "") + '”</i>' : '') + '</td><td class="t">' + esc(fmtDT(e.at).replace(" IST", "")) + '</td>' +
      '<td><b class="w">' + (e.step === 9 ? 'Report released' : esc(uname(handFrom(e))) + ' → ' + esc(uname(e.to))) + '</b><i>' + esc(siteShort(e.location)) + '</i>' + (gap ? '<i class="bad">' + (e.received === false ? 'Not received from ' + esc(uname(e.from)) : 'Custody gap: not received from the previous holder') + '</i>' : '') + (late ? '<i class="bad">Signed ' + late + ' h late</i>' : '') + '</td><td' + (bad ? ' class="bad"' : '') + '>' + esc(cond(e.values || {}) || "—") + (warm ? '<i class="bad">Warmer than before</i>' : bad ? '<i class="bad">Out of range</i>' : '') + '</td><td class="h">' + esc(e.hash.slice(0, 10)) + '</td></tr>'; }).join("");
  const qa = e => { if (!REVIEWABLE.includes(e.type)) return ''; const r = reviewOfEntry(sp, e.seq); return '<i' + (r && r.outcome === "Approved" ? '' : ' class="bad"') + '>' + (r ? 'QA ' + esc(r.outcome.toLowerCase()) + ', entry #' + r.seq : 'Awaiting QA review') + '</i>'; };
  const otherRows = other.map(e => '<tr><td class="n">#' + e.seq + '</td><td><b>' + esc(entryTitle(e)) + '</b>' + qa(e) + '</td><td>' + esc(entrySummary(e)) + (e.type === "CLOSE" ? esc(closeExtras(e).replace(/<[^>]+>/g, "")) : '') + (e.deviation && e.type !== "CLOSE" ? ' Deviation ' + esc(e.deviation) + '.' : '') + '</td><td><b>' + esc(uname(e.by)) + '</b><i>' + esc(urole(e.by)) + '</i></td><td class="t">' + esc(fmtDT(e.at).replace(" IST", "")) + '</td><td class="h">' + esc(e.hash.slice(0, 10)) + '</td></tr>').join("");
  /* Every printed page carries the record's ID and the report name in its top margin. */
  const pageHead = '<style>@media print{@page report{@top-left{content:"Chain of custody report";font:7pt Inter,sans-serif;color:#5B7067}@top-right{content:"' + sp.id.replace(/[^A-Z0-9-]/g, "") + '";font:600 7pt monospace;color:#013C34}}}</style>';
  return pageHead + '<article class="rp-sheet"><header class="rp-h"><div class="rp-brand">' + logoMark(30) + '<div><b>' + APP + '</b><span>Chain of Identity and Chain of Custody report</span></div></div>' +
    '<div class="rp-id"><span>COI ID</span><b>' + esc(sp.id) + '</b><em class="st-' + esc(status.toLowerCase().replace(/\s+/g, "")) + '">' + esc(status) + '</em></div></header>' +
    '<section class="rp-top"><div class="rp-grid">' + kv("Material", (id.sampleType || "") + corrected("sampleType")) + kv("Batch / Lot", (id.batchLot || "") + corrected("batchLot"), true) +
      kv("Collection site", siteShort(id.site)) + kv("Collected", id.collectedAt ? fmtDT(id.collectedAt) : "") + kv("Registered", fmtDT(sp.createdAt)) + kv("Steps signed", sp.stage + " of 9") +
      kv(cz ? "Last custodian" : "Current custodian", sp.stage === 9 && !cz ? "None · report released" : uname(sp.custodian) + (sp.custodian ? " · " + urole(sp.custodian, sp) : "")) + kv("Location", siteShort(sp.location)) + kv("Condition", cond(c)) + kv("Exceptions and QA", (fl.length ? fl.map(f => FLAGNAME[f.code]).join(", ") : "No open exceptions") + (pendingReviews([sp]).length ? " · " + pendingReviews([sp]).length + " awaiting QA review" : "")) + '</div>' +
      '<div class="rp-codes">' + qrSvg(sp.id) + '<svg data-barcode="' + esc(sp.id) + '"></svg></div></section>' +
    '<h2>1. Chain of custody</h2><table class="rp-t"><thead><tr><th class="n">Step</th><th>Activity and e-signature</th><th>Date and time (IST)</th><th>Custody handover and location</th><th>Condition</th><th>Seal</th></tr></thead><tbody>' + stepRows + '</tbody></table>' +
    (sp.stage < 9 && !cz ? '<p class="rp-note">' + (sp.stage === 8 ? 'Step 9 is not yet signed.' : 'Steps ' + (sp.stage + 1) + ' to 9 are not yet signed.') + '</p>' : cz ? '<p class="rp-note">' + (cz.type === "VOID" ? 'Voided' : 'Closed') + ' after step ' + sp.stage + ' on ' + esc(fmtDT(cz.at)) + '. No further steps can be recorded.</p>' : '') +
    '<h2>2. Not-received reports, corrections, investigations, reviews and closures</h2>' + (other.length ? '<table class="rp-t"><thead><tr><th class="n">Entry</th><th>Type</th><th>Details</th><th>Signed by</th><th>Date and time (IST)</th><th>Seal</th></tr></thead><tbody>' + otherRows + '</tbody></table>' : '<p class="rp-note">None recorded.</p>') +
    '<h2>3. Record integrity</h2><div class="rp-int' + (chain.ok ? '' : ' bad') + '"><b>' + (chain.ok ? 'All ' + sp.events.length + ' signed entries verified against their SHA-256 seals.' : 'Seal broken at entry #' + chain.brokenAt + '. This record was changed after signing and must not be relied on.') + '</b>' +
      '<span>Checked ' + esc(fmtDT(now)) + '. Each entry is sealed with the hash of the entry before it, so any later change breaks every seal after it (21 CFR 11.10(e)).</span>' +
      '<span class="m">First seal ' + esc(sp.events[0].hash) + '</span><span class="m">Latest seal ' + esc(sp.events[sp.events.length - 1].hash) + '</span></div>' +
    '<footer class="rp-f"><span>Generated ' + esc(fmtDT(now)) + ' by ' + esc(S.me.name) + ', ' + esc(ROLES[S.me.role].label) + '.</span><span>All times IST. Signatures are 21 CFR Part 11 electronic signatures recorded in ' + APP + '.</span></footer></article>';
}
function reportView(sp) {
  ensurePrintCss();
  return '<div class="phx reghead rphead"><a class="btn regback" href="#id-' + esc(sp.id) + '">' + ic("arrow") + 'Back</a><span class="vsep"></span><span class="hi">' + ic("file") + '</span><div class="t"><h1>Custody report</h1><p class="sub">Chain of identity and custody for ' + esc(sp.id) + ', generated from the sealed record.</p></div>' +
    '<div class="acts"><button class="btn" data-act="report-download" data-id="' + esc(sp.id) + '">' + ic("dl") + 'Download</button><button class="btn pri" data-act="report-print" data-id="' + esc(sp.id) + '">' + ic("printer") + 'Print or save as PDF</button></div></div>' +
    '<div class="rp-stage">' + reportHtml(sp) + '</div>';
}
function printReport(id) { const sp = S.specimens.get(id); if (!sp || !inScope(sp)) return; const html = '<div class="rp-print">' + reportHtml(sp) + '</div>'; printHtml(html, APP + "-custody-report-" + sp.id + ".html", () => standaloneDoc(sp.id + " custody report", html)); }
function downloadReport(id) { const sp = S.specimens.get(id); if (!sp || !inScope(sp)) return; saveFile(APP + "-custody-report-" + sp.id + ".html", standaloneDoc(sp.id + " custody report", '<div class="rp-print">' + reportHtml(sp) + '</div>'), "Report saved. Open it and print, or save it as PDF."); }
function ensurePrintCss() { if (document.getElementById("print-css")) return; const st = document.createElement("style"); st.id = "print-css"; st.textContent = PRINT_CSS; document.head.appendChild(st); }
const PRINT_CSS = [
  /* report sheet (screen and paper) */
  ".rp-sheet{box-sizing:border-box;width:210mm;min-height:297mm;padding:14mm 13mm 12mm;background:#fff;color:#0F1F1A;font:8.6pt/1.45 Inter,'Segoe UI',system-ui,sans-serif;box-shadow:0 2px 14px rgba(1,60,52,.14);border-radius:4px}",
  ".rp-stage{overflow:auto;padding:4px 2px 24px}.rp-stage .rp-sheet{margin:0 auto}",
  ".rp-h{display:flex;justify-content:space-between;align-items:flex-start;gap:12mm;padding-bottom:5mm;border-bottom:2px solid #013C34}",
  ".rp-brand{display:flex;gap:3mm;align-items:center}.rp-brand b{display:block;font:700 13pt/1.1 'Inter Tight',Inter,sans-serif;color:#013C34;letter-spacing:-.02em}.rp-brand span{display:block;color:#3D5A50;font-size:8.6pt;margin-top:1mm}",
  ".rp-sheet .logo{width:30px;height:30px;border-radius:24%;background:#DCFCCA;color:#013C34;display:grid;place-items:center;flex:none}.logo svg{width:62%;height:62%;stroke-width:2.4;stroke-linejoin:round}.rp-brand>div{border-left:1.5px solid rgba(1,60,52,.35);padding-left:10px}.rp-sheet .logo svg{width:18px;height:18px}",
  ".rp-id{text-align:right}.rp-id span{display:block;font-size:7.4pt;text-transform:uppercase;letter-spacing:.08em;color:#5B7067}.rp-id b{display:block;font:700 15pt/1.15 'JetBrains Mono',Consolas,monospace;color:#013C34}",
  ".rp-id em{display:inline-block;margin-top:1.5mm;font-style:normal;font-weight:700;font-size:8pt;padding:.6mm 2.6mm;border-radius:99px;background:#E3F5EA;color:#0B6A44}.rp-id em.st-inprocess{background:#E2F0FB;color:#14548A}.rp-id em.st-lost,.rp-id em.st-voided,.rp-id em.st-destroyed,.rp-id em.st-usedup,.rp-id em.st-closed{background:#EEF1EF;color:#3D4A45}",
  ".rp-top{display:grid;grid-template-columns:1fr 30mm;gap:7mm;margin:4.5mm 0 1mm;align-items:start}",
  ".rp-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:2.6mm 5mm}.rp-kv span{display:block;font-size:7pt;color:#5B7067;text-transform:uppercase;letter-spacing:.05em}.rp-kv b{display:block;font-weight:600;font-size:8.6pt;margin-top:.4mm;word-break:break-word}.rp-kv b.m,.rp-sheet .m{font-family:'JetBrains Mono',Consolas,monospace}",
  ".rp-codes{display:grid;gap:2mm}.rp-codes>svg:first-child{width:30mm;height:30mm}.rp-codes svg[data-barcode]{width:30mm;height:8mm}",
  ".rp-sheet h2{font:700 10pt/1.2 'Inter Tight',Inter,sans-serif;color:#013C34;margin:5mm 0 2mm;break-after:avoid}",
  ".rp-t{width:100%;border-collapse:collapse;font-size:7.6pt}.rp-t th{text-align:left;font-weight:600;color:#3D5A50;background:#F1F6F3;padding:1.6mm 1.8mm;border-bottom:1px solid #CBD9D2;font-size:7pt;text-transform:uppercase;letter-spacing:.03em}",
  ".rp-t td{padding:1.8mm 1.8mm;border-bottom:1px solid #E1E9E5;vertical-align:top}.rp-t tr{break-inside:avoid}.rp-t td b{display:block;font-weight:600}.rp-t td i{display:block;font-style:normal;color:#5B7067;font-size:7pt}",
  ".rp-t td.n{font-weight:700;color:#013C34;width:8mm}.rp-t td i.rm{color:#3D5A50;font-style:italic;margin-top:.6mm}.rp-t td b.w{font-weight:500}.rp-t td.t{white-space:nowrap}.rp-t td.h{font-family:'JetBrains Mono',Consolas,monospace;font-size:6.8pt;color:#5B7067}.rp-t tr.flag td{background:#FFF7EC}.rp-t .bad{color:#A11431;font-weight:600}",
  ".rp-note{color:#5B7067;margin:1.5mm 0 0}",
  ".rp-int{display:grid;gap:1.2mm;padding:3mm 4mm;border-radius:2mm;background:#EEF8F1;border:1px solid #BFE3CC}.rp-int.bad{background:#FDEBEE;border-color:#F2B8C4}.rp-int b{color:#0B6A44}.rp-int.bad b{color:#A11431}.rp-int span{color:#3D5A50}.rp-int .m{font-size:7pt;word-break:break-all}",
  ".rp-f{display:flex;justify-content:space-between;gap:6mm;margin-top:4mm;break-inside:avoid;padding-top:2.5mm;border-top:1px solid #CBD9D2;color:#5B7067;font-size:7pt}",
  /* labels */
  ".plab{box-sizing:border-box;width:50mm;height:25mm;padding:1.6mm 1.8mm;display:grid;grid-template-columns:18.5mm 1fr;gap:1.6mm;align-items:center;overflow:hidden;color:#012A24;font-family:Inter,'Segoe UI',sans-serif;background:#fff}",
  ".plab .pq svg{width:18.5mm;height:18.5mm;display:block}.plab .pt{display:grid;gap:.25mm;min-width:0}.plab .pid{font:700 7.4pt/1.1 'JetBrains Mono',Consolas,monospace;letter-spacing:-.01em;white-space:nowrap}",
  ".plab .pt span{font-size:5.2pt;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#203A33}.plab .pbc{width:100%;height:5.6mm;display:block;margin-top:.5mm}",
  /* paper */
  "@media screen{#print-root{display:none}}",
  "@media print{body>*:not(#print-root){display:none!important}#print-root{display:block}html,body{background:#fff!important}",
  ".plabs .plab{page:label;break-after:page}.rp-print{page:report}.rp-print .rp-sheet{width:auto;min-height:0;padding:0;box-shadow:none;border-radius:0}",
  "@page label{size:50mm 25mm;margin:0}@page report{size:A4;margin:12mm 12mm 14mm;@bottom-right{content:'Page ' counter(page) ' of ' counter(pages);font:7pt Inter,sans-serif;color:#5B7067}}",
  ".rp-t thead{display:table-header-group}}"
].join("\n");

/* ---------- configuration change log (21 CFR 11.10(e)) ---------- */
function configSignPanel() {
  return '<div class="cfgsign"><div class="cfgsign-t">' + ic("pen") + '<div><b>Sign field changes</b><span>Changes take effect for new entries only. They are signed and sealed in the change log below.</span></div></div>' +
    '<div class="cfgsign-f"><label class="fld"><span>Reason for change <span class="req">*</span></span><input class="inp" id="cfg-reason" placeholder="For example: change control CC-2026-014" autocomplete="off"></label>' +
    '<label class="fld"><span>Re-enter your PIN <span class="req">*</span></span><input class="inp mono" type="password" inputmode="numeric" id="cfg-pin" maxlength="8" autocomplete="off" placeholder="••••"></label>' +
    '<button class="btn pri" data-act="save-fields">' + ic("check") + 'Sign and save changes</button></div><div id="cfg-err"></div></div>';
}
function fieldDiff(before, after) {
  const out = [];
  after.forEach(a => { const b = before.find(x => x.key === a.key) || {}; const name = b.label || a.key;
    if (a.label !== b.label) out.push({ key: a.key, what: "Label", old: b.label, new: a.label });
    if (!!a.required !== !!b.required) out.push({ key: a.key, what: "Required", old: b.required ? "Yes" : "No", new: a.required ? "Yes" : "No", field: name });
    if (JSON.stringify(a.options || null) !== JSON.stringify(b.options || null)) out.push({ key: a.key, what: "Options", old: (b.options || []).join("; "), new: (a.options || []).join("; "), field: name });
    out.forEach(o => { if (!o.field) o.field = name; }); });
  return out;
}
async function saveFieldsSigned() {
  const err = m => { $("#cfg-err").innerHTML = m ? '<div class="alert crit">' + ic("alert") + '<span>' + esc(m) + '</span></div>' : ""; };
  if (!S.canWrite || S.me.role !== "admin") { err("Only an administrator can change field settings."); return; }
  if (S.fields.some(f => { const l = $("#fl-" + f.key); return l && !l.value.trim(); })) { err("Label cannot be empty."); return; }
  const next = S.fields.map(f => { const o = { key: f.key, label: f.label, required: f.required, options: f.options }; const l = $("#fl-" + f.key); if (l && l.value.trim()) o.label = l.value.trim(); const r = $("#fr-" + f.key); if (r) o.required = r.checked; const op = $("#fo-" + f.key); if (op && op.value.trim() !== (f.options || []).join("; ")) { const arr = op.value.split(";").map(x => x.trim()).filter(Boolean); if (arr.length) o.options = arr; } return o; });
  const changes = fieldDiff(S.cfgBase || S.fields, next), reason = $("#cfg-reason").value.trim();
  if (!changes.length) { err("Nothing has changed. Edit a label, a required box or a list of options first."); return; }
  if (reason.length < 10) { err("Give a reason of at least 10 characters, such as the change control number."); return; }
  { const pe = pinError("#cfg-pin"); if (pe) { err(pe); return; } }
  err("");
  const hist = (S.fieldsHistory || []).slice();
  hist.push(sealEvent(hist, { type: "CONFIG", at: new Date().toISOString(), by: S.me.id, meaning: "Configuration changed by", changes, reason, account: S.account || null }));
  try { await S.store.putFields(next, hist, (S.fieldsHistory || []).length); toast(changes.length + " field setting" + (changes.length === 1 ? "" : "s") + " changed and signed. New entries use them now."); }
  catch (e) { err(e && e.code === "stale" ? "Another administrator changed the field settings just now. Nothing of yours was saved. Reload the page and try again." : "Could not save field settings (" + ((e && e.code) || "error") + ")."); }
}
function configHistoryCard() {
  const h = S.fieldsHistory || [], ok = verifyChain(h).ok;
  return '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("shield") + '</span><h2>Configuration change log</h2><span class="sub">Every change to field settings, signed and sealed</span>' + (h.length ? '<div class="r"><span class="tchip ' + (ok ? "ok" : "bad") + '">' + ic(ok ? "check" : "alert") + (ok ? "All " + h.length + " seals verified" : "Seal broken") + '</span></div>' : '') + '</div>' +
    (h.length ? '<div class="tw"><table class="cfgh"><thead><tr><th>When</th><th>Changed by</th><th>Change</th><th>Reason</th><th>Seal</th></tr></thead><tbody>' +
      h.slice().reverse().map(x => '<tr><td class="nw">' + esc(fmtDT(x.at)) + '</td><td>' + person(x.by, urole(x.by)) + '</td><td><ul class="chg">' + x.changes.map(c => '<li><b>' + esc(c.field || c.key) + '</b> · ' + esc(c.what) + ': <span class="ov">' + esc(c.old || "—") + '</span> → ' + esc(c.new || "—") + '</li>').join("") + '</ul></td><td>' + esc(x.reason) + '</td><td><span class="sealok" title="SHA-256 ' + esc(x.hash) + '">' + ic("check") + '<span>' + esc(x.hash.slice(0, 8)) + '</span></span></td></tr>').join("") + '</tbody></table></div>'
      : '<div class="empty sm"><div class="ill">' + ic("sliders") + '</div><h3>No changes yet</h3><p>The default field settings are in use. Any change an administrator signs appears here.</p></div>') + '</section>';
}

/* ---------- inactivity sign-out (21 CFR 11.300, EU GMP Annex 11) ---------- */
const IDLE_MS = 15 * 60000, IDLE_WARN_MS = 60000;
function startIdleWatch() {
  if (S.idleStarted) return; S.idleStarted = true; S.idleMs = S.idleMs || IDLE_MS; S.lastActive = Date.now();
  const bump = () => { S.lastActive = Date.now(); const w = document.getElementById("idle-warn"); if (w) w.remove(); };
  ["mousemove", "mousedown", "keydown", "wheel", "touchstart", "scroll"].forEach(t => document.addEventListener(t, bump, { passive: true, capture: true }));
  setInterval(idleTick, 1000);
}
function idleTick() {
  if (!S.me) { S.lastActive = Date.now(); return; }
  const left = S.idleMs - (Date.now() - S.lastActive);
  if (left <= 0) return idleSignOut();
  if (left <= Math.min(IDLE_WARN_MS, S.idleMs / 2)) {
    let w = document.getElementById("idle-warn");
    if (!w) { w = document.createElement("div"); w.id = "idle-warn"; w.setAttribute("role", "alert"); document.body.appendChild(w); }
    w.innerHTML = ic("clock") + '<span><b>Still there?</b> You will be signed out in ' + Math.ceil(left / 1000) + ' s for inactivity. Move the mouse or press a key to stay signed in.</span>';
  }
}
/* Every sign-in and sign-out starts clean: nothing the previous user searched, filtered, scanned, selected or
   left open carries over to the next person on this workstation. Signed records are shared data and stay. */
function resetSession() {
  Object.assign(S, { f: { q: "", status: "all", stage: "all", type: "all" }, page: 0, auditQ: "", auditType: "all", auditPage: 0, auditStep: "all",
    labelStage: "all", labelQ: "", labelType: undefined, lastLabelRows: null, excSev: "all", scans: [], scanWay: undefined,
    regFrom: null, regRerender: false, cfgBase: null });
  try { closeDrawer(); closeRowMenu(); } catch (e) {}
  ["#toast-root", "#print-root"].forEach(sel => { const el = document.querySelector(sel); if (el) el.innerHTML = ""; });
  const w = document.getElementById("idle-warn"); if (w) w.remove();
  try { sessionStorage.clear(); } catch (e) {}
  lsSet("ils-persona", null); lsSet("ils-persona-last", null);
  if (history.replaceState) try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
}
function idleSignOut() {
  const w = document.getElementById("idle-warn"); if (w) w.remove();
  S.me = null; resetSession(); S.idleNotice = Math.max(1, Math.round(S.idleMs / 60000));
  render();
}

boot();
