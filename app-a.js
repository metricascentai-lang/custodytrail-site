/* CustodyTrail — part A: utilities, state, storage, shell, login, overview, registry, exceptions. */
"use strict";
const { STEPS, ROLES, USERS, SITES, STORAGE, DEFAULT_FIELDS, sealEvent, verifyChain, flagsFor, finalize, tempInRange, storageRange, isWarming, generateDemo } = window.ILS;
const APP = "CustodyTrail";
const APP_TAG = "Chain of Identity · Chain of Custody";
const DEMO_PIN = "1234";
const TZ = "Asia/Kolkata";
const LAB = SITES[2], CRYO = SITES[3];
const UMAP = Object.fromEntries(USERS.map(u => [u.id, u]));
const STYPES = ["Whole blood", "Plasma", "Serum", "PBMC", "Leukapheresis", "Tissue biopsy"];
/* Materials offered in filters: the configured list, plus any material already on a record. */
const materials = () => { const f = typeof fieldDef === "function" && fieldDef("sampleType"); const base = f && f.options && f.options.length ? f.options : STYPES; const seen = new Set(base); list().forEach(s => { const t = (s.identity || {}).sampleType; if (t) seen.add(t); }); return [...seen]; };

const P = {
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9.5z"/>',
  vial: '<path d="M9 3h6M10 3v11.5a2 2 0 0 0 4 0V3"/><path d="M10 10h4"/><path d="M6 21h12"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>',
  alert: '<path d="M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  tag: '<path d="M20.6 13.4L13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  keyb: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  barcode: '<path d="M4 5v14M7 5v14M10 5v14M14 5v14M16 5v14M20 5v14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  therm: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
  snow: '<path d="M12 2v20M4.2 6.5l15.6 9M4.2 17.5l15.6-9M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M3.3 9.9l3.4.9-.9 3.4M20.7 14.1l-3.4-.9.9-3.4M3.3 14.1l3.4-.9-.9-3.4M20.7 9.9l-3.4.9.9 3.4"/>',
  flask: '<path d="M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6.1 21h11.8a1.7 1.7 0 0 0 1.5-2.6L14 9.5V3M7.5 15h9"/>',
  hash: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>',
  drop: '<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2M14 10h4M14 13.5h4"/>',
  tube: '<path d="M9 3h6M10 3v14a2 2 0 0 0 4 0V3M10 11h4"/>',
  trend: '<path d="M3 17l5.5-5.5 4 4L21 7M15 7h6v6"/>',
  kebab: '<circle cx="12" cy="5.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="18.5" r="1.4" fill="currentColor" stroke="none"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  printer: '<path d="M7 9V3.5h10V9"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>',
  archive: '<rect x="3" y="4" width="18" height="4.5" rx="1.2"/><path d="M5 8.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8.5M10 12.5h4"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  out: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  mol: '<circle cx="6" cy="7" r="2.3"/><circle cx="18" cy="7" r="2.3"/><circle cx="12" cy="17" r="2.3"/><path d="M8 8.3l2.7 6.8M16 8.3l-2.7 6.8M8.3 7h7.4"/>',
  chain: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M10.8 7.2L6.2 15.8M13.2 7.2l4.6 8.6M7.5 18h9"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3"/>',
  bars: '<path d="M4 20V12M9.5 20V8M15 20v-5M20.5 20V4"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>'
};
const logoMark = (sz) => '<span class="logo" style="width:' + (sz || 34) + 'px;height:' + (sz || 34) + 'px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></span>';
const ic = n => '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[n] + '</svg>';

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const fmtDT = iso => iso ? new Date(iso).toLocaleString("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) + " IST" : "—";
const fmtShort = iso => iso ? new Date(iso).toLocaleString("en-GB", { timeZone: TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) : "";
const fmtDate = iso => new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
const dayKey = ms => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); if (m < 1) return "just now"; if (m < 60) return m + "m ago"; const h = Math.round(m / 60); if (h < 48) return h + "h ago"; return Math.round(h / 24) + "d ago"; };
/* A sample is handed to the team that signs the next step ("team:labtech"), not to one person. Anyone in that
   team picks it up; every signed entry still records exactly who did what. */
const TEAM_LABEL = { collector: "Collectors", labtech: "Lab Technicians", courier: "Couriers", receiver: "Site Receivers", qa: "QC / QA Reviewers", admin: "Administrators" };
const isTeam = id => typeof id === "string" && id.startsWith("team:");
const teamRole = id => isTeam(id) ? id.slice(5) : null;
/* Who handed the sample over at a step: the signer, when it was taken from a team. */
const handFrom = e => isTeam(e.from) ? e.by : e.from;
/* A site-bound team (Collectors, Site Receivers) holds a sample only at its own site. */
const teamAtSite = (sp, u) => { const at = n => { const e = (sp.events || []).find(x => x.type === "STEP" && x.step === n); return e ? e.location : null; };
  return u.role === "collector" ? at(1) === u.site : u.role === "receiver" ? at(7) === u.site : true; };
const holds = (sp, u) => !!sp && !!u && (sp.custodian === u.id || (isTeam(sp.custodian) && teamRole(sp.custodian) === u.role && teamAtSite(sp, u)));
const uname = id => UMAP[id] ? UMAP[id].name : isTeam(id) ? (TEAM_LABEL[teamRole(id)] || "Team") : "Unrecorded handler";
const urole = (id, sp) => { if (UMAP[id]) return ROLES[UMAP[id].role].label; if (!isTeam(id)) return "Not a registered user";
  const role = teamRole(id), at = sp && (role === "collector" ? stepLoc(sp, 1) : role === "receiver" ? stepLoc(sp, 7) : null);
  const n = USERS.filter(u => u.role === role && (!at || u.site === at)).length;
  return "Team · " + n + (n === 1 ? " person" : " people") + (at ? " at " + siteShort(at) : ""); };
const initials = n => n.replace(/^Dr\.\s*/, "").split(/\s+/).map(x => x[0]).slice(0, 2).join("").toUpperCase();
const avc = id => UMAP[id] ? "av" + (Number(id.slice(1)) % 6) : isTeam(id) ? "av" + (Object.keys(TEAM_LABEL).indexOf(teamRole(id)) % 6) : "x";
const av = (id, size) => '<span class="av ' + (size || "") + ' ' + avc(id) + '" title="' + esc(uname(id)) + '">' + (UMAP[id] ? esc(initials(uname(id))) : isTeam(id) ? ({ collector: "CO", labtech: "LT", courier: "CR", receiver: "SR", qa: "QA", admin: "AD" }[teamRole(id)] || "T") : "?") + '</span>';
const person = (id, sub) => '<span class="person">' + av(id) + '<span style="min-width:0"><span class="n">' + esc(uname(id)) + '</span>' + (sub ? '<span class="s">' + esc(sub) + '</span>' : '') + '</span></span>';
const stype = t => { const i = STYPES.indexOf(t); return t ? '<span class="stype"><i style="background:var(--st' + (i < 0 ? 4 : i) + ')"></i>' + esc(t) + '</span>' : '<span class="faint">Not collected</span>'; };
const siteShort = s => s ? s.replace(/, Pune$/, "") : "—";
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
const greet = () => { const h = Number(new Date().toLocaleString("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false })); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

const S = {
  mode: "loading", store: null, me: null, account: null, canWrite: true,
  specimens: new Map(), fields: DEFAULT_FIELDS, loaded: false, slow: false,
  f: { q: "", status: "all", stage: "all", type: "all" }, page: 0, PAGE: 20,
  auditQ: "", auditType: "all", auditPage: 0, labelStage: "all", labelQ: "", excSev: "all",
  scans: [], downloads: null, fieldsHistory: [], holder: "tab-" + Math.random().toString(36).slice(2, 10)
};
/* The step that captures a field. Collection site and time are taken from where and when step 2 was signed. */
const stepOfField = k => STEPS.find(s => s.fields.includes(k)) || (k === "site" || k === "collectedAt" ? STEPS[1] : null);
const fieldDef = k => S.fields.find(f => f.key === k) || DEFAULT_FIELDS.find(f => f.key === k);
const allList = () => Array.from(S.specimens.values()).sort((a, b) => a.id.localeCompare(b.id));
/* Role scope: QC/QA and administrators see every sample. Every other user sees a sample only while it waits at
   one of their role's steps, while they hold it, or if they personally signed one of its steps (their own history). */
const fullAccess = () => S.me && (S.me.role === "admin" || S.me.role === "qa");
/* Collectors work at one collection centre and Site Receivers at one clinical site: each acts only on samples there. */
const stepLoc = (sp, n) => { const e = (sp && sp.events || []).find(x => x.type === "STEP" && x.step === n); return e ? e.location : null; };
const siteOk = (sp, step) => { if (!S.me || !step) return false; if (S.me.role === "collector" && step.role === "collector" && step.n === 2) return stepLoc(sp, 1) === S.me.site;
  if (S.me.role === "receiver" && step.role === "receiver") return stepLoc(sp, 7) === S.me.site; return true; };
const inScope = sp => { if (!sp || !S.me) return false; if (fullAccess()) return true; const n = nextStep(sp);
  return (n && n.role === S.me.role && siteOk(sp, n)) || holds(sp, S.me) || sp.events.some(e => e.type === "STEP" && e.by === S.me.id); };
const list = () => allList().filter(inScope);
const flagsMemo = new Map();
function flags(sp) {
  const key = sp.updatedAt + "|" + sp.events.length + "|" + Math.floor(Date.now() / 60000);
  const hit = flagsMemo.get(sp.id);
  if (hit && hit.key === key) return hit.v;
  const v = flagsFor(sp, Date.now()); flagsMemo.set(sp.id, { key, v }); return v;
}
const allFlags = () => { const out = []; list().forEach(s => flags(s).forEach(f => out.push({ s, f }))); return out; };
/* QC / QA and Administrators act on every exception. Anyone else sees exceptions on samples they handled for information,
   and acts only on a sample that waits at their team's step or is in their hands. */
const needsMe = sp => { if (fullAccess()) return true; const n = nextStep(sp); return !!n && n.role === S.me.role && siteOk(sp, n); };
const canDo = (sp, n) => canStep(n) && siteOk(sp, n);
const actionFlags = () => allFlags().filter(x => needsMe(x.s));
const FLAGNAME = { CHAIN: "Record altered", CUSTODY: "Custody gap", TEMP: "Temperature excursion", WARMED: "Frozen sample warmed", OVERDUE: "SLA overdue", REVIEW: "QA review not approved" };
const FLAGSHORT = { CHAIN: "Altered", CUSTODY: "Custody gap", TEMP: "Temp excursion", OVERDUE: "Overdue", REVIEW: "Not approved", WARMED: "Warmed" };

/* ---------- storage ---------- */
/* Every signed write goes through commitSpecimen(sp, prevLen): it saves only if the stored record still has the
   number of entries the signer saw (prevLen; 0 = the ID must not exist yet). Otherwise it throws {code:"stale"},
   so two people signing at the same moment can never overwrite each other's entry or share a new COI ID. */
const staleErr = current => Object.assign(new Error("stale"), { code: "stale", current: current || null });
const entryCount = body => body && Array.isArray(body.events) ? body.events.length : 0;
function localStore() {
  const KEY = "ils-trace-pune-v3"; /* v3: the custody-gap demo record is now a signed not-received report */
  let data = {}, fresh = false;
  try { const raw = localStorage.getItem(KEY); fresh = raw === null; data = JSON.parse(raw || "{}"); } catch (e) { data = {}; }
  const subs = []; const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };
  /* A first visit to the standalone demo opens on the 100-ID demonstration dataset, dated to today. */
  /* If nobody has signed anything since, an older demo set is re-dated to today after 12 hours, so overdue
     warnings do not pile up for a visitor who comes back days later. Anything a visitor signed stops this. */
  const untouched = () => !!data.seededAt && Object.values(data.specimens || {}).every(sp => (sp.events || []).every(e => Date.parse(e.at) <= data.seededAt + 60000));
  if (fresh || (untouched() && Date.now() - data.seededAt > 12 * 3600000)) { data.specimens = {}; data.seededAt = Date.now(); generateDemo(data.seededAt).forEach(sp => { data.specimens[sp.id] = sp; }); save(); }
  const emit = () => subs.forEach(fn => fn());
  return {
    kind: "local",
    onSpecimens(fn) { subs.push(() => fn(Object.values(data.specimens || {}))); fn(Object.values(data.specimens || {})); },
    onFields(fn) { subs.push(() => fn(data.fields || null, data.fieldsHistory || [])); fn(data.fields || null, data.fieldsHistory || []); },
    async putSpecimen(sp) { data.specimens = data.specimens || {}; data.specimens[sp.id] = JSON.parse(JSON.stringify(sp)); save(); emit(); },
    async commitSpecimen(sp, prevLen) { data.specimens = data.specimens || {}; const cur = data.specimens[sp.id]; if (entryCount(cur) !== prevLen) throw staleErr(cur); data.specimens[sp.id] = JSON.parse(JSON.stringify(sp)); save(); emit(); },
    async putFields(fields, history, prevLen) { if ((data.fieldsHistory || []).length !== prevLen) throw staleErr(); data.fields = fields; data.fieldsHistory = history; save(); emit(); },
    async deleteSpecimen(id) { if (data.specimens) delete data.specimens[id]; save(); emit(); },
    async clearAll() { data = {}; save(); emit(); }
  };
}
function sharedStore(db) {
  const col = db.collection("specimens");
  /* Short cooperative lease so the read-check-write below is not raced by another signer using this app. */
  async function leased(ref, check, write) {
    let ok = false;
    for (let i = 0; i < 8 && !ok; i++) { const r = await ref.acquire({ holder: S.holder, ttlMs: 5000 }); ok = !!(r && r.acquired); if (!ok) await new Promise(res => setTimeout(res, 300 + i * 250)); }
    if (!ok) throw Object.assign(new Error("busy"), { code: "busy" });
    const cur = await ref.get(); const body = cur.exists ? cur.data() : null;
    try { check(body); await write(); }
    finally { try { await ref.acquire({ holder: S.holder, ttlMs: 1000 }); } catch (e) {} } /* shorten our lease to the 1 s minimum so the next signer is not kept waiting */
  }
  return {
    kind: "shared",
    onSpecimens(fn, err) { return col.onSnapshot(snap => fn(snap.docs.filter(d => d.exists && entryCount(d.data())).map(d => d.data()), snap.metadata), err); },
    onFields(fn) { return db.doc("config/fields").onSnapshot(s => fn(s.exists ? (s.data().fields || null) : null, s.exists ? (s.data().history || []) : []), () => {}); },
    async putSpecimen(sp) { await col.doc(sp.id).set(JSON.parse(JSON.stringify(sp))); },
    async commitSpecimen(sp, prevLen) { const ref = col.doc(sp.id); await leased(ref, body => { if (entryCount(body) !== prevLen) throw staleErr(body); }, () => ref.set(JSON.parse(JSON.stringify(sp)))); },
    async putFields(fields, history, prevLen) { const ref = db.doc("config/fields"); await leased(ref, body => { if (((body && body.history) || []).length !== prevLen) throw staleErr(); }, () => ref.set({ fields, history })); },
    async deleteSpecimen(id) { await col.doc(id).delete(); },
    async clearAll() { const s = await col.get(); for (const d of s.docs) await col.doc(d.id).delete(); }
  };
}
function mergeFields(stored) {
  return DEFAULT_FIELDS.map(d => { const s = stored.find(x => x.key === d.key) || {}; return Object.assign({}, d, { label: s.label || d.label, required: s.required !== undefined ? s.required : d.required, options: d.type === "select" && Array.isArray(s.options) && s.options.length ? s.options : d.options }); });
}

/* ---------- routing + shell ---------- */
const NAV = [
  { g: "Operations", items: [{ id: "overview", name: "Overview", icon: "home" }, { id: "registry", name: "Sample registry", icon: "vial", count: "active" }, { id: "scan", name: "Scan & receive", icon: "scan" }] },
  { g: "Quality", items: [{ id: "exceptions", name: "Exceptions", icon: "alert", count: "exc" }, { id: "audit", name: "Audit trail", icon: "shield" }] },
  { g: "Setup", items: [{ id: "labels", name: "Labels", icon: "tag" }, { id: "config", name: "Configuration", icon: "sliders" }] }
];
const VIEWNAME = { overview: "Overview", registry: "Sample registry", scan: "Scan & receive", exceptions: "Exceptions", audit: "Audit trail", labels: "Labels", config: "Configuration", register: "Register sample" };
function route() { const h = (location.hash || "").replace(/^#/, ""); if (h.startsWith("id-")) return { view: "detail", id: h.slice(3) }; if (h.startsWith("step-")) return { view: "step", id: h.slice(5) }; if (h.startsWith("fix-")) return { view: "correct", id: h.slice(4) }; if (h.startsWith("void-")) return { view: "void", id: h.slice(5) }; if (h.startsWith("close-")) return { view: "close", id: h.slice(6) }; if (h.startsWith("rep-")) return { view: "report", id: h.slice(4) }; if (h.startsWith("inv-") || h.startsWith("rev-")) { const t = h.slice(4).split("~"); return { view: h.startsWith("inv-") ? "investigate" : "review", id: t[0], key: t[1] || "" }; } return { view: VIEWNAME[h] ? h : "overview" }; }
const go = h => { if (location.hash === "#" + h) render(); else location.hash = h; };
function clockHtml() { const n = new Date(); return '<b>' + n.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }) + ' IST</b><span>' + n.toLocaleDateString("en-GB", { timeZone: TZ, weekday: "short", day: "2-digit", month: "short" }) + '</span>'; }

function render() {
  const root = $("#root");
  if (!S.me) { root.innerHTML = loginView(); bindLogin(); return; }
  const r = route();
  const fp = document.getElementById("regpage");
  if (fp && fp.dataset.key === location.hash && !S.regRerender) return; /* keep a form in progress intact when records sync */
  S.regRerender = false;
  const active = ["detail", "register", "step", "correct", "void", "close", "report"].includes(r.view) ? "registry" : ["investigate", "review"].includes(r.view) ? "exceptions" : r.view;
  const sp = ["detail", "step", "correct", "void", "close", "report", "investigate", "review"].includes(r.view) ? S.specimens.get(r.id) : null;
  const excN = S.loaded ? actionFlags().length : 0;
  const activeN = list().filter(isActive).length;
  const focusId = document.activeElement && document.activeElement.id;
  const caret = focusId && document.activeElement.selectionStart;
  const y = window.scrollY;
  const crumbs = '<div class="crumbs"><a href="#overview" title="Go to Overview">' + APP + '</a>' + ic("chev") + (r.view === "detail" ? '<a href="#registry">Sample registry</a>' + ic("chev") + '<b class="mono">' + esc(r.id) + '</b>' : r.view === "register" ? '<a href="#registry">Sample registry</a>' + ic("chev") + '<b>Register sample</b>' : r.view === "step" || r.view === "correct" || r.view === "void" || r.view === "close" || r.view === "report" ? '<a href="#registry">Sample registry</a>' + ic("chev") + '<a class="mono" href="#id-' + esc(r.id) + '">' + esc(r.id) + '</a>' + ic("chev") + '<b>' + (r.view === "step" ? "Record step" : r.view === "void" ? "Void sample" : r.view === "close" ? "Close sample" : r.view === "report" ? "Custody report" : "Correct field") + '</b>' : r.view === "investigate" || r.view === "review" ? '<a href="#exceptions">Exceptions</a>' + ic("chev") + '<a class="mono" href="#id-' + esc(r.id) + '">' + esc(r.id) + '</a>' + ic("chev") + '<b>' + (r.view === "review" ? "QA review" : "Investigate") + '</b>' : '<b>' + esc(VIEWNAME[r.view]) + '</b>') + '</div>';
  root.innerHTML = '<div class="shell">' + sideView(active, excN, activeN) + '<div class="main"><header class="top">' +
    '<a class="brandlock show-sm" href="#overview" aria-label="' + APP + ' home">' + logoMark() + '<span class="ws-name">' + APP + '</span></a>' + crumbs +
    '<label class="search">' + ic("search") + '<input id="gsearch" placeholder="' + (window.matchMedia && matchMedia("(max-width: 560px)").matches ? "Search" : "Find a COI ID or scan a label") + '" autocomplete="off" spellcheck="false" aria-label="Find a COI ID"><kbd>/</kbd></label>' +
    '<div class="clock" id="clock">' + clockHtml() + '</div>' +
    '<button class="iconbtn" data-go="exceptions" title="' + excN + ' open exception' + (excN === 1 ? '' : 's') + (fullAccess() ? '' : ' needing your action') + '" aria-label="Open exceptions">' + ic("bell") + (excN ? '<span class="pip">' + excN + '</span>' : '') + '</button>' +
    '<button class="iconbtn show-sm" data-act="signout" title="Sign out" aria-label="Sign out">' + ic("out") + '</button>' +
    '</header><main class="page">' + bodyFor(r, sp) + '</main></div></div>' + tabbar(active, excN);
  bindCommon(); bindView(r); fitReport();
  if (focusId) { const el = document.getElementById(focusId); if (el && el.tagName === "INPUT") { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) {} } }
  if (y) window.scrollTo(0, y);
}
function sideView(active, excN, activeN) {
  return '<aside class="side"><a class="sbrand" href="#overview" aria-label="' + APP + ' home">' + logoMark(40) + '<span><span class="ws-name">' + APP + '</span><span class="ws-env"><span class="envdot"></span>' + (S.mode === "shared" ? "Live workspace" : "Demo workspace") + '</span></span></a><div class="side-scroll">' + NAV.map(g => '<div class="navg" style="--n:' + g.items.filter(it => it.id !== "config" || canSeeConfig()).length + '"><div class="navg-t">' + esc(g.g) + '</div><nav class="nav">' + g.items.filter(it => it.id !== "config" || canSeeConfig()).map(it => { const c = it.count === "exc" ? excN : it.count === "active" ? activeN : null; return '<a href="#' + it.id + '" class="' + (it.id === active ? "on" : "") + '">' + ic(it.icon) + esc(it.name) + (c !== null && S.loaded ? '<span class="count ' + (it.count === "exc" && c ? "hot" : "") + '">' + c + '</span>' : '') + '</a>'; }).join("") + '</nav></div>').join("") + '</div>' +
    '<div class="me">' + av(S.me.id, "lg") + '<span class="me-t"><b>' + esc(S.me.name) + '</b><span>' + esc(ROLES[S.me.role].label) + '</span></span><button class="me-out" data-act="signout" title="Sign out" aria-label="Sign out">' + ic("out") + '</button></div></aside>';
}
function tabbar(active, excN) {
  const items = [["overview", "Home", "home"], ["registry", "Samples", "vial"], ["scan", "Scan", "scan"], ["exceptions", "Alerts", "alert"], ["audit", "Audit", "shield"]];
  const more = [["labels", "Labels", "tag"]].concat(canSeeConfig() ? [["config", "Configuration", "sliders"]] : []);
  const moreOn = more.some(x => x[0] === active);
  /* phones: the fifth slot opens a sheet with the Setup pages and the signed-in user, which the hidden side menu shows on larger screens */
  return '<nav class="tabbar">' + items.map(x => '<a href="#' + x[0] + '" class="' + (x[0] === active ? "on" : "") + '">' + ic(x[2]) + x[1] + (x[0] === "exceptions" && excN ? '<span class="pip">' + excN + '</span>' : '') + '</a>').join("") +
    '<button type="button" class="tmore' + (moreOn ? " on" : "") + '" data-act="tmore" aria-expanded="false" aria-controls="tmsheet">' + ic("more") + 'More</button></nav>' +
    '<div class="tmback" data-act="tmore" hidden></div><div class="tmsheet" id="tmsheet" role="menu" hidden><div class="tmme">' + av(S.me.id, "lg") + '<span><b>' + esc(S.me.name) + '</b><span>' + esc(ROLES[S.me.role].label) + '</span></span></div>' +
    more.map(x => '<a role="menuitem" href="#' + x[0] + '" class="' + (x[0] === active ? "on" : "") + '">' + ic(x[2]) + x[1] + '</a>').join("") +
    '<button type="button" role="menuitem" data-act="signout">' + ic("out") + 'Sign out</button></div>';
}
function bodyFor(r, sp) {
  if (!S.loaded) return '<div class="card"><div class="empty"><div class="ill">' + ic("clock") + '</div><h3>' + (S.slow ? "Waiting for the record store" : "Loading sample records") + '</h3><p>' + (S.slow ? "The store is not answering yet. Records appear as soon as the connection returns." : "One moment.") + '</p></div></div>';
  if (r.view === "config" && !canSeeConfig()) return scopeNotice("lock", "Configuration is for administrators and QC / QA", "You are signed in as " + ROLES[S.me.role].label + ". Field settings and users are managed by an administrator.");
  if (["detail", "step", "correct", "void", "close", "report", "investigate", "review"].includes(r.view) && sp && !inScope(sp)) { const n = nextStep(sp); return scopeNotice("lock", sp.id + " is not at one of your steps", (n ? "It is waiting for step " + n.n + " (" + n.name + "), recorded by " + TEAM_LABEL[n.role] + "." : voidOf(sp) ? "It has been voided." : closureOf(sp) ? "It has been closed" + (closeLabel(closureOf(sp)) !== "Closed" ? " (" + closeLabel(closureOf(sp)).toLowerCase() + ")" : "") + "." : "Its report has been released.") + " As a " + ROLES[S.me.role].label + " you can open samples at your own steps: " + STEPS.filter(x => x.role === S.me.role).map(x => x.n + " " + x.name).join(", ") + "."); }
  if (r.view === "register") return registerView();
  if (r.view === "report" || r.view === "investigate" || r.view === "review") return sp ? ({ report: reportView, investigate: investigateView, review: reviewView }[r.view])(sp, r.key) : '<div class="card"><div class="empty"><div class="ill">' + ic("search") + '</div><h3>No sample with ID <span class="mono">' + esc(r.id) + '</span></h3><p>Check the label, or search the registry.</p><a class="btn" href="#registry">Open sample registry</a></div></div>';
  if (r.view === "step" || r.view === "correct" || r.view === "void" || r.view === "close") return sp ? (r.view === "step" ? stepView(sp) : r.view === "void" ? voidView(sp) : r.view === "close" ? closeView(sp) : correctView(sp)) : '<div class="card"><div class="empty"><div class="ill">' + ic("search") + '</div><h3>No sample with ID <span class="mono">' + esc(r.id) + '</span></h3><p>Check the label, or search the registry.</p><a class="btn" href="#registry">Open sample registry</a></div></div>';
  if (!S.specimens.size && r.view !== "config") return emptyState();
  const v = { overview: overviewView, registry: registryView, scan: scanView, exceptions: exceptionsView, audit: auditView, labels: labelsView, config: configView }[r.view];
  if (v) return banner() + v();
  return sp ? detailView(sp) : '<div class="card"><div class="empty"><div class="ill">' + ic("search") + '</div><h3>No sample with ID <span class="mono">' + esc(r.id) + '</span></h3><p>Check the label, or search the registry.</p><a class="btn" href="#registry">Open sample registry</a></div></div>';
}
function scopeNotice(icon, title, text) { return '<div class="card"><div class="empty"><div class="ill">' + ic(icon) + '</div><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><a class="btn" href="#registry">Open my samples</a></div></div>'; }
function banner() {
  const out = [];
  if (S.mode === "local") out.push('<div class="note">' + ic("info") + '<span>Demo workspace. Anything you enter stays in this browser only.</span></div>');
  if (!S.canWrite) out.push('<div class="note">' + ic("lock") + '<span>You have view-only access. Ask the workspace owner for Contributor access to record steps.</span></div>');
  return out.join("");
}
function emptyState() {
  const can = S.canWrite && S.me.role === "admin";
  return '<div class="card"><div class="empty"><div class="ill">' + ic("vial") + '</div><h3>No sample IDs registered yet</h3><p>Collectors register each new sample at step 1. ' + (can ? "As an administrator you can load the 100-ID demonstration dataset." : "Ask an administrator to load the demonstration dataset.") + '</p>' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center" id="seed-area">' + (can ? '<button class="btn pri" data-act="seed">' + ic("plus") + 'Load demo dataset</button>' : '') + (canRegister() ? '<button class="btn" data-act="register">Register a sample</button>' : '') + '</div></div></div>';
}

/* ---------- login ---------- */
function loginView() {
  const groups = Object.keys(ROLES).map(r => '<optgroup label="' + esc(ROLES[r].label) + '">' + USERS.filter(u => u.role === r).map(u => '<option value="' + u.id + '">' + esc(u.name) + '</option>').join("") + '</optgroup>').join("");
  const waves = '<svg class="lwaves" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
    '<linearGradient id="lw1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DCFCCA" stop-opacity=".0"/><stop offset=".55" stop-color="#DCFCCA" stop-opacity=".30"/><stop offset="1" stop-color="#DCFCCA" stop-opacity=".0"/></linearGradient>' +
    '<linearGradient id="lw2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#7BE3A6" stop-opacity=".0"/><stop offset=".6" stop-color="#7BE3A6" stop-opacity=".22"/><stop offset="1" stop-color="#7BE3A6" stop-opacity=".05"/></linearGradient>' +
    '<radialGradient id="lglow" cx=".78" cy=".2" r=".6"><stop offset="0" stop-color="#DCFCCA" stop-opacity=".32"/><stop offset="1" stop-color="#DCFCCA" stop-opacity="0"/></radialGradient></defs>' +
    '<rect width="1600" height="900" fill="url(#lglow)"/>' +
    '<path d="M560 900 C 820 620, 980 360, 1600 40 L 1600 0 L 1240 0 C 1010 260, 820 520, 470 900 Z" fill="url(#lw2)"/>' +
    '<path d="M700 900 C 940 640, 1130 420, 1600 230" fill="none" stroke="url(#lw1)" stroke-width="2.5"/>' +
    '<path d="M610 900 C 860 600, 1060 330, 1600 90" fill="none" stroke="url(#lw1)" stroke-width="1.5"/>' +
    '<path d="M-40 140 C 280 60, 520 -20, 760 -60" fill="none" stroke="url(#lw1)" stroke-width="1.5"/>' +
    '<path d="M1080 900 C 1250 760, 1420 690, 1600 650 L 1600 900 Z" fill="#DCFCCA" fill-opacity=".05"/></svg>';
  return '<div class="login">' + waves +
    '<section class="lart">' +
      '<div class="lbrand"><span class="lbmark">' + logoMark(64) + '</span><div><div class="lbname">' + APP + '</div><div class="lbtag">' + APP_TAG + '</div></div></div>' +
      '<span class="lpill">COI · COC traceability</span>' +
      '<h1><span>Every sample.</span><span class="hl">Every signature. On record.</span></h1>' +
      '<p class="lintro">One COI ID follows each sample from identification to final report. Every handover is e-signed, time-stamped in IST and sealed into an audit chain that exposes any change.</p>' +
      '<div class="lsteps">' + STEPS.map(s => '<span><i>' + s.n + '</i>' + esc(s.name) + '</span>').join("") + '</div>' +
    '</section>' +
    '<section class="lform"><form class="lcard" id="login-form" autocomplete="off">' +
      '<span class="lenv">Prototype environment</span>' +
      '<div class="lhead"><h2>Sign in to ' + APP + '</h2><p>Choose a demo user to try each role.</p></div>' +
      '<button type="button" class="lsso" data-sso>' + ic("lock") + 'Continue with company SSO</button>' +
      '<div class="or">or use a demo user</div>' +
      '<label class="fld"><span>User</span><select class="inp" id="login-user" aria-describedby="login-who">' + groups + '</select><small id="login-who" aria-live="polite"></small></label>' +
      '<label class="fld"><span>PIN</span><input class="inp mono" id="login-pin" type="password" inputmode="numeric" maxlength="8" placeholder="••••" aria-describedby="pin-hint"><small id="pin-hint">Every demo user signs in with PIN ' + DEMO_PIN + '.</small></label>' +
      '<div id="login-err"></div>' +
      '<button class="lgo" type="submit">Sign in' + ic("arrow") + '</button>' +
      '<div class="lnote">' + ic("users") + '<span>20 users across 6 roles. What each person can record is set by their role.</span></div>' +
    '</form></section></div>';
}
function bindLogin() {
  if (S.idleNotice) $("#login-err").innerHTML = '<div class="alert info">' + ic("clock") + '<span>You were signed out after ' + S.idleNotice + ' minute' + (S.idleNotice === 1 ? '' : 's') + ' without activity. Sign in again to continue.</span></div>';
  $("[data-sso]").addEventListener("click", () => toast("Company SSO connects in the production build. Use a demo user here."));
  { const sel = $("#login-user"), who = () => { const u = UMAP[sel.value]; $("#login-who").textContent = u ? ROLES[u.role].label + " · " + siteShort(u.site) : ""; }; sel.addEventListener("change", who); who(); }
  $("#login-form").addEventListener("submit", e => {
    e.preventDefault();
    { const pe = checkPin($("#login-user").value, $("#login-pin").value, "login"); if (pe) { $("#login-pin").value = ""; $("#login-err").innerHTML = '<div class="alert crit">' + ic("alert") + "<span>" + esc(pe) + "</span></div>"; $("#login-pin").focus(); return; } }
    const uid = $("#login-user").value; resetSession(); S.idleNotice = 0; S.lastActive = Date.now(); S.me = UMAP[uid]; lsSet("ils-persona", S.me.id); try { sessionStorage.setItem("ils-signed-in", S.me.id); } catch (e) {}
    window.scrollTo(0, 0); go("overview"); /* every sign-in starts on Overview, whatever page was open before */
  });
}

/* ---------- permissions + shared pieces ---------- */
const canStep = step => S.canWrite && !!step && (S.me.role === "admin" || S.me.role === step.role);
const canRegister = () => S.canWrite && (S.me.role === "admin" || S.me.role === "collector");
const canCorrect = () => S.canWrite && (S.me.role === "admin" || S.me.role === "qa");
/* Void: a signed VOID entry closes a sample registered in error. It stays on record but leaves every active list. */
/* An entry QA did not approve does not take effect: the sample stays active and the rejection is investigated. */
const notApproved = (sp, seq) => (sp && sp.events || []).some(e => e.type === "REVIEW" && e.reviewOf === seq && e.outcome === "Not approved");
const voidOf = sp => (sp && sp.events || []).find(e => e.type === "VOID" && !notApproved(sp, e.seq)) || null;
/* Chain of identity: a lot number belongs to one sample only. */
const lotOwner = (lot, exceptId) => { const s = allList().find(x => x.id !== exceptId && !voidOf(x) && ((x.identity || {}).batchLot === lot || (x.events || []).some(e => e.type === "CORRECTION" && (e.values || {}).batchLot === lot && !reviewOfEntry(x, e.seq)))); return s ? s.id : null; };
/* Close: a signed CLOSE entry records that the physical sample was used up, destroyed or lost. Same rule: kept, never deleted. */
const CLOSE_REASONS = [
  { v: "Used up in processing or testing", kind: "Used up", dev: false, witness: false, vol: true },
  { v: "Destroyed: contaminated or damaged", kind: "Destroyed", dev: true, witness: true, vol: true },
  { v: "Destroyed: out of specification or temperature excursion", kind: "Destroyed", dev: true, witness: true, vol: true },
  { v: "Destroyed: expired", kind: "Destroyed", dev: false, witness: true, vol: true },
  { v: "Lost in transit or storage", kind: "Lost", dev: true, witness: false, vol: false },
  { v: "Other", kind: "Closed", dev: false, witness: false, vol: true }];
const closeOf = sp => (sp && sp.events || []).find(e => e.type === "CLOSE" && !notApproved(sp, e.seq)) || null;
const closureOf = sp => voidOf(sp) || closeOf(sp);
const closeLabel = e => !e ? "" : e.type === "VOID" ? "Voided" : (CLOSE_REASONS.find(r => r.v === e.closeCode) || { kind: "Closed" }).kind;
const isActive = sp => sp.stage < 9 && !closureOf(sp);
const canVoid = () => canCorrect();
const canClose = sp => S.canWrite && !!sp && isActive(sp) && (S.me.role === "admin" || S.me.role === "qa" || holds(sp, S.me));
const nextStep = sp => isActive(sp) ? STEPS[sp.stage] : null;
/* The time limit runs from the last signed step; later corrections, reviews or investigations do not restart it. */
const lastStepAt = sp => { const e = (sp.events || []).filter(x => x.type === "STEP").pop(); return e ? e.at : sp.updatedAt; };
const slaLeft = sp => { const n = nextStep(sp); if (!n) return null; return n.slaHours - (Date.now() - Date.parse(lastStepAt(sp))) / 3600000; };
function statusBadge(sp) {
  const fl = flags(sp), cl0 = closureOf(sp);
  /* A closed or voided sample shows its closure first; an exception still open on it shows beside it. */
  if (cl0) return '<span class="badge ' + (closeLabel(cl0) === "Lost" ? "b-amber" : "b-gray") + ' void">' + ic(cl0.type === "VOID" ? "ban" : "archive") + esc(closeLabel(cl0)) + '</span>' + (fl.length ? ' <span class="badge ' + (fl.some(f => f.sev === "critical") ? "b-rose" : "b-amber") + '"><span class="d"></span>' + esc(FLAGSHORT[(fl.find(f => f.sev === "critical") || fl[0]).code]) + '</span>' : '');
  if (fl.some(f => f.sev === "critical")) return '<span class="badge b-rose"><span class="d"></span>' + esc(FLAGSHORT[fl.find(f => f.sev === "critical").code]) + '</span>';
  if (fl.length) return '<span class="badge b-amber"><span class="d"></span>' + esc(FLAGSHORT[fl[0].code]) + '</span>';
  const cl = closureOf(sp);
  if (cl) return '<span class="badge ' + (closeLabel(cl) === "Lost" ? "b-amber" : "b-gray") + ' void">' + ic(cl.type === "VOID" ? "ban" : "archive") + esc(closeLabel(cl)) + '</span>';
  return sp.stage === 9 ? '<span class="badge b-jade"><span class="d"></span>Released</span>' : '<span class="badge b-brand"><span class="d"></span>In process</span>';
}
function stageCell(sp) {
  const bad = flags(sp).some(f => f.code === "CUSTODY"); const n = nextStep(sp), vd = closureOf(sp);
  if (vd) { let vb = ""; for (let i = 1; i <= 9; i++) vb += '<i class="' + (i <= sp.stage ? "d" : "") + '"></i>'; return '<div class="stg void"><div class="bar">' + vb + '</div><div class="lbl" title="' + esc(closeLabel(vd)) + ' after step ' + sp.stage + '"><b>' + sp.stage + '/9</b><span class="nx">' + esc(closeLabel(vd)) + '</span></div></div>'; }
  let bars = ""; for (let i = 1; i <= 9; i++) bars += '<i class="' + (i <= sp.stage ? (bad && i === sp.stage ? "x" : "d") : "") + '"></i>';
  return '<div class="stg ' + (sp.stage === 9 ? "fin" : "") + '"><div class="bar">' + bars + '</div><div class="lbl" title="' + esc(n ? sp.stage + '/9 · Next: ' + n.name : '9/9 · Report released') + '"><b>' + sp.stage + '/9</b><span class="nx">' + (n ? 'Next: ' + esc(n.name) : 'Report released') + '</span></div></div>';
}
function tempBadge(storage, temp) {
  if (temp === undefined || temp === null || temp === "") return '<span class="faint">—</span>';
  return '<span class="badge ' + (tempInRange(storage, temp) ? "b-gray" : "b-rose") + ' num">' + ic("therm") + esc(temp) + ' °C</span>';
}
function slaCell(sp) {
  const l = slaLeft(sp); if (l === null) return '<span class="faint">—</span>';
  if (l < 0) return '<span class="badge b-rose">' + ic("clock") + Math.round(-l) + 'h overdue</span>';
  if (l < 6) return '<span class="badge b-amber">' + ic("clock") + 'Due in ' + Math.max(1, Math.round(l)) + 'h</span>';
  return '<span class="badge b-gray num">' + ic("clock") + 'Due in ' + Math.round(l) + 'h</span>';
}
function spark(vals) {
  const w = 200, h = 44, max = Math.max(1, ...vals), step = w / (vals.length - 1);
  const pts = vals.map((v, i) => [i * step, h - 5 - (v / max) * (h - 12)]);
  let d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += "C" + c1.map(n => n.toFixed(1)).join(" ") + " " + c2.map(n => n.toFixed(1)).join(" ") + " " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
  }
  const id = "sg" + (spark.n = (spark.n || 0) + 1), last = pts[pts.length - 1];
  return '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="' + d + 'L' + w + ' ' + h + 'L0 ' + h + 'Z" fill="url(#' + id + ')"/><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
    '<i class="dot" style="left:' + (last[0] / w * 100).toFixed(2) + '%;top:' + (last[1] / h * 100).toFixed(2) + '%"></i>';
}
function lastDays(n) { const out = []; const now = Date.now(); for (let i = n - 1; i >= 0; i--) out.push(dayKey(now - i * 86400000)); return out; }

/* ---------- overview ---------- */
function overviewView() {
  const all = list(); const active = all.filter(isActive), released = all.filter(s => s.stage === 9 && !closureOf(s)), live = all.filter(s => !closureOf(s));
  const fl = allFlags(); const crit = fl.filter(x => x.f.sev === "critical").length;
  const verified = all.filter(s => verifyChain(s.events).ok).length;
  const days = lastDays(14);
  const regBy = Object.fromEntries(days.map(d => [d, 0])), relBy = Object.fromEntries(days.map(d => [d, 0])), stepsBy = Object.fromEntries(days.map(d => [d, 0]));
  let readings = 0, excursions = 0;
  all.forEach(s => s.events.forEach(e => {
    const k = dayKey(Date.parse(e.at));
    if (e.type === "STEP") { if (k in stepsBy) stepsBy[k]++; if (e.step === 1 && k in regBy) regBy[k]++; if (e.step === 9 && k in relBy) relBy[k]++; }
    if (e.values && e.values.temp !== undefined) { readings++; if (!tempInRange(e.values.storage, e.values.temp)) excursions++; }
  }));
  const rel14 = days.reduce((a, d) => a + relBy[d], 0);
  const byStage = n => live.filter(s => s.stage === n).length;
  const excByStage = n => live.filter(s => s.stage === n && flags(s).length).length;
  const queue = active.filter(s => { const n = nextStep(s); return n && (S.me.role === "admin" || S.me.role === n.role); })
    .sort((a, b) => holds(b, S.me) - holds(a, S.me) || (slaLeft(a) - slaLeft(b)));
  const events = []; all.forEach(s => s.events.forEach(e => events.push({ s, e }))); events.sort((a, b) => b.e.at.localeCompare(a.e.at));
  const inPct = readings ? ((readings - excursions) / readings * 100) : 100;
  const myStep = STEPS.filter(s => s.role === S.me.role).map(s => s.name).join(", ");
  const pctV = Math.floor(verified / Math.max(1, all.length) * 1000) / 10;

  const wk = days.slice(-7).reduce((n, d) => n + stepsBy[d], 0), pw = days.slice(-14, -7).reduce((n, d) => n + stepsBy[d], 0);
  const tr = pw ? Math.round((wk - pw) / pw * 100) : null;
  const trendChip = tr === null ? '' : '<div class="trend ' + (tr < 0 ? "down" : "") + '" title="' + wk + ' records this week, ' + pw + ' the week before">' + ic("trend") + '<b>' + (tr > 0 ? "+" : tr < 0 ? "−" : "") + Math.abs(tr) + '%</b><span>vs. previous 7 days</span></div>';
  const kpi = (icon, label, val, sub, cap, viz, color) => '<div class="card k"><div class="kh"><span class="ki">' + ic(icon) + '</span><span class="kl">' + label + '</span></div><div class="kv"' + (color ? ' style="color:' + color + '"' : '') + '>' + val + '</div><div class="kx">' + sub + '</div><div class="ks">' + cap + '</div><div class="kz">' + viz + '</div></div>';
  const bar = parts => '<div class="splitbar">' + parts.map(p => '<i style="flex:' + p[0] + ';background:' + p[1] + '"></i>').join("") + '</div>';
  return '<div class="hello"><div class="hello-t"><span class="datepill">' + ic("cal") + esc(new Date().toLocaleDateString("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" })) + '</span><h1>' + greet() + ', <span class="hl">' + esc(S.me.name.replace(/^Dr\.\s*/, "").split(" ")[0]) + '</span></h1><p class="muted">' + esc(ROLES[S.me.role].label) + ' · ' + esc(S.me.site) + (myStep ? ' · You record ' + esc(myStep) : ' · You can record every step') + '</p></div>' +
    '<div class="acts">' + (canRegister() ? '<button class="btn pri" data-act="register">' + ic("plus") + 'Register sample</button>' : '') + '<a class="btn" href="#scan">' + ic("scan") + 'Scan label</a></div></div>' +
    '<section class="kgrid">' +
    kpi("vial", "Active samples", active.length, "of " + all.length + " registered" + (all.length - live.length ? " · " + (all.length - live.length) + " closed" : ""), "New registrations, last 14 days", '<div class="viz" style="color:var(--ok-bar)">' + spark(days.map(d => regBy[d])) + '</div>') +
    kpi("check", "Reports released", released.length, rel14 + " in last 14 days", "Signed off by QC / QA", '<div class="viz" style="color:color-mix(in srgb, var(--ok-bar) 45%, var(--faint))">' + spark(days.map(d => relBy[d])) + '</div>') +
    kpi("alert", "Open exceptions", fl.length, crit + " critical · " + (fl.length - crit) + " warning", !fullAccess() ? (fl.length ? (fl.filter(x => needsMe(x.s)).length ? fl.filter(x => needsMe(x.s)).length + " waiting at your steps" : "None need your action · QC / QA follows up") : "All chains complete") : fl.some(x => x.f.code === "CHAIN") ? "Escalate to QA" : fl.some(x => x.f.key) ? "Investigation required" : fl.length ? "Follow up with the custodian" : "All chains complete", fl.length ? bar([[crit, "var(--rose)"], [fl.length - crit, "var(--amber-bar)"]]) : bar([[1, "var(--jade)"]]), fl.length ? "var(--rose-text)" : "var(--jade-text)") +
    kpi("shield", "Audit chain integrity", pctV + "%", verified + " of " + all.length + " verified", "SHA-256 seal check, run now", bar([[verified, "var(--ok-bar)"]].concat(all.length - verified ? [[all.length - verified, "var(--rose)"]] : [])), verified === all.length ? "var(--jade-text)" : "var(--rose-text)") +
    '</section>' +
    '<section class="card"><div class="ch wave"><span class="hi">' + ic("chain") + '</span><h2>Chain of custody</h2><span class="sub">Samples by last completed step · red marks samples with an open exception</span></div><div class="chain">' +
    STEPS.map(s => { const c = byStage(s.n), x = excByStage(s.n); return '<button class="cn ' + (s.n === 9 ? "fin" : "") + '" data-stage="' + s.n + '" aria-label="' + c + ' sample' + (c === 1 ? '' : 's') + ' at step ' + s.n + ', ' + esc(s.name) + (x ? ', ' + x + ' with an open exception' : '') + '"><span class="st">Step ' + s.n + '</span><span class="o">' + c + (x ? '<span class="x">' + x + '</span>' : '') + '</span><span class="tile"><span class="nm">' + esc(s.n === 9 ? "Report released" : s.name) + '</span><span class="rl">' + esc(ROLES[s.role].short) + '</span></span></button>'; }).join("") + '</div></section>' +
    '<div class="g2"><section class="card"><div class="ch"><span class="hi">' + ic("alert") + '</span><h2>Exceptions</h2><span class="sub">' + fl.length + ' open</span><div class="r"><a class="btn sm" href="#exceptions">View all</a></div></div>' + excTable(fl, true, 6) + '</section>' +
    '<section class="card"><div class="ch"><span class="hi">' + ic("cal") + '</span><h2>' + (S.me.role === "admin" ? "Due next" : "My queue") + '</h2><span class="sub">' + queue.length + ' waiting</span>' + (queue.length ? '<div class="r"><button class="btn sm" data-act="queue">View all</button></div>' : '') + '</div><div class="feed">' +
    (queue.length ? queue.slice(0, Math.max(4, Math.min(6, fl.length))).map(s => { const n = nextStep(s); return '<div class="fi" data-open="' + s.id + '" tabindex="0">' + av(s.custodian) + '<div class="t"><span class="id">' + esc(s.id) + '</span> · ' + esc(n.name) + '<div>' + esc(uname(s.custodian)) + (s.custodian === S.me.id ? " (you)" : "") + ' · ' + esc(siteShort(s.location)) + '</div></div>' + slaCell(s) + '</div>'; }).join("") :
      '<div class="empty"><div class="ill">' + ic("check") + '</div><h3>Queue clear</h3><p>' + (S.me.role === "admin" ? "No sample is waiting for a step." : "Nothing is waiting for your role.") + '</p></div>') + '</div></section></div>' +
    '<div class="g2b"><section class="card"><div class="ch stack"><span class="hi">' + ic("bars") + '</span><div class="cht"><h2>Custody activity</h2><span class="sub">Signed step records per day, last 14 days (IST)</span></div>' + trendChip + '</div>' + barChart(days, days.map(d => stepsBy[d])) + '</section>' +
    '<section class="card"><div class="ch stack"><span class="hi">' + ic("therm") + '</span><div class="cht"><h2>Temperature compliance</h2><span class="sub">Every reading taken at handover</span></div></div><div class="donut">' + donut(inPct, readings) +
    '<div class="kvlist"><div class="lg"><span><i style="background:var(--ok-bar)"></i>Within range</span><b class="num">' + (readings - excursions) + '</b></div><div class="lg"><span><i style="background:var(--rose)"></i>Excursions</span><b class="num">' + excursions + '</b></div><hr><div class="kcap">Active samples by storage</div>' +
    STORAGE.map((st, i) => { const n = active.filter(s => (s.condition || {}).storage === st.v).length; return '<div class="sr" title="' + n + ' active sample' + (n === 1 ? '' : 's') + ' stored ' + esc(st.label) + '"><span>' + ic(["therm", "snow", "snow", "flask"][i] || "therm") + '<em>' + esc(st.v) + '</em></span><b class="pill">' + n + '</b></div>'; }).join("") + '</div></div></section></div>' +
    '<section class="card"><div class="ch"><span class="hi">' + ic("layers") + '</span><h2>Recent activity</h2><div class="r"><a class="btn sm" href="#audit">Audit trail</a></div></div><div class="feed">' + events.slice(0, 7).map(x => feedRow(x.s, x.e)).join("") + '</div></section>';
}
function barChart(days, vals) {
  const W = 600, H = 190, pl = 28, pb = 22, pt = 8, max = Math.max(4, ...vals), top = Math.ceil(max / 4) * 4, bw = (W - pl) / vals.length;
  let g = "";
  for (let i = 0; i <= 4; i++) { const y = pt + (H - pb - pt) * (1 - i / 4); g += '<line class="grid" x1="' + pl + '" x2="' + W + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (pl - 6) + '" y="' + (y + 3.5) + '" text-anchor="end">' + (top * i / 4) + '</text>'; }
  vals.forEach((v, i) => { const last = i === vals.length - 1, h = Math.max(last ? 3 : 0, (H - pb - pt) * v / top), x = pl + i * bw + bw * .2;
    g += '<rect x="' + x.toFixed(1) + '" y="' + (H - pb - h).toFixed(1) + '" width="' + (bw * .6).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" class="' + (last ? "bar now" : "bar") + '"><title>' + days[i] + ': ' + v + ' records</title></rect>';
    if ((vals.length - 1 - i) % 2 === 0) g += '<text class="ax" x="' + (x + bw * .3).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + Number(days[i].slice(8)) + ' ' + new Date(days[i] + "T12:00:00").toLocaleDateString("en-GB", { month: "short" }) + '</text>'; });
  return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Signed step records per day">' + g + '</svg></div>';
}
function donut(pct, n) {
  const r = 58, c = 2 * Math.PI * r, ok = c * pct / 100;
  return '<svg viewBox="0 0 140 140" role="img" aria-label="' + pct.toFixed(1) + '% of readings in range"><circle cx="70" cy="70" r="' + r + '" fill="none" class="ring-bad" stroke-width="14"/><circle cx="70" cy="70" r="' + r + '" fill="none" class="ring-ok" stroke-width="14" stroke-dasharray="' + ok.toFixed(2) + ' ' + c.toFixed(2) + '" transform="rotate(-90 70 70)"/><text class="big" x="70" y="74" text-anchor="middle">' + pct.toFixed(1) + '%</text><text class="small" x="70" y="94" text-anchor="middle">' + n + ' readings</text></svg>';
}
function feedRow(s, e) {
  const corr = e.type === "CORRECTION";
  if (e.type === "INVESTIGATION" || e.type === "REVIEW") return '<div class="fi" data-open="' + s.id + '" tabindex="0">' + av(e.by) + '<div class="t"><b>' + esc(uname(e.by)) + '</b> ' + (e.type === "INVESTIGATION" ? 'resolved ' + esc((FLAGNAME[e.flagCode] || "an exception").toLowerCase()) + ' on' : (e.outcome === "Approved" ? 'approved' : 'did not approve') + ' entry #' + e.reviewOf + ' on') + ' <span class="id">' + esc(s.id) + '</span><div>' + esc(e.reason) + '</div></div><time title="' + esc(fmtDT(e.at)) + '">' + ago(e.at) + '</time></div>';
  if (e.type === "CLOSE") return '<div class="fi" data-open="' + s.id + '" tabindex="0">' + av(e.by) + '<div class="t"><b>' + esc(uname(e.by)) + '</b> closed <span class="id">' + esc(s.id) + '</span>' + (closeLabel(e) !== "Closed" ? ' · ' + esc(closeLabel(e).toLowerCase()) : '') + '<div>' + esc(e.reason) + '</div></div><time title="' + esc(fmtDT(e.at)) + '">' + ago(e.at) + '</time></div>';
  if (e.type === "VOID") return '<div class="fi" data-open="' + s.id + '" tabindex="0">' + av(e.by) + '<div class="t"><b>' + esc(uname(e.by)) + '</b> voided <span class="id">' + esc(s.id) + '</span><div>' + esc(e.reason) + '</div></div><time title="' + esc(fmtDT(e.at)) + '">' + ago(e.at) + '</time></div>';
  if (e.type === "MISSING") return '<div class="fi" data-open="' + s.id + '" tabindex="0">' + av(e.by) + '<div class="t"><b>' + esc(uname(e.by)) + '</b> reported <span class="id">' + esc(s.id) + '</span> not received for step ' + e.step + ' (' + esc(e.stepName) + ')<div>' + esc(e.reason) + '</div></div><time title="' + esc(fmtDT(e.at)) + '">' + ago(e.at) + '</time></div>';
  return '<div class="fi" data-open="' + s.id + '" tabindex="0">' + av(e.by) + '<div class="t"><b>' + esc(uname(e.by)) + '</b> ' + (corr ? 'corrected ' + esc(fieldDef(Object.keys(e.values)[0]).label.toLowerCase()) + ' on' : 'signed step ' + e.step + ' (' + esc(e.stepName) + ') for') + ' <span class="id">' + esc(s.id) + '</span>' +
    '<div>' + (corr ? esc(e.reason) : (e.step === 9 ? 'Report released · ' : e.to !== e.by ? 'Handed to ' + esc(uname(e.to)) + ' · ' : '') + esc(siteShort(e.location))) + '</div></div><time title="' + esc(fmtDT(e.at)) + '">' + ago(e.at) + '</time></div>';
}
const FLAGICON = { CUSTODY: "users", CHAIN: "shield", TEMP: "therm", WARMED: "snow", OVERDUE: "clock", REVIEW: "pen" };
/* QC/QA and administrators investigate custody gaps, temperature excursions and rejected reviews. A broken seal and
   an overdue step cannot be investigated away: the first means the record is compromised, the second clears when signed. */
const canInvestigate = (f, sp) => canCorrect() && !!f.key && (!sp || !investigationDenied(sp, { flagKey: f.key }));
function excTable(rows, compact, max, emptyT, emptyP) {
  if (!rows.length) return '<div class="empty"><div class="ill">' + ic("check") + '</div><h3>' + esc(emptyT || "No open exceptions") + '</h3><p>' + esc(emptyP || (fullAccess() ? "Every chain of custody is complete and within limits." : "Nothing is open on the samples at your steps.")) + '</p></div>';
  const sorted = rows.slice().sort((a, b) => ((a.f.sev === "critical" ? 0 : 1) - (b.f.sev === "critical" ? 0 : 1)) || String(b.f.at || b.s.updatedAt).localeCompare(String(a.f.at || a.s.updatedAt)));
  const act = x => canInvestigate(x.f, x.s) ? '<button class="btn sm" data-act="investigate" data-id="' + esc(x.s.id) + '" data-key="' + esc(x.f.key) + '">' + ic("search") + 'Investigate</button>'
    : '<span class="faint xnote">' + (x.f.code === "OVERDUE" ? "Clears when signed" : x.f.code === "CHAIN" ? "Escalate to QA" : canCorrect() ? "Another reviewer investigates" : "QC / QA investigates") + '</span>';
  return '<div class="tw"><table class="' + (compact ? "exc compact" : "exc full") + '">' + '<thead><tr><th>Issue</th><th>Sample</th>' + (compact ? '' : '<th class="hide-md">Custodian</th>') + '<th>Severity</th><th class="hide-md">Updated</th>' + (compact ? '' : '<th class="xact"><span class="sr-only">Action</span></th>') + '</tr></thead><tbody>' +
    (max ? sorted.slice(0, max) : sorted).map(x => '<tr class="rowlink" data-open="' + x.s.id + '"><td class="sev ' + (x.f.sev === "critical" ? "crit" : "warn") + '">' + (compact ? '' : '<div class="sevw"><span class="sx">' + ic(FLAGICON[x.f.code] || "alert") + '</span><div class="sevc">') + '<b>' + esc(FLAGNAME[x.f.code]) + '</b><div class="sevt" title="' + esc(x.f.text) + '">' + esc(x.f.text) + '</div>' + (compact ? '' : '</div></div>') + '</td><td class="idcell"><b>' + esc(x.s.id) + '</b><span>' + esc((x.s.identity || {}).sampleType || "") + '</span></td>' +
      (compact ? '' : '<td class="hide-md cust">' + person(x.s.custodian, siteShort(x.s.location)) + '</td>') +
      '<td>' + (x.f.sev === "critical" ? '<span class="badge b-rose">Critical</span>' : '<span class="badge b-amber">Warning</span>') + '</td><td class="hide-md muted nw" title="' + esc(fmtDT(x.f.at || x.s.updatedAt)) + '">' + ago(x.f.at || x.s.updatedAt) + '</td>' + (compact ? '' : '<td class="xact">' + act(x) + '</td>') + '</tr>').join("") + '</tbody></table></div>';
}

/* ---------- registry ---------- */
function filtered() {
  const q = S.f.q.trim().toLowerCase();
  return list().filter(s => {
    if (S.f.status === "process" && !isActive(s)) return false;
    if (S.f.status === "released" && (s.stage !== 9 || closureOf(s))) return false;
    if (S.f.status === "closed" && !closureOf(s)) return false;
    if (S.f.status === "exceptions" && !flags(s).length) return false;
    if (S.f.status === "mine") { const n = nextStep(s); if (!n || (S.me.role !== "admin" && n.role !== S.me.role)) return false; }
    if (S.f.stage !== "all" && s.stage !== Number(S.f.stage)) return false;
    if (S.f.type !== "all" && (s.identity || {}).sampleType !== S.f.type) return false;
    if (q) { const id = s.identity || {}; if (![s.id, id.sampleType, id.batchLot, id.site, uname(s.custodian), s.location].join(" ").toLowerCase().includes(q)) return false; }
    return true;
  });
}
function registryView() {
  const all = list();
  const counts = { all: all.length, process: all.filter(isActive).length, released: all.filter(s => s.stage === 9 && !closureOf(s)).length, closed: all.filter(closureOf).length, exceptions: all.filter(s => flags(s).length).length,
    mine: all.filter(s => { const n = nextStep(s); return n && (S.me.role === "admin" || n.role === S.me.role); }).length };
  const mineLabel = S.me.role === "admin" ? "Actionable" : "My queue";
  const tabs = [["all", "All samples"], ["process", "In process"], ["released", "Released"]].concat([["closed", "Closed"]]).concat([["exceptions", "With exceptions"], ["mine", mineLabel]]);
  return '<div class="phx"><span class="hi">' + ic("flask") + '</span><div class="t"><h1>Sample registry</h1><p class="sub">' + (fullAccess() ? 'Every registered COI ID, its current custodian and where it is in the chain.' : 'Samples waiting at your steps (' + esc(STEPS.filter(x => x.role === S.me.role).map(x => x.n + ' ' + x.name).join(', ')) + '), samples you hold and samples you have signed.') + '</p></div><div class="acts">' + (canRegister() ? '<button class="btn pri" data-act="register">' + ic("plus") + 'Register sample</button>' : '') + '</div></div>' +
    '<section class="card"><div class="tabs pills" role="tablist">' + tabs.map(t => '<button role="tab" data-status="' + t[0] + '" class="' + (S.f.status === t[0] ? "on" : "") + '">' + t[1] + '<span class="n">' + counts[t[0]] + '</span></button>').join("") + '</div>' +
    '<div class="toolbar regbar"><label class="with-ic grow">' + ic("search") + '<input class="inp" id="f-q" placeholder="Search by COI ID, material, lot or custodian" value="' + esc(S.f.q) + '" aria-label="Search samples"></label>' +
    '<select class="inp" id="f-status" aria-label="Status">' + tabs.map(t => '<option value="' + t[0] + '"' + (S.f.status === t[0] ? " selected" : "") + '>' + (t[0] === "all" ? "Any status" : esc(t[1])) + ' (' + counts[t[0]] + ')</option>').join("") + '</select>' +
    '<select class="inp" id="f-stage" aria-label="Step"><option value="all">Any step</option>' + STEPS.map(s => '<option value="' + s.n + '"' + (String(S.f.stage) === String(s.n) ? " selected" : "") + '>Completed step ' + s.n + ': ' + esc(s.name) + '</option>').join("") + '</select>' +
    '<select class="inp" id="f-type" aria-label="Material"><option value="all">Any material</option>' + materials().map(t => '<option' + (S.f.type === t ? " selected" : "") + '>' + esc(t) + '</option>').join("") + '</select>' +
    '<button class="iconbtn" data-act="regexport" title="Export this list as CSV" aria-label="Export this list as CSV">' + ic("dl") + '</button></div>' +
    '<div id="reg-body">' + registryTable() + '</div></section>';
}
function registryTable() {
  const rows = filtered(); const pages = Math.max(1, Math.ceil(rows.length / S.PAGE)); if (S.page >= pages) S.page = pages - 1; if (S.page < 0) S.page = 0;
  const slice = rows.slice(S.page * S.PAGE, S.page * S.PAGE + S.PAGE);
  if (!rows.length) return '<div class="empty"><div class="ill">' + ic("search") + '</div><h3>No samples match</h3><p>Clear a filter or search for a different ID.</p></div>';
  return '<div class="tw"><table class="reg"><thead><tr><th>COI ID</th><th class="tycol">Material</th><th>Chain progress</th><th class="hide-md">Custodian</th><th class="hide-md">Condition</th><th>SLA</th><th>Status</th><th class="kc"><span class="sr-only">Actions</span></th></tr></thead><tbody>' +
    slice.map(s => { const c = s.condition || {}; return '<tr class="rowlink" data-open="' + s.id + '"><td class="idcell"><b>' + esc(s.id) + '</b><span class="ty">' + stype((s.identity || {}).sampleType) + '</span></td><td class="tycol">' + stype((s.identity || {}).sampleType) + '</td><td>' + stageCell(s) + '</td><td class="hide-md">' + person(s.custodian, siteShort(s.location)) + '</td><td class="hide-md">' + tempBadge(c.storage, c.temp) + '</td><td class="nw">' + slaCell(s) + '</td><td>' + statusBadge(s) + '</td><td class="kc"><button class="kebab" data-act="rowmenu" data-id="' + s.id + '" aria-label="Actions for ' + s.id + '" aria-haspopup="menu">' + ic("kebab") + '</button></td></tr>'; }).join("") +
    '</tbody></table></div><div class="foot"><span class="num">' + (S.page * S.PAGE + 1) + '–' + (S.page * S.PAGE + slice.length) + ' of ' + rows.length + ' sample' + (rows.length === 1 ? '' : 's') + '</span><div class="r"><button class="btn sm" data-page="-1"' + (S.page === 0 ? " disabled" : "") + '>Previous</button><button class="btn sm" data-page="1"' + (S.page >= pages - 1 ? " disabled" : "") + '>Next</button></div></div>';
}

/* ---------- exceptions ---------- */
function exceptionsView() {
  const fl = allFlags(); const crit = fl.filter(x => x.f.sev === "critical");
  const pend = pendingReviews(), done = resolvedEntries();
  const tab = S.excSev || "all";
  const rows = tab === "all" ? fl : fl.filter(x => (tab === "critical") === (x.f.sev === "critical"));
  const rules = [["CUSTODY", "Custody gap", 1, "A sample is reported not received, or a step is signed by someone who never received it."], ["CHAIN", "Record altered", 1, "An audit entry no longer matches its SHA-256 seal."], ["REVIEW", "QA review not approved", 1, "QC / QA did not approve a correction, void or closure."], ["WARMED", "Frozen sample warmed", 1, "A frozen sample is moved to a warmer storage condition at a step."], ["TEMP", "Temperature excursion", 0, "A reading at handover is outside the range for its storage condition."], ["OVERDUE", "SLA overdue", 0, "The next step has not been signed within its target time."]];
  const body = tab === "review" ? reviewTable(pend) : tab === "resolved" ? resolvedTable(done) : excTable(rows, false);
  return '<div class="phx"><span class="hi">' + ic("alert") + '</span><div class="t"><h1>Exceptions</h1><p class="sub">Deviations detected automatically from the custody record. QC / QA investigates each one, and reviews every correction, void and closure.</p></div></div>' +
    (fullAccess() ? '' : (() => { const mine = fl.filter(x => needsMe(x.s)).length; return '<div class="alert info">' + ic("info") + '<span>You see exceptions on samples you have handled, for information. ' + (mine ? '<b>' + mine + ' ' + (mine === 1 ? 'is' : 'are') + ' waiting at your team\'s step</b> and need' + (mine === 1 ? 's' : '') + ' your action.' : '<b>None need your action.</b>') + ' QC / QA follows up every exception.</span></div>'; })()) +
    '<section class="card"><div class="tabs pills" role="tablist">' + [["all", "All open", fl.length], ["critical", "Critical", crit.length], ["warning", "Warnings", fl.length - crit.length], ["review", "Awaiting QA review", pend.length], ["resolved", "Resolved", done.length]].map(t => '<button role="tab" data-sev="' + t[0] + '" class="' + (tab === t[0] ? "on" : "") + '">' + t[1] + '<span class="n">' + t[2] + '</span></button>').join("") + '</div>' + body + '</section>' +
    '<section class="card"><div class="ch tkh ach"><span class="hi">' + ic("info") + '</span><h2>What raises an exception</h2><span class="sub">Checked automatically on every signed entry</span></div><div class="rules r6">' +
    rules.map(x => '<div class="rule ' + (x[2] ? "crit" : "warn") + '"><div class="rh"><span class="sx">' + ic(FLAGICON[x[0]]) + '</span>' + (x[2] ? '<span class="badge b-rose">Critical</span>' : '<span class="badge b-amber">Warning</span>') + '</div><b>' + x[1] + '</b><p>' + x[3] + '</p></div>').join("") + '</div></section>';
}
