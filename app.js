/* Survivin, revision material for the UK MLA. Plain JavaScript, no libraries. Data lives in data/*.js */
(function () {
'use strict';
const VER = (document.currentScript.src.match(/\?v=.*$/) || [''])[0]; // new version number = browsers fetch fresh files
const IX = window.MLA_INDEX, C = IX.cards, SYS = {}, DATA = {}, waiting = {};
IX.systems.forEach((s, i) => { s.no = i + 1; SYS[s.id] = s; });
const T = {}; IX.tables.forEach(t => T[t[0]] = { n: t[0], title: t[1], sys: t[2], sec: t[3], card: t[4], fig: t[5] });
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const app = $('#app'), q = $('#q'), drop = $('#drop'), finder = $('#finder'), top_ = $('#top');
const extra = $('#extra');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sysOf = id => id.split('/')[0], homeOf = id => (C[id] && C[id].h) || id;
const col = id => `--c:#${SYS[sysOf(id)].color}`;
const href = id => C[id] && C[id].h ? `#/${C[id].h}?v=${sysOf(id)}` : `#/${id}`;
const plain = s => s.replace(/\{\{[^|{}]*\|([^{}]*)\}\}/g, '$1');

/* ---------- data loading (script tags, so it also works from a folder) ---------- */
const PICS = {}, packs = {};
let DG = null, dgP; window.MLA = { drugs(o) { DG = o; }, mech(o) { for (const k in o) if (DG.classes[k]) DG.classes[k].e = o[k]; }, pics(k, o) { Object.assign(PICS, o); }, add(id, d) { DATA[id] = d; (waiting[id] || []).forEach(f => f(d)); delete waiting[id]; } };
function load(id) {
  if (DATA[id]) return Promise.resolve(DATA[id]);
  return new Promise((ok, no) => {
    if (waiting[id]) return waiting[id].push(ok);
    waiting[id] = [ok];
    const s = document.createElement('script'); s.src = `data/${id}.js${VER}`;
    s.onerror = () => { delete waiting[id]; s.remove(); no(new Error(id)); };
    document.head.append(s);
  });
}
function pictures() {
  const by = {}; $$('img[data-pic]', app).forEach(i => (by[i.dataset.pack] = by[i.dataset.pack] || []).push(i));
  for (const k in by) (packs[k] = packs[k] || new Promise((ok, no) => { const s = document.createElement('script'); s.src = `pictures/${k}.js${VER}`; s.onload = ok; s.onerror = no; document.head.append(s); }))
    .then(() => by[k].forEach(i => { i.src = PICS[i.dataset.pic]; })).catch(() => { delete packs[k]; });
}
const script = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = f + VER; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(f)); }; document.head.append(s); });
const loadDrugs = () => dgP || (dgP = script('data/drugs.js').then(() => script('data/mech.js')).then(() => DG).catch(e => { dgP = null; throw e; }));
let allP; const loadAll = () => allP || (allP = Promise.all([loadDrugs(), ...IX.systems.map(s => load(s.id))]).then(buildText).catch(e => { allP = null; throw e; }));

/* ---------- text folding: oedema = edema, haem = hem, accents ignored ---------- */
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[aoæœ]e|[æœ]/g, 'e').replace(/[-/]/g, ' ');
const words = s => fold(s).split(/[^a-z0-9.%+<>≥≤]+/).filter(Boolean);
function rx(terms) {
  const p = terms.filter(t => t.length > 1 || /\d/.test(t)).map(t => [...t].map(c => c === 'e' ? '(?:[ao]e|[eéèêë])' : c === 'o' ? '[oöó]' : c === 'a' ? '[aäá]' : c === 'u' ? '[uü]' : c === 's' ? "[’']?s" : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('')).sort((a, b) => b.length - a.length);
  return p.length ? new RegExp('(^|[^a-z0-9])(' + p.join('|') + ')', 'gi') : null;
}
const hl = (text, r) => { if (!r) return esc(text); let o = '', i = 0, m; r.lastIndex = 0; while ((m = r.exec(text))) { const a = m.index + m[1].length; o += esc(text.slice(i, a)) + '<mark>' + esc(m[2]) + '</mark>'; i = a + m[2].length; r.lastIndex = i; } return o + esc(text.slice(i)); };

/* ---------- search ---------- */
const STOP = new Set(['the', 'of', 'and', 'in', 'a', 'an', 'with', 'for', 'to', 'is', 'what', 'how', 'or', 'on']);
const NAMES = Object.keys(C).filter(id => !C[id].h).map(id => {
  const c = C[id], a = (c.a || []).slice(); (c.n.match(/\(([^)]*)\)/g) || []).forEach(x => x.slice(1, -1).split(/[,/]/).forEach(y => a.push(y.trim())));
  const f = fold(c.n).trim(), hid = [];
  const iw = words(c.n.replace(/\([^)]*\)/g, '')).filter(w => !STOP.has(w)); if (iw.length > 2) hid.push(iw.map(w => w[0]).join(''));
  return { id, f, bare: fold(c.n.replace(/\([^)]*\)/g, '')).replace(/[:\s]+/g, ' ').trim(), w: words(c.n), x: hid, g: words(SYS[sysOf(id)].name + (sysOf(id) === 'paediatrics' ? ' child children infant baby kids' : sysOf(id) === 'obstetrics' ? ' pregnancy pregnant' : '')), a: a.map(x => ({ t: x, f: fold(x).replace(/[:\s]+/g, ' ').trim(), w: words(x) })) };
});
const NM = Object.fromEntries(NAMES.map(n => [n.id, n]));
const terms = s => { const w = words(s), k = w.filter(x => !STOP.has(x)); return k.length ? k : w; };
const allIn = (ts, ws) => ts.every(t => ws.some(w => w.startsWith(t)));
function nameScore(n, f, ts) {
  if (n.f === f || n.bare === f) return 100;
  for (const a of n.a) if (a.f === f) return 96;
  if (n.x.includes(f)) return 92;
  if (n.bare.startsWith(f + ' ')) return 90 - n.w.length * .4;
  if (n.f.startsWith(f)) return 84 - n.w.length * .4;
  if (allIn(ts, n.w)) return 74 - n.w.length * .6;
  for (const a of n.a) if (a.f.startsWith(f)) return 70 - a.w.length * .5;
  for (const a of n.a) if (allIn(ts, a.w)) return 60 - a.w.length * .5;
  const pool = n.w.concat(...n.a.map(a => a.w)); if (allIn(ts, pool)) return 45;
  if (ts.length > 1 && ts.some(t => pool.some(w => w.startsWith(t))) && allIn(ts, pool.concat(n.g))) return 72 - n.w.length * .6;
  return 0;
}
function dist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return 9;
  let p = [], pp, r = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { pp = p; p = r; r = [i]; for (let j = 1; j <= b.length; j++) { r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], pp[j - 2] + 1); } }
  return r[b.length];
}
function byName(s) {
  const f = fold(s).replace(/[:\s]+/g, ' ').trim(), ts = terms(s); if (!f || !ts.length) return [];
  const out = NAMES.map(n => ({ id: n.id, s: nameScore(n, f, ts) })).filter(x => x.s), top = out.some(x => x.s >= 92);
  return out.filter(x => !(f.length < 4 && top) || x.s >= 92 || NM[x.id].w.includes(f) || NM[x.id].a.some(a => a.w.includes(f))).sort((a, b) => b.s - a.s || C[a.id].n.length - C[b.id].n.length);
}
function nearNames(s) {
  const ts = terms(s).filter(t => t.length > 3); if (!ts.length) return [];
  return NAMES.map(n => { let sum = 0; const ws = n.w.concat(...n.a.map(a => a.w)); for (const t of ts) { const mx = t.length > 7 ? 2 : 1; let b = 9; for (const w of ws) { if (w[0] !== t[0] && t.length < 6) continue; b = Math.min(b, dist(t, w, mx), w.length > t.length ? dist(t, w.slice(0, t.length), mx) : 9); } if (b > mx) return null; sum += b; } return { id: n.id, s: sum + n.w.length * .05 }; }).filter(Boolean).sort((a, b) => a.s - b.s);
}
/* text inside cards: one entry per line */
const KIND = { 'DEFINITION / EPIDEMIOLOGY': 'def', 'AETIOLOGY / RISK FACTORS': 'def', OVERVIEW: 'def', 'WHAT IT IS': 'def', 'LAW AND GUIDANCE': 'def', 'BACKGROUND AND GUIDANCE': 'def', 'CLINICAL FEATURES': 'fea', 'KEY RULES': 'fea', 'KEY POINTS': 'fea', INVESTIGATIONS: 'inv', DIAGNOSIS: 'inv', CHECK: 'inv', 'CHECK AND RECORD': 'inv', 'EXAM PEARLS': 'prl' };
const WHERE = [['nam', 'Condition name'], ['eme', 'Emergency box'], ['def', 'Definition and causes'], ['fea', 'Clinical features'], ['inv', 'Investigations'], ['man', 'Management'], ['prl', 'Exam points'], ['tab', 'Tables']];
const WN = Object.fromEntries(WHERE);
let TEXT = null;
function buildText() {
  if (TEXT) return; TEXT = [];
  for (const id in C) {
    const d = DATA[sysOf(id)].cards[id], L = [], add = (k, t, n) => { t = plain(t).replace(/:\n/g, ': ').replace(/\n/g, '; '); L.push({ k, t, f: ' ' + words(t).join(' ') + ' ', n }); };
    if (d.e) add('eme', d.e);
    d.b.forEach(b => b[1].forEach(x => add(KIND[b[0]] || 'def', x)));
    d.m.forEach(m => m[1].forEach(x => add('man', x)));
    (d.t || []).forEach(t => { if (t.rows && !t.ptr) t.rows.forEach(r => add('tab', r.join('; '), t.n)); if (t.caps) t.caps.forEach(x => add('tab', x, t.n)); });
    TEXT.push({ id, L, all: L.map(l => l.f).join('') });
  }
}
const bodyT = t => ' ' + t + (t.length < 4 ? ' ' : '');
function inText(s) {
  const ts = terms(s).map(bodyT); if (!TEXT || !ts.length || (ts.length === 1 && ts[0].length < 4)) return [];
  const W = { eme: 3, fea: 3, prl: 3, inv: 2.5, man: 2.5, def: 2, tab: 1 }, out = [], f = ' ' + words(s).join(' ');
  for (const c of TEXT) {
    if (!ts.every(t => c.all.includes(t))) continue;
    let best = null, sc = 0; const kinds = {};
    for (const l of c.L) {
      const n = ts.filter(t => l.f.includes(t)).length; if (!n) continue;
      const full = n === ts.length, v = (full ? 20 : n * 3) + W[l.k] + (ts.length > 1 && l.f.includes(f) ? 8 : 0) - l.f.length / 400;
      if (full || ts.length > 1) kinds[l.k] = Math.max(kinds[l.k] || 0, full ? 2 : 1);
      if (!best || v > best.v) best = { v, l }; sc += full ? 1 : .1;
    }
    out.push({ id: c.id, s: best.v + Math.min(sc, 6), l: best.l, kinds });
  }
  const got = new Set(); return out.sort((a, b) => b.s - a.s).filter(x => { const h = homeOf(x.id); return got.has(h) ? false : got.add(h); });
}
const TB = IX.tables.filter(t => t[1] && !t[5]).map(t => ({ n: t[0], t: t[1], w: words(t[1]) }));
const inTables = s => { const ts = terms(s); return ts.length ? TB.filter(t => ts.every(x => x.length < 4 ? t.w.includes(x) : t.w.some(w => w.startsWith(x)))) : []; };
let DR = null;
const ASK = new Set(['side', 'effect', 'effects', 'dose', 'doses', 'mechanism', 'contraindication', 'contraindications', 'class', 'drug', 'drugs', 'examples', 'monitoring', 'monitor', 'renal', 'impairment', 'hepatic']);
const dHref = k => k.startsWith('c.') ? `#/class/${k.slice(2)}` : `#/drug/${k}`;
/* every drug and every class once: own name first, then drugs found through their class */
function drugHits(s, r, n) {
  if (!DG) return [];
  if (!DR) DR = [...Object.entries(DG.drugs).map(([k, d]) => ({ k, n: d.n, u: (d.u || []).length, w: words(d.n), g: d.c.flatMap(c => words(DG.classes[c].n)), sub: d.c.length ? d.c.map(c => DG.classes[c].n).join('; ') : 'Drug' })),
    ...Object.entries(DG.classes).map(([k, c]) => ({ k: 'c.' + k, n: c.n, u: (c.u || []).length, w: words(c.n), g: [], cls: 1, sub: 'Drug class: ' + c.d.map(d => DG.drugs[d].n).join(', ') }))];
  const ts = terms(s).filter(t => !ASK.has(t)); if (!ts.length || ts.join('').length < 3) return [];
  const f = ts.join(' ');
  return DR.map(d => ({ d, s: d.w.join(' ') === f ? 9 : d.w.join(' ').startsWith(f) ? 7 : allIn(ts, d.w) ? 5 : allIn(ts, d.w.concat(d.g)) ? 2 : 0 })).filter(x => x.s).sort((a, b) => b.s - a.s || b.d.u - a.d.u || a.d.n.length - b.d.n.length).slice(0, n).map(x => x.d);
}
const tHref = n => { const t = T[n]; return t.card ? `${href(t.card)}${C[t.card].h ? '&' : '?'}t=${n}` : `#/${t.sys}?t=${n}`; };

/* ---------- search box ---------- */
let opts = [], sel = -1;
function openDrop(html) { drop.innerHTML = html; drop.hidden = false; q.setAttribute('aria-expanded', 'true'); opts = $$('.opt', drop); sel = -1; opts.forEach((o, i) => { o.id = 'o' + i; o.setAttribute('role', 'option'); }); }
function closeDrop() { drop.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); sel = -1; }
function pick(i) { if (!opts.length) return; opts.forEach(o => o.removeAttribute('aria-selected')); sel = (i + opts.length) % opts.length; const o = opts[sel]; o.setAttribute('aria-selected', 'true'); o.scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', o.id); }
const enc = encodeURIComponent, sHref = s => `#/search?q=${enc(s)}`;
function suggest() {
  const s = q.value.trim(); $('#clear').hidden = !q.value; $('#hint').hidden = !!q.value;
  if (!s) return closeDrop();
  const r = rx(terms(s)), nm = byName(s), seen = new Set(nm.slice(0, 7).map(x => x.id)); let h = '';
  const one = (id, sub) => `<a class="opt" style="${col(id)}" href="${href(id)}"><b>${hl(C[id].n, r)}</b><span class="tag">${SYS[sysOf(id)].name}</span>${sub || ''}</a>`;
  if (nm.length) h += '<h2>Conditions</h2>' + nm.slice(0, 7).map(x => { const c = C[x.id], via = !words(c.n).some(w => terms(s).some(t => w.startsWith(t))) && (c.a || []).find(a => terms(s).every(t => words(a).some(w => w.startsWith(t)))); return one(x.id, via && via.length > 3 ? `<small>Also called ${hl(via, r)}</small>` : c.q ? `<small>${esc(c.q)}</small>` : ''); }).join('');
  if (TEXT) {
    const tx = inText(s).filter(x => !seen.has(homeOf(x.id))).slice(0, 5);
    if (tx.length) h += '<h2>Inside the cards</h2>' + tx.map(x => `<a class="opt" style="${col(x.id)}" href="${href(x.id)}${href(x.id).includes('?') ? '&' : '?'}q=${enc(s)}"><b>${esc(C[x.id].n)}</b><span class="tag">${WN[x.l.k]}</span><small>${hl(x.l.t, r)}</small></a>`).join('');
  } else loadAll().then(() => { if (q.value.trim() !== s || document.activeElement !== q) return; const keep = sel >= 0 && opts[sel].getAttribute('href'); suggest(); if (keep) pick(Math.max(0, opts.findIndex(o => o.getAttribute('href') === keep))); }, () => {});
  const tb = inTables(s).slice(0, 3);
  if (tb.length) h += '<h2>Tables</h2>' + tb.map(t => `<a class="opt" style="--c:#${SYS[T[t.n].sys].color}" href="${tHref(t.n)}"><b>${hl(t.t, r)}</b><span class="tag">${SYS[T[t.n].sys].name}</span></a>`).join('');
  const dr = drugHits(s, r, 3), first = dr.length && words(dr[0].n).join(' ').startsWith(terms(s).join(' '));
  if (dr.length) { const x = '<h2>Drugs</h2>' + dr.map(d => `<a class="opt" style="--c:#546E7A" href="${dHref(d.k)}"><b>${hl(d.n, r)}</b><span class="tag">${d.cls ? 'Drug class' : 'Drug'}</span><small>${esc(d.sub)}</small></a>`).join(''); h = first ? x + h : h + x; }
  if (!h) { const nr = nearNames(s).slice(0, 5); h = nr.length ? '<h2>Did you mean</h2>' + nr.map(x => one(x.id)).join('') : `<p class="none">${TEXT ? 'No card mentions this. Try a shorter word or another spelling.' : 'Searching inside the cards'}</p>`; }
  if (TEXT || nm.length) h += `<a class="opt all" href="${sHref(s)}">See all results for “${esc(s)}”</a>`;
  openDrop(h);
}
q.addEventListener('input', suggest);
q.addEventListener('focus', () => { loadAll().catch(() => {}); if (q.value.trim()) suggest(); });
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); drop.hidden ? suggest() : pick(sel + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); pick(sel - 1); }
  else if (e.key === 'Escape') { drop.hidden ? q.blur() : closeDrop(); }
  else if (e.key === 'Enter') { const s = q.value.trim(); if (!s) return; const o = opts[sel]; closeDrop(); location.hash = o ? o.getAttribute('href') : sHref(s); q.blur(); }
});
$('#clear').addEventListener('click', () => { q.value = ''; suggest(); q.focus(); });
drop.addEventListener('click', e => { if (e.target.closest('a')) { closeDrop(); q.blur(); } });
document.addEventListener('pointerdown', e => { if (!finder.contains(e.target)) closeDrop(); });
document.addEventListener('keydown', e => { if ((e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); if (document.body.classList.contains('covered')) { location.hash = '#/systems'; setTimeout(() => q.focus(), 60); } else { q.focus(); q.select(); } } });

/* ---------- ECGs: data/ecg.js holds the traces and the viewer; this list says which card shows which trace ---------- */
const ECGS = {'cardiology/ecg-interpretation': ['normal'], 'cardiology/av-block-1st-degree': ['avb1'], 'cardiology/av-block-2nd-degree-mobitz-i-wenckebach': ['mob1'], 'cardiology/av-block-2nd-degree-mobitz-ii': ['mob2'], 'cardiology/av-block-3rd-degree-complete-heart-block': ['chb'], 'cardiology/bundle-branch-block-lbbb': ['lbbb'], 'cardiology/bundle-branch-block-rbbb': ['rbbb'], 'cardiology/bifascicular-and-trifascicular-block-hemiblock': ['bifas'], 'cardiology/atrial-fibrillation-af': ['af', 'digoxin'], 'cardiology/atrial-flutter': ['flutter'], 'cardiology/tachyarrhythmias-svt-avnrt': ['avnrt'], 'cardiology/tachyarrhythmias-wolff-parkinson-white-wpw': ['wpw'], 'cardiology/ectopic-beats-atrial-ventricular': ['pvc'], 'cardiology/tachyarrhythmias-ventricular-tachycardia-vt': ['vt'], 'cardiology/tachyarrhythmias-torsades-de-pointes': ['torsades'], 'cardiology/tachyarrhythmias-ventricular-fibrillation-vf': ['vf'], 'cardiology/acute-coronary-syndrome-stemi': ['ant', 'antlat', 'inf', 'post'], 'cardiology/acute-coronary-syndrome-nstemi': ['nstemi', 'tinv'], 'cardiology/pericarditis-acute': ['pericarditis'], 'cardiology/hypertrophic-cardiomyopathy-hcm-hocm': ['hcm'], 'respiratory/pulmonary-hypertension': ['rvh'], 'respiratory/venous-thromboembolism-dvt-and-pe': ['pe'], 'renal/hyperkalaemia': ['hyperk'], 'renal/hypokalaemia': ['hypok'], 'cardiology/long-qt-syndrome-congenital': ['longqt'], 'acute-care/digoxin-toxicity': ['digoxin'], 'cardiology/brugada-syndrome': ['brugada'], 'acute-care/hypothermia': ['hypothermia'], 'acute-care/tricyclic-antidepressant-overdose': ['tca'], 'cardiology/long-qt-syndrome-drug-induced': ['longqt'], 'cardiology/cardiac-arrest-shockable-vf-pulseless-vt': ['vf', 'vt'], 'cardiology/acute-coronary-syndrome-unstable-angina': ['nstemi', 'tinv'], 'cardiology/hypertension-essential': ['lvh'], 'cardiology/aortic-stenosis': ['lvh'], 'cardiology/cor-pulmonale': ['rvh']};
const FLOWS = ['cardiology/acute-coronary-syndrome-stemi', 'cardiology/cardiac-arrest-non-shockable-pea-asystole', 'cardiology/cardiac-arrest-shockable-vf-pulseless-vt', 'cardiology/heart-failure-hfref-systolic', 'cardiology/hypertension-essential', 'endocrine/diabetic-ketoacidosis-dka', 'endocrine/type-2-diabetes-mellitus', 'neurology/status-epilepticus', 'paediatrics/asthma-childhood', 'renal/hyperkalaemia', 'respiratory/asthma-chronic', 'respiratory/chronic-obstructive-pulmonary-disease-copd', 'respiratory/venous-thromboembolism-dvt-and-pe'];
let flowP; const loadFlow = () => flowP || (flowP = script('data/flow.js').then(() => window.MLA_FLOW).catch(e => { flowP = null; throw e; }));
let figP; const loadFigs = () => figP || (figP = script('data/figs.js').then(() => window.MLA_FIGS).catch(() => { figP = null; return { f: {}, c: {} }; }));
const CRED = { B: 'Anatomical models: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan.', H: 'Body model: MakeHuman, CC0.', BH: 'Anatomical models: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan; MakeHuman, CC0.', x: 'X-rays (a) to (c): Ezzati and Pezeshk, <a href="https://doi.org/10.3390/diagnostics12092134" target="_blank" rel="noopener">Diagnostics 2022;12(9):2134</a>, CC BY 4.0. Bones in (d): BodyParts3D, CC BY-SA 2.1 Japan.' };
const figSrc = (F, k) => `figures/${k}.webp?h=${F.f[k][6]}`;
const figure = (F, k, h) => { const [t, n, c, a, w, y] = F.f[k]; return `<figure class="fg">${t && !h ? `<figcaption>${esc(t)}</figcaption>` : ''}<button type="button" data-fig="${k}" aria-label="Enlarge: ${esc(t || a)}"><img loading="lazy" decoding="async" src="${figSrc(F, k)}" width="${w}" height="${y}" alt="${esc(a)}"></button>${n ? `<p>${esc(n)}</p>` : ''}${CRED[c] ? `<p class="fc">${CRED[c]}</p>` : ''}</figure>`; };
const FNAME = { 'nephrotic-injury-mechanisms': 'Nephrotic syndrome: mechanisms of injury', 'nephritic-injury-mechanisms': 'Nephritic syndrome: mechanisms of injury', 'postpartum-haemorrhage': 'Primary postpartum haemorrhage: causes and management' };
function putFigs(F, id) { // top of the page, above Management, after Management, and closed ones below them
  const c = F.c[id]; if (!c) return;
  const g = $('.card .guide'), q = $('.card .quad'), m = $('.card .man'), box = (ks, x = '') => { const e = document.createElement('section'); e.className = 'figbox'; e.innerHTML = ks.map(k => figure(F, k)).join('') + x; return e; };
  const more = c[3].length ? `<div class="fmore"><h2>${c[0].length + c[1].length + c[2].length ? 'More figures' : 'Figures'}</h2>${c[3].map(k => `<details><summary>${esc(F.f[k][0] || FNAME[k])}</summary>${figure(F, k, 1)}</details>`).join('')}</div>` : '';
  if (c[0].length) (g || q).before(box(c[0]));
  if (g) { if (c[1].length || c[2].length || more) g.after(box([...c[1], ...c[2]], more)); return; }
  if (!m) return; if (c[1].length) q.after(box(c[1])); if (c[2].length || more) m.after(box(c[2], more));
}
const figName = (F, k) => F.f[k][0] || FNAME[k];
/* the page Figures: every figure once under its main system; one system also shows the figures it shares with others, #/figures or #/figures/renal */
function figuresPage(sys) {
  return loadFigs().then(F => {
    if (!F.s) throw Error('figs.js');
    const L = IX.systems.filter(S => F.s[S.id]), all = Object.keys(F.f).length, say = n => n + (n === 1 ? ' figure' : ' figures'), one = SYS[sys] && F.s[sys] ? sys : '';
    const key = {}; Object.keys(F.f).forEach(k => key[k] = words(figName(F, k) + ' ' + F.f[k][3] + ' ' + F.p[k].map(i => C[i].n + ' ' + (C[i].a || []).join(' ')).join(' ')));
    const links = k => { const a = F.p[k].map(i => `<a href="${href(i)}">${esc(C[i].n)}</a>`); return a.slice(0, 3).join(', ') + (a.length > 3 ? ` <span>and ${a.length - 3} more</span>` : ''); };
    const item = k => { const [, , , a, w, y] = F.f[k]; return `<li><button type="button" data-fig="${k}"><span class="fth${w / y > 4 / 3 ? ' wide' : ''}"><img loading="lazy" decoding="async" src="thumbs/${k}.webp?h=${F.f[k][6]}" width="560" height="${Math.round(560 * y / w)}" alt=""></span><b>${esc(figName(F, k))}</b></button><p>${links(k)}</p></li>`; };
    paint(`<main id="main" class="wrap figs" tabindex="-1"><nav class="fside" aria-label="Figures by system"><a href="#/figures"${one ? '' : ' aria-current="page"'}>All systems<i>${all}</i></a>${L.map(S => `<a href="#/figures/${S.id}" style="--c:#${S.color}"${S.id === one ? ' aria-current="page"' : ''}>${S.name}<i>${F.s[S.id].length + (F.z[S.id] || []).length}</i></a>`).join('')}</nav><div><h1 class="h1">Figures${one ? ': ' + SYS[one].name : ''}</h1><p class="lead">Select a figure to enlarge it, or a condition to open its page.</p><div class="tools"><div class="field"><label for="f">Figure or condition contains</label><input id="f" type="text" autocomplete="off"></div><div class="field fsys"><label for="fs">System</label><select id="fs"><option value="">All systems</option>${L.map(S => `<option value="${S.id}"${S.id === one ? ' selected' : ''}>${S.name}</option>`).join('')}</select></div><span class="count" id="n" role="status"></span></div><div id="out"></div></div></main>`, 'Figures' + (one ? ': ' + SYS[one].name : ''));
    const go = () => {
      const f = terms($('#f').value), ok = k => allIn(f, key[k]); let n = 0;
      const h = L.filter(S => !one || S.id === one).map(S => {
        const r = F.s[S.id].filter(ok), z = (F.z[S.id] || []).filter(k => ok(k) && one); n += r.length + z.length; if (!r.length && !z.length) return '';
        return `<section class="fsec" style="--c:#${S.color}"><h2>${S.name}</h2>${r.length ? `<ul class="fgrid">${r.map(item).join('')}</ul>` : ''}${z.length ? `<h3>Figures from other systems</h3><ul class="fgrid">${z.map(item).join('')}</ul>` : ''}</section>`;
      }).join('');
      $('#out').innerHTML = h || none; $('#n').textContent = say(n);
    };
    $('#f').oninput = go; $('#fs').onchange = e => { location.hash = '#/figures' + (e.target.value ? '/' + e.target.value : ''); }; go();
  });
}
function openFig(k) { // enlarged view with legend, credit and, on the page Figures, the conditions
  const F = window.MLA_FIGS, d = $('#figv'), o = $('img', d), [, n, c, a, w, y] = F.f[k];
  $('h2', d).textContent = figName(F, k); o.removeAttribute('src'); o.width = w; o.height = y; o.alt = a; o.src = figSrc(F, k);
  $('.fnote', d).innerHTML = `${n ? `<p>${esc(n)}</p>` : ''}${$('.figs') ? `<p>Conditions: ${F.p[k].map(i => `<a href="${href(i)}">${esc(C[i].n)}</a>`).join(', ')}</p>` : ''}${CRED[c] ? `<p class="fc">${CRED[c]}</p>` : ''}`;
  d.showModal(); $('div', d).scrollTo(0, 0);
}
let ecgP; const loadEcg = () => ecgP || (ecgP = script('data/ecg.js').then(() => window.MLA_ECG).catch(e => { ecgP = null; throw e; }));
const ecgPage = k => loadEcg().then(E => E.page(k, paint, band('cardiology', 'ecgs'), id => `<a href="${href(id)}">${esc(C[homeOf(id)].n)}</a>`));

/* ---------- drawing cards ---------- */
let HL = null;
function txt(s) {
  return s.split(/(\{\{[^{}]*\}\})/).map(p => {
    const m = /^\{\{([^|]*)\|(.*)\}\}$/.exec(p); if (!m) return hl(p, HL);
    if (m[1][0] === '^') return `<a class="x" href="${tHref(+m[1].slice(1))}">${hl(m[2], HL)}</a>`;
    if (m[1][0] === '~') return `<a class="d" href="${dHref(m[1].slice(1))}">${hl(m[2], HL)}</a>`;
    if (m[1][0] === '@') return `<a class="x" href="#/${m[1].slice(1).split('/')[0]}">${hl(m[2], HL)}</a>`;
    return `<a class="x" href="${href(m[1])}" title="${esc(C[m[1]].n)}, ${SYS[sysOf(m[1])].name}">${hl(m[2], HL)}</a>`;
  }).join('');
}
const LAB = { 'DEFINITION / EPIDEMIOLOGY': ['Definition and epidemiology', 1], 'AETIOLOGY / RISK FACTORS': ['Aetiology and risk factors', 2], 'CLINICAL FEATURES': ['Clinical features', 3], INVESTIGATIONS: ['Investigations', 4], OVERVIEW: ['Overview', 1], DIAGNOSIS: ['Diagnosis', 4], 'EXAM PEARLS': ['Exam points', 2], 'WHAT IT IS': ['What it is', 1], 'LAW AND GUIDANCE': ['Law and guidance', 2], 'KEY RULES': ['Rules', 3], 'CHECK AND RECORD': ['Check and record', 4], 'BACKGROUND AND GUIDANCE': ['Background and guidance', 2], 'KEY POINTS': ['Main points', 3], CHECK: ['Check', 4] };
/* one card line; a long line is stored as several short ones, a first line that ends with a colon is their label */
const ps = s => { const p = s.split('\n').filter(Boolean), lab = p.length > 2 && p[0].endsWith(':'); return p.map((x, i) => `<p${lab ? i ? ' class="in"' : ' class="lb"' : ''}>${txt(x)}</p>`).join(''); };
function table(t) {
  if (t.ptr) return '';
  if (t.note) return `<p>${txt(t.note)}</p>`;
  const h = t.title ? `<h2>${esc(t.title)}</h2>` : '';
  if (t.fig) return `<div class="tb" id="t${t.n}">${h}<div class="figs">${t.fig.map((f, i) => `<figure><button type="button" data-zoom aria-label="Enlarge: ${esc(t.caps[i] || 'picture')}"><img data-pic="${f}" data-pack="${t.pk}" width="${t.wh[i][0]}" height="${t.wh[i][1]}" alt="${esc(t.caps[i] || '')}"></button><figcaption>${esc(t.caps[i] || '')}</figcaption></figure>`).join('')}</div></div>`;
  return `<div class="tb" id="t${t.n}">${h}<div class="scroll"><table><thead><tr>${t.head.map(x => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(c => `<td>${txt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}
function body(d) {
  const bx = b => { const [l, k] = LAB[b[0]] || [b[0], 1]; return `<section class="box k${k}${b[0] === 'EXAM PEARLS' && d.b.length % 2 ? ' wide' : ''}"><h2>${l}</h2>${b[1].map(ps).join('')}</section>`; };
  return (d.e ? `<p class="emer"><b>Emergency:</b> ${txt(d.e)}</p>` : '') + `<div class="quad">${d.b.map(bx).join('')}</div>` +
    `<section class="man"><h2>${d.mt === 'IN PRACTICE' ? 'In practice' : 'Management'}</h2>${d.m.map(m => (m[0] ? `<h3>${hl(m[0], HL)}</h3>` : '') + (m[1].length ? `<div>${m[1].map(ps).join('')}</div>` : '')).join('')}</section>` + (d.t || []).map(table).join('');
}
/* topics that are not diseases: step guides, guides and booklets (data/layouts.js). Every line comes from the card data. */
const LAY = window.MLA_LAYOUTS || {};
const lineOf = (x, id) => { if (typeof x === 'string') return x; const [, t, i, j] = /^([bm])(\d+)\.(\d+)$/.exec(x[0]), c = DATA[sysOf(id)].cards[x[1] || id]; return c[t][+i][1][+j]; };
function lines(L, id) {
  const T = L.map(x => lineOf(x, id)).filter(Boolean), term = /^((?:\{\{[^{}]*\}\}|[^:.;{}]){2,90}): (.+)$/, k = T.filter(s => { const m = term.exec(s); return m && plain(m[1]).length < 44; }).length, terms_ = k > 1 && k >= T.length * .6;
  return T.map(s => {
    if (s.includes('\n')) return ps(s);
    if (/^1\. .+\s2\. /.test(s)) return `<ol>${s.split(/(?:^|\s)\d\. /).filter(Boolean).map(x => `<li>${txt(x)}</li>`).join('')}</ol>`;
    const m = terms_ && term.exec(s); return m && plain(m[1]).length < 44 ? `<p><b>${txt(m[1])}:</b> ${txt(m[2])}</p>` : `<p>${txt(s)}</p>`;
  }).join('');
}
const TWO = `<div class="two2"><table><thead><tr><td></td><th scope="col">Disease</th><th scope="col">No disease</th></tr></thead><tbody><tr><th scope="row">Test positive</th><td class="ok">TP, true positive</td><td>FP, false positive</td></tr><tr><th scope="row">Test negative</th><td>FN, false negative</td><td class="ok">TN, true negative</td></tr></tbody></table></div>`;
function part(o, id) {
  const D = DATA[sysOf(id)];
  if (o.x) return TWO;
  if (o.sec) return table(Object.values(D.secTables).flat().find(t => t.n === o.sec));
  if ('t' in o) return table(D.cards[o.c || id].t[o.t]);
  const up = o.pl ? `<p class="ld1">${txt(o.pl)}</p>` : '', dn = o.z ? `<p class="ld2">${txt(o.z)}</p>` : '';
  if (o.tb) return `<section class="tb gt"><h2>${hl(o.h, HL)}</h2>${up}<div class="scroll"><table class="n${o.tb[0].length}"><thead><tr>${o.tb[0].map(x => x ? `<th scope="col">${esc(x)}</th>` : '<td></td>').join('')}</tr></thead><tbody>${o.tb.slice(1).map(r => `<tr>${r.map((c, i) => `<td${o.tb[0][i] ? ` data-l="${esc(o.tb[0][i])}"` : ''}>${txt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${dn}</section>`;
  if (o.ol) return `<section class="gd"><h2>${hl(o.h, HL)}</h2><div>${up}<ol>${o.ol.map(x => `<li>${txt(x)}</li>`).join('')}</ol>${dn}</div></section>`;
  if (o.n) return `<section class="stp"><span class="mk">${o.n}</span><div><h2>${hl(o.h, HL)}${o.s ? `<small>${esc(o.s)}</small>` : ''}</h2><div class="ld${o.a && o.l ? ' both' : ''}">${o.a ? `<div class="lk"><h3>${(LAY[id].lb || ['Look for'])[0]}</h3>${lines(o.a, id)}</div>` : ''}${o.l ? `<div class="dn"><h3>${(LAY[id].lb || ['', 'Do'])[1]}</h3>${lines(o.l, id)}</div>` : ''}</div></div></section>`;
  return `<section class="gd${o.p ? ' prl' : ''}"><h2>${hl(o.h, HL)}</h2><div>${up}${lines(o.l || [], id)}${dn}${o.q ? `<dl class="ask">${o.q.map(([a, w]) => `<div><dt>${txt(a)}</dt><dd>${txt(w)}</dd></div>`).join('')}</dl>` : ''}</div></section>`;
}
function layout(d, id) {
  const Y = LAY[id], em = d.e ? `<p class="emer"><b>Emergency:</b> ${txt(d.e)}</p>` : '';
  if (Y.k !== 'book') return em + `<div class="guide g-${Y.k}">${Y.s.map(o => part(o, id)).join('')}</div>`;
  const P = []; Y.s.forEach(o => o.pg ? P.push([o.pg, []]) : P[P.length - 1][1].push(o));
  return em + `<div class="bk"><button type="button" class="bkcover" data-page="0"><b>${esc(C[id].n)}</b><span>Booklet, ${P.length} pages</span><i>Open the booklet</i></button><ol class="bklist">${P.map((p, i) => `<li><button type="button" data-page="${i}">${esc(p[0])}</button></li>`).join('')}</ol></div>
    <dialog class="booklet" id="booklet" aria-label="${esc(C[id].n)}"><header><h2>${esc(C[id].n)}</h2><div><button type="button" data-turn="-1">Previous page</button><span id="pgno" role="status"></span><button type="button" data-turn="1">Next page</button><button type="button" data-shut>Close</button></div></header>
      <nav aria-label="Pages"><ol>${P.map((p, i) => `<li><button type="button" data-page="${i}">${esc(p[0])}</button></li>`).join('')}</ol></nav>
      <div class="sheets" tabindex="0">${P.map((p, i) => `<article class="sheet guide" data-sheet="${i}"><h1><span>${i + 1}</span>${esc(p[0])}</h1>${p[1].map(o => part(o, id)).join('')}</article>`).join('')}</div></dialog>`;
}
/* the booklet: scroll through the pages, or jump with the list, the buttons or the arrow keys */
function wireBook() {
  const B = $('#booklet'); if (!B) return; const S = $('.sheets', B), sh = $$('.sheet', B); let now = -1;
  const mark = () => { const y = S.scrollTop + 120; let k = 0; sh.forEach((e, i) => { if (e.offsetTop <= y) k = i; }); if (S.scrollTop + S.clientHeight > S.scrollHeight - 4) k = sh.length - 1; if (k === now) return; now = k; $('#pgno').textContent = `${k + 1} of ${sh.length}`; $$('nav button', B).forEach((b, i) => i === k ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); $$('[data-turn]', B).forEach(b => b.disabled = +b.dataset.turn < 0 ? !k : k === sh.length - 1); };
  const go = i => { i = Math.max(0, Math.min(sh.length - 1, i)); S.scrollTop = sh[i].offsetTop - 24; mark(); };
  S.addEventListener('scroll', mark, { passive: true });
  B.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(now + 1); else if (e.key === 'ArrowLeft') go(now - 1); });
  B.addEventListener('cancel', e => { if (panel) { e.preventDefault(); closePanel(1); } });
  B.addEventListener('close', () => { closePanel(); document.body.classList.remove('reading'); });
  $('.card').addEventListener('click', e => { const p = e.target.closest('[data-page]'), t = e.target.closest('[data-turn]'); if (p) { if (!B.open) { B.showModal(); document.body.classList.add('reading'); now = -1; } go(+p.dataset.page); S.focus({ preventScroll: true }); } else if (t) go(now + +t.dataset.turn); else if (e.target.closest('[data-shut]') || e.target === B) B.close(); });
}
const li = (id, sub) => `<li><a style="${col(id)}" href="${href(id)}">${esc(C[id].n)}<small>${sub || SYS[sysOf(id)].name}</small></a></li>`;
function long(list, n) { return `<ul>${list.slice(0, n).join('')}</ul>` + (list.length > n ? `<ul hidden>${list.slice(n).join('')}</ul><button class="more" type="button" data-more>Show ${list.length - n} more</button>` : ''); }
const items = (sys, sec) => SYS[sys].sections.find(s => s.id === sec).items;

function drawCard(id, P) {
  const sys = sysOf(id), S = SYS[sys], c = C[id], sec = S.sections.find(s => s.id === c.s);
  return load(sys).then(async D => {
    const d = D.cards[id], vs = d.v || [], F = await loadFigs(); await Promise.all(vs.map(v => load(sysOf(v))));
    const vid = vs.find(v => sysOf(v) === P.v) || id, vd = DATA[sysOf(vid)].cards[vid];
    HL = P.q ? rx(terms(P.q)) : null;
    const side = `<nav class="side" aria-label="${S.name}"><a href="#/${sys}"><i class="no">${S.no}</i>${S.name}</a>${S.sections.map(s => `<details${s === sec ? ' open' : ''}><summary>${esc(s.name)}</summary><ul>${s.items.map(([n, i]) => `<li><a href="${href(i)}"${i === id ? ' aria-current="page"' : ''}>${esc(n)}${sysOf(homeOf(i)) !== sys ? `<small>in ${SYS[sysOf(homeOf(i))].name}</small>` : ''}</a></li>`).join('')}</ul></details>`).join('')}</nav>`;
    const base = c.n.split(':')[0], sib = d.g && d.g.length > 1 ? `<div class="types" aria-label="Types of ${esc(base)}">${d.g.map(i => `<a href="#/${i}"${i === id ? ' aria-current="page"' : ''}>${esc(C[i].n.slice(base.length + 1).trim())}</a>`).join('')}</div>` : '';
    const vers = vs.length ? `<div class="vers">${[id, ...vs].map(v => `<a href="#/${id}${v === id ? '' : '?v=' + sysOf(v)}" style="${col(v)}"${v === vid ? ' aria-current="page"' : ''}>${v === id ? 'Full card: ' + S.name : SYS[sysOf(v)].name + ' notes'}</a>`).join('')}</div>` : '';
    const twin = (d.w || []).map(([i, l]) => `<p class="twin">${l}: <a href="${href(i)}">${esc(C[i].n)}</a> in ${SYS[sysOf(i)].name}</p>`).join('');
    const flat = S.sections.flatMap(s => s.items.filter(x => homeOf(x[1]) === x[1] && sysOf(x[1]) === sys).map(x => x[1])), k = flat.indexOf(id);
    const step = (i, l) => i ? `<a href="#/${i}"><span>${l}</span><b>${esc(C[i].n)}</b></a>` : '';
    const from = [...new Set((d.f || []).map(homeOf))].filter(i => i !== id && !(d.r || []).includes(i));
    const rail = [
      d.r ? `<section><h2>Related conditions</h2>${long(d.r.map(i => li(i)), 8)}</section>` : '',
      c.l ? `<section><h2>Also listed in</h2><ul>${c.l.map(s => `<li><a style="--c:#${SYS[s].color}" href="#/${s}">${SYS[s].name}</a></li>`).join('')}</ul></section>` : '',
      d.c && d.c.filter(n => T[n].title).length ? `<section><h2>Compared in</h2>${long(d.c.filter(n => T[n].title).map(n => `<li><a style="--c:#${SYS[T[n].sys].color}" href="${tHref(n)}">${esc(T[n].title)}<small>${SYS[T[n].sys].name}</small></a></li>`), 5)}</section>` : '',
      from.length ? `<section><h2>Mentioned in</h2>${long(from.map(i => li(i)), 6)}</section>` : ''].join('');
    paint(`<div class="shell" style="--c:#${S.color}">${side}<main id="main" class="card" tabindex="-1"><p class="crumb"><a href="#/${sys}">${S.name}</a> / <a href="#/${sys}?s=${sec.id}">${esc(sec.name)}</a></p><h1>${esc(c.n)}</h1>${sib}${twin}${vers}${vid !== id && C[vid].n !== c.n ? `<h2 class="vname">${esc(C[vid].n)}</h2>` : ''}<div>${LAY[vid] ? layout(vd, vid) : body(vd)}</div><nav class="step" aria-label="Next and previous">${step(flat[k - 1], 'Previous')}${step(flat[k + 1], 'Next')}</nav></main><aside class="rail" aria-label="Links from this card">${rail}</aside></div>`, c.n);
    if (vid === id) putFigs(F, id);
    if (ECGS[id] && vid === id) { const e = document.createElement('section'), q = $('.card .quad'), g = $('.card .guide'); e.className = 'ebox'; e.innerHTML = '<h2>ECG</h2>'; q ? q.after(e) : g.after(e); loadEcg().then(E => { if (e.isConnected) E.box(e, ECGS[id]); }, () => e.remove()); }
    if (FLOWS.includes(vid)) { const e = document.createElement('section'), m = $('.card .man'), g = $('.card .guide'); e.className = 'fbox'; e.innerHTML = '<h2>Flowchart</h2>'; m ? m.before(e) : g.after(e); loadFlow().then(F => { if (e.isConnected) e.innerHTML = `<h2>${F[vid].length > 1 ? 'Flowcharts' : 'Flowchart'}</h2>` + F[vid].join(''); }, () => e.remove()); }
    wireBook(); const cur = $('.side [aria-current]'), sd = $('.side'); if (cur) sd.scrollTop = cur.offsetTop - 160;
    if (P.t && $('#t' + P.t)) $('#t' + P.t).scrollIntoView();
    else if (HL) { const m = $('.card mark'); if (m && m.getBoundingClientRect().bottom > innerHeight) m.scrollIntoView({ block: 'center' }); }
    HL = null;
  });
}

/* ---------- pages ---------- */
function paint(html, title, keep) { app.innerHTML = html; document.title = title ? title + ' | Survivin' : 'Survivin'; if (!keep) scrollTo(0, 0); pictures(); }
const sum = S => new Set(S.sections.flatMap(s => s.items.map(i => homeOf(i[1])))).size;
function home() {
  paint(`<div class="hero"><div><h1>Survivin</h1><p class="tagl">Revision material for the UK MLA</p><div id="slot"></div></div></div><main id="main" class="dividers" tabindex="-1">${IX.systems.map(S => `<section class="div" style="--c:#${S.color}"><h2><a href="#/${S.id}"><i class="no">${S.no}</i>${S.name}</a></h2><ul>${S.sections.map(s => `<li><a href="#/${S.id}?s=${s.id}">${esc(s.name)}</a></li>`).join('')}</ul></section>`).join('')}</main>`);
}
/* start page: a real body; organs and names light up together */
function cover() { // the colour buttons and the cross move from the top bar to this page
  const B = window.MLA_BODY;
  const fig = k => { const f = B[k], im = (o, c, s) => `<image class="${c}"${s ? ` data-s="${s}"` : ''} href="body/${o.src}${VER}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}"/>`;
    return `<svg class="fig fig-${k}" viewBox="0 0 ${f.w} ${f.h}" aria-hidden="true">${im(f.base, 'rest')}${Object.entries(f.lit).map(([s, o]) => im(o, 'lit', s)).join('')}${f.hit.map(([s, d]) => `<a href="#/${s}" data-s="${s}" tabindex="-1"><path d="${d}" fill-rule="evenodd"/></a>`).join('')}</svg>`; };
  const cap = s => `<a href="#/${s}" data-s="${s}" tabindex="-1">${SYS[s].name}</a>`;
  paint(`<main id="main" class="cover" tabindex="-1">
    <div class="cv"><h1>Survivin</h1><p class="tagl">Revision material for the UK MLA</p><a class="launch" href="#/systems">Open the reference</a>
      <nav aria-label="Open a system"><ul class="syslist">${IX.systems.map(S => `<li><a href="#/${S.id}" data-s="${S.id}" style="--c:#${S.color}"><i class="no">${S.no}</i>${S.name}</a></li>`).join('')}</ul></nav></div>
    <div class="whole">${fig('body')}</div>
    <div class="views">
      <figure class="v1">${fig('head')}<figcaption>Head and neck</figcaption></figure>
      <figure class="v1">${fig('pelvis')}<figcaption>Female pelvis</figcaption></figure>
      <figure>${fig('womb')}<figcaption>${cap('obstetrics')}</figcaption></figure>
      <figure>${fig('child')}<figcaption>${cap('paediatrics')}</figcaption></figure>
      <div class="signs">${['infection', 'acute-care', 'general-practice', 'ethics'].map(s => `<figure>${fig('i-' + s)}<figcaption>${cap(s)}</figcaption></figure>`).join('')}</div>
    </div>
    <div class="flag" id="flag" hidden></div>
    <p class="credit">Anatomy from BodyParts3D, © The Database Center for Life Science (CC BY-SA 2.1 Japan), the HuBMAP reference library (CC BY 4.0) and MakeHuman (CC0).</p></main>`);
  const m = $('#main'), flag = $('#flag'); let now = ''; m.append(extra);
  const light = s => { if (s === now) return; now = s; m.classList.toggle('on', !!s); $$('[data-s]', m).forEach(e => e.classList.toggle('is', e.dataset.s === s)); if (s) { flag.style.setProperty('--c', '#' + SYS[s].color); flag.innerHTML = `<b class="no">${SYS[s].no}</b>${SYS[s].name}`; } };
  m.addEventListener('pointermove', e => { const a = e.target.closest('[data-s]'), g = a && a.closest('svg'); light(a ? a.dataset.s : ''); flag.hidden = !g;
    if (g) { const r = g.getBoundingClientRect(), w = flag.offsetWidth, big = g.closest('.whole'); // beside the body, or over the caption of a small view
      flag.style.transform = big ? `translate(${Math.min(r.right + 6, innerWidth - w - 8)}px,${Math.min(Math.max(e.clientY - 26, 8), innerHeight - 64)}px)` : `translate(${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8))}px,${Math.min(r.bottom + 2, innerHeight - 60)}px)`; } });
  m.addEventListener('pointerleave', () => { light(''); flag.hidden = true; });
  m.addEventListener('focusin', e => { const a = e.target.closest('[data-s]'); light(a ? a.dataset.s : ''); });
  m.addEventListener('focusout', () => light(''));
}
/* coloured head of a system with its tabs */
function band(sys, tab) {
  const S = SYS[sys], tabs = [['', 'Conditions'], ...(sys === 'cardiology' ? [['ecgs', 'ECGs']] : []), ['quick', 'Quick reference'], ['tables', 'Tables'], ['drugs', sys === 'ethics' ? 'Laws and cases' : 'Drugs'], ['sources', 'Guidelines used']];
  return `<div class="band"><div><h1><i class="no">${S.no}</i>${S.name}</h1><p>${sum(S)} conditions in ${S.sections.length} sections</p><nav class="tabs" aria-label="${S.name} views">${tabs.map(([k, l]) => `<a href="#/${sys}${k ? '/' + k : ''}"${k === tab ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav></div></div>`;
}
function systemPage(sys, tab, P) {
  const S = SYS[sys];
  return load(sys).then(D => {
    let h = '';
    if (!tab) h = `<div class="tools"><div class="field"><label for="f">Filter ${S.name}</label><input id="f" type="text" autocomplete="off"></div><label class="check"><input type="checkbox" id="fe"> Emergencies only</label><span class="count" id="n" role="status"></span></div>` + S.sections.map(s => { const st = (D.secTables[s.id] || []).filter(t => !t.ptr); return `<section class="sec" id="s-${s.id}"><h2>${esc(s.name)}<span>${s.items.length}</span></h2><ul class="names">${s.items.map(([n, i]) => `<li data-k="${esc(fold(n))}" data-id="${i}"${C[i].e ? ' data-e' : ''}><a href="${href(i)}"><span>${esc(n)}</span>${C[i].e ? '<span class="em">Emergency</span>' : ''}${sysOf(homeOf(i)) !== sys ? `<span class="home-in">Full card in ${SYS[sysOf(homeOf(i))].name}</span>` : ''}</a></li>`).join('')}</ul>${st.map(t => `<details class="sectab"${P.t == t.n ? ' open' : ''}><summary>${esc(t.title || 'Table')}</summary>${table({ ...t, title: '' })}</details>`).join('')}</section>`; }).join('');
    else if (tab === 'quick') h = `<div class="tools"><div class="field"><label for="f">Filter this table</label><input id="f" type="text" autocomplete="off"></div><span class="count" id="n" role="status"></span></div><div class="scroll qr"><table><thead><tr><th scope="col">Condition</th><th scope="col">Presentation</th><th scope="col">Main investigation</th><th scope="col">First-line management</th></tr></thead><tbody>${D.quick.map(([r, i]) => r.length < 2 ? `<tr class="grp"><td colspan="4">${esc(r[0])}</td></tr>` : `<tr data-k="${esc(fold(r.join(' ')))}">${r.map((x, j) => `<td>${j === 0 && i ? `<a href="${href(i)}">${esc(x)}</a>` : esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    else if (tab === 'drugs') h = D.drugs.map(t => `<div class="tb"><h2>${esc(S.name)}${D.drugs.length > 1 ? ', part ' + t.part : ''}</h2><div class="scroll"><table><thead><tr>${t.head.map(x => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('');
    else if (tab === 'tables') h = `<div class="list">${IX.tables.filter(t => t[2] === sys && t[1]).map(t => `<a class="row" href="${tHref(t[0])}"><b>${esc(t[1])}</b><span>${t[5] ? 'Pictures' : 'Table'}</span><span>${t[4] ? esc(C[t[4]].n) : esc(S.sections.find(x => x.id === t[3]).name)}</span></a>`).join('')}</div>`;
    else h = `<div class="src">${D.sources.map(([p, t]) => `<p>${D.sources.length > 1 ? `<b>Part ${p}.</b> ` : ''}${esc(t)}</p>`).join('')}</div>`;
    paint(`<div style="--c:#${S.color}">${band(sys, tab)}<main id="main" class="wrap" tabindex="-1">${h}</main></div>`, S.name);
    if (!tab) {
      const go = () => { const f = terms($('#f').value), e = $('#fe').checked; let n = 0; $$('.sec').forEach(s => { let m = 0; $$('.names li', s).forEach(l => { const c = C[l.dataset.id], ok = (!e || l.hasAttribute('data-e')) && f.every(t => (' ' + l.dataset.k + ' ' + fold((c.a || []).join(' '))).includes(' ' + t)); l.hidden = !ok; m += ok; }); s.hidden = !m; n += m; }); $('#n').textContent = n + (n === 1 ? ' condition' : ' conditions'); };
      $('#f').oninput = go; $('#fe').onchange = go; go();
      if (P.t && $('#t' + P.t)) $('#t' + P.t).closest('details').scrollIntoView(); else if (P.s && $('#s-' + P.s)) $('#s-' + P.s).scrollIntoView();
    }
    if (tab === 'quick') { const go = () => { const f = terms($('#f').value); let n = 0; $$('tr[data-k]').forEach(r => { const ok = f.every(t => r.dataset.k.includes(t)); r.hidden = !ok; n += ok; }); $$('.grp').forEach(g => { let e = g.nextElementSibling, v = false; while (e && !e.classList.contains('grp')) { v = v || !e.hidden; e = e.nextElementSibling; } g.hidden = !v; }); $('#n').textContent = n + ' conditions'; }; $('#f').oninput = go; go(); }
  });
}
const sysSel = v => `<div class="field"><label for="fs">System</label><select id="fs"><option value="">All systems</option>${IX.systems.map(s => `<option value="${s.id}"${s.id === v ? ' selected' : ''}>${s.no}. ${s.name}</option>`).join('')}</select></div>`;
const none = `<div class="empty"><h2>Nothing matches these filters</h2><p>Clear the text or untick a filter to see more.</p></div>`;
function conditions(P) {
  const all = Object.keys(C).filter(i => !C[i].h).sort((a, b) => fold(C[a].n).localeCompare(fold(C[b].n)));
  paint(`<main id="main" class="wrap" tabindex="-1"><h1 class="h1">All conditions</h1><p class="lead">Every condition once, under its main system. Filter to narrow the list.</p><div class="tools"><div class="field"><label for="f">Name contains</label><input id="f" type="text" autocomplete="off"></div>${sysSel(P.sys)}<label class="check"><input type="checkbox" id="fe"> Emergency</label><label class="check"><input type="checkbox" id="fm"> Occurs in several systems</label><label class="check"><input type="checkbox" id="ft"> Has a table</label><label class="check"><input type="checkbox" id="fp"> Has pictures</label><span class="count" id="n" role="status"></span></div><div class="az" aria-label="Jump to letter">${[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => `<button type="button" data-l="${l}">${l}</button>`).join('')}</div><div id="out"></div></main>`, 'All conditions');
  const go = () => {
    const f = terms($('#f').value), s = $('#fs').value, on = k => $(k).checked;
    const r = all.filter(i => { const c = C[i]; return (!s || sysOf(i) === s || (c.l || []).includes(s)) && (!on('#fe') || c.e) && (!on('#fm') || c.l) && (!on('#ft') || c.t) && (!on('#fp') || c.p) && allIn(f, words(c.n + ' ' + (c.a || []).join(' '))); });
    let L = '', h = ''; const has = new Set();
    r.forEach(i => { const c = C[i], l = /[a-z]/i.test(fold(c.n)[0]) ? fold(c.n)[0].toUpperCase() : '0 to 9'; if (l !== L) { h += `<div class="letter" id="l-${l[0]}">${l}</div>`; L = l; has.add(l); } h += `<a class="row" style="${col(i)}" href="#/${i}"><span style="color:inherit;font-size:inherit"><b>${esc(c.n)}</b>${c.e ? '<span class="em">Emergency</span>' : ''}</span><span class="tag">${SYS[sysOf(i)].name}</span><span>${esc(c.q || '')}</span></a>`; });
    $('#out').innerHTML = r.length ? `<div class="list">${h}</div>` : none; $('#n').textContent = r.length.toLocaleString('en-GB') + (r.length === 1 ? ' condition' : ' conditions');
    $$('.az button').forEach(b => b.disabled = !has.has(b.dataset.l));
  };
  $('.tools').oninput = go; $('.az').onclick = e => { const b = e.target.closest('button'); if (b) $('#l-' + b.dataset.l).scrollIntoView(); }; go();
}
function emergencies() {
  return loadAll().then(() => {
    const E = Object.keys(C).filter(i => C[i].e && !C[i].h).map(i => ({ i, t: DATA[sysOf(i)].cards[i].e }));
    paint(`<main id="main" class="wrap" tabindex="-1"><h1 class="h1">Emergencies</h1><p class="lead">The emergency line from each time-critical card. Open the card for the full plan.</p><div class="tools"><div class="field"><label for="f">Find</label><input id="f" type="text" autocomplete="off"></div>${sysSel()}<span class="count" id="n" role="status"></span></div><div id="out"></div></main>`, 'Emergencies');
    const go = () => { const f = terms($('#f').value).map(t => ' ' + t), s = $('#fs').value; let n = 0; const h = IX.systems.filter(S => !s || S.id === s).map(S => { const r = E.filter(e => sysOf(e.i) === S.id && f.every(t => (' ' + words(C[e.i].n + ' ' + (C[e.i].a || []).join(' ') + ' ' + plain(e.t)).join(' ')).includes(t))); n += r.length; return r.length ? `<div class="tb" style="--c:#${S.color}"><h2>${S.name}</h2><div class="scroll"><table><tbody>${r.map(e => `<tr><td style="width:28%"><a href="#/${e.i}">${esc(C[e.i].n)}</a></td><td>${txt(e.t)}</td></tr>`).join('')}</tbody></table></div></div>` : ''; }).join(''); $('#out').innerHTML = h || none; $('#n').textContent = n + ' emergencies'; };
    $('.tools').oninput = go; go();
  });
}
function tablesPage() {
  paint(`<main id="main" class="wrap" tabindex="-1"><h1 class="h1">Comparison tables</h1><p class="lead">Scores, classifications and side by side comparisons from every system.</p><div class="tools"><div class="field"><label for="f">Title contains</label><input id="f" type="text" autocomplete="off"></div>${sysSel()}<span class="count" id="n" role="status"></span></div><div id="out"></div></main>`, 'Comparison tables');
  const go = () => { const f = terms($('#f').value), s = $('#fs').value, r = IX.tables.filter(t => t[1] && !t[5] && (!s || t[2] === s) && allIn(f, words(t[1] + ' ' + (t[4] ? C[t[4]].n : '')))); $('#out').innerHTML = r.length ? `<div class="list">${r.map(t => `<a class="row" style="--c:#${SYS[t[2]].color}" href="${tHref(t[0])}"><b>${esc(t[1])}</b><span class="tag">${SYS[t[2]].name}</span><span>${t[4] ? esc(C[t[4]].n) : esc(SYS[t[2]].sections.find(x => x.id === t[3]).name)}</span></a>`).join('')}</div>` : none; $('#n').textContent = r.length + ' tables'; };
  $('.tools').oninput = go; go();
}
const has = (d, i) => d.r && none_(d.r[i]) !== 'None listed';
const dl_ = k => `<a class="d" href="#/drug/${k}">${esc(DG.drugs[k].n)}</a>`;
const none_ = t => /^(No (routine|precaution|schedule|dose advice (found|read))|None listed)[^;]*$/.test(t) ? 'None listed' : t;
function facts(d) {
  if (!d.r || d.r.every(t => none_(t) === 'None listed')) return '';
  return `<div class="facts">${['Monitoring', 'Renal impairment', 'Hepatic impairment'].map((l, i) => `<section class="f${i}"><h3>${l}</h3><p>${esc(none_(d.r[i]))}</p></section>`).join('')}</div>`;
}
/* one class: plain summary first, then the mechanism step by step; e = text from data/mech.js */
function classBox(id, me, tag) {
  const c = DG.classes[id], e = c.e, T_ = tag || 'h2', more = c.d.filter(x => x !== me && !(e && e.v.some(y => y[2] === x))), sub = (t, h) => `<dt>${t}</dt><dd>${h}</dd>`, L = e && e.x ? 'ul' : 'ol';
  return `<section class="cls">${me ? `<${T_}><a href="#/class/${id}">${esc(c.n)}</a></${T_}>` : ''}${e ? `<p class="short">${esc(e.h)}</p>` : ''}<dl>${sub('Mechanism of action', e ? `${e.t ? `<p class="target"><b>Target:</b> ${esc(e.t)}</p>` : ''}<${L} class="steps">${e.p.map(x => `<li>${esc(x)}</li>`).join('')}</${L}>` : esc(c.m))}${sub('Side effects', e ? `<ul class="se">${e.s.map(x => `<li>${esc(x[0])}${x[1] ? `<span>: ${esc(x[1])}</span>` : ''}</li>`).join('')}</ul>` : esc(c.s))}${sub('Contraindications and cautions', esc(c.c))}${e ? sub('Differences within class', `<table class="vs"><tbody>${e.v.map(x => `<tr><th scope="row">${x[2] && x[2] !== me ? `<a class="d" href="#/drug/${x[2]}">${esc(x[0])}</a>` : esc(x[0])}</th><td>${esc(x[1])}</td></tr>`).join('')}</tbody></table>`) : ''}${e && e.g ? sub('Prescribing notes', esc(e.g)) : ''}${more.length ? sub(me ? 'Others in this group' : 'Drugs', more.map(dl_).join(', ')) : ''}</dl></section>`;
}
function usedIn(u) {
  if (!u || !u.length) return '';
  return IX.systems.map(S => { const l = u.filter(i => sysOf(i) === S.id); return l.length ? `<section style="--c:#${S.color}"><h3>${S.name}</h3><ul>${l.map(i => `<li><a href="${href(i)}">${esc(C[i].n)}</a></li>`).join('')}</ul></section>` : ''; }).join('');
}
function drugBody(k, panel) {
  const H = panel ? 'h3' : 'h2', cls = k.startsWith('c.'), d = cls ? DG.classes[k.slice(2)] : DG.drugs[k]; if (!d) return null;
  if (cls) { const ref = d.d.filter(x => facts(DG.drugs[x])); return { n: d.n, h: classBox(k.slice(2), '', H) + (panel || !ref.length ? '' : `<${H} class="h">Monitoring, renal and hepatic impairment</${H}><div class="scroll"><table style="--c:#546E7A"><thead><tr><th scope="col">Drug</th><th scope="col">Monitoring</th><th scope="col">Renal impairment</th><th scope="col">Hepatic impairment</th></tr></thead><tbody>${ref.map(x => `<tr><td>${dl_(x)}</td>${DG.drugs[x].r.map(y => `<td>${esc(none_(y))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`), u: d.u }; }
  const own = d.c.length ? d.c : (d.o || []), extra = d.c.length ? (d.o || []) : [];
  return { n: d.n, h: facts(d) + own.map(c => classBox(c, k, H)).join('') + (extra.length ? `<p class="also">Also in combined entries: ${extra.map(c => `<a href="#/class/${c}">${esc(DG.classes[c].n)}</a>`).join('; ')}</p>` : ''), u: d.u };
}
function drugPage(k) {
  return loadDrugs().then(() => {
    const b = drugBody(k); if (!b) return paint(`<main id="main" class="wrap" tabindex="-1"><div class="empty"><h2>This drug is not in the reference</h2><p>Look for it in <a href="#/drugs">all drugs</a>.</p></div></main>`, 'Not found');
    paint(`<main id="main" class="wrap drugp" tabindex="-1"><div><p class="crumb"><a href="#/drugs${k.startsWith('c.') ? '?v=classes' : ''}">${k.startsWith('c.') ? 'Drug classes' : 'Drugs'}</a></p><h1 class="h1">${esc(b.n)}</h1>${b.h}</div>${(b.u || []).length ? `<aside class="used"><h2>Named in ${b.u.length} card${b.u.length === 1 ? '' : 's'}</h2>${usedIn(b.u)}</aside>` : ''}</main>`, b.n);
  });
}
/* side panel: a drug opens beside the card, so the place in the card is kept */
let panel = null, back = null;
function closePanel(focus) { if (!panel) return; panel.remove(); panel = null; if (focus && back && back.isConnected) back.focus({ preventScroll: true }); }
function openPanel(k, from) {
  return loadDrugs().then(() => {
    const b = drugBody(k, 1); if (!b) return; if (from && !from.closest('.panel')) back = from;
    if (!panel) { panel = document.createElement('aside'); panel.className = 'panel'; panel.setAttribute('role', 'dialog'); ($('dialog.booklet[open]') || document.body).append(panel); }
    panel.setAttribute('aria-label', b.n);
    const u = (b.u || []).filter(i => !location.hash.startsWith('#/' + i));
    panel.innerHTML = `<header><h2>${esc(b.n)}</h2><button type="button" class="px">Close</button></header><div class="pb">${b.h}<p><a class="full" href="${dHref(k)}">Open the full page</a></p>${u.length ? `<h3 class="h">Also named in</h3><ul class="plist">${u.slice(0, 12).map(i => `<li><a style="${col(i)}" href="${href(i)}">${esc(C[i].n)}</a></li>`).join('')}</ul>${u.length > 12 ? `<p class="from">${u.length - 12} more on the full page.</p>` : ''}` : ''}</div>`;
    $('.px', panel).focus({ preventScroll: true });
  });
}
document.addEventListener('click', e => {
  if (e.target.closest('.px')) return closePanel(1);
  const a = e.target.closest('a.d, .panel a[href^="#/class/"], .panel a[href^="#/drug/"]');
  if (!a || a.classList.contains('full') || e.ctrlKey || e.metaKey || e.shiftKey || e.button || !a.closest('.card, .panel')) return;
  e.preventDefault(); const h = a.getAttribute('href'); openPanel(h.startsWith('#/class/') ? 'c.' + h.slice(8) : h.slice(7), a);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel && drop.hidden && !$('dialog[open]')) closePanel(1); });
const mtext = c => c.m + (c.e ? ' ' + [c.e.h, ...c.e.p, ...c.e.s.flat(), ...c.e.v.map(x => x[0] + ' ' + x[1])].join(' ') : '');
function drugsPage(P) {
  return loadDrugs().then(() => {
    const D = Object.entries(DG.drugs).map(([k, d]) => { const cs = d.c.concat(d.o || []).map(c => DG.classes[c]); return { k, d, cn: (d.c.length ? d.c : d.o || []).map(c => DG.classes[c].n).join('; '), y: new Set([...cs.flatMap(c => c.y), ...(d.u || []).map(sysOf)]), f: ' ' + words([d.n, ...(d.r || []), ...d.c.map(c => { const x = DG.classes[c]; return x.n + ' ' + mtext(x) + ' ' + x.s + ' ' + x.c; })].join(' ')).join(' ') }; }).sort((a, b) => a.d.n.localeCompare(b.d.n));
    const K = Object.entries(DG.classes).map(([k, c]) => ({ k, c, y: new Set([...c.y, ...(c.u || []).map(sysOf)]), f: ' ' + words([c.n, mtext(c), c.s, c.c, ...c.d.map(x => DG.drugs[x].n)].join(' ')).join(' ') })).sort((a, b) => a.c.n.localeCompare(b.c.n));
    let v = P.v === 'classes' ? 'classes' : 'drugs';
    const tick = (n, l) => `<label class="check"><input type="checkbox" name="${n}">${l}</label>`;
    paint(`<main id="main" class="wrap" tabindex="-1"><h1 class="h1">Drugs</h1>
      <div class="views2" role="group" aria-label="View"><button type="button" data-v="drugs"></button><button type="button" data-v="classes"></button></div>
      <div class="tools"><div class="field"><label for="f">Find a drug, class, side effect or contraindication</label><input id="f" type="text" autocomplete="off" value="${esc(P.q || '')}"></div>${sysSel()}<span class="dopt">${tick('mon', 'Needs monitoring')}${tick('ren', 'Renal advice')}${tick('hep', 'Hepatic advice')}</span><span class="count" id="n" role="status"></span></div><div id="out"></div></main>`, 'Drugs');
    const go = () => {
      const ts = terms($('#f').value), s = $('#fs').value, x = ts.length ? rx(ts) : null, on = n => $(`[name=${n}]`).checked;
      const hit = o => (!s || o.y.has(s)) && ts.every(t => o.f.includes(' ' + t));
      const a = D.filter(o => hit(o) && (!on('mon') || has(o.d, 0)) && (!on('ren') || has(o.d, 1)) && (!on('hep') || has(o.d, 2))), b = K.filter(hit);
      if (ts.length) { const nm = o => ts.every(t => words(o.d ? o.d.n : o.c.n).some(w => w.startsWith(t))) ? 0 : 1; a.sort((p, r) => nm(p) - nm(r)); b.sort((p, r) => nm(p) - nm(r)); }
      $$('.views2 button').forEach(z => { z.setAttribute('aria-pressed', z.dataset.v === v); z.innerHTML = z.dataset.v === 'drugs' ? `Drugs A to Z <i>${a.length}</i>` : `Drug classes <i>${b.length}</i>`; });
      $('.dopt').hidden = v !== 'drugs';
      const cell = (o, i) => !facts(o.d) ? '<span></span>' : `<span${has(o.d, i) ? '' : ' class="nyet"'}>${hl(none_(o.d.r[i]), x)}</span>`;
      const R = v === 'drugs' ? a.map(o => `<a class="drow" href="#/drug/${o.k}"><b>${hl(o.d.n, x)}</b><span>${hl(o.cn, x)}</span>${cell(o, 0)}${cell(o, 1)}${cell(o, 2)}</a>`) : b.map(o => `<a class="drow k" href="#/class/${o.k}"><b>${hl(o.c.n, x)}</b><span>${hl(o.c.e ? o.c.e.h : o.c.m, x)}</span><span>${hl(o.c.s, x)}</span><span>${o.c.d.map(d => hl(DG.drugs[d].n, x)).join(', ')}</span></a>`);
      const hd = v === 'drugs' ? ['Drug', 'Class', 'Monitoring', 'Renal impairment', 'Hepatic impairment'] : ['Class', 'Mechanism of action', 'Side effects', 'Drugs'];
      $('#out').innerHTML = R.length ? `<div class="list"><div class="drow head${v === 'drugs' ? '' : ' k'}" aria-hidden="true">${hd.map(h => `<span>${h}</span>`).join('')}</div>${R.join('')}</div>` : none;
      $('#n').textContent = R.length + (v === 'drugs' ? ' drugs' : ' classes');
    };
    $('.tools').oninput = go; $('.views2').onclick = e => { const z = e.target.closest('button'); if (z) { v = z.dataset.v; go(); } }; go();
  });
}
function searchPage(P) {
  const s = (P.q || '').trim(); q.value = s; $('#clear').hidden = !s; $('#hint').hidden = !!s;
  return loadAll().then(() => {
    const r = rx(terms(s)), M = new Map();
    byName(s).forEach(x => M.set(x.id, { id: x.id, s: 100 + x.s, kinds: { nam: 2 } }));
    inText(s).forEach(x => { const m = M.get(x.id); if (m) { Object.assign(m.kinds, x.kinds); m.l = x.l; } else if (!(C[x.id].h && M.has(C[x.id].h))) M.set(x.id, x); });
    const all = [...M.values()].sort((a, b) => b.s - a.s), tb = inTables(s); let show = 40;
    const dr = drugHits(s, r, 6);
    if (!all.length && !tb.length && !dr.length) { const nr = nearNames(s).slice(0, 8); return paint(`<main id="main" class="wrap" tabindex="-1"><h1 class="h1">No results for “${esc(s)}”</h1><div class="empty">${nr.length ? `<h2>Did you mean</h2><ul>${nr.map(x => `<li><a href="#/${x.id}">${esc(C[x.id].n)}</a></li>`).join('')}</ul>` : '<h2>No card contains this</h2><p>Try one word, a shorter word or the full name instead of an abbreviation.</p>'}</div></main>`, 'Search'); }
    const cnt = (f) => all.filter(f).length;
    const box = (g, v, l, n) => n ? `<label><span><input type="checkbox" name="${g}" value="${v}">${l}</span><i>${n}</i></label>` : '';
    paint(`<main id="main" class="wrap two" tabindex="-1"><form class="filt" aria-label="Filter results"><fieldset><legend>Found in</legend>${WHERE.map(([k, l]) => box('k', k, l, cnt(x => x.kinds[k]))).join('')}</fieldset><fieldset><legend>System</legend>${IX.systems.map(S => box('s', S.id, S.name, cnt(x => sysOf(x.id) === S.id))).join('')}</fieldset></form><div><h1 class="h1">Results for “${esc(s)}”</h1><p class="lead" id="n" role="status"></p><div id="out"></div></div></main>`, 'Search: ' + s);
    const go = () => {
      const g = n => $$(`.filt [name=${n}]:checked`).map(x => x.value), ks = g('k'), ss = g('s');
      const l = all.filter(x => (!ks.length || ks.some(k => x.kinds[k])) && (!ss.length || ss.includes(sysOf(x.id))));
      $('#n').textContent = l.length + (l.length === 1 ? ' card' : ' cards');
      const best = x => { if (!ks.length || !TEXT) return x.l; const c = TEXT.find(z => z.id === x.id), ts = terms(s).map(bodyT); return c.L.filter(z => ks.includes(z.k)).sort((a, b) => ts.filter(t => b.f.includes(t)).length - ts.filter(t => a.f.includes(t)).length)[0] || x.l; };
      const strong = dr.length && words(dr[0].n).join(' ').startsWith(terms(s).join(' ')), drugBox = () => dr.length && !ks.length && !ss.length ? `<h2 class="grp2">Drugs</h2>` + dr.map(d => `<a class="hit" style="--c:#546E7A" href="${dHref(d.k)}"><h2><span>${hl(d.n, r)}</span><span class="tag">${d.cls ? 'Drug class' : 'Drug'}</span></h2><p>${esc(d.sub)}</p></a>`).join('') + (strong ? '<h2 class="grp2">Conditions</h2>' : '') : '';
      $('#out').innerHTML = (strong ? drugBox() : '') + (l.slice(0, show).map(x => { const b = best(x), h = href(x.id), via = x.kinds.nam && !b; return `<a class="hit" style="${col(x.id)}" href="${h}${h.includes('?') ? '&' : '?'}q=${enc(s)}"><h2><span>${hl(C[x.id].n, r)}</span><span class="tag">${SYS[sysOf(x.id)].name}</span></h2>${b ? `<p><em>${WN[b.k]}:</em> ${hl(b.t.length > 320 ? b.t.slice(0, 320).replace(/\s\S*$/, '') : b.t, r)}</p>` : C[x.id].q ? `<p>${esc(C[x.id].q)}</p>` : ''}</a>`; }).join('') || none) + (l.length > show ? `<button class="more" type="button" id="mo">Show more results</button>` : '') + (strong ? '' : drugBox()) + (tb.length && !ks.length && !ss.length ? `<h2 style="font-size:19px;margin:24px 0 8px">Tables</h2>` + tb.slice(0, 12).map(t => `<a class="hit" style="--c:#${SYS[T[t.n].sys].color}" href="${tHref(t.n)}"><h2><span>${hl(t.t, r)}</span><span class="tag">${SYS[T[t.n].sys].name}</span></h2></a>`).join('') : '');
      if ($('#mo')) $('#mo').onclick = () => { show += 60; go(); };
    };
    $('.filt').onchange = () => { show = 40; go(); }; go();
  });
}

/* ---------- router ---------- */
function route() {
  const [p, qs] = location.hash.replace(/^#\/?/, '').split('?'), P = Object.fromEntries(new URLSearchParams(qs || '')), [a, b, c] = p.split('/').map(decodeURIComponent);
  const isCover = !a || a === 'cover', isHome = a === 'systems'; closePanel(); top_.append(extra); document.body.classList.remove('reading');
  document.body.classList.toggle('covered', isCover); if (isCover) { document.body.classList.remove('home'); if (finder.parentNode !== top_) top_.insertBefore(finder, $('.nav')); closeDrop(); return cover(); } document.body.classList.toggle('home', isHome); closeDrop();
  if (!isHome && finder.parentNode !== top_) top_.insertBefore(finder, $('.nav'));
  if (a !== 'search' && !P.q) { q.value = ''; $('#clear').hidden = true; $('#hint').hidden = false; }
  $$('.nav a').forEach(x => x.dataset.nav === (isHome ? 'home' : a === 'drug' || a === 'class' ? 'drugs' : a) ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  let r; const id = a + '/' + b;
  if (isHome) { top_.insertBefore(finder, $('.nav')); home(); $('#slot').replaceWith(finder); }
  else if (a === 'conditions') r = conditions(P);
  else if (a === 'emergencies') r = emergencies();
  else if (a === 'tables') r = tablesPage();
  else if (a === 'ecgs') return location.replace('#/cardiology/ecgs' + (b ? '/' + b : ''));
  else if (a === 'cardiology' && b === 'ecgs') r = ecgPage(c || '');
  else if (a === 'drugs') r = drugsPage(P);
  else if (a === 'figures') r = figuresPage(b || '');
  else if (a === 'drug') r = drugPage(b);
  else if (a === 'class') r = drugPage('c.' + b);
  else if (a === 'search') r = searchPage(P);
  else if (C[id]) { if (C[id].h) return location.replace(href(id)); r = drawCard(id, P); }
  else if (SYS[a] && (!b || ['quick', 'drugs', 'sources', 'tables'].includes(b))) r = systemPage(a, b || '', P);
  else paint(`<main id="main" class="wrap" tabindex="-1"><div class="empty"><h2>This page does not exist</h2><p>The condition may have been renamed. Search for it, or go to <a href="#/systems">all systems</a>.</p></div></main>`, 'Not found');
  if (r && r.catch) r.catch(e => { console.error(e); paint(`<main id="main" class="wrap" tabindex="-1"><div class="empty"><h2>This page could not load</h2><p>A file in the data folder is missing or the connection dropped. Reload the page to try again.</p></div></main>`, 'Not loaded'); });
}
$('.skip').addEventListener('click', e => { e.preventDefault(); $('#main').focus(); });
app.addEventListener('click', e => {
  const m = e.target.closest('[data-more]'); if (m) { m.previousElementSibling.hidden = false; m.remove(); }
  const z = e.target.closest('[data-zoom]'); if (z) { const d = $('#zoom'); $('img', d).src = $('img', z).src; $('img', d).alt = $('img', z).alt; $('p', d).textContent = $('img', z).alt; d.showModal(); }
  const f = e.target.closest('[data-fig]'); if (f) openFig(f.dataset.fig);
});
/* light, dark or black; kept in this browser */
const setMode = m => { const h = document.documentElement; if (m === 'light') delete h.dataset.theme; else h.dataset.theme = m; $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m)); };
setMode(document.documentElement.dataset.theme || 'light');
extra.onclick = e => { const b = e.target.closest('[data-mode]'); if (!b) return; setMode(b.dataset.mode); try { localStorage.setItem('theme', b.dataset.mode); } catch (x) {} };
$('#plus').onclick = () => $('#about').showModal(); $('#aboutx').onclick = () => $('#about').close(); $('#about').onclick = e => { if (e.target.id === 'about') e.target.close(); };
$('#figx').onclick = () => $('#figv').close(); $('#figv').onclick = e => { if (e.target.id === 'figv' || e.target.closest('a[href^="#/"]')) $('#figv').close(); };
$('#zoomx').onclick = () => $('#zoom').close(); $('#zoom').onclick = e => { if (e.target.id === 'zoom') e.target.close(); };
addEventListener('hashchange', route); route();
(window.requestIdleCallback || setTimeout)(() => loadAll().catch(() => {}), { timeout: 2500 });
})();
