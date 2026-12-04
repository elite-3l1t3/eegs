// 10Б анги - нүүр илрүүлэгч (module Web Worker).
// YuNet (OpenCV Zoo, MIT) загварыг ONNX Runtime Web (MIT)-ээр ажиллуулна. Бүх тооцоо энэ төхөөрөмж дээр хийгдэнэ,
// зураг хаашаа ч илгээгдэхгүй.
//
// Мессеж:
//   {t:'init'}                          -> {t:'ready', ms} | {t:'err', msg}
//   {t:'det', id, bmp, maxW, whole}     -> {t:'res', id, boxes:[[x,y,w,h,score],...], ms} ; явцын {t:'prog', id, p}
//     bmp   - ImageBitmap (transfer хийгдэнэ, энд хаагдана)
//     maxW  - зургийг энэ өргөнөөс томгүй болгож 640x640 хэсгүүдэд хуваана (жижиг нүүрийг олохын тулд)
//     whole - зургийг бүтнээр нь 640 болгож нэмэлт шалгалт хийх эсэх (том, ойрхон нүүрэнд)
import * as ort from './ort.wasm.bundle.min.mjs';

const T = 640, OV = 160, MIN_SCORE = 0.5;
const base = new URL('./', import.meta.url).href;
let sess = null, inName = 'input';
const tile = new OffscreenCanvas(T, T);
const tc = tile.getContext('2d', { willReadFrequently: true });
const buf = new Float32Array(3 * T * T);

async function init() {
  if (sess) return;
  ort.env.wasm.wasmPaths = { wasm: base + 'ort-wasm-simd-threaded.wasm' };
  ort.env.wasm.numThreads = 1;
  ort.env.logLevel = 'error';
  sess = await ort.InferenceSession.create(base + 'yunet.onnx', { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  inName = sess.inputNames[0];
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
      if (score < MIN_SCORE) continue;
      const col = i % n, row = (i / n) | 0;
      const cx = (col + bb[i * 4]) * s, cy = (row + bb[i * 4 + 1]) * s, w = Math.exp(bb[i * 4 + 2]) * s, h = Math.exp(bb[i * 4 + 3]) * s;
      if (!(w > 4 && h > 4) || w > T * 1.2) continue;
      out.push([(cx - w / 2) / sc + ox, (cy - h / 2) / sc + oy, w / sc, h / sc, score]);
    }
  }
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

async function detect(id, bmp, maxW, whole) {
  const W = bmp.width, H = bmp.height, out = [];
  const s = Math.min(1, maxW / W), w = Math.round(W * s), h = Math.round(H * s);
  const work = new OffscreenCanvas(w, h);
  work.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const xs = steps(w), ys = steps(h), total = xs.length * ys.length + (whole ? 1 : 0);
  let done = 0;
  for (const y of ys) for (const x of xs) {
    tc.fillStyle = '#000'; tc.fillRect(0, 0, T, T);
    tc.drawImage(work, x, y, Math.min(T, w - x), Math.min(T, h - y), 0, 0, Math.min(T, w - x), Math.min(T, h - y));
    await run640(x / s, y / s, s, out);
    if (total > 2) postMessage({ t: 'prog', id, p: ++done / total });
  }
  if (whole && (xs.length > 1 || ys.length > 1)) {
    const k = T / Math.max(W, H);
    tc.fillStyle = '#000'; tc.fillRect(0, 0, T, T);
    tc.drawImage(bmp, 0, 0, W * k, H * k);
    await run640(0, 0, k, out);
  }
  bmp.close();
  return nms(out).map(b => [Math.max(0, b[0]), Math.max(0, b[1]), b[2], b[3], Math.round(b[4] * 1000) / 1000]);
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
          src = await createImageBitmap(o);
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
