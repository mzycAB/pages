// FRPHI 网页端 — 基础工具
export const STAGE_W = 1600;
export const STAGE_H = 900;
export const DP = 1.25;

export const $ = (id) => document.getElementById(id);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function round3(v) { return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0; }
export function trimNum(v) {
  const r = round3(Number(v));
  return Number.isInteger(r) ? String(r) : String(r);
}
export function fmtNum(v) {
  const r = Math.round(Number(v) * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r);
}
export function fmt2(v) { return fmtNum(v); }
export function pad(n, len) { return String(n).padStart(len, '0'); }
export function fmtHms(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(t / 3600), 2)}:${pad(Math.floor(t % 3600 / 60), 2)}:${pad(t % 60, 2)}`;
}
export function fmtDate(ms) {
  if (!ms || ms <= 0) return '—';
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
export function parseNum(s, def) {
  if (s === null || s === undefined) return def;
  const v = parseFloat(String(s).trim());
  return Number.isFinite(v) ? v : def;
}
export function parseRgb(s) {
  if (s === null || s === undefined) return null;
  const t = String(s).trim();
  if (!t) return null;
  const m = t.match(/(-?\d+)\s*[,，\s]\s*(-?\d+)\s*[,，\s]\s*(-?\d+)/);
  if (!m) return null;
  return ((clamp(+m[1], 0, 255) << 16) | (clamp(+m[2], 0, 255) << 8) | clamp(+m[3], 0, 255)) >>> 0;
}
export function rgbText(c) {
  if (c === null || c === undefined || c < 0) return '';
  return `${(c >> 16) & 255},${(c >> 8) & 255},${c & 255}`;
}
export function intColor(c) {
  c = Number(c) >>> 0;
  return `rgba(${(c >>> 16) & 255},${(c >>> 8) & 255},${c & 255},${(((c >>> 24) & 255) / 255).toFixed(4)})`;
}
export function rgba(c, a) {
  c = Number(c) >>> 0;
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}
export function deepClone(o) {
  if (typeof structuredClone === 'function') { try { return structuredClone(o); } catch (_) {} }
  return JSON.parse(JSON.stringify(o));
}
export function uid() {
  if (crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
export function downloadBlob(blob, name) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
}
export function sanitizeName(s) {
  return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_') || 'chart';
}
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 简单 IndexedDB 存储（保存用户选择的音频/图片 Blob） */
const DB_NAME = 'frphi_web_media';
const DB_STORE = 'media';
let dbPromise = null;
/** 会话内存兜底：即使在 file:// 或 IndexedDB 被禁用的环境里，导入的音频/图片仍能在本次会话使用 */
const memStore = new Map();
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(DB_STORE)) req.result.createObjectStore(DB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e); }
    });
  }
  return dbPromise;
}
export async function idbPut(key, value) {
  memStore.set(key, value);
  try {
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(value, key);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
    return true;
  } catch (_) { return false; }
}
export async function idbGet(key) {
  if (memStore.has(key)) return memStore.get(key);
  try {
    const db = await openDb();
    return await new Promise((res, rej) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(key);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  } catch (_) { return undefined; }
}
export async function idbDel(key) {
  memStore.delete(key);
  try {
    const db = await openDb();
    await new Promise((res, rej) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).delete(key);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  } catch (_) {}
}
export async function idbKeys(prefix) {
  const memKeys = Array.from(memStore.keys()).filter((k) => typeof k === 'string' && k.startsWith(prefix));
  try {
    const db = await openDb();
    const keys = await new Promise((res, rej) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).getAllKeys();
      req.onsuccess = () => res(req.result || []); req.onerror = () => rej(req.error);
    });
    return Array.from(new Set([...memKeys, ...keys.filter((k) => typeof k === 'string' && k.startsWith(prefix))]));
  } catch (_) { return memKeys; }
}
export async function idbDelPrefix(prefix) {
  for (const k of Array.from(memStore.keys())) if (typeof k === 'string' && k.startsWith(prefix)) memStore.delete(k);
  try {
    const db = await openDb();
    const keys = await new Promise((res, rej) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).getAllKeys();
      req.onsuccess = () => res(req.result || []); req.onerror = () => rej(req.error);
    });
    for (const k of keys) if (typeof k === 'string' && k.startsWith(prefix)) await idbDel(k);
  } catch (_) {}
}

/** 轻提示（Android 的 toast；网页尽量少用） */
let toastTimer = null;
export function toast(msg, ms = 1600) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

/** 通用对话框：返回 Promise<string|null>（点了哪个按钮的 label） */
export function showDialog({ title = '', message = '', html = null, buttons = ['确定'], dark = false, mono = false, doc = false, input = null, width = null }) {
  return new Promise((resolve) => {
    const root = $('modalRoot');
    root.innerHTML = '';
    root.classList.remove('hidden');
    const card = el('div', 'modal-card' + (dark ? ' dark' : ''));
    if (width) card.style.width = width;
    const close = (val) => { root.classList.add('hidden'); root.innerHTML = ''; resolve(val); };
    if (title) card.appendChild(el('div', 'modal-title', title));
    if (message || html) {
      if (html) { const d = el('div', 'modal-body' + (mono ? ' mono' : '') + (doc ? ' modal-doc' : '')); d.innerHTML = html; card.appendChild(d); }
      else { const d = el('div', 'modal-body' + (mono ? ' mono' : '') + (doc ? ' modal-doc' : '')); d.textContent = message; card.appendChild(d); }
    }
    let inputEl = null;
    if (input) {
      card.appendChild(el('div', 'modal-body', input.label || ''));
      inputEl = el('input');
      inputEl.style.cssText = 'height:38px;margin-top:6px;border-radius:8px;border:1px solid #D0D5DD;padding:0 10px;font-size:13px;width:100%;user-select:text;-webkit-user-select:text';
      inputEl.value = input.value || '';
      inputEl.placeholder = input.placeholder || '';
      card.appendChild(inputEl);
    }
    const actions = el('div', 'modal-actions');
    for (const b of buttons) {
      const label = typeof b === 'string' ? b : b.label;
      const cls = typeof b === 'string' ? '' : (b.cls || '');
      const btn = el('button', 'modal-btn ' + cls, label);
      btn.addEventListener('click', () => {
        if (input && (label === '确定' || label === '保存' || label === (input.okLabel || '确定'))) close(inputEl.value);
        else close(label);
      });
      actions.appendChild(btn);
    }
    card.appendChild(actions);
    root.appendChild(card);
    root.onclick = (e) => { if (e.target === root) close(null); };
    if (inputEl) setTimeout(() => { inputEl.focus(); inputEl.select(); }, 30);
  });
}

export function confirmDialog(title, message, ok = '确定', cancel = '取消', danger = false) {
  return showDialog({ title, message, buttons: [{ label: cancel, cls: 'plain' }, { label: ok, cls: danger ? 'danger' : 'primary' }] }).then((v) => v === ok);
}

// ================================================================ 音频转码 / 合成（视频提取音轨、AI 生成歌曲）
/** AudioBuffer → 16bit 单声道 WAV Blob */
export function encodeWavFromBuffer(buf, targetSr = 44100) {
  const ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate;
  const chans = [];
  for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
  // 简单线性重采样到 targetSr（多数浏览器解码出来就是 44.1k/48k）
  const ratio = sr / targetSr;
  const outLen = Math.max(1, Math.floor(len / ratio));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const src = i * ratio; const i0 = Math.floor(src), i1 = Math.min(len - 1, i0 + 1), f = src - i0;
    let v = 0;
    for (let c = 0; c < ch; c++) v += chans[c][i0] * (1 - f) + chans[c][i1] * f;
    v /= ch;
    out[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  return encodePcm16Wav(out, targetSr);
}
export function encodePcm16Wav(pcm, sr = 44100) {
  const dataLen = pcm.length * 2;
  const ab = new ArrayBuffer(44 + dataLen);
  const dv = new DataView(ab);
  const wStr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  wStr(0, 'RIFF'); dv.setUint32(4, 36 + dataLen, true); wStr(8, 'WAVE');
  wStr(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  wStr(36, 'data'); dv.setUint32(40, dataLen, true);
  const u8 = new Uint8Array(ab, 44);
  for (let i = 0; i < pcm.length; i++) { u8[i * 2] = pcm[i] & 255; u8[i * 2 + 1] = (pcm[i] >> 8) & 255; }
  return new Blob([ab], { type: 'audio/wav' });
}
/** 任意浏览器可解码的音频/视频 Blob → WAV Blob（用于从视频提取音轨、导出兜底）。失败返回 null */
export async function transcodeBlobToWav(blob) {
  try {
    const arr = await blob.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    let ctx = null;
    try { ctx = OC ? new OC(1, 1, 44100) : (AC ? new AC() : null); } catch (_) { ctx = AC ? new AC() : null; }
    if (!ctx) return null;
    const decoded = await new Promise((res, rej) => {
      let settled = false; const ok = (b) => { if (!settled) { settled = true; res(b); } }; const bad = (e) => { if (!settled) { settled = true; rej(e); } };
      try { const p = ctx.decodeAudioData(arr.slice(0), ok, bad); if (p && p.then) p.then(ok, bad); } catch (e) { bad(e); }
    });
    if (!decoded) return null;
    return encodeWavFromBuffer(decoded, 44100);
  } catch (_) { return null; }
}
export function isVideoFileName(name, type) {
  const t = String(type || '').toLowerCase();
  if (t.startsWith('video/')) return true;
  const e = String(name || '').split('.').pop().toLowerCase();
  return ['mp4', 'webm', 'mkv', 'mov', 'm4v', '3gp', 'avi', 'ts'].includes(e);
}
/** 与 Android ToneSynth 一致：五声音阶正弦旋律（16bit/44.1k/单声道 WAV） */
export function synthToneWav(seconds = 30, bpm = 120) {
  const SR = 44100;
  const sec = clamp(Math.round(seconds), 3, 180), bps = clamp(+bpm || 120, 40, 240);
  const beatSec = 60 / bps, total = Math.floor(sec * SR);
  const buf = new Float32Array(total);
  const scale = [0, 2, 4, 7, 9, 12, 9, 7];
  const mixNote = (startSec, durSec, freq, amp) => {
    const s0 = Math.floor(startSec * SR), n = Math.floor(durSec * SR); if (n <= 0) return;
    const attack = Math.max(1, Math.floor(SR * 0.012)), release = Math.max(1, Math.floor(SR * 0.05));
    for (let k = 0; k < n; k++) {
      const idx = s0 + k; if (idx < 0 || idx >= total) continue;
      const env = k < attack ? k / attack : k > n - release ? (n - k) / release : 1;
      buf[idx] += Math.sin(2 * Math.PI * freq * k / SR) * amp * clamp(env, 0, 1);
    }
  };
  let t = 0, i = 0;
  while (t < sec) {
    const half = i % 2 === 1;
    const dur = half ? beatSec * 0.42 : beatSec * 0.5;
    const deg = scale[Math.floor(i / 2) % scale.length];
    const freq = 440 * Math.pow(2, (deg + (half ? -12 : 0)) / 12);
    mixNote(t, dur, freq, 0.22);
    if (i % 4 === 0) mixNote(t, beatSec * 0.9, freq / 2, 0.12);
    t += beatSec; i++;
  }
  const pcm = new Int16Array(total);
  for (let k = 0; k < total; k++) pcm[k] = Math.max(-32768, Math.min(32767, Math.round(buf[k] * 32767)));
  return encodePcm16Wav(pcm, SR);
}
