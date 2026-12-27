/* 10Б анги - суудал солих апп (eegs.blog/10bangi).
   Камераар ангийн зураг авч нүүрүүдийг олно, сурагч бүрийг бүртгээд, суудлыг санамсаргүйгээр сольж хуваарилна.
   Зураг, нэр зөвхөн энэ төхөөрөмж дээр үлдэнэ: сервер рүү юу ч илгээхгүй. */
(() => {
'use strict';
const d = document, $ = (s, r = d) => r.querySelector(s), $$ = (s, r = d) => [...r.querySelectorAll(s)];
const ROOT = (d.documentElement.dataset.root || '../'), BASE = ROOT + 'assets/10b/';
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const CFG_KEY = 'eg10b-cfg', ST_KEY = 'eg10b-st';

/* ---------- хэл ---------- */
let EN = false; try { EN = localStorage.getItem('eg-lang') === 'en'; } catch (e) { }
const L = (mn, en) => EN ? en : mn;

/* ---------- төлөв ---------- */
const S = {
  // салаа бүр (зүүнээс баруун): n - ширээний тоо (урдаас хойш), per - нэг ширээнд суух хүн
  lay: { cols: [{ n: 10, per: 1 }, { n: 12, per: 1 }, { n: 10, per: 1 }], off: [] },
  opt: { fresh: true, front: true, sound: true, save: false, speed: 1, theme: 'sun', name: '', mode: 'desk', side: false },
  cam: { mirror: null, rot: false },
  expect: 31,
  st: [],          // {id, no, name, face, seat, lock}
  undo: null,      // {id: seat|null} сүүлийн солилтын өмнөх байдал
  last: 0,         // сүүлд сольсон цаг
};
const store = () => { try { return S.opt.save ? localStorage : sessionStorage; } catch (e) { return null; } };
function load() {
  try {
    const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
    if (c) {
      const l = c.lay || {};
      // өмнөх анхдагч (5, 7, 5 ширээ x 2) хэвээр байсан бол шинэ анхдагч руу шилжүүлнэ
      const oldDef = !c.v && Array.isArray(l.cols) && JSON.stringify(l.cols) === '[{"n":5,"per":2},{"n":7,"per":2},{"n":5,"per":2}]' && !(l.off || []).length;
      if (Array.isArray(l.cols) && !oldDef) S.lay.cols = l.cols;
      else if (l.rows && !(l.rows === 5 && l.cols === 3 && l.per === 2)) S.lay.cols = Array.from({ length: l.cols || 3 }, () => ({ n: l.rows, per: l.per || 2 })); // хуучин хэлбэрээс
      if (Array.isArray(l.off) && Array.isArray(l.cols) && !oldDef) S.lay.off = l.off;
      Object.assign(S.opt, c.opt || {}); Object.assign(S.cam, c.cam || {}); S.expect = oldDef ? 31 : c.v ? +c.expect || 0 : +c.expect || 31;
    }
  } catch (e) { }
  try {
    const raw = (S.opt.save ? localStorage : sessionStorage).getItem(ST_KEY);
    const v = raw && JSON.parse(raw);
    if (v && Array.isArray(v.st)) { S.st = v.st.filter(s => s && s.id); S.last = +v.last || 0; }
  } catch (e) { }
  S.lay.cols = S.lay.cols.slice(0, 6).map(c => ({ n: clamp(c && c.n, 1, 12), per: clamp(c && c.per, 1, 3) }));
  if (!S.lay.cols.length) S.lay.cols = [{ n: 5, per: 2 }];
  if (!Array.isArray(S.lay.off)) S.lay.off = [];
  if (S.opt.mode !== 'all') S.opt.mode = 'desk';
  S.opt.speed = [0.6, 1, 1.5].includes(+S.opt.speed) ? +S.opt.speed : 1;
  if (!THEMES.some(t => t[0] === S.opt.theme)) S.opt.theme = 'sun';
  S.opt.name = String(S.opt.name || '').slice(0, 24);
  normalize();
}
function save() {
  pruneFaces();
  try { localStorage.setItem(CFG_KEY, JSON.stringify({ v: 2, lay: S.lay, opt: S.opt, cam: S.cam, expect: S.expect })); } catch (e) { }
  const s = store(); if (!s) return;
  try {
    s.setItem(ST_KEY, JSON.stringify({ st: S.st, last: S.last }));
    (S.opt.save ? sessionStorage : localStorage).removeItem(ST_KEY);
  } catch (e) { toast(L('Хадгалах зай хүрэлцсэнгүй. Зарим мэдээлэл хадгалагдаагүй.', 'Out of storage space. Some data was not saved.')); }
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, Math.round(+v || 0)));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
function rnd(n) { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------- суудлууд ---------- */
const key = (r, c, i) => r + '-' + c + '-' + i;
const parse = k => k.split('-').map(Number);
const maxN = () => Math.max(...S.lay.cols.map(c => c.n));
// урдаас хойш эрэмбэлсэн бүх суудал
function allSeats() { const o = [], C = S.lay.cols; for (let r = 0; r < maxN(); r++) C.forEach((col, c) => { if (r < col.n) for (let i = 0; i < col.per; i++) o.push(key(r, c, i)); }); return o; }
const exists = k => { const [r, c, i] = parse(k), col = S.lay.cols[c]; return !!col && r < col.n && i < col.per; };
const isOn = k => exists(k) && !S.lay.off.includes(k);
const onSeats = () => allSeats().filter(k => !S.lay.off.includes(k));
function normalize() {
  const used = new Set();
  for (const s of S.st) {
    if (s.seat && (!isOn(s.seat) || used.has(s.seat))) s.seat = null;
    if (s.seat) used.add(s.seat); else s.lock = false;
  }
  S.lay.off = S.lay.off.filter(exists);
}
const byId = id => S.st.find(s => s.id === id);
// нүүрний зураг: data URL-ыг нэг удаа Blob болгоод бүх газар нэг URL ашиглана (DOM-д урт текст давхардахгүй, RAM хэмнэнэ)
const FURL = new Map(); // id -> {src, url}
function faceSrc(s) {
  if (!s.face) return '';
  const e = FURL.get(s.id);
  if (e && e.src === s.face) return e.url;
  let url = s.face;
  try {
    const i = s.face.indexOf(','), bin = atob(s.face.slice(i + 1)), a = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
    url = URL.createObjectURL(new Blob([a], { type: s.face.slice(5, s.face.indexOf(';')) || 'image/jpeg' }));
  } catch (err) { }
  if (e && e.url.startsWith('blob:')) URL.revokeObjectURL(e.url);
  FURL.set(s.id, { src: s.face, url });
  return url;
}
function pruneFaces() { for (const [id, e] of FURL) if (!S.st.some(s => s.id === id && s.face === e.src)) { if (e.url.startsWith('blob:')) URL.revokeObjectURL(e.url); FURL.delete(id); } }
const faceImg = s => s.face ? `<img src="${faceSrc(s)}" alt="" draggable="false">` : `<b>${s.no}</b>`;
const label = s => s.name ? s.name : '#' + s.no;
const className = () => S.opt.name || L('10Б анги', 'Class 10B');
// cartoon өнгөнүүд (зураггүй сурагчийн дугуй)
const DOT = ['#ff7a59', '#ffb020', '#3ccf9e', '#4cb7ff', '#a77bff', '#ff5fa2', '#22b8b0', '#8bc34a'];
const dot = n => DOT[(n - 1) % DOT.length];
// өнгөний загварууд: [id, MN, EN]
const THEMES = [['sun', 'Нарлаг', 'Sunny'], ['peach', 'Тоорын', 'Peach'], ['mint', 'Гаа', 'Mint'], ['sky', 'Тэнгэр', 'Sky'], ['night', 'Шөнө', 'Night']];

/* ---------- SVG дүрсүүд ---------- */
const P = {
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 13.9c1.6.7 2.6 2.4 3 5.1"/>',
  set: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  fs: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  fsx: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  undo: '<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/>',
  spin: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 12 4 4-4 4"/><path d="M21 16H7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  shot: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5" fill="currentColor"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  mirror: '<path d="M12 3v18"/><path d="M8 7 3 12l5 5V7zM16 7l5 5-5 5V7z"/>',
  rot: '<path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.6"/><path d="M20 4v4.6h-4.6"/><path d="M20 12a8 8 0 0 1-13.7 5.7L4 15.4"/><path d="M4 20v-4.6h4.6"/>',
  seat: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 4l16 16"/>',
};
const I = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[n]}</svg>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- үндсэн бүтэц ---------- */
const app = $('#app');
function shell() {
  app.innerHTML = `
<header class="tb"><h1 class="vh">${esc(className())} · ${L('Суудал солих', 'Seat shuffle')}</h1>
  <a class="brand" href="${ROOT}"><img src="${ROOT}assets/img/logo-mark.webp" width="36" height="37" alt=""><span><b>${esc(className())}</b><small>${L('Суудал солих', 'Seat shuffle')}</small></span></a>
  <div class="stats" id="stats"></div>
  <div class="tools">
    <button class="ib" type="button" data-a="cam" aria-label="${L('Камер', 'Camera')}">${I('cam')}<span>${L('Камер', 'Camera')}</span></button>
    <button class="ib" type="button" data-a="roster" aria-label="${L('Сурагчид', 'Students')}">${I('users')}<span>${L('Сурагчид', 'Students')}</span></button>
    <button class="ib" type="button" data-a="set" aria-label="${L('Тохиргоо', 'Settings')}">${I('set')}<span>${L('Тохиргоо', 'Settings')}</span></button>
    <button class="ib sq" type="button" data-a="fs" aria-label="${L('Бүтэн дэлгэц', 'Full screen')}">${I(d.fullscreenElement ? 'fsx' : 'fs')}</button>
    <button class="ib sq lang" type="button" data-a="lang" aria-label="${EN ? 'MN - Монгол хэл рүү шилжих' : 'EN - Switch to English'}">${EN ? 'MN' : 'EN'}</button>
  </div>
</header>
<main class="stage"><div class="room" id="room"></div></main>
<footer class="ab" id="ab"></footer>
<div class="scrim" id="scrim" hidden></div>
<div class="sheet" id="sheet" aria-modal="true" role="dialog" aria-labelledby="shT" hidden></div>
<section class="cam" id="cam" role="dialog" aria-modal="true" aria-label="${L('Камераар бүртгэх', 'Register with camera')}" hidden></section>
<div class="modal" id="modal" hidden></div>
<p class="toast" id="toast" role="status" aria-live="polite"></p>`;
  room = $('#room');
  toks.clear();
  if (roomRO) roomRO.disconnect();
  roomRO = new ResizeObserver(() => { if (!busy) requestAnimationFrame(renderRoom); else pendingRender = true; });
  roomRO.observe(room);
}

/* ---------- анги (суудлын зураглал) ---------- */
let room, roomRO = null, G = null, busy = false, pendingRender = false, mode = '', swapFrom = null;
const toks = new Map(); // id -> {el, p}

function geom() {
  const W = room.clientWidth, H = room.clientHeight;
  const C = S.lay.cols, rows = maxN();
  const bh = Math.max(30, Math.min(58, H * .07)), top = bh + Math.max(14, H * .03);
  const rg = rows > 8 ? .1 : .22; // эгнээ хоорондын зай: олон эгнээтэй бол багасгаж суудлыг томруулна
  const uW = C.reduce((a, c) => a + c.per + .2, 0) + (C.length - 1) * .55, uH = rows * 1.3 + (rows - 1) * rg;
  const fit = Math.min((W - 16) / uW, (H - top - 8) / uH, 190);
  // хажуу харагдац: самбар зүүн талд, эгнээ нь баруун тийш (ангийг 90° эргүүлсэн). Олон эгнээтэй үед суудал том болно.
  // Багш асаасан, эсвэл босоогоор хэт жижиг болох үед (хэвтээ утас) ашиглана
  const vW = C.reduce((a, c) => a + c.per * 1.06 + .2, 0) + (C.length - 1) * .35, sfit = Math.min((W - bh - 26) / uH, (H - 16) / vW, 190);
  if (S.opt.side || (fit < 26 && sfit > fit)) {
    const s = Math.max(12, sfit), gw = uH * s, gh = vW * s, left = bh + 14, ox = left + Math.max(0, (W - 10 - left - gw) / 2), oy = (H - gh) / 2;
    const seats = {}, desks = []; let y = oy + gh; // самбар руу харахад зүүн талын салаа (1-р) доор байна
    C.forEach((col, c) => {
      const h = (col.per * 1.06 + .2) * s; y -= h;
      for (let r = 0; r < col.n; r++) {
        const x = ox + r * (1.3 + rg) * s;
        desks.push({ x, y, w: .22 * s, h, r, c });
        for (let i = 0; i < col.per; i++) seats[key(r, c, i)] = { x: x + .26 * s, y: y + h - (.1 + (i + 1) * 1.06) * s };
      }
      y -= .35 * s;
    });
    return { W, H, s, bh, side: true, seats, desks, cx: (left + W) / 2, cy: H / 2, top: 8, gx0: ox, gx1: ox + gw, gy0: oy, gy1: oy + gh };
  }
  const s = Math.max(12, fit);
  const gw = uW * s, gh = uH * s, ox = (W - gw) / 2, oy = top + Math.max(0, (H - top - gh) / 2);
  const seats = {}, desks = [];
  let dx = ox;
  C.forEach((col, c) => {
    for (let r = 0; r < col.n; r++) {
      const dy = oy + r * (1.3 + rg) * s;
      desks.push({ x: dx, y: dy, w: (col.per + .2) * s, r, c });
      for (let i = 0; i < col.per; i++) seats[key(r, c, i)] = { x: dx + .1 * s + i * s, y: dy + .24 * s };
    }
    dx += (col.per + .2 + .55) * s;
  });
  return { W, H, s, bh, seats, desks, cx: W / 2, cy: top + (H - top) / 2, top, gx0: ox, gx1: ox + gw, gy0: oy, gy1: oy + gh };
}
const tw = () => G.s, th = () => G.s * 1.06;
// хувирлын параметр: x,y - картын зүүн дээд булан; a - эргэлт; r - радиус; k - хэмжээ
const tf = p => `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) rotate(${p.a.toFixed(2)}deg) translate(${p.r.toFixed(1)}px,0px) rotate(${(-p.a).toFixed(2)}deg) scale(${p.k.toFixed(3)})`;
const seatP = k => { const q = G.seats[k]; return { x: q.x, y: q.y, a: 0, r: 0, k: 1 }; };

// суудалгүй сурагчдыг ангийн голд цагираг болгон байрлуулна
function ringLayout(n) {
  const S0 = G.s, h = th(), R0 = Math.min(G.W / 2, (G.H - G.top) / 2) - h * .55;
  let k = 1, rings;
  for (let tries = 0; tries < 12; tries++) {
    rings = []; let left = n, R = R0, j = 0;
    while (left > 0 && R > S0 * k * .5) {
      const cap = Math.max(1, Math.floor(2 * Math.PI * R / (S0 * k * 1.06)));
      const m = Math.min(left, cap); rings.push({ R, m, dir: j % 2 ? -1 : 1, off: j * 17 });
      left -= m; R -= h * k * 1.08; j++;
    }
    if (left <= 0) break; k *= .86;
  }
  const out = [];
  rings.forEach(g => { for (let i = 0; i < g.m; i++) out.push({ R: g.R, a: -90 + g.off + 360 * i / g.m, dir: g.dir }); });
  return { k, slots: out };
}
const ringP = (slot, k, a = slot.a) => ({ x: G.cx - tw() / 2, y: G.cy - th() / 2, a, r: slot.R, k });

function renderRoom() {
  if (!room) return;
  G = geom();
  const { s } = G;
  room.style.setProperty('--s', s + 'px');
  room.classList.toggle('side', !!G.side);
  let h = `<div class="board" style="${G.side ? 'width' : 'height'}:${G.bh}px"><span>${L('Самбар', 'Board')}</span></div>`;
  for (const dk of G.desks) h += `<div class="desk" data-desk="${dk.r}-${dk.c}" style="transform:translate(${dk.x}px,${dk.y}px);width:${dk.w}px${dk.h ? `;height:${dk.h}px` : ''}"></div>`;
  for (const [k, q] of Object.entries(G.seats)) {
    const off = S.lay.off.includes(k);
    h += `<button type="button" class="seat${off ? ' off' : ''}" data-seat="${k}" style="transform:translate(${q.x}px,${q.y}px)" aria-label="${L('Суудал', 'Seat')} ${seatName(k)}${off ? ' (' + L('хаалттай', 'closed') + ')' : ''}"><i></i></button>`;
  }
  // хажуу харагдацад салаа бүрийн дээр нэрийг нь бичнэ (жижиг дэлгэц дээр зай хүрэхгүй тул бичихгүй)
  if (G.side && s >= 60) S.lay.cols.forEach((_, c) => { const dk = G.desks.find(x => x.c === c); h += `<div class="coln" style="transform:translate(${dk.x + .32 * s}px,${dk.y - .24 * s}px)">${EN ? 'Column ' + (c + 1) : (c + 1) + '-р салаа'}</div>`; });
  h += `<div class="ringmsg" id="ringmsg" hidden></div>`;
  room.innerHTML = h;
  room.classList.toggle('edit', mode === 'edit');
  toks.forEach(t => room.appendChild(t.el));
  syncToks(false);
  status();
}
const seatName = k => { const [r, c, i] = parse(k); return EN ? `column ${c + 1}, desk ${r + 1}, seat ${i + 1}` : `${c + 1}-р салаа, ${r + 1}-р ширээ, ${i + 1}-р суудал`; };
const when = t => { const x = new Date(t), hm = String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); return EN ? x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + hm : `${x.getMonth() + 1}-р сарын ${x.getDate()}, ${hm}`; };

function tokHTML(s) {
  return `<i class="fc" style="--h:${dot(s.no)}">${faceImg(s)}</i><span class="nm">${s.face || s.name ? esc(label(s)) : ''}</span>${s.lock ? I('lock', 'lk') : ''}`;
}
// DOM-ын картуудыг төлөвтэй тааруулна. anim=false бол шууд байранд нь тавина
function syncToks(anim) {
  if (!G) return;
  const ids = new Set(S.st.map(s => s.id));
  toks.forEach((t, id) => { if (!ids.has(id)) { t.el.remove(); toks.delete(id); } });
  const loose = S.st.filter(s => !s.seat);
  const ring = ringLayout(loose.length);
  let li = 0;
  for (const s of S.st) {
    let t = toks.get(s.id);
    if (!t) {
      const el = d.createElement('button'); el.type = 'button'; el.className = 'tok'; el.dataset.id = s.id;
      t = { el, p: null }; toks.set(s.id, t); room.appendChild(el);
    }
    t.el.innerHTML = tokHTML(s);
    t.el.classList.toggle('lockd', !!s.lock);
    t.el.classList.toggle('pick', swapFrom === s.id);
    t.el.setAttribute('aria-label', label(s) + (s.seat ? ', ' + seatName(s.seat) : ', ' + L('суудалгүй', 'no seat')));
    const p = s.seat ? seatP(s.seat) : ringP(ring.slots[li++], ring.k);
    if (anim && t.p) move(t, p, 520); else { t.p = p; t.el.style.transform = tf(p); }
  }
  const rm = $('#ringmsg');
  if (rm) {
    const inner = ring.slots.length ? Math.min(...ring.slots.map(x => x.R)) : 0;
    rm.hidden = !loose.length || (inner && inner < G.s * 1.9 * Math.max(1, ring.k * 1.2));
    if (!rm.hidden) {
      rm.style.cssText = `left:${G.cx}px;top:${G.cy}px`;
      rm.innerHTML = `<b>${loose.length}</b><span>${L('сурагч суудал хүлээж байна', 'students waiting for a seat')}</span>`;
    }
  }
}
function move(t, p, ms, delay = 0, easing = 'cubic-bezier(.3,.7,.2,1)') {
  const from = t.p; t.p = p;
  const a = t.el.animate([{ transform: tf(from) }, { transform: tf(p) }], { duration: dur(ms), delay: dur(delay), easing, fill: 'both' });
  return a.finished.then(() => { t.el.style.transform = tf(p); a.cancel(); }, () => { });
}
const dur = ms => ms * (RM.matches ? .35 : 1) * S.opt.speed;

/* ---------- төлөвийн мөр, товчнууд ---------- */
function status() {
  const n = S.st.length, seats = onSeats().length, loose = S.st.filter(s => !s.seat).length;
  const st = $('#stats');
  if (st) {
    let x = `<span class="chip"><b>${n}</b> ${L('сурагч', 'students')}</span><span class="chip"><b>${seats}</b> ${L('суудал', 'seats')}</span>`;
    if (S.expect && n && n !== S.expect) x += `<span class="chip warn">${n < S.expect ? L(`${S.expect - n} сурагч дутуу`, `${S.expect - n} missing`) : L(`${n - S.expect} илүү`, `${n - S.expect} extra`)}</span>`;
    st.innerHTML = x;
  }
  const ab = $('#ab'); if (!ab) return;
  if (mode === 'edit') {
    ab.innerHTML = `<p class="hint">${L('Хаах эсвэл нээх суудал дээрээ дарна уу. Хаасан суудалд хэн ч суухгүй.', 'Tap seats to close or open them. Nobody is placed on a closed seat.')}</p><button class="btn pri" type="button" data-a="editdone">${L('Болсон', 'Done')}</button>`;
    return;
  }
  if (mode === 'swap') {
    const s = byId(swapFrom);
    ab.innerHTML = `<p class="hint">${L(`<b>${esc(s ? label(s) : '')}</b>-г хаашаа суулгах вэ? Өөр сурагч эсвэл хоосон суудал дээр дарна уу.`, `Where should <b>${esc(s ? label(s) : '')}</b> sit? Tap another student or an empty seat.`)}</p><button class="btn" type="button" data-a="swapcancel">${L('Болих', 'Cancel')}</button>`;
    return;
  }
  let hint = '';
  if (!n) hint = L('Эхлээд сурагчдаа бүртгэнэ үү.', 'Register the students first.');
  else if (n > seats) hint = `<span class="bad">${L(`Суудал хүрэлцэхгүй байна: ${n} сурагч, ${seats} суудал. Тохиргооноос ширээ нэмнэ үү.`, `Not enough seats: ${n} students, ${seats} seats. Add desks in Settings.`)}</span>`;
  else if (loose) hint = L(`${loose} сурагч суудалгүй байна. "Суудал солих" дарна уу.`, `${loose} students have no seat. Press "Shuffle seats".`);
  else if (S.last) hint = L('Сүүлд сольсон: ', 'Last shuffle: ') + when(S.last);
  ab.innerHTML = `<button class="btn ghost" type="button" data-a="undo" aria-label="${L('Буцаах', 'Undo')}"${S.undo ? '' : ' disabled'}>${I('undo')}<span>${L('Буцаах', 'Undo')}</span></button>
<p class="hint" role="status">${hint}</p>
<div class="seg md" role="group" aria-label="${L('Солих хэлбэр', 'Shuffle style')}"><button type="button" data-a="mode-desk" aria-pressed="${S.opt.mode === 'desk'}">${L('Ширээ ширээгээр', 'Desk by desk')}</button><button type="button" data-a="mode-all" aria-pressed="${S.opt.mode === 'all'}">${L('Бүгд нэг дор', 'All at once')}</button></div>
<button class="btn pri big" type="button" data-a="spin"${!n || n > seats ? ' disabled' : ''}>${I('spin')}<span>${L('Суудал солих', 'Shuffle seats')}</span></button>`;
  if (!n) emptyState(); else { const e = $('#empty'); if (e) e.remove(); }
}
function emptyState() {
  if ($('#empty') || !room) return;
  const e = d.createElement('div'); e.className = 'empty'; e.id = 'empty';
  e.innerHTML = `<h2>${L('Суудлаа <span>сольцгооё!</span>', "Let's <span>shuffle seats!</span>")}</h2>
<p>${L('Камерт бүх сурагч харагдахаар зогсоод зураг авна. Нүүр бүрийг олж бүртгээд, дараа нь суудлыг санамсаргүйгээр хуваарилна.', 'Stand so every student is in view of the camera and take a photo. Each face is found and registered, then seats are assigned at random.')}</p>
<div class="row"><button class="btn pri big" type="button" data-a="cam">${I('cam')}<span>${L('Камераар бүртгэх', 'Register with camera')}</span></button>
<button class="btn" type="button" data-a="bycount">${L('Камергүйгээр, тоогоор', 'Without camera, by number')}</button></div>
<p class="note">${L('Зураг энэ дэлгэцээс гарахгүй, интернэтээр хаашаа ч илгээгдэхгүй.', 'Photos never leave this screen and are not sent anywhere over the internet.')}</p>`;
  room.appendChild(e);
}

/* ---------- хуваарилалт ---------- */
function deskmates(map) {
  const desk = {};
  for (const [id, k] of Object.entries(map)) if (k) { const [r, c] = parse(k); (desk[r + '-' + c] = desk[r + '-' + c] || []).push(id); }
  const pairs = new Set();
  Object.values(desk).forEach(a => { for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) pairs.add([a[i], a[j]].sort().join('|')); });
  return pairs;
}
function plan() {
  const fixed = S.st.filter(s => s.lock && s.seat && isOn(s.seat));
  const fixedSeats = new Set(fixed.map(s => s.seat));
  const movers = S.st.filter(s => !fixed.includes(s));
  const free = onSeats().filter(k => !fixedSeats.has(k)); // урдаас хойш эрэмбэлэгдсэн
  if (movers.length > free.length) return null;
  const n = movers.length;
  let target;
  if (S.opt.front) {
    target = []; const rows = {};
    free.forEach(k => (rows[parse(k)[0]] = rows[parse(k)[0]] || []).push(k));
    for (const r of Object.keys(rows).map(Number).sort((a, b) => a - b)) {
      const need = n - target.length; if (need <= 0) break;
      target.push(...(rows[r].length <= need ? rows[r] : shuffle(rows[r]).slice(0, need)));
    }
  } else target = shuffle(free).slice(0, n);
  const prev = {}; S.st.forEach(s => prev[s.id] = s.seat);
  const prevPairs = deskmates(prev);
  let best = null, bestScore = Infinity;
  for (let k = 0; k < 600 && bestScore > 0; k++) {
    const perm = shuffle(movers), map = {};
    fixed.forEach(s => map[s.id] = s.seat);
    let score = 0;
    perm.forEach((s, i) => { map[s.id] = target[i]; if (S.opt.fresh && s.seat === target[i]) score += 10; });
    if (S.opt.fresh && prevPairs.size) deskmates(map).forEach(p => { if (prevPairs.has(p)) score += 3; });
    if (score < bestScore) { best = map; bestScore = score; }
  }
  return best;
}

/* ---------- дуу (WebAudio, файлгүй) ---------- */
let AC = null;
function ac() {
  if (!S.opt.sound) return null;
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { return null; }
  return AC;
}
function blip(at, f, len = .07, g = .06, type = 'triangle') {
  const a = ac(); if (!a) return;
  const t0 = a.currentTime + Math.max(0, at), o = a.createOscillator(), v = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  v.gain.setValueAtTime(0.0001, t0); v.gain.exponentialRampToValueAtTime(g, t0 + .006); v.gain.exponentialRampToValueAtTime(.0001, t0 + len);
  o.connect(v); v.connect(a.destination); o.start(t0); o.stop(t0 + len + .03);
}
// cubic-bezier: x (цаг) -> y (явц)
function bez(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t;
  return x => { let lo = 0, hi = 1, t = x; for (let i = 0; i < 30; i++) { t = (lo + hi) / 2; if (X(t) < x) lo = t; else hi = t; } return Y(t); };
}

/* ---------- эргүүлэх анимэйшн ---------- */
const SPIN_EASE = [.45, 0, .12, 1];
async function spin() {
  if (busy || mode) return;
  const map = plan();
  if (!map) { status(); return; }
  closeSheet();
  busy = true; app.classList.add('busy');
  const before = {}; S.st.forEach(s => before[s.id] = s.seat);
  const movers = S.st.filter(s => !(s.lock && s.seat && isOn(s.seat)));
  if (S.opt.mode === 'desk' && !RM.matches && movers.length) return spinDesks(map, before, movers);
  const order = shuffle(movers);
  const ring = ringLayout(order.length), k = ring.k;
  $('#ringmsg') && ($('#ringmsg').hidden = true);
  $$('.seat.hit', room).forEach(e => e.classList.remove('hit'));
  const msp = (RM.matches ? .35 : 1) * S.opt.speed;
  const hub = makeHub(ring);

  // 1) бүгд голд цугларна
  blip(0, 330, .25, .04, 'sine'); blip(.12, 440, .25, .035, 'sine');
  hub.animate([{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 520 * msp, delay: 300 * msp, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'both' });
  await Promise.all(order.map((s, i) => {
    const t = toks.get(s.id); t.el.classList.add('fly');
    return move(t, ringP(ring.slots[i], k), 760, Math.min(i * 14, 400), 'cubic-bezier(.55,0,.25,1)');
  }));

  // 2) хүрд эргэнэ
  const spinMs = 2600 * msp, turn = (RM.matches ? 180 : 600) + rnd(120);
  const E = bez(...SPIN_EASE);
  hub.firstElementChild.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${-turn}deg)` }], { duration: spinMs, easing: `cubic-bezier(${SPIN_EASE})`, fill: 'both' });
  await Promise.all(order.map((s, i) => {
    const t = toks.get(s.id), sl = ring.slots[i], to = { ...t.p, a: sl.a + sl.dir * turn };
    const from = t.p; t.p = to;
    const an = t.el.animate([{ transform: tf(from) }, { transform: tf(to) }], { duration: spinMs, easing: `cubic-bezier(${SPIN_EASE})`, fill: 'both' });
    return an.finished.then(() => { t.el.style.transform = tf(to); an.cancel(); }, () => { });
  }).concat([(async () => {
    if (!ac()) return; // эргэлтийн "тик" дуу: 24 градус тутамд
    for (let deg = 24; deg < turn; deg += 24) {
      let lo = 0, hi = 1; for (let j = 0; j < 22; j++) { const m = (lo + hi) / 2; if (E(m) * turn < deg) lo = m; else hi = m; }
      blip(hi * spinMs / 1000, 1500, .025, .03, 'square');
    }
  })()]));

  // 3) нэг нэгээр нь шинэ суудал руу (урд эгнээнээс эхэлнэ)
  const seatOrder = onSeats();
  const deal = order.slice().sort((a, b) => seatOrder.indexOf(map[a.id]) - seatOrder.indexOf(map[b.id]));
  const gap = Math.min(110, 2600 / Math.max(1, deal.length)) * msp, fly = 760 * msp;
  hub.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(0)', opacity: 0 }], { duration: 380 * msp, delay: Math.max(0, deal.length * gap - 300 * msp), easing: 'cubic-bezier(.5,0,.75,0)', fill: 'both' });
  await Promise.all(deal.map((s, i) => {
    const t = toks.get(s.id), from = t.p, sk = map[s.id], q = seatP(sk);
    const end = { ...q, a: from.a + (from.a > 0 ? 70 : -70), r: 0 };
    const mid = { x: from.x + (end.x - from.x) * .5, y: from.y + (end.y - from.y) * .5, a: from.a + (end.a - from.a) * .5, r: from.r * .5, k: 1.28 };
    t.p = q;
    // нисээд, суудал дээрээ "пяв" гэж бага зэрэг хавтайгаад буцаж тэлнэ
    const an = t.el.animate([{ transform: tf(from) }, { transform: tf(mid), offset: .4 }, { transform: tf({ ...end, k: .84 }), offset: .78 }, { transform: tf({ ...end, k: 1.08 }), offset: .9 }, { transform: tf(end) }], { duration: fly, delay: i * gap, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'both' });
    blip((i * gap + fly * .78) / 1000, 520 + Math.min(i, 36) * 18, .09, .05);
    return an.finished.then(() => {
      t.el.style.transform = tf(q); an.cancel(); t.el.classList.remove('fly');
      const se = room.querySelector(`[data-seat="${sk}"]`); if (se) { se.classList.remove('hit'); void se.offsetWidth; se.classList.add('hit'); }
    }, () => { });
  }));
  [660, 830, 990, 1320].forEach((f, i) => blip(.05 + i * .09, f, .35, .05, 'sine'));
  hub.remove(); confetti();

  S.st.forEach(s => s.seat = map[s.id] || null);
  S.undo = before; S.last = Date.now();
  save();
  busy = false; app.classList.remove('busy');
  if (pendingRender) { pendingRender = false; renderRoom(); } else { syncToks(false); status(); }
}
// эргэх хүрдний гол (дугуй + сум)
function makeHub(ring) {
  const inner = ring.slots.length ? Math.min(...ring.slots.map(x => x.R)) : G.s * 2;
  const size = Math.max(G.s * .9, Math.min(inner * 1.25 - G.s * ring.k * .6, G.s * 2.6));
  const h = d.createElement('div'); h.className = 'hub';
  h.style.cssText = `left:${G.cx}px;top:${G.cy}px;width:${size}px;height:${size}px`;
  h.innerHTML = `<i><svg viewBox="0 0 100 100" aria-hidden="true"><g>${Array.from({ length: 8 }, (_, j) => `<path d="M50 50 L${50 + 48 * Math.cos(j * Math.PI / 4)} ${50 + 48 * Math.sin(j * Math.PI / 4)} A48 48 0 0 1 ${50 + 48 * Math.cos((j + 1) * Math.PI / 4)} ${50 + 48 * Math.sin((j + 1) * Math.PI / 4)} Z" fill="${DOT[j]}"/>`).join('')}</g><circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="50" cy="50" r="15" fill="#fff" stroke="currentColor" stroke-width="4"/></svg></i>`;
  room.appendChild(h);
  return h;
}
// өнгөт цаас (зөвхөн transform/opacity, дараа нь устгана)
function confetti() {
  if (RM.matches || !G) return;
  const box = d.createElement('div'); box.className = 'confetti'; room.appendChild(box);
  const N = 70, x0 = G.cx, y0 = G.bh;
  const parts = [];
  for (let i = 0; i < N; i++) {
    const e = d.createElement('i');
    e.style.background = DOT[i % DOT.length];
    if (i % 3 === 0) e.style.borderRadius = '50%';
    box.appendChild(e);
    const ang = (-150 + Math.random() * 120) * Math.PI / 180, v = G.W * (.18 + Math.random() * .3);
    const px = x0 + Math.cos(ang) * v, py = y0 + 40 + Math.random() * 60;
    const ex = px + (Math.random() - .5) * G.W * .25, ey = G.H + 30, rot = (Math.random() - .5) * 1080;
    const du = 1500 + Math.random() * 900;
    parts.push(e.animate([
      { transform: `translate(${x0}px,${y0}px) rotate(0deg) scale(.6)`, opacity: 1, easing: 'cubic-bezier(.2,.7,.4,1)' },
      { transform: `translate(${px}px,${py}px) rotate(${rot * .35}deg) scale(1)`, opacity: 1, offset: .3, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${ex}px,${ey}px) rotate(${rot}deg) scale(1)`, opacity: .9 }], { duration: du, delay: Math.random() * 160, fill: 'both' }).finished);
  }
  Promise.all(parts).then(() => box.remove(), () => box.remove());
}
/* ---------- ширээ ширээгээр сугалах (слот машин) ---------- */
const RV = { paused: false, skip: false };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function hold() { while (RV.paused && !RV.skip) await sleep(120); }
function rvFoot(left) {
  const ab = $('#ab'); if (!ab) return;
  if (left != null) RV.left = left;
  ab.classList.add('live');
  ab.innerHTML = `<button class="btn" type="button" data-a="rvpause"${RV.skip ? ' disabled' : ''}>${RV.paused ? L('Үргэлжлүүлэх', 'Continue') : L('Түр зогсоох', 'Pause')}</button>
<p class="hint" role="status">${RV.skip ? L('Үлдсэнийг суулгаж байна...', 'Seating the rest...') : L(`Үлдсэн <b>${RV.left}</b> сурагч`, `<b>${RV.left}</b> students left`)}</p>
<button class="btn" type="button" data-a="rvskip"${RV.skip ? ' disabled' : ''}>${L('Үлдсэнийг шууд суулгах', 'Seat the rest now')}</button>`;
}
const deskName = (r, c) => EN ? `Column ${c + 1} · desk ${r + 1}` : `${c + 1}-р салаа · ${r + 1}-р ширээ`;
const faceTile = (s, extra = '') => `<i class="fc" style="--h:${dot(s.no)}">${faceImg(s)}</i>${extra}`;
// токеныг самбарын (панелын) нэг цэгээс эхлүүлэх параметр: дугуйн төв (tx,ty), дугуйн диаметр dia
function tokAt(tx, ty, dia) { const k = dia / (G.s * .76); return { x: tx - G.s * .5, y: ty - G.s * .53 + k * G.s * .13, a: 0, r: 0, k }; }
function rel(el) { const a = el.getBoundingClientRect(), b = room.getBoundingClientRect(); return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, w: a.width }; }

async function spinDesks(map, before, movers) {
  const msp = S.opt.speed;
  RV.paused = false; RV.skip = false;
  const moverIds = new Set(movers.map(s => s.id)), occ = {};
  Object.entries(map).forEach(([id, k]) => { if (k) occ[k] = id; });
  // ширээнүүд: урдаас хойш, зүүнээс баруун
  const desks = [];
  for (const k of allSeats()) {
    const [r, c] = parse(k), last = desks[desks.length - 1];
    if (!last || last.r !== r || last.c !== c) desks.push({ r, c, cells: [] });
    const id = occ[k];
    desks[desks.length - 1].cells.push({ k, id, type: !isOn(k) ? 'off' : !id ? 'empty' : moverIds.has(id) ? 'spin' : 'lock' });
  }
  const todo = shuffle(desks.filter(dk => dk.cells.some(c => c.type === 'spin'))); // ширээнүүдийг санамсаргүй дарааллаар
  let pool = shuffle(movers.map(s => s.id));
  $$('.seat.hit', room).forEach(e => e.classList.remove('hit'));
  $('#ringmsg') && ($('#ringmsg').hidden = true);

  // самбар (слот машин)
  const pn = d.createElement('div'); pn.className = 'reveal'; pn.setAttribute('aria-live', 'polite');
  room.appendChild(pn);
  const rem = () => parseFloat(getComputedStyle(d.documentElement).fontSize) || 16;
  const place = dk => {
    // CSS-тэй тааруулсан хэмжээ: дотор зай 1.3rem x2 + хүрээ, слотын хоорондын зай rw*.15
    const per = dk.cells.length, chrome = 2 * (1.3 * rem() + 6), unit = per + .15 * (per - 1);
    const leftFree = G.gx0 - 16, rightFree = G.W - G.gx1 - 16;
    const side = Math.max(leftFree, rightFree);
    let rw = Math.min(G.s * 2.6, (G.H - G.top) * .42, 280, Math.max(44, (G.W - 16 - chrome) / unit));
    const pw = n => (n + .15 * (n - 1)) * rw + chrome;
    let x, y = G.cy, overlay = false;
    if (side >= Math.min(pw(per), pw(1) + G.s * 2.2)) { rw = Math.min(rw, (side * .96 - chrome) / unit); x = leftFree >= rightFree ? (G.gx0 - 16) / 2 + 8 : G.gx1 + 8 + rightFree / 2; }
    else { overlay = true; x = G.W / 2; const dy = G.seats[dk.cells[0].k].y; y = dy < G.top + (G.H - G.top) / 2 ? G.H - (G.H - G.top) * .26 : G.top + (G.H - G.top) * .28; }
    pn.style.setProperty('--rw', rw + 'px'); pn.style.left = x + 'px'; pn.style.top = y + 'px';
    pn.classList.toggle('over', overlay);
    pn.dataset.x = x; pn.dataset.y = y;
    return rw;
  };
  // агуулга орсны дараа самбарыг өрөөний дотор багтаана
  // багтахгүй бол (хэвтээ утас гэх мэт) слотыг жижигрүүлнэ
  const keepIn = () => {
    const m = 6, maxW = G.W - m * 2, maxH = G.H - m * 2;
    let w = pn.offsetWidth, h = pn.offsetHeight;
    for (let z = 0; z < 4 && (w > maxW + 1 || h > maxH + 1); z++) {
      const rw = parseFloat(pn.style.getPropertyValue('--rw')), k = Math.min(maxW / w, maxH / h);
      if (rw <= 28) break;
      pn.style.setProperty('--rw', Math.max(28, rw * k * .97) + 'px');
      w = pn.offsetWidth; h = pn.offsetHeight;
    }
    const fx = (v, a, b) => a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));
    pn.style.left = fx(+pn.dataset.x, w / 2 + m, G.W - w / 2 - m) + 'px';
    pn.style.top = fx(+pn.dataset.y, h / 2 + m, G.H - h / 2 - m) + 'px';
    return parseFloat(pn.style.getPropertyValue('--rw'));
  };
  place(todo[0]);
  pn.innerHTML = `<p class="rv-h">${L('Сугалаа эхэллээ!', 'The draw begins!')}</p><div class="hat">${I('users')}</div>`;
  keepIn();
  pn.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'both' });
  rvFoot(movers.length);
  blip(0, 330, .25, .04, 'sine'); blip(.12, 440, .25, .035, 'sine');
  await sleep(200);
  // 1) бүх сурагч "малгай" руу орно
  const hc = rel(pn);
  await Promise.all(shuffle(movers).map((s, i) => {
    const t = toks.get(s.id); t.el.classList.add('fly');
    const to = tokAt(hc.x, hc.y, G.s * .3);
    const from = t.p; t.p = to;
    const an = t.el.animate([{ transform: tf(from), opacity: 1 }, { transform: tf(to), opacity: 0 }], { duration: 620 * msp, delay: Math.min(i * 16, 500) * msp, easing: 'cubic-bezier(.55,0,.6,1)', fill: 'both' });
    return an.finished.then(() => { t.el.style.transform = tf(to); t.el.style.opacity = 0; an.cancel(); }, () => { });
  }));

  // 2) ширээ бүрийг ээлжлэн сугална
  const E1 = bez(.12, .6, .18, 1), flights = [];
  for (let di = 0; di < todo.length; di++) {
    const dk = todo[di];
    if (RV.skip) break;
    await hold();
    // олон ширээтэй үед дунд хэсгийг хурдасгана: эхний 2, сүүлийн 2 ширээ бүтэн удаан
    const fast = todo.length > 10 && di >= 2 && di < todo.length - 2, ms2 = msp * (fast ? .5 : 1);
    let rw = place(dk);
    const spins = dk.cells.filter(c => c.type === 'spin');
    const title = (r, c) => deskName(r, c).split(' · ').map(t => `<i>${t}</i>`).join(' · ');
    pn.innerHTML = `<p class="rv-h"><span>${di + 1}/${todo.length}</span><em id="rvT">${title(dk.r, dk.c)}</em></p><div class="reels">${dk.cells.map((c, j) => `<div class="reel ${c.type}" data-j="${j}"><div class="win"><div class="strip"><div class="tile"><i class="fc none"></i></div></div></div><span class="who"></span></div>`).join('')}</div>`;
    rw = keepIn();
    // санамсаргүй салаа, ширээ: гэрэл үлдсэн ширээнүүдээр гүйж, сугалагдсан ширээн дээр зогсоно
    const left = todo.slice(di), tEl = $('#rvT');
    if (left.length > 1) {
      const n = fast ? 6 : 10;
      let prev = null, last = null;
      tEl.classList.add('roll');
      for (let h = 0; h < n && !RV.skip; h++) {
        let hd = h === n - 1 ? dk : left[rnd(left.length)];
        if (h < n - 1 && hd === last) hd = left[(left.indexOf(hd) + 1) % left.length];
        if (h === n - 2 && hd === dk) hd = left[(left.indexOf(dk) + 1) % left.length];
        last = hd;
        const el = room.querySelector(`[data-desk="${hd.r}-${hd.c}"]`);
        if (prev) prev.classList.remove('hop');
        if (el) el.classList.add('hop'); prev = el;
        tEl.innerHTML = title(hd.r, hd.c);
        blip(0, 880 + h * 45, .03, .03, 'square');
        await sleep((45 + h * h * 2.2) * ms2);
      }
      if (prev) prev.classList.remove('hop');
      tEl.classList.remove('roll'); tEl.innerHTML = title(dk.r, dk.c);
    }
    const de = room.querySelector(`[data-desk="${dk.r}-${dk.c}"]`); if (de) de.classList.add('now');
    blip(0, 1175, .12, .05, 'sine');
    // туузууд
    const anims = [];
    let si = 0;
    dk.cells.forEach((c, j) => {
      const reel = pn.querySelector(`[data-j="${j}"]`), strip = reel.querySelector('.strip'), who = reel.querySelector('.who');
      if (c.type === 'lock') { const s = byId(c.id); strip.innerHTML = `<div class="tile">${faceTile(s, I('lock', 'lk'))}</div>`; who.textContent = label(s); reel.classList.add('won'); return; }
      if (c.type !== 'spin') { strip.innerHTML = `<div class="tile"><i class="fc none"></i></div>`; who.textContent = c.type === 'off' ? L('Хаалттай', 'Closed') : L('Хоосон', 'Empty'); return; }
      const others = pool.filter(id => id !== c.id), n = 16 + si * 9;
      const ids = []; for (let q = 0; q < n; q++) ids.push(others.length ? others[rnd(others.length)] : c.id);
      ids.push(c.id); if (others.length) ids.push(others[rnd(others.length)]); // зогссоны доор дараагийнх нь харагдана
      strip.innerHTML = ids.map(id => `<div class="tile">${faceTile(byId(id))}</div>`).join('');
      const last = si === spins.length - 1, end = n, over = last && spins.length > 1 ? .55 : .2;
      const T = rw, du = (1500 + si * 1000 + (last && spins.length > 1 ? 600 : 0)) * ms2;
      const an = strip.animate([
        { transform: 'translateY(0px)', easing: 'cubic-bezier(.12,.6,.18,1)' },
        { transform: `translateY(${-(end + over) * T}px)`, offset: .86, easing: 'cubic-bezier(.45,0,.35,1)' },
        { transform: `translateY(${-end * T}px)` }], { duration: du, fill: 'both' });
      // тик дуу: нүүр бүр голын шугамыг давах үед
      if (ac()) for (let q = 1; q <= end; q++) {
        let lo = 0, hi = 1; for (let z = 0; z < 20; z++) { const m = (lo + hi) / 2; if (E1(m) * (end + over) < q) lo = m; else hi = m; }
        blip(hi * .86 * du / 1000, 1400 - si * 200, .02, .028, 'square');
      }
      anims.push(an.finished.then(() => {
        strip.style.transform = `translateY(${-end * T}px)`; an.cancel();
        reel.classList.add('won'); who.textContent = label(byId(c.id));
        blip(0, last ? 1046 : 784, .3, .06, 'sine');
      }, () => { }));
      si++;
    });
    await Promise.all(anims);
    pool = pool.filter(id => !spins.some(c => c.id === id));
    RV.left = pool.length; rvFoot();
    [523, 659, 784].forEach((f, i) => blip(.04 + i * .07, f, .3, .045, 'sine'));
    burst(rel(pn));
    await sleep(300 * ms2);
    // 3) шалгарсан хүмүүс ширээ рүүгээ нисэнэ (олон ширээтэй үед нисэж байх зуур дараагийн ширээг эхлүүлнэ)
    const flyP = Promise.all(spins.map((c, i) => {
      const reel = pn.querySelector(`[data-j="${dk.cells.indexOf(c)}"]`), fc = reel.querySelector('.tile:nth-last-child(2) .fc') || reel;
      const p0 = rel(fc), t = toks.get(c.id), from = tokAt(p0.x, p0.y, p0.w), q = seatP(c.k);
      const end = { ...q, a: 0, r: 0 }, mid = { x: (from.x + q.x) / 2, y: Math.min(from.y, q.y) - G.s * .8, a: 0, r: 0, k: 1.35 };
      t.p = q; reel.classList.add('gone');
      const an = t.el.animate([
        { transform: tf(from), opacity: 1 }, { transform: tf(mid), opacity: 1, offset: .45 },
        { transform: tf({ ...end, k: .82 }), opacity: 1, offset: .8 }, { transform: tf({ ...end, k: 1.1 }), opacity: 1, offset: .9 }, { transform: tf(end), opacity: 1 }],
        { duration: 820 * ms2, delay: i * 140 * ms2, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'both' });
      blip((i * 140 + 820 * .8) * ms2 / 1000, 620 + i * 120, .1, .05);
      return an.finished.then(() => {
        t.el.style.transform = tf(q); t.el.style.opacity = ''; an.cancel(); t.el.classList.remove('fly');
        const se = room.querySelector(`[data-seat="${c.k}"]`); if (se) { se.classList.remove('hit'); void se.offsetWidth; se.classList.add('hit'); }
      }, () => { });
    }));
    flights.push(flyP.then(() => { if (de) de.classList.remove('now'); }));
    if (fast) await sleep(150 * ms2);
    else { await flyP; await sleep(380 * ms2); }
  }
  await Promise.all(flights);

  // 4) "шууд" дарсан бол үлдсэнийг хурдан суулгана
  if (RV.skip) {
    rvFoot();
    const c0 = rel(pn), rest = [];
    todo.forEach(dk => dk.cells.forEach(c => { if (c.type === 'spin' && pool.includes(c.id)) rest.push(c); }));
    await Promise.all(rest.map((c, i) => {
      const t = toks.get(c.id), from = tokAt(c0.x, c0.y, G.s * .4), q = seatP(c.k);
      t.p = q;
      const an = t.el.animate([{ transform: tf(from), opacity: 0 }, { transform: tf({ ...q, k: 1.15 }), opacity: 1, offset: .75 }, { transform: tf(q), opacity: 1 }], { duration: 560, delay: i * 45, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' });
      return an.finished.then(() => { t.el.style.transform = tf(q); t.el.style.opacity = ''; an.cancel(); t.el.classList.remove('fly'); }, () => { });
    }));
  }
  pn.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }], { duration: 300, fill: 'both' }).finished.then(() => pn.remove());
  [660, 830, 990, 1320].forEach((f, i) => blip(.05 + i * .09, f, .35, .05, 'sine'));
  confetti();
  S.st.forEach(s => s.seat = map[s.id] || null);
  S.undo = before; S.last = Date.now();
  save();
  busy = false; app.classList.remove('busy'); $('#ab').classList.remove('live');
  toks.forEach(t => { t.el.style.opacity = ''; t.el.classList.remove('fly'); });
  if (pendingRender) { pendingRender = false; renderRoom(); } else { syncToks(false); status(); }
}
// жижиг өнгөт цаас (нэг ширээ сугалагдах бүрт)
function burst(c) {
  if (RM.matches) return;
  const box = d.createElement('div'); box.className = 'confetti'; room.appendChild(box);
  const all = [];
  for (let i = 0; i < 26; i++) {
    const e = d.createElement('i'); e.style.background = DOT[i % DOT.length]; if (i % 3 === 0) e.style.borderRadius = '50%'; box.appendChild(e);
    const a = Math.random() * Math.PI * 2, v = G.s * (1 + Math.random() * 1.6);
    all.push(e.animate([{ transform: `translate(${c.x}px,${c.y}px) rotate(0) scale(.5)`, opacity: 1 }, { transform: `translate(${c.x + Math.cos(a) * v}px,${c.y + Math.sin(a) * v + G.s * .6}px) rotate(${(Math.random() - .5) * 720}deg) scale(1)`, opacity: 0 }], { duration: 700 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' }).finished);
  }
  Promise.all(all).then(() => box.remove(), () => box.remove());
}
function undo() {
  if (busy || !S.undo) return;
  S.st.forEach(s => { if (s.id in S.undo) { s.seat = S.undo[s.id]; } });
  S.undo = null; normalize(); save(); syncToks(true); status();
  toast(L('Өмнөх суудлууд руугаа буцлаа.', 'Seats restored.'));
}

/* ---------- товшилт ---------- */
app.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b && !b.disabled) { act(b.dataset.a, b); return; }
  const tk = e.target.closest('.tok');
  const se = e.target.closest('.seat');
  if (busy) return;
  if (mode === 'edit' && se) { toggleSeat(se.dataset.seat); return; }
  if (mode === 'edit' && tk) { const s = byId(tk.dataset.id); if (s && s.seat) toggleSeat(s.seat); return; }
  if (mode === 'swap') {
    if (tk) { doSwap(swapFrom, tk.dataset.id, null); return; }
    if (se && !se.classList.contains('off')) { doSwap(swapFrom, null, se.dataset.seat); return; }
    return;
  }
  if (tk && tk.parentNode === room) openStudent(tk.dataset.id);
});
d.addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea')) e.preventDefault(); });
// нээлттэй цонхноос Tab гадагш гарахгүй
d.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const box = ['#modal', '#cam', '#sheet'].map(q => $(q)).find(x => x && !x.hidden); if (!box) return;
  const f = $$('button,input,select,a[href]', box).filter(x => !x.disabled && x.offsetParent); if (!f.length) return;
  const a = d.activeElement, edge = e.shiftKey ? f[0] : f[f.length - 1];
  if (!box.contains(a) || a === edge) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
});
d.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('#modal').hidden) return modalDone(false);
  if (!$('#cam').hidden) return camClose();
  if (!$('#sheet').hidden) return closeSheet();
  if (mode) { mode = ''; swapFrom = null; renderRoom(); }
});

function act(a, b) {
  if (busy && !['rvpause', 'rvskip', 'fs'].includes(a)) return; // сугалааны үед гараас (Enter) ч бусад товч ажиллахгүй
  switch (a) {
    case 'spin': return spin();
    case 'undo': return undo();
    case 'cam': return camOpen();
    case 'roster': return openRoster();
    case 'set': return openSettings();
    case 'fs': return toggleFs();
    case 'lang': EN = !EN; try { localStorage.setItem('eg-lang', EN ? 'en' : 'mn'); } catch (e) { } return relang();
    case 'close': return closeSheet();
    case 'bycount': return byCount();
    case 'editdone': mode = ''; save(); return renderRoom();
    case 'mode-desk': case 'mode-all': S.opt.mode = a.slice(5); save(); return status();
    case 'rvpause': RV.paused = !RV.paused; return rvFoot();
    case 'rvskip': RV.skip = true; RV.paused = false; return rvFoot();
    case 'swapcancel': mode = ''; swapFrom = null; syncToks(false); return status();
  }
}
function relang() {
  d.documentElement.lang = EN ? 'en' : 'mn';
  d.title = className() + L(' · Суудал солих | ELITE GAME$', ' · Seat shuffle | ELITE GAME$');
  applyTheme();
  const sh = $('#sheet'), which = sh && !sh.hidden ? sh.dataset.k : '', sid = sh && sh.dataset.id;
  if ($('#cam') && !$('#cam').hidden) camClose();
  shell(); renderRoom();
  if (which === 'roster') openRoster(); else if (which === 'set') openSettings(); else if (which === 'st') openStudent(sid);
}
function applyTheme() {
  d.documentElement.dataset.theme = S.opt.theme;
  const m = $('meta[name=theme-color]'); if (m) m.content = getComputedStyle(d.documentElement).getPropertyValue('--bg').trim() || '#fff4dc';
}
function toggleFs() {
  const el = d.documentElement;
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  } catch (e) { toast(L('Энэ хөтөч бүтэн дэлгэцийг дэмжихгүй байна.', 'This browser does not support full screen.')); }
}
d.addEventListener('fullscreenchange', () => { const b = $('[data-a="fs"]'); if (b) b.innerHTML = I(d.fullscreenElement ? 'fsx' : 'fs'); });

function toggleSeat(k) {
  const i = S.lay.off.indexOf(k);
  if (i >= 0) S.lay.off.splice(i, 1);
  else {
    if (onSeats().length - 1 < S.st.length) { toast(L('Суудал сурагчдын тооноос цөөн болох тул хаах боломжгүй.', 'Cannot close it: there would be fewer seats than students.')); return; }
    S.lay.off.push(k);
  }
  const was = S.st.filter(s => s.seat === k);
  normalize();
  // хаасан суудалд сууж байсан сурагчийг урдаас эхлэн эхний сул суудалд шилжүүлнэ
  const used = new Set(S.st.map(s => s.seat).filter(Boolean));
  was.forEach(s => { const f = onSeats().find(x => !used.has(x)); if (f) { s.seat = f; used.add(f); } });
  save();
  const se = room.querySelector(`[data-seat="${k}"]`); if (se) se.classList.toggle('off', S.lay.off.includes(k));
  syncToks(true); status();
}
function doSwap(a, b, seat) {
  const A = byId(a); if (!A) return;
  if (b === a) { mode = ''; swapFrom = null; syncToks(false); status(); return; }
  const prev = {}; S.st.forEach(s => prev[s.id] = s.seat);
  if (b) { const B = byId(b); if (!B) return; [A.seat, B.seat] = [B.seat, A.seat]; if (!A.seat) A.lock = false; if (!B.seat) B.lock = false; }
  else { const occ = S.st.find(s => s.seat === seat); if (occ) { occ.seat = A.seat; } A.seat = seat; }
  S.undo = prev; mode = ''; swapFrom = null; normalize(); save(); syncToks(true); status();
}

/* ---------- хажуугийн самбар ---------- */
let lastFocus = null;
function openSheet(k, html, id) {
  const sh = $('#sheet');
  if (sh.hidden) lastFocus = d.activeElement;
  const keep = !sh.hidden && sh.dataset.k === k && sh.dataset.id === (id || '') ? ($('.sh-in', sh) || {}).scrollTop || 0 : 0;
  sh.dataset.k = k; sh.dataset.id = id || '';
  sh.innerHTML = `<div class="sh-in">${html}</div>`;
  if (keep) $('.sh-in', sh).scrollTop = keep;
  sh.hidden = false; $('#scrim').hidden = false;
  requestAnimationFrame(() => { sh.classList.add('on'); $('#scrim').classList.add('on'); });
  if (!keep) { const f = $('[data-a="close"]', sh); f && f.focus({ preventScroll: true }); }
}
function closeSheet() {
  const sh = $('#sheet'); if (sh.hidden) return;
  sh.classList.remove('on'); $('#scrim').classList.remove('on');
  setTimeout(() => { if (!sh.classList.contains('on')) { sh.hidden = true; $('#scrim').hidden = true; sh.innerHTML = ''; } }, 260);
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}
app.addEventListener('pointerdown', e => { if (e.target.id === 'scrim') closeSheet(); });
const head = t => `<div class="sh-h"><h2 id="shT">${t}</h2><button class="ib sq" type="button" data-a="close" aria-label="${L('Хаах', 'Close')}">${I('x')}</button></div>`;

function openRoster() {
  const n = S.st.length;
  const cards = S.st.map(s => `<li data-id="${s.id}"><i class="fc" style="--h:${dot(s.no)}">${faceImg(s)}</i>
<input type="text" value="${esc(s.name || '')}" placeholder="#${s.no}" maxlength="24" aria-label="${L('Нэр', 'Name')} #${s.no}" enterkeyhint="done" autocomplete="off">
<button class="ib sq sm" type="button" data-del="${s.id}" aria-label="${L('Хасах', 'Remove')} ${esc(label(s))}">${I('x')}</button></li>`).join('');
  const exp = S.expect ? (n === S.expect ? `<span class="ok">${L('Бүгд бүртгэгдсэн', 'Everyone registered')}</span>` : `<span class="bad">${n < S.expect ? L(`${S.expect - n} сурагч дутуу`, `${S.expect - n} missing`) : L(`${n - S.expect} илүү`, `${n - S.expect} extra`)}</span>`) : '';
  openSheet('roster', `${head(L('Сурагчид', 'Students'))}
<p class="big-n"><b>${n}</b> ${L('сурагч', 'students')}${S.expect ? ` / ${S.expect}` : ''} ${exp}</p>
<div class="row"><button class="btn pri" type="button" data-a="cam">${I('cam')}<span>${L('Камераар нэмэх', 'Add with camera')}</span></button><button class="btn" type="button" data-r="add">${I('plus')}<span>${L('Гараар нэмэх', 'Add manually')}</span></button></div>
${n ? `<p class="mut">${L('Нэрийг нь бичиж өгвөл картан дээр харагдана. Бичихгүй бол дугаараар нь харуулна.', 'Type a name to show it on the card. Otherwise the number is shown.')}</p><ul class="roster">${cards}</ul>` : `<p class="mut">${L('Одоогоор сурагч бүртгээгүй байна.', 'No students registered yet.')}</p>`}
<label class="tg"><input type="checkbox" data-o="save"${S.opt.save ? ' checked' : ''}><span><b>${L('Энэ дэлгэц дээр хадгалах', 'Keep on this screen')}</b><small>${L('Асаавал дараагийн хичээл дээр дахин бүртгэх шаардлагагүй. Унтраалттай бол хөтчийн цонхыг хаахад зураг, нэр устна.', 'If on, you do not need to register again next lesson. If off, photos and names are deleted when the browser window is closed.')}</small></span></label>
${n ? `<button class="btn danger" type="button" data-r="clear">${I('trash')}<span>${L('Бүх сурагчийг устгах', 'Delete all students')}</span></button>` : ''}
<p class="note">${L('Зураг, нэр зөвхөн энэ төхөөрөмжийн хөтөч дотор хадгалагдана. eegs.blog болон өөр хаашаа ч илгээгдэхгүй. Нүүрийг хэн болохыг таньдаггүй, зөвхөн хаана байгааг олж жижиг зураг болгон хайчилдаг.', 'Photos and names are kept only in this device\'s browser and are never sent to eegs.blog or anywhere else. Faces are not identified; they are only located and cropped into small pictures.')}</p>`);
}
function openSettings() {
  const st = (k, v, a, b) => `<div class="step" data-k="${k}" data-min="${a}" data-max="${b}"><button class="ib sq" type="button" data-st="-1" aria-label="−">−</button><output>${v}</output><button class="ib sq" type="button" data-st="1" aria-label="+">+</button></div>`;
  const tg = (k, mn, en, smn, sen) => `<label class="tg"><input type="checkbox" data-o="${k}"${S.opt[k] ? ' checked' : ''}><span><b>${L(mn, en)}</b><small>${L(smn, sen)}</small></span></label>`;
  const cols = S.lay.cols.map((c, i) => `<div class="colc"><b>${EN ? 'Column ' + (i + 1) : (i + 1) + '-р салаа'}</b>
<span>${L('Ширээ', 'Desks')}</span>${st('n:' + i, c.n, 1, 12)}<span>${L('Хүн / ширээ', 'Per desk')}</span>${st('per:' + i, c.per, 1, 3)}</div>`).join('');
  openSheet('set', `${head(L('Тохиргоо', 'Settings'))}
<h3>${L('Ангийн нэр', 'Class name')}</h3>
<input class="in" type="text" data-cname value="${esc(S.opt.name)}" placeholder="${L('10Б анги', 'Class 10B')}" maxlength="24" autocomplete="off" enterkeyhint="done" aria-label="${L('Ангийн нэр', 'Class name')}">
<h3>${L('Өнгө', 'Colours')}</h3>
<div class="themes">${THEMES.map(t => `<button type="button" class="th th-${t[0]}" data-theme="${t[0]}" aria-pressed="${S.opt.theme === t[0]}"><i></i><span>${L(t[1], t[2])}</span></button>`).join('')}</div>
<h3>${L('Ширээний байршил', 'Desk layout')}</h3>
<p class="mut">${L('Салаа бүрт урдаас хойш хэдэн ширээ байгааг тохируулна. Зүүн талын салаа нь самбар руу харахад зүүн гар талд байна.', 'Set how many desks each column has, front to back. The left column is on the left when facing the board.')}</p>
<div class="cols">${cols}</div>
<div class="row"><button class="btn" type="button" data-r="addcol"${S.lay.cols.length >= 6 ? ' disabled' : ''}>${I('plus')}<span>${L('Салаа нэмэх', 'Add column')}</span></button><button class="btn" type="button" data-r="delcol"${S.lay.cols.length <= 1 ? ' disabled' : ''}>${I('x')}<span>${L('Салаа хасах', 'Remove column')}</span></button></div>
<p class="mut">${L(`Нийт ${onSeats().length} суудал`, `${onSeats().length} seats in total`)}${S.lay.off.length ? L(` (${S.lay.off.length} хаалттай)`, ` (${S.lay.off.length} closed)`) : ''}</p>
<button class="btn" type="button" data-r="edit">${I('seat')}<span>${L('Тусдаа суудал хаах / нээх', 'Close / open single seats')}</span></button>
${tg('side', 'Хажуу харагдац, том суудал', 'Side view, bigger seats', 'Самбарыг зүүн талд харуулна. Ширээ олонтой ангид суудал, нүүр нь том харагдана.', 'Shows the board on the left. Seats and faces are bigger in classes with many rows.')}
<div class="grid2 mt"><span>${L('Ангийн сурагчийн тоо', 'Students in class')}<small>${L('Бүртгэл дутуу эсэхийг шалгахад хэрэглэнэ. 0 = шалгахгүй', 'Used to check the registration is complete. 0 = no check')}</small></span>${st('expect', S.expect, 0, 60)}</div>
<h3>${L('Эргэлтийн хурд', 'Spin speed')}</h3>
<div class="seg wide">${[[0.6, 'Хурдан', 'Fast'], [1, 'Энгийн', 'Normal'], [1.5, 'Удаан', 'Slow']].map(x => `<button type="button" data-speed="${x[0]}" aria-pressed="${S.opt.speed === x[0]}">${L(x[1], x[2])}</button>`).join('')}</div>
<h3>${L('Солих дүрэм', 'Shuffle rules')}</h3>
${tg('fresh', 'Хүн бүр шинэ суудалд', 'Everyone gets a new seat', 'Өмнөх суудалдаа болон өмнөх хамт суусан хүнтэйгээ дахин таарахгүй байхыг хичээнэ.', 'Tries to avoid the same seat and the same desk partner as last time.')}
${tg('front', 'Урдаас нь дүүргэх', 'Fill from the front', 'Сурагч суудлаас цөөн бол хоосон суудал арын эгнээнд үлдэнэ.', 'If there are fewer students than seats, the empty seats stay at the back.')}
${tg('sound', 'Дуу', 'Sound', 'Эргэх, суух үеийн богино дуу.', 'Short sounds while spinning and seating.')}
<p class="note">${L('Түгжсэн сурагч (жишээ нь нүдний хараа муу) солилтын үед байрандаа үлдэнэ. Түгжихийн тулд сурагчийн карт дээр дарна.', 'A locked student (for example with poor eyesight) stays in place when shuffling. Tap a student card to lock it.')}</p>`);
}
function openStudent(id) {
  const s = byId(id); if (!s) return;
  openSheet('st', `${head(L('Сурагч', 'Student'))}
<div class="stu"><i class="fc xl" style="--h:${dot(s.no)}">${faceImg(s)}</i>
<div><p class="mut">#${s.no}${s.seat ? ' · ' + seatName(s.seat) : ' · ' + L('суудалгүй', 'no seat')}</p>
<input class="in" type="text" data-name="${s.id}" value="${esc(s.name || '')}" placeholder="${L('Нэр бичих', 'Type a name')}" maxlength="24" aria-label="${L('Нэр', 'Name')}" autocomplete="off" enterkeyhint="done"></div></div>
<div class="col">
${s.seat ? `<button class="btn${s.lock ? ' pri' : ''}" type="button" data-r="lock" data-id="${s.id}" aria-pressed="${!!s.lock}">${I('lock')}<span>${s.lock ? L('Түгжээтэй: дарж түгжээг авна', 'Locked: tap to unlock') : L('Энэ суудалд түгжих', 'Lock to this seat')}</span></button>` : ''}
<button class="btn" type="button" data-r="swap" data-id="${s.id}">${I('swap')}<span>${L('Өөр суудал руу шилжүүлэх', 'Move to another seat')}</span></button>
<button class="btn danger" type="button" data-r="del" data-id="${s.id}">${I('trash')}<span>${L('Жагсаалтаас хасах', 'Remove from the list')}</span></button></div>`, id);
}

// самбар доторх үйлдлүүд
app.addEventListener('click', async e => {
  const sh = e.target.closest('#sheet'); if (!sh) return;
  const st = e.target.closest('[data-st]');
  if (st) {
    const w = st.closest('.step'), k = w.dataset.k, d1 = +st.dataset.st;
    if (k === 'expect') S.expect = clamp(S.expect + d1, 0, 60);
    else {
      const [f, i] = k.split(':'), col = S.lay.cols[+i];
      const old = col[f]; col[f] = clamp(old + d1, +w.dataset.min, +w.dataset.max);
      if (col[f] === old) return;
      if (onSeats().length < S.st.length && col[f] < old) { col[f] = old; toast(L('Суудал сурагчдын тооноос цөөн болох тул багасгах боломжгүй.', 'Cannot reduce: there would be fewer seats than students.')); return; }
    }
    normalize(); save(); renderRoom(); openSettings(); return;
  }
  const th = e.target.closest('.th[data-theme]');
  if (th) { S.opt.theme = th.dataset.theme; applyTheme(); save(); openSettings(); return; }
  const sp = e.target.closest('[data-speed]');
  if (sp) { S.opt.speed = +sp.dataset.speed; save(); openSettings(); return; }
  const r = e.target.closest('[data-r]'); if (!r) {
    const del = e.target.closest('[data-del]');
    if (del) { const s = byId(del.dataset.del); if (s && await ask(L(`${esc(label(s))}-г жагсаалтаас хасах уу?`, `Remove ${esc(label(s))} from the list?`), L('Хасах', 'Remove'))) { removeStudent(s.id); openRoster(); } }
    return;
  }
  const id = r.dataset.id, s = id && byId(id);
  switch (r.dataset.r) {
    case 'add': addManual(1); openRoster(); toast(L('Шинэ сурагч нэмэгдлээ.', 'Student added.')); break;
    case 'clear': if (await ask(L(`Бүх ${S.st.length} сурагчийн зураг, нэрийг устгах уу? Үүнийг буцаах боломжгүй.`, `Delete photos and names of all ${S.st.length} students? This cannot be undone.`), L('Устгах', 'Delete'))) { S.st = []; S.undo = null; S.last = 0; save(); closeSheet(); renderRoom(); toast(L('Бүх мэдээлэл устлаа.', 'Everything was deleted.')); } break;
    case 'edit': closeSheet(); mode = 'edit'; renderRoom(); break;
    case 'addcol': if (S.lay.cols.length < 6) { const l = S.lay.cols[S.lay.cols.length - 1]; S.lay.cols.push({ n: l.n, per: l.per }); normalize(); save(); renderRoom(); openSettings(); } break;
    case 'delcol': if (S.lay.cols.length > 1) {
      const c = S.lay.cols.pop();
      if (onSeats().length < S.st.length) { S.lay.cols.push(c); toast(L('Суудал сурагчдын тооноос цөөн болох тул хасах боломжгүй.', 'Cannot remove: there would be fewer seats than students.')); break; }
      normalize(); save(); renderRoom(); openSettings();
    } break;
    case 'lock': if (s) { s.lock = !s.lock; save(); syncToks(false); openStudent(id); } break;
    case 'swap': if (s) { closeSheet(); mode = 'swap'; swapFrom = id; syncToks(false); status(); } break;
    case 'del': if (s && await ask(L(`${esc(label(s))}-г жагсаалтаас хасах уу?`, `Remove ${esc(label(s))} from the list?`), L('Хасах', 'Remove'))) { removeStudent(id); closeSheet(); } break;
  }
});
app.addEventListener('change', e => {
  const o = e.target.closest('[data-o]');
  if (o) {
    S.opt[o.dataset.o] = o.checked;
    if (o.dataset.o === 'save' && !o.checked) { try { localStorage.removeItem(ST_KEY); } catch (_) { } }
    save(); if (o.dataset.o === 'side') renderRoom();
    if (o.dataset.o === 'sound' && o.checked) blip(0, 880, .12, .05, 'sine');
    return;
  }
  if (e.target.matches('[data-cname]')) { S.opt.name = e.target.value.trim().slice(0, 24); save(); const b = $('.brand b'); if (b) b.textContent = className(); d.title = className() + L(' · Суудал солих | ELITE GAME$', ' · Seat shuffle | ELITE GAME$'); const h = $('.tb h1'); if (h) h.textContent = className() + L(' · Суудал солих', ' · Seat shuffle'); return; }
  const inp = e.target.closest('.roster input, [data-name]');
  if (inp) {
    const id = inp.dataset.name || inp.closest('li').dataset.id, s = byId(id); if (!s) return;
    s.name = inp.value.trim().slice(0, 24); save(); syncToks(false);
  }
});
app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.roster input, [data-name], [data-cname]')) e.target.blur(); });

function removeStudent(id) { S.st = S.st.filter(s => s.id !== id); S.undo = null; save(); syncToks(true); status(); }
function nextNo() { return S.st.reduce((m, s) => Math.max(m, s.no || 0), 0) + 1; }
function addManual(n) { let no = nextNo(); for (let i = 0; i < n; i++) S.st.push({ id: uid(), no: no++, name: '', face: null, seat: null, lock: false }); save(); syncToks(true); status(); }
async function byCount() {
  let v = S.expect || 31;
  const ok = await ask(`<p>${L('Ангид хэдэн сурагч байгаа вэ? Сурагч бүрт дугаар өгнө. Дараа нь нэрийг нь бичиж болно.', 'How many students are in the class? Each gets a number; you can type names later.')}</p>
<div class="step big" data-k="cnt" data-min="1" data-max="60"><button class="ib sq" type="button" data-mst="-1" aria-label="−">−</button><output id="cnt">${v}</output><button class="ib sq" type="button" data-mst="1" aria-label="+">+</button></div>`, L('Үүсгэх', 'Create'), m => {
    m.addEventListener('click', e => { const b = e.target.closest('[data-mst]'); if (!b) return; v = clamp(v + +b.dataset.mst, 1, 60); $('#cnt', m).textContent = v; });
  });
  if (!ok) return;
  if (v > onSeats().length) { toast(L(`${v} сурагчид ${onSeats().length} суудал хүрэлцэхгүй. Тохиргооноос ширээ нэмнэ үү.`, `${onSeats().length} seats are not enough for ${v} students. Add desks in Settings.`)); }
  addManual(v); S.expect = S.st.length; save(); status(); // багш ангийн тоог өөрөө хэлсэн тул "дутуу" гэж анхааруулахгүй
}

/* ---------- асуулт цонх ---------- */
let modalRes = null;
function ask(html, ok, init) {
  const m = $('#modal');
  m.innerHTML = `<div class="box" role="alertdialog" aria-modal="true" aria-labelledby="mMsg"><div class="msg" id="mMsg">${html.startsWith('<') ? html : `<p>${html}</p>`}</div><div class="row"><button class="btn" type="button" data-m="0">${L('Болих', 'Cancel')}</button><button class="btn pri" type="button" data-m="1">${ok}</button></div></div>`;
  m.hidden = false; if (init) init(m.firstElementChild);
  $('[data-m="1"]', m).focus();
  return new Promise(r => { modalRes = r; });
}
function modalDone(v) { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; const r = modalRes; modalRes = null; r && r(v); }
d.addEventListener('click', e => { const b = e.target.closest('#modal [data-m]'); if (b) modalDone(b.dataset.m === '1'); });

let toastT = 0;
function toast(t) { const e = $('#toast'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200); }

/* =====================================================================
   КАМЕР: шууд харагдац -> 3-2-1 -> зураг -> нүүр илрүүлэх -> шалгах -> бүртгэх
   ===================================================================== */
const SURE = .72;
let W8 = null, w8State = '', w8Id = 0, w8Wait = {}, stream = null, camState = '', liveW = 1280, liveT = 0, cap = null, found = [], camMode = 'replace';

function worker() {
  if (W8) return W8;
  try { W8 = new Worker(BASE + 'det.js?v=' + (d.documentElement.dataset.v || ''), { type: 'module' }); }
  catch (e) { w8State = 'err'; return null; }
  w8State = 'loading';
  W8.onmessage = e => {
    const m = e.data;
    if (m.t === 'ready') { w8State = 'ready'; camMsg(); }
    else if (m.t === 'err' && m.id == null) { w8State = 'err'; camMsg(); }
    else if (m.t === 'prog') { const p = $('#camProg'); if (p) p.style.transform = `scaleX(${m.p})`; }
    else if ((m.t === 'res' || m.t === 'err') && w8Wait[m.id]) { w8Wait[m.id](m); delete w8Wait[m.id]; if (m.t === 'err') { w8State = 'err'; camMsg(); } }
  };
  W8.onerror = () => { w8State = 'err'; camMsg(); Object.values(w8Wait).forEach(f => f({ t: 'err' })); w8Wait = {}; };
  W8.postMessage({ t: 'init' });
  return W8;
}
function detect(bmp, maxW, whole, rot) {
  const w = worker();
  if (!w || w8State === 'err') { bmp.close && bmp.close(); return Promise.resolve({ t: 'err' }); }
  const id = ++w8Id;
  return new Promise(r => { w8Wait[id] = r; w.postMessage({ t: 'det', id, bmp, maxW, whole, rot: !!rot }, [bmp]); });
}

function camShell() {
  const c = $('#cam');
  c.innerHTML = `<div class="cam-h"><button class="ib sq" type="button" data-c="close" aria-label="${L('Хаах', 'Close')}">${I('back')}</button><h2>${L('Камераар бүртгэх', 'Register with camera')}</h2><span class="chip big" id="camN"></span><button class="ib" type="button" data-c="mirror" aria-label="${L('Толин тусгал', 'Mirror')}" aria-pressed="false">${I('mirror')}<span>${L('Толин тусгал', 'Mirror')}</span></button><button class="ib" type="button" data-c="rot" aria-label="${L('Доош нь эргүүлэх', 'Turn upside down')}" aria-pressed="${!!S.cam.rot}">${I('rot')}<span>${L('Доош нь эргүүлэх', 'Turn upside down')}</span></button><select id="camSel" aria-label="${L('Камер сонгох', 'Choose camera')}" hidden></select></div>
<div class="cam-v" id="camV"><div class="mir" id="mir"><video id="vid" playsinline muted autoplay></video><canvas id="ov"></canvas></div><div class="cd" id="cd" aria-live="assertive"></div><div class="flash" id="flash"></div><div class="cam-m" id="camM"></div></div>
<div class="cam-f" id="camF"></div>`;
}
async function camOpen() {
  if (busy) return;
  closeSheet(); mode = ''; swapFrom = null;
  const c = $('#cam'); camShell(); c.hidden = false; app.classList.add('camon');
  worker();
  camState = 'ask'; camFoot(); camMsg();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camState = 'nocam'; camFoot(); camMsg(); return; }
  await camStart();
}
async function camStart(devId) {
  stopStream();
  const v = { width: { ideal: 2560 }, height: { ideal: 1440 } }; // илрүүлэгч 2560 хүртэл ажилладаг; 4K кадр RAM их иддэг
  if (devId) v.deviceId = { exact: devId }; else v.facingMode = 'user';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: v });
  } catch (e) {
    if (!devId && e && e.name === 'OverconstrainedError') { try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true }); } catch (e2) { e = e2; } }
    if (!stream) { camState = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : e && e.name === 'NotFoundError' ? 'nocam' : 'camerr'; camFoot(); camMsg(); return; }
  }
  if ($('#cam').hidden) { stopStream(); return; }
  const vid = $('#vid'); vid.srcObject = stream;
  try { await vid.play(); } catch (e) { }
  await new Promise(r => vid.videoWidth ? r() : vid.addEventListener('loadedmetadata', r, { once: true }));
  try {
    const tr = stream.getVideoTracks()[0], fm = (tr.getSettings && tr.getSettings().facingMode) || '', lb = (tr.label || '').toLowerCase();
    autoMirror = fm === 'user' || (!fm && /front|user|facetime/.test(lb));
  } catch (e) { autoMirror = false; }
  camState = 'live'; fitCam(); camFoot(); camMsg(); camView(); liveLoop();
  try {
    const ds = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'videoinput');
    const sel = $('#camSel');
    if (sel && ds.length > 1) {
      const cur = stream.getVideoTracks()[0].getSettings().deviceId;
      sel.innerHTML = ds.map((x, i) => `<option value="${esc(x.deviceId)}"${x.deviceId === cur ? ' selected' : ''}>${esc(x.label || L('Камер ', 'Camera ') + (i + 1))}</option>`).join('');
      sel.hidden = false; sel.onchange = () => { camState = 'ask'; camFoot(); camMsg(); camStart(sel.value); };
    }
  } catch (e) { }
}
// урд камер бол толин тусгал (selfie шиг), арын/USB камер бол жинхэнэ байдлаар. Багш гараар сольж болно.
let autoMirror = false;
const mirrorOn = () => S.cam.mirror == null ? autoMirror : !!S.cam.mirror;
function camView() {
  const m = $('#mir'), v = $('#vid'); if (!m) return;
  m.classList.toggle('flip', mirrorOn());
  if (v) v.style.transform = S.cam.rot ? 'rotate(180deg)' : '';
  const bm = $('[data-c="mirror"]'), br = $('[data-c="rot"]');
  if (bm) bm.setAttribute('aria-pressed', mirrorOn());
  if (br) { br.setAttribute('aria-pressed', !!S.cam.rot); br.disabled = camState !== 'live'; }
}
function stopStream() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
// камер хаахад нүүр илрүүлэгчийг бүрэн унтрааж, түүний санах ойг (хэдэн арван MB) чөлөөлнө
function freeWorker() {
  if (!W8) return;
  try { W8.terminate(); } catch (e) { }
  W8 = null; w8State = ''; Object.values(w8Wait).forEach(f => f({ t: 'err' })); w8Wait = {};
}
function camClose() {
  camState = ''; stopStream(); freeWorker();
  if (cap) cap.width = cap.height = 1;
  cap = null; found = [];
  const c = $('#cam'); c.hidden = true; c.innerHTML = ''; app.classList.remove('camon');
}
// видео/зургийг харагдах талбайд багтаана
function fitCam() {
  const v = $('#camV'), m = $('#mir'); if (!v || !m) return;
  const iw = cap ? cap.width : $('#vid').videoWidth, ih = cap ? cap.height : $('#vid').videoHeight; if (!iw) return;
  const k = Math.min(v.clientWidth / iw, v.clientHeight / ih), w = Math.floor(iw * k), h = Math.floor(ih * k);
  m.style.width = w + 'px'; m.style.height = h + 'px';
  const ov = $('#ov'); if (ov) { const dpr = Math.min(2, devicePixelRatio || 1); ov.width = w * dpr; ov.height = h * dpr; }
}
addEventListener('resize', () => { if (!$('#cam').hidden) { fitCam(); if (camState === 'live') drawLive(lastLive); } });

let lastLive = [];
let liveId = 0;
async function liveLoop(id = ++liveId) { // шинээр эхлэхэд өмнөх давталт зогсоно (хоёр зэрэг ажиллахгүй)
  if (id !== liveId || camState !== 'live' || d.hidden) return;
  const vid = $('#vid');
  if (vid && vid.readyState >= 2 && w8State === 'ready') {
    let bmp = null;
    const rw = Math.min(liveW, vid.videoWidth), rh = Math.round(rw * vid.videoHeight / vid.videoWidth);
    try { bmp = await createImageBitmap(vid, { resizeWidth: rw, resizeHeight: rh, resizeQuality: 'medium' }); } catch (e) { try { bmp = await createImageBitmap(vid); } catch (e2) { } }
    if (bmp) {
      const bw = bmp.width, bh = bmp.height, r = await detect(bmp, liveW, false, S.cam.rot);
      if (id !== liveId || camState !== 'live') return;
      if (r.t === 'res') {
        liveT = liveT ? liveT * .7 + r.ms * .3 : r.ms;
        if (liveW > 640 && liveT > 450) liveW = 640;       // удаан төхөөрөмж дээр хөнгөн горим
        lastLive = r.boxes.map(b => [b[0] / bw, b[1] / bh, b[2] / bw, b[3] / bh, b[4]]);
        drawLive(lastLive);
      }
    }
  }
  setTimeout(liveLoop, 90, id);
}
function drawLive(bx) {
  const ov = $('#ov'); if (!ov) return;
  const g = ov.getContext('2d'), W = ov.width, H = ov.height, n = bx.filter(b => b[4] >= SURE).length;
  g.clearRect(0, 0, W, H);
  g.lineWidth = Math.max(3, W / 380);
  for (const b of bx) {
    g.strokeStyle = b[4] >= SURE ? '#ffc233' : 'rgba(255,255,255,.6)';
    g.setLineDash(b[4] >= SURE ? [] : [6, 6]);
    g.strokeRect(b[0] * W, b[1] * H, b[2] * W, b[3] * H);
  }
  const cn = $('#camN'); if (cn && camState === 'live') cn.innerHTML = `${L('Камерт', 'In view')}: <b>${n}</b>`;
}
document.addEventListener('visibilitychange', () => { if (!d.hidden && camState === 'live') liveLoop(); });

function camMsg() {
  const m = $('#camM'); if (!m) return;
  let t = '';
  if (camState === 'ask') t = `<p>${L('Камер ашиглахыг зөвшөөрнө үү.', 'Please allow the camera.')}</p><p class="mut">${L('Хөтөч зөвшөөрөл асуувал "Allow" / "Зөвшөөрөх" дарна.', 'If the browser asks, press "Allow".')}</p>`;
  else if (camState === 'denied') t = `<p>${L('Камерын зөвшөөрөл өгөөгүй байна.', 'Camera permission was not given.')}</p><p class="mut">${L('Хаягийн мөрний зүүн талын түгжээ дүрс дээр дарж Camera-г Allow болгоод дахин оролдоно уу. Эсвэл камергүйгээр тоогоор бүртгэж болно.', 'Tap the lock icon at the left of the address bar, set Camera to Allow and try again. Or register by number without a camera.')}</p>`;
  else if (camState === 'nocam') t = `<p>${L('Камер олдсонгүй.', 'No camera found.')}</p><p class="mut">${L('Дэлгэцийн камер асаалттай, өөр апп ашиглаагүй эсэхийг шалгана уу. Эсвэл камергүйгээр тоогоор бүртгэж болно.', 'Check the camera is on and not used by another app. Or register by number without a camera.')}</p>`;
  else if (camState === 'camerr') t = `<p>${L('Камерыг асааж чадсангүй.', 'Could not start the camera.')}</p><p class="mut">${L('Камерыг өөр апп ашиглаж байж магадгүй. Тэр аппыг хаагаад дахин оролдоно уу.', 'Another app may be using the camera. Close it and try again.')}</p>`;
  else if (camState === 'live' && w8State === 'loading') t = `<p class="pill">${L('Нүүр илрүүлэгчийг ачаалж байна...', 'Loading the face detector...')}</p>`;
  else if (camState === 'live' && w8State === 'err') t = `<p class="pill">${L('Нүүр илрүүлэгч ачаалагдсангүй. Зураг авсны дараа нүүр бүр дээр дарж гараар нэмж болно.', 'The face detector did not load. After taking the photo you can tap each face to add it.')}</p>`;
  else if (camState === 'busy') t = `<p class="pill">${L('Нүүрүүдийг хайж байна...', 'Finding faces...')}</p><div class="prog"><i id="camProg"></i></div>`;
  m.innerHTML = t; m.className = 'cam-m' + (/ask|denied|nocam|camerr/.test(camState) ? ' center' : '');
}
function camFoot() {
  const f = $('#camF'); if (!f) return;
  const retry = `<button class="btn" type="button" data-c="retry">${L('Дахин оролдох', 'Try again')}</button>`;
  const bycount = `<button class="btn" type="button" data-c="bycount">${L('Камергүйгээр, тоогоор', 'Without camera, by number')}</button>`;
  if (/denied|nocam|camerr/.test(camState)) f.innerHTML = `<p class="hint"></p>${bycount}${retry}`;
  else if (camState === 'ask' || camState === 'busy') f.innerHTML = `<p class="hint"></p>`;
  else if (camState === 'live') f.innerHTML = `<p class="hint">${L('Бүх сурагч камер руу харж, нүүрээ гар, үс, номоор бүү далдлаарай. Ар талынхан харагдахаар бага зэрэг өндийнө.', 'Everyone looks at the camera without covering their face with hands, hair or books. People at the back sit up a little.')}</p><button class="btn pri big shot" type="button" data-c="shoot">${I('shot')}<span>${L('Зураг авах', 'Take photo')}</span></button>`;
  else if (camState === 'review') reviewFoot();
  fitCam(); camView();
}
function reviewFoot() {
  const f = $('#camF'); if (!f) return;
  const n = found.filter(b => b.on).length, had = S.st.length;
  const tot = camMode === 'add' ? had + n : n;
  let exp = '';
  if (S.expect) exp = tot === S.expect ? `<span class="ok">${L(`Ангийн ${S.expect} сурагч бүгд`, `All ${S.expect} students`)}</span>` : `<span class="bad">${tot < S.expect ? L(`${S.expect - tot} сурагч дутуу`, `${S.expect - tot} missing`) : L(`${tot - S.expect} илүү`, `${tot - S.expect} extra`)}</span>`;
  const seg = had ? `<div class="seg" role="group" aria-label="${L('Хэрхэн бүртгэх', 'How to register')}"><button type="button" data-c="mode-replace" aria-pressed="${camMode === 'replace'}">${L('Шинээр', 'Replace')} <small>${L('нийт', 'total')} ${n}</small></button><button type="button" data-c="mode-add" aria-pressed="${camMode === 'add'}">${L(`Одоогийн ${had} дээр нэмэх`, `Add to current ${had}`)} <small>${L('нийт', 'total')} ${had + n}</small></button></div>` : '';
  requestAnimationFrame(fitCam);
  f.innerHTML = `<p class="hint">${L('Шар хүрээтэй нүүр бүртгэгдэнэ. Тасархай хүрээ дээр дарвал нэмэгдэнэ, буруу хүрээ дээр дарвал хасагдана. Олдоогүй нүүр байвал тэр нүүр дээр нь дарна.', 'Faces with a yellow frame are registered. Tap a dashed frame to add it, tap a wrong frame to remove it. If a face was missed, tap on it.')} ${exp}</p>
<div class="step sm" aria-label="${L('Ангийн сурагчийн тоо', 'Students in class')}"><span>${L('Ангид', 'Class')}</span><button class="ib sq" type="button" data-c="exp-1" aria-label="−">−</button><output>${S.expect || '?'}</output><button class="ib sq" type="button" data-c="exp1" aria-label="+">+</button></div>
${seg}<button class="btn" type="button" data-c="again">${L('Дахин авах', 'Retake')}</button><button class="btn pri big" type="button" data-c="ok"${n ? '' : ' disabled'}>${L(`Бүртгэх (${n})`, `Register (${n})`)}</button>`;
  const cn = $('#camN'); if (cn) cn.innerHTML = `${L('Сонгосон', 'Selected')}: <b>${n}</b>${S.expect && camMode === 'replace' ? ' / ' + S.expect : ''}`;
}

app.addEventListener('click', async e => {
  const b = e.target.closest('#cam [data-c]'); if (!b || b.disabled) return;
  const c = b.dataset.c;
  if (c === 'close') camClose();
  else if (c === 'mirror') { S.cam.mirror = !mirrorOn(); save(); camView(); }
  else if (c === 'rot') { S.cam.rot = !S.cam.rot; save(); camView(); lastLive = []; drawLive([]); }
  else if (c === 'retry') { camState = 'ask'; camFoot(); camMsg(); camStart(); }
  else if (c === 'bycount') { camClose(); byCount(); }
  else if (c === 'shoot') shoot();
  else if (c === 'again') { if (cap) cap.width = cap.height = 1; cap = null; found = []; $$('.fb', $('#mir')).forEach(x => x.remove()); const cv = $('#capv'); cv && cv.remove(); $('#vid').hidden = false; $('#ov').hidden = false; camState = 'live'; fitCam(); camFoot(); camMsg(); liveLoop(); }
  else if (c === 'ok') register();
  else if (c.startsWith('mode-')) { camMode = c.slice(5); reviewFoot(); }
  else if (c === 'exp1' || c === 'exp-1') { S.expect = clamp((S.expect || found.filter(x => x.on).length) + (c === 'exp1' ? 1 : -1), 0, 60); save(); status(); reviewFoot(); }
});

async function shoot() {
  if (camState !== 'live') return;
  camState = 'count'; $('#camF').innerHTML = `<p class="hint">${L('Камер руу харна уу!', 'Look at the camera!')}</p>`;
  const cd = $('#cd');
  for (const n of [3, 2, 1]) {
    if (camState !== 'count') return;
    cd.innerHTML = `<b>${n}</b>`; blip(0, 660, .12, .06, 'sine');
    await new Promise(r => setTimeout(r, 900));
  }
  cd.innerHTML = '';
  if (camState !== 'count') return;
  const vid = $('#vid');
  const c = d.createElement('canvas'); c.width = vid.videoWidth; c.height = vid.videoHeight;
  const cg = c.getContext('2d');
  if (S.cam.rot) { cg.translate(c.width, c.height); cg.rotate(Math.PI); } // камер доошоо харсан бол зургийг эргүүлнэ
  cg.drawImage(vid, 0, 0);
  blip(0, 1320, .08, .06, 'sine');
  const fl = $('#flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  cap = c; c.id = 'capv'; vid.hidden = true; $('#ov').hidden = true;
  $('#mir').insertBefore(c, vid); fitCam();
  camState = 'busy'; camFoot(); camMsg();
  let boxes = [];
  if (w8State !== 'err') {
    if (w8State === 'loading') await new Promise(r => { const t = setInterval(() => { if (w8State !== 'loading') { clearInterval(t); r(); } }, 150); });
    if (w8State === 'ready') {
      let bmp = null; try { bmp = await createImageBitmap(c); } catch (e) { }
      if (bmp) { const r = await detect(bmp, 2560, true); if (r.t === 'res') boxes = r.boxes; }
    }
  }
  if (camState !== 'busy') return;
  found = boxes.map(b => ({ x: b[0], y: b[1], w: b[2], h: b[3], sc: b[4], on: b[4] >= SURE }));
  camMode = S.st.length && found.filter(b => b.on).length >= S.st.length * .5 ? 'replace' : S.st.length ? 'add' : 'replace';
  camState = 'review'; drawBoxes(); camMsg(); camFoot();
  if (!found.length) toast(L('Нүүр олдсонгүй. Гэрэл хангалттай эсэхийг шалгаад дахин авна уу, эсвэл нүүр бүр дээр дарж нэмнэ үү.', 'No faces found. Check the lighting and retake, or tap each face to add it.'));
}
function drawBoxes() {
  const m = $('#mir'); $$('.fb', m).forEach(x => x.remove());
  const W = cap.width, H = cap.height;
  found.forEach((b, i) => {
    const e = d.createElement('button'); e.type = 'button';
    e.className = 'fb' + (b.on ? ' on' : '') + (b.sc < SURE ? ' maybe' : '');
    e.dataset.i = i;
    e.style.cssText = `left:${b.x / W * 100}%;top:${b.y / H * 100}%;width:${b.w / W * 100}%;height:${b.h / H * 100}%`;
    e.setAttribute('aria-pressed', b.on); e.setAttribute('aria-label', L('Нүүр ', 'Face ') + (i + 1));
    m.appendChild(e);
  });
}
// шалгах үед: хүрээ дээр дарвал сонгох/болих, хоосон газар дарвал шинэ нүүр нэмэх
app.addEventListener('pointerup', e => {
  if (camState !== 'review') return;
  const m = e.target.closest('#mir'); if (!m) return;
  const fb = e.target.closest('.fb');
  if (fb) { const b = found[+fb.dataset.i]; b.on = !b.on; fb.classList.toggle('on', b.on); fb.setAttribute('aria-pressed', b.on); reviewFoot(); return; }
  const r = m.getBoundingClientRect();
  const u = (e.clientX - r.left) / r.width, x = (mirrorOn() ? 1 - u : u) * cap.width, y = (e.clientY - r.top) / r.height * cap.height;
  const ws = found.map(b => b.w).sort((a, b) => a - b);
  const w = ws.length ? ws[ws.length >> 1] : cap.width / 14;
  found.push({ x: Math.max(0, x - w / 2), y: Math.max(0, y - w * .6), w, h: w * 1.2, sc: 1, on: true, man: true });
  drawBoxes(); reviewFoot();
});

// гараас (Enter / Space) хүрээ сонгох: pointerup үүсдэггүй
app.addEventListener('click', e => {
  const fb = camState === 'review' && !e.detail && e.target.closest('.fb'); if (!fb) return;
  const b = found[+fb.dataset.i]; b.on = !b.on; fb.classList.toggle('on', b.on); fb.setAttribute('aria-pressed', b.on); reviewFoot();
});

function crop(b) {
  const o = d.createElement('canvas'), N = 128; o.width = o.height = N;
  const g = o.getContext('2d'); g.fillStyle = '#0a1730'; g.fillRect(0, 0, N, N);
  const side = Math.max(b.w, b.h) * 1.7, cx = b.x + b.w / 2, cy = b.y + b.h / 2 - b.h * .05;
  if (mirrorOn()) { g.translate(N, 0); g.scale(-1, 1); } // камерын харагдацтай адил
  const sx = cx - side / 2, sy = cy - side / 2;
  // зургийн хүрээнээс гарсан хэсгийг тайрна
  const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(cap.width, sx + side), y1 = Math.min(cap.height, sy + side);
  if (x1 > x0 && y1 > y0) g.drawImage(cap, x0, y0, x1 - x0, y1 - y0, (x0 - sx) / side * N, (y0 - sy) / side * N, (x1 - x0) / side * N, (y1 - y0) / side * N);
  return o.toDataURL('image/jpeg', .82);
}
function register() {
  const sel = found.filter(b => b.on);
  if (!sel.length) return;
  // дэлгэц дээр харагдах дарааллаар (дээрээс доош, зүүнээс баруун) дугаарлана
  const rowH = (sel.reduce((a, b) => a + b.h, 0) / sel.length) * .8;
  const mx = mirrorOn() ? -1 : 1;
  sel.sort((a, b) => Math.abs(a.y - b.y) < rowH ? mx * (a.x - b.x) : (a.y - b.y));
  if (camMode === 'replace') { S.st = []; S.undo = null; }
  let no = nextNo();
  sel.forEach(b => S.st.push({ id: uid(), no: no++, name: '', face: crop(b), seat: null, lock: false }));
  save(); camClose(); renderRoom();
  toast(L(`${sel.length} сурагч бүртгэгдлээ. Одоо "Суудал солих" дарна уу.`, `${sel.length} students registered. Now press "Shuffle seats".`));
}

/* ---------- эхлэл ---------- */
load(); relang();
})();
