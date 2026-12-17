'use strict';
/* =====================================================================
   AS7265x Waste Spectra Dashboard  — vanilla JS, ไม่ต้องใช้อินเทอร์เน็ต
   ข้อมูล: data/meta.js (สรุป+ผลวิเคราะห์) + data/spec_<class>.js (สเปกตรัมดิบ โหลดเมื่อจำเป็น)
   ===================================================================== */
const M = window.META, CL = M.classes, ILL = M.illum, EX = M.exps, WL = M.wl;
const A = M.analysis || {}, Q = M.quality || {};
const CC = { glass: '#0d9488', metal: '#6366f1', paper: '#d97706', plastic: '#db2777' };
const i18n = window.DashboardI18n, { msg } = i18n;
const localizedLabels = (keys, fixed = {}) => {
  const labels = { ...fixed };
  for (const [code, key] of Object.entries(keys)) {
    Object.defineProperty(labels, code, { enumerable: true, get: () => msg(key) });
  }
  return labels;
};
const CTH = localizedLabels({ glass: 'glass', metal: 'metal', paper: 'paper', plastic: 'plastic' });
const ITH = localizedLabels({ OFF: 'lightOff', W: 'lightWhite', ALL: 'lightAll' }, { UV: 'UV', IR: 'IR' });
const NTH = localizedLabels({ raw: 'modeCal', dark: 'modeDark', area: 'modeArea' });
const PAL = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#be185d'];
const O = Object.fromEntries(M.objects.map(o => [o.id, o]));
const IDS = M.objects.map(o => o.id);

function readComparison() {
  try {
    const ids = JSON.parse(localStorage.getItem('cmp') || '[]');
    return Array.isArray(ids) ? ids.filter(id => Object.hasOwn(O, id)) : [];
  } catch { return []; }
}

const S = {
  tab: 'gallery', illum: 'W', exp: 'E2', norm: 'dark', e2div: false, log: false, bright: true,
  gal: { cls: 'all', sess: 'all', sort: 'id', q: '', flag: 'all', limit: 24, filters: false },
  mtx: { cls: 'all', sort: 'id', q: '', scale: 'obj', sess: 'all' },
  ana: { band: 'iqr', emb: 'tsne', lvl: 'object', color: 'class', hide: {} },
  cmp: readComparison(), cmpMode: 'basket', cmpP: 'mean', cmpAll: false, cmpSettings: false, cmpWave: WL.indexOf(460),
  view: null, list: [],
};
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const sum = a => a.reduce((x, y) => x + y, 0);
const mean = a => a.length ? sum(a) / a.length : 0;
const sd = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(sum(a.map(v => (v - m) ** 2)) / (a.length - 1)); };
const pct = (v, d = 1) => (v * 100).toFixed(d) + '%';
const shotIdx = (il, ex) => ILL.indexOf(il) * 2 + EX.indexOf(ex);
const keyOf = () => `${S.illum}_${S.exp}`;
const placeColor = p => `hsl(${(p - 1) * 34},68%,46%)`;
const wlColor = w => {
  if (w > 700) { const t = (w - 700) / 240; return `hsl(${355 - t * 150},${45 - t * 15}%,${40 + t * 6}%)`; }
  let r, g, b;
  if (w < 440) { r = -(w - 440) / 60; g = 0; b = 1 } else if (w < 490) { r = 0; g = (w - 440) / 50; b = 1 }
  else if (w < 510) { r = 0; g = 1; b = -(w - 510) / 20 } else if (w < 580) { r = (w - 510) / 70; g = 1; b = 0 }
  else if (w < 645) { r = 1; g = -(w - 645) / 65; b = 0 } else { r = 1; g = 0; b = 0 }
  const f = w < 420 ? .35 + .65 * (w - 380) / 40 : 1;
  return `rgb(${Math.round(255 * r * f * .88)},${Math.round(255 * g * f * .88)},${Math.round(255 * b * f * .88)})`;
};
const fmtNum = v => {
  if (v == null || !isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 10000) return (v / 1000).toFixed(0) + 'k';
  if (a >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1).replace(/\.0$/, '');
  if (a >= 1) return v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  if (a === 0) return '0';
  return v.toPrecision(2);
};
const isWrong = o => o.pred != null && o.pred !== o.cls;
const isLow = o => o.p_true != null && o.p_true < .5 && !isWrong(o);
const susFlag = o => isWrong(o) ? `<span class="flag red" title="${msg("wrongTitle", CTH[o.pred], o.p_true)}">${msg("checkAs", CTH[o.pred])}</span>` : (isLow(o) ? `<span class="flag" title="${msg("lowTitle", o.p_true)}">${msg("lowShort")}</span>` : '');
const badge = c => `<span class="badge ${c}">${CTH[c]}</span>`;
const unitLabel = () => S.norm === 'area' ? msg("unitShare") : (S.e2div && S.exp === 'E2' ? msg("unitE1") : 'counts (cal)');
const exactVal = v => Number.isFinite(v) ? v.toLocaleString(i18n.language, { maximumFractionDigits: S.norm === 'area' ? 6 : 3 }) : '–';
const escapeAttr = v => String(v).replace(/[&"<>]/g, c => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]);
const pName = n => `P${String(n).padStart(2, '0')}`;
const conditions = () => `${ITH[S.illum]} · ${S.exp} · ${NTH[S.norm]}`;


/* ---------- โหลดสเปกตรัมตามต้องการ ---------- */
const _ld = {};
function loadClass(c) {
  if (window.SPEC && window.SPEC[c]) return Promise.resolve();
  return _ld[c] || (_ld[c] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = `data/spec_${c}.js`;
    s.onload = res; s.onerror = () => rej(new Error(msg("loadPrefix") + c + msg("loadSuffix"))); document.head.appendChild(s);
  }));
}
const ensure = cs => Promise.all((cs || CL).map(loadClass));
const specOf = id => window.SPEC[O[id].cls][id];

/* ---------- ประมวลผลสเปกตรัม ---------- */
function proc(id, p, il = S.illum, ex = S.exp) {            // p: 0..9
  const sp = specOf(id)[p];
  let v = sp[shotIdx(il, ex)].slice();
  if (S.norm !== 'raw' && il !== 'OFF') { const off = sp[shotIdx('OFF', ex)]; v = v.map((a, i) => a - off[i]); }
  if (S.norm === 'area') { v = v.map(a => Math.max(a, 0)); const s = sum(v) || 1; return v.map(a => a / s); }
  if (S.e2div && ex === 'E2') v = v.map(a => a / 8);
  return v;
}
const procAll = (id, il, ex) => Array.from({ length: 10 }, (_, p) => proc(id, p, il, ex));
const meanVec = rows => WL.map((_, c) => mean(rows.map(r => r[c])));
const sdVec = rows => WL.map((_, c) => sd(rows.map(r => r[c])));

/* =====================================================================
   ชาร์ตเส้น SVG
   ===================================================================== */
function niceTicks(lo, hi, n = 5) {
  const step0 = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(step0 || 1));
  let step = mag; for (const m of [1, 2, 2.5, 5, 10]) if (m * mag >= step0) { step = m * mag; break; }
  const t = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) t.push(+v.toFixed(10)); return t;
}
function lineChart(host, o) {
  if (!host) return;
  const W = Math.max(host.clientWidth, 220), H = o.h || 280, c = !!o.compact;
  const m = c ? { l: 36, r: 6, t: 6, b: 20 } : { l: 58, r: 14, t: 10, b: 40 };
  const bands = o.logy ? [] : (o.bands || []);
  const canPlot = v => Number.isFinite(v) && (!o.logy || v > 0);
  const all = (o.domain ?? [
    ...o.series.flatMap(s => s.y),
    ...bands.flatMap(b => [...b.lo, ...b.hi]),
  ]).filter(canPlot);
  let lo = all.length ? Math.min(...all) : 0, hi = all.length ? Math.max(...all) : 1, fy, ticks, tl;
  const ih = H - m.t - m.b;
  if (o.logy) {
    const l10 = all.length ? Math.floor(Math.log10(lo)) : 0;
    const h10 = Math.max(l10 + 1, Math.ceil(Math.log10(hi)));
    fy = v => m.t + (1 - (Math.log10(v) - l10) / (h10 - l10)) * ih;
    const step = Math.max(1, Math.ceil((h10 - l10) / 6));
    ticks = []; for (let e = l10; e <= h10; e += step) ticks.push(10 ** e);
    tl = fmtNum;
  } else {
    lo = Math.min(0, lo); hi = hi * 1.06; if (hi <= lo) hi = lo + 1;
    ticks = niceTicks(lo, hi, c ? 3 : 5); fy = v => m.t + (1 - (v - lo) / (hi - lo)) * ih;
    tl = o.tickFmt || fmtNum;
  }
  const fx = w => m.l + (w - 400) / 550 * (W - m.l - m.r);
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  ticks.forEach(t => { const y = fy(t); s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="#e8edf3"/><text x="${m.l - 5}" y="${y + 3.5}" text-anchor="end" font-size="${c ? 9 : 10.5}" fill="#64748b">${tl(t)}</text>`; });
  (c || W < 460 ? [410, 550, 700, 850, 940] : [410, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900, 940]).forEach(w => {
    s += `<text x="${fx(w)}" y="${H - (c ? 3 : 18)}" text-anchor="middle" font-size="${c ? 9 : 10.5}" fill="#526572">${w}</text>`;
  });
  if (!c) s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 3}" text-anchor="middle" font-size="11" fill="#526572">${msg("wavelength")} (nm)</text>`;
  const cw = 20 / 550 * (W - m.l - m.r);
  WL.forEach(w => { s += `<rect x="${fx(w) - cw / 2}" y="${H - m.b + 3}" width="${cw}" height="${c ? 3 : 5}" rx="1.5" fill="${wlColor(w)}"/>`; });
  bands.forEach(b => {
    const up = WL.map((w, i) => `${fx(w)},${fy(b.hi[i])}`), dn = WL.map((w, i) => `${fx(w)},${fy(b.lo[i])}`).reverse();
    s += `<polygon points="${up.concat(dn).join(' ')}" fill="${b.color}" opacity="${b.op ?? .15}"/>`;
  });
  o.series.forEach(se => {
    let segments = [], run = [];
    for (const [i, v] of se.y.entries()) {
      if (canPlot(v)) run.push([fx(WL[i]).toFixed(1), fy(v).toFixed(1)]);
      else if (run.length) { segments.push(run); run = []; }
    }
    if (run.length) segments.push(run);
    for (const points of segments) {
      if (points.length > 1) s += `<polyline points="${points.map(xy => xy.join(',')).join(' ')}" fill="none" stroke="${se.color}" stroke-width="${se.w || 1.6}" opacity="${se.op ?? 1}" ${se.dash ? `stroke-dasharray="${se.dash}"` : ''} stroke-linejoin="round"/>`;
      if (se.dot || points.length === 1) for (const [x, y] of points) s += `<circle cx="${x}" cy="${y}" r="${se.dot || 1.6}" fill="${se.color}" opacity="${se.op ?? 1}"/>`;
    }
  });
  if (o.logy && !o.series.some(se => se.y.some(canPlot))) s += `<text x="${(m.l + W - m.r) / 2}" y="${m.t + ih / 2}" text-anchor="middle" font-size="12" fill="#526572">${msg("logNoPositive")}</text>`;
  s += `<line class="vl" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" stroke="#334155" stroke-dasharray="3 3" style="display:none"/>`;
  s += `<rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${ih}" fill="transparent"/></svg><div class="tip"></div>`;
  host.classList.add('chart'); host.innerHTML = s;
  const svg = host.querySelector('svg'), vl = svg.querySelector('.vl'), tip = host.querySelector('.tip');
  const dieN = { UV: 'UV/blue', VIS: 'VIS', NIR: 'NIR' };
  const hit = svg.querySelector('.hit');
  const nearest = e => {
    const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width;
    let bi = 0, bd = Infinity;
    WL.forEach((w, i) => { const d = Math.abs(fx(w) - x); if (d < bd) { bd = d; bi = i; } });
    return bi;
  };
  const mark = i => {
    vl.style.display = i == null ? 'none' : '';
    if (i != null) { vl.setAttribute('x1', fx(WL[i])); vl.setAttribute('x2', fx(WL[i])); }
  };
  mark(o.channel);
  hit.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const bi = nearest(e);
    mark(bi);
    let rows = o.series.filter(q => q.name && canPlot(q.y[bi])).map(q => ({ n: q.name, c: q.color, v: q.y[bi] })).sort((a, b) => b.v - a.v);
    const more = rows.length > 12 ? rows.length - 12 : 0; rows = rows.slice(0, 12);
    tip.innerHTML = `<b>${WL[bi]} nm</b> <span style="opacity:.6">${dieN[M.die[bi]]}</span>` +
      rows.map(q => `<div><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${q.c};margin-right:5px"></i>${q.n}: <b>${(o.tipFmt || fmtNum)(q.v)}</b></div>`).join('') + (more ? `<div style="opacity:.6">${msg("tooltipMore", more)}</div>` : '');
    tip.style.display = 'block';
    const tx = fx(WL[bi]) > W * .6 ? fx(WL[bi]) - tip.offsetWidth - 12 : fx(WL[bi]) + 12;
    tip.style.left = tx + 'px'; tip.style.top = (m.t + 6) + 'px';
  });
  hit.addEventListener('pointerleave', () => { mark(o.channel); tip.style.display = 'none'; });
  if (o.onPick) hit.addEventListener('click', e => { tip.style.display = 'none'; o.onPick(nearest(e)); });
  if (o.onclick) hit.addEventListener('click', o.onclick);
}
const chartBox = (id, h) => `<div id="${id}" style="min-height:${h}px"></div>`;
let _cid = 0; const newId = () => 'c' + (++_cid);

/* ---------- แถบแท่ง 18 ช่อง (canvas) ---------- */
const MATRIX_BAR_INSET = 4;
const matrixBarWidth = placementWidth => (placementWidth - 2 * MATRIX_BAR_INSET) / WL.length;
function drawRow(cv, id, o) {
  const dpr = window.devicePixelRatio || 1, CW = o.cw, Hh = o.h, W = CW * 10;
  cv.width = W * dpr; cv.height = Hh * dpr; cv.style.width = W + 'px'; cv.style.height = Hh + 'px';
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const rows = procAll(id, S.illum, S.exp);
  const rmax = Math.max(...rows.map(r => Math.max(...r)), 1e-9);
  const sc = o.scale === 'global' ? o.gmax : rmax;
  const bw = matrixBarWidth(CW);
  rows.forEach((r, p) => {
    const x0 = p * CW;
    g.fillStyle = (p % 2) ? '#f8fafc' : '#fff'; g.fillRect(x0, 0, CW, Hh);
    if (o.sel === p) { g.strokeStyle = '#2563eb'; g.lineWidth = 2; g.strokeRect(x0 + 1, 1, CW - 2, Hh - 2); }
    r.forEach((v, c) => {
      let f = Math.max(v, 0) / sc;
      if (S.log) f = Math.log10(1 + Math.max(v, 0)) / Math.log10(1 + sc);
      else if (o.scale === 'global') f = Math.sqrt(f);
      const hh = Math.min(1, f) * (Hh - 6);
      g.fillStyle = wlColor(WL[c]); g.fillRect(x0 + MATRIX_BAR_INSET + c * bw, Hh - 3 - hh, Math.max(bw - .8, 1), hh);
    });
  });
  g.fillStyle = '#e2e8f0'; for (let p = 1; p < 10; p++) g.fillRect(p * CW, 0, 1, Hh);
  g.fillRect(0, Hh - 3, W, 1);
}

/* =====================================================================
   ตัวควบคุมกลาง
   ===================================================================== */
function ctrlHTML() {
  const chips = (arr, cur, act, lab) => `<div class="chips">${arr.map(v => `<span class="chip ${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}">${lab ? lab[v] : v}</span>`).join('')}</div>`;
  return `<div class="grp"><span class="lab">${msg("light")}</span>${chips(ILL, S.illum, 'illum', ITH)}</div>
  <div class="grp"><span class="lab">${msg("exposure")}</span>${chips(EX, S.exp, 'exp', { E1: 'E1 (16×/50)', E2: 'E2 (64×/100)' })}</div>
  <div class="grp"><span class="lab">${msg("valueMode")}</span><select data-act="norm">${Object.entries(NTH).map(([k, v]) => `<option value="${k}" ${S.norm === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <label title="${msg("exposureScaleTip")}"><input type="checkbox" data-act="e2div" ${S.e2div ? 'checked' : ''}> E2 ÷ 8</label>
  <label><input type="checkbox" data-act="log" ${S.log ? 'checked' : ''}> ${msg("logScale")}</label>
  <label><input type="checkbox" data-act="bright" ${S.bright ? 'checked' : ''}> ${msg("brighten")}</label>`;
}
function measurementSettings(panel, open) {
  const field = (label, act, options, selected) => `<label>${label}<select data-act="${act}">${options.map(([v, text]) => `<option value="${v}" ${v === selected ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`;
  return `<details class="disclosure settings" data-panel="${panel}" ${open ? 'open' : ''}>
    <summary>${msg("settings")}</summary><div class="form-grid">
      ${field(msg("light"), 'lightSelect', ILL.map(k => [k, ITH[k]]), S.illum)}
      ${field(msg("exposure"), 'expSelect', EX.map(k => [k, k === 'E1' ? 'E1 (16× / 50)' : 'E2 (64× / 100)']), S.exp)}
      ${field(msg("valueMode"), 'norm', Object.entries(NTH), S.norm)}
      <div class="check-list"><label><input type="checkbox" data-act="log" ${S.log ? 'checked' : ''}> ${msg("logScale")}</label>
      <label title="${msg("exposureScaleTip")}"><input type="checkbox" data-act="e2div" ${S.e2div ? 'checked' : ''}> E2 ÷ 8</label></div>
    </div></details>`;
}
function renderCtrl() {
  const show = ['matrix', 'analysis'].includes(S.tab);
  $('#ctrl').style.display = show ? '' : 'none';
  if (show) $('#ctrl').innerHTML = ctrlHTML();
}

/* =====================================================================
   Router / tabs
   ===================================================================== */
const TABS = ['home', 'methods', 'gallery', 'compare', 'overview', 'analysis', 'matrix', 'quality'];
const FINDINGS_TABS = [['overview', 'findingsSummary'], ['analysis', 'analysisDetails'], ['matrix', 'readingsMatrix'], ['quality', 'tabQuality']];
function renderTabs() {
  const active = FINDINGS_TABS.some(([k]) => k === S.tab) ? 'overview' : S.tab;
  $('#tabs').innerHTML = [['home', 'homeNav'], ['methods', 'methodNav'], ['gallery', 'explore'], ['compare', 'compare'], ['overview', 'findings']].map(([k, label]) => `<button class="${active === k ? 'on' : ''}" ${active === k ? 'aria-current="page"' : ''} data-act="tab" data-v="${k}">${msg(label)}${k === 'compare' && S.cmp.length ? `<span class="cmp-badge">${S.cmp.length}</span>` : ''}</button>`).join('');
}
function renderFindingsNav() {
  if (!FINDINGS_TABS.some(([k]) => k === S.tab)) return '';
  return `<nav class="subnav" aria-label="${msg("findings")}">${FINDINGS_TABS.map(([k, label]) => `<button class="chip ${S.tab === k ? 'on' : ''}" ${S.tab === k ? 'aria-current="page"' : ''} data-act="tab" data-v="${k}">${msg(label).replace(/^🩺\s*/, '')}</button>`).join('')}</nav>`;
}
function languagePicker() {
  return `<select class="language-select" data-act="language" aria-label="${msg("language")}">
    <option value="en" lang="en" ${i18n.language === 'en' ? 'selected' : ''}>English</option>
    <option value="th" lang="th" ${i18n.language === 'th' ? 'selected' : ''}>ไทย</option>
  </select>`;
}
async function changeLanguage(value, select) {
  if (!i18n.setLanguage(value)) return;
  const inViewer = select.closest('#viewer') != null;
  $('#gtip').style.display = 'none';
  await render();
  if (S.view) renderViewer();
  const nextSelect = inViewer ? $('#viewer .language-select') : $('header .language-select');
  nextSelect?.focus({ preventScroll: true });
}
function renderLanguage() {
  document.documentElement.lang = i18n.language;
  document.title = msg("pageTitle");
  $('#tabs').setAttribute('aria-label', msg("navigation"));
  $('#built').textContent = msg("build", M.built);
  $$('.language-select').forEach(select => {
    select.value = i18n.language;
    select.setAttribute('aria-label', msg("language"));
  });
}
let renderVersion = 0;
let matrixObserver;
async function render() {
  const version = ++renderVersion, post = [], main = $('#main');
  renderLanguage(); renderTabs(); renderCtrl();
  try {
    const fn = { home: Guide.home, methods: Guide.methods, overview: rOverview, gallery: rGallery, matrix: rMatrix, compare: rCompare, analysis: rAnalysis, quality: rQuality }[S.tab];
    const html = await fn(post);
    if (version !== renderVersion) return;
    const previousMatrix = $('.matrix-scroll');
    const matrixScroll = previousMatrix && { x: previousMatrix.scrollLeft, y: previousMatrix.scrollTop, filter: previousMatrix.dataset.filter };
    const focusedId = previousMatrix?.contains(document.activeElement) && document.activeElement.matches('.matrix-object') ? document.activeElement.id : null;
    const focusedViewport = previousMatrix === document.activeElement;
    matrixObserver?.disconnect();
    matrixObserver = null;
    if (previousMatrix) $('#gtip').style.display = 'none';
    main.innerHTML = renderFindingsNav() + Guide.context(S.tab) + html;
    const matrix = $('.matrix-scroll');
    if (matrixScroll && matrix) {
      matrix.scrollLeft = matrixScroll.x;
      if (matrix.dataset.filter === matrixScroll.filter) matrix.scrollTop = matrixScroll.y;
      const focus = focusedId ? document.getElementById(focusedId) : focusedViewport ? matrix : null;
      focus?.focus({ preventScroll: true });
    }
    post.forEach(f => f());
  } catch (e) {
    if (version !== renderVersion) return;
    main.innerHTML = `<div class="card"><b>${msg("error")}</b><pre>${e.stack || e}</pre></div>`;
    console.error(e);
  }
  document.body.classList.toggle('bright', S.bright);
}
function setTab(t) {
  if (!TABS.includes(t) || t === S.tab) return;
  S.tab = t;
  history.pushState(null, '', '#' + t);
  window.scrollTo(0, 0);
  render();
}

/* =====================================================================
   1) ภาพรวม
   ===================================================================== */
function classRecall() {
  const cm = A.confusion_object; if (!cm) return null;
  return cm.map((r, i) => r[i] / sum(r));
}
function findings() {
  const F = [], cm = A.confusion_object;
  if (A.acc_object != null) {
    const k = A.acc_vs_k, k1 = k[0].mean, k10 = k[9].mean, rec = classRecall();
    const worst = rec.indexOf(Math.min(...rec)), best = rec.indexOf(Math.max(...rec));
    F.push(['ok', '🎯', `${msg("accuracyFinding", pct(A.acc_object, 0))}`,
      `${msg("accuracyFindingDetail", pct(A.acc_object), pct(k1, 0), ((k10 - k1) * 100).toFixed(0))} ` +
      `${msg("accuracyClassDetail", CTH[CL[best]], pct(rec[best], 0), CTH[CL[worst]], pct(rec[worst], 0))}`]);
    let bi = 0, bj = 1, bv = -1; cm.forEach((r, i) => r.forEach((v, j) => { if (i !== j && v > bv) { bv = v; bi = i; bj = j; } }));
    F.push(['', '🔀', `${msg("confusionFinding", CTH[CL[bi]], CTH[CL[bj]], bv)}`,
      `${msg("confusionFindingDetail")}`]);
  }
  const fs = A.featsets && A.featsets.find(f => f.tag === 'probe'), lk = A.leak || {};
  const sc = Q.session_class || {};
  const dom = CL.map(c => { const tot = sum(Object.values(sc).map(r => r[c] || 0)), mx = Math.max(...Object.values(sc).map(r => r[c] || 0)); return { c, share: tot ? mx / tot : 0, tot }; }).sort((a, b) => b.share - a.share)[0];
  if (fs) {
    F.push([fs.rf_acc > .35 ? 'bad' : 'warn', '⚠️', `${msg("sessionFinding", pct(fs.rf_acc, 0))}`,
      `${msg("sessionFindingDetail", pct(fs.rf_acc, 0))} ` +
      (dom ? `${msg("sessionExample", CTH[dom.c], pct(dom.share, 0))} ` : '') +
      (lk.within_session ? `${msg("sessionHoldoutDetail", lk.within_session.session.slice(1, 9), pct(lk.within_session.acc, 0), pct(lk.leave_session_out.acc, 0))} ` : '') +
      `${msg("sessionRecommendation")}`]);
  }
  if (A.cv_box) {
    const md = CL.map(c => A.cv_box[c].W[2]);
    F.push(['warn', '🎲', `${msg("variationFinding", pct(mean(md), 0))}`,
      `${msg("variationFindingDetail")} ` +
      `${msg("variationTakeaway")}`]);
  }
  if (Q.sat_total) F.push(['', '📈', `${msg("saturationFinding", Q.sat_total, Q.n_shots.toLocaleString(), Q.sat_objects.length)}`,
    `${msg("saturationFindingDetail")}`]);
  if (A.importance_rf) {
    const arr = []; A.importance_rf.forEach((r, i) => r.forEach((v, j) => arr.push([v, ['UV', 'W', 'IR', 'ALL'][i], WL[j]])));
    arr.sort((a, b) => b[0] - a[0]); const t = arr.slice(0, 4);
    F.push(['', '🌈', `${msg("importanceFinding", t.map(x => `${x[1]} ${x[2]}nm`).join(', '))}`, `${msg("importanceFindingDetail")}`]);
  }
  return F;
}
async function rOverview(post) {
  const F = findings(), cautions = F.filter(f => f[0] === 'bad' || f[0] === 'warn');
  const highlights = F.filter(f => !cautions.includes(f));
  const findingCards = entries => entries.map(f => `<div class="find ${f[0]}"><span class="ic" aria-hidden="true">${f[1]}</span><div><span class="tt">${f[2]}</span><span>${f[3]}</span></div></div>`).join('');
  const id1 = newId(), id2 = newId();
  post.push(() => {
    classChart($('#' + id1), 'W_E2', 250, 'dark');
    if (A.acc_vs_k) accK($('#' + id2));
  });
  return `<section class="page-intro"><h1>${msg("keyFindings")}</h1><p>${msg("computedFromData")} · ${msg("datasetCount", M.objects.length)} · ${msg("shotCount")}: ${(Q.n_shots || M.objects.length * 100).toLocaleString()}</p></section>
  ${A.acc_object != null ? `<section class="card accuracy-banner"><div class="kpi"><div class="v">${pct(A.acc_object, 1)}</div><h2>${msg("objectAccuracy")}</h2></div><p>${msg("generalizationCaveat")}</p></section>` : ''}
  <div class="grid g2 findings-grid">
    <section><h2>${msg("measuredTitle")}</h2>${findingCards(highlights)}
      <aside class="g-note"><b>${msg('interpretationTitle')}</b> · ${msg('interpretationText')}</aside></section>
    <section><h2>${msg("caveatsTitle")}</h2>${findingCards(cautions)}</section>
  </div>
  <div class="grid g2 findings-grid">
    ${A.class_stats ? `<div class="card"><h3>${msg("meanByClass")}</h3><p class="how">${msg("overviewSpectrumHint")}</p><div class="legend">${CL.map(c => `<span><i style="background:${CC[c]}"></i>${CTH[c]}</span>`).join('')}</div>${chartBox(id1, 250)}</div>` : ''}
    ${A.acc_vs_k ? `<div class="card"><h3>${msg("howManyPlacementsQuestion")}</h3><p class="how">${msg("overviewKHint")}</p>${chartBox(id2, 240)}</div>` : ''}
  </div>`;
}

/* ชาร์ตเฉลี่ยต่อ class (จาก class_stats) */
function classChart(host, key, h, variant, extras = {}) {
  if (!host || !A.class_stats) return;
  const v = variant || ({ raw: 'cal', dark: 'dark', area: 'dark_area' }[S.norm]);
  const [il, ex] = key.split('_'); const f = (!variant && S.e2div && ex === 'E2' && v !== 'dark_area') ? 1 / 8 : 1;
  const bs = variant ? 'iqr' : S.ana.band, series = [], bands = [];
  CL.forEach(c => {
    const st = A.class_stats[v][key][c];
    series.push({ name: CTH[c], color: CC[c], y: st.mean.map(x => x * f), w: 2.4, dot: 2.5 });
    const lo = bs === 'sd' ? st.mean.map((m, i) => Math.max(0, m - st.sd[i])) : bs === 'p1090' ? st.p10 : st.p25;
    const hi = bs === 'sd' ? st.mean.map((m, i) => m + st.sd[i]) : bs === 'p1090' ? st.p90 : st.p75;
    if (bs !== 'none') bands.push({ lo: lo.map(x => x * f), hi: hi.map(x => x * f), color: CC[c], op: .13 });
  });
  lineChart(host, { series, bands, h, logy: !variant && S.log, ...extras });
}
function accK(host) {
  const d = A.acc_vs_k, W = Math.max(host.clientWidth, 260), H = 240, m = { l: 46, r: 14, t: 12, b: 32 };
  const fx = k => m.l + (k - 1) / 9 * (W - m.l - m.r), lo = .6, hi = 1, fy = v => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  let s = `<svg width="${W}" height="${H}">`;
  for (let v = .6; v <= 1.001; v += .1) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${fy(v)}" y2="${fy(v)}" stroke="#e8edf3"/><text x="${m.l - 6}" y="${fy(v) + 4}" text-anchor="end" font-size="11" fill="#64748b">${Math.round(v * 100)}%</text>`;
  const up = d.map(x => `${fx(x.k)},${fy(Math.min(hi, x.mean + x.sd))}`), dn = d.map(x => `${fx(x.k)},${fy(x.mean - x.sd)}`).reverse();
  s += `<polygon points="${up.concat(dn).join(' ')}" fill="#2563eb" opacity=".15"/>`;
  s += `<polyline fill="none" stroke="#2563eb" stroke-width="2.5" points="${d.map(x => `${fx(x.k)},${fy(x.mean)}`).join(' ')}"/>`;
  d.forEach(x => { s += `<circle cx="${fx(x.k)}" cy="${fy(x.mean)}" r="4" fill="#2563eb"><title>${msg("kTooltip", x.k, pct(x.mean))}</title></circle><text x="${fx(x.k)}" y="${H - 12}" text-anchor="middle" font-size="11" fill="#64748b">${x.k}</text>`; });
  s += `<text x="${W / 2}" y="${H - 0}" text-anchor="middle" font-size="11" fill="#64748b">${msg("kAxis")}</text></svg>`;
  host.innerHTML = s;
}

/* =====================================================================
   2) แกลเลอรี
   ===================================================================== */
function sortFn(k) {
  return {
    id: (a, b) => a.id.localeCompare(b.id),
    sus: (a, b) => (a.p_true ?? 1) - (b.p_true ?? 1),
    sig: (a, b) => b.sig - a.sig,
    sigA: (a, b) => a.sig - b.sig,
    cv: (a, b) => (b.cv?.W ?? 0) - (a.cv?.W ?? 0),
  }[k];
}
function filterObjs(f, withFlag) {
  const query = f.q.trim().toLowerCase();
  let L = M.objects.filter(o => (f.cls === 'all' || o.cls === f.cls) && (f.sess === 'all' || o.session === f.sess) && (!query || o.id.toLowerCase().includes(query)));
  if (withFlag && f.flag === 'sus') L = L.filter(isWrong);
  if (withFlag && f.flag === 'sat') L = L.filter(o => o.sat > 0);
  if (f.sort === 'id' && f.cls === 'all') L.sort((a, b) => CL.indexOf(a.cls) - CL.indexOf(b.cls) || a.id.localeCompare(b.id));
  else L.sort(sortFn(f.sort));
  return L;
}
const sessLabel = s => s.slice(1, 5) + '-' + s.slice(5, 7) + '-' + s.slice(7, 9) + ' ' + s.slice(10, 12) + ':' + s.slice(12, 14);
const sessOpts = cur => `<option value="all">${msg("allSessions")}</option>` + [...new Set(M.objects.map(o => o.session))].sort().map(s => `<option value="${s}" ${cur === s ? 'selected' : ''}>${sessLabel(s)} (${M.objects.filter(o => o.session === s).length})</option>`).join('');
const classCounts = Object.fromEntries(CL.map(c => [c, M.objects.filter(o => o.cls === c).length]));
const classChips = (cur, act) => `<div class="chips" aria-label="${msg("class")}">${['all', ...CL].map(c => `<button class="chip ${cur === c ? 'on' : ''}" type="button" aria-pressed="${cur === c}" data-c="${c}" data-act="${act}" data-v="${c}">${c === 'all' ? msg("allClasses", M.objects.length) : `${CTH[c]} (${classCounts[c]})`}</button>`).join('')}</div>`;
const representativeIds = { glass: 'OB0204', metal: 'OB0100', paper: 'OB0300', plastic: 'OB0020' };
function photo(o, { lazy = true, className = 'ph' } = {}) {
  return o?.has_real ? `<img class="${className}" ${lazy ? 'loading="lazy"' : ''} decoding="async" src="img/real/${o.id}.jpg" alt="${msg("photoAlt", o.id, CTH[o.cls])}">` : `<span class="photo-empty">${msg("photoMissing")}</span>`;
}
function objCard(o, extra = '') {
  const inC = S.cmp.includes(o.id);
  return `<article class="oc ${o.cls}"><button type="button" class="im" data-act="open" data-id="${o.id}" aria-label="${msg("openObject", o.id, CTH[o.cls])}">${photo(o)}</button>
  <div class="meta"><div><b>${o.id}</b> ${badge(o.cls)}</div><button class="btn ${inC ? 'on' : ''}" data-act="cmp" data-id="${o.id}" aria-pressed="${inC}" title="${msg("compareButtonTip")}">${inC ? msg("selectedShort") : msg("compareShort")}</button></div>
  <div class="meta object-notes"><span class="mute small">${sessLabel(o.session)}</span><span>${susFlag(o)}${o.sat ? `<span class="flag" title="${msg("satBadgeTip")}">sat ${o.sat}</span>` : ''}${extra}</span></div></article>`;
}
const cmpTray = () => `<div class="selection-bar" id="gallery-selection" ${S.cmp.length ? '' : 'hidden'}><span role="status">${msg("comparisonCount", S.cmp.length)}</span><button class="btn2 pri" data-act="tab" data-v="compare">${msg("compareOpen")} →</button></div>`;
async function rGallery() {
  const g = S.gal, L = filterObjs(g, true), visible = L.slice(0, g.limit);
  S.list = L.map(o => o.id);
  return `<section class="explore-intro" aria-labelledby="explore-title">
    <p class="eyebrow">${msg("datasetEyebrow")}</p><h1 id="explore-title">${msg("exploreTitle")}</h1>
    <p class="intro-text">${msg("exploreIntro")} <span>${msg("datasetCount", M.objects.length)}</span></p>
    <input class="search-box" type="search" aria-label="${msg("searchLabel")}" placeholder="${msg("searchId")}" value="${escapeAttr(g.q)}" data-act="gq" maxlength="30">
    ${g.q.trim() ? '' : `<div class="class-grid">${CL.map(c => {
      const candidate = O[representativeIds[c]], o = candidate?.cls === c && candidate.has_real ? candidate : M.objects.find(x => x.cls === c && x.has_real);
      return `<button class="class-card ${c}" type="button" data-act="gcategory" data-v="${c}" aria-pressed="${g.cls === c}">${photo(o, { lazy: false })}<span><strong>${CTH[c]}</strong><small>${msg("filteredClassCount", classCounts[c])}</small><b aria-hidden="true">→</b></span></button>`;
    }).join('')}</div>`}
  </section>
  <section id="gallery-results" aria-labelledby="gallery-title">
    <div class="section-heading"><div><h2 id="gallery-title" tabindex="-1">${msg("resultsTitle")}</h2><p role="status">${msg("resultsMeta", visible.length, L.length)}</p></div><button class="btn2 text-btn" data-act="tab" data-v="matrix">${msg("galleryTableLink")}</button></div>
    <div class="gallery-filters">${classChips(g.cls, 'gcls')}
      <details class="disclosure" data-panel="gallery" ${g.filters ? 'open' : ''}><summary>${msg("moreFilters")}</summary>
        <div class="form-grid"><label>${msg("session")}<select data-act="gsess">${sessOpts(g.sess)}</select></label>
        <label>${msg("sortLabel")}<select data-act="gsort"><option value="id" ${g.sort === 'id' ? 'selected' : ''}>${msg("sortId")}</option><option value="sus" ${g.sort === 'sus' ? 'selected' : ''}>${msg("sortLowConfidence")}</option><option value="sig" ${g.sort === 'sig' ? 'selected' : ''}>${msg("sortSignalHigh")}</option><option value="sigA" ${g.sort === 'sigA' ? 'selected' : ''}>${msg("sortSignalLow")}</option><option value="cv" ${g.sort === 'cv' ? 'selected' : ''}>${msg("sortVariation")}</option></select></label>
        <label>${msg("filterStatus")}<select data-act="gflag"><option value="all">${msg("allStatuses")}</option><option value="sus" ${g.flag === 'sus' ? 'selected' : ''}>${msg("wrongOnly")}</option><option value="sat" ${g.flag === 'sat' ? 'selected' : ''}>${msg("saturatedOnly")}</option></select></label>
        <button class="btn2" data-act="greset">${msg("resetFilters")}</button></div>
      </details>
    </div>
    ${cmpTray()}
    ${L.length ? `<div class="cards gallery-cards">${visible.map(o => objCard(o)).join('')}</div>` : `<div class="card empty">${msg("noMatchesMarkup")} <button class="btn2" data-act="greset">${msg("resetFilters")}</button></div>`}
    ${visible.length < L.length ? `<div class="load-more"><button class="btn2" data-act="gmore">${msg("loadMore")}</button></div>` : ''}
  </section>`;
}

/* =====================================================================
   3) ตาราง P1–P10
   ===================================================================== */
function matrixReadingAt(canvas, clientX, placementWidth) {
  const { left, width } = canvas.getBoundingClientRect();
  const x = Math.max(0, (clientX - left) * placementWidth * 10 / width);
  const placement = Math.min(9, Math.floor(x / placementWidth));
  const channel = Math.max(0, Math.min(WL.length - 1, Math.floor((x - placement * placementWidth - MATRIX_BAR_INSET) / matrixBarWidth(placementWidth))));
  return { placement, channel };
}
async function rMatrix(post) {
  const f = S.mtx, L = filterObjs(f, false); S.list = L.map(o => o.id);
  await ensure([...new Set(L.map(o => o.cls))]);
  const CW = 76, RH = 52;
  // สเกลรวม: เปอร์เซนไทล์ 97 ของค่าสูงสุดต่อ placement (ทุกวัตถุที่เห็น)
  let gmax = 1;
  if (f.scale === 'global') {
    const mx = []; L.forEach(o => procAll(o.id, S.illum, S.exp).forEach(r => mx.push(Math.max(...r))));
    mx.sort((a, b) => a - b); gmax = mx[Math.floor(mx.length * .97)] || 1;
  }
  let rows = '', lastC = null;
  const matchingCounts = Object.fromEntries(CL.map(c => [c, 0]));
  for (const o of L) matchingCounts[o.cls]++;
  L.forEach(o => {
    if (f.sort === 'id' && f.cls === 'all' && o.cls !== lastC) {
      lastC = o.cls;
      rows += `<tr class="cls"><td colspan="3"><span class="matrix-class-label">${msg("classRow", badge(o.cls), matchingCounts[o.cls])}</span></td></tr>`;
    }
    const sus = isWrong(o);
    rows += `<tr data-id="${o.id}"><th scope="row" class="id"><button type="button" class="matrix-object" id="matrix-${o.id}" data-act="open" data-id="${o.id}" aria-label="${msg("openObject", o.id, CTH[o.cls])}">${o.id}</button><span class="small mute">${sessLabel(o.session).slice(5)}</span>${sus ? msg("reviewBadgeMarkup") : ''}</th>
      <td class="imc">${o.has_real ? `<img class="ph" loading="lazy" src="img/real/${o.id}.jpg" data-act="open" data-id="${o.id}" alt="${msg("photoAlt", o.id, CTH[o.cls])}">` : ''}</td>
      <td><canvas data-id="${o.id}" width="${CW * 10}" height="${RH}"></canvas></td></tr>`;
  });
  post.push(() => {
    const viewport = $('.matrix-scroll');
    const io = matrixObserver = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { const cv = e.target; io.unobserve(cv); drawRow(cv, cv.dataset.id, { cw: CW, h: RH, scale: f.scale, gmax }); }
    }), { root: viewport, rootMargin: '200px 0px' });
    $$('#mtxb canvas').forEach(cv => io.observe(cv));
    const tip = $('#gtip');
    viewport.addEventListener('scroll', () => { tip.style.display = 'none'; }, { passive: true });
    $('#mtxb').addEventListener('mousemove', e => {
      const cv = e.target.closest('canvas'); if (!cv) { tip.style.display = 'none'; return; }
      const { placement, channel } = matrixReadingAt(cv, e.clientX, CW);
      const v = proc(cv.dataset.id, placement)[channel];
      tip.innerHTML = `<b>${cv.dataset.id}</b> · ${pName(placement + 1)}<br>${WL[channel]} nm = <b>${exactVal(v)}</b>`;
      tip.style.display = 'block';
      const fit = (offset, size, limit) => Math.max(0, Math.min(offset + 14, limit - size - 4));
      tip.style.left = fit(e.clientX, tip.offsetWidth, document.documentElement.clientWidth) + 'px';
      tip.style.top = fit(e.clientY, tip.offsetHeight, innerHeight) + 'px';
    });
    $('#mtxb').addEventListener('mouseleave', () => tip.style.display = 'none');
    $('#mtxb').addEventListener('click', e => {
      const cv = e.target.closest('canvas'); if (!cv) return;
      const { placement, channel } = matrixReadingAt(cv, e.clientX, CW);
      tip.style.display = 'none';
      openViewer(cv.dataset.id, placement + 1, { wave: channel, trigger: document.getElementById(`matrix-${cv.dataset.id}`) });
    });
  });
  return `<div class="bar">${classChips(f.cls, 'mcls')}
    <select data-act="msess">${sessOpts(f.sess)}</select>
    <select data-act="msort"><option value="id" ${f.sort === 'id' ? 'selected' : ''}>${msg("sortId")}</option><option value="sus" ${f.sort === 'sus' ? 'selected' : ''}>${msg("sortReview")}</option><option value="sig" ${f.sort === 'sig' ? 'selected' : ''}>${msg("sortSignalHigh")}</option><option value="sigA" ${f.sort === 'sigA' ? 'selected' : ''}>${msg("sortSignalLow")}</option><option value="cv" ${f.sort === 'cv' ? 'selected' : ''}>${msg("sortVariationShort")}</option></select>
    <select data-act="mscale"><option value="obj" ${f.scale === 'obj' ? 'selected' : ''}>${msg("perObjectScale")}</option><option value="global" ${f.scale === 'global' ? 'selected' : ''}>${msg("sharedScale")}</option></select>
    <input type="search" placeholder="${msg("searchId")}" aria-label="${msg("searchLabel")}" value="${escapeAttr(f.q)}" data-act="mq" style="width:130px">
    <span class="mute small">${msg("matrixResult", L.length)} <b>${ITH[S.illum]} · ${S.exp} · ${NTH[S.norm]}</b></span></div>
  <div class="hint" id="matrix-hint" style="margin-bottom:10px">${msg("matrixHint")} ${msg("matrixScrollHint")}</div>
  <div class="matrix-scroll" role="region" tabindex="0" aria-label="${msg("readingsMatrix")}" aria-describedby="matrix-hint" data-filter="${escapeAttr(JSON.stringify([f.cls, f.sess, f.sort, f.q]))}"><table class="mtx"><thead><tr><th scope="col" class="id" style="width:100px">${msg("object")}</th><th scope="col" style="width:108px">${msg("photo")}</th><th scope="col"><div class="pcols">${Array.from({ length: 10 }, (_, i) => `<span style="width:${CW}px">P${String(i + 1).padStart(2, '0')}</span>`).join('')}</div></th></tr></thead><tbody id="mtxb">${rows}</tbody></table></div>`;
}

/* =====================================================================
   4) หน้าดูวัตถุ (modal)
   ===================================================================== */
let viewerOpener = null;
let viewerList = [];
function viewerHash() {
  const v = S.view;
  const params = new URLSearchParams({ obj: v.id });
  if (v.p) params.set('p', v.p);
  if (WL[v.wave] !== 460) params.set('nm', WL[v.wave]);
  params.set('curves', v.all ? 'all' : 'focus');
  params.set('light', S.illum); params.set('exp', S.exp); params.set('values', S.norm);
  if (S.log) params.set('log', '1');
  if (S.e2div) params.set('e2div', '1');
  return '#' + params;
}
function updateViewerHash() {
  if (S.view) history.replaceState(history.state, '', viewerHash());
}
async function openViewer(id, p, { route = false, all = !p, wave, trigger = document.activeElement } = {}) {
  const previous = S.view;
  const view = S.view = { id, p: p >= 1 && p <= 10 ? p : null, all, tab: previous?.tab || 'graph',
    wave: wave ?? previous?.wave ?? WL.indexOf(460), enhanced: previous?.enhanced ?? true, settings: previous?.settings ?? false, grid: previous?.grid ?? false, model: previous?.model ?? false };
  if (!previous) {
    viewerOpener = trigger;
    viewerList = S.tab === 'compare' && S.cmp.includes(id) ? S.cmp.slice() : S.list.includes(id) ? S.list.slice() : IDS.filter(i => O[i].cls === O[id].cls);
  }
  if (!route) {
    if (previous) updateViewerHash();
    else history.pushState({ objectViewer: true, returnTab: S.tab }, '', viewerHash());
  }
  $('#viewer').classList.add('on'); $('#viewer').scrollTop = 0;
  document.body.style.overflow = 'hidden';
  $$('header.top, #ctrl, #main').forEach(el => { el.inert = true; });
  $('#sheet').innerHTML = `<div class="vhead"><h2 id="viewer-title">${id}</h2><button class="btn2" data-act="vclose">${msg("close")}</button></div>${msg("loadingMarkup")}`;
  $('#sheet [data-act=vclose]').focus({ preventScroll: true });
  try {
    await ensure([O[id].cls]);
    if (S.view === view) { renderViewer(); $('#viewer [data-act=vclose]').focus({ preventScroll: true }); }
  } catch (err) {
    if (S.view === view) $('#sheet .loading').textContent = msg("viewerLoadError");
    console.error(err);
  }
}
function hideViewer() {
  if (!S.view) return;
  if ($('#photo-dialog').open) $('#photo-dialog').close();
  S.view = null; $('#viewer').classList.remove('on'); document.body.style.overflow = '';
  $$('header.top, #ctrl, #main').forEach(el => { el.inert = false; });
  const opener = viewerOpener?.isConnected ? viewerOpener : viewerOpener?.matches('.matrix-object') ? document.getElementById(viewerOpener.id) : null;
  opener?.focus({ preventScroll: true });
  viewerOpener = null;
}
function closeViewer() {
  if (history.state?.objectViewer) { history.back(); return; }
  hideViewer();
  history.replaceState(null, '', '#' + S.tab);
}
function stepViewer(d) {
  if (!S.view || viewerList.length < 2) return;
  const i = viewerList.indexOf(S.view.id);
  openViewer(viewerList[(i + d + viewerList.length) % viewerList.length], S.view.p, { all: S.view.all });
}
function pickPlacement(n) {
  if (!S.view) return;
  S.view.p = n || null;
  updateViewerHash(); renderViewer();
}
async function copyObjectLink() {
  const view = S.view;
  if (!view) return;
  const url = new URL(viewerHash(), location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    if (S.view === view && $('#copy-status')) $('#copy-status').textContent = msg("linkCopied");
  } catch {
    prompt(`${msg("manualCopy")}${location.protocol === 'file:' ? '\n' + msg("localLink") : ''}`, url);
  }
}
function setPhotoMode(enhanced) {
  if (!S.view) return;
  S.view.enhanced = enhanced;
  $$('.viewer-photo').forEach(el => el.classList.toggle('enhanced', enhanced));
  $$('[data-act=photoMode]').forEach(el => { el.value = enhanced ? 'enhanced' : 'asCaptured'; });
}
function photoModePicker(enhanced) {
  return `<select data-act="photoMode" aria-label="${msg("objectPhoto")}">
    <option value="enhanced" ${enhanced ? 'selected' : ''}>${msg("photoEnhanced")}</option>
    <option value="asCaptured" ${!enhanced ? 'selected' : ''}>${msg("photoAsCaptured")}</option></select>`;
}
function zoomPhoto() {
  if (!S.view) return;
  const o = O[S.view.id], dlg = $('#photo-dialog');
  if (!o.has_real || dlg.open) return;
  dlg.innerHTML = `<div class="zoom-head"><h2 id="photo-dialog-title">${o.id} · ${msg("objectPhoto")}</h2>${photoModePicker(S.view.enhanced)}<button class="btn2" data-act="closePhoto">${msg("close")}</button></div>${photo(o, { lazy: false, className: `viewer-photo ${S.view.enhanced ? 'enhanced' : ''}` })}`;
  dlg.showModal();
}
function placementMap(rows, view, saturatedPlacements) {
  const magnitude = Math.max(1e-9, ...rows.flat().filter(Number.isFinite).map(Math.abs));
  const color = v => !Number.isFinite(v) ? '#f3f6f8' : v < 0
    ? `rgba(184,91,27,${.14 + .72 * Math.sqrt(-v / magnitude)})`
    : `rgba(8,117,133,${.07 + .84 * Math.sqrt(v / magnitude)})`;
  return `<section class="card placement-map" aria-labelledby="placement-title">
    <h3 id="placement-title">${msg("viewerPlacementTitle")} <small>10 × 18</small></h3>
    ${view.p ? `<p class="map-value" role="status">${pName(view.p)} · ${WL[view.wave]} nm · <strong>${exactVal(rows[view.p - 1][view.wave])}</strong> ${unitLabel()}</p>` : ''}
    <p class="how">${msg("viewerPlacementHint")}${saturatedPlacements.size ? ` * ${msg("satDetail")}` : ''}</p>
    <div class="heat-grid" aria-label="${msg("viewerPlacementTitle")}"><span></span>${WL.map((w, i) => `<span class="heat-axis ${[0, 4, 8, 12, 17].includes(i) ? 'major' : ''}">${w}</span>`).join('')}
      ${rows.map((r, i) => `<button class="heat-p ${view.p === i + 1 ? 'on' : ''}" data-act="vp" data-p="${i + 1}" aria-pressed="${view.p === i + 1}">${pName(i + 1)}${saturatedPlacements.has(i) ? '<span class="heat-sat">*</span>' : ''}</button>` + r.map((value, j) => `<span class="heat-bin ${view.p === i + 1 ? 'heat-sel' : ''} ${view.p === i + 1 && view.wave === j ? 'heat-pin' : ''}" data-act="heatPick" data-p="${i + 1}" data-v="${j}" style="background:${color(value)}" title="${pName(i + 1)} · ${WL[j]} nm · ${exactVal(value)}"></span>`).join('')).join('')}
    </div>
  </section>`;
}
function conditionOverview(id) {
  const spark = row => {
    const lo = Math.min(0, ...row), range = Math.max(1e-9, Math.max(0, ...row) - lo);
    const points = row.map((v, i) => `${(2 + (WL[i] - WL[0]) / (WL.at(-1) - WL[0]) * 116).toFixed(1)},${(25 - (v - lo) / range * 22).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 120 28" aria-hidden="true" preserveAspectRatio="none"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  };
  return `<section class="card conditions-overview" aria-labelledby="conditions-title">
    <h3 id="conditions-title">${msg("viewerConditionTitle")} <small>5 × 2</small></h3>
    <p class="how">${msg("viewerConditionHint")}</p>
    <div class="condition-grid">${ILL.flatMap(il => EX.map(ex => {
      const chosen = il === S.illum && ex === S.exp;
      return `<button class="condition-preview ${chosen ? 'on' : ''}" data-act="viewerCondition" data-v="${il}_${ex}" aria-pressed="${chosen}"><span>${ITH[il]} <b>${ex}</b></span>${spark(meanVec(procAll(id, il, ex)))}</button>`;
    })).join('')}</div>
  </section>`;
}
function renderViewer() {
  if (!S.view || !window.SPEC?.[O[S.view.id].cls]) return;
  const v = S.view, { id, p } = v, o = O[id], rows = procAll(id, S.illum, S.exp), mu = meanVec(rows), sdv = sdVec(rows);
  const inC = S.cmp.includes(id), prob = o.probs, current = p == null ? mu : rows[p - 1];
  const sus = isWrong(o), low = isLow(o);
  const nn = (o.nn || []).slice(0, 6), label = p == null ? msg("meanLegend") : pName(p);
  const focusNode = document.activeElement;
  const viewerFocus = $('#sheet').contains(focusNode) ? { ...focusNode.dataset } : null;
  const series = v.all ? rows.flatMap((r, i) => i + 1 === p ? [] : [{ name: pName(i + 1), color: p ? '#7b9aa4' : placeColor(i + 1), y: r, w: 1.4, op: p ? .34 : .56 }]) : [];
  series.push({ name: msg("meanLegend"), color: '#174a5c', y: mu, w: 2.6, dash: p ? '4 3' : '' });
  if (p) series.push({ name: label, color: '#9e3e19', y: current, w: 2.9, dot: 2.1 });
  const band = { lo: mu.map((m, i) => m - sdv[i]), hi: mu.map((m, i) => m + sdv[i]), color: '#0891b2', op: .13 };
  const bands = !p && !v.all && !S.log ? [band] : [];
  const domain = S.log ? rows.flat() : [...rows.flat(), ...band.lo, ...band.hi];
  const hmax = Math.max(...rows.map(r => Math.max(...r)), 1e-9);
  const cell = v => { const t = Math.sqrt(Math.max(v, 0) / hmax); return `background:rgba(37,99,235,${(t * .75).toFixed(3)});color:${t > .55 ? '#fff' : '#0f172a'}`; };
  const nf = exactVal;
  const cv = mu.map((m, i) => m > 0 ? sdv[i] / m : null);
  const heat = `<div class="scroll"><table class="t hm"><thead><tr><th>${msg("placement")}</th>${WL.map(w => `<th style="border-bottom:3px solid ${wlColor(w)}">${w}</th>`).join('')}</tr></thead><tbody>
    ${rows.map((r, i) => `<tr class="${p === i + 1 ? 'sel' : ''}"><th scope="row">${pName(i + 1)}</th>${r.map(v => `<td style="${cell(v)}">${nf(v)}</td>`).join('')}</tr>`).join('')}
    <tr style="font-weight:600"><td>${msg("mean")}</td>${mu.map(v => `<td>${nf(v)}</td>`).join('')}</tr>
    <tr><td>SD</td>${sdv.map(v => `<td>${nf(v)}</td>`).join('')}</tr>
    <tr><td title="${msg("cvTip")}">CV</td>${cv.map(v => `<td style="${v != null && v > 1 ? 'color:#b91c1c' : ''}">${v == null ? '–' : (v * 100).toFixed(0) + '%'}</td>`).join('')}</tr></tbody></table></div>`;
  const pos = viewerList.indexOf(id) + 1;
  const saturatedPlacements = new Set((window.SAT?.[id] || []).filter(([, shot]) => shot === shotIdx(S.illum, S.exp)).map(([placement]) => placement));
  const saturated = saturatedPlacements.size && (!p || saturatedPlacements.has(p - 1));
  $('#sheet').innerHTML = `
  <div class="vhead"><div class="viewer-id"><h2 id="viewer-title">${id} ${badge(o.cls)}</h2><div class="mute small">${sessLabel(o.session)}${pos ? ` · ${pos}/${viewerList.length}` : ''}</div></div>
    <div class="viewer-actions">${languagePicker()}
    <button class="btn2" data-act="copyLink" title="${location.protocol === 'file:' ? msg("localLink") : msg("copyLink")}">${msg("copyLink")}</button>
    <button class="btn2 ${inC ? 'pri' : ''}" data-act="cmp" data-id="${id}" aria-pressed="${inC}" title="${msg("compareButtonTip")}">${inC ? msg("selectedShort") : msg("compareShort")}</button>
    <button class="btn2" data-act="vclose">${msg("close")}</button></div></div>
  <div class="vbody">
    <span class="copy-status" id="copy-status" role="status"></span>
    <div class="vtop">
      <div class="viewer-column">
      <section class="card photo-panel"><div class="photo-content">
        ${o.has_real ? `<button class="photo-frame" data-act="zoomPhoto" aria-label="${msg("enlargePhoto")}">${photo(o, { lazy: false, className: `viewer-photo ${v.enhanced ? 'enhanced' : ''}` })}</button>` : photo(o)}
        <div class="photo-info"><h3>${msg("compactPhotoHint")}</h3>${M.redacted_photos?.includes(id) ? `<p class="how">${msg("redactedPhoto")}</p>` : ''}<div class="photo-tools">${o.has_real ? `${photoModePicker(v.enhanced)} <button class="btn2" data-act="zoomPhoto">${msg("enlargePhoto")}</button>` : ''}</div>
        ${viewerList.length > 1 ? `<div class="photo-pager"><button class="btn2" data-act="vstep" data-v="-1" title="${msg("previous")}" aria-label="${msg("previous")}">←</button><button class="btn2" data-act="vstep" data-v="1" title="${msg("next")}" aria-label="${msg("next")}">→</button></div>` : ''}</div>
        </div>
      </section>
      ${v.tab === 'graph' ? placementMap(rows, v, saturatedPlacements) : ''}
      </div>
      <div class="viewer-column">
      <section class="card sensor-panel"><div class="section-heading"><h3>${msg("sensorTitle")}</h3><div class="chips" aria-label="${msg("sensorTitle")}">${[['graph', 'viewerOverview'], ['table', 'viewerReadings']].map(([key, text]) => `<button class="chip ${v.tab === key ? 'on' : ''}" aria-pressed="${v.tab === key}" data-act="vtab" data-v="${key}">${msg(text)}</button>`).join('')}</div></div>
        <p class="condition" title="${unitLabel()}">${conditions()} <span>· ${unitLabel()}${S.log && v.tab === 'graph' ? ' · ' + msg("logScale") : ''}</span></p>
        <div class="ptabs" aria-label="${msg("placement")}">${Array.from({ length: 11 }, (_, i) => `<button class="chip ${(p || 0) === i ? 'on' : ''}" aria-pressed="${(p || 0) === i}" ${i ? `aria-label="${msg("placementLong", i)} (${pName(i)})" style="--curve-color:${p === i ? '#9e3e19' : p || !v.all ? '#a9bcc2' : placeColor(i)}"` : ''} data-act="vp" data-p="${i}">${i ? pName(i) : msg("meanPlacement")}</button>`).join('')}</div>
        ${saturated ? `<p class="saturation-note">${msg("satDetail")}</p>` : ''}
        ${v.tab === 'graph' ? `<div class="spectra-key"><label class="curves-toggle"><input type="checkbox" data-act="vAll" ${v.all ? 'checked' : ''}> ${msg("showPlacementLines")}</label><span>${p ? msg("selectedLineLegend", label) : v.all ? msg("overviewLineLegend") : msg("meanLegend")}</span></div>
          ${chartBox('viewer-chart', 228)}
          <div class="wavelength-readout"><label>${msg("wavelength")} <select data-act="vWave">${WL.map((w, i) => `<option value="${i}" ${i === v.wave ? 'selected' : ''}>${w} nm</option>`).join('')}</select></label><div role="status"><span>${label}</span> <strong>${nf(current[v.wave])}</strong> <span>${unitLabel()}</span></div></div>
          <p class="how chart-note">${S.log ? msg("logPlotHint") : !p && !v.all ? msg("viewerBandNote") : msg("chartScaleHint")}</p>` : `
          <table class="t reading-table"><thead><tr><th scope="col">${msg("wavelength")} (nm)</th><th scope="col">${label} · ${unitLabel()}</th></tr></thead><tbody>${WL.map((w, i) => `<tr><th scope="row">${w}</th><td>${nf(current[i])}</td></tr>`).join('')}</tbody></table>
          <details class="disclosure" data-panel="grid" ${v.grid ? 'open' : ''}><summary>${msg("viewerTable")}</summary>${heat}</details>`}
        ${Guide.help()}
        ${measurementSettings('viewer-settings', v.settings)}
      </section>
      ${v.tab === 'graph' ? conditionOverview(id) : ''}
      </div>
    </div>
    <details class="card disclosure model-detail" data-panel="model" ${v.model ? 'open' : ''}><summary>${msg("predictionTitle")}</summary>
      ${prob ? CL.map((c, i) => `<div class="prob"><span class="n">${CTH[c]}</span><span class="b"><i style="width:${prob[i] * 100}%;background:${CC[c]}"></i></span><span class="mono">${(prob[i] * 100).toFixed(0)}%</span></div>`).join('') : msg("noAnalysisMarkup")}
      ${low || sus ? `<p class="how">${sus ? msg("reviewDetail", CTH[o.pred], CTH[o.cls], (o.p_true * 100).toFixed(0)) : msg("lowDetail", CTH[o.cls], (o.p_true * 100).toFixed(0))}</p>` : ''}
      ${o.sat ? `<p class="how"><span class="flag">${msg("saturatedShots", o.sat)}</span> ${msg("satDetail")}</p>` : ''}
      ${nn.length ? `<h3>${msg("similarObjects")}</h3><div class="cards" style="--cw:160px">${nn.map(n => objCard(O[n])).join('')}</div>` : ''}
    </details>
  </div>`;
  if (v.tab === 'graph') lineChart($('#viewer-chart'), { series, bands, domain, h: 228, channel: v.wave, logy: S.log, tipFmt: nf, onPick: i => { v.wave = i; updateViewerHash(); renderViewer(); } });
  if (viewerFocus?.act) {
    $$('#sheet [data-act]').find(el => el.dataset.act === viewerFocus.act && el.dataset.v === viewerFocus.v && el.dataset.p === viewerFocus.p && el.dataset.id === viewerFocus.id)?.focus({ preventScroll: true });
  }
}

/* =====================================================================
   5) เปรียบเทียบ
   ===================================================================== */
function saveCmp() {
  try { localStorage.setItem('cmp', JSON.stringify(S.cmp)); } catch { /* Still usable in this page. */ }
}
function toggleCmp(id) {
  const i = S.cmp.indexOf(id);
  if (i >= 0) S.cmp.splice(i, 1); else { if (S.cmp.length >= 8) { alert(msg("cmpLimit")); return; } S.cmp.push(id); }
  saveCmp(); renderTabs();
  $$(`[data-act=cmp][data-id=${id}]`).forEach(b => {
    if (!b.hasAttribute('aria-pressed')) return;
    const on = S.cmp.includes(id), viewer = b.closest('.vhead');
    b.setAttribute('aria-pressed', String(on)); b.classList.toggle(viewer ? 'pri' : 'on', on);
    b.textContent = msg(on ? 'selectedShort' : 'compareShort');
  });
  if ($('#gallery-selection')) $('#gallery-selection').outerHTML = cmpTray();
  if (S.tab === 'compare') render();
}
const pickCompareWavelength = i => { S.cmpWave = i; return render(); };
function compareReadout(points) {
  return `<div class="wavelength-readout comparison-readout"><label>${msg("wavelength")} <select data-act="cmpWave">${WL.map((w, i) => `<option value="${i}" ${i === S.cmpWave ? 'selected' : ''}>${w} nm</option>`).join('')}</select></label>
    <ul aria-live="polite">${points.map(([name, color, value]) => `<li><i style="background:${color}" aria-hidden="true"></i>${name} <strong>${exactVal(value)}</strong></li>`).join('')}<li class="mute">${unitLabel()}</li></ul></div>`;
}
async function rCompare(post) {
  const bar = `<section class="page-intro"><h1>${msg("compare")}</h1><p>${msg("compareIntro")}</p>
    <div class="bar"><div class="chips" aria-label="${msg("compare")}">${[['basket', 'compareObjects'], ['class', 'compareByClass']].map(([key, label]) => `<button class="chip ${S.cmpMode === key ? 'on' : ''}" aria-pressed="${S.cmpMode === key}" data-act="cmode" data-v="${key}">${msg(label)}</button>`).join('')}</div>
    ${S.cmpMode === 'basket' ? `<input type="text" list="idl" aria-label="${msg("addById")}" placeholder="${msg("addById")}" data-act="cmpadd" style="width:215px"><datalist id="idl">${IDS.map(i => `<option value="${i}">`).join('')}</datalist>
    ${S.cmp.length ? `<button class="btn2 text-btn" data-act="cmpclear">${msg("clearComparison")}</button>` : ''}` : `<select aria-label="${msg("bandIqr")}" data-act="band">${[['iqr', msg("bandIqr")], ['sd', msg("bandSD")], ['p1090', msg("bandP1090")], ['none', msg("bandNone")]].map(([k, v]) => `<option value="${k}" ${S.ana.band === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`}</div></section>`;
  if (S.cmpMode === 'class') {
    const idm = newId();
    if (!A.class_stats) return bar + `<div class="card empty">${msg("noAnalysisMarkup")}</div>`;
    const variant = ({ raw: 'cal', dark: 'dark', area: 'dark_area' }[S.norm]);
    const scale = S.e2div && S.exp === 'E2' && S.norm !== 'area' ? 1 / 8 : 1;
    const values = CL.map(c => [CTH[c], CC[c], A.class_stats[variant][keyOf()][c].mean[S.cmpWave] * scale]);
    post.push(() => classChart($('#' + idm), keyOf(), 290, undefined, { channel: S.cmpWave, onPick: pickCompareWavelength }));
    return bar + `<div class="card"><h3>${msg("classComparisonTitle", ITH[S.illum], S.exp, NTH[S.norm])}</h3><p class="how">${msg("classComparisonHint")} · ${unitLabel()}</p>
      <div class="legend">${CL.map(c => `<span><i style="background:${CC[c]}"></i>${CTH[c]}</span>`).join('')}</div>${chartBox(idm, 290)}${compareReadout(values)}${S.log ? `<p class="how chart-note">${msg("logPlotHint")} ${msg("logBandNote")}</p>` : ''}${measurementSettings('compare-settings', S.cmpSettings)}</div>`;
  }
  if (!S.cmp.length) return bar + `<div class="card empty"><p>${msg("compareNeedMore")}</p><div class="empty-actions"><button class="btn2 pri" data-act="tab" data-v="gallery">${msg("browseToCompare")}</button><button class="btn2" data-act="cmprand">${msg("randomExamples")}</button></div></div>`;
  await ensure([...new Set(S.cmp.map(i => O[i].cls))]);
  const P = S.cmpP, idm = newId(), colOf = i => PAL[S.cmp.indexOf(i) % PAL.length];
  const pSel = `<select data-act="cmpP" aria-label="${msg("placement")}"><option value="mean" ${P === 'mean' ? 'selected' : ''}>${msg("meanOption")}</option>${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}" ${String(P) === String(i + 1) ? 'selected' : ''}>${msg("placementOption", String(i + 1).padStart(2, '0'))}</option>`).join('')}</select>
    <label class="small"><input type="checkbox" data-act="cmpAll" ${S.cmpAll ? 'checked' : ''}> ${msg("showIndividual")}</label>`;
  const vecOf = (id, il, ex) => { const rr = procAll(id, il, ex); return P === 'mean' ? { v: meanVec(rr), s: sdVec(rr), all: rr } : { v: rr[P - 1], s: null, all: rr }; };
  const seriesFor = (il, ex) => {
    const ser = [], bands = [];
    S.cmp.forEach(id => {
      const d = vecOf(id, il, ex);
      if (S.cmpAll) d.all.forEach(r => ser.push({ color: colOf(id), y: r, w: 1, op: .18 }));
      const dash = ['', '8 4', '3 3', '10 4 2 4'][S.cmp.indexOf(id) % 4];
      ser.push({ name: `${id} ${CTH[O[id].cls]}`, color: colOf(id), y: d.v, w: 2.6, dot: 2, dash });
      if (d.s) bands.push({ lo: d.v.map((m, i) => m - d.s[i]), hi: d.v.map((m, i) => m + d.s[i]), color: colOf(id), op: .08 });
    });
    return { ser, bands };
  };
  post.push(() => {
    const m = seriesFor(S.illum, S.exp);
    lineChart($('#' + idm), { series: m.ser, bands: m.bands, h: 290, logy: S.log, tipFmt: exactVal, channel: S.cmpWave, onPick: pickCompareWavelength });
    // แถว placement
    const CW = 76; let gmax = 1;
    S.cmp.forEach(id => procAll(id, S.illum, S.exp).forEach(r => gmax = Math.max(gmax, Math.max(...r))));
    $$('#cmpRows canvas').forEach(cv => drawRow(cv, cv.dataset.id, { cw: CW, h: 60, scale: 'global', gmax }));
    $('#cmpRows').addEventListener('click', e => { const cv = e.target.closest('canvas'); if (!cv) return; const r = cv.getBoundingClientRect(); S.list = S.cmp.slice(); openViewer(cv.dataset.id, Math.min(9, Math.floor((e.clientX - r.left) / CW)) + 1); });
  });
  const cmpValues = S.cmp.map(id => vecOf(id, S.illum, S.exp).v);
  const pinValues = S.cmp.map((id, i) => [id, colOf(id), cmpValues[i][S.cmpWave]]);
  const tblRows = WL.map((w, i) => `<tr><th scope="row">${w}</th>${cmpValues.map(values => `<td>${exactVal(values[i])}</td>`).join('')}</tr>`).join('');
  return bar + `<div class="compare-selection-heading"><span>${msg("comparisonCount", S.cmp.length)}</span><button class="btn2 text-btn" data-act="tab" data-v="gallery">${msg("browseToCompare")} →</button></div>
  ${S.cmp.length === 1 ? `<p class="hint">${msg("compareNeedMore")}</p>` : ''}
  <div class="cmp-cards">${S.cmp.map(id => `<article class="oc ${O[id].cls}" style="border-top-color:${colOf(id)};border-top-width:4px"><button class="im" data-act="open" data-id="${id}" aria-label="${msg("openObject", id, CTH[O[id].cls])}">${photo(O[id])}</button><div class="meta"><div><b>${id}</b> ${badge(O[id].cls)}</div><button class="btn" data-act="cmp" data-id="${id}" aria-label="${msg("removeComparison", id)}">✕</button></div></article>`).join('')}</div>
  <div class="card compare-chart"><h3>${msg("sensorTitle")}</h3><p class="condition">${conditions()} · ${unitLabel()}${S.log ? ' · ' + msg("logScale") : ''}</p><div class="bar">${pSel}</div>
    <div class="legend">${S.cmp.map(id => `<span><i style="background:${colOf(id)}"></i>${id} · ${CTH[O[id].cls]}</span>`).join('')}</div>${chartBox(idm, 290)}${compareReadout(pinValues)}${S.log ? `<p class="how chart-note">${msg("logPlotHint")} ${msg("logBandNote")}</p>` : ''}${measurementSettings('compare-settings', S.cmpSettings)}</div>
  <details class="card disclosure compare-detail"><summary>${msg("compareTableTitle", P === 'mean' ? msg("meanReadings") : pName(P))} · ${unitLabel()}</summary><div class="scroll"><table class="t reading-table"><thead><tr><th>${msg("wavelength")} (nm)</th>${S.cmp.map(id => `<th>${id}</th>`).join('')}</tr></thead><tbody>${tblRows}</tbody></table></div></details>
  <details class="card disclosure compare-detail"><summary>${msg("placementComparisonTitle")}</summary><p class="how">${msg("placementComparisonHint")}</p>
    <div class="scroll"><div class="pcols" style="margin-left:100px">${Array.from({ length: 10 }, (_, i) => `<span style="width:76px">${pName(i + 1)}</span>`).join('')}</div>
    <div id="cmpRows">${S.cmp.map(id => `<div class="compare-mini-row"><div><b>${id}</b><br>${badge(O[id].cls)}</div><canvas data-id="${id}"></canvas></div>`).join('')}</div></div></details>`;
}

/* =====================================================================
   6) วิเคราะห์
   ===================================================================== */
function cmHTML(m, title) {
  return `<table class="t cm"><thead><tr><th>${msg("confusionAxes")}</th>${CL.map(c => `<th style="text-align:center">${CTH[c]}</th>`).join('')}<th>${msg("recall")}</th></tr></thead><tbody>${m.map((r, i) => { const t = sum(r); return `<tr><td>${badge(CL[i])}</td>${r.map((v, j) => { const f = v / t; return `<td class="c" style="background:${i === j ? `rgba(22,163,74,${.12 + f * .75})` : `rgba(220,38,38,${Math.min(.8, f * 2.2)})`};color:${f > .5 ? '#fff' : '#0f172a'}"><b>${v}</b><br><span class="small">${pct(f, 0)}</span></td>`; }).join('')}<td><b>${pct(r[i] / t, 0)}</b></td></tr>`; }).join('')}</tbody></table>`;
}
function heatHTML(data, rowLabels, fmt, color) {
  const mx = Math.max(...data.flat());
  return `<div class="scroll"><table class="t hm"><thead><tr><th></th>${WL.map(w => `<th style="border-bottom:3px solid ${wlColor(w)}">${w}</th>`).join('')}</tr></thead><tbody>${data.map((r, i) => `<tr><td><b>${rowLabels[i]}</b></td>${r.map((v, j) => { const t = v / mx; return `<td title="${rowLabels[i]} ${WL[j]}nm: ${fmt(v)}" style="background:rgba(${color},${(Math.pow(t, .8) * .85).toFixed(3)});color:${t > .55 ? '#fff' : '#0f172a'}">${fmt(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function featBars(host) {
  const f = A.featsets, W = Math.max(host.clientWidth, 400), rowH = 38, m = { l: 190, r: 50, t: 6, b: 26 }, H = m.t + m.b + f.length * rowH;
  const fx = v => m.l + v * (W - m.l - m.r);
  let s = `<svg width="${W}" height="${H}">`;
  [0, .25, .5, .75, 1].forEach(v => s += `<line x1="${fx(v)}" x2="${fx(v)}" y1="${m.t}" y2="${H - m.b}" stroke="${v === .25 ? '#ef4444' : '#e8edf3'}" ${v === .25 ? 'stroke-dasharray="4 3"' : ''}/><text x="${fx(v)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="${v === .25 ? '#ef4444' : '#64748b'}">${v === .25 ? msg("randomBaseline") : Math.round(v * 100) + '%'}</text>`);
  f.forEach((r, i) => {
    const y = m.t + i * rowH, col = r.tag === 'probe' ? '#ef4444' : r.tag === 'main' ? '#2563eb' : '#64748b';
    s += `<text x="${m.l - 8}" y="${y + 17}" text-anchor="end" font-size="12" fill="#1b2430" ${r.tag === 'main' ? 'font-weight="700"' : ''}>${i18n.featureName(r.name)}</text>
      <rect x="${m.l}" y="${y + 4}" width="${r.rf_acc * (W - m.l - m.r)}" height="12" rx="3" fill="${col}"><title>Random Forest ${pct(r.rf_acc)}</title></rect><text x="${fx(r.rf_acc) + 4}" y="${y + 14}" font-size="11" fill="#334155">RF ${pct(r.rf_acc, 1)}</text>
      <rect x="${m.l}" y="${y + 19}" width="${r.lr_acc * (W - m.l - m.r)}" height="9" rx="3" fill="${col}" opacity=".45"><title>Logistic Regression ${pct(r.lr_acc)}</title></rect><text x="${fx(r.lr_acc) + 4}" y="${y + 27}" font-size="10.5" fill="#64748b">LR ${pct(r.lr_acc, 1)}</text>`;
  });
  host.innerHTML = s + '</svg>';
}
function boxPlot(host) {
  const ills = ['UV', 'W', 'IR', 'ALL'], W = Math.max(host.clientWidth, 400), H = 280, m = { l: 46, r: 10, t: 10, b: 30 };
  const mx = Math.max(...CL.flatMap(c => ills.map(i => A.cv_box[c][i][4]))) * 1.08, fy = v => m.t + (1 - v / mx) * (H - m.t - m.b);
  const gw = (W - m.l - m.r) / ills.length, bw = gw / 6;
  let s = `<svg width="${W}" height="${H}">`;
  niceTicks(0, mx, 5).forEach(t => s += `<line x1="${m.l}" x2="${W - m.r}" y1="${fy(t)}" y2="${fy(t)}" stroke="#e8edf3"/><text x="${m.l - 5}" y="${fy(t) + 4}" text-anchor="end" font-size="11" fill="#64748b">${Math.round(t * 100)}%</text>`);
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${fy(1)}" y2="${fy(1)}" stroke="#ef4444" stroke-dasharray="4 3"/><text x="${W - m.r - 2}" y="${fy(1) - 4}" text-anchor="end" font-size="10.5" fill="#ef4444">${msg("sdReference")}</text>`;
  ills.forEach((il, gi) => {
    s += `<text x="${m.l + gw * (gi + .5)}" y="${H - 10}" text-anchor="middle" font-size="12" fill="#334155">${ITH[il]}</text>`;
    CL.forEach((c, ci) => {
      const b = A.cv_box[c][il], x = m.l + gw * gi + gw / 2 + (ci - 1.5) * bw * 1.25;
      s += `<line x1="${x}" x2="${x}" y1="${fy(b[0])}" y2="${fy(b[4])}" stroke="${CC[c]}" stroke-width="1.5"/><rect x="${x - bw / 2}" y="${fy(b[3])}" width="${bw}" height="${fy(b[1]) - fy(b[3])}" fill="${CC[c]}" opacity=".35" stroke="${CC[c]}"><title>${msg("cvTooltip", CTH[c], il, pct(b[2], 0), pct(b[1], 0), pct(b[3], 0))}</title></rect><line x1="${x - bw / 2}" x2="${x + bw / 2}" y1="${fy(b[2])}" y2="${fy(b[2])}" stroke="${CC[c]}" stroke-width="3"/>`;
    });
  });
  host.innerHTML = s + '</svg>';
}

/* scatter */
function scatter(host, h) {
  const E = A.embed, a = S.ana, lvl = a.lvl, key = a.emb;
  let pts = [];
  if (lvl === 'object') { const e = E.object; pts = e.obj.map((id, i) => ({ id, x: e[key][i][0], y: e[key][i][1], p: null, ok: O[id].pred === O[id].cls })); }
  else { const e = E.placement; pts = e.obj.map((id, i) => ({ id, x: e[key][i][0], y: e[key][i][1], p: e.p[i], ok: !!e.ok[i] })); }
  const sess = [...new Set(M.objects.map(o => o.session))].sort(), SP = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#46f0f0', '#f032e6', '#9a6324', '#800000', '#808000', '#000075', '#808080', '#008080'];
  const colOf = p => a.color === 'class' ? CC[O[p.id].cls] : a.color === 'session' ? SP[sess.indexOf(O[p.id].session) % SP.length] : (p.ok ? '#16a34a' : '#dc2626');
  const W = Math.max(host.clientWidth, 300), H = h, pad = 26;
  host.innerHTML = `<canvas></canvas><div class="tip" style="z-index:5"></div>`; host.classList.add('chart');
  const cv = host.querySelector('canvas'), tip = host.querySelector('.tip'), dpr = window.devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.style.cursor = 'pointer';
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const px = v => pad + (v - x0) / (x1 - x0) * (W - 2 * pad), py = v => H - pad - (v - y0) / (y1 - y0) * (H - 2 * pad);
  let hov = null;
  const vis = pts.filter(p => a.color !== 'class' || !a.hide[O[p.id].cls]);
  function draw() {
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.strokeStyle = '#e2e8f0'; g.strokeRect(pad, pad, W - 2 * pad, H - 2 * pad);
    const r = lvl === 'object' ? 4.2 : 2.4;
    const hid = a.hide; const draws = pts.filter(p => !hid[O[p.id].cls]);
    g.globalAlpha = lvl === 'object' ? .85 : .55;
    draws.forEach(p => { g.fillStyle = colOf(p); g.beginPath(); g.arc(px(p.x), py(p.y), r, 0, 7); g.fill(); if (lvl === 'object' && a.color === 'class' && !p.ok) { g.strokeStyle = '#000'; g.lineWidth = 1.2; g.stroke(); } });
    g.globalAlpha = 1;
    if (hov) { g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(px(hov.x), py(hov.y), r + 3, 0, 7); g.stroke(); }
    g.fillStyle = '#64748b'; g.font = '11px sans-serif';
    const lab = key === 'pca' ? (lvl === 'object' ? E.opca_var : E.pca_var) : null;
    g.fillText(key === 'pca' ? `PC1 (${lab[0]}%)  →` : 't-SNE 1 →', pad, H - 8);
    g.save(); g.translate(12, H - pad); g.rotate(-Math.PI / 2); g.fillText(key === 'pca' ? `PC2 (${lab[1]}%)  →` : 't-SNE 2 →', 0, 0); g.restore();
  }
  const near = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bd = 12 * 12; vis.forEach(p => { if (a.hide[O[p.id].cls]) return; const d = (px(p.x) - x) ** 2 + (py(p.y) - y) ** 2; if (d < bd) { bd = d; b = p; } }); return b; };
  cv.addEventListener('mousemove', e => {
    hov = near(e); draw();
    if (hov) { const o = O[hov.id]; tip.innerHTML = `<img src="img/real/${hov.id}.jpg" style="filter:brightness(1.7)"><b>${hov.id}</b>${hov.p ? ' · P' + String(hov.p).padStart(2, '0') : ''} ${CTH[o.cls]}<br><span style="opacity:.7">${msg("predictedTooltip", CTH[o.pred], sessLabel(o.session))}</span>`; tip.style.display = 'block'; const r = cv.getBoundingClientRect(); tip.style.left = Math.min(e.clientX - r.left + 14, W - 180) + 'px'; tip.style.top = Math.min(e.clientY - r.top + 14, H - 170) + 'px'; } else tip.style.display = 'none';
  });
  cv.addEventListener('mouseleave', () => { hov = null; tip.style.display = 'none'; draw(); });
  cv.addEventListener('click', e => { const p = near(e); if (p) { S.list = [...new Set(vis.map(q => q.id))]; openViewer(p.id, p.p); } });
  draw();
}
const scatterLegend = () => {
  const a = S.ana;
  if (a.color === 'class') return `<div class="legend">${CL.map(c => `<span class="${a.hide[c] ? 'off' : ''}" data-act="hide" data-v="${c}"><i style="background:${CC[c]}"></i>${CTH[c]}</span>`).join('')}<span class="mute">${msg("scatterClassLegend")}</span></div>`;
  if (a.color === 'correct') return `<div class="legend"><span><i style="background:#16a34a"></i>${msg("correct")}</span><span><i style="background:#dc2626"></i>${msg("incorrect")}</span></div>`;
  return `<div class="legend mute">${msg("scatterSessionLegend")}</div>`;
};

async function rAnalysis(post) {
  if (!A.featsets) return `<div class="card empty">${msg("analysisUnavailable")} <span class="mono">python dashboard/build_dashboard.py</span></div>`;
  const a = S.ana, ids = { cls: newId(), emb: newId(), feat: newId(), k: newId(), box: newId() };
  const sus = M.objects.filter(o => o.p_true != null).sort((x, y) => x.p_true - y.p_true).slice(0, 24);
  post.push(() => {
    classChart($('#' + ids.cls), keyOf(), 320);
    scatter($('#' + ids.emb), 480);
    featBars($('#' + ids.feat)); accK($('#' + ids.k)); boxPlot($('#' + ids.box));
  });
  const lk = A.leak || {};
  const imp = heatHTML(A.importance_rf, ['UV', 'W', 'IR', 'ALL'], v => v.toFixed(1), '37,99,235');
  const anova = heatHTML(A.anova_f, ILL, v => fmtNum(v), '217,119,6');
  const stat = (t, v, s) => `<div class="card kpi"><div class="v">${v}</div><div class="l">${t}</div><div class="s mute">${s || ''}</div></div>`;
  return `
  <div class="sec"><h2>${msg("analysisSpectraTitle")}</h2></div>
  <div class="card"><h3>${msg("analysisSpectraSubtitle", ITH[S.illum], S.exp, NTH[S.norm])}</h3><p class="how">${msg("analysisSpectraHint")} <select data-act="band">${[['iqr', msg("bandIqr")], ['sd', msg("bandSD")], ['p1090', msg("bandP1090")], ['none', msg("bandNone")]].map(([k, v]) => `<option value="${k}" ${a.band === k ? 'selected' : ''}>${v}</option>`).join('')}</select></p>
    <div class="legend">${CL.map(c => `<span><i style="background:${CC[c]}"></i>${CTH[c]}</span>`).join('')}</div>${chartBox(ids.cls, 320)}</div>

  <div class="sec"><h2>${msg("analysisMapTitle")}</h2></div>
  <div class="card"><div class="bar"><div class="chips"><span class="chip ${a.lvl === 'object' ? 'on' : ''}" data-act="elvl" data-v="object">${msg("objectPoints", A.embed.object.obj.length.toLocaleString())}</span><span class="chip ${a.lvl === 'placement' ? 'on' : ''}" data-act="elvl" data-v="placement">${msg("placementPoints", A.embed.placement.obj.length.toLocaleString())}</span></div>
    <div class="chips"><span class="chip ${a.emb === 'tsne' ? 'on' : ''}" data-act="eemb" data-v="tsne">t-SNE</span><span class="chip ${a.emb === 'pca' ? 'on' : ''}" data-act="eemb" data-v="pca">PCA</span></div>
    <select data-act="ecol"><option value="class" ${a.color === 'class' ? 'selected' : ''}>${msg("colorByClass")}</option><option value="session" ${a.color === 'session' ? 'selected' : ''}>${msg("colorBySession")}</option><option value="correct" ${a.color === 'correct' ? 'selected' : ''}>${msg("colorByResult")}</option></select></div>
    <p class="how">${msg("scatterHint")}</p>
    ${scatterLegend()}${chartBox(ids.emb, 480)}</div>

  <div class="sec"><h2>${msg("analysisAccuracyTitle")}</h2></div>
  <div class="grid g2">
    <div class="card"><h3>${msg("featureComparisonTitle")}</h3><p class="how">${msg("featureComparisonHint")}</p>${chartBox(ids.feat, 360)}</div>
    <div class="card"><h3>${msg("analysisKTitle")}</h3><p class="how">${msg("analysisKHint")}</p>${chartBox(ids.k, 240)}</div>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h3>${msg("objectConfusion", pct(A.acc_object, 1))}</h3><p class="how">${msg("confusionHint")}</p>${cmHTML(A.confusion_object)}</div>
    <div class="card"><h3>${msg("placementConfusion", pct(A.acc_placement, 1))}</h3><p class="how">${msg("placementConfusionHint")}</p>${cmHTML(A.confusion_placement)}</div>
  </div>
  ${lk.within_session ? `<div class="grid g3" style="margin-top:14px">
    ${stat(msg("withinSession"), pct(lk.within_session.acc, 0), `${msg("withinSessionNote", lk.within_session.n_objects, sessLabel(lk.within_session.session))}`)}
    ${stat(msg("heldOutSession"), pct(lk.leave_session_out.acc, 0), msg("heldOutNote"))}
    ${stat(msg("offOnlyAccuracy"), pct(A.featsets[0].rf_acc, 0), msg("offOnlyNote"))}
  </div>` : ''}

  <div class="sec"><h2>${msg("importanceTitle")}</h2></div>
  <div class="grid g2">
    <div class="card"><h3>${msg("rfImportance")}</h3><p class="how">${msg("importanceHint")}</p>${imp}</div>
    <div class="card"><h3>${msg("anovaTitle")}</h3><p class="how">${msg("anovaHint")}</p>${anova}</div>
  </div>

  <div class="sec"><h2>${msg("analysisRepeatabilityTitle")}</h2></div>
  <div class="card"><h3>${msg("cvDescription")}</h3><p class="how">${msg("cvHint")}</p>
    <div class="legend">${CL.map(c => `<span><i style="background:${CC[c]}"></i>${CTH[c]}</span>`).join('')}</div>${chartBox(ids.box, 280)}</div>

  <div class="sec"><h2>${msg("analysisReviewTitle")}</h2><span class="mute small">${msg("analysisReviewHint", M.objects.filter(isWrong).length)}</span></div>
  <div class="cards" style="--cw:200px">${sus.map(o => objCard(o, `<span class="flag red">p=${o.p_true}</span>`)).join('')}</div>`;
}

/* =====================================================================
   7) คุณภาพข้อมูล
   ===================================================================== */
async function rQuality() {
  if (!Q.sessions) return `<div class="card empty">${msg("noQualityData")}</div>`;
  const ses = Q.sessions;
  const mixBar = s => { const t = sum(CL.map(c => s.classes[c])); return `<div style="display:flex;height:10px;width:140px;border-radius:5px;overflow:hidden">${CL.map(c => `<i title="${CTH[c]} ${s.classes[c]}" style="width:${s.classes[c] / t * 100}%;background:${CC[c]}"></i>`).join('')}</div>`; };
  const maxOff = Math.max(...ses.map(s => s.off_e2));
  const sess = `<div class="scroll"><table class="t"><thead><tr><th>${msg("session")}</th><th>${msg("sessionStart")}</th><th>${msg("objectCount")}</th><th>${msg("classMix")}</th>${CL.map(c => `<th>${CTH[c]}</th>`).join('')}<th>OFF E1</th><th>${msg("offE2Label")}</th><th>${msg("temperatureLabel")}</th></tr></thead><tbody>${ses.map(s => `<tr><td>${sessLabel(s.session)}</td><td>${s.start}</td><td>${s.n_obj}</td><td>${mixBar(s)}</td>${CL.map(c => `<td>${s.classes[c] || ''}</td>`).join('')}<td>${s.off_e1}</td><td><div style="display:flex;align-items:center;gap:6px;justify-content:flex-end"><span class="pbar" style="width:70px;display:inline-block"><i style="width:${s.off_e2 / maxOff * 100}%;background:#f59e0b"></i></span>${s.off_e2}</div></td><td>${s.t_nir}/${s.t_vis}/${s.t_uv}</td></tr>`).join('')}</tbody></table></div>`;
  const sat = Q.sat_by.length ? `<table class="t"><thead><tr><th>${msg("class")}</th><th>${msg("light")}</th><th>${msg("exposure")}</th><th>${msg("shotCount")}</th></tr></thead><tbody>${Q.sat_by.map(r => `<tr><td>${badge(r.class)}</td><td>${r.illum}</td><td>${r.exp}</td><td>${r.n}</td></tr>`).join('')}</tbody></table><p class="small mute">${msg("satObjects", Q.sat_objects.map(i => `<a href="#" data-act="open" data-id="${i}">${i}</a>`).join(', '))}</p>` : msg("noSaturationMarkup");
  const drift = `<div class="scroll"><table class="t"><thead><tr><th>${msg("session")}</th><th>${msg("class")}</th><th>${msg("objectCount")}</th><th>UV</th><th>W</th><th>IR</th></tr></thead><tbody>${Q.drift.map(d => `<tr><td>${sessLabel(d.session)}</td><td>${badge(d.class)}</td><td>${d.n}</td><td>${fmtNum(d.UV)}</td><td>${fmtNum(d.W)}</td><td>${fmtNum(d.IR)}</td></tr>`).join('')}</tbody></table></div>`;
  const tips = [];
  const sc = Q.session_class, perClass = CL.map(c => ({ c, n: Object.values(sc).filter(r => r[c] > 0).length }));
  tips.push(`${msg("classSessionTip", perClass.map(p => `${msg("classSessionCount", CTH[p.c], p.n)}`).join(', '))}`);
  if (A.featsets) tips.push(`${msg("qualityOffTip", pct(A.featsets[0].rf_acc, 0))}`);
  if (Q.temp_outliers) tips.push(`${msg("qualityTempTip", Q.temp_outliers, Math.max(...ses.map(s => s.t_max)))}`);
  return `<div class="grid g2"><div class="card"><h3>${msg("qualityRecommendations")}</h3><div style="margin-top:8px">${tips.map(t => `<div class="find warn"><div class="ic">💡</div><div class="small">${t}</div></div>`).join('')}</div></div>
    <div class="card"><h3>${msg("saturation")}</h3><p class="how">${msg("saturationRate", Q.sat_total, Q.n_shots.toLocaleString(), pct(Q.sat_total / Q.n_shots, 2))}</p>${sat}</div></div>
  <div class="sec"><h2>${msg("sessionQualityTitle")}</h2></div><div class="card"><p class="how">${msg("sessionQualityHint")}</p>${sess}</div>
  <div class="sec"><h2>${msg("driftTitle")}</h2></div><div class="card"><p class="how">${msg("driftHint")}</p>${drift}</div>`;
}

/* =====================================================================
   Events
   ===================================================================== */
function galleryChange(values) {
  Object.assign(S.gal, values, { limit: 24 });
  return render();
}
const ACT = {
  tab: v => setTab(v.v),
  guide: (d, el) => Guide.act(d, el),
  illum: d => { S.illum = d.v; rerender(); }, exp: d => { S.exp = d.v; rerender(); },
  open: (d, el) => {
    if (!Object.hasOwn(O, d.id)) return;
    const trigger = el.closest('#mtxb') ? document.getElementById(`matrix-${d.id}`) : el;
    openViewer(d.id, null, { trigger });
  },
  cmp: d => toggleCmp(d.id),
  vclose: closeViewer, vstep: d => stepViewer(+d.v),
  vp: d => pickPlacement(+d.p),
  heatPick: d => { S.view.wave = +d.v; pickPlacement(+d.p); },
  viewerCondition: d => {
    const [il, ex] = d.v.split('_');
    if (!ILL.includes(il) || !EX.includes(ex)) return;
    S.illum = il; S.exp = ex; rerender();
    $('#viewer .sensor-panel')?.scrollIntoView({ block: 'start' });
  },
  vtab: d => { S.view.tab = d.v; renderViewer(); },
  copyLink: copyObjectLink, zoomPhoto, closePhoto: () => $('#photo-dialog').close(),
  gcls: d => galleryChange({ cls: d.v }),
  gcategory: async d => {
    await galleryChange({ cls: d.v });
    const title = $('#gallery-title');
    title?.focus({ preventScroll: true }); title?.scrollIntoView({ block: 'start' });
  },
  greset: () => galleryChange({ cls: 'all', sess: 'all', sort: 'id', q: '', flag: 'all' }),
  gmore: async () => {
    const oldLength = S.gal.limit;
    S.gal.limit += 24;
    await render();
    $$('.gallery-cards [data-act=open]')[oldLength]?.focus({ preventScroll: true });
  },
  mcls: d => { S.mtx.cls = d.v; render(); },
  cmode: d => { S.cmpMode = d.v; render(); },
  cmprand: () => { S.cmp = CL.flatMap(c => { const l = M.objects.filter(o => o.cls === c); return l.length ? [l[Math.floor(Math.random() * l.length)].id] : []; }); saveCmp(); render(); },
  cmpclear: () => { S.cmp = []; saveCmp(); render(); },
  elvl: d => { S.ana.lvl = d.v; render(); }, eemb: d => { S.ana.emb = d.v; render(); },
  hide: d => { S.ana.hide[d.v] = !S.ana.hide[d.v]; render(); },
};
function rerender() {
  if (S.view) { updateViewerHash(); renderViewer(); }
  if (['matrix', 'compare', 'analysis'].includes(S.tab)) render();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) { if (e.target.id === 'viewer') closeViewer(); return; }
  const act = el.dataset.act;
  if (el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  if (el.tagName === 'A') e.preventDefault();
  if (e.target.closest('button.btn[data-act=cmp]') && el.dataset.act !== 'cmp') return;
  e.stopPropagation(); if (Object.hasOwn(ACT, act)) ACT[act](el.dataset, el);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-act]'); if (!el) return; const a = el.dataset.act, v = el.type === 'checkbox' ? el.checked : el.value;
  const m = {
    language: () => changeLanguage(v, el),
    lightSelect: () => { S.illum = v; rerender(); }, expSelect: () => { S.exp = v; rerender(); },
    photoMode: () => setPhotoMode(v === 'enhanced'),
    vAll: () => { S.view.all = v; updateViewerHash(); renderViewer(); },
    vWave: () => { S.view.wave = +v; updateViewerHash(); renderViewer(); },
    norm: () => { S.norm = v; rerender(); }, e2div: () => { S.e2div = v; rerender(); }, log: () => { S.log = v; rerender(); },
    bright: () => { S.bright = v; document.body.classList.toggle('bright', v); $$('[data-act=bright]').forEach(x => x.checked = v); },
    gsess: () => galleryChange({ sess: v }), gsort: () => galleryChange({ sort: v }), gflag: () => galleryChange({ flag: v }),
    msess: () => { S.mtx.sess = v; render(); }, msort: () => { S.mtx.sort = v; render(); }, mscale: () => { S.mtx.scale = v; render(); },
    cmpP: () => { S.cmpP = v; render(); }, cmpAll: () => { S.cmpAll = v; render(); },
    cmpWave: async () => { await pickCompareWavelength(+v); $('[data-act=cmpWave]')?.focus({ preventScroll: true }); },
    band: () => { S.ana.band = v; render(); }, ecol: () => { S.ana.color = v; render(); },
    cmpadd: () => { const id = v.trim().toUpperCase(); if (Object.hasOwn(O, id) && !S.cmp.includes(id)) toggleCmp(id); else if (id && !Object.hasOwn(O, id)) alert(msg("unknownId", id)); },
  };
  if (Object.hasOwn(m, a)) m[a]();
});
let searchTimer;
function searchInput(e) {
  const el = e.target, a = el.dataset.act;
  if (e.isComposing || (a !== 'gq' && a !== 'mq')) return;
  clearTimeout(searchTimer);
  const tab = a === 'gq' ? 'gallery' : 'matrix', state = a === 'gq' ? S.gal : S.mtx;
  state.q = el.value;
  if (a === 'gq') state.limit = 24;
  searchTimer = setTimeout(async () => {
    if (S.tab !== tab) return;
    const restoreFocus = el === document.activeElement;
    const selection = [el.selectionStart, el.selectionEnd];
    await render();
    const next = $(`[data-act=${a}]`);
    if (restoreFocus && next && !S.view) { next.focus({ preventScroll: true }); next.setSelectionRange(...selection); }
  }, 160);
}
document.addEventListener('input', searchInput);
document.addEventListener('compositionend', searchInput);
document.addEventListener('toggle', e => {
  if (!e.target.isConnected || e.target.tagName !== 'DETAILS') return;
  const panel = e.target.dataset.panel, open = e.target.open;
  if (panel === 'gallery') S.gal.filters = open;
  if (panel === 'compare-settings') S.cmpSettings = open;
  if (S.view && panel === 'viewer-settings') S.view.settings = open;
  if (S.view && (panel === 'grid' || panel === 'model')) S.view[panel] = open;
}, true);
document.addEventListener('keydown', e => {
  if (!S.view || $('#photo-dialog').open) return;
  if (e.key === 'Escape') { e.preventDefault(); closeViewer(); return; }
  if (e.key === 'Tab') {
    const active = $$('#sheet :is(button, select, summary, a[href], input):not([disabled])').filter(el => el.getClientRects().length);
    const first = active[0], last = active.at(-1);
    if (first && ((e.shiftKey && document.activeElement === first) || (!e.shiftKey && document.activeElement === last))) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA|SUMMARY/.test(e.target?.tagName)) return;
  if (e.key === 'ArrowRight') stepViewer(1);
  else if (e.key === 'ArrowLeft') stepViewer(-1);
  else if (/^[0-9]$/.test(e.key)) pickPlacement(e.key === '0' ? 10 : +e.key);
});
let resizeTimer, lastWidth = innerWidth;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (Math.abs(innerWidth - lastWidth) < 12) return;
    lastWidth = innerWidth;
    if (S.view) renderViewer();
    if (S.tab !== 'gallery') render();
  }, 180);
});

async function syncRoute(initial = false) {
  const hash = location.hash.slice(1), params = new URLSearchParams(hash), id = params.get('obj');
  if (id && Object.hasOwn(O, id)) {
    const route = TABS.includes(history.state?.returnTab) ? history.state.returnTab : S.tab;
    if (initial || route !== S.tab) { S.tab = route; await render(); }
    S.illum = ILL.includes(params.get('light')) ? params.get('light') : 'W';
    S.exp = EX.includes(params.get('exp')) ? params.get('exp') : 'E2';
    S.norm = Object.hasOwn(NTH, params.get('values')) ? params.get('values') : 'dark';
    S.log = params.get('log') === '1'; S.e2div = params.get('e2div') === '1';
    const parsedPlacement = Number(params.get('p'));
    const p = Number.isInteger(parsedPlacement) && parsedPlacement >= 1 && parsedPlacement <= 10 ? parsedPlacement : null;
    const all = params.has('curves') ? params.get('curves') === 'all' : params.get('all') === '1' || !p;
    if (initial) S.list = IDS.filter(i => O[i].cls === O[id].cls);
    const wave = WL.indexOf(Number(params.get('nm')));
    await openViewer(id, p, { route: true, all, wave: wave < 0 ? WL.indexOf(460) : wave });
    return;
  }
  hideViewer();
  const [path] = hash.split('&');
  const navigation = TABS.includes(path) ? path : 'home';
  if (path === 'compare' && params.has('add')) {
    S.cmp = [...new Set(params.get('add').split(',').filter(i => Object.hasOwn(O, i)))].slice(0, 8);
    S.cmpMode = 'basket';
    saveCmp();
  }
  if (initial || navigation !== S.tab || (path === 'compare' && params.has('add'))) {
    S.tab = navigation;
    if (!initial) window.scrollTo(0, 0);
    await render();
  } else if (S.tab === 'compare' || S.tab === 'matrix' || S.tab === 'analysis') {
    await render(); // A detail view can change shared measurement settings.
  }
}
window.addEventListener('popstate', () => syncRoute());
const loading = $('#main .loading');
if (loading) loading.textContent = msg("loading");
syncRoute(true);
