// FRPHI 网页端 — 谱面数据模型、物理解算（与 Android FRPHI / Phira / Phiedit 对齐）
import { clamp, trimNum, round3, deepClone } from './util.js';

export const CHART_ASPECT = 16 / 9;
export const NOTE_W_RATIO = 0.13175016;
export const PERFECT_MS = 80;
export const AUTO_HIT_WINDOW_MS = 220;
export const MANUAL_LEAD_MS = 80;
export const X_DIFF_MAX_RATIO = 0.118125;
export const NOTE_SPEEDS = { 1: 'click', 2: 'hold', 3: 'flick', 4: 'drag' };
export const CTRL_KINDS = ['ctrlY', 'ctrlPos', 'ctrlSize', 'ctrlAlpha'];

export function passOfType(t) { return t === 1 ? 1 : t === 4 ? 2 : t === 3 ? 3 : 4; }

export function makeLine(id, opts = {}) {
  return Object.assign({
    id,
    posPct: 60,
    moveX: 0, moveY: 0, rotate: 0,
    speed: 1, alpha: 1,
    name: '', texture: '', texturePath: '', textureUrl: '',
    lineText: '', textEnterFx: 0, textExitFx: 0, textEnterMs: 300, textExitMs: 300,
    zOrder: 0,
    textEvents: [], colorEvents: [],
    cover: false,
    scaleX: 1, scaleY: 1,
    keyframes: [],
    fatherId: -1, rotWithFather: false,
    ctrlY: [], ctrlPos: [], ctrlSize: [], ctrlAlpha: [], incline: [],
    _cache: null, _v: 0,
  }, opts);
}

export function makeNote(type, startMs, endMs, posX, pass, lineId, above = true, extra = {}) {
  return Object.assign({
    type, startMs: Math.round(startMs), endMs: Math.round(endMs),
    posX: clamp(posX, -1, 1), pass, lineId, above: !!above, fake: false,
    speed: 1, yOffset: 0, alpha: 1, size: 1, visibleTime: 999999, judgeArea: 1,
    tint: -1, tintHit: -1, hitsound: '',
  }, extra);
}

export function lineKind(line) {
  if (!line) return 'Normal';
  if (line.lineText || line.textEvents.some((e) => (e.start || '') !== '' || (e.end || '') !== '')) return 'Text';
  if (line.texture && line.texture !== 'line.png') return 'Image';
  return 'Normal';
}
export function invalidateLine(line) { line._v = (line._v || 0) + 1; line._cache = null; }

export function lineNamesPrefix(kind) {
  return kind === 'Image' ? '图片线 ' : kind === 'Text' ? '文字线 ' : '判定线 ';
}
export function isLegacyAutoName(name) {
  return !name || /^line\d*$/.test(name);
}
export function nextLineName(lines, kind) {
  const prefix = lineNamesPrefix(kind);
  let mx = 0;
  for (const l of lines) {
    if (lineKind(l) !== kind) continue;
    const n = l.name || '';
    let num = null;
    if (n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length))) num = parseInt(n.slice(prefix.length), 10);
    else if (isLegacyAutoName(n)) num = l.id + 1;
    if (num !== null && num > mx) mx = num;
  }
  return prefix + (mx + 1);
}
export function lineLabel(l) {
  const prefix = lineNamesPrefix(lineKind(l));
  const tag = prefix.trim();
  const n = l.name || '';
  if (n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length))) return n;
  const legacy = isLegacyAutoName(n);
  if (tag === '判定线') return legacy ? `判定线 ${l.id + 1}` : n;
  return legacy ? `${tag} ${l.id + 1}` : `${n}（${tag}）`;
}

// ------------------------------------------------------------------ 缓动（RPE / Phiedit easingType 0..29）
export function ease(type, x) {
  const t = clamp(x, 0, 1);
  const { sin, cos, pow, sqrt, PI } = Math;
  switch (type) {
    case 2: return sin(t * PI / 2);
    case 3: return 1 - cos(t * PI / 2);
    case 6: return -(cos(PI * t) - 1) / 2;
    case 4: return 1 - (1 - t) * (1 - t);
    case 5: return t * t;
    case 7: return t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2;
    case 8: return 1 - pow(1 - t, 3);
    case 9: return t * t * t;
    case 12: return t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2;
    case 10: return 1 - pow(1 - t, 4);
    case 11: return t * t * t * t;
    case 13: return t < 0.5 ? 8 * t * t * t * t : 1 - pow(-2 * t + 2, 4) / 2;
    case 14: return 1 - pow(1 - t, 5);
    case 15: return t * t * t * t * t;
    case 16: return t <= 0 ? 0 : 1 - pow(2, -10 * t);
    case 17: return t <= 0 ? 0 : pow(2, 10 * t - 10);
    case 18: return sqrt(Math.max(0, 1 - (t - 1) * (t - 1)));
    case 19: return 1 - sqrt(Math.max(0, 1 - t * t));
    case 22: return t < 0.5 ? (1 - sqrt(Math.max(0, 1 - 4 * t * t))) / 2 : (sqrt(Math.max(0, 1 - pow(-2 * t + 2, 2))) + 1) / 2;
    case 20: { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * pow(t - 1, 3) + c1 * pow(t - 1, 2); }
    case 21: { const c1 = 1.70158, c3 = c1 + 1; return c3 * t * t * t - c1 * t * t; }
    case 23: { const c1 = 1.70158, c2 = c1 * 1.525; return t < 0.5 ? (pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2 : (pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2; }
    case 24: { if (t <= 0) return 0; if (t >= 1) return 1; const c4 = 2 * PI / 3; return pow(2, -10 * t) * sin((t * 10 - 0.75) * c4) + 1; }
    case 25: { if (t <= 0) return 0; if (t >= 1) return 1; const c4 = 2 * PI / 3; return -pow(2, 10 * t - 10) * sin((t * 10 - 10.75) * c4); }
    case 29: { if (t <= 0) return 0; if (t >= 1) return 1; const c5 = 2 * PI / 4.5; return t < 0.5 ? -(pow(2, 20 * t - 10) * sin((20 * t - 11.125) * c5)) / 2 : (pow(2, -20 * t + 10) * sin((20 * t - 11.125) * c5)) / 2 + 1; }
    case 26: { if (t >= 1) return 1; const n1 = 7.5625, d1 = 2.75; let x = t; if (x < 1 / d1) return n1 * x * x; if (x < 2 / d1) { x -= 1.5 / d1; return n1 * x * x + 0.75; } if (x < 2.5 / d1) { x -= 2.25 / d1; return n1 * x * x + 0.9375; } x -= 2.625 / d1; return n1 * x * x + 0.984375; }
    case 27: return 1 - ease(26, 1 - t);
    case 28: return t < 0.5 ? (1 - ease(26, 1 - 2 * t)) / 2 : (1 + ease(26, 2 * t - 1)) / 2;
    default: return t;
  }
}

// ------------------------------------------------------------------ 流速轨迹 SpeedTrack
export const HOLD_EASE = -1;
export class SpeedTrack {
  constructor(times, s0, s1, cum) { this.times = times; this.s0 = s0; this.s1 = s1; this.cum = cum; }
  idxOf(t) {
    let lo = 0, hi = this.times.length - 1, idx = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (this.times[mid] <= t) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
    return idx;
  }
  speedAt(t) {
    const n = this.times.length;
    if (!n) return 1;
    const i = this.idxOf(t);
    if (i >= n - 1) return this.s0[i];
    const span = Math.max(1, this.times[i + 1] - this.times[i]);
    const k = clamp((t - this.times[i]) / span, 0, 1);
    return this.s0[i] + (this.s1[i] - this.s0[i]) * k;
  }
  heightAt(t) {
    const n = this.times.length;
    if (!n) return 0;
    if (t <= this.times[0]) return this.s0[0] * t;
    const i = this.idxOf(t);
    if (i >= n - 1) return this.cum[i] + this.s0[i] * (t - this.times[i]);
    const span = Math.max(1, this.times[i + 1] - this.times[i]);
    const dt = t - this.times[i];
    return this.cum[i] + this.s0[i] * dt + (this.s1[i] - this.s0[i]) * dt * dt / (2 * span);
  }
  timeAtHeight(h) {
    const n = this.times.length;
    if (!n) return 0;
    if (h <= 0) return 0;
    if (h <= this.cum[0]) { const v = this.s0[0]; return v > 1e-9 ? Math.max(0, h / v) : 0; }
    for (let i = 0; i < n - 1; i++) {
      const cLo = Math.min(this.cum[i], this.cum[i + 1]);
      const cHi = Math.max(this.cum[i], this.cum[i + 1]);
      if (h > cHi || h < cLo) continue;
      const L = Math.max(1, this.times[i + 1] - this.times[i]);
      const a0 = this.s0[i], dv = this.s1[i] - this.s0[i], need = h - this.cum[i];
      if (Math.abs(dv) < 1e-9) {
        if (Math.abs(a0) < 1e-9) return this.times[i];
        return this.times[i] + clamp(need / a0, 0, L);
      }
      const a = dv / (2 * L);
      const disc = a0 * a0 + 4 * a * need;
      if (disc <= 0) return this.times[i];
      const sq = Math.sqrt(disc);
      const r1 = (-a0 + sq) / (2 * a), r2 = (-a0 - sq) / (2 * a);
      const dt = (r1 >= 0 && r1 <= L) ? r1 : (r2 >= 0 && r2 <= L ? r2 : r1);
      return this.times[i] + clamp(dt, 0, L);
    }
    const last = n - 1, v = this.s0[last];
    return v > 1e-9 ? this.times[last] + (h - this.cum[last]) / v : this.times[last];
  }
  static constant(speed) {
    const v = Number.isFinite(speed) && speed >= 0 ? speed : 1;
    return new SpeedTrack([0], [v], [v], [0]);
  }
  static build(keyframes, baseSpeed) {
    const base = Number.isFinite(baseSpeed) && baseSpeed >= 0 ? baseSpeed : 1;
    if (!keyframes || !keyframes.length) return SpeedTrack.constant(base);
    const kfs = keyframes.slice().sort((a, b) => a.timeMs - b.timeMs);
    const n = kfs.length, times = new Array(n), a = new Array(n), b = new Array(n), cum = new Array(n);
    for (let i = 0; i < n; i++) {
      const sp = kfs[i].speed;
      times[i] = kfs[i].timeMs;
      a[i] = Number.isFinite(sp) ? sp : base;
      b[i] = i + 1 < n ? (Number.isFinite(kfs[i + 1].speed) ? kfs[i + 1].speed : base) : a[i];
    }
    cum[0] = a[0] * times[0];
    for (let i = 0; i < n - 1; i++) cum[i + 1] = cum[i] + (a[i] + b[i]) / 2 * (times[i + 1] - times[i]);
    return new SpeedTrack(times, a, b, cum);
  }
}

// ------------------------------------------------------------------ 数值轨道（ctrl / incline）
export class ValueTrack {
  constructor(xs, vs, es) { this.xs = xs; this.vs = vs; this.es = es; }
  valueAt(x) {
    const n = this.xs.length;
    if (!n) return 1;
    if (x <= this.xs[0]) return this.vs[0];
    if (x >= this.xs[n - 1]) return this.vs[n - 1];
    let lo = 0, hi = n - 1;
    while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (this.xs[mid] <= x) lo = mid; else hi = mid; }
    const span = this.xs[hi] - this.xs[lo];
    if (span <= 1e-6 || this.es[lo] === HOLD_EASE) return this.vs[lo];
    const t = clamp((x - this.xs[lo]) / span, 0, 1);
    return this.vs[lo] + (this.vs[hi] - this.vs[lo]) * ease(this.es[lo], t);
  }
  static ctrl(events) {
    if (!events || !events.length) return null;
    const evs = events.slice().sort((a, b) => a.x - b.x);
    return new ValueTrack(evs.map((e) => e.x), evs.map((e) => e.value), evs.map((e, i) => i + 1 < evs.length ? evs[i + 1].easing : 0));
  }
  static incline(events) {
    if (!events || !events.length) return null;
    const pts = [];
    for (const ev of events.slice().sort((a, b) => a.startMs - b.startMs)) {
      pts.push({ x: ev.startMs, v: ev.start, e: ev.easing });
      pts.push({ x: ev.endMs, v: ev.end, e: HOLD_EASE });
    }
    pts.sort((a, b) => a.x - b.x);
    return new ValueTrack(pts.map((p) => p.x), pts.map((p) => p.v), pts.map((p) => p.e));
  }
}

// ------------------------------------------------------------------ 判定线缓存
export function lineCache(line) {
  if (line._cache) return line._cache;
  const kfs = line.keyframes.slice().sort((a, b) => a.timeMs - b.timeMs);
  const cache = {
    kfs,
    track: SpeedTrack.build(kfs, line.speed),
    ctrlY: ValueTrack.ctrl(line.ctrlY),
    ctrlPos: ValueTrack.ctrl(line.ctrlPos),
    ctrlSize: ValueTrack.ctrl(line.ctrlSize),
    ctrlAlpha: ValueTrack.ctrl(line.ctrlAlpha),
    incline: ValueTrack.incline(line.incline),
    colorEvents: line.colorEvents ? line.colorEvents.slice().sort((a, b) => a.startMs - b.startMs) : [],
    textEvents: line.textEvents ? line.textEvents.slice().sort((a, b) => a.startMs - b.startMs) : [],
  };
  line._cache = cache;
  return cache;
}
export function speedTrackOf(line) { return lineCache(line).track; }
export function speedAt(line, now) { return lineCache(line).track.speedAt(now); }

export function poseInterpolate(kfs, now, out) {
  if (!kfs.length) { out[0] = 0; out[1] = 0; out[2] = 0; return out; }
  let lo = 0, hi = kfs.length - 1, idx = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (kfs[mid].timeMs <= now) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
  if (idx < 0) idx = 0;
  if (idx >= kfs.length - 1) { const a = kfs[kfs.length - 1]; out[0] = a.moveX; out[1] = a.moveY; out[2] = a.rotate; return out; }
  const a = kfs[idx], b = kfs[idx + 1];
  const span = Math.max(1, b.timeMs - a.timeMs);
  const t = clamp((now - a.timeMs) / span, 0, 1);
  out[0] = a.moveX + (b.moveX - a.moveX) * t;
  out[1] = a.moveY + (b.moveY - a.moveY) * t;
  out[2] = a.rotate + (b.rotate - a.rotate) * t;
  return out;
}
export function poseOf(line, now) {
  const c = lineCache(line);
  if (!c.kfs.length) return [line.moveX, line.moveY, line.rotate];
  return poseInterpolate(c.kfs, now, [0, 0, 0]);
}
export function alphaAt(line, now) {
  const kfs = lineCache(line).kfs;
  if (!kfs.length) return line.alpha;
  if (now <= kfs[0].timeMs) return kfs[0].alpha;
  if (now >= kfs[kfs.length - 1].timeMs) return kfs[kfs.length - 1].alpha;
  let lo = 0, hi = kfs.length - 1, idx = 0;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (kfs[mid].timeMs <= now) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
  const a = kfs[idx], b = kfs[Math.min(idx + 1, kfs.length - 1)];
  const t = clamp((now - a.timeMs) / Math.max(1, b.timeMs - a.timeMs), 0, 1);
  return a.alpha + (b.alpha - a.alpha) * t;
}
export function scaleAt(line, now, out) {
  const kfs = lineCache(line).kfs;
  if (!kfs.length) { out[0] = line.scaleX; out[1] = line.scaleY; return out; }
  if (now <= kfs[0].timeMs) { out[0] = kfs[0].scaleX; out[1] = kfs[0].scaleY; return out; }
  if (now >= kfs[kfs.length - 1].timeMs) { const k = kfs[kfs.length - 1]; out[0] = k.scaleX; out[1] = k.scaleY; return out; }
  let lo = 0, hi = kfs.length - 1, idx = 0;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (kfs[mid].timeMs <= now) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
  const a = kfs[idx], b = kfs[Math.min(idx + 1, kfs.length - 1)];
  const t = clamp((now - a.timeMs) / Math.max(1, b.timeMs - a.timeMs), 0, 1);
  out[0] = a.scaleX + (b.scaleX - a.scaleX) * t;
  out[1] = a.scaleY + (b.scaleY - a.scaleY) * t;
  return out;
}
export function colorAt(line, now) {
  const evs = lineCache(line).colorEvents;
  if (!evs.length) return null;
  let cur = null;
  for (const e of evs) if (e.startMs <= now && (!cur || e.startMs >= cur.startMs)) cur = e;
  if (!cur) return evs[0].start;
  if (now >= cur.endMs || cur.endMs <= cur.startMs) return cur.end;
  const t = clamp((now - cur.startMs) / (cur.endMs - cur.startMs), 0, 1);
  const r = Math.round(((cur.start >> 16) & 255) + t * (((cur.end >> 16) & 255) - ((cur.start >> 16) & 255)));
  const g = Math.round(((cur.start >> 8) & 255) + t * (((cur.end >> 8) & 255) - ((cur.start >> 8) & 255)));
  const b = Math.round((cur.start & 255) + t * ((cur.end & 255) - (cur.start & 255)));
  return (clamp(r, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(b, 0, 255);
}
export function tweenText(x0, y0, t) {
  const x = (x0 || '').replace(/%P%/g, ''), y = (y0 || '').replace(/%P%/g, '');
  if (!x && !y) return '';
  if (!y) return x.substring(0, clamp(Math.round((1 - t) * x.length), 0, x.length));
  if (!x) return y.substring(0, clamp(Math.round(t * y.length), 0, y.length));
  if (y.startsWith(x)) { const extra = clamp(Math.floor((y.length - x.length) * t), 0, y.length - x.length); return x + y.substring(x.length, x.length + extra); }
  if (x.startsWith(y)) { const extra = clamp(Math.round((x.length - y.length) * (1 - t)), 0, x.length - y.length); return y + x.substring(y.length, y.length + extra); }
  return x;
}
export function textAt(line, now) {
  const evs = lineCache(line).textEvents;
  if (!evs.length) return line.lineText || '';
  let cur = null;
  for (const e of evs) if (e.startMs <= now && (!cur || e.startMs >= cur.startMs)) cur = e;
  if (!cur) return '';
  if (now >= cur.endMs || cur.endMs <= cur.startMs) return cur.end || '';
  return tweenText(cur.start || '', cur.end || '', clamp((now - cur.startMs) / (cur.endMs - cur.startMs), 0, 1));
}
/** 文字入场/出场动画（与 TextFx.kt 对齐，简化但同语义）：返回 [可见字数, alpha] */
export function textFxState(enterFx, exitFx, enterMs, exitMs, now, t0, t1, len, totalMs) {
  if (len <= 0) return [0, 0];
  let shown = len, alpha = 1;
  const en = Math.max(0, enterMs || 0), ex = Math.max(0, exitMs || 0);
  if (enterFx && en > 0 && now < t0 + en) {
    const p = clamp((now - t0) / en, 0, 1);
    if (enterFx === 1) alpha = p; else shown = Math.floor(len * p);
  }
  const total = t1 > 0 ? t1 : totalMs;
  if (exitFx && ex > 0 && now > total - ex) {
    const p = clamp((now - (total - ex)) / ex, 0, 1);
    if (exitFx === 1) alpha = Math.min(alpha, 1 - p); else shown = Math.min(shown, Math.max(0, len - Math.floor(len * p)));
  }
  return [shown, alpha];
}

export function lineFrameOf(line, now, lines, out = [0, 0, 0], depth = 0) {
  const p = poseOf(line, now);
  return lineFrameFromPose(line, p, now, lines, out, depth);
}
function lineFrameFromPose(line, p, now, lines, out, depth) {
  // 编辑器选中关键帧时，Activity 会覆盖姿态；由 editor 在调用前替换代理线时不走这里
  const H = 900, W = 1600;
  const tx = p[0] * W / 2;
  const ty = (H * (line.posPct / 100) - H / 2) + p[1] * H / 2;
  let cx = W / 2 + tx, cy = H / 2 + ty, rot = p[2];
  const fid = line.fatherId;
  if (fid >= 0 && fid !== line.id && depth < 8) {
    const parent = lines.find((l) => l.id === fid);
    if (parent) {
      const fp = lineFrameOf(parent, now, lines, [0, 0, 0], depth + 1);
      const a = fp[2] * Math.PI / 180;
      const cos = Math.cos(a), sin = Math.sin(a);
      cx = fp[0] + tx * cos + ty * sin;
      cy = fp[1] - tx * sin + ty * cos;
      if (line.rotWithFather) rot += fp[2];
    }
  }
  out[0] = cx; out[1] = cy; out[2] = rot;
  return out;
}
export function lineFrameAtKeyframe(line, kf, now, lines) {
  return lineFrameFromPose(line, [kf.moveX, kf.moveY, kf.rotate], now, lines, [0, 0, 0]);
}

export function basePxPerMs(scale, height = 900) { return 0.16 * (height / 720) * scale; }
export function chartWidthPx(w = 1600, h = 900) { return Math.max(1, Math.min(w, h * CHART_ASPECT)); }
export function noteWidthPx(w = 1600, h = 900) { return chartWidthPx(w, h) * NOTE_W_RATIO; }

/** 编辑视图（选中关键帧时）的代理线：仅改姿态值，其他延续 */
export function proxyLineForEdit(line, kf) {
  if (!kf) return line;
  const c = lineCache(line);
  return {
    ...line,
    moveX: kf.moveX, moveY: kf.moveY, rotate: kf.rotate,
    _cache: { ...c, kfs: [] },
  };
}

export function noteDistRpe(line, noteMs, now) {
  const tr = speedTrackOf(line);
  return (tr.heightAt(noteMs) - tr.heightAt(now)) * 0.12;
}
export function ctrlYOf(line, n, now) {
  const t = lineCache(line).ctrlY;
  return t ? t.valueAt(noteDistRpe(line, n.startMs, now) + (n.yOffset || 0)) : 1;
}
export function ctrlPosOf(line, n, now) {
  const t = lineCache(line).ctrlPos;
  return t ? t.valueAt(noteDistRpe(line, n.startMs, now) + (n.yOffset || 0)) : 1;
}
export function ctrlSizeOf(line, n, now) {
  const t = lineCache(line).ctrlSize;
  return t ? t.valueAt(noteDistRpe(line, n.startMs, now) + (n.yOffset || 0)) : 1;
}
export function ctrlAlphaOf(line, n, now) {
  const t = lineCache(line).ctrlAlpha;
  return t ? t.valueAt(noteDistRpe(line, n.startMs, now) + (n.yOffset || 0)) : 1;
}
export function inclineAt(line, now) {
  const t = lineCache(line).incline;
  return t ? t.valueAt(now) : 0;
}
export function noteXFactor(line, n, now) {
  if (n.type === 2) return 1;
  let f = ctrlPosOf(line, n, now);
  const deg = inclineAt(line, now);
  if (deg !== 0) {
    const sin = Math.sin(deg * Math.PI / 180);
    const visual = noteDistRpe(line, n.startMs, now) * ((n.speed ?? 1) * ctrlYOf(line, n, now)) + (n.yOffset || 0) * (n.speed ?? 1);
    f *= 1 - sin * visual / 360;
  }
  return f;
}
export function distPx(line, n, noteMs, now, height = 900) {
  const tr = speedTrackOf(line);
  let d = (tr.heightAt(now) - tr.heightAt(noteMs)) * basePxPerMs(1, height) * 0.16 / 0.16 * scaleNoop() * ((n.speed ?? 1) * ctrlYOf(line, n, now));
  // 上面的 base 由调用方按 timelineScale 乘；这里改用真实公式的拆分版本：
  return d;
}
/** 纵向距离（px）：与 Android distPx 完全一致，需传 timelineScale */
export function noteDistPx(line, n, noteMs, now, timelineScale, height = 900) {
  const tr = speedTrackOf(line);
  let d = (tr.heightAt(now) - tr.heightAt(noteMs)) * basePxPerMs(timelineScale, height) * ((n.speed ?? 1) * ctrlYOf(line, n, now));
  if (n.yOffset) d -= n.yOffset * (n.speed ?? 1) * height / 900;
  return d;
}
function scaleNoop() { return 1; }
export function noteLocalY(line, n, noteMs, now, timelineScale, height = 900) {
  const d = noteDistPx(line, n, noteMs, now, timelineScale, height);
  return n.above ? d : -d;
}
export function timeForDistPx(line, n, now, dist, timelineScale, height = 900) {
  const spd = Number.isFinite(n.speed) && n.speed > 1e-4 ? n.speed : 0;
  if (spd <= 0) return n.startMs;
  const base = basePxPerMs(timelineScale, height) * spd;
  if (base <= 1e-6) return now;
  const tr = speedTrackOf(line);
  let t = now;
  for (let k = 0; k < 3; k++) {
    const probe = { ...n, startMs: t, endMs: t };
    const ctrl = Math.max(1e-6, ctrlYOf(line, probe, now));
    const yOffPx = (n.yOffset || 0) * spd * height / 900;
    const h = tr.heightAt(now) - (dist + yOffPx) / (base * ctrl);
    t = Math.max(0, Math.round(tr.timeAtHeight(h)));
  }
  return t;
}

// ------------------------------------------------------------------ BPM 时间轴
export function normalizeSegments(segs, fallbackBpm) {
  const bpm = Number.isFinite(fallbackBpm) && fallbackBpm > 0 ? fallbackBpm : 120;
  const out = [];
  if (!segs || !segs.length) return [{ startMs: 0, bpm }];
  const sorted = segs.slice().filter((s) => Number.isFinite(s.startMs) && Number.isFinite(s.bpm) && s.bpm > 0).sort((a, b) => a.startMs - b.startMs);
  if (!sorted.length) return [{ startMs: 0, bpm }];
  if (sorted[0].startMs > 0) sorted.unshift({ startMs: 0, bpm });
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.startMs - s.startMs) < 0.5) out[out.length - 1] = { startMs: Math.round(s.startMs), bpm: s.bpm };
    else out.push({ startMs: Math.round(s.startMs), bpm: s.bpm });
  }
  return out;
}
export function parseBpmSegmentsString(s) {
  if (!s) return [];
  const out = [];
  for (const part of String(s).split('|')) {
    const [a, b] = part.split(':');
    const t = parseFloat(a), v = parseFloat(b);
    if (Number.isFinite(t) && Number.isFinite(v) && v > 0) out.push({ startMs: Math.round(t), bpm: v });
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}
export function encodeBpmSegmentsString(segs) {
  return (segs || []).map((s) => `${s.startMs}:${s.bpm}`).join('|');
}
export function bpmAtMs(ms, segs) {
  const list = segs && segs.length ? segs : [{ startMs: 0, bpm: 120 }];
  let cur = list[0];
  for (const s of list) { if (s.startMs <= ms) cur = s; else break; }
  return cur.bpm;
}
export function beatsAt(ms, segs) {
  const list = normalizeSegments(segs, 120);
  let beats = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i], e = list[i + 1];
    const t0 = s.startMs, t1 = e ? e.startMs : ms;
    if (ms <= s.startMs) break;
    const end = Math.min(ms, t1);
    beats += (end - t0) * s.bpm / 60000;
    if (ms <= t1) break;
  }
  return beats;
}
export function startBeatsOf(segs) { return segs.map((s) => beatsAt(s.startMs, segs)); }
export function msAtBeat(beat, segs) {
  const list = normalizeSegments(segs, 120);
  let b = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const next = list[i + 1];
    const endBeat = next ? next.startMs === 0 ? 0 : beatsAt(next.startMs, list) : Infinity;
    if (beat <= endBeat || !next) return s.startMs + (beat - b) * 60000 / s.bpm;
    b = endBeat;
  }
  return 0;
}

export class BpmMap {
  constructor(items) { // [{startBeat, bpm}]
    this.items = items.slice().sort((a, b) => a.startBeat - b.startBeat);
    this.startMs = [0];
    for (let i = 1; i < this.items.length; i++) {
      this.startMs[i] = this.startMs[i - 1] + (this.items[i].startBeat - this.items[i - 1].startBeat) * 60000 / this.items[i - 1].bpm;
    }
  }
  msAtBeats(beats) {
    let i = 0;
    for (let k = 0; k < this.items.length; k++) if (this.items[k].startBeat <= beats + 1e-9) i = k; else break;
    return this.startMs[i] + (beats - this.items[i].startBeat) * 60000 / this.items[i].bpm;
  }
  beatsAtMs(ms) {
    let i = 0;
    for (let k = 0; k < this.items.length; k++) if (this.startMs[k] <= ms + 1e-9) i = k; else break;
    return this.items[i].startBeat + (ms - this.startMs[i]) * this.items[i].bpm / 60000;
  }
}

// ------------------------------------------------------------------ 噪域（RPE blockAreaList / 官谱）
export const NOISE_TRACKS = ['moveXEvents', 'moveYEvents', 'rotateEvents', 'scaleXEvents', 'scaleYEvents'];
const NOISE_ANCHOR_TRACKS = [...NOISE_TRACKS, 'scaleEvents'];
const HUGE_MS = 1e15;

export function makeNoiseArea(partial = {}) {
  return Object.assign({
    name: '', left: -250, bottom: -150, right: 250, top: 150,
    appearMs: 0, disappearMs: Infinity, invert: false,
    intervals: [], tracks: {}, layerId: '', rectKeys: [],
    visible: true, warning: false, dirty: false, raw: null, pgr: false,
  }, partial);
}
function numOr(v, d) { const n = +v; return Number.isFinite(n) ? n : d; }
function noisePctX(p) { return (p - 0.5) * 2 * 675; }
function noisePctY(p) { return (0.5 - p) * 2 * 450; }
function parseFrphiNoise(fr) {
  if (!fr || typeof fr !== 'object') return null;
  const keys = [];
  if (Array.isArray(fr.rectKeys)) for (const o of fr.rectKeys) {
    if (!o) continue;
    const t = +o.t, l = +o.l, b = +o.b, r = +o.r, top = +o.top;
    if ([t, l, b, r, top].every(Number.isFinite)) keys.push({ timeMs: Math.round(t), left: l, bottom: b, right: r, top });
  }
  keys.sort((a, b) => a.timeMs - b.timeMs);
  let ivs = null;
  if (Array.isArray(fr.intervals)) {
    ivs = [];
    for (const e of fr.intervals) {
      if (!e) continue; const s = +e.s, d = +e.e;
      if (!Number.isFinite(s) || !Number.isFinite(d)) continue;
      ivs.push({ startMs: Math.min(s, d), endMs: Math.max(s, d), readyFlash: numOr(e.rf, 0.5) });
    }
  }
  const ap = +fr.appearMs, dp = +fr.disappearMs;
  return {
    keys, visible: fr.visible !== false, warning: !!fr.warning,
    appearMs: Number.isFinite(ap) ? ap : null,
    disappearMs: Number.isFinite(dp) ? (dp >= 1e14 ? Infinity : dp) : null,
    intervals: ivs,
  };
}
function parseNoiseEventList(arr, atFn) {
  if (!Array.isArray(arr) || !arr.length) return null;
  const out = [];
  for (const e of arr) {
    if (!e) continue;
    const s = atFn(e.startTime), d = atFn(e.endTime);
    if (!Number.isFinite(s) || !Number.isFinite(d)) continue;
    const v0 = +e.start, v1 = e.end === undefined ? v0 : +e.end;
    if (!Number.isFinite(v0) || !Number.isFinite(v1)) continue;
    const an = e.anchor && typeof e.anchor === 'object' ? e.anchor : null;
    out.push({
      startMs: Math.min(s, d), endMs: Math.max(s, d), start: v0, end: v1,
      easing: +(e.easingType ?? 1), anchorX: an && Number.isFinite(+an.x) ? +an.x : NaN, anchorY: an && Number.isFinite(+an.y) ? +an.y : NaN,
    });
  }
  out.sort((a, b) => a.startMs - b.startMs);
  return out.length ? out : null;
}
/** RPE 噪域（节拍三元组）→ 内部模型 */
export function parseNoiseRpe(o, bpmMap, offsetMs = 0) {
  if (!o || typeof o !== 'object') return makeNoiseArea();
  const at = (a) => (Array.isArray(a) ? bpmMap.msAtBeats(tripleBeats(a)) + offsetMs : NaN);
  const bl = o.bottomLeft || {}, tr = o.topRight || {};
  let l = numOr(bl.x, -250), b = numOr(bl.y, -150), r = numOr(tr.x, 250), t = numOr(tr.y, 150);
  if (r < l) { const x = l; l = r; r = x; }
  if (t < b) { const y = b; b = t; t = y; }
  const appearRaw = at(o.appearTime), disRaw = at(o.disappearTime);
  const appear = Number.isFinite(appearRaw) ? appearRaw : 0;
  let disappear = Number.isFinite(disRaw) ? disRaw : Infinity;
  if (disappear < appear) disappear = appear;
  const intervals = [];
  if (Array.isArray(o.activeIntervals)) for (const e of o.activeIntervals) {
    if (!e) continue;
    const s = at(e.startTime), d = at(e.endTime);
    if (!Number.isFinite(s) || !Number.isFinite(d)) continue;
    let rf = 0.5;
    if (typeof e.readyFlash === 'boolean') rf = e.readyFlash ? 0.5 : 0;
    else if (typeof e.readyFlash === 'number' && Number.isFinite(e.readyFlash) && e.readyFlash >= 0) rf = e.readyFlash;
    intervals.push({ startMs: Math.min(s, d), endMs: Math.max(s, d), readyFlash: rf });
  }
  intervals.sort((a, b) => a.startMs - b.startMs);
  const tracks = {};
  for (const tk of NOISE_TRACKS) { const evs = parseNoiseEventList(o[tk], at); if (evs) tracks[tk] = evs; }
  const fr = parseFrphiNoise(o._frphi);
  return makeNoiseArea({
    name: String(o.Name ?? ''), left: l, bottom: b, right: r, top: t,
    appearMs: fr && fr.appearMs !== null ? fr.appearMs : appear,
    disappearMs: fr && fr.disappearMs !== null ? fr.disappearMs : disappear,
    invert: !!o.isInvert, intervals: fr && fr.intervals ? fr.intervals : intervals, tracks,
    layerId: String(o.layerId ?? ''), rectKeys: fr ? fr.keys : [], visible: fr ? fr.visible : true, warning: fr ? fr.warning : false,
    dirty: !!fr, raw: o, pgr: false,
  });
}
/** 官谱噪域（百分比区域 + 秒制时间 + 终点事件）→ 内部模型 */
export function parseNoisePgr(o) {
  if (!o || typeof o !== 'object') return makeNoiseArea();
  const pct = (k, key, d) => { const q = o[k] && typeof o[k] === 'object' ? o[k][key] : undefined; return Number.isFinite(+q) ? +q : d; };
  let l = noisePctX(pct('bottomLeftPercentage', 'x', 0.5)), r = noisePctX(pct('topRightPercentage', 'x', 0.5));
  let t = noisePctY(pct('bottomLeftPercentage', 'y', 0.5)), b = noisePctY(pct('topRightPercentage', 'y', 0.5));
  if (r < l) { const x = l; l = r; r = x; }
  if (t < b) { const y = b; b = t; t = y; }
  const sec = (key) => { const v = +o[key]; return Number.isFinite(v) ? v * 1000 : NaN; };
  const appearS = sec('appearTime'), disappearS = sec('disappearTime'), enableS = sec('enableTime'), disableS = sec('disableTime');
  const appear = Number.isFinite(appearS) ? appearS : Number.isFinite(enableS) ? enableS : 0;
  let disappear = Number.isFinite(disappearS) ? disappearS : Number.isFinite(disableS) ? disableS : Infinity;
  if (disappear < appear) disappear = appear;
  const a0 = Number.isFinite(enableS) ? enableS : appear;
  const a1 = Number.isFinite(disableS) ? disableS : disappear;
  const intervals = [{ startMs: Math.min(a0, a1), endMs: Math.max(a0, a1), readyFlash: 0 }];
  const tracks = {};
  if (Array.isArray(o.moveEvents) && o.moveEvents.length) {
    const xs = [], ys = []; let pt = 0, px = 0, py = 0;
    for (const e of o.moveEvents) {
      if (!e) continue; const tt = +e.time; if (!Number.isFinite(tt)) continue;
      const tms = tt * 1000; const ep = e.endPosition || {};
      const vx = noisePctX(numOr(ep.x, 0)), vy = noisePctY(numOr(ep.y, 0));
      const end = Math.max(pt, tms);
      xs.push({ startMs: pt, endMs: end, start: px, end: vx, easing: +(e.easeTypeX ?? 1), anchorX: NaN, anchorY: NaN });
      ys.push({ startMs: pt, endMs: end, start: py, end: vy, easing: +(e.easeTypeY ?? 1), anchorX: NaN, anchorY: NaN });
      pt = end; px = vx; py = vy;
    }
    if (xs.length) { tracks.moveXEvents = xs; tracks.moveYEvents = ys; }
  }
  if (Array.isArray(o.rotateEvents) && o.rotateEvents.length) {
    const evs = []; let pt = 0, pv = 0;
    for (const e of o.rotateEvents) {
      if (!e) continue; const tt = +e.time; if (!Number.isFinite(tt)) continue;
      const tms = tt * 1000; const v = numOr(e.rotation, 0); const an = e.anchor || {};
      evs.push({ startMs: pt, endMs: Math.max(pt, tms), start: pv, end: v, easing: +(e.easeType ?? 1), anchorX: Number.isFinite(+an.x) ? +an.x : NaN, anchorY: Number.isFinite(+an.y) ? +an.y : NaN });
      pt = Math.max(pt, tms); pv = v;
    }
    if (evs.length) tracks.rotateEvents = evs;
  }
  if (Array.isArray(o.scaleEvents) && o.scaleEvents.length) {
    const xs = [], ys = []; let pt = 0, px = 1, py = 1;
    for (const e of o.scaleEvents) {
      if (!e) continue; const tt = +e.time; if (!Number.isFinite(tt)) continue;
      const tms = tt * 1000; const sc = e.scale || {}; const vx = numOr(sc.x, 1), vy = numOr(sc.y, 1); const an = e.anchor || {};
      const end = Math.max(pt, tms); const ax = Number.isFinite(+an.x) ? +an.x : NaN, ay = Number.isFinite(+an.y) ? +an.y : NaN;
      xs.push({ startMs: pt, endMs: end, start: px, end: vx, easing: +(e.easeTypeX ?? 1), anchorX: ax, anchorY: ay });
      ys.push({ startMs: pt, endMs: end, start: py, end: vy, easing: +(e.easeTypeY ?? 1), anchorX: ax, anchorY: ay });
      pt = end; px = vx; py = vy;
    }
    if (xs.length) { tracks.scaleXEvents = xs; tracks.scaleYEvents = ys; }
  }
  const fr = parseFrphiNoise(o._frphi);
  return makeNoiseArea({
    name: String(o.Name ?? ''), left: l, bottom: b, right: r, top: t,
    appearMs: fr && fr.appearMs !== null ? fr.appearMs : appear,
    disappearMs: fr && fr.disappearMs !== null ? fr.disappearMs : disappear,
    invert: !!o.isSubtract, intervals: fr && fr.intervals ? fr.intervals : intervals, tracks,
    rectKeys: fr ? fr.keys : [], visible: fr ? fr.visible : true, warning: fr ? fr.warning : false,
    dirty: !!fr, raw: o, pgr: true,
  });
}
export function parseNoiseAuto(o, bpmMap, offsetMs = 0) {
  if (o && (o.bottomLeftPercentage !== undefined || o.topRightPercentage !== undefined)) return parseNoisePgr(o);
  return parseNoiseRpe(o, bpmMap, offsetMs);
}

/** 噪域事件轨道在 now 的值（线性；没有轨道返回 fallback） */
export function noiseTrackValue(a, track, now, fallback) {
  const list = a.tracks && a.tracks[track];
  if (!list || !list.length) return fallback;
  let lo = 0, hi = list.length - 1, hit = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].startMs <= now) { hit = m; lo = m + 1; } else hi = m - 1; }
  if (hit < 0) return fallback;
  const e = list[hit];
  if (e.endMs <= e.startMs) return e.end;
  const p = clamp((now - e.startMs) / (e.endMs - e.startMs), 0, 1);
  return e.start + (e.end - e.start) * p;
}
export function noiseRectAt(a, now) {
  const ks = a.rectKeys;
  if (ks && ks.length) {
    if (now <= ks[0].timeMs) { const k = ks[0]; return [k.left, k.bottom, k.right, k.top]; }
    const last = ks[ks.length - 1]; if (now >= last.timeMs) return [last.left, last.bottom, last.right, last.top];
    let lo = 0, hi = ks.length - 1; while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (ks[m].timeMs <= now) lo = m; else hi = m; }
    const k0 = ks[lo], k1 = ks[hi]; const p = clamp((now - k0.timeMs) / Math.max(1, k1.timeMs - k0.timeMs), 0, 1);
    return [lerp(k0.left, k1.left, p), lerp(k0.bottom, k1.bottom, p), lerp(k0.right, k1.right, p), lerp(k0.top, k1.top, p)];
  }
  return [a.left ?? -250, a.bottom ?? -150, a.right ?? 250, a.top ?? 150];
}
export function noiseAlive(a, now) { return a.visible !== false && now >= (a.appearMs ?? 0) && now < (a.disappearMs ?? Infinity); }
export function noiseActive(a, now) {
  if (!(now >= (a.appearMs ?? 0) && now < (a.disappearMs ?? Infinity))) return false;
  const ivs = a.intervals || [];
  if (!ivs.length) return true;
  for (const iv of ivs) { if (now >= iv.startMs && now < iv.endMs) return true; if (iv.startMs === iv.endMs && now >= iv.startMs && now < iv.startMs + 1) return true; }
  return false;
}
export function noiseIntensity(a, now) {
  if (noiseActive(a, now)) return 1;
  for (const iv of a.intervals || []) {
    const rf = (iv.readyFlash ?? 0) * 1000; if (rf <= 0) continue;
    const t0 = iv.startMs - rf;
    if (now >= t0 && now < iv.startMs) { const p = clamp((now - t0) / rf, 0, 1); return ((1 + Math.cos(p * Math.PI * 6)) / 2) * 0.6; }
  }
  return 0;
}
/** 采样一块噪域：屏幕像素下的四个角（左上、右上、右下、左下）+ 中心 + 亮度 */
export function noiseSample(a, now, W = 1600, H = 900) {
  if (!noiseAlive(a, now)) return null;
  const cw = chartWidthPx(W, H), ch = Math.min(H, W / CHART_ASPECT) * (900 / 900);
  const chH = cw * 9 / 16;
  const [l, b, r, t] = noiseRectAt(a, now);
  const cxW = (l + r) / 2, cyW = (b + t) / 2;
  const mx = noiseTrackValue(a, 'moveXEvents', now, cxW) - cxW;
  const my = noiseTrackValue(a, 'moveYEvents', now, cyW) - cyW;
  const rot = noiseTrackValue(a, 'rotateEvents', now, 0);
  const scx = noiseTrackValue(a, 'scaleXEvents', now, 1);
  const scy = noiseTrackValue(a, 'scaleYEvents', now, 1);
  const rad = rot * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
  const sx = (wx) => W / 2 + wx * (cw / 1350);
  const sy = (wy) => H / 2 - wy * (chH / 900);
  const dx = [l - cxW, r - cxW, r - cxW, l - cxW], dy = [t - cyW, t - cyW, b - cyW, b - cyW];
  const xs = new Array(4), ys = new Array(4);
  for (let i = 0; i < 4; i++) {
    const lx = dx[i] * scx, ly = dy[i] * scy;
    const wx = lx * cos - ly * sin + cxW + mx, wy = lx * sin + ly * cos + cyW + my;
    xs[i] = sx(wx); ys[i] = sy(wy);
  }
  return { active: noiseActive(a, now), intensity: noiseIntensity(a, now), warning: !!a.warning, xs, ys, cx: sx(cxW + mx), cy: sy(cyW + my), l, b, r, t };
}
export function noiseSampleContains(s, px, py) {
  if (!s) return false;
  let pos = false, neg = false;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) & 3;
    const cross = (s.xs[j] - s.xs[i]) * (py - s.ys[i]) - (s.ys[j] - s.ys[i]) * (px - s.xs[i]);
    if (cross > 0) pos = true; else if (cross < 0) neg = true;
    if (pos && neg) return false;
  }
  return true;
}
/**
 * 噪域时间索引（对齐 Android NoiseTimeIndex.kt）：
 * 按 appearMs 升序 + 消失时间前缀最大值 maxEnd，每帧一次二分把「已经结束」的块整段跳过，
 * 再往后扫到第一个 appearMs > t 为止。不假设区域互不相交，命中后仍逐个判 noiseAlive。
 * 一万四千块噪域的官谱不再每帧全量遍历。
 */
export class NoiseTimeIndex {
  constructor() { this.sorted = []; this.idxOf = []; this.maxEnd = []; this._stamp = null; this.lastBuildRebuilt = false; }
  invalidate() { this._stamp = null; }
  build(list) {
    this.lastBuildRebuilt = false;
    const n = list ? list.length : 0;
    if (!n) { this.sorted = []; this.idxOf = []; this.maxEnd = []; this._stamp = null; return; }
    // 内容没变就不重建（每帧调用）；长度 + 首末元素身份判定
    if (this._stamp && this._stamp.n === n && this._stamp.first === list[0] && this._stamp.last === list[n - 1]) return;
    const order = new Array(n);
    for (let i = 0; i < n; i++) order[i] = i;
    order.sort((a, b) => ((list[a] && list[a].appearMs) || 0) - ((list[b] && list[b].appearMs) || 0));
    const sorted = new Array(n), ids = new Array(n), me = new Array(n);
    let run = -Infinity;
    for (let k = 0; k < n; k++) {
      const i = order[k], a = list[i];
      sorted[k] = a; ids[k] = i;
      const dis = a && Number.isFinite(a.disappearMs) ? a.disappearMs : Infinity;
      if (dis > run) run = dis;
      me[k] = run;
    }
    this.sorted = sorted; this.idxOf = ids; this.maxEnd = me;
    this._stamp = { n, first: list[0], last: list[n - 1] };
    this.lastBuildRebuilt = true;
  }
  /** 返回 [t] 时刻可能存活（appearMs <= t < disappearMs）的区域下标数组 */
  query(now) {
    const n = this.sorted.length; const out = [];
    if (!n) return out;
    const me = this.maxEnd;
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (me[mid] <= now) lo = mid + 1; else hi = mid; }
    for (let k = lo; k < n; k++) {
      const a = this.sorted[k];
      if (((a && a.appearMs) || 0) > now) break;
      if (now < (a && Number.isFinite(a.disappearMs) ? a.disappearMs : Infinity)) out.push(this.idxOf[k]);
    }
    return out;
  }
}

/** 屏幕点是否落在某块亮着的真噪域里 */
export function noiseJammedAt(areas, px, py, now, W = 1600, H = 900) {
  for (let i = areas.length - 1; i >= 0; i--) {
    const a = areas[i];
    if (!a || a.visible === false || a.warning) continue;
    if (!noiseAlive(a, now) || !noiseActive(a, now)) continue;
    const s = noiseSample(a, now, W, H);
    if (s && noiseSampleContains(s, px, py)) return a;
  }
  return null;
}
function ensureNoiseAnchors(o) {
  for (const tk of NOISE_ANCHOR_TRACKS) {
    const arr = o[tk]; if (!Array.isArray(arr)) continue;
    for (const e of arr) {
      if (!e || typeof e !== 'object') continue;
      const an = e.anchor;
      if (!an || !Number.isFinite(+an.x) || !Number.isFinite(+an.y)) e.anchor = { x: 0.5, y: 0.5 };
    }
  }
  return o;
}
function noiseRectTracks(keys) {
  const w0 = Math.max(1e-3, keys[0].right - keys[0].left), h0 = Math.max(1e-3, keys[0].top - keys[0].bottom);
  const mx = [], my = [], sx = [], sy = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i], n = keys[i + 1];
    const cx0 = (k.left + k.right) / 2, cy0 = (k.bottom + k.top) / 2, cx1 = (n.left + n.right) / 2, cy1 = (n.bottom + n.top) / 2;
    const t0 = k.timeMs, t1 = n.timeMs;
    mx.push({ startMs: t0, endMs: t1, start: cx0, end: cx1, easing: 1 });
    my.push({ startMs: t0, endMs: t1, start: cy0, end: cy1, easing: 1 });
    sx.push({ startMs: t0, endMs: t1, start: (k.right - k.left) / w0, end: (n.right - n.left) / w0, easing: 1 });
    sy.push({ startMs: t0, endMs: t1, start: (k.top - k.bottom) / h0, end: (n.top - n.bottom) / h0, easing: 1 });
  }
  return { moveXEvents: mx, moveYEvents: my, scaleXEvents: sx, scaleYEvents: sy };
}

// ------------------------------------------------------------------ RPE 解析
function tripleBeats(a) {
  if (!Array.isArray(a)) return 0;
  return (+a[0] || 0) + (+a[1] || 0) / (+a[2] || 1);
}
function parseRgbAny(v) {
  if (v === null || v === undefined) return -1;
  if (Array.isArray(v)) return ((clamp(+v[0] || 0, 0, 255) << 16) | (clamp(+v[1] || 0, 0, 255) << 8) | clamp(+v[2] || 0, 0, 255)) >>> 0;
  if (typeof v === 'string') {
    const m = v.match(/(\d+)\D+(\d+)\D+(\d+)/);
    if (m) return ((clamp(+m[1], 0, 255) << 16) | (clamp(+m[2], 0, 255) << 8) | clamp(+m[3], 0, 255)) >>> 0;
  }
  return -1;
}
function animTrack(events, day, bpmMap) {
  if (!events || !events.length) return { at: () => day, times: [] };
  const evs = events.filter(Boolean).map((e) => ({
    t0: bpmMap.msAtBeats(tripleBeats(e.startTime)),
    t1: bpmMap.msAtBeats(tripleBeats(e.endTime)),
    v0: +(e.start ?? e.value ?? day), v1: +(e.end ?? e.start ?? day),
    ease: +(e.easingType ?? 0),
  })).sort((a, b) => a.t0 - b.t0);
  const times = [];
  for (const e of evs) { times.push(e.t0); if (Number.isFinite(e.t1)) times.push(e.t1); }
  return {
    times,
    at(t) {
      let cur = null;
      for (const e of evs) { if (e.t0 <= t + 1e-6) cur = e; else break; }
      if (!cur) return evs[0].v0;
      if (t >= cur.t1 || cur.t1 <= cur.t0) return cur.v1;
      const p = clamp((t - cur.t0) / (cur.t1 - cur.t0), 0, 1);
      return cur.v0 + (cur.v1 - cur.v0) * ease(cur.ease, p);
    },
  };
}
/** 多层 eventLayers 相加（Phira Anim::chain）：每层各自求值后求和，采样时刻取所有层的并集 */
function animTrackLayers(layerEvents, day, bpmMap) {
  const layers = (layerEvents || []).filter((a) => Array.isArray(a) && a.length).map((a) => animTrack(a, day, bpmMap));
  if (!layers.length) return { at: () => day, times: [] };
  if (layers.length === 1) return layers[0];
  const times = [];
  for (const tr of layers) for (const t of tr.times) times.push(t);
  return { times, at(t) { let s = 0; for (const tr of layers) s += tr.at(t); return s; } };
}
function parseCtrlArr(arr, key) {
  if (!Array.isArray(arr)) return [];
  return arr.filter(Boolean).map((o) => ({ easing: +(o.easing ?? 0), x: +(o.x ?? 0), value: +(o[key] ?? o.value ?? 1) }));
}
const H_CANDIDATES = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96];
const V_CANDIDATES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64];
const MAX_HLINES = 96;
function nearInt(v) { return Math.abs(v - Math.round(v)) < 1e-4; }
function gcdInt(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a || 1; }
/** 与 Android PezImporter.inferHLines 一致：优先分母最小公倍数，其次能精确表示所有时间的最粗格 */
export function inferHLines(beats, denoms = []) {
  if (!beats || !beats.length) return 4;
  let lcm = 1;
  for (const d of denoms) { if (!(d > 0)) continue; lcm = lcm / gcdInt(lcm, d) * d; if (lcm > MAX_HLINES) break; }
  if (lcm >= 1 && lcm <= MAX_HLINES && beats.every((b) => nearInt(b * lcm))) return lcm;
  for (const h of H_CANDIDATES) { if (h > MAX_HLINES) break; if (beats.every((b) => nearInt(b * h))) return h; }
  return MAX_HLINES;
}
export function inferVLines(pos) {
  if (!pos || !pos.length) return 8;
  for (const v of V_CANDIDATES) if (pos.every((p) => nearInt((p + 1) * v / 2))) return v;
  return 16;
}
function inferGridFromRpe(notes) {
  const beats = [], denoms = [], pos = [];
  for (const n of notes) {
    beats.push(n._beat ?? 0); denoms.push(n._denom || 1); pos.push(n.posX);
  }
  return { hLines: inferHLines(beats, denoms), vLines: inferVLines(pos) };
}
/** 解析 RPEJSON（chart.json） */
export function parseRpe(obj, extra = {}) {
  const meta = obj.META || {};
  const offsetMs = +(meta.offset ?? 0) || 0;
  const bpmArr = Array.isArray(obj.BPMList) && obj.BPMList.length ? obj.BPMList : [{ bpm: 120, startTime: [0, 0, 1] }];
  const items = bpmArr.map((b) => ({ startBeat: tripleBeats(b.startTime), bpm: +(b.bpm ?? 120) > 0 ? +(b.bpm ?? 120) : 120 })).sort((a, b) => a.startBeat - b.startBeat);
  const bpmMap = new BpmMap(items);
  const segs = items.map((it, i) => ({ startMs: Math.round(bpmMap.startMs[i] + offsetMs), bpm: it.bpm }));
  const bpm = items[0].bpm;
  const jll = Array.isArray(obj.judgeLineList) ? obj.judgeLineList : [];
  const lines = [], notes = [];
  let nextLineId = 0;
  const lineIdByIndex = [];
  // 先把线建出来（father 用下标引用）
  for (let li = 0; li < jll.length; li++) {
    const jl = jll[li] || {};
    const layers = (jl.eventLayers || []).filter(Boolean);
    const ax = animTrackLayers(layers.map((l) => l.moveXEvents), 0, bpmMap);
    const ay = animTrackLayers(layers.map((l) => l.moveYEvents), 0, bpmMap);
    const ar = animTrackLayers(layers.map((l) => l.rotateEvents), 0, bpmMap);
    const asp = animTrackLayers(layers.map((l) => l.speedEvents), 1, bpmMap);
    const aal = animTrackLayers(layers.map((l) => l.alphaEvents), 255, bpmMap);
    const ext = jl.extended || {};
    const asx = animTrack(ext.scaleXEvents, 1, bpmMap);
    const asy = animTrack(ext.scaleYEvents, 1, bpmMap);
    const posPct = 50;
    const lineY = (50 - posPct) * 9;
    const times = new Set([0]);
    for (const tr of [ax, ay, ar, asp, aal, asx, asy]) for (const t of tr.times) if (Number.isFinite(t)) times.add(Math.round(t));
    // RPE 事件边界保持跳变/连续：所有事件端点都成为关键帧采样点（相邻重复值合并）
    const kfs = [];
    let prev = null;
    for (const t of Array.from(times).sort((a, b) => a - b)) {
      const k = {
        timeMs: t + offsetMs,
        moveX: clamp(ax.at(t) / 675, -1e6, 1e6),
        moveY: (lineY - ay.at(t)) / 450,
        rotate: -ar.at(t),
        speed: clamp(asp.at(t), -1e6, 1e6),
        alpha: clamp(aal.at(t) / 255, -1, 1),
        scaleX: asx.at(t), scaleY: asy.at(t),
      };
      if (!Number.isFinite(k.speed)) k.speed = 1;
      if (prev && Math.abs(prev.moveX - k.moveX) < 1e-5 && Math.abs(prev.moveY - k.moveY) < 1e-5 && Math.abs(prev.rotate - k.rotate) < 1e-5 && Math.abs(prev.speed - k.speed) < 1e-5 && Math.abs(prev.alpha - k.alpha) < 1e-5 && Math.abs(prev.scaleX - k.scaleX) < 1e-5 && Math.abs(prev.scaleY - k.scaleY) < 1e-5) continue;
      kfs.push(k); prev = k;
    }
    const texture = (jl.Texture && jl.Texture !== 'line.png') ? String(jl.Texture).replace(/\\/g, '/').split('/').pop() : '';
    const textEvents = [];
    if (Array.isArray(ext.textEvents)) {
      for (const e of ext.textEvents) {
        if (!e) continue;
        textEvents.push({ startMs: Math.round(bpmMap.msAtBeats(tripleBeats(e.startTime)) + offsetMs), endMs: Math.round(bpmMap.msAtBeats(tripleBeats(e.endTime)) + offsetMs), start: String(e.start ?? ''), end: String(e.end ?? e.start ?? ''), easingType: +(e.easingType ?? 0), font: e.font ? String(e.font) : '', linkGroup: +(e.linkgroup ?? 0) });
      }
    }
    const colorEvents = [];
    if (Array.isArray(ext.colorEvents)) {
      for (const e of ext.colorEvents) {
        if (!e) continue;
        colorEvents.push({ startMs: Math.round(bpmMap.msAtBeats(tripleBeats(e.startTime)) + offsetMs), endMs: Math.round(bpmMap.msAtBeats(tripleBeats(e.endTime)) + offsetMs), start: parseRgbAny(e.start), end: parseRgbAny(e.end), easingType: +(e.easingType ?? 1) });
      }
    }
    const incline = Array.isArray(ext.inclineEvents) ? ext.inclineEvents.filter(Boolean).map((e) => ({ startMs: Math.round(bpmMap.msAtBeats(tripleBeats(e.startTime)) + offsetMs), endMs: Math.round(bpmMap.msAtBeats(tripleBeats(e.endTime)) + offsetMs), start: +(e.start ?? 0), end: +(e.end ?? 0), easing: +(e.easingType ?? 0) })) : [];
    const id = nextLineId++;
    lineIdByIndex[li] = id;
    const line = makeLine(id, {
      name: jl.Name || (texture ? '' : 'line'), texture,
      posPct, moveX: 0, moveY: 0, rotate: 0, speed: 1, alpha: 1,
      keyframes: kfs,
      fatherId: jl.father ?? -1, rotWithFather: !!jl.rotateWithFather,
      scaleX: 1, scaleY: 1, zOrder: +(jl.zOrder ?? 0), cover: +(jl.isCover ?? 0) === 1,
      textEvents, colorEvents, lineText: '',
      textEnterFx: +(ext.textEnterFx ?? 0), textExitFx: +(ext.textExitFx ?? 0), textEnterMs: +(ext.textEnterMs ?? 300), textExitMs: +(ext.textExitMs ?? 300),
      ctrlY: parseCtrlArr(jl.yControl, 'y'), ctrlPos: parseCtrlArr(jl.posControl, 'pos'), ctrlSize: parseCtrlArr(jl.sizeControl, 'size'), ctrlAlpha: parseCtrlArr(jl.alphaControl, 'alpha'), incline,
    });
    if (!kfs.length) {
      line.moveX = 0; line.moveY = 0; line.rotate = 0; line.speed = clamp(asp.at(0), -1e6, 1e6) || 1;
      line.alpha = clamp(aal.at(0) / 255, -1, 1); line.scaleX = asx.at(0); line.scaleY = asy.at(0);
    } else {
      line.moveX = kfs[0].moveX; line.moveY = kfs[0].moveY; line.rotate = kfs[0].rotate; line.speed = kfs[0].speed; line.alpha = kfs[0].alpha; line.scaleX = kfs[0].scaleX; line.scaleY = kfs[0].scaleY;
    }
    lines.push(line);
    // notes
    for (const jn of (jl.notes || [])) {
      if (!jn) continue;
      const type = +(jn.type ?? 1);
      const sB = tripleBeats(jn.startTime);
      const eB = type === 2 ? tripleBeats(jn.endTime) : sB;
      const start = Math.round(bpmMap.msAtBeats(sB) + offsetMs);
      const end = Math.max(start, Math.round(bpmMap.msAtBeats(eB) + offsetMs));
      const tint = parseRgbAny(jn.tint);
      const tintHit = parseRgbAny(jn.tintHitEffects ?? jn.tintHit);
      const note = makeNote(type, start, end, +(jn.positionX ?? 0) / 675, passOfType(type), id, +(jn.above ?? 1) === 1, {
        fake: +(jn.isFake ?? 0) === 1,
        speed: Number.isFinite(+jn.speed) ? +jn.speed : 1,
        yOffset: +(jn.yOffset ?? 0),
        alpha: clamp((+(jn.alpha ?? 255)) / 255, 0, 1),
        size: +(jn.size ?? 1),
        visibleTime: +(jn.visibleTime ?? 999999),
        judgeArea: +(jn.judgeArea ?? 1),
        tint: tint >= 0 ? tint : -1, tintHit: tintHit >= 0 ? tintHit : -1,
        hitsound: jn.hitsound ? String(jn.hitsound) : '',
      });
      Object.defineProperty(note, '_beat', { value: sB, enumerable: false, writable: true });
      Object.defineProperty(note, '_denom', { value: Array.isArray(jn.startTime) ? (jn.startTime[2] || 1) : 1, enumerable: false, writable: true });
      notes.push(note);
    }
  }
  // father 是线在 judgeLineList 里的下标，不是 line.id；转换成 id
  for (let i = 0; i < lines.length; i++) {
    const jl = jll[i] || {};
    const f = jl.father ?? -1;
    if (f >= 0 && f < lineIdByIndex.length && f !== i) lines[i].fatherId = lineIdByIndex[f]; else lines[i].fatherId = -1;
  }
  // 推断横线/竖线（对齐 Android PezImporter.inferHLines / inferVLines）
  const grid = inferGridFromRpe(notes);
  const hLines = extra.hLines || grid.hLines;
  const vLines = extra.vLines || grid.vLines;
  const noiseRaw = Array.isArray(obj.blockAreaList) ? obj.blockAreaList : [];
  const noiseAreas = noiseRaw.map((n) => parseNoiseAuto(n, bpmMap, offsetMs));
  return {
    lines, notes, bpm, bpmOffsetMs: offsetMs, bpmSegments: items.length > 1 ? segs.map((s) => ({ startMs: s.startMs - offsetMs, bpm: s.bpm })) : [],
    hLines, vLines, format: 'rpe',
    meta: {
      name: String(meta.name ?? ''), composer: String(meta.composer ?? ''), charter: String(meta.charter ?? ''),
      level: String(meta.level ?? ''), delayMs: 0, linePosPct: lines[0]?.posPct ?? 60,
      ...extra.metaOverride,
    },
    noiseAreas, videos: extra.videos || [], extraEffects: extra.extraEffects || '',
    extraAssets: extra.extraAssets || {}, warnings: extra.warnings || [],
  };
}

// ------------------------------------------------------------------ Phigros 官谱（PGR JSON）解析
const PGR_SPEED_SCALE = 4.5;
const PGR_HOLD_GAP_MS = 1;
function pgrSegPts(segs) {
  if (!segs.length) return [];
  const pts = [[segs[0].t0, segs[0].v0]];
  for (const s of segs) {
    const last = pts[pts.length - 1];
    if (Math.abs(last[0] - s.t0) < 1e-9) { if (Math.abs(last[1] - s.v0) > 1e-9) pts.push([s.t0, s.v0]); }
    else pts.push([s.t0, s.v0]);
    const cur = pts[pts.length - 1];
    if (Math.abs(cur[0] - s.t1) < 1e-9) pts[pts.length - 1] = [s.t1, s.v1]; else pts.push([s.t1, s.v1]);
  }
  return pts;
}
function pgrStepPts(segs) { const pts = []; for (const s of segs) { pts.push([s.t0, s.v0]); pts.push([s.t1, s.v0]); } return pts; }
function pgrEval(pts, t) {
  if (!pts.length) return 0;
  if (t < pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1]; if (t >= last[0]) return last[1];
  let lo = 0, hi = pts.length - 1;
  while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (pts[m][0] <= t) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi]; const span = b[0] - a[0];
  if (span <= 1e-9) return b[1];
  return a[1] + (b[1] - a[1]) * ((t - a[0]) / span);
}
function pgrSameAt(pts, t) {
  let found = false, first = 0;
  for (const p of pts) {
    if (Math.abs(p[0] - t) > 1e-9) continue;
    if (!found) { first = p[1]; found = true; } else if (Math.abs(p[1] - first) > 1e-9) return false;
  }
  return true;
}
function pgrEvalJustBefore(pts, t) {
  if (!pts.length) return 0;
  const tl = t - PGR_HOLD_GAP_MS / 1000;
  if (tl <= pts[0][0]) return pts[0][1];
  let lo = -1;
  for (let k = 0; k < pts.length; k++) { if (pts[k][0] < t - 1e-9) lo = k; else break; }
  if (lo < 0) return pts[0][1];
  if (lo + 1 >= pts.length) return pts[lo][1];
  const a = pts[lo], b = pts[lo + 1]; const span = b[0] - a[0];
  if (span <= 1e-9) return a[1];
  return a[1] + (b[1] - a[1]) * clamp((tl - a[0]) / span, 0, 1);
}
export function parsePgr(obj, extra = {}) {
  const jll = Array.isArray(obj.judgeLineList) ? obj.judgeLineList : [];
  if (!jll.length) throw new Error('谱面里没有判定线');
  const formatVersion = +(obj.formatVersion ?? obj.formatversion ?? 3);
  const offsetSec = Number.isFinite(+obj.offset) ? +obj.offset : 0;
  const warnings = [];
  if (formatVersion !== 1 && formatVersion !== 3) warnings.push(`官谱 formatVersion = ${formatVersion}（只认 1 / 3），按 3 解析`);
  // 谱尾截断线（最大音符时间 + 1s）
  let maxNoteSec = 0;
  for (const line of jll) {
    if (!line) continue;
    let bpm = +line.bpm; if (!Number.isFinite(bpm) || bpm <= 0) bpm = 120;
    const u = 60 / 32 / bpm;
    for (const key of ['notesAbove', 'notesBelow']) for (const o of (line[key] || [])) {
      if (!o) continue; const t = +o.time; if (Number.isFinite(t) && t * u > maxNoteSec) maxNoteSec = t * u;
    }
  }
  const chartEndSec = maxNoteSec > 0 ? maxNoteSec + 1 : Infinity;
  const lines = [], notes = [];
  const beatsForGrid = [], denomsForGrid = [], posForGrid = [];
  const lineBpms = [];
  let nextId = 0, totalNotes = 0;
  for (let li = 0; li < jll.length; li++) {
    const line = jll[li]; if (!line) continue;
    let bpm = +line.bpm; if (!Number.isFinite(bpm) || bpm <= 0) bpm = 120;
    lineBpms.push(bpm);
    const unit = 60 / 32 / bpm;
    const plainSegs = (key) => {
      const arr = line[key]; if (!Array.isArray(arr)) return [];
      const out = [];
      for (const o of arr) {
        if (!o) continue;
        const st = Number.isFinite(+o.startTime) ? +o.startTime : 0;
        let et = Number.isFinite(+o.endTime) ? +o.endTime : st;
        if (et < st) continue;
        const t0 = (st < 0 ? 0 : st) * unit;
        if (t0 >= chartEndSec) continue;
        const v0 = Number.isFinite(+o.start) ? +o.start : 0;
        const v1 = Number.isFinite(+o.end) ? +o.end : v0;
        out.push({ t0, t1: Math.min(et * unit, chartEndSec), v0, v1 });
      }
      out.sort((a, b) => a.t0 - b.t0);
      return out;
    };
    let moveX = [], moveY = [];
    if (formatVersion === 1) {
      const raw = plainSegs('judgeLineMoveEvents');
      moveX = raw.map((s) => ({ ...s, v0: Math.floor(s.v0 / 1000) / 440 - 1, v1: Math.floor(s.v1 / 1000) / 440 - 1 }));
      moveY = raw.map((s) => ({ ...s, v0: (s.v0 - Math.floor(s.v0 / 1000) * 1000) / 260 - 1, v1: (s.v1 - Math.floor(s.v1 / 1000) * 1000) / 260 - 1 }));
    } else {
      const arr = Array.isArray(line.judgeLineMoveEvents) ? line.judgeLineMoveEvents : [];
      const mx = [], my = [];
      for (const o of arr) {
        if (!o) continue;
        const st = Number.isFinite(+o.startTime) ? +o.startTime : 0;
        const et = Number.isFinite(+o.endTime) ? +o.endTime : st;
        if (et < st) continue;
        const t0 = (st < 0 ? 0 : st) * unit; if (t0 >= chartEndSec) continue;
        const t1 = Math.min(et * unit, chartEndSec);
        const x0 = Number.isFinite(+o.start) ? +o.start : 0, x1 = Number.isFinite(+o.end) ? +o.end : x0;
        const y0 = Number.isFinite(+o.start2) ? +o.start2 : 0, y1 = Number.isFinite(+o.end2) ? +o.end2 : y0;
        mx.push({ t0, t1, v0: x0 * 2 - 1, v1: x1 * 2 - 1 });
        my.push({ t0, t1, v0: y0 * 2 - 1, v1: y1 * 2 - 1 });
      }
      mx.sort((a, b) => a.t0 - b.t0); my.sort((a, b) => a.t0 - b.t0);
      moveX = mx; moveY = my;
    }
    const rotate = plainSegs('judgeLineRotateEvents');
    const alpha = plainSegs('judgeLineDisappearEvents');
    // speedEvents 字段是 value（不是 start/end）；单位乘 4.5；首段从 0 开始
    const speedEv = [];
    if (Array.isArray(line.speedEvents)) for (const o of line.speedEvents) {
      if (!o) continue;
      const st = Number.isFinite(+o.startTime) ? +o.startTime : 0;
      const et = Number.isFinite(+o.endTime) ? +o.endTime : st;
      if (et < st) continue;
      const t0 = (st < 0 ? 0 : st) * unit; if (t0 >= chartEndSec) continue;
      let v = +o.value; if (!Number.isFinite(v)) v = 1;
      v = clamp(v * PGR_SPEED_SCALE, -1e6, 1e6);
      speedEv.push({ t0, t1: Math.min(et * unit, chartEndSec), v0: v, v1: v });
    }
    speedEv.sort((a, b) => a.t0 - b.t0);
    if (speedEv.length && speedEv[0].t0 > 1e-9) { const f = speedEv[0]; speedEv[0] = { t0: 0, t1: f.t1, v0: f.v0, v1: f.v1 }; }
    const xPts = pgrSegPts(moveX), yPts = pgrSegPts(moveY), rPts = pgrSegPts(rotate);
    let aMax = 1; for (const s of alpha) aMax = Math.max(aMax, Math.abs(s.v0), Math.abs(s.v1));
    const aDiv = aMax > 1.5 ? 255 : 1;
    const aPts = pgrSegPts(alpha).map((p) => [p[0], p[1] / aDiv]);
    const sPts = pgrStepPts(speedEv);
    const y0 = pgrEval(yPts, 0);
    const xAt = (t) => clamp(pgrEval(xPts, t), -4, 4);
    const yAt = (t) => clamp(y0 - pgrEval(yPts, t), -4, 4);
    const rAt = (t) => pgrEval(rPts, t);
    const aAt = (t) => aPts.length ? clamp(pgrEval(aPts, t), 0, 1) : 1;
    const sAt = (t) => sPts.length ? clamp(pgrEval(sPts, t), -1e6, 1e6) : PGR_SPEED_SCALE;
    const pct = clamp(Math.round(50 - y0 * 50), -2000, 2000);
    const times = new Set([0]);
    for (const pts of [xPts, yPts, rPts, aPts, sPts]) for (const p of pts) if (p[0] >= 0) times.add(Math.round(p[0] * 1e7) / 1e7);
    const distinct = Array.from(times).sort((a, b) => a - b).filter((t, i, arr) => i === 0 || t - arr[i - 1] > 1e-7);
    const idxs = distinct.length <= 3000 ? distinct.map((_, i) => i) : Array.from({ length: 3000 }, (_, k) => Math.round(k * (distinct.length - 1) / 2999)).filter((v, i, a) => i === 0 || v !== a[i - 1]);
    const kfs = [];
    let lastT = -1;
    for (const i of idxs) {
      const t = distinct[i]; if (t < 0) continue;
      const tl = Math.max(0, t - PGR_HOLD_GAP_MS / 1000);
      if (i !== idxs[0] && tl > lastT + 1e-9 && tl < t - 1e-9) {
        const jx = !pgrSameAt(xPts, t), jy = !pgrSameAt(yPts, t), jr = !pgrSameAt(rPts, t), ja = aPts.length > 0 && !pgrSameAt(aPts, t), js = sPts.length > 0 && !pgrSameAt(sPts, t);
        if (jx || jy || jr || ja || js) {
          kfs.push({
            timeMs: Math.round((tl + offsetSec) * 1000),
            moveX: clamp(pgrEvalJustBefore(xPts, t), -4, 4),
            moveY: clamp(y0 - pgrEvalJustBefore(yPts, t), -4, 4),
            rotate: pgrEvalJustBefore(rPts, t),
            speed: sPts.length ? clamp(pgrEvalJustBefore(sPts, t), -1e6, 1e6) : PGR_SPEED_SCALE,
            alpha: aPts.length ? clamp(pgrEvalJustBefore(aPts, t), 0, 1) : 1,
            scaleX: 1, scaleY: 1,
          });
          lastT = tl;
        }
      }
      kfs.push({ timeMs: Math.round((t + offsetSec) * 1000), moveX: xAt(t), moveY: yAt(t), rotate: rAt(t), speed: sAt(t), alpha: aAt(t), scaleX: 1, scaleY: 1 });
      lastT = t;
    }
    // 去掉相邻重复帧
    const kf2 = [];
    for (const k of kfs) {
      const p = kf2[kf2.length - 1];
      if (p && p.timeMs === k.timeMs && Math.abs(p.moveX - k.moveX) < 1e-6 && Math.abs(p.moveY - k.moveY) < 1e-6 && Math.abs(p.rotate - k.rotate) < 1e-6 && Math.abs(p.speed - k.speed) < 1e-6 && Math.abs(p.alpha - k.alpha) < 1e-6) continue;
      kf2.push(k);
    }
    const id = nextId++;
    const lineObj = makeLine(id, {
      name: `线${li + 1}`, texture: '', posPct: pct,
      moveX: xAt(0), moveY: yAt(0), rotate: rAt(0), speed: sAt(0), alpha: aAt(0),
      keyframes: kf2.length ? kf2 : [], zOrder: 0, cover: false,
    });
    lines.push(lineObj);
    for (const [above, key] of [[true, 'notesAbove'], [false, 'notesBelow']]) {
      for (const o of (line[key] || [])) {
        if (!o) continue;
        const kind = +(o.type ?? 1);
        if (kind < 1 || kind > 4) continue;
        const t = +o.time; if (!Number.isFinite(t)) continue;
        const type = kind === 2 ? 4 : kind === 3 ? 2 : kind === 4 ? 3 : 1;
        const hold = Number.isFinite(+o.holdTime) ? +o.holdTime : 0;
        const startSec = t * unit, endSec = type === 2 ? startSec + hold * unit : startSec;
        const posX = clamp((Number.isFinite(+o.positionX) ? +o.positionX : 0) * 0.1125, -1, 1);
        let ns = +o.speed; if (Number.isNaN(ns)) ns = 1; if (!Number.isFinite(ns)) ns = 50; if (type === 2) ns = 1;
        ns = clamp(ns, 0, 1e6);
        const startMs = Math.max(0, Math.round((startSec + offsetSec) * 1000));
        const endMs = Math.max(startMs, Math.round((endSec + offsetSec) * 1000));
        const note = makeNote(type, startMs, endMs, posX, passOfType(type), id, above, { speed: ns });
        Object.defineProperty(note, '_beat', { value: t, enumerable: false, writable: true });
        Object.defineProperty(note, '_denom', { value: 32, enumerable: false, writable: true });
        notes.push(note);
        totalNotes++;
        beatsForGrid.push(t); denomsForGrid.push(32); posForGrid.push(posX);
      }
    }
  }
  if (!totalNotes) throw new Error('谱面里没有音符');
  const distinctBpm = Array.from(new Set(lineBpms.filter((b) => b > 0))).sort((a, b) => a - b);
  const bpm0 = distinctBpm[0] || 120;
  if (distinctBpm.length > 1) warnings.push(`官谱每条判定线各有自己的 BPM（共 ${distinctBpm.length} 种）：音符时间已按各自 BPM 换算成绝对毫秒，导出 RPE 时按首个 BPM 写 BPMList`);
  const noiseRaw = Array.isArray(obj.blockAreaList) ? obj.blockAreaList : [];
  const noiseAreas = noiseRaw.map((n) => parseNoisePgr(n));
  const hLines = extra.hLines || inferHLines(beatsForGrid, denomsForGrid);
  const vLines = extra.vLines || inferVLines(posForGrid);
  return {
    lines, notes, bpm: bpm0, bpmOffsetMs: Math.round(offsetSec * 1000), bpmSegments: [],
    hLines, vLines, format: 'pgr',
    meta: {
      name: '', composer: '', charter: '', level: '', delayMs: 0, linePosPct: clamp(lines[0]?.posPct ?? 50, 0, 100),
      ...extra.metaOverride,
    },
    noiseAreas, videos: [], extraEffects: '', extraAssets: extra.extraAssets || {}, warnings,
  };
}

// ------------------------------------------------------------------ PEC 文本谱解析
export function looksLikePec(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  let first = '';
  for (const l of lines) { if (l.trim()) { first = l.trim(); break; } }
  if (!first) return false;
  if (/^-?\d+(\.\d+)?$/.test(first)) return true;
  return /^(bp|n[1-4]|cp|cm|cd|cr|ca|cf|cv)\b/.test(first) || /\bbp\s+\d/.test(text) && /^n[1-4]\s/m.test(text);
}
export function parsePec(text, extra = {}) {
  const rawLines = String(text || '').replace(/\r/g, '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (!rawLines.length) throw new Error('PEC 谱面为空');
  const warnings = [];
  let offsetSec = 0, seenOffset = false;
  const bpmBeats = [];
  for (const s of rawLines) {
    const tk = s.split(/\s+/);
    if (!seenOffset) { const v = +tk[0]; if (Number.isFinite(v)) offsetSec = v / 1000 - 0.15; seenOffset = true; continue; }
    if (tk[0] === 'bp' && tk.length >= 3) { const b = +tk[1], v = +tk[2]; if (Number.isFinite(b) && Number.isFinite(v) && v > 0) bpmBeats.push([b, v]); continue; }
    break;
  }
  if (!bpmBeats.length) bpmBeats.push([0, 120]);
  bpmBeats.sort((a, b) => a[0] - b[0]);
  if (bpmBeats[0][0] > 1e-9) bpmBeats.unshift([0, bpmBeats[0][1]]);
  const segBase = new Array(bpmBeats.length).fill(0);
  for (let i = 1; i < bpmBeats.length; i++) segBase[i] = segBase[i - 1] + (bpmBeats[i][0] - bpmBeats[i - 1][0]) * 60 / bpmBeats[i - 1][1];
  const secAt = (beat) => {
    let lo = 0, hi = bpmBeats.length - 1;
    while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (bpmBeats[m][0] <= beat) lo = m; else hi = m; }
    return segBase[lo] + (beat - bpmBeats[lo][0]) * 60 / bpmBeats[lo][1];
  };
  const linesData = [];
  const lineAt = (id) => { while (linesData.length <= id) linesData.push({ notes: [], x: [], y: [], rot: [], alpha: [], speed: [] }); return linesData[id]; };
  let totalNotes = 0, dropped = 0;
  for (const s of rawLines) {
    const tk = s.split(/\s+/);
    if (tk.length === 1 && Number.isFinite(+tk[0])) continue;
    const cmd = tk[0];
    if (cmd === 'bp') continue;
    if (cmd.length === 2 && cmd[0] === 'n' && cmd[1] >= '1' && cmd[1] <= '4') {
      const li = parseInt(tk[1], 10); const beat = +tk[2];
      if (!Number.isFinite(li) || !Number.isFinite(beat)) { dropped++; continue; }
      const kind = +cmd[1];
      let idx = 3; let endBeat;
      if (kind === 2) { endBeat = Number.isFinite(+tk[idx]) ? +tk[idx] : beat; idx++; } else endBeat = beat;
      const px = Number.isFinite(+tk[idx]) ? +tk[idx] : 0; idx++;
      const above = (parseInt(tk[idx] ?? '1', 10) || 1) === 1; idx++;
      const fake = (parseInt(tk[idx] ?? '0', 10) || 0) === 1; idx++;
      let speed = 1, size = 1;
      for (let j = idx; j < tk.length - 1; j++) {
        if (tk[j] === '#') speed = Number.isFinite(+tk[j + 1]) ? +tk[j + 1] : speed;
        if (tk[j] === '&') size = Number.isFinite(+tk[j + 1]) ? +tk[j + 1] : size;
      }
      const startMs = Math.max(0, Math.round((secAt(beat) + offsetSec) * 1000));
      const endMs = Math.max(startMs, Math.round((secAt(endBeat) + offsetSec) * 1000));
      lineAt(li).notes.push(makeNote(kind, startMs, endMs, clamp(px / 1024, -1, 1), passOfType(kind), li, above, { fake, speed: clamp(speed, 0, 1e6), size: clamp(size, 0.05, 10) }));
      totalNotes++;
      continue;
    }
    if (cmd.length !== 2 || cmd[0] !== 'c') continue;
    const li = parseInt(tk[1], 10); const beat = +tk[2];
    if (!Number.isFinite(li) || !Number.isFinite(beat)) continue;
    const t = secAt(beat); const d = lineAt(li);
    const ev = (arr, t0, t1, v) => arr.push({ t0, t1, v });
    if (cmd === 'cp') { ev(d.x, t, t, +tk[3] || 0); ev(d.y, t, t, +tk[4] || 0); }
    else if (cmd === 'cm') { const et = secAt(+tk[3]); ev(d.x, t, et, +tk[4] || 0); ev(d.y, t, et, +tk[5] || 0); }
    else if (cmd === 'cd') ev(d.rot, t, t, -(+tk[3] || 0));
    else if (cmd === 'cr') ev(d.rot, t, secAt(+tk[3]), -(+tk[4] || 0));
    else if (cmd === 'ca') ev(d.alpha, t, t, +tk[3] || 0);
    else if (cmd === 'cf') ev(d.alpha, t, secAt(+tk[3]), +tk[4] || 0);
    else if (cmd === 'cv') ev(d.speed, t, t, (+tk[3] || 0) / 5.85);
  }
  if (!totalNotes) throw new Error('PEC 谱面里没有音符');
  if (dropped > 0) warnings.push(`已跳过 ${dropped} 个字段不完整的音符`);
  warnings.push('PEC 谱面的缓动类型已按线性近似（音符时间/位置准确）');
  const interp = (evs, fallback) => {
    const sorted = evs.slice().sort((a, b) => (a.t0 - b.t0) || (a.t1 - b.t1));
    const segs = []; let cur = fallback;
    for (const e of sorted) {
      if (![e.t0, e.t1, e.v].every(Number.isFinite)) continue;
      segs.push({ s: e.t0, e: e.t1, from: cur, to: e.v }); cur = e.v;
    }
    return (t) => {
      if (!segs.length) return fallback;
      if (t < segs[0].s) return segs[0].from;
      let i = 0; for (let k = 0; k < segs.length; k++) { if (segs[k].s <= t) i = k; else break; }
      while (i + 1 < segs.length && segs[i + 1].s <= t) i++;
      const g = segs[i];
      if (g.e <= g.s || t >= g.e) return g.to;
      return g.from + (g.to - g.from) * clamp((t - g.s) / (g.e - g.s), 0, 1);
    };
  };
  const lines = [];
  for (let li = 0; li < linesData.length; li++) {
    const d = linesData[li];
    const xT = interp(d.x, 0), yT = interp(d.y, 0), rT = interp(d.rot, 0), aT = interp(d.alpha, 255), sT = interp(d.speed, 1 / 0.7692308);
    const xNorm = (t) => (xT(t) / 2048 * 2 - 1);
    const yNorm = (t) => (yT(t) / 1400 * 2 - 1);
    const rotAt = (t) => rT(t);
    const alphaAt = (t) => clamp(aT(t) / 255, 0, 1);
    const speedAt = (t) => clamp(sT(t) * 0.7692308, -1e6, 1e6);
    const times = new Set([0]);
    for (const arr of [d.x, d.y, d.rot, d.alpha, d.speed]) for (const e of arr) { if (e.t0 >= 0) times.add(e.t0); if (e.t1 >= 0) times.add(e.t1); }
    const distinct = Array.from(times).sort((a, b) => a - b).filter((t, i, a) => i === 0 || t - a[i - 1] > 1e-6);
    const kfs = [];
    let prev = null;
    for (const t of distinct) {
      const k = { timeMs: Math.round((t + offsetSec) * 1000), moveX: clamp(xNorm(t), -4, 4), moveY: clamp(yNorm(t), -4, 4), rotate: rotAt(t), speed: speedAt(t), alpha: alphaAt(t), scaleX: 1, scaleY: 1 };
      if (prev && Math.abs(prev.moveX - k.moveX) < 1e-5 && Math.abs(prev.moveY - k.moveY) < 1e-5 && Math.abs(prev.rotate - k.rotate) < 1e-4 && Math.abs(prev.alpha - k.alpha) < 1e-4 && Math.abs(prev.speed - k.speed) < 1e-4) continue;
      kfs.push(k); prev = k;
    }
    const line = makeLine(li, {
      name: '', texture: '', posPct: 50, moveX: clamp(xNorm(0), -4, 4), moveY: clamp(yNorm(0), -4, 4), rotate: rotAt(0), speed: speedAt(0), alpha: alphaAt(0),
      keyframes: kfs.length > 1 ? kfs : [],
    });
    lines.push(line);
  }
  // 按 li 分组挂 lineId
  const allNotes = [];
  for (let li = 0; li < linesData.length; li++) for (const n of linesData[li].notes) { n.lineId = li; allNotes.push(n); }
  const bpm0 = bpmBeats[0][1];
  const segs = [{ startMs: 0, bpm: bpm0 }];
  for (let i = 1; i < bpmBeats.length; i++) segs.push({ startMs: Math.max(1, Math.round((segBase[i] + offsetSec) * 1000)), bpm: bpmBeats[i][1] });
  const pos = allNotes.map((n) => n.posX);
  return {
    lines, notes: allNotes, bpm: bpm0, bpmOffsetMs: 0, bpmSegments: segs.length > 1 ? segs : [],
    hLines: 4, vLines: inferVLines(pos), format: 'pec',
    meta: { name: '', composer: '', charter: '', level: '', delayMs: 0, linePosPct: 50, ...extra.metaOverride },
    noiseAreas: [], videos: [], extraEffects: '', extraAssets: {}, warnings,
  };
}

// ------------------------------------------------------------------ RPE 导出
const NICE_DEN = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 384, 768, 960, 1920];
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a || 1; }
export function beatTripleMs(ms, bpm) {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const bpmMilli = Math.round((Number.isFinite(bpm) && bpm > 0 ? bpm : 120) * 1000);
  const msMilli = Math.round(safe * 1000);
  let num = msMilli * bpmMilli, den = 60000000000;
  const g = gcd(num, den); if (g > 1) { num /= g; den /= g; }
  if (den > 1920) {
    const beat = num / den;
    for (let i = NICE_DEN.length - 1; i >= 0; i--) {
      const d = NICE_DEN[i], n = Math.round(beat * d);
      if (Math.abs(n / d - beat) <= 1e-6 && n <= d * 1e6) return `[${Math.floor(n / d)}, ${n % d}, ${d}]`;
    }
  }
  if (den > 1e6) { const beat = num / den, n = Math.round(beat * 1e6); return `[${Math.floor(n / 1e6)}, ${n % 1e6}, 1000000]`; }
  return `[${Math.floor(num / den)}, ${num % den}, ${den}]`;
}
export function beatsTriple(beats) {
  const b = Number.isFinite(beats) && beats > 0 ? beats : 0;
  const ip = Math.floor(b), frac = b - ip;
  if (frac < 1e-9) return `[${ip}, 0, 1]`;
  if (frac > 1 - 1e-9) return `[${ip + 1}, 0, 1]`;
  for (const d of NICE_DEN) {
    const n = Math.round(frac * d);
    if (n <= 0 || n >= d) continue;
    if (Math.abs(n / d - frac) <= 1e-6) return `[${ip}, ${n}, ${d}]`;
  }
  const n = Math.round(frac * 1e6);
  if (n >= 1e6) return `[${ip + 1}, 0, 1]`;
  if (n <= 0) return `[${ip}, 0, 1]`;
  return `[${ip}, ${n}, 1000000]`;
}
function jstr(s) { return JSON.stringify(String(s ?? '')); }
function rgbTriple(c) { c = Number(c) >>> 0; return `${(c >> 16) & 255}, ${(c >> 8) & 255}, ${c & 255}`; }
function textureOf(line) {
  const k = lineKind(line);
  if (k === 'Image') return line.texture || 'line.png';
  return 'line.png';
}

export function buildChartJson(meta, lines, notes, musicName, imageName, noiseAreas = []) {
  const bpm = Number.isFinite(+meta.bpm) && +meta.bpm > 0 ? +meta.bpm : 120;
  const segs = normalizeSegments(meta.bpmSegments || [], bpm);
  const multi = segs.length > 1;
  const delay = +meta.delayMs || 0;
  const offset = +meta.bpmOffsetMs || 0;
  const sb = [];
  sb.push('{');
  sb.push('  "META": {');
  sb.push('    "id": "1",');
  sb.push(`    "name": ${jstr(meta.name)},`);
  sb.push(`    "level": ${jstr(meta.level)},`);
  sb.push(`    "background": ${jstr(imageName)},`);
  sb.push(`    "charter": ${jstr(meta.charter)},`);
  sb.push(`    "composer": ${jstr(meta.composer)},`);
  sb.push('    "illustration": "",');
  sb.push(`    "song": ${jstr(musicName)},`);
  sb.push(`    "offset": ${trimNum(offset)},`);
  sb.push(`    "RPEVersion": ${noiseAreas.length ? 220 : 160}`);
  sb.push('  },');
  sb.push('  "BPMList": [');
  if (!multi) sb.push(`    { "bpm": ${trimNum(bpm)}, "startTime": [0, 0, 1] }`);
  else {
    const sBeats = segs.map((s) => beatsAt(s.startMs, segs));
    segs.forEach((s, i) => sb.push(`    { "bpm": ${trimNum(s.bpm)}, "startTime": ${beatsTriple(sBeats[i])} }${i !== segs.length - 1 ? ',' : ''}`));
  }
  sb.push('  ],');
  sb.push('  "judgeLineList": [');
  const safeLines = lines.length ? lines : [makeLine(0, { posPct: meta.linePosPct ?? 60 })];
  const lineIds = new Set(safeLines.map((l) => l.id));
  const firstId = safeLines[0].id;
  const tS = multi ? (ms) => beatsTriple(beatsAt(ms, segs)) : (ms) => beatTripleMs(ms, segs[0].bpm);
  const lineStr = (li, line) => {
    const out = [];
    out.push('    {');
    out.push(`      "Name": ${jstr(line.name || 'line')},`);
    out.push(`      "Texture": ${jstr(textureOf(line))},`);
    out.push(`      "father": ${line.fatherId >= 0 && lineIds.has(line.fatherId) ? safeLines.findIndex((l) => l.id === line.fatherId) : -1},`);
    out.push(`      "rotateWithFather": ${!!line.rotWithFather},`);
    const lineY = (50 - line.posPct) * 9;
    const gx = line.moveX * 675, gy = lineY - line.moveY * 450, gr = -line.rotate;
    const kfs = lineCache(line).kfs;
    const eventsFor = (gen, global) => {
      if (!kfs.length) { const v = trimNum(global()); return `{ "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${v}, "end": ${v}, "easingType": 0 }`; }
      return kfs.map((k, i) => {
        const s0 = trimNum(gen(k));
        if (i + 1 < kfs.length) { const k2 = kfs[i + 1]; return `{ "startTime": ${tS(k.timeMs)}, "endTime": ${tS(k2.timeMs)}, "start": ${s0}, "end": ${trimNum(gen(k2))}, "easingType": 0 }`; }
        return `{ "startTime": ${tS(k.timeMs)}, "endTime": [100000,0,1], "start": ${s0}, "end": ${s0}, "easingType": 0 }`;
      }).join(', ');
    };
    const kvX = (k) => k.moveX * 675, kvY = (k) => lineY - k.moveY * 450, kvR = (k) => -k.rotate;
    const speedEvents = () => {
      if (!kfs.length) { const b = trimNum(clampStoreSpeed(line.speed)); return `{ "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${b}, "end": ${b}, "easingType": 0 }`; }
      return kfs.map((k, i) => {
        const s0 = trimNum(clampStoreSpeed(k.speed));
        if (i + 1 < kfs.length) { const k2 = kfs[i + 1]; return `{ "startTime": ${tS(k.timeMs)}, "endTime": ${tS(k2.timeMs)}, "start": ${s0}, "end": ${trimNum(clampStoreSpeed(k2.speed))}, "easingType": 0 }`; }
        return `{ "startTime": ${tS(k.timeMs)}, "endTime": [100000,0,1], "start": ${s0}, "end": ${s0}, "easingType": 0 }`;
      }).join(', ');
    };
    const alpha255 = (v) => trimNum(clamp(v, -1, 1) * 255);
    const alphaEvents = () => {
      if (!kfs.length) { const a = alpha255(line.alpha); return `{ "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${a}, "end": ${a}, "easingType": 0 }`; }
      return kfs.map((k, i) => {
        if (i + 1 < kfs.length) { const k2 = kfs[i + 1]; return `{ "startTime": ${tS(k.timeMs)}, "endTime": ${tS(k2.timeMs)}, "start": ${alpha255(k.alpha)}, "end": ${alpha255(k2.alpha)}, "easingType": 0 }`; }
        return `{ "startTime": ${tS(k.timeMs)}, "endTime": [100000,0,1], "start": ${alpha255(k.alpha)}, "end": ${alpha255(k.alpha)}, "easingType": 0 }`;
      }).join(', ');
    };
    out.push('      "eventLayers": [');
    out.push('        {');
    out.push(`          "alphaEvents": [ ${alphaEvents()} ],`);
    out.push(`          "moveXEvents": [ ${eventsFor(kvX, () => gx)} ],`);
    out.push(`          "moveYEvents": [ ${eventsFor(kvY, () => gy)} ],`);
    out.push(`          "rotateEvents": [ ${eventsFor(kvR, () => gr)} ],`);
    out.push(`          "speedEvents": [ ${speedEvents()} ]`);
    out.push('        }');
    out.push('      ],');
    const extParts = [];
    if (line.textEvents && line.textEvents.length) {
      extParts.push('        "textEvents": [\n' + line.textEvents.map((e) => `          { "startTime": ${tS(e.startMs)}, "endTime": ${tS(e.endMs)}, "start": ${jstr(e.start)}, "end": ${jstr(e.end)}, "easingType": ${e.easingType || 0}${e.font ? `, "font": ${jstr(e.font)}` : ''}${e.linkGroup ? `, "linkgroup": ${e.linkGroup}` : ''} }`).join(',\n') + '\n        ]');
    } else if (lineKind(line) === 'Text' && line.lineText) {
      extParts.push(`        "textEvents": [\n          { "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${jstr(line.lineText)}, "end": ${jstr(line.lineText)}, "easingType": 0 }\n        ]`);
    }
    if (line.colorEvents && line.colorEvents.length) {
      extParts.push('        "colorEvents": [\n' + line.colorEvents.map((e) => `          { "startTime": ${tS(e.startMs)}, "endTime": ${tS(e.endMs)}, "start": [ ${rgbTriple(e.start)} ], "end": [ ${rgbTriple(e.end)} ], "easingType": ${e.easingType ?? 1} }`).join(',\n') + '\n        ]');
    }
    const hasScale = kfs.length ? kfs.some((k) => Math.abs(k.scaleX - 1) > 1e-4 || Math.abs(k.scaleY - 1) > 1e-4) : (Math.abs(line.scaleX - 1) > 1e-4 || Math.abs(line.scaleY - 1) > 1e-4);
    if (hasScale) {
      const scaleEv = (key, pick, global) => {
        if (!kfs.length) return `        "${key}": [\n          { "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${trimNum(global)}, "end": ${trimNum(global)}, "easingType": 0 }\n        ]`;
        return `        "${key}": [\n` + kfs.map((k, i) => {
          if (i + 1 < kfs.length) { const k2 = kfs[i + 1]; return `          { "startTime": ${tS(k.timeMs)}, "endTime": ${tS(k2.timeMs)}, "start": ${trimNum(pick(k))}, "end": ${trimNum(pick(k2))}, "easingType": 0 }`; }
          return `          { "startTime": ${tS(k.timeMs)}, "endTime": [100000,0,1], "start": ${trimNum(pick(k))}, "end": ${trimNum(pick(k))}, "easingType": 0 }`;
        }).join(',\n') + '\n        ]';
      };
      extParts.push(scaleEv('scaleXEvents', (k) => k.scaleX, line.scaleX));
      extParts.push(scaleEv('scaleYEvents', (k) => k.scaleY, line.scaleY));
    }
    if (line.incline && line.incline.length) {
      extParts.push('        "inclineEvents": [\n' + line.incline.map((e) => `          { "startTime": ${tS(e.startMs)}, "endTime": ${tS(e.endMs)}, "start": ${trimNum(e.start)}, "end": ${trimNum(e.end)}, "easingType": ${e.easing} }`).join(',\n') + '\n        ]');
    }
    if (extParts.length) { out.push('      "extended": {'); out.push(extParts.join(',\n')); out.push('      },'); }
    out.push('      "notes": [');
    const mine = notes.filter((n) => (lineIds.has(n.lineId) ? n.lineId : firstId) === line.id).sort((a, b) => a.startMs - b.startMs);
    const noteStrs = mine.map((note) => {
      const sAdj = Math.max(0, note.startMs - delay - offset);
      const eAdj = Math.max(sAdj, note.endMs - delay - offset);
      const ns = [];
      ns.push('        {');
      ns.push(`          "type": ${note.type},`);
      ns.push(`          "above": ${note.above ? 1 : 0},`);
      ns.push(`          "startTime": ${tS(sAdj)},`);
      ns.push(`          "endTime": ${tS(eAdj)},`);
      ns.push(`          "positionX": ${trimNum(note.posX * 675)},`);
      ns.push(`          "yOffset": ${trimNum(note.yOffset || 0)},`);
      ns.push(`          "alpha": ${(note.alpha ?? 1) >= 0.999 ? 255 : Math.round(clamp(note.alpha ?? 1, 0, 1) * 255)},`);
      ns.push(`          "size": ${trimNum(note.size ?? 1)},`);
      ns.push(`          "speed": ${trimNum(note.speed ?? 1)},`);
      ns.push(`          "isFake": ${note.fake ? 1 : 0},`);
      ns.push(`          "judgeArea": ${trimNum(Math.max(0, note.judgeArea ?? 1))},`);
      if ((note.tint ?? -1) >= 0) ns.push(`          "tint": [ ${rgbTriple(note.tint)} ],`);
      if ((note.tintHit ?? -1) >= 0) ns.push(`          "tintHitEffects": [ ${rgbTriple(note.tintHit)} ],`);
      if (note.hitsound) ns.push(`          "hitsound": ${jstr(note.hitsound)},`);
      ns.push(`          "visibleTime": ${(note.visibleTime ?? 999999) >= 999998 ? '999999.0' : trimNum(note.visibleTime)}`);
      ns.push('        }');
      return ns.join('\n');
    });
    out.push(noteStrs.join(',\n'));
    out.push('      ],');
    out.push(`      "isCover": ${line.cover ? 1 : 0},`);
    out.push('      "isGif": false,');
    out.push(`      "zOrder": ${line.zOrder || 0},`);
    const ctrlStr = (evts, key) => (evts || []).map((e) => `{ "easing": ${e.easing}, "x": ${trimNum(e.x)}, "${key}": ${trimNum(e.value)} }`).join(', ');
    out.push(`      "posControl": [${ctrlStr(line.ctrlPos, 'pos')}],`);
    out.push(`      "sizeControl": [${ctrlStr(line.ctrlSize, 'size')}],`);
    out.push(`      "alphaControl": [${ctrlStr(line.ctrlAlpha, 'alpha')}],`);
    out.push(`      "yControl": [${ctrlStr(line.ctrlY, 'y')}]`);
    out.push('    }');
    return out.join('\n');
  };
  safeLines.forEach((l, i) => { sb.push(lineStr(i, l) + (i !== safeLines.length - 1 ? ',' : '')); });
  sb.push('  ]');
  if (noiseAreas && noiseAreas.length) {
    sb.push('  ,');
    sb.push('  "blockAreaList": ' + JSON.stringify(noiseAreas.map((n) => (n.raw && !n.dirty) ? ensureNoiseAnchors(deepClone(n.raw)) : buildNoiseJson(n, meta, tS))));
  }
  sb.push('}');
  return sb.join('\n') + '\n';
}
export function clampStoreSpeed(v) { return Number.isFinite(v) ? clamp(v, -1e6, 1e6) : 1; }

/** 把编辑过的噪域重建为 RPE 1.5+ 可读的 blockAreaList 项（对齐 Android NoiseArea.build） */
export function buildNoiseJson(a, meta, tS) {
  const tt = typeof tS === 'function' ? tS : (ms) => beatTripleMs(ms, (+meta.bpm || 120));
  const off = +meta.bpmOffsetMs || 0;
  const bT = (ms) => {
    if (!Number.isFinite(ms) || ms >= 1e14) return '[1048576, 0, 1]';
    const v = Math.max(0, ms - off);
    return tt(v);
  };
  const keys = a.rectKeys && a.rectKeys.length ? a.rectKeys : [];
  const k0 = keys.length ? keys[0] : { left: a.left ?? -250, bottom: a.bottom ?? -150, right: a.right ?? 250, top: a.top ?? 150 };
  const obj = {
    Name: a.name || '噪域',
    bottomLeft: { x: round3(k0.left), y: round3(k0.bottom) },
    topRight: { x: round3(k0.right), y: round3(k0.top) },
    isInvert: !!a.invert,
  };
  if (a.layerId) obj.layerId = a.layerId;
  obj.appearTime = JSON.parse(bT(a.appearMs ?? 0));
  obj.disappearTime = JSON.parse(bT(Number.isFinite(a.disappearMs) ? a.disappearMs : 1e15));
  obj.activeIntervals = (a.intervals || []).map((iv) => ({ startTime: JSON.parse(bT(iv.startMs)), endTime: JSON.parse(bT(iv.endMs)), readyFlash: iv.readyFlash ?? 0.5 }));
  const tracks = keys.length >= 2 ? noiseRectTracks(keys) : (a.tracks || {});
  for (const tk of NOISE_TRACKS) {
    const evs = tracks[tk]; if (!evs || !evs.length) continue;
    obj[tk] = evs.map((e) => ({
      startTime: JSON.parse(bT(e.startMs)), endTime: JSON.parse(bT(e.endMs)),
      start: round3(e.start), end: round3(e.end), easingType: e.easing ?? 1,
      anchor: { x: Number.isFinite(e.anchorX) ? e.anchorX : 0.5, y: Number.isFinite(e.anchorY) ? e.anchorY : 0.5 },
    }));
  }
  obj._frphi = {
    visible: a.visible !== false, warning: !!a.warning,
    appearMs: a.appearMs ?? 0, disappearMs: Number.isFinite(a.disappearMs) ? a.disappearMs : 1e15,
    intervals: (a.intervals || []).map((iv) => ({ s: iv.startMs, e: iv.endMs, rf: iv.readyFlash ?? 0.5 })),
  };
  if (keys.length) obj._frphi.rectKeys = keys.map((k) => ({ t: k.timeMs, l: round3(k.left), b: round3(k.bottom), r: round3(k.right), top: round3(k.top) }));
  return obj;
}

export function buildExtraJson(meta, videos, extraEffects) {
  const bpm = +meta.bpm || 120;
  const segs = normalizeSegments(meta.bpmSegments || [], bpm);
  const obj = { bpm: segs.length > 1 ? segs.map((s) => ({ time: JSON.parse(beatsTriple(beatsAt(s.startMs, segs))), bpm: s.bpm })) : bpm };
  if (videos && videos.length) {
    const scaleKey = (m) => (m === 1 ? 'inside' : m === 2 ? 'fit' : 'cropCenter');
    obj.videos = videos.map((v) => {
      if (v && v.path && v.time !== undefined && v.scaleMode === undefined) return v; // 已是 Phira 原始格式
      return {
        path: v.path || v.fileName || '',
        time: JSON.parse(beatsTriple(beatsAt(Math.max(0, +(v.startMs || 0)), segs))),
        scale: v.scale || scaleKey(v.scaleMode || 0),
        alpha: clamp(+(v.alpha ?? 1), 0, 1),
        dim: clamp(+(v.dim ?? 0), 0, 1),
      };
    });
  }
  if (extraEffects) { try { obj.effects = JSON.parse(extraEffects); } catch (_) { obj.effects = extraEffects; } }
  return JSON.stringify(obj, null, 2);
}
