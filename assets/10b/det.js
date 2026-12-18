// 10Б анги - нүүр илрүүлэгч (module Web Worker).
// YuNet (OpenCV Zoo, MIT) загварыг ONNX Runtime Web (MIT)-ээр ажиллуулна. Бүх тооцоо энэ төхөөрөмж дээр хийгдэнэ,
// зураг хаашаа ч илгээгдэхгүй. Нүүрийг зөвхөн олж тайрна, хэн болохыг таньдаггүй.
//
// Мессеж:
//   {t:'init'}                               -> {t:'ready', ms} | {t:'err', msg}
//   {t:'det', id, bmp, maxW, whole, rot}     -> {t:'res', id, boxes:[[x,y,w,h,score],...], ms} ; явцын {t:'prog', id, p}
//     bmp   - ImageBitmap (transfer хийгдэнэ, энд хаагдана)
//     maxW  - зургийг энэ өргөнөөс томгүй болгож 640x640 хэсгүүдэд хуваана (жижиг нүүрийг олохын тулд)
//     whole - бүтэн зураг авсан үе (камерын бичлэг биш): нэмэлт шалгалтуудыг хийнэ
//             1) зургийг бүтнээр нь 640 болгож том, ойрхон нүүрийг хайна
//             2) эргэлзээтэй нүүр бүрийг (оноо 0.35-0.72) орчинтой нь томруулж дахин шалгана: бодит нүүр батлагдаж
//                оноо нь өснө, хуурамч нь хасагдана. Харанхуй, бүрэлзсэн зураг дээр нүүрийг илүү олно.
import * as ort from './ort.wasm.bundle.min.mjs';

const T = 640, OV = 160, CAND = 0.35, OUT = 0.5, SURE = 0.72, MAXV = 64;
const ZOOM = 6; // шалгах үед нүүрийн хэмжээнээс хэд дахин том талбай авах
const base = new URL('./', import.meta.url).href;
let sess = null, inName = 'input', initP = null;
const tile = new OffscreenCanvas(T, T);
const tc = tile.getContext('2d', { willReadFrequently: true });
const buf = new Float32Array(3 * T * T);

async function init() {
  if (sess) return;
  if (!initP) initP = (async () => {
    ort.env.wasm.wasmPaths = { wasm: base + 'ort-wasm-simd-threaded.wasm' };
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = 'error';
    // enableCpuMemArena: false - санах ойг нөөцөлж үлдээхгүй (RAM хэмнэнэ)
    sess = await ort.InferenceSession.create(base + 'yunet.onnx', { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false });
    inName = sess.inputNames[0];
  })();
  try { await initP; } finally { initP = null; }
}

// tc дээрх 640x640 зурагнаас нүүр хайна. ox, oy, sc - эх зургийн координат руу буцаах шилжилт/масштаб
async function run640(ox, oy, sc, out) {
  const d = tc.getImageData(0, 0, T, T).data, N = T * T;
  for (let i = 0, j = 0; i < N; i++, j += 4) { buf[i] = d[j + 2]; buf[N + i] = d[j + 1]; buf[2 * N + i] = d[j]; } // BGR
  const r = await sess.run({ [inName]: new ort.Tensor('float32', buf, [1, 3, T, T]) });
  for (const s of [8, 16, 32]) {
    const n = T / s, cls = r['cls_' + s].data, obj = r['obj_' + s].data, bb = r['bbox_' + s].data;
    for (let i = 0; i < n * n; i++) {
      const c = Math.min(1, Math.max(0, cls[i])), o = Math.min(1, Math.max(0, obj[i]));
      const score = Math.sqrt(c * o);
      if (score < CAND) continue;
      const col = i % n, row = (i / n) | 0;
      const cx = (col + bb[i * 4]) * s, cy = (row + bb[i * 4 + 1]) * s, w = Math.exp(bb[i * 4 + 2]) * s, h = Math.exp(bb[i * 4 + 3]) * s;
      if (!(w > 4 && h > 4) || w > T * 1.2) continue;
      out.push([(cx - w / 2) / sc + ox, (cy - h / 2) / sc + oy, w / sc, h / sc, score]);
    }
  }
  for (const k in r) if (r[k] && r[k].dispose) r[k].dispose();
}

function nms(b) {
  b.sort((p, q) => q[4] - p[4]);
  const keep = [];
  for (const x of b) {
    let ok = true;
    for (const k of keep) {
      const ix = Math.max(0, Math.min(x[0] + x[2], k[0] + k[2]) - Math.max(x[0], k[0]));
      const iy = Math.max(0, Math.min(x[1] + x[3], k[1] + k[3]) - Math.max(x[1], k[1]));
      const inter = ix * iy, ax = x[2] * x[3], ak = k[2] * k[3];
      if (inter / (ax + ak - inter) > 0.3 || inter / Math.min(ax, ak) > 0.6) { ok = false; break; }
    }
    if (ok) keep.push(x);
  }
  return keep;
}

function steps(len) {
  if (len <= T) return [0];
  const a = [];
  for (let p = 0; p + T < len; p += T - OV) a.push(p);
  a.push(len - T);
  return a;
}

// эргэлзээтэй нүүр бүрийг томруулж дахин шалгана. Нэг 640 хэсэгт 4 нүүр (2x2) багтаана.
async function verify(src, W, H, boxes, tick) {
  const cand = boxes.filter(b => b[4] < SURE).slice(0, MAXV), C = T / 2;
  for (let g = 0; g < cand.length; g += 4) {
    const grp = cand.slice(g, g + 4), map = [];
    tc.fillStyle = '#000'; tc.fillRect(0, 0, T, T);
    grp.forEach((b, k) => {
      const side = Math.max(b[2], b[3]) * ZOOM, cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
      const sx = cx - side / 2, sy = cy - side / 2, kk = C / side, X = (k & 1) * C, Y = (k >> 1) * C;
      const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(W, sx + side), y1 = Math.min(H, sy + side);
      if (x1 > x0 && y1 > y0) tc.drawImage(src, x0, y0, x1 - x0, y1 - y0, X + (x0 - sx) * kk, Y + (y0 - sy) * kk, (x1 - x0) * kk, (y1 - y0) * kk);
      map.push({ sx, sy, kk, X, Y, exp: Math.max(b[2], b[3]) * kk });
    });
    const found = [];
    await run640(0, 0, 1, found);
    grp.forEach((b, k) => {
      const m = map[k], ccx = m.X + C / 2, ccy = m.Y + C / 2;
      let best = null;
      for (const f of found) {
        const fx = f[0] + f[2] / 2, fy = f[1] + f[3] / 2, fs = Math.max(f[2], f[3]);
        if (Math.abs(fx - ccx) > C * .2 || Math.abs(fy - ccy) > C * .2 || fs < m.exp * .5 || fs > m.exp * 2) continue;
        if (!best || f[4] > best[4]) best = f;
      }
      const v = best ? best[4] : 0;
      if (v >= OUT) {
        if (v > b[4]) { b[0] = (best[0] - m.X) / m.kk + m.sx; b[1] = (best[1] - m.Y) / m.kk + m.sy; b[2] = best[2] / m.kk; b[3] = best[3] / m.kk; }
        b[4] = b[4] >= OUT ? 1 - (1 - b[4]) * (1 - v) : v; // хоёр шалгалт хоёулаа "нүүр" гэвэл итгэл өснө
      } else if (v < .25) b[4] *= .8;                      // томруулахад нүүр биш болж харагдвал бууруулна
    });
    tick();
  }
}

async function detect(id, bmp, maxW, whole) {
  const W = bmp.width, H = bmp.height, out = [];
  const s = Math.min(1, maxW / W), w = Math.round(W * s), h = Math.round(H * s);
  let work = new OffscreenCanvas(w, h);
  work.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const xs = steps(w), ys = steps(h);
  let total = xs.length * ys.length + (whole ? 5 : 0), done = 0;
  const tick = () => { if (total > 2) postMessage({ t: 'prog', id, p: Math.min(1, ++done / total) }); };
  for (const y of ys) for (const x of xs) {
    const vw = Math.min(T, w - x), vh = Math.min(T, h - y);
    tc.fillStyle = '#000'; tc.fillRect(0, 0, T, T);
    tc.drawImage(work, x, y, vw, vh, 0, 0, vw, vh);
    await run640(x / s, y / s, s, out);
    tick();
  }
  work.width = work.height = 1; work = null; // санах ойг шууд чөлөөлнө
  if (whole && (xs.length > 1 || ys.length > 1)) {
    const k = T / Math.max(W, H);
    tc.fillStyle = '#000'; tc.fillRect(0, 0, T, T);
    tc.drawImage(bmp, 0, 0, W * k, H * k);
    await run640(0, 0, k, out);
  }
  let boxes = nms(out);
  if (whole) {
    total = done + Math.ceil(Math.min(MAXV, boxes.filter(b => b[4] < SURE).length) / 4) + 1;
    await verify(bmp, W, H, boxes, tick);
    boxes = nms(boxes);
  }
  tick();
  bmp.close();
  return boxes.filter(b => b[4] >= OUT).map(b => [Math.max(0, b[0]), Math.max(0, b[1]), b[2], b[3], Math.round(b[4] * 1000) / 1000]);
}

let queue = Promise.resolve();
onmessage = e => {
  const m = e.data;
  queue = queue.then(async () => {
    try {
      if (m.t === 'init') {
        const t0 = performance.now(); await init();
        postMessage({ t: 'ready', ms: Math.round(performance.now() - t0) });
      } else if (m.t === 'det') {
        await init();
        const t0 = performance.now();
        let src = m.bmp;
        if (m.rot) { // камер доошоо харсан: 180° эргүүлээд хайна
          const o = new OffscreenCanvas(src.width, src.height), g = o.getContext('2d');
          g.translate(o.width, o.height); g.rotate(Math.PI); g.drawImage(src, 0, 0); src.close();
          src = await createImageBitmap(o); o.width = o.height = 1;
        }
        const boxes = await detect(m.id, src, m.maxW || T, !!m.whole);
        postMessage({ t: 'res', id: m.id, boxes, ms: Math.round(performance.now() - t0) });
      }
    } catch (err) {
      if (m.bmp && m.bmp.close) try { m.bmp.close(); } catch (_) { }
      postMessage({ t: 'err', id: m.id, msg: String(err && err.message || err) });
    }
  });
};
