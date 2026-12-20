(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // js/util.js
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== void 0 && text !== null) e.textContent = text;
    return e;
  }
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function round3(v) {
    return Number.isFinite(v) ? Math.round(v * 1e3) / 1e3 : 0;
  }
  function trimNum(v) {
    const r = round3(Number(v));
    return Number.isInteger(r) ? String(r) : String(r);
  }
  function fmtNum(v) {
    const r = Math.round(Number(v) * 100) / 100;
    return Number.isInteger(r) ? String(r) : String(r);
  }
  function fmt2(v) {
    return fmtNum(v);
  }
  function pad(n, len) {
    return String(n).padStart(len, "0");
  }
  function fmtHms(ms) {
    const t = Math.max(0, Math.floor(ms / 1e3));
    return `${pad(Math.floor(t / 3600), 2)}:${pad(Math.floor(t % 3600 / 60), 2)}:${pad(t % 60, 2)}`;
  }
  function fmtDate(ms) {
    if (!ms || ms <= 0) return "\u2014";
    const d = new Date(ms);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function parseRgb(s) {
    if (s === null || s === void 0) return null;
    const t = String(s).trim();
    if (!t) return null;
    const m = t.match(/(-?\d+)\s*[,，\s]\s*(-?\d+)\s*[,，\s]\s*(-?\d+)/);
    if (!m) return null;
    return (clamp(+m[1], 0, 255) << 16 | clamp(+m[2], 0, 255) << 8 | clamp(+m[3], 0, 255)) >>> 0;
  }
  function rgbText(c) {
    if (c === null || c === void 0 || c < 0) return "";
    return `${c >> 16 & 255},${c >> 8 & 255},${c & 255}`;
  }
  function deepClone(o) {
    if (typeof structuredClone === "function") {
      try {
        return structuredClone(o);
      } catch (_) {
      }
    }
    return JSON.parse(JSON.stringify(o));
  }
  function uid() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }
  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 2e3);
  }
  function sanitizeName(s) {
    return String(s || "").replace(/[\\/:*?"<>|\s]+/g, "_") || "chart";
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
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
        } catch (e) {
          reject(e);
        }
      });
    }
    return dbPromise;
  }
  async function idbPut(key, value) {
    memStore.set(key, value);
    try {
      const db = await openDb();
      await new Promise((res, rej) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).put(value, key);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
      return true;
    } catch (_) {
      return false;
    }
  }
  async function idbGet(key) {
    if (memStore.has(key)) return memStore.get(key);
    try {
      const db = await openDb();
      return await new Promise((res, rej) => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      });
    } catch (_) {
      return void 0;
    }
  }
  async function idbDel(key) {
    memStore.delete(key);
    try {
      const db = await openDb();
      await new Promise((res, rej) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).delete(key);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    } catch (_) {
    }
  }
  async function idbKeys(prefix) {
    const memKeys = Array.from(memStore.keys()).filter((k) => typeof k === "string" && k.startsWith(prefix));
    try {
      const db = await openDb();
      const keys = await new Promise((res, rej) => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).getAllKeys();
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => rej(req.error);
      });
      return Array.from(/* @__PURE__ */ new Set([...memKeys, ...keys.filter((k) => typeof k === "string" && k.startsWith(prefix))]));
    } catch (_) {
      return memKeys;
    }
  }
  async function idbDelPrefix(prefix) {
    for (const k of Array.from(memStore.keys())) if (typeof k === "string" && k.startsWith(prefix)) memStore.delete(k);
    try {
      const db = await openDb();
      const keys = await new Promise((res, rej) => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).getAllKeys();
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => rej(req.error);
      });
      for (const k of keys) if (typeof k === "string" && k.startsWith(prefix)) await idbDel(k);
    } catch (_) {
    }
  }
  function toast(msg, ms = 1600) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add("hidden"), ms);
  }
  function showDialog({ title = "", message = "", html = null, buttons = ["\u786E\u5B9A"], dark = false, mono = false, doc = false, input = null, width = null }) {
    return new Promise((resolve) => {
      const root = $("modalRoot");
      root.innerHTML = "";
      root.classList.remove("hidden");
      const card = el("div", "modal-card" + (dark ? " dark" : ""));
      if (width) card.style.width = width;
      const close = (val) => {
        root.classList.add("hidden");
        root.innerHTML = "";
        resolve(val);
      };
      if (title) card.appendChild(el("div", "modal-title", title));
      if (message || html) {
        if (html) {
          const d = el("div", "modal-body" + (mono ? " mono" : "") + (doc ? " modal-doc" : ""));
          d.innerHTML = html;
          card.appendChild(d);
        } else {
          const d = el("div", "modal-body" + (mono ? " mono" : "") + (doc ? " modal-doc" : ""));
          d.textContent = message;
          card.appendChild(d);
        }
      }
      let inputEl = null;
      if (input) {
        card.appendChild(el("div", "modal-body", input.label || ""));
        inputEl = el("input");
        inputEl.style.cssText = "height:38px;margin-top:6px;border-radius:8px;border:1px solid #D0D5DD;padding:0 10px;font-size:13px;width:100%;user-select:text;-webkit-user-select:text";
        inputEl.value = input.value || "";
        inputEl.placeholder = input.placeholder || "";
        card.appendChild(inputEl);
      }
      const actions = el("div", "modal-actions");
      for (const b of buttons) {
        const label = typeof b === "string" ? b : b.label;
        const cls = typeof b === "string" ? "" : b.cls || "";
        const btn = el("button", "modal-btn " + cls, label);
        btn.addEventListener("click", () => {
          if (input && (label === "\u786E\u5B9A" || label === "\u4FDD\u5B58" || label === (input.okLabel || "\u786E\u5B9A"))) close(inputEl.value);
          else close(label);
        });
        actions.appendChild(btn);
      }
      card.appendChild(actions);
      root.appendChild(card);
      root.onclick = (e) => {
        if (e.target === root) close(null);
      };
      if (inputEl) setTimeout(() => {
        inputEl.focus();
        inputEl.select();
      }, 30);
    });
  }
  function confirmDialog(title, message, ok = "\u786E\u5B9A", cancel = "\u53D6\u6D88", danger = false) {
    return showDialog({ title, message, buttons: [{ label: cancel, cls: "plain" }, { label: ok, cls: danger ? "danger" : "primary" }] }).then((v) => v === ok);
  }
  function encodeWavFromBuffer(buf, targetSr = 44100) {
    const ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate;
    const chans = [];
    for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
    const ratio = sr / targetSr;
    const outLen = Math.max(1, Math.floor(len / ratio));
    const out = new Int16Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const src = i * ratio;
      const i0 = Math.floor(src), i1 = Math.min(len - 1, i0 + 1), f = src - i0;
      let v = 0;
      for (let c = 0; c < ch; c++) v += chans[c][i0] * (1 - f) + chans[c][i1] * f;
      v /= ch;
      out[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    }
    return encodePcm16Wav(out, targetSr);
  }
  function encodePcm16Wav(pcm, sr = 44100) {
    const dataLen = pcm.length * 2;
    const ab = new ArrayBuffer(44 + dataLen);
    const dv = new DataView(ab);
    const wStr = (o, s) => {
      for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i));
    };
    wStr(0, "RIFF");
    dv.setUint32(4, 36 + dataLen, true);
    wStr(8, "WAVE");
    wStr(12, "fmt ");
    dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true);
    dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true);
    dv.setUint32(28, sr * 2, true);
    dv.setUint16(32, 2, true);
    dv.setUint16(34, 16, true);
    wStr(36, "data");
    dv.setUint32(40, dataLen, true);
    const u8 = new Uint8Array(ab, 44);
    for (let i = 0; i < pcm.length; i++) {
      u8[i * 2] = pcm[i] & 255;
      u8[i * 2 + 1] = pcm[i] >> 8 & 255;
    }
    return new Blob([ab], { type: "audio/wav" });
  }
  async function transcodeBlobToWav(blob) {
    try {
      const arr = await blob.arrayBuffer();
      const AC = window.AudioContext || window.webkitAudioContext;
      const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      let ctx = null;
      try {
        ctx = OC ? new OC(1, 1, 44100) : AC ? new AC() : null;
      } catch (_) {
        ctx = AC ? new AC() : null;
      }
      if (!ctx) return null;
      const decoded = await new Promise((res, rej) => {
        let settled = false;
        const ok = (b) => {
          if (!settled) {
            settled = true;
            res(b);
          }
        };
        const bad = (e) => {
          if (!settled) {
            settled = true;
            rej(e);
          }
        };
        try {
          const p = ctx.decodeAudioData(arr.slice(0), ok, bad);
          if (p && p.then) p.then(ok, bad);
        } catch (e) {
          bad(e);
        }
      });
      if (!decoded) return null;
      return encodeWavFromBuffer(decoded, 44100);
    } catch (_) {
      return null;
    }
  }
  function isVideoFileName(name, type) {
    const t = String(type || "").toLowerCase();
    if (t.startsWith("video/")) return true;
    const e = String(name || "").split(".").pop().toLowerCase();
    return ["mp4", "webm", "mkv", "mov", "m4v", "3gp", "avi", "ts"].includes(e);
  }
  function synthToneWav(seconds = 30, bpm = 120) {
    const SR = 44100;
    const sec = clamp(Math.round(seconds), 3, 180), bps = clamp(+bpm || 120, 40, 240);
    const beatSec = 60 / bps, total = Math.floor(sec * SR);
    const buf = new Float32Array(total);
    const scale = [0, 2, 4, 7, 9, 12, 9, 7];
    const mixNote = (startSec, durSec, freq, amp) => {
      const s0 = Math.floor(startSec * SR), n = Math.floor(durSec * SR);
      if (n <= 0) return;
      const attack = Math.max(1, Math.floor(SR * 0.012)), release = Math.max(1, Math.floor(SR * 0.05));
      for (let k = 0; k < n; k++) {
        const idx = s0 + k;
        if (idx < 0 || idx >= total) continue;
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
      t += beatSec;
      i++;
    }
    const pcm = new Int16Array(total);
    for (let k = 0; k < total; k++) pcm[k] = Math.max(-32768, Math.min(32767, Math.round(buf[k] * 32767)));
    return encodePcm16Wav(pcm, SR);
  }
  var STAGE_W, STAGE_H, DP, $, $$, DB_NAME, DB_STORE, dbPromise, memStore, toastTimer;
  var init_util = __esm({
    "js/util.js"() {
      STAGE_W = 1600;
      STAGE_H = 900;
      DP = 1.25;
      $ = (id) => document.getElementById(id);
      $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
      DB_NAME = "frphi_web_media";
      DB_STORE = "media";
      dbPromise = null;
      memStore = /* @__PURE__ */ new Map();
      toastTimer = null;
    }
  });

  // js/store.js
  var store_exports = {};
  __export(store_exports, {
    OFFICIAL_AI: () => OFFICIAL_AI,
    REC_PREF_DEFAULTS: () => REC_PREF_DEFAULTS,
    acceptPrivacy: () => acceptPrivacy,
    activeAiEndpoint: () => activeAiEndpoint,
    defaultTab: () => defaultTab,
    deleteDraftRaw: () => deleteDraftRaw,
    getScore: () => getScore,
    isPrivacyAccepted: () => isPrivacyAccepted,
    loadAiActiveIndex: () => loadAiActiveIndex,
    loadAiCfg: () => loadAiCfg,
    loadAiChat: () => loadAiChat,
    loadAiEndpoints: () => loadAiEndpoints,
    loadDraftRaw: () => loadDraftRaw,
    loadDraftSmart: () => loadDraftSmart,
    loadPlayStore: () => loadPlayStore,
    loadRecPrefs: () => loadRecPrefs,
    loadResPackMeta: () => loadResPackMeta,
    loadScores: () => loadScores,
    loadTabs: () => loadTabs,
    logEvent: () => logEvent,
    parseSegsString: () => parseSegsString,
    pushCrashLog: () => pushCrashLog,
    saveAiCfg: () => saveAiCfg,
    saveAiChat: () => saveAiChat,
    saveAiEndpoints: () => saveAiEndpoints,
    saveDraftRaw: () => saveDraftRaw,
    saveDraftSmart: () => saveDraftSmart,
    savePlayStore: () => savePlayStore,
    saveRecPrefs: () => saveRecPrefs,
    saveResPackMeta: () => saveResPackMeta,
    saveTabs: () => saveTabs,
    setScore: () => setScore,
    state: () => state,
    tabMeta: () => tabMeta,
    takeCrashLogs: () => takeCrashLogs,
    updateTabMod: () => updateTabMod
  });
  function defaultTab() {
    return {
      id: uid(),
      name: "",
      composer: "",
      charter: "",
      level: "",
      bpm: "120",
      speed: "1.0",
      linePos: "60",
      delay: "0",
      bpmOffset: "0",
      bpmSegments: "",
      hLines: "4",
      vLines: "8",
      music: null,
      image: null,
      musicLabel: null,
      imageLabel: null,
      lastMod: 0,
      createdMs: Date.now(),
      roomRole: null,
      roomSource: null
    };
  }
  function logEvent(tag, text) {
    const t = /* @__PURE__ */ new Date();
    const s = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}:${String(t.getSeconds()).padStart(2, "0")} [${tag}] ${text}`;
    state.log.push(s);
    if (state.log.length > 1500) state.log.splice(0, 500);
  }
  function saveTabs() {
    try {
      localStorage.setItem(LS.tabs, JSON.stringify(state.tabs.filter((t) => t.roomRole !== "client")));
    } catch (_) {
    }
  }
  function loadTabs() {
    let raw = null;
    try {
      raw = localStorage.getItem(LS.tabs);
    } catch (_) {
    }
    if (!raw) return false;
    try {
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return false;
      const seen = /* @__PURE__ */ new Set();
      for (const o of arr) {
        const t = { ...defaultTab(), ...o };
        if (!t.id || seen.has(t.id)) t.id = uid();
        seen.add(t.id);
        t.createdMs = o.createdMs ?? 0;
        state.tabs.push(t);
      }
      return true;
    } catch (_) {
      return false;
    }
  }
  function savePlayStore() {
    try {
      localStorage.setItem(LS.play, JSON.stringify({ charts: state.playTabs, cover: !!state.playCoverUrl, bg: !!state.playBgUrl }));
    } catch (_) {
    }
  }
  function loadPlayStore() {
    try {
      const raw = localStorage.getItem(LS.play);
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (Array.isArray(o.charts)) state.playTabs = o.charts.map((c) => ({ ...defaultTab(), ...c }));
      return o;
    } catch (_) {
      return null;
    }
  }
  function saveRecPrefs() {
    try {
      localStorage.setItem(LS.rec, JSON.stringify(state.recPrefs));
    } catch (_) {
    }
  }
  function loadRecPrefs() {
    try {
      const o = JSON.parse(localStorage.getItem(LS.rec) || "null");
      if (o && typeof o === "object") Object.assign(state.recPrefs, o);
    } catch (_) {
    }
    for (const k of Object.keys(REC_PREF_DEFAULTS)) if (state.recPrefs[k] === void 0) state.recPrefs[k] = REC_PREF_DEFAULTS[k];
    state.recPrefs.compatMode = clamp(state.recPrefs.compatMode | 0, 0, 2);
    state.recPrefs.quickOp = clamp(state.recPrefs.quickOp | 0, 0, 2);
    state.recPrefs.gridMode = clamp(state.recPrefs.gridMode | 0, 0, 3);
    state.recPrefs.realProcess = clamp(state.recPrefs.realProcess | 0, 0, 2);
    state.recPrefs.gameDelaySec = clamp(+state.recPrefs.gameDelaySec || 1, 0, 10);
  }
  function loadScores() {
    try {
      const o = JSON.parse(localStorage.getItem(LS.scores) || "{}");
      if (o && typeof o === "object") state.scores = o;
    } catch (_) {
    }
  }
  function setScore(id, score) {
    state.scores[id] = Math.max(state.scores[id] ?? -1, score);
    try {
      localStorage.setItem(LS.scores, JSON.stringify(state.scores));
    } catch (_) {
    }
  }
  function getScore(id) {
    return state.scores[id] ?? -1;
  }
  function saveDraftRaw(id, draftObj) {
    let lsOk = false;
    try {
      localStorage.setItem(LS.draft(id), JSON.stringify(draftObj));
      lsOk = true;
    } catch (_) {
      lsOk = false;
    }
    if (!lsOk) {
      try {
        localStorage.removeItem(LS.draft(id));
      } catch (_) {
      }
    }
    try {
      idbPut(`draft:${id}`, draftObj).catch(() => {
      });
    } catch (_) {
    }
    return lsOk;
  }
  async function saveDraftSmart(id, draftObj) {
    let lsOk = false;
    try {
      localStorage.setItem(LS.draft(id), JSON.stringify(draftObj));
      lsOk = true;
    } catch (_) {
      lsOk = false;
    }
    if (!lsOk) {
      try {
        localStorage.removeItem(LS.draft(id));
      } catch (_) {
      }
    }
    let idbOk = false;
    try {
      idbOk = await idbPut(`draft:${id}`, draftObj);
    } catch (_) {
      idbOk = false;
    }
    return !!(lsOk || idbOk);
  }
  function loadDraftRaw(id) {
    try {
      const raw = localStorage.getItem(LS.draft(id));
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }
  async function loadDraftSmart(id) {
    const local = loadDraftRaw(id);
    if (local) return local;
    try {
      const d = await idbGet(`draft:${id}`);
      if (d && typeof d === "object") return d;
    } catch (_) {
    }
    return null;
  }
  function deleteDraftRaw(id) {
    try {
      localStorage.removeItem(LS.draft(id));
    } catch (_) {
    }
    try {
      idbDel(`draft:${id}`).catch(() => {
      });
    } catch (_) {
    }
  }
  function updateTabMod(t) {
    t.lastMod = Date.now();
  }
  function parseSegsString(s) {
    if (!s) return [];
    const out = [];
    for (const part of String(s).split("|")) {
      const [a, b] = part.split(":");
      const t = parseFloat(a), v = parseFloat(b);
      if (Number.isFinite(t) && Number.isFinite(v) && v > 0) out.push({ startMs: Math.round(t), bpm: v });
    }
    return out.sort((a, b) => a.startMs - b.startMs);
  }
  function tabMeta(t) {
    const name = t.name || "\u672A\u547D\u540D";
    const bpm = parseFloat(t.bpm) > 0 ? parseFloat(t.bpm) : 120;
    const speed = parseFloat(t.speed) > 0 ? parseFloat(t.speed) : 1;
    const linePos = Number.isFinite(parseInt(t.linePos, 10)) ? clamp(parseInt(t.linePos, 10), 0, 100) : 60;
    const delay = Number.isFinite(parseInt(t.delay, 10)) ? parseInt(t.delay, 10) : 0;
    const off = parseFloat(t.bpmOffset);
    const bpmOffsetMs = round3(Number.isFinite(off) ? off : 0);
    const hLines = Math.max(1, parseInt(t.hLines, 10) || 4);
    const vLines = Math.max(1, parseInt(t.vLines, 10) || 8);
    return {
      name,
      composer: t.composer || "",
      charter: t.charter || "",
      level: t.level || "",
      bpm,
      speed,
      linePosPct: linePos,
      delayMs: delay,
      hLines,
      vLines,
      bpmOffsetMs,
      bpmSegments: parseSegsString(t.bpmSegments),
      tabId: t.id
    };
  }
  function saveAiChat(history) {
    try {
      localStorage.setItem(LS.aiChat, JSON.stringify(history.slice(-200)));
    } catch (_) {
    }
  }
  function loadAiChat() {
    try {
      const o = JSON.parse(localStorage.getItem(LS.aiChat) || "[]");
      return Array.isArray(o) ? o : [];
    } catch (_) {
      return [];
    }
  }
  function loadAiEndpoints() {
    let list = null;
    try {
      list = JSON.parse(localStorage.getItem(LS.aiEndpoints) || "null");
    } catch (_) {
    }
    if (!Array.isArray(list) || !list.length) {
      let old = null;
      try {
        old = JSON.parse(localStorage.getItem(LS.aiCfg) || "null");
      } catch (_) {
      }
      list = [{ ...OFFICIAL_AI }];
      if (old && (old.baseUrl || old.apiKey)) list.push({ name: "\u81EA\u5B9A\u4E49 1", baseUrl: old.baseUrl || "", apiKey: old.apiKey || "", model: old.model || "gpt-4o-mini", persona: "" });
    }
    return list.map((e, i) => ({ name: e.name || (i === 0 ? OFFICIAL_AI.name : `\u81EA\u5B9A\u4E49 ${i}`), baseUrl: e.baseUrl || "", apiKey: e.apiKey || "", model: e.model || "gpt-4o-mini", persona: e.persona || "", official: !!e.official }));
  }
  function loadAiActiveIndex() {
    const v = parseInt(localStorage.getItem(LS.aiEndpoints + "_active") || "0", 10);
    const list = loadAiEndpoints();
    return clamp(Number.isFinite(v) ? v : 0, 0, Math.max(0, list.length - 1));
  }
  function saveAiEndpoints(list, active = 0) {
    try {
      localStorage.setItem(LS.aiEndpoints, JSON.stringify(list));
      localStorage.setItem(LS.aiEndpoints + "_active", String(active));
    } catch (_) {
    }
  }
  function activeAiEndpoint() {
    const list = loadAiEndpoints();
    const i = loadAiActiveIndex();
    return { ...list[i], index: i, endpoints: list };
  }
  function loadAiCfg() {
    const ep = activeAiEndpoint();
    return { baseUrl: ep.baseUrl, apiKey: ep.apiKey, model: ep.model, persona: ep.persona, name: ep.name, index: ep.index, endpoints: ep.endpoints };
  }
  function saveAiCfg(cfg) {
    if (cfg && Array.isArray(cfg.endpoints)) {
      saveAiEndpoints(cfg.endpoints, cfg.active || 0);
      return;
    }
    const list = loadAiEndpoints();
    const i = loadAiActiveIndex();
    list[i] = { ...list[i], baseUrl: cfg.baseUrl || "", apiKey: cfg.apiKey || "", model: cfg.model || "gpt-4o-mini", persona: cfg.persona ?? list[i].persona };
    saveAiEndpoints(list, i);
  }
  function loadResPackMeta() {
    try {
      const o = JSON.parse(localStorage.getItem(LS.respack) || "null");
      if (o && Array.isArray(o.list)) return o;
    } catch (_) {
    }
    return { list: [], active: "" };
  }
  function saveResPackMeta(meta) {
    try {
      localStorage.setItem(LS.respack, JSON.stringify(meta));
    } catch (_) {
    }
  }
  function isPrivacyAccepted() {
    try {
      return localStorage.getItem(LS.privacy) === "1";
    } catch (_) {
      return false;
    }
  }
  function acceptPrivacy() {
    try {
      localStorage.setItem(LS.privacy, "1");
    } catch (_) {
    }
  }
  function pushCrashLog(entry) {
    try {
      const arr = JSON.parse(localStorage.getItem(LS.crash) || "[]");
      arr.push(entry);
      localStorage.setItem(LS.crash, JSON.stringify(arr.slice(-20)));
    } catch (_) {
    }
  }
  function takeCrashLogs() {
    try {
      const arr = JSON.parse(localStorage.getItem(LS.crash) || "[]");
      localStorage.removeItem(LS.crash);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }
  var LS, REC_PREF_DEFAULTS, state, OFFICIAL_AI;
  var init_store = __esm({
    "js/store.js"() {
      init_util();
      LS = {
        tabs: "frphi_tabs",
        play: "frphi_play",
        rec: "frphi_rec",
        scores: "frphi_scores",
        draft: (id) => `frphi_draft_${id}`,
        aiChat: "frphi_ai_chat",
        aiCfg: "frphi_ai_cfg",
        privacy: "frphi_privacy",
        aiEndpoints: "frphi_ai_endpoints",
        respack: "frphi_respack",
        crash: "frphi_crash_log"
      };
      REC_PREF_DEFAULTS = {
        reverse: false,
        compatMode: 0,
        hideBars: false,
        hideSideBars: false,
        pinchEnabled: false,
        quickOp: 0,
        sound: false,
        smoothMove: false,
        autoEdgeScroll: true,
        doubleHint: false,
        overlapFrame: false,
        markReverse: false,
        lineHi: false,
        placeLines: false,
        quickSwitch: false,
        hRotate: false,
        gridMode: 0,
        ghostPlace: false,
        ghostShow: 0,
        ghostFrame: false,
        realProcess: 0,
        fullMode: false,
        noteInfo: false,
        gameDelaySec: 1
      };
      state = {
        view: "home",
        tabs: [],
        current: 0,
        playTabs: [],
        selectedPlayIndex: -1,
        framedTab: null,
        drawerOpen: false,
        rightOpen: false,
        rightMode: "client",
        playBgUrl: null,
        playCoverUrl: null,
        rec: null,
        // 当前编辑页会话
        recPrefs: { ...REC_PREF_DEFAULTS },
        scores: {},
        log: [],
        fit: 1,
        mediaCache: /* @__PURE__ */ new Map(),
        // key -> Blob
        tabMetaSnap: null
      };
      OFFICIAL_AI = { name: "DeepSeek \u5B98\u65B9", baseUrl: "https://api.deepseek.com/v1", apiKey: "", model: "deepseek-chat", persona: "", official: true };
    }
  });

  // js/app.js
  init_util();
  init_store();

  // js/audio.js
  init_util();
  var SFX_FILES = {
    click: "assets/sounds/click.ogg",
    drag: "assets/sounds/drag.ogg",
    flick: "assets/sounds/flick.ogg",
    cali: "assets/sounds/cali.ogg",
    cali_hit: "assets/sounds/cali_hit.ogg"
  };
  var SFX_OF_TYPE = { 1: "click", 2: "click", 3: "flick", 4: "drag" };
  var AudioEngine = class {
    constructor() {
      this.ctx = null;
      this.buffer = null;
      this.source = null;
      this.playing = false;
      this.rate = 1;
      this.offsetMs = 0;
      this.anchorCtx = 0;
      this.anchorPerf = 0;
      this.durationMs = 0;
      this.sfxBuffers = {};
      this._sfxRaw = null;
      this._sfxLoading = null;
      this.volume = 1;
      this.master = null;
      this.customSfx = null;
      this._builtinSfx = null;
      this._duckTimer = null;
    }
    /** 必须在用户手势里调用（首次点击时解锁 AudioContext） */
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          this.ctx = new AC({ latencyHint: "interactive" });
        } catch (_) {
          this.ctx = new AC();
        }
      }
      if (this.ctx && !this.master) {
        try {
          this.master = this.ctx.createGain();
          this.master.gain.value = 1;
          this.master.connect(this.ctx.destination);
        } catch (_) {
          this.master = null;
        }
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {
        });
      }
      if (!this._sfxRaw && !this._sfxLoading) this._loadSfx();
      return this.ctx;
    }
    async _loadSfx() {
      this._sfxLoading = (async () => {
        const raw = {};
        const emb = typeof window !== "undefined" && window.__FRPHI_SFX_B64__ || null;
        if (emb) {
          for (const [k, b64] of Object.entries(emb)) {
            try {
              const bin = atob(b64);
              const u8 = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
              raw[k] = u8.buffer;
            } catch (_) {
            }
          }
        }
        await Promise.all(Object.entries(SFX_FILES).map(async ([k, url]) => {
          if (raw[k]) return;
          try {
            const r = await fetch(url);
            if (r.ok) raw[k] = await r.arrayBuffer();
          } catch (_) {
          }
        }));
        this._sfxRaw = raw;
        await this._decodeSfx();
      })();
      return this._sfxLoading;
    }
    async _decodeSfx() {
      if (!this.ctx || !this._sfxRaw) return;
      if (!this._builtinSfx) {
        this._builtinSfx = {};
        for (const [k, buf] of Object.entries(this._sfxRaw)) {
          try {
            const copy = buf.slice(0);
            this._builtinSfx[k] = await new Promise((res, rej) => {
              const p = this.ctx.decodeAudioData(copy, res, rej);
              if (p && p.catch) p.catch(rej);
            });
          } catch (_) {
          }
        }
      }
      this.sfxBuffers = { ...this._builtinSfx };
      if (this.customSfx) {
        for (const [k, blob] of Object.entries(this.customSfx)) {
          try {
            if (!blob) continue;
            const ab = await blob.arrayBuffer();
            this.sfxBuffers[k] = await new Promise((res, rej) => {
              const p = this.ctx.decodeAudioData(ab.slice(0), res, rej);
              if (p && p.catch) p.catch(rej);
            });
          } catch (_) {
          }
        }
      }
    }
    /** 资源包自定义打击音效（sounds = { click: Blob, drag: Blob, flick: Blob }；null 恢复内置） */
    setCustomSfx(sounds) {
      this.customSfx = sounds || null;
      if (this.ctx) this._decodeSfx().catch(() => {
      });
    }
    /** 解码并载入音乐（ArrayBuffer / Blob）；返回时长 ms */
    async loadAudio(data) {
      this.ensure();
      const arr = data instanceof ArrayBuffer ? data.slice(0) : await data.arrayBuffer();
      this.stopSource();
      this.playing = false;
      this.offsetMs = 0;
      this.durationMs = 0;
      this.buffer = null;
      if (!this.ctx) {
        this.durationMs = 0;
        return 0;
      }
      const decoded = await new Promise((res, rej) => {
        let settled = false;
        const ok = (b) => {
          if (!settled) {
            settled = true;
            res(b);
          }
        };
        const bad = (e) => {
          if (!settled) {
            settled = true;
            rej(e);
          }
        };
        try {
          const p = this.ctx.decodeAudioData(arr, ok, bad);
          if (p && p.then) p.then(ok, bad);
        } catch (e) {
          bad(e);
        }
      }).catch(() => null);
      if (!decoded) {
        this.buffer = null;
        this.durationMs = 0;
        return 0;
      }
      this.buffer = decoded;
      this.durationMs = decoded.duration * 1e3;
      return this.durationMs;
    }
    setBufferFromDecoded(decoded) {
      this.stopSource();
      this.playing = false;
      this.offsetMs = 0;
      this.buffer = decoded;
      this.durationMs = decoded ? decoded.duration * 1e3 : 0;
    }
    _startSource(offsetMs) {
      if (!this.buffer || !this.ctx) return;
      this.stopSource();
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffer;
      src.playbackRate.value = this.rate;
      src.connect(this.master || this.ctx.destination);
      const startAt = Math.max(this.offsetMs, 0) / 1e3;
      const when = this.ctx.currentTime + 0.03;
      this.anchorCtx = when;
      try {
        src.start(when, Math.min(startAt, Math.max(0, this.buffer.duration - 1e-4)));
      } catch (_) {
        return;
      }
      src.onended = () => {
        if (this.source === src && this.playing) {
        }
      };
      this.source = src;
    }
    stopSource() {
      if (this.source) {
        try {
          this.source.onended = null;
          this.source.stop();
        } catch (_) {
        }
        try {
          this.source.disconnect();
        } catch (_) {
        }
        this.source = null;
      }
    }
    play() {
      if (this.playing) return;
      this.ensure();
      if (this.durationMs > 0 && this.offsetMs >= this.durationMs - 5) this.offsetMs = 0;
      this.playing = true;
      if (this.buffer && this.ctx) {
        this._startSource(this.offsetMs);
        this.anchorPerf = performance.now();
      } else {
        this.anchorPerf = performance.now();
        this.anchorCtx = 0;
      }
    }
    pause() {
      if (!this.playing) return;
      const pos = this.currentMs();
      this.playing = false;
      this.stopSource();
      this.offsetMs = clamp(pos, 0, this.durationMs > 0 ? this.durationMs : pos);
    }
    seek(ms) {
      const dur = this.durationMs;
      const pos = clamp(ms, 0, dur > 0 ? Math.max(0, dur - 1) : Math.max(0, ms));
      if (this.playing && this.buffer && this.ctx) {
        this.offsetMs = pos;
        this._startSource(pos);
      } else {
        this.offsetMs = pos;
        if (this.playing) this.anchorPerf = performance.now();
      }
    }
    setRate(r) {
      r = clamp(Number(r) || 1, 0.01, 100);
      if (r === this.rate) return;
      if (this.playing) {
        const pos = this.currentMs();
        this.rate = r;
        this.offsetMs = clamp(pos, 0, this.durationMs > 0 ? this.durationMs : pos);
        if (this.buffer && this.ctx) this._startSource(this.offsetMs);
        else this.anchorPerf = performance.now();
      } else this.rate = r;
    }
    /** 当前“耳朵听到”的音乐位置（ms）。perf 可传事件时间戳以补偿排队延迟 */
    currentMs(perf = performance.now()) {
      let pos;
      if (!this.playing) return this.offsetMs;
      if (this.buffer && this.ctx) {
        let ct = this.ctx.currentTime;
        let usedTs = false;
        try {
          const ts = this.ctx.getOutputTimestamp ? this.ctx.getOutputTimestamp() : null;
          if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
            const est = ts.contextTime + (perf - ts.performanceTime) / 1e3;
            if (Math.abs(est - ct) < 0.3) {
              ct = est;
              usedTs = true;
            }
          }
        } catch (_) {
        }
        if (!usedTs) {
          try {
            const lat = Number(this.ctx.outputLatency) || 0;
            if (lat > 0 && lat < 0.25) ct -= lat;
          } catch (_) {
          }
        }
        pos = this.offsetMs + (ct - this.anchorCtx) * 1e3 * this.rate;
        if (pos < this.offsetMs) pos = this.offsetMs;
      } else {
        pos = this.offsetMs + (perf - this.anchorPerf) * this.rate;
      }
      if (this.durationMs > 0) pos = clamp(pos, 0, this.durationMs);
      return pos;
    }
    isPlaying() {
      return this.playing;
    }
    isEnded(perf = performance.now()) {
      return this.playing && this.durationMs > 0 && this.currentMs(perf) >= this.durationMs - 1;
    }
    /** 把音乐时间换算成 AudioContext 时间（用于精确预排打击音效）。不在播放或没有缓冲返回 null */
    ctxTimeForMs(ms) {
      if (!this.buffer || !this.ctx || !this.playing) return null;
      const t = this.anchorCtx + (ms - this.offsetMs) / 1e3 / this.rate;
      if (Math.abs(t - this.ctx.currentTime) > 5) return null;
      return t;
    }
    playSfx(name, whenCtx = null, gain = 0.85) {
      const ctx = this.ctx;
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {
      });
      const buf = this.sfxBuffers[name];
      if (!buf) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = gain;
        src.connect(g);
        g.connect(ctx.destination);
        if (whenCtx !== null && whenCtx !== void 0 && whenCtx > ctx.currentTime + 3e-3) src.start(whenCtx);
        else src.start();
      } catch (_) {
      }
    }
    playHit(type, whenCtx = null) {
      this.playSfx(SFX_OF_TYPE[type] || "click", whenCtx);
    }
    /** 噪域断触：音乐短暂压低到 35% 再恢复 */
    duck(ms = 300) {
      if (!this.master || !this.ctx) return;
      try {
        const g = this.master.gain, t = this.ctx.currentTime;
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0.35, t + 0.02);
        g.setValueAtTime(0.35, t + ms / 1e3);
        g.linearRampToValueAtTime(1, t + ms / 1e3 + 0.12);
      } catch (_) {
      }
    }
    /** 噪域断触干扰音（电流「嗡」一声） */
    playJam() {
      const ctx = this.ctx;
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {
      });
      try {
        const t = ctx.currentTime;
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(55, t + 0.22);
        g.gain.setValueAtTime(1e-4, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.01);
        g.gain.exponentialRampToValueAtTime(1e-4, t + 0.26);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.28);
        const len = Math.floor(ctx.sampleRate * 0.18), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const ng = ctx.createGain();
        ng.gain.value = 0.09;
        src.connect(ng);
        ng.connect(ctx.destination);
        src.start(t);
      } catch (_) {
      }
    }
  };

  // js/editor.js
  init_util();

  // js/chart.js
  init_util();
  var CHART_ASPECT = 16 / 9;
  var NOTE_W_RATIO = 0.13175016;
  var PERFECT_MS = 80;
  var AUTO_HIT_WINDOW_MS = 220;
  var MANUAL_LEAD_MS = 80;
  var X_DIFF_MAX_RATIO = 0.118125;
  function passOfType(t) {
    return t === 1 ? 1 : t === 4 ? 2 : t === 3 ? 3 : 4;
  }
  function makeLine(id, opts = {}) {
    return Object.assign({
      id,
      posPct: 60,
      moveX: 0,
      moveY: 0,
      rotate: 0,
      speed: 1,
      alpha: 1,
      name: "",
      texture: "",
      texturePath: "",
      textureUrl: "",
      lineText: "",
      textEnterFx: 0,
      textExitFx: 0,
      textEnterMs: 300,
      textExitMs: 300,
      zOrder: 0,
      textEvents: [],
      colorEvents: [],
      cover: false,
      scaleX: 1,
      scaleY: 1,
      keyframes: [],
      fatherId: -1,
      rotWithFather: false,
      ctrlY: [],
      ctrlPos: [],
      ctrlSize: [],
      ctrlAlpha: [],
      incline: [],
      _cache: null,
      _v: 0
    }, opts);
  }
  function makeNote(type, startMs, endMs, posX, pass, lineId, above = true, extra = {}) {
    return Object.assign({
      type,
      startMs: Math.round(startMs),
      endMs: Math.round(endMs),
      posX: clamp(posX, -1, 1),
      pass,
      lineId,
      above: !!above,
      fake: false,
      speed: 1,
      yOffset: 0,
      alpha: 1,
      size: 1,
      visibleTime: 999999,
      judgeArea: 1,
      tint: -1,
      tintHit: -1,
      hitsound: ""
    }, extra);
  }
  function lineKind(line) {
    if (!line) return "Normal";
    if (line.lineText || line.textEvents.some((e) => (e.start || "") !== "" || (e.end || "") !== "")) return "Text";
    if (line.texture && line.texture !== "line.png") return "Image";
    return "Normal";
  }
  function invalidateLine(line) {
    line._v = (line._v || 0) + 1;
    line._cache = null;
  }
  function lineNamesPrefix(kind) {
    return kind === "Image" ? "\u56FE\u7247\u7EBF " : kind === "Text" ? "\u6587\u5B57\u7EBF " : "\u5224\u5B9A\u7EBF ";
  }
  function isLegacyAutoName(name) {
    return !name || /^line\d*$/.test(name);
  }
  function nextLineName(lines, kind) {
    const prefix = lineNamesPrefix(kind);
    let mx = 0;
    for (const l of lines) {
      if (lineKind(l) !== kind) continue;
      const n = l.name || "";
      let num = null;
      if (n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length))) num = parseInt(n.slice(prefix.length), 10);
      else if (isLegacyAutoName(n)) num = l.id + 1;
      if (num !== null && num > mx) mx = num;
    }
    return prefix + (mx + 1);
  }
  function lineLabel(l) {
    const prefix = lineNamesPrefix(lineKind(l));
    const tag = prefix.trim();
    const n = l.name || "";
    if (n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length))) return n;
    const legacy = isLegacyAutoName(n);
    if (tag === "\u5224\u5B9A\u7EBF") return legacy ? `\u5224\u5B9A\u7EBF ${l.id + 1}` : n;
    return legacy ? `${tag} ${l.id + 1}` : `${n}\uFF08${tag}\uFF09`;
  }
  function ease(type, x) {
    const t = clamp(x, 0, 1);
    const { sin, cos, pow, sqrt, PI } = Math;
    switch (type) {
      case 2:
        return sin(t * PI / 2);
      case 3:
        return 1 - cos(t * PI / 2);
      case 6:
        return -(cos(PI * t) - 1) / 2;
      case 4:
        return 1 - (1 - t) * (1 - t);
      case 5:
        return t * t;
      case 7:
        return t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2;
      case 8:
        return 1 - pow(1 - t, 3);
      case 9:
        return t * t * t;
      case 12:
        return t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2;
      case 10:
        return 1 - pow(1 - t, 4);
      case 11:
        return t * t * t * t;
      case 13:
        return t < 0.5 ? 8 * t * t * t * t : 1 - pow(-2 * t + 2, 4) / 2;
      case 14:
        return 1 - pow(1 - t, 5);
      case 15:
        return t * t * t * t * t;
      case 16:
        return t <= 0 ? 0 : 1 - pow(2, -10 * t);
      case 17:
        return t <= 0 ? 0 : pow(2, 10 * t - 10);
      case 18:
        return sqrt(Math.max(0, 1 - (t - 1) * (t - 1)));
      case 19:
        return 1 - sqrt(Math.max(0, 1 - t * t));
      case 22:
        return t < 0.5 ? (1 - sqrt(Math.max(0, 1 - 4 * t * t))) / 2 : (sqrt(Math.max(0, 1 - pow(-2 * t + 2, 2))) + 1) / 2;
      case 20: {
        const c1 = 1.70158, c3 = c1 + 1;
        return 1 + c3 * pow(t - 1, 3) + c1 * pow(t - 1, 2);
      }
      case 21: {
        const c1 = 1.70158, c3 = c1 + 1;
        return c3 * t * t * t - c1 * t * t;
      }
      case 23: {
        const c1 = 1.70158, c2 = c1 * 1.525;
        return t < 0.5 ? pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2) / 2 : (pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
      }
      case 24: {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        const c4 = 2 * PI / 3;
        return pow(2, -10 * t) * sin((t * 10 - 0.75) * c4) + 1;
      }
      case 25: {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        const c4 = 2 * PI / 3;
        return -pow(2, 10 * t - 10) * sin((t * 10 - 10.75) * c4);
      }
      case 29: {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        const c5 = 2 * PI / 4.5;
        return t < 0.5 ? -(pow(2, 20 * t - 10) * sin((20 * t - 11.125) * c5)) / 2 : pow(2, -20 * t + 10) * sin((20 * t - 11.125) * c5) / 2 + 1;
      }
      case 26: {
        if (t >= 1) return 1;
        const n1 = 7.5625, d1 = 2.75;
        let x2 = t;
        if (x2 < 1 / d1) return n1 * x2 * x2;
        if (x2 < 2 / d1) {
          x2 -= 1.5 / d1;
          return n1 * x2 * x2 + 0.75;
        }
        if (x2 < 2.5 / d1) {
          x2 -= 2.25 / d1;
          return n1 * x2 * x2 + 0.9375;
        }
        x2 -= 2.625 / d1;
        return n1 * x2 * x2 + 0.984375;
      }
      case 27:
        return 1 - ease(26, 1 - t);
      case 28:
        return t < 0.5 ? (1 - ease(26, 1 - 2 * t)) / 2 : (1 + ease(26, 2 * t - 1)) / 2;
      default:
        return t;
    }
  }
  var HOLD_EASE = -1;
  var SpeedTrack = class _SpeedTrack {
    constructor(times, s0, s1, cum) {
      this.times = times;
      this.s0 = s0;
      this.s1 = s1;
      this.cum = cum;
    }
    idxOf(t) {
      let lo = 0, hi = this.times.length - 1, idx = 0;
      while (lo <= hi) {
        const mid = lo + hi >> 1;
        if (this.times[mid] <= t) {
          idx = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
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
      if (h <= this.cum[0]) {
        const v2 = this.s0[0];
        return v2 > 1e-9 ? Math.max(0, h / v2) : 0;
      }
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
        const dt = r1 >= 0 && r1 <= L ? r1 : r2 >= 0 && r2 <= L ? r2 : r1;
        return this.times[i] + clamp(dt, 0, L);
      }
      const last = n - 1, v = this.s0[last];
      return v > 1e-9 ? this.times[last] + (h - this.cum[last]) / v : this.times[last];
    }
    static constant(speed) {
      const v = Number.isFinite(speed) && speed >= 0 ? speed : 1;
      return new _SpeedTrack([0], [v], [v], [0]);
    }
    static build(keyframes, baseSpeed) {
      const base = Number.isFinite(baseSpeed) && baseSpeed >= 0 ? baseSpeed : 1;
      if (!keyframes || !keyframes.length) return _SpeedTrack.constant(base);
      const kfs = keyframes.slice().sort((a2, b2) => a2.timeMs - b2.timeMs);
      const n = kfs.length, times = new Array(n), a = new Array(n), b = new Array(n), cum = new Array(n);
      for (let i = 0; i < n; i++) {
        const sp = kfs[i].speed;
        times[i] = kfs[i].timeMs;
        a[i] = Number.isFinite(sp) ? sp : base;
        b[i] = i + 1 < n ? Number.isFinite(kfs[i + 1].speed) ? kfs[i + 1].speed : base : a[i];
      }
      cum[0] = a[0] * times[0];
      for (let i = 0; i < n - 1; i++) cum[i + 1] = cum[i] + (a[i] + b[i]) / 2 * (times[i + 1] - times[i]);
      return new _SpeedTrack(times, a, b, cum);
    }
  };
  var ValueTrack = class _ValueTrack {
    constructor(xs, vs, es) {
      this.xs = xs;
      this.vs = vs;
      this.es = es;
    }
    valueAt(x) {
      const n = this.xs.length;
      if (!n) return 1;
      if (x <= this.xs[0]) return this.vs[0];
      if (x >= this.xs[n - 1]) return this.vs[n - 1];
      let lo = 0, hi = n - 1;
      while (lo + 1 < hi) {
        const mid = lo + hi >> 1;
        if (this.xs[mid] <= x) lo = mid;
        else hi = mid;
      }
      const span = this.xs[hi] - this.xs[lo];
      if (span <= 1e-6 || this.es[lo] === HOLD_EASE) return this.vs[lo];
      const t = clamp((x - this.xs[lo]) / span, 0, 1);
      return this.vs[lo] + (this.vs[hi] - this.vs[lo]) * ease(this.es[lo], t);
    }
    static ctrl(events) {
      if (!events || !events.length) return null;
      const evs = events.slice().sort((a, b) => a.x - b.x);
      return new _ValueTrack(evs.map((e) => e.x), evs.map((e) => e.value), evs.map((e, i) => i + 1 < evs.length ? evs[i + 1].easing : 0));
    }
    static incline(events) {
      if (!events || !events.length) return null;
      const pts = [];
      for (const ev of events.slice().sort((a, b) => a.startMs - b.startMs)) {
        pts.push({ x: ev.startMs, v: ev.start, e: ev.easing });
        pts.push({ x: ev.endMs, v: ev.end, e: HOLD_EASE });
      }
      pts.sort((a, b) => a.x - b.x);
      return new _ValueTrack(pts.map((p) => p.x), pts.map((p) => p.v), pts.map((p) => p.e));
    }
  };
  function lineCache(line) {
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
      textEvents: line.textEvents ? line.textEvents.slice().sort((a, b) => a.startMs - b.startMs) : []
    };
    line._cache = cache;
    return cache;
  }
  function speedTrackOf(line) {
    return lineCache(line).track;
  }
  function speedAt(line, now) {
    return lineCache(line).track.speedAt(now);
  }
  function poseInterpolate(kfs, now, out) {
    if (!kfs.length) {
      out[0] = 0;
      out[1] = 0;
      out[2] = 0;
      return out;
    }
    let lo = 0, hi = kfs.length - 1, idx = -1;
    while (lo <= hi) {
      const mid = lo + hi >> 1;
      if (kfs[mid].timeMs <= now) {
        idx = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    if (idx < 0) idx = 0;
    if (idx >= kfs.length - 1) {
      const a2 = kfs[kfs.length - 1];
      out[0] = a2.moveX;
      out[1] = a2.moveY;
      out[2] = a2.rotate;
      return out;
    }
    const a = kfs[idx], b = kfs[idx + 1];
    const span = Math.max(1, b.timeMs - a.timeMs);
    const t = clamp((now - a.timeMs) / span, 0, 1);
    out[0] = a.moveX + (b.moveX - a.moveX) * t;
    out[1] = a.moveY + (b.moveY - a.moveY) * t;
    out[2] = a.rotate + (b.rotate - a.rotate) * t;
    return out;
  }
  function poseOf(line, now) {
    const c = lineCache(line);
    if (!c.kfs.length) return [line.moveX, line.moveY, line.rotate];
    return poseInterpolate(c.kfs, now, [0, 0, 0]);
  }
  function alphaAt(line, now) {
    const kfs = lineCache(line).kfs;
    if (!kfs.length) return line.alpha;
    if (now <= kfs[0].timeMs) return kfs[0].alpha;
    if (now >= kfs[kfs.length - 1].timeMs) return kfs[kfs.length - 1].alpha;
    let lo = 0, hi = kfs.length - 1, idx = 0;
    while (lo <= hi) {
      const mid = lo + hi >> 1;
      if (kfs[mid].timeMs <= now) {
        idx = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    const a = kfs[idx], b = kfs[Math.min(idx + 1, kfs.length - 1)];
    const t = clamp((now - a.timeMs) / Math.max(1, b.timeMs - a.timeMs), 0, 1);
    return a.alpha + (b.alpha - a.alpha) * t;
  }
  function scaleAt(line, now, out) {
    const kfs = lineCache(line).kfs;
    if (!kfs.length) {
      out[0] = line.scaleX;
      out[1] = line.scaleY;
      return out;
    }
    if (now <= kfs[0].timeMs) {
      out[0] = kfs[0].scaleX;
      out[1] = kfs[0].scaleY;
      return out;
    }
    if (now >= kfs[kfs.length - 1].timeMs) {
      const k = kfs[kfs.length - 1];
      out[0] = k.scaleX;
      out[1] = k.scaleY;
      return out;
    }
    let lo = 0, hi = kfs.length - 1, idx = 0;
    while (lo <= hi) {
      const mid = lo + hi >> 1;
      if (kfs[mid].timeMs <= now) {
        idx = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    const a = kfs[idx], b = kfs[Math.min(idx + 1, kfs.length - 1)];
    const t = clamp((now - a.timeMs) / Math.max(1, b.timeMs - a.timeMs), 0, 1);
    out[0] = a.scaleX + (b.scaleX - a.scaleX) * t;
    out[1] = a.scaleY + (b.scaleY - a.scaleY) * t;
    return out;
  }
  function colorAt(line, now) {
    const evs = lineCache(line).colorEvents;
    if (!evs.length) return null;
    let cur = null;
    for (const e of evs) if (e.startMs <= now && (!cur || e.startMs >= cur.startMs)) cur = e;
    if (!cur) return evs[0].start;
    if (now >= cur.endMs || cur.endMs <= cur.startMs) return cur.end;
    const t = clamp((now - cur.startMs) / (cur.endMs - cur.startMs), 0, 1);
    const r = Math.round((cur.start >> 16 & 255) + t * ((cur.end >> 16 & 255) - (cur.start >> 16 & 255)));
    const g = Math.round((cur.start >> 8 & 255) + t * ((cur.end >> 8 & 255) - (cur.start >> 8 & 255)));
    const b = Math.round((cur.start & 255) + t * ((cur.end & 255) - (cur.start & 255)));
    return clamp(r, 0, 255) << 16 | clamp(g, 0, 255) << 8 | clamp(b, 0, 255);
  }
  function tweenText(x0, y0, t) {
    const x = (x0 || "").replace(/%P%/g, ""), y = (y0 || "").replace(/%P%/g, "");
    if (!x && !y) return "";
    if (!y) return x.substring(0, clamp(Math.round((1 - t) * x.length), 0, x.length));
    if (!x) return y.substring(0, clamp(Math.round(t * y.length), 0, y.length));
    if (y.startsWith(x)) {
      const extra = clamp(Math.floor((y.length - x.length) * t), 0, y.length - x.length);
      return x + y.substring(x.length, x.length + extra);
    }
    if (x.startsWith(y)) {
      const extra = clamp(Math.round((x.length - y.length) * (1 - t)), 0, x.length - y.length);
      return y + x.substring(y.length, y.length + extra);
    }
    return x;
  }
  function textAt(line, now) {
    const evs = lineCache(line).textEvents;
    if (!evs.length) return line.lineText || "";
    let cur = null;
    for (const e of evs) if (e.startMs <= now && (!cur || e.startMs >= cur.startMs)) cur = e;
    if (!cur) return "";
    if (now >= cur.endMs || cur.endMs <= cur.startMs) return cur.end || "";
    return tweenText(cur.start || "", cur.end || "", clamp((now - cur.startMs) / (cur.endMs - cur.startMs), 0, 1));
  }
  function textFxState(enterFx, exitFx, enterMs, exitMs, now, t0, t1, len, totalMs) {
    if (len <= 0) return [0, 0];
    let shown = len, alpha = 1;
    const en = Math.max(0, enterMs || 0), ex = Math.max(0, exitMs || 0);
    if (enterFx && en > 0 && now < t0 + en) {
      const p = clamp((now - t0) / en, 0, 1);
      if (enterFx === 1) alpha = p;
      else shown = Math.floor(len * p);
    }
    const total = t1 > 0 ? t1 : totalMs;
    if (exitFx && ex > 0 && now > total - ex) {
      const p = clamp((now - (total - ex)) / ex, 0, 1);
      if (exitFx === 1) alpha = Math.min(alpha, 1 - p);
      else shown = Math.min(shown, Math.max(0, len - Math.floor(len * p)));
    }
    return [shown, alpha];
  }
  function basePxPerMs(scale, height = 900) {
    return 0.16 * (height / 720) * scale;
  }
  function chartWidthPx(w = 1600, h = 900) {
    return Math.max(1, Math.min(w, h * CHART_ASPECT));
  }
  function noteWidthPx(w = 1600, h = 900) {
    return chartWidthPx(w, h) * NOTE_W_RATIO;
  }
  function noteDistRpe(line, noteMs, now) {
    const tr = speedTrackOf(line);
    return (tr.heightAt(noteMs) - tr.heightAt(now)) * 0.12;
  }
  function ctrlYOf(line, n, now) {
    const t = lineCache(line).ctrlY;
    return t ? t.valueAt(noteDistRpe(line, n.startMs, now) + (n.yOffset || 0)) : 1;
  }
  function ctrlPosOf(line, n, now) {
    const t = lineCache(line).ctrlPos;
    return t ? t.valueAt(noteDistRpe(line, n.startMs, now) + (n.yOffset || 0)) : 1;
  }
  function ctrlSizeOf(line, n, now) {
    const t = lineCache(line).ctrlSize;
    return t ? t.valueAt(noteDistRpe(line, n.startMs, now) + (n.yOffset || 0)) : 1;
  }
  function ctrlAlphaOf(line, n, now) {
    const t = lineCache(line).ctrlAlpha;
    return t ? t.valueAt(noteDistRpe(line, n.startMs, now) + (n.yOffset || 0)) : 1;
  }
  function inclineAt(line, now) {
    const t = lineCache(line).incline;
    return t ? t.valueAt(now) : 0;
  }
  function noteXFactor(line, n, now) {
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
  function noteDistPx(line, n, noteMs, now, timelineScale, height = 900) {
    const tr = speedTrackOf(line);
    let d = (tr.heightAt(now) - tr.heightAt(noteMs)) * basePxPerMs(timelineScale, height) * ((n.speed ?? 1) * ctrlYOf(line, n, now));
    if (n.yOffset) d -= n.yOffset * (n.speed ?? 1) * height / 900;
    return d;
  }
  function noteLocalY(line, n, noteMs, now, timelineScale, height = 900) {
    const d = noteDistPx(line, n, noteMs, now, timelineScale, height);
    return n.above ? d : -d;
  }
  function timeForDistPx(line, n, now, dist, timelineScale, height = 900) {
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
  function normalizeSegments(segs, fallbackBpm) {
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
  function beatsAt(ms, segs) {
    const list = normalizeSegments(segs, 120);
    let beats = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i], e = list[i + 1];
      const t0 = s.startMs, t1 = e ? e.startMs : ms;
      if (ms <= s.startMs) break;
      const end = Math.min(ms, t1);
      beats += (end - t0) * s.bpm / 6e4;
      if (ms <= t1) break;
    }
    return beats;
  }
  var BpmMap = class {
    constructor(items) {
      this.items = items.slice().sort((a, b) => a.startBeat - b.startBeat);
      this.startMs = [0];
      for (let i = 1; i < this.items.length; i++) {
        this.startMs[i] = this.startMs[i - 1] + (this.items[i].startBeat - this.items[i - 1].startBeat) * 6e4 / this.items[i - 1].bpm;
      }
    }
    msAtBeats(beats) {
      let i = 0;
      for (let k = 0; k < this.items.length; k++) if (this.items[k].startBeat <= beats + 1e-9) i = k;
      else break;
      return this.startMs[i] + (beats - this.items[i].startBeat) * 6e4 / this.items[i].bpm;
    }
    beatsAtMs(ms) {
      let i = 0;
      for (let k = 0; k < this.items.length; k++) if (this.startMs[k] <= ms + 1e-9) i = k;
      else break;
      return this.items[i].startBeat + (ms - this.startMs[i]) * this.items[i].bpm / 6e4;
    }
  };
  var NOISE_TRACKS = ["moveXEvents", "moveYEvents", "rotateEvents", "scaleXEvents", "scaleYEvents"];
  var NOISE_ANCHOR_TRACKS = [...NOISE_TRACKS, "scaleEvents"];
  function makeNoiseArea(partial = {}) {
    return Object.assign({
      name: "",
      left: -250,
      bottom: -150,
      right: 250,
      top: 150,
      appearMs: 0,
      disappearMs: Infinity,
      invert: false,
      intervals: [],
      tracks: {},
      layerId: "",
      rectKeys: [],
      visible: true,
      warning: false,
      dirty: false,
      raw: null,
      pgr: false
    }, partial);
  }
  function numOr(v, d) {
    const n = +v;
    return Number.isFinite(n) ? n : d;
  }
  function noisePctX(p) {
    return (p - 0.5) * 2 * 675;
  }
  function noisePctY(p) {
    return (0.5 - p) * 2 * 450;
  }
  function parseFrphiNoise(fr) {
    if (!fr || typeof fr !== "object") return null;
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
        if (!e) continue;
        const s = +e.s, d = +e.e;
        if (!Number.isFinite(s) || !Number.isFinite(d)) continue;
        ivs.push({ startMs: Math.min(s, d), endMs: Math.max(s, d), readyFlash: numOr(e.rf, 0.5) });
      }
    }
    const ap = +fr.appearMs, dp4 = +fr.disappearMs;
    return {
      keys,
      visible: fr.visible !== false,
      warning: !!fr.warning,
      appearMs: Number.isFinite(ap) ? ap : null,
      disappearMs: Number.isFinite(dp4) ? dp4 >= 1e14 ? Infinity : dp4 : null,
      intervals: ivs
    };
  }
  function parseNoiseEventList(arr, atFn) {
    if (!Array.isArray(arr) || !arr.length) return null;
    const out = [];
    for (const e of arr) {
      if (!e) continue;
      const s = atFn(e.startTime), d = atFn(e.endTime);
      if (!Number.isFinite(s) || !Number.isFinite(d)) continue;
      const v0 = +e.start, v1 = e.end === void 0 ? v0 : +e.end;
      if (!Number.isFinite(v0) || !Number.isFinite(v1)) continue;
      const an = e.anchor && typeof e.anchor === "object" ? e.anchor : null;
      out.push({
        startMs: Math.min(s, d),
        endMs: Math.max(s, d),
        start: v0,
        end: v1,
        easing: +(e.easingType ?? 1),
        anchorX: an && Number.isFinite(+an.x) ? +an.x : NaN,
        anchorY: an && Number.isFinite(+an.y) ? +an.y : NaN
      });
    }
    out.sort((a, b) => a.startMs - b.startMs);
    return out.length ? out : null;
  }
  function parseNoiseRpe(o, bpmMap, offsetMs = 0) {
    if (!o || typeof o !== "object") return makeNoiseArea();
    const at = (a) => Array.isArray(a) ? bpmMap.msAtBeats(tripleBeats(a)) + offsetMs : NaN;
    const bl = o.bottomLeft || {}, tr = o.topRight || {};
    let l = numOr(bl.x, -250), b = numOr(bl.y, -150), r = numOr(tr.x, 250), t = numOr(tr.y, 150);
    if (r < l) {
      const x = l;
      l = r;
      r = x;
    }
    if (t < b) {
      const y = b;
      b = t;
      t = y;
    }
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
      if (typeof e.readyFlash === "boolean") rf = e.readyFlash ? 0.5 : 0;
      else if (typeof e.readyFlash === "number" && Number.isFinite(e.readyFlash) && e.readyFlash >= 0) rf = e.readyFlash;
      intervals.push({ startMs: Math.min(s, d), endMs: Math.max(s, d), readyFlash: rf });
    }
    intervals.sort((a, b2) => a.startMs - b2.startMs);
    const tracks = {};
    for (const tk of NOISE_TRACKS) {
      const evs = parseNoiseEventList(o[tk], at);
      if (evs) tracks[tk] = evs;
    }
    const fr = parseFrphiNoise(o._frphi);
    return makeNoiseArea({
      name: String(o.Name ?? ""),
      left: l,
      bottom: b,
      right: r,
      top: t,
      appearMs: fr && fr.appearMs !== null ? fr.appearMs : appear,
      disappearMs: fr && fr.disappearMs !== null ? fr.disappearMs : disappear,
      invert: !!o.isInvert,
      intervals: fr && fr.intervals ? fr.intervals : intervals,
      tracks,
      layerId: String(o.layerId ?? ""),
      rectKeys: fr ? fr.keys : [],
      visible: fr ? fr.visible : true,
      warning: fr ? fr.warning : false,
      dirty: !!fr,
      raw: o,
      pgr: false
    });
  }
  function parseNoisePgr(o) {
    if (!o || typeof o !== "object") return makeNoiseArea();
    const pct = (k, key, d) => {
      const q = o[k] && typeof o[k] === "object" ? o[k][key] : void 0;
      return Number.isFinite(+q) ? +q : d;
    };
    let l = noisePctX(pct("bottomLeftPercentage", "x", 0.5)), r = noisePctX(pct("topRightPercentage", "x", 0.5));
    let t = noisePctY(pct("bottomLeftPercentage", "y", 0.5)), b = noisePctY(pct("topRightPercentage", "y", 0.5));
    if (r < l) {
      const x = l;
      l = r;
      r = x;
    }
    if (t < b) {
      const y = b;
      b = t;
      t = y;
    }
    const sec = (key) => {
      const v = +o[key];
      return Number.isFinite(v) ? v * 1e3 : NaN;
    };
    const appearS = sec("appearTime"), disappearS = sec("disappearTime"), enableS = sec("enableTime"), disableS = sec("disableTime");
    const appear = Number.isFinite(appearS) ? appearS : Number.isFinite(enableS) ? enableS : 0;
    let disappear = Number.isFinite(disappearS) ? disappearS : Number.isFinite(disableS) ? disableS : Infinity;
    if (disappear < appear) disappear = appear;
    const a0 = Number.isFinite(enableS) ? enableS : appear;
    const a1 = Number.isFinite(disableS) ? disableS : disappear;
    const intervals = [{ startMs: Math.min(a0, a1), endMs: Math.max(a0, a1), readyFlash: 0 }];
    const tracks = {};
    if (Array.isArray(o.moveEvents) && o.moveEvents.length) {
      const xs = [], ys = [];
      let pt = 0, px = 0, py = 0;
      for (const e of o.moveEvents) {
        if (!e) continue;
        const tt = +e.time;
        if (!Number.isFinite(tt)) continue;
        const tms = tt * 1e3;
        const ep = e.endPosition || {};
        const vx = noisePctX(numOr(ep.x, 0)), vy = noisePctY(numOr(ep.y, 0));
        const end = Math.max(pt, tms);
        xs.push({ startMs: pt, endMs: end, start: px, end: vx, easing: +(e.easeTypeX ?? 1), anchorX: NaN, anchorY: NaN });
        ys.push({ startMs: pt, endMs: end, start: py, end: vy, easing: +(e.easeTypeY ?? 1), anchorX: NaN, anchorY: NaN });
        pt = end;
        px = vx;
        py = vy;
      }
      if (xs.length) {
        tracks.moveXEvents = xs;
        tracks.moveYEvents = ys;
      }
    }
    if (Array.isArray(o.rotateEvents) && o.rotateEvents.length) {
      const evs = [];
      let pt = 0, pv = 0;
      for (const e of o.rotateEvents) {
        if (!e) continue;
        const tt = +e.time;
        if (!Number.isFinite(tt)) continue;
        const tms = tt * 1e3;
        const v = numOr(e.rotation, 0);
        const an = e.anchor || {};
        evs.push({ startMs: pt, endMs: Math.max(pt, tms), start: pv, end: v, easing: +(e.easeType ?? 1), anchorX: Number.isFinite(+an.x) ? +an.x : NaN, anchorY: Number.isFinite(+an.y) ? +an.y : NaN });
        pt = Math.max(pt, tms);
        pv = v;
      }
      if (evs.length) tracks.rotateEvents = evs;
    }
    if (Array.isArray(o.scaleEvents) && o.scaleEvents.length) {
      const xs = [], ys = [];
      let pt = 0, px = 1, py = 1;
      for (const e of o.scaleEvents) {
        if (!e) continue;
        const tt = +e.time;
        if (!Number.isFinite(tt)) continue;
        const tms = tt * 1e3;
        const sc = e.scale || {};
        const vx = numOr(sc.x, 1), vy = numOr(sc.y, 1);
        const an = e.anchor || {};
        const end = Math.max(pt, tms);
        const ax = Number.isFinite(+an.x) ? +an.x : NaN, ay = Number.isFinite(+an.y) ? +an.y : NaN;
        xs.push({ startMs: pt, endMs: end, start: px, end: vx, easing: +(e.easeTypeX ?? 1), anchorX: ax, anchorY: ay });
        ys.push({ startMs: pt, endMs: end, start: py, end: vy, easing: +(e.easeTypeY ?? 1), anchorX: ax, anchorY: ay });
        pt = end;
        px = vx;
        py = vy;
      }
      if (xs.length) {
        tracks.scaleXEvents = xs;
        tracks.scaleYEvents = ys;
      }
    }
    const fr = parseFrphiNoise(o._frphi);
    return makeNoiseArea({
      name: String(o.Name ?? ""),
      left: l,
      bottom: b,
      right: r,
      top: t,
      appearMs: fr && fr.appearMs !== null ? fr.appearMs : appear,
      disappearMs: fr && fr.disappearMs !== null ? fr.disappearMs : disappear,
      invert: !!o.isSubtract,
      intervals: fr && fr.intervals ? fr.intervals : intervals,
      tracks,
      rectKeys: fr ? fr.keys : [],
      visible: fr ? fr.visible : true,
      warning: fr ? fr.warning : false,
      dirty: !!fr,
      raw: o,
      pgr: true
    });
  }
  function parseNoiseAuto(o, bpmMap, offsetMs = 0) {
    if (o && (o.bottomLeftPercentage !== void 0 || o.topRightPercentage !== void 0)) return parseNoisePgr(o);
    return parseNoiseRpe(o, bpmMap, offsetMs);
  }
  function noiseTrackValue(a, track, now, fallback) {
    const list = a.tracks && a.tracks[track];
    if (!list || !list.length) return fallback;
    let lo = 0, hi = list.length - 1, hit = -1;
    while (lo <= hi) {
      const m = lo + hi >> 1;
      if (list[m].startMs <= now) {
        hit = m;
        lo = m + 1;
      } else hi = m - 1;
    }
    if (hit < 0) return fallback;
    const e = list[hit];
    if (e.endMs <= e.startMs) return e.end;
    const p = clamp((now - e.startMs) / (e.endMs - e.startMs), 0, 1);
    return e.start + (e.end - e.start) * p;
  }
  function noiseRectAt(a, now) {
    const ks = a.rectKeys;
    if (ks && ks.length) {
      if (now <= ks[0].timeMs) {
        const k = ks[0];
        return [k.left, k.bottom, k.right, k.top];
      }
      const last = ks[ks.length - 1];
      if (now >= last.timeMs) return [last.left, last.bottom, last.right, last.top];
      let lo = 0, hi = ks.length - 1;
      while (lo + 1 < hi) {
        const m = lo + hi >> 1;
        if (ks[m].timeMs <= now) lo = m;
        else hi = m;
      }
      const k0 = ks[lo], k1 = ks[hi];
      const p = clamp((now - k0.timeMs) / Math.max(1, k1.timeMs - k0.timeMs), 0, 1);
      return [lerp(k0.left, k1.left, p), lerp(k0.bottom, k1.bottom, p), lerp(k0.right, k1.right, p), lerp(k0.top, k1.top, p)];
    }
    return [a.left ?? -250, a.bottom ?? -150, a.right ?? 250, a.top ?? 150];
  }
  function noiseAlive(a, now) {
    return a.visible !== false && now >= (a.appearMs ?? 0) && now < (a.disappearMs ?? Infinity);
  }
  function noiseActive(a, now) {
    if (!(now >= (a.appearMs ?? 0) && now < (a.disappearMs ?? Infinity))) return false;
    const ivs = a.intervals || [];
    if (!ivs.length) return true;
    for (const iv of ivs) {
      if (now >= iv.startMs && now < iv.endMs) return true;
      if (iv.startMs === iv.endMs && now >= iv.startMs && now < iv.startMs + 1) return true;
    }
    return false;
  }
  function noiseIntensity(a, now) {
    if (noiseActive(a, now)) return 1;
    for (const iv of a.intervals || []) {
      const rf = (iv.readyFlash ?? 0) * 1e3;
      if (rf <= 0) continue;
      const t0 = iv.startMs - rf;
      if (now >= t0 && now < iv.startMs) {
        const p = clamp((now - t0) / rf, 0, 1);
        return (1 + Math.cos(p * Math.PI * 6)) / 2 * 0.6;
      }
    }
    return 0;
  }
  function noiseSample(a, now, W4 = 1600, H4 = 900) {
    if (!noiseAlive(a, now)) return null;
    const cw = chartWidthPx(W4, H4), ch = Math.min(H4, W4 / CHART_ASPECT) * (900 / 900);
    const chH = cw * 9 / 16;
    const [l, b, r, t] = noiseRectAt(a, now);
    const cxW = (l + r) / 2, cyW = (b + t) / 2;
    const mx = noiseTrackValue(a, "moveXEvents", now, cxW) - cxW;
    const my = noiseTrackValue(a, "moveYEvents", now, cyW) - cyW;
    const rot = noiseTrackValue(a, "rotateEvents", now, 0);
    const scx = noiseTrackValue(a, "scaleXEvents", now, 1);
    const scy = noiseTrackValue(a, "scaleYEvents", now, 1);
    const rad = rot * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const sx = (wx) => W4 / 2 + wx * (cw / 1350);
    const sy = (wy) => H4 / 2 - wy * (chH / 900);
    const dx = [l - cxW, r - cxW, r - cxW, l - cxW], dy = [t - cyW, t - cyW, b - cyW, b - cyW];
    const xs = new Array(4), ys = new Array(4);
    for (let i = 0; i < 4; i++) {
      const lx = dx[i] * scx, ly = dy[i] * scy;
      const wx = lx * cos - ly * sin + cxW + mx, wy = lx * sin + ly * cos + cyW + my;
      xs[i] = sx(wx);
      ys[i] = sy(wy);
    }
    return { active: noiseActive(a, now), intensity: noiseIntensity(a, now), warning: !!a.warning, xs, ys, cx: sx(cxW + mx), cy: sy(cyW + my), l, b, r, t };
  }
  function noiseSampleContains(s, px, py) {
    if (!s) return false;
    let pos = false, neg = false;
    for (let i = 0; i < 4; i++) {
      const j = i + 1 & 3;
      const cross = (s.xs[j] - s.xs[i]) * (py - s.ys[i]) - (s.ys[j] - s.ys[i]) * (px - s.xs[i]);
      if (cross > 0) pos = true;
      else if (cross < 0) neg = true;
      if (pos && neg) return false;
    }
    return true;
  }
  var NoiseTimeIndex = class {
    constructor() {
      this.sorted = [];
      this.idxOf = [];
      this.maxEnd = [];
      this._stamp = null;
      this.lastBuildRebuilt = false;
    }
    invalidate() {
      this._stamp = null;
    }
    build(list) {
      this.lastBuildRebuilt = false;
      const n = list ? list.length : 0;
      if (!n) {
        this.sorted = [];
        this.idxOf = [];
        this.maxEnd = [];
        this._stamp = null;
        return;
      }
      if (this._stamp && this._stamp.n === n && this._stamp.first === list[0] && this._stamp.last === list[n - 1]) return;
      const order = new Array(n);
      for (let i = 0; i < n; i++) order[i] = i;
      order.sort((a, b) => (list[a] && list[a].appearMs || 0) - (list[b] && list[b].appearMs || 0));
      const sorted = new Array(n), ids = new Array(n), me = new Array(n);
      let run = -Infinity;
      for (let k = 0; k < n; k++) {
        const i = order[k], a = list[i];
        sorted[k] = a;
        ids[k] = i;
        const dis = a && Number.isFinite(a.disappearMs) ? a.disappearMs : Infinity;
        if (dis > run) run = dis;
        me[k] = run;
      }
      this.sorted = sorted;
      this.idxOf = ids;
      this.maxEnd = me;
      this._stamp = { n, first: list[0], last: list[n - 1] };
      this.lastBuildRebuilt = true;
    }
    /** 返回 [t] 时刻可能存活（appearMs <= t < disappearMs）的区域下标数组 */
    query(now) {
      const n = this.sorted.length;
      const out = [];
      if (!n) return out;
      const me = this.maxEnd;
      let lo = 0, hi = n;
      while (lo < hi) {
        const mid = lo + hi >> 1;
        if (me[mid] <= now) lo = mid + 1;
        else hi = mid;
      }
      for (let k = lo; k < n; k++) {
        const a = this.sorted[k];
        if ((a && a.appearMs || 0) > now) break;
        if (now < (a && Number.isFinite(a.disappearMs) ? a.disappearMs : Infinity)) out.push(this.idxOf[k]);
      }
      return out;
    }
  };
  function noiseJammedAt(areas, px, py, now, W4 = 1600, H4 = 900) {
    for (let i = areas.length - 1; i >= 0; i--) {
      const a = areas[i];
      if (!a || a.visible === false || a.warning) continue;
      if (!noiseAlive(a, now) || !noiseActive(a, now)) continue;
      const s = noiseSample(a, now, W4, H4);
      if (s && noiseSampleContains(s, px, py)) return a;
    }
    return null;
  }
  function ensureNoiseAnchors(o) {
    for (const tk of NOISE_ANCHOR_TRACKS) {
      const arr = o[tk];
      if (!Array.isArray(arr)) continue;
      for (const e of arr) {
        if (!e || typeof e !== "object") continue;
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
  function tripleBeats(a) {
    if (!Array.isArray(a)) return 0;
    return (+a[0] || 0) + (+a[1] || 0) / (+a[2] || 1);
  }
  function parseRgbAny(v) {
    if (v === null || v === void 0) return -1;
    if (Array.isArray(v)) return (clamp(+v[0] || 0, 0, 255) << 16 | clamp(+v[1] || 0, 0, 255) << 8 | clamp(+v[2] || 0, 0, 255)) >>> 0;
    if (typeof v === "string") {
      const m = v.match(/(\d+)\D+(\d+)\D+(\d+)/);
      if (m) return (clamp(+m[1], 0, 255) << 16 | clamp(+m[2], 0, 255) << 8 | clamp(+m[3], 0, 255)) >>> 0;
    }
    return -1;
  }
  function animTrack(events, day, bpmMap) {
    if (!events || !events.length) return { at: () => day, times: [] };
    const evs = events.filter(Boolean).map((e) => ({
      t0: bpmMap.msAtBeats(tripleBeats(e.startTime)),
      t1: bpmMap.msAtBeats(tripleBeats(e.endTime)),
      v0: +(e.start ?? e.value ?? day),
      v1: +(e.end ?? e.start ?? day),
      ease: +(e.easingType ?? 0)
    })).sort((a, b) => a.t0 - b.t0);
    const times = [];
    for (const e of evs) {
      times.push(e.t0);
      if (Number.isFinite(e.t1)) times.push(e.t1);
    }
    return {
      times,
      at(t) {
        let cur = null;
        for (const e of evs) {
          if (e.t0 <= t + 1e-6) cur = e;
          else break;
        }
        if (!cur) return evs[0].v0;
        if (t >= cur.t1 || cur.t1 <= cur.t0) return cur.v1;
        const p = clamp((t - cur.t0) / (cur.t1 - cur.t0), 0, 1);
        return cur.v0 + (cur.v1 - cur.v0) * ease(cur.ease, p);
      }
    };
  }
  function animTrackLayers(layerEvents, day, bpmMap) {
    const layers = (layerEvents || []).filter((a) => Array.isArray(a) && a.length).map((a) => animTrack(a, day, bpmMap));
    if (!layers.length) return { at: () => day, times: [] };
    if (layers.length === 1) return layers[0];
    const times = [];
    for (const tr of layers) for (const t of tr.times) times.push(t);
    return { times, at(t) {
      let s = 0;
      for (const tr of layers) s += tr.at(t);
      return s;
    } };
  }
  function parseCtrlArr(arr, key) {
    if (!Array.isArray(arr)) return [];
    return arr.filter(Boolean).map((o) => ({ easing: +(o.easing ?? 0), x: +(o.x ?? 0), value: +(o[key] ?? o.value ?? 1) }));
  }
  var H_CANDIDATES = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96];
  var V_CANDIDATES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64];
  var MAX_HLINES = 96;
  function nearInt(v) {
    return Math.abs(v - Math.round(v)) < 1e-4;
  }
  function gcdInt(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a || 1;
  }
  function inferHLines(beats, denoms = []) {
    if (!beats || !beats.length) return 4;
    let lcm = 1;
    for (const d of denoms) {
      if (!(d > 0)) continue;
      lcm = lcm / gcdInt(lcm, d) * d;
      if (lcm > MAX_HLINES) break;
    }
    if (lcm >= 1 && lcm <= MAX_HLINES && beats.every((b) => nearInt(b * lcm))) return lcm;
    for (const h of H_CANDIDATES) {
      if (h > MAX_HLINES) break;
      if (beats.every((b) => nearInt(b * h))) return h;
    }
    return MAX_HLINES;
  }
  function inferVLines(pos) {
    if (!pos || !pos.length) return 8;
    for (const v of V_CANDIDATES) if (pos.every((p) => nearInt((p + 1) * v / 2))) return v;
    return 16;
  }
  function inferGridFromRpe(notes) {
    const beats = [], denoms = [], pos = [];
    for (const n of notes) {
      beats.push(n._beat ?? 0);
      denoms.push(n._denom || 1);
      pos.push(n.posX);
    }
    return { hLines: inferHLines(beats, denoms), vLines: inferVLines(pos) };
  }
  function parseRpe(obj, extra = {}) {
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
      const times = /* @__PURE__ */ new Set([0]);
      for (const tr of [ax, ay, ar, asp, aal, asx, asy]) for (const t of tr.times) if (Number.isFinite(t)) times.add(Math.round(t));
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
          scaleX: asx.at(t),
          scaleY: asy.at(t)
        };
        if (!Number.isFinite(k.speed)) k.speed = 1;
        if (prev && Math.abs(prev.moveX - k.moveX) < 1e-5 && Math.abs(prev.moveY - k.moveY) < 1e-5 && Math.abs(prev.rotate - k.rotate) < 1e-5 && Math.abs(prev.speed - k.speed) < 1e-5 && Math.abs(prev.alpha - k.alpha) < 1e-5 && Math.abs(prev.scaleX - k.scaleX) < 1e-5 && Math.abs(prev.scaleY - k.scaleY) < 1e-5) continue;
        kfs.push(k);
        prev = k;
      }
      const texture = jl.Texture && jl.Texture !== "line.png" ? String(jl.Texture).replace(/\\/g, "/").split("/").pop() : "";
      const textEvents = [];
      if (Array.isArray(ext.textEvents)) {
        for (const e of ext.textEvents) {
          if (!e) continue;
          textEvents.push({ startMs: Math.round(bpmMap.msAtBeats(tripleBeats(e.startTime)) + offsetMs), endMs: Math.round(bpmMap.msAtBeats(tripleBeats(e.endTime)) + offsetMs), start: String(e.start ?? ""), end: String(e.end ?? e.start ?? ""), easingType: +(e.easingType ?? 0), font: e.font ? String(e.font) : "", linkGroup: +(e.linkgroup ?? 0) });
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
        name: jl.Name || (texture ? "" : "line"),
        texture,
        posPct,
        moveX: 0,
        moveY: 0,
        rotate: 0,
        speed: 1,
        alpha: 1,
        keyframes: kfs,
        fatherId: jl.father ?? -1,
        rotWithFather: !!jl.rotateWithFather,
        scaleX: 1,
        scaleY: 1,
        zOrder: +(jl.zOrder ?? 0),
        cover: +(jl.isCover ?? 0) === 1,
        textEvents,
        colorEvents,
        lineText: "",
        textEnterFx: +(ext.textEnterFx ?? 0),
        textExitFx: +(ext.textExitFx ?? 0),
        textEnterMs: +(ext.textEnterMs ?? 300),
        textExitMs: +(ext.textExitMs ?? 300),
        ctrlY: parseCtrlArr(jl.yControl, "y"),
        ctrlPos: parseCtrlArr(jl.posControl, "pos"),
        ctrlSize: parseCtrlArr(jl.sizeControl, "size"),
        ctrlAlpha: parseCtrlArr(jl.alphaControl, "alpha"),
        incline
      });
      if (!kfs.length) {
        line.moveX = 0;
        line.moveY = 0;
        line.rotate = 0;
        line.speed = clamp(asp.at(0), -1e6, 1e6) || 1;
        line.alpha = clamp(aal.at(0) / 255, -1, 1);
        line.scaleX = asx.at(0);
        line.scaleY = asy.at(0);
      } else {
        line.moveX = kfs[0].moveX;
        line.moveY = kfs[0].moveY;
        line.rotate = kfs[0].rotate;
        line.speed = kfs[0].speed;
        line.alpha = kfs[0].alpha;
        line.scaleX = kfs[0].scaleX;
        line.scaleY = kfs[0].scaleY;
      }
      lines.push(line);
      for (const jn of jl.notes || []) {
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
          alpha: clamp(+(jn.alpha ?? 255) / 255, 0, 1),
          size: +(jn.size ?? 1),
          visibleTime: +(jn.visibleTime ?? 999999),
          judgeArea: +(jn.judgeArea ?? 1),
          tint: tint >= 0 ? tint : -1,
          tintHit: tintHit >= 0 ? tintHit : -1,
          hitsound: jn.hitsound ? String(jn.hitsound) : ""
        });
        Object.defineProperty(note, "_beat", { value: sB, enumerable: false, writable: true });
        Object.defineProperty(note, "_denom", { value: Array.isArray(jn.startTime) ? jn.startTime[2] || 1 : 1, enumerable: false, writable: true });
        notes.push(note);
      }
    }
    for (let i = 0; i < lines.length; i++) {
      const jl = jll[i] || {};
      const f = jl.father ?? -1;
      if (f >= 0 && f < lineIdByIndex.length && f !== i) lines[i].fatherId = lineIdByIndex[f];
      else lines[i].fatherId = -1;
    }
    const grid = inferGridFromRpe(notes);
    const hLines = extra.hLines || grid.hLines;
    const vLines = extra.vLines || grid.vLines;
    const noiseRaw = Array.isArray(obj.blockAreaList) ? obj.blockAreaList : [];
    const noiseAreas = noiseRaw.map((n) => parseNoiseAuto(n, bpmMap, offsetMs));
    return {
      lines,
      notes,
      bpm,
      bpmOffsetMs: offsetMs,
      bpmSegments: items.length > 1 ? segs.map((s) => ({ startMs: s.startMs - offsetMs, bpm: s.bpm })) : [],
      hLines,
      vLines,
      format: "rpe",
      meta: {
        name: String(meta.name ?? ""),
        composer: String(meta.composer ?? ""),
        charter: String(meta.charter ?? ""),
        level: String(meta.level ?? ""),
        delayMs: 0,
        linePosPct: lines[0]?.posPct ?? 60,
        ...extra.metaOverride
      },
      noiseAreas,
      videos: extra.videos || [],
      extraEffects: extra.extraEffects || "",
      extraAssets: extra.extraAssets || {},
      warnings: extra.warnings || []
    };
  }
  var PGR_SPEED_SCALE = 4.5;
  var PGR_HOLD_GAP_MS = 1;
  function pgrSegPts(segs) {
    if (!segs.length) return [];
    const pts = [[segs[0].t0, segs[0].v0]];
    for (const s of segs) {
      const last = pts[pts.length - 1];
      if (Math.abs(last[0] - s.t0) < 1e-9) {
        if (Math.abs(last[1] - s.v0) > 1e-9) pts.push([s.t0, s.v0]);
      } else pts.push([s.t0, s.v0]);
      const cur = pts[pts.length - 1];
      if (Math.abs(cur[0] - s.t1) < 1e-9) pts[pts.length - 1] = [s.t1, s.v1];
      else pts.push([s.t1, s.v1]);
    }
    return pts;
  }
  function pgrStepPts(segs) {
    const pts = [];
    for (const s of segs) {
      pts.push([s.t0, s.v0]);
      pts.push([s.t1, s.v0]);
    }
    return pts;
  }
  function pgrEval(pts, t) {
    if (!pts.length) return 0;
    if (t < pts[0][0]) return pts[0][1];
    const last = pts[pts.length - 1];
    if (t >= last[0]) return last[1];
    let lo = 0, hi = pts.length - 1;
    while (lo + 1 < hi) {
      const m = lo + hi >> 1;
      if (pts[m][0] <= t) lo = m;
      else hi = m;
    }
    const a = pts[lo], b = pts[hi];
    const span = b[0] - a[0];
    if (span <= 1e-9) return b[1];
    return a[1] + (b[1] - a[1]) * ((t - a[0]) / span);
  }
  function pgrSameAt(pts, t) {
    let found = false, first = 0;
    for (const p of pts) {
      if (Math.abs(p[0] - t) > 1e-9) continue;
      if (!found) {
        first = p[1];
        found = true;
      } else if (Math.abs(p[1] - first) > 1e-9) return false;
    }
    return true;
  }
  function pgrEvalJustBefore(pts, t) {
    if (!pts.length) return 0;
    const tl = t - PGR_HOLD_GAP_MS / 1e3;
    if (tl <= pts[0][0]) return pts[0][1];
    let lo = -1;
    for (let k = 0; k < pts.length; k++) {
      if (pts[k][0] < t - 1e-9) lo = k;
      else break;
    }
    if (lo < 0) return pts[0][1];
    if (lo + 1 >= pts.length) return pts[lo][1];
    const a = pts[lo], b = pts[lo + 1];
    const span = b[0] - a[0];
    if (span <= 1e-9) return a[1];
    return a[1] + (b[1] - a[1]) * clamp((tl - a[0]) / span, 0, 1);
  }
  function parsePgr(obj, extra = {}) {
    const jll = Array.isArray(obj.judgeLineList) ? obj.judgeLineList : [];
    if (!jll.length) throw new Error("\u8C31\u9762\u91CC\u6CA1\u6709\u5224\u5B9A\u7EBF");
    const formatVersion = +(obj.formatVersion ?? obj.formatversion ?? 3);
    const offsetSec = Number.isFinite(+obj.offset) ? +obj.offset : 0;
    const warnings = [];
    if (formatVersion !== 1 && formatVersion !== 3) warnings.push(`\u5B98\u8C31 formatVersion = ${formatVersion}\uFF08\u53EA\u8BA4 1 / 3\uFF09\uFF0C\u6309 3 \u89E3\u6790`);
    let maxNoteSec = 0;
    for (const line of jll) {
      if (!line) continue;
      let bpm = +line.bpm;
      if (!Number.isFinite(bpm) || bpm <= 0) bpm = 120;
      const u = 60 / 32 / bpm;
      for (const key of ["notesAbove", "notesBelow"]) for (const o of line[key] || []) {
        if (!o) continue;
        const t = +o.time;
        if (Number.isFinite(t) && t * u > maxNoteSec) maxNoteSec = t * u;
      }
    }
    const chartEndSec = maxNoteSec > 0 ? maxNoteSec + 1 : Infinity;
    const lines = [], notes = [];
    const beatsForGrid = [], denomsForGrid = [], posForGrid = [];
    const lineBpms = [];
    let nextId = 0, totalNotes = 0;
    for (let li = 0; li < jll.length; li++) {
      const line = jll[li];
      if (!line) continue;
      let bpm = +line.bpm;
      if (!Number.isFinite(bpm) || bpm <= 0) bpm = 120;
      lineBpms.push(bpm);
      const unit = 60 / 32 / bpm;
      const plainSegs = (key) => {
        const arr = line[key];
        if (!Array.isArray(arr)) return [];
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
        const raw = plainSegs("judgeLineMoveEvents");
        moveX = raw.map((s) => ({ ...s, v0: Math.floor(s.v0 / 1e3) / 440 - 1, v1: Math.floor(s.v1 / 1e3) / 440 - 1 }));
        moveY = raw.map((s) => ({ ...s, v0: (s.v0 - Math.floor(s.v0 / 1e3) * 1e3) / 260 - 1, v1: (s.v1 - Math.floor(s.v1 / 1e3) * 1e3) / 260 - 1 }));
      } else {
        const arr = Array.isArray(line.judgeLineMoveEvents) ? line.judgeLineMoveEvents : [];
        const mx = [], my = [];
        for (const o of arr) {
          if (!o) continue;
          const st = Number.isFinite(+o.startTime) ? +o.startTime : 0;
          const et = Number.isFinite(+o.endTime) ? +o.endTime : st;
          if (et < st) continue;
          const t0 = (st < 0 ? 0 : st) * unit;
          if (t0 >= chartEndSec) continue;
          const t1 = Math.min(et * unit, chartEndSec);
          const x0 = Number.isFinite(+o.start) ? +o.start : 0, x1 = Number.isFinite(+o.end) ? +o.end : x0;
          const y02 = Number.isFinite(+o.start2) ? +o.start2 : 0, y1 = Number.isFinite(+o.end2) ? +o.end2 : y02;
          mx.push({ t0, t1, v0: x0 * 2 - 1, v1: x1 * 2 - 1 });
          my.push({ t0, t1, v0: y02 * 2 - 1, v1: y1 * 2 - 1 });
        }
        mx.sort((a, b) => a.t0 - b.t0);
        my.sort((a, b) => a.t0 - b.t0);
        moveX = mx;
        moveY = my;
      }
      const rotate = plainSegs("judgeLineRotateEvents");
      const alpha = plainSegs("judgeLineDisappearEvents");
      const speedEv = [];
      if (Array.isArray(line.speedEvents)) for (const o of line.speedEvents) {
        if (!o) continue;
        const st = Number.isFinite(+o.startTime) ? +o.startTime : 0;
        const et = Number.isFinite(+o.endTime) ? +o.endTime : st;
        if (et < st) continue;
        const t0 = (st < 0 ? 0 : st) * unit;
        if (t0 >= chartEndSec) continue;
        let v = +o.value;
        if (!Number.isFinite(v)) v = 1;
        v = clamp(v * PGR_SPEED_SCALE, -1e6, 1e6);
        speedEv.push({ t0, t1: Math.min(et * unit, chartEndSec), v0: v, v1: v });
      }
      speedEv.sort((a, b) => a.t0 - b.t0);
      if (speedEv.length && speedEv[0].t0 > 1e-9) {
        const f = speedEv[0];
        speedEv[0] = { t0: 0, t1: f.t1, v0: f.v0, v1: f.v1 };
      }
      const xPts = pgrSegPts(moveX), yPts = pgrSegPts(moveY), rPts = pgrSegPts(rotate);
      let aMax = 1;
      for (const s of alpha) aMax = Math.max(aMax, Math.abs(s.v0), Math.abs(s.v1));
      const aDiv = aMax > 1.5 ? 255 : 1;
      const aPts = pgrSegPts(alpha).map((p) => [p[0], p[1] / aDiv]);
      const sPts = pgrStepPts(speedEv);
      const y0 = pgrEval(yPts, 0);
      const xAt = (t) => clamp(pgrEval(xPts, t), -4, 4);
      const yAt = (t) => clamp(y0 - pgrEval(yPts, t), -4, 4);
      const rAt = (t) => pgrEval(rPts, t);
      const aAt = (t) => aPts.length ? clamp(pgrEval(aPts, t), 0, 1) : 1;
      const sAt = (t) => sPts.length ? clamp(pgrEval(sPts, t), -1e6, 1e6) : PGR_SPEED_SCALE;
      const pct = clamp(Math.round(50 - y0 * 50), -2e3, 2e3);
      const times = /* @__PURE__ */ new Set([0]);
      for (const pts of [xPts, yPts, rPts, aPts, sPts]) for (const p of pts) if (p[0] >= 0) times.add(Math.round(p[0] * 1e7) / 1e7);
      const distinct = Array.from(times).sort((a, b) => a - b).filter((t, i, arr) => i === 0 || t - arr[i - 1] > 1e-7);
      const idxs = distinct.length <= 3e3 ? distinct.map((_, i) => i) : Array.from({ length: 3e3 }, (_, k) => Math.round(k * (distinct.length - 1) / 2999)).filter((v, i, a) => i === 0 || v !== a[i - 1]);
      const kfs = [];
      let lastT = -1;
      for (const i of idxs) {
        const t = distinct[i];
        if (t < 0) continue;
        const tl = Math.max(0, t - PGR_HOLD_GAP_MS / 1e3);
        if (i !== idxs[0] && tl > lastT + 1e-9 && tl < t - 1e-9) {
          const jx = !pgrSameAt(xPts, t), jy = !pgrSameAt(yPts, t), jr = !pgrSameAt(rPts, t), ja = aPts.length > 0 && !pgrSameAt(aPts, t), js = sPts.length > 0 && !pgrSameAt(sPts, t);
          if (jx || jy || jr || ja || js) {
            kfs.push({
              timeMs: Math.round((tl + offsetSec) * 1e3),
              moveX: clamp(pgrEvalJustBefore(xPts, t), -4, 4),
              moveY: clamp(y0 - pgrEvalJustBefore(yPts, t), -4, 4),
              rotate: pgrEvalJustBefore(rPts, t),
              speed: sPts.length ? clamp(pgrEvalJustBefore(sPts, t), -1e6, 1e6) : PGR_SPEED_SCALE,
              alpha: aPts.length ? clamp(pgrEvalJustBefore(aPts, t), 0, 1) : 1,
              scaleX: 1,
              scaleY: 1
            });
            lastT = tl;
          }
        }
        kfs.push({ timeMs: Math.round((t + offsetSec) * 1e3), moveX: xAt(t), moveY: yAt(t), rotate: rAt(t), speed: sAt(t), alpha: aAt(t), scaleX: 1, scaleY: 1 });
        lastT = t;
      }
      const kf2 = [];
      for (const k of kfs) {
        const p = kf2[kf2.length - 1];
        if (p && p.timeMs === k.timeMs && Math.abs(p.moveX - k.moveX) < 1e-6 && Math.abs(p.moveY - k.moveY) < 1e-6 && Math.abs(p.rotate - k.rotate) < 1e-6 && Math.abs(p.speed - k.speed) < 1e-6 && Math.abs(p.alpha - k.alpha) < 1e-6) continue;
        kf2.push(k);
      }
      const id = nextId++;
      const lineObj = makeLine(id, {
        name: `\u7EBF${li + 1}`,
        texture: "",
        posPct: pct,
        moveX: xAt(0),
        moveY: yAt(0),
        rotate: rAt(0),
        speed: sAt(0),
        alpha: aAt(0),
        keyframes: kf2.length ? kf2 : [],
        zOrder: 0,
        cover: false
      });
      lines.push(lineObj);
      for (const [above, key] of [[true, "notesAbove"], [false, "notesBelow"]]) {
        for (const o of line[key] || []) {
          if (!o) continue;
          const kind = +(o.type ?? 1);
          if (kind < 1 || kind > 4) continue;
          const t = +o.time;
          if (!Number.isFinite(t)) continue;
          const type = kind === 2 ? 4 : kind === 3 ? 2 : kind === 4 ? 3 : 1;
          const hold = Number.isFinite(+o.holdTime) ? +o.holdTime : 0;
          const startSec = t * unit, endSec = type === 2 ? startSec + hold * unit : startSec;
          const posX = clamp((Number.isFinite(+o.positionX) ? +o.positionX : 0) * 0.1125, -1, 1);
          let ns = +o.speed;
          if (Number.isNaN(ns)) ns = 1;
          if (!Number.isFinite(ns)) ns = 50;
          if (type === 2) ns = 1;
          ns = clamp(ns, 0, 1e6);
          const startMs = Math.max(0, Math.round((startSec + offsetSec) * 1e3));
          const endMs = Math.max(startMs, Math.round((endSec + offsetSec) * 1e3));
          const note = makeNote(type, startMs, endMs, posX, passOfType(type), id, above, { speed: ns });
          Object.defineProperty(note, "_beat", { value: t, enumerable: false, writable: true });
          Object.defineProperty(note, "_denom", { value: 32, enumerable: false, writable: true });
          notes.push(note);
          totalNotes++;
          beatsForGrid.push(t);
          denomsForGrid.push(32);
          posForGrid.push(posX);
        }
      }
    }
    if (!totalNotes) throw new Error("\u8C31\u9762\u91CC\u6CA1\u6709\u97F3\u7B26");
    const distinctBpm = Array.from(new Set(lineBpms.filter((b) => b > 0))).sort((a, b) => a - b);
    const bpm0 = distinctBpm[0] || 120;
    if (distinctBpm.length > 1) warnings.push(`\u5B98\u8C31\u6BCF\u6761\u5224\u5B9A\u7EBF\u5404\u6709\u81EA\u5DF1\u7684 BPM\uFF08\u5171 ${distinctBpm.length} \u79CD\uFF09\uFF1A\u97F3\u7B26\u65F6\u95F4\u5DF2\u6309\u5404\u81EA BPM \u6362\u7B97\u6210\u7EDD\u5BF9\u6BEB\u79D2\uFF0C\u5BFC\u51FA RPE \u65F6\u6309\u9996\u4E2A BPM \u5199 BPMList`);
    const noiseRaw = Array.isArray(obj.blockAreaList) ? obj.blockAreaList : [];
    const noiseAreas = noiseRaw.map((n) => parseNoisePgr(n));
    const hLines = extra.hLines || inferHLines(beatsForGrid, denomsForGrid);
    const vLines = extra.vLines || inferVLines(posForGrid);
    return {
      lines,
      notes,
      bpm: bpm0,
      bpmOffsetMs: Math.round(offsetSec * 1e3),
      bpmSegments: [],
      hLines,
      vLines,
      format: "pgr",
      meta: {
        name: "",
        composer: "",
        charter: "",
        level: "",
        delayMs: 0,
        linePosPct: clamp(lines[0]?.posPct ?? 50, 0, 100),
        ...extra.metaOverride
      },
      noiseAreas,
      videos: [],
      extraEffects: "",
      extraAssets: extra.extraAssets || {},
      warnings
    };
  }
  function looksLikePec(text) {
    const lines = String(text || "").replace(/\r/g, "").split("\n");
    let first = "";
    for (const l of lines) {
      if (l.trim()) {
        first = l.trim();
        break;
      }
    }
    if (!first) return false;
    if (/^-?\d+(\.\d+)?$/.test(first)) return true;
    return /^(bp|n[1-4]|cp|cm|cd|cr|ca|cf|cv)\b/.test(first) || /\bbp\s+\d/.test(text) && /^n[1-4]\s/m.test(text);
  }
  function parsePec(text, extra = {}) {
    const rawLines = String(text || "").replace(/\r/g, "").split("\n").map((s) => s.trim()).filter(Boolean);
    if (!rawLines.length) throw new Error("PEC \u8C31\u9762\u4E3A\u7A7A");
    const warnings = [];
    let offsetSec = 0, seenOffset = false;
    const bpmBeats = [];
    for (const s of rawLines) {
      const tk = s.split(/\s+/);
      if (!seenOffset) {
        const v = +tk[0];
        if (Number.isFinite(v)) offsetSec = v / 1e3 - 0.15;
        seenOffset = true;
        continue;
      }
      if (tk[0] === "bp" && tk.length >= 3) {
        const b = +tk[1], v = +tk[2];
        if (Number.isFinite(b) && Number.isFinite(v) && v > 0) bpmBeats.push([b, v]);
        continue;
      }
      break;
    }
    if (!bpmBeats.length) bpmBeats.push([0, 120]);
    bpmBeats.sort((a, b) => a[0] - b[0]);
    if (bpmBeats[0][0] > 1e-9) bpmBeats.unshift([0, bpmBeats[0][1]]);
    const segBase = new Array(bpmBeats.length).fill(0);
    for (let i = 1; i < bpmBeats.length; i++) segBase[i] = segBase[i - 1] + (bpmBeats[i][0] - bpmBeats[i - 1][0]) * 60 / bpmBeats[i - 1][1];
    const secAt = (beat) => {
      let lo = 0, hi = bpmBeats.length - 1;
      while (lo + 1 < hi) {
        const m = lo + hi >> 1;
        if (bpmBeats[m][0] <= beat) lo = m;
        else hi = m;
      }
      return segBase[lo] + (beat - bpmBeats[lo][0]) * 60 / bpmBeats[lo][1];
    };
    const linesData = [];
    const lineAt = (id) => {
      while (linesData.length <= id) linesData.push({ notes: [], x: [], y: [], rot: [], alpha: [], speed: [] });
      return linesData[id];
    };
    let totalNotes = 0, dropped = 0;
    for (const s of rawLines) {
      const tk = s.split(/\s+/);
      if (tk.length === 1 && Number.isFinite(+tk[0])) continue;
      const cmd = tk[0];
      if (cmd === "bp") continue;
      if (cmd.length === 2 && cmd[0] === "n" && cmd[1] >= "1" && cmd[1] <= "4") {
        const li2 = parseInt(tk[1], 10);
        const beat2 = +tk[2];
        if (!Number.isFinite(li2) || !Number.isFinite(beat2)) {
          dropped++;
          continue;
        }
        const kind = +cmd[1];
        let idx = 3;
        let endBeat;
        if (kind === 2) {
          endBeat = Number.isFinite(+tk[idx]) ? +tk[idx] : beat2;
          idx++;
        } else endBeat = beat2;
        const px = Number.isFinite(+tk[idx]) ? +tk[idx] : 0;
        idx++;
        const above = (parseInt(tk[idx] ?? "1", 10) || 1) === 1;
        idx++;
        const fake = (parseInt(tk[idx] ?? "0", 10) || 0) === 1;
        idx++;
        let speed = 1, size = 1;
        for (let j = idx; j < tk.length - 1; j++) {
          if (tk[j] === "#") speed = Number.isFinite(+tk[j + 1]) ? +tk[j + 1] : speed;
          if (tk[j] === "&") size = Number.isFinite(+tk[j + 1]) ? +tk[j + 1] : size;
        }
        const startMs = Math.max(0, Math.round((secAt(beat2) + offsetSec) * 1e3));
        const endMs = Math.max(startMs, Math.round((secAt(endBeat) + offsetSec) * 1e3));
        lineAt(li2).notes.push(makeNote(kind, startMs, endMs, clamp(px / 1024, -1, 1), passOfType(kind), li2, above, { fake, speed: clamp(speed, 0, 1e6), size: clamp(size, 0.05, 10) }));
        totalNotes++;
        continue;
      }
      if (cmd.length !== 2 || cmd[0] !== "c") continue;
      const li = parseInt(tk[1], 10);
      const beat = +tk[2];
      if (!Number.isFinite(li) || !Number.isFinite(beat)) continue;
      const t = secAt(beat);
      const d = lineAt(li);
      const ev = (arr, t0, t1, v) => arr.push({ t0, t1, v });
      if (cmd === "cp") {
        ev(d.x, t, t, +tk[3] || 0);
        ev(d.y, t, t, +tk[4] || 0);
      } else if (cmd === "cm") {
        const et = secAt(+tk[3]);
        ev(d.x, t, et, +tk[4] || 0);
        ev(d.y, t, et, +tk[5] || 0);
      } else if (cmd === "cd") ev(d.rot, t, t, -(+tk[3] || 0));
      else if (cmd === "cr") ev(d.rot, t, secAt(+tk[3]), -(+tk[4] || 0));
      else if (cmd === "ca") ev(d.alpha, t, t, +tk[3] || 0);
      else if (cmd === "cf") ev(d.alpha, t, secAt(+tk[3]), +tk[4] || 0);
      else if (cmd === "cv") ev(d.speed, t, t, (+tk[3] || 0) / 5.85);
    }
    if (!totalNotes) throw new Error("PEC \u8C31\u9762\u91CC\u6CA1\u6709\u97F3\u7B26");
    if (dropped > 0) warnings.push(`\u5DF2\u8DF3\u8FC7 ${dropped} \u4E2A\u5B57\u6BB5\u4E0D\u5B8C\u6574\u7684\u97F3\u7B26`);
    warnings.push("PEC \u8C31\u9762\u7684\u7F13\u52A8\u7C7B\u578B\u5DF2\u6309\u7EBF\u6027\u8FD1\u4F3C\uFF08\u97F3\u7B26\u65F6\u95F4/\u4F4D\u7F6E\u51C6\u786E\uFF09");
    const interp = (evs, fallback) => {
      const sorted = evs.slice().sort((a, b) => a.t0 - b.t0 || a.t1 - b.t1);
      const segs2 = [];
      let cur = fallback;
      for (const e of sorted) {
        if (![e.t0, e.t1, e.v].every(Number.isFinite)) continue;
        segs2.push({ s: e.t0, e: e.t1, from: cur, to: e.v });
        cur = e.v;
      }
      return (t) => {
        if (!segs2.length) return fallback;
        if (t < segs2[0].s) return segs2[0].from;
        let i = 0;
        for (let k = 0; k < segs2.length; k++) {
          if (segs2[k].s <= t) i = k;
          else break;
        }
        while (i + 1 < segs2.length && segs2[i + 1].s <= t) i++;
        const g = segs2[i];
        if (g.e <= g.s || t >= g.e) return g.to;
        return g.from + (g.to - g.from) * clamp((t - g.s) / (g.e - g.s), 0, 1);
      };
    };
    const lines = [];
    for (let li = 0; li < linesData.length; li++) {
      const d = linesData[li];
      const xT = interp(d.x, 0), yT = interp(d.y, 0), rT = interp(d.rot, 0), aT = interp(d.alpha, 255), sT = interp(d.speed, 1 / 0.7692308);
      const xNorm = (t) => xT(t) / 2048 * 2 - 1;
      const yNorm = (t) => yT(t) / 1400 * 2 - 1;
      const rotAt = (t) => rT(t);
      const alphaAt2 = (t) => clamp(aT(t) / 255, 0, 1);
      const speedAt2 = (t) => clamp(sT(t) * 0.7692308, -1e6, 1e6);
      const times = /* @__PURE__ */ new Set([0]);
      for (const arr of [d.x, d.y, d.rot, d.alpha, d.speed]) for (const e of arr) {
        if (e.t0 >= 0) times.add(e.t0);
        if (e.t1 >= 0) times.add(e.t1);
      }
      const distinct = Array.from(times).sort((a, b) => a - b).filter((t, i, a) => i === 0 || t - a[i - 1] > 1e-6);
      const kfs = [];
      let prev = null;
      for (const t of distinct) {
        const k = { timeMs: Math.round((t + offsetSec) * 1e3), moveX: clamp(xNorm(t), -4, 4), moveY: clamp(yNorm(t), -4, 4), rotate: rotAt(t), speed: speedAt2(t), alpha: alphaAt2(t), scaleX: 1, scaleY: 1 };
        if (prev && Math.abs(prev.moveX - k.moveX) < 1e-5 && Math.abs(prev.moveY - k.moveY) < 1e-5 && Math.abs(prev.rotate - k.rotate) < 1e-4 && Math.abs(prev.alpha - k.alpha) < 1e-4 && Math.abs(prev.speed - k.speed) < 1e-4) continue;
        kfs.push(k);
        prev = k;
      }
      const line = makeLine(li, {
        name: "",
        texture: "",
        posPct: 50,
        moveX: clamp(xNorm(0), -4, 4),
        moveY: clamp(yNorm(0), -4, 4),
        rotate: rotAt(0),
        speed: speedAt2(0),
        alpha: alphaAt2(0),
        keyframes: kfs.length > 1 ? kfs : []
      });
      lines.push(line);
    }
    const allNotes = [];
    for (let li = 0; li < linesData.length; li++) for (const n of linesData[li].notes) {
      n.lineId = li;
      allNotes.push(n);
    }
    const bpm0 = bpmBeats[0][1];
    const segs = [{ startMs: 0, bpm: bpm0 }];
    for (let i = 1; i < bpmBeats.length; i++) segs.push({ startMs: Math.max(1, Math.round((segBase[i] + offsetSec) * 1e3)), bpm: bpmBeats[i][1] });
    const pos = allNotes.map((n) => n.posX);
    return {
      lines,
      notes: allNotes,
      bpm: bpm0,
      bpmOffsetMs: 0,
      bpmSegments: segs.length > 1 ? segs : [],
      hLines: 4,
      vLines: inferVLines(pos),
      format: "pec",
      meta: { name: "", composer: "", charter: "", level: "", delayMs: 0, linePosPct: 50, ...extra.metaOverride },
      noiseAreas: [],
      videos: [],
      extraEffects: "",
      extraAssets: {},
      warnings
    };
  }
  var NICE_DEN = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 384, 768, 960, 1920];
  function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a || 1;
  }
  function beatTripleMs(ms, bpm) {
    const safe = Number.isFinite(ms) && ms > 0 ? ms : 0;
    const bpmMilli = Math.round((Number.isFinite(bpm) && bpm > 0 ? bpm : 120) * 1e3);
    const msMilli = Math.round(safe * 1e3);
    let num = msMilli * bpmMilli, den = 6e10;
    const g = gcd(num, den);
    if (g > 1) {
      num /= g;
      den /= g;
    }
    if (den > 1920) {
      const beat = num / den;
      for (let i = NICE_DEN.length - 1; i >= 0; i--) {
        const d = NICE_DEN[i], n = Math.round(beat * d);
        if (Math.abs(n / d - beat) <= 1e-6 && n <= d * 1e6) return `[${Math.floor(n / d)}, ${n % d}, ${d}]`;
      }
    }
    if (den > 1e6) {
      const beat = num / den, n = Math.round(beat * 1e6);
      return `[${Math.floor(n / 1e6)}, ${n % 1e6}, 1000000]`;
    }
    return `[${Math.floor(num / den)}, ${num % den}, ${den}]`;
  }
  function beatsTriple(beats) {
    const b = Number.isFinite(beats) && beats > 0 ? beats : 0;
    const ip = Math.floor(b), frac = b - ip;
    if (frac < 1e-9) return `[${ip}, 0, 1]`;
    if (frac > 1 - 1e-9) return `[${ip + 1}, 0, 1]`;
    for (const d of NICE_DEN) {
      const n2 = Math.round(frac * d);
      if (n2 <= 0 || n2 >= d) continue;
      if (Math.abs(n2 / d - frac) <= 1e-6) return `[${ip}, ${n2}, ${d}]`;
    }
    const n = Math.round(frac * 1e6);
    if (n >= 1e6) return `[${ip + 1}, 0, 1]`;
    if (n <= 0) return `[${ip}, 0, 1]`;
    return `[${ip}, ${n}, 1000000]`;
  }
  function jstr(s) {
    return JSON.stringify(String(s ?? ""));
  }
  function rgbTriple(c) {
    c = Number(c) >>> 0;
    return `${c >> 16 & 255}, ${c >> 8 & 255}, ${c & 255}`;
  }
  function textureOf(line) {
    const k = lineKind(line);
    if (k === "Image") return line.texture || "line.png";
    return "line.png";
  }
  function buildChartJson(meta, lines, notes, musicName, imageName, noiseAreas = []) {
    const bpm = Number.isFinite(+meta.bpm) && +meta.bpm > 0 ? +meta.bpm : 120;
    const segs = normalizeSegments(meta.bpmSegments || [], bpm);
    const multi = segs.length > 1;
    const delay = +meta.delayMs || 0;
    const offset = +meta.bpmOffsetMs || 0;
    const sb = [];
    sb.push("{");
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
    sb.push("  },");
    sb.push('  "BPMList": [');
    if (!multi) sb.push(`    { "bpm": ${trimNum(bpm)}, "startTime": [0, 0, 1] }`);
    else {
      const sBeats = segs.map((s) => beatsAt(s.startMs, segs));
      segs.forEach((s, i) => sb.push(`    { "bpm": ${trimNum(s.bpm)}, "startTime": ${beatsTriple(sBeats[i])} }${i !== segs.length - 1 ? "," : ""}`));
    }
    sb.push("  ],");
    sb.push('  "judgeLineList": [');
    const safeLines = lines.length ? lines : [makeLine(0, { posPct: meta.linePosPct ?? 60 })];
    const lineIds = new Set(safeLines.map((l) => l.id));
    const firstId = safeLines[0].id;
    const tS = multi ? (ms) => beatsTriple(beatsAt(ms, segs)) : (ms) => beatTripleMs(ms, segs[0].bpm);
    const lineStr = (li, line) => {
      const out = [];
      out.push("    {");
      out.push(`      "Name": ${jstr(line.name || "line")},`);
      out.push(`      "Texture": ${jstr(textureOf(line))},`);
      out.push(`      "father": ${line.fatherId >= 0 && lineIds.has(line.fatherId) ? safeLines.findIndex((l) => l.id === line.fatherId) : -1},`);
      out.push(`      "rotateWithFather": ${!!line.rotWithFather},`);
      const lineY = (50 - line.posPct) * 9;
      const gx = line.moveX * 675, gy = lineY - line.moveY * 450, gr = -line.rotate;
      const kfs = lineCache(line).kfs;
      const eventsFor = (gen, global) => {
        if (!kfs.length) {
          const v = trimNum(global());
          return `{ "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${v}, "end": ${v}, "easingType": 0 }`;
        }
        return kfs.map((k, i) => {
          const s0 = trimNum(gen(k));
          if (i + 1 < kfs.length) {
            const k2 = kfs[i + 1];
            return `{ "startTime": ${tS(k.timeMs)}, "endTime": ${tS(k2.timeMs)}, "start": ${s0}, "end": ${trimNum(gen(k2))}, "easingType": 0 }`;
          }
          return `{ "startTime": ${tS(k.timeMs)}, "endTime": [100000,0,1], "start": ${s0}, "end": ${s0}, "easingType": 0 }`;
        }).join(", ");
      };
      const kvX = (k) => k.moveX * 675, kvY = (k) => lineY - k.moveY * 450, kvR = (k) => -k.rotate;
      const speedEvents = () => {
        if (!kfs.length) {
          const b = trimNum(clampStoreSpeed(line.speed));
          return `{ "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${b}, "end": ${b}, "easingType": 0 }`;
        }
        return kfs.map((k, i) => {
          const s0 = trimNum(clampStoreSpeed(k.speed));
          if (i + 1 < kfs.length) {
            const k2 = kfs[i + 1];
            return `{ "startTime": ${tS(k.timeMs)}, "endTime": ${tS(k2.timeMs)}, "start": ${s0}, "end": ${trimNum(clampStoreSpeed(k2.speed))}, "easingType": 0 }`;
          }
          return `{ "startTime": ${tS(k.timeMs)}, "endTime": [100000,0,1], "start": ${s0}, "end": ${s0}, "easingType": 0 }`;
        }).join(", ");
      };
      const alpha255 = (v) => trimNum(clamp(v, -1, 1) * 255);
      const alphaEvents = () => {
        if (!kfs.length) {
          const a = alpha255(line.alpha);
          return `{ "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${a}, "end": ${a}, "easingType": 0 }`;
        }
        return kfs.map((k, i) => {
          if (i + 1 < kfs.length) {
            const k2 = kfs[i + 1];
            return `{ "startTime": ${tS(k.timeMs)}, "endTime": ${tS(k2.timeMs)}, "start": ${alpha255(k.alpha)}, "end": ${alpha255(k2.alpha)}, "easingType": 0 }`;
          }
          return `{ "startTime": ${tS(k.timeMs)}, "endTime": [100000,0,1], "start": ${alpha255(k.alpha)}, "end": ${alpha255(k.alpha)}, "easingType": 0 }`;
        }).join(", ");
      };
      out.push('      "eventLayers": [');
      out.push("        {");
      out.push(`          "alphaEvents": [ ${alphaEvents()} ],`);
      out.push(`          "moveXEvents": [ ${eventsFor(kvX, () => gx)} ],`);
      out.push(`          "moveYEvents": [ ${eventsFor(kvY, () => gy)} ],`);
      out.push(`          "rotateEvents": [ ${eventsFor(kvR, () => gr)} ],`);
      out.push(`          "speedEvents": [ ${speedEvents()} ]`);
      out.push("        }");
      out.push("      ],");
      const extParts = [];
      if (line.textEvents && line.textEvents.length) {
        extParts.push('        "textEvents": [\n' + line.textEvents.map((e) => `          { "startTime": ${tS(e.startMs)}, "endTime": ${tS(e.endMs)}, "start": ${jstr(e.start)}, "end": ${jstr(e.end)}, "easingType": ${e.easingType || 0}${e.font ? `, "font": ${jstr(e.font)}` : ""}${e.linkGroup ? `, "linkgroup": ${e.linkGroup}` : ""} }`).join(",\n") + "\n        ]");
      } else if (lineKind(line) === "Text" && line.lineText) {
        extParts.push(`        "textEvents": [
          { "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${jstr(line.lineText)}, "end": ${jstr(line.lineText)}, "easingType": 0 }
        ]`);
      }
      if (line.colorEvents && line.colorEvents.length) {
        extParts.push('        "colorEvents": [\n' + line.colorEvents.map((e) => `          { "startTime": ${tS(e.startMs)}, "endTime": ${tS(e.endMs)}, "start": [ ${rgbTriple(e.start)} ], "end": [ ${rgbTriple(e.end)} ], "easingType": ${e.easingType ?? 1} }`).join(",\n") + "\n        ]");
      }
      const hasScale = kfs.length ? kfs.some((k) => Math.abs(k.scaleX - 1) > 1e-4 || Math.abs(k.scaleY - 1) > 1e-4) : Math.abs(line.scaleX - 1) > 1e-4 || Math.abs(line.scaleY - 1) > 1e-4;
      if (hasScale) {
        const scaleEv = (key, pick, global) => {
          if (!kfs.length) return `        "${key}": [
          { "startTime": [0,0,1], "endTime": [100000,0,1], "start": ${trimNum(global)}, "end": ${trimNum(global)}, "easingType": 0 }
        ]`;
          return `        "${key}": [
` + kfs.map((k, i) => {
            if (i + 1 < kfs.length) {
              const k2 = kfs[i + 1];
              return `          { "startTime": ${tS(k.timeMs)}, "endTime": ${tS(k2.timeMs)}, "start": ${trimNum(pick(k))}, "end": ${trimNum(pick(k2))}, "easingType": 0 }`;
            }
            return `          { "startTime": ${tS(k.timeMs)}, "endTime": [100000,0,1], "start": ${trimNum(pick(k))}, "end": ${trimNum(pick(k))}, "easingType": 0 }`;
          }).join(",\n") + "\n        ]";
        };
        extParts.push(scaleEv("scaleXEvents", (k) => k.scaleX, line.scaleX));
        extParts.push(scaleEv("scaleYEvents", (k) => k.scaleY, line.scaleY));
      }
      if (line.incline && line.incline.length) {
        extParts.push('        "inclineEvents": [\n' + line.incline.map((e) => `          { "startTime": ${tS(e.startMs)}, "endTime": ${tS(e.endMs)}, "start": ${trimNum(e.start)}, "end": ${trimNum(e.end)}, "easingType": ${e.easing} }`).join(",\n") + "\n        ]");
      }
      if (extParts.length) {
        out.push('      "extended": {');
        out.push(extParts.join(",\n"));
        out.push("      },");
      }
      out.push('      "notes": [');
      const mine = notes.filter((n) => (lineIds.has(n.lineId) ? n.lineId : firstId) === line.id).sort((a, b) => a.startMs - b.startMs);
      const noteStrs = mine.map((note) => {
        const sAdj = Math.max(0, note.startMs - delay - offset);
        const eAdj = Math.max(sAdj, note.endMs - delay - offset);
        const ns = [];
        ns.push("        {");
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
        ns.push(`          "visibleTime": ${(note.visibleTime ?? 999999) >= 999998 ? "999999.0" : trimNum(note.visibleTime)}`);
        ns.push("        }");
        return ns.join("\n");
      });
      out.push(noteStrs.join(",\n"));
      out.push("      ],");
      out.push(`      "isCover": ${line.cover ? 1 : 0},`);
      out.push('      "isGif": false,');
      out.push(`      "zOrder": ${line.zOrder || 0},`);
      const ctrlStr = (evts, key) => (evts || []).map((e) => `{ "easing": ${e.easing}, "x": ${trimNum(e.x)}, "${key}": ${trimNum(e.value)} }`).join(", ");
      out.push(`      "posControl": [${ctrlStr(line.ctrlPos, "pos")}],`);
      out.push(`      "sizeControl": [${ctrlStr(line.ctrlSize, "size")}],`);
      out.push(`      "alphaControl": [${ctrlStr(line.ctrlAlpha, "alpha")}],`);
      out.push(`      "yControl": [${ctrlStr(line.ctrlY, "y")}]`);
      out.push("    }");
      return out.join("\n");
    };
    safeLines.forEach((l, i) => {
      sb.push(lineStr(i, l) + (i !== safeLines.length - 1 ? "," : ""));
    });
    sb.push("  ]");
    if (noiseAreas && noiseAreas.length) {
      sb.push("  ,");
      sb.push('  "blockAreaList": ' + JSON.stringify(noiseAreas.map((n) => n.raw && !n.dirty ? ensureNoiseAnchors(deepClone(n.raw)) : buildNoiseJson(n, meta, tS))));
    }
    sb.push("}");
    return sb.join("\n") + "\n";
  }
  function clampStoreSpeed(v) {
    return Number.isFinite(v) ? clamp(v, -1e6, 1e6) : 1;
  }
  function buildNoiseJson(a, meta, tS) {
    const tt = typeof tS === "function" ? tS : (ms) => beatTripleMs(ms, +meta.bpm || 120);
    const off = +meta.bpmOffsetMs || 0;
    const bT = (ms) => {
      if (!Number.isFinite(ms) || ms >= 1e14) return "[1048576, 0, 1]";
      const v = Math.max(0, ms - off);
      return tt(v);
    };
    const keys = a.rectKeys && a.rectKeys.length ? a.rectKeys : [];
    const k0 = keys.length ? keys[0] : { left: a.left ?? -250, bottom: a.bottom ?? -150, right: a.right ?? 250, top: a.top ?? 150 };
    const obj = {
      Name: a.name || "\u566A\u57DF",
      bottomLeft: { x: round3(k0.left), y: round3(k0.bottom) },
      topRight: { x: round3(k0.right), y: round3(k0.top) },
      isInvert: !!a.invert
    };
    if (a.layerId) obj.layerId = a.layerId;
    obj.appearTime = JSON.parse(bT(a.appearMs ?? 0));
    obj.disappearTime = JSON.parse(bT(Number.isFinite(a.disappearMs) ? a.disappearMs : 1e15));
    obj.activeIntervals = (a.intervals || []).map((iv) => ({ startTime: JSON.parse(bT(iv.startMs)), endTime: JSON.parse(bT(iv.endMs)), readyFlash: iv.readyFlash ?? 0.5 }));
    const tracks = keys.length >= 2 ? noiseRectTracks(keys) : a.tracks || {};
    for (const tk of NOISE_TRACKS) {
      const evs = tracks[tk];
      if (!evs || !evs.length) continue;
      obj[tk] = evs.map((e) => ({
        startTime: JSON.parse(bT(e.startMs)),
        endTime: JSON.parse(bT(e.endMs)),
        start: round3(e.start),
        end: round3(e.end),
        easingType: e.easing ?? 1,
        anchor: { x: Number.isFinite(e.anchorX) ? e.anchorX : 0.5, y: Number.isFinite(e.anchorY) ? e.anchorY : 0.5 }
      }));
    }
    obj._frphi = {
      visible: a.visible !== false,
      warning: !!a.warning,
      appearMs: a.appearMs ?? 0,
      disappearMs: Number.isFinite(a.disappearMs) ? a.disappearMs : 1e15,
      intervals: (a.intervals || []).map((iv) => ({ s: iv.startMs, e: iv.endMs, rf: iv.readyFlash ?? 0.5 }))
    };
    if (keys.length) obj._frphi.rectKeys = keys.map((k) => ({ t: k.timeMs, l: round3(k.left), b: round3(k.bottom), r: round3(k.right), top: round3(k.top) }));
    return obj;
  }
  function buildExtraJson(meta, videos, extraEffects) {
    const bpm = +meta.bpm || 120;
    const segs = normalizeSegments(meta.bpmSegments || [], bpm);
    const obj = { bpm: segs.length > 1 ? segs.map((s) => ({ time: JSON.parse(beatsTriple(beatsAt(s.startMs, segs))), bpm: s.bpm })) : bpm };
    if (videos && videos.length) {
      const scaleKey = (m) => m === 1 ? "inside" : m === 2 ? "fit" : "cropCenter";
      obj.videos = videos.map((v) => {
        if (v && v.path && v.time !== void 0 && v.scaleMode === void 0) return v;
        return {
          path: v.path || v.fileName || "",
          time: JSON.parse(beatsTriple(beatsAt(Math.max(0, +(v.startMs || 0)), segs))),
          scale: v.scale || scaleKey(v.scaleMode || 0),
          alpha: clamp(+(v.alpha ?? 1), 0, 1),
          dim: clamp(+(v.dim ?? 0), 0, 1)
        };
      });
    }
    if (extraEffects) {
      try {
        obj.effects = JSON.parse(extraEffects);
      } catch (_) {
        obj.effects = extraEffects;
      }
    }
    return JSON.stringify(obj, null, 2);
  }

  // js/glfx.js
  var VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;
  var HEAD = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform float u_time;
in vec2 v_uv;
out vec4 outColor;
vec4 base() { return texture(u_tex, v_uv); }
// \u7EDF\u4E00\u7528\u300C\u5DE6\u4E0A\u89D2\u4E3A\u539F\u70B9\u300D\u7684\u5750\u6807\u505A\u6570\u5B66\uFF08\u5BF9\u9F50 Android Canvas \u5750\u6807\u7CFB\uFF09
vec2 P() { return vec2(v_uv.x, 1.0 - v_uv.y); }
vec4 S(vec2 p) { return texture(u_tex, vec2(p.x, 1.0 - p.y)); }
float hash1(float x) { return fract(sin(x * 543.2543) * 3525.46); }
`;
  var FRAGS = {
    // 灰度
    grayscale: HEAD + `
uniform float u_factor;
void main() {
  vec4 c = base();
  float f = clamp(u_factor, 0.0, 1.0);
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  outColor = vec4(mix(c.rgb, vec3(l), f), c.a);
}`,
    // 色散（红蓝左右分离）
    chromatic: HEAD + `
uniform float u_power;
void main() {
  vec2 p = P();
  float off = u_power * 0.5;
  vec4 c0 = base();
  float r = S(vec2(p.x - off, p.y)).r;
  float g = c0.g;
  float b = S(vec2(p.x + off, p.y)).b;
  outColor = vec4(r, g, b, c0.a);
}`,
    // 像素化
    pixel: HEAD + `
uniform float u_size;
void main() {
  vec2 p = P();
  float block = max(1.0, floor(max(1.0, u_size) * u_res.y / 900.0));
  vec2 pix = p * u_res;
  vec2 cell = floor(pix / block);
  vec2 pp = (cell + 0.5) * block / u_res;
  outColor = S(pp);
}`,
    // 暗角
    vignette: HEAD + `
uniform float u_radius;
uniform float u_extend;
uniform vec4 u_color;
void main() {
  vec4 c = base();
  float inner = clamp((1.0 - u_extend * 0.5) * (1.0 - u_radius / 40.0), 0.1, 0.9);
  float asp = u_res.x / max(1.0, u_res.y);
  vec2 q = (P() - vec2(0.5)) * vec2(asp, 1.0);
  float d = length(q) / (length(vec2(asp, 1.0)) * 0.55);
  float t = smoothstep(inner, 1.0, d);
  vec3 rgb = mix(c.rgb, u_color.rgb, clamp(u_color.a, 0.0, 1.0) * t);
  outColor = vec4(rgb, c.a);
}`,
    // 噪波位移
    noise: HEAD + `
uniform float u_seed;
uniform float u_power;
void main() {
  vec2 p = P();
  float r1 = fract(sin((p.x * 12.9898 + p.y * 78.233 + u_seed)) * 43758.5453);
  float r2 = fract(sin((p.x * -148.998 + p.y * -65.233 + u_seed)) * 43758.5453);
  outColor = S(p + (vec2(r1, r2) - 0.5) * u_power);
}`,
    // 鱼眼
    fisheye: HEAD + `
uniform float u_power;
void main() {
  vec2 p = P();
  float aspect = u_res.x / u_res.y;
  float mx = 0.5;
  float my = 0.5 / aspect;
  float newPower = (2.0 * 3.14159265 / (2.0 * sqrt(mx * mx + my * my))) * u_power;
  float bind = newPower > 0.0 ? sqrt(mx * mx + my * my) : (aspect < 1.0 ? mx : my);
  float px = p.x, py = p.y * u_res.y / u_res.x;
  float dx = px - mx, dy = py - my;
  float r = sqrt(dx * dx + dy * dy);
  float nu = p.x, nv = p.y;
  if (r > 1e-6 && bind > 1e-6 && abs(newPower) > 1e-6) {
    float nx = p.x, ny = p.y;
    if (newPower > 0.0) {
      float t = tan(clamp(r * newPower, -1.5, 1.5));
      float denom = tan(clamp(bind * newPower, -1.5, 1.5));
      if (abs(denom) > 1e-6) { nx = mx + dx / r * t * bind / denom; ny = my + dy / r * t * bind / denom; }
    } else {
      float t = atan(r * -newPower * 10.0);
      float denom = atan(-newPower * bind * 10.0);
      if (abs(denom) > 1e-6) { nx = mx + dx / r * t * bind / denom; ny = my + dy / r * t * bind / denom; }
    }
    nu = nx; nv = ny * aspect;
  }
  outColor = S(vec2(nu, nv));
}`,
    // 冲击波
    shockwave: HEAD + `
uniform float u_progress;
uniform float u_centerX;
uniform float u_centerY;
uniform float u_width;
uniform float u_distortion;
uniform float u_expand;
void main() {
  vec2 p = P();
  float aspect = u_res.y / u_res.x;
  float cx = u_centerX;
  float cy = (u_centerY - 0.5) * aspect + 0.5;
  float tx = p.x;
  float ty = (p.y - 0.5) * aspect + 0.5;
  float dx = tx - cx, dy = ty - cy;
  float dist = sqrt(dx * dx + dy * dy);
  if (u_progress - u_width <= dist && dist <= u_progress + u_width && dist > 1e-5) {
    float diff = dist - u_progress;
    float scaleDiff = 1.0 - pow(abs(diff * u_expand), u_distortion);
    float dt = diff * scaleDiff;
    float denom = u_progress * dist * 40.0;
    if (abs(denom) > 1e-6) { tx += dx / dist * dt / denom; ty += dy / dist * dt / denom; }
  }
  outColor = S(vec2(tx, (ty - 0.5) / aspect + 0.5));
}`,
    // 故障条带
    glitch: HEAD + `
uniform float u_power;
uniform float u_rate;
uniform float u_speed;
uniform float u_blockCount;
void main() {
  vec2 p = P();
  float time = u_time;
  float blocks = clamp(floor(u_blockCount), 4.0, 48.0);
  float enable = hash1(floor(time * u_speed)) < u_rate ? 1.0 : 0.0;
  float band = floor(p.y * blocks);
  float off = (hash1(band / blocks + time) - 0.5) * u_power * enable;
  outColor = S(vec2(p.x + off, p.y));
}`,
    // 径向模糊
    radialBlur: HEAD + `
uniform float u_centerX;
uniform float u_centerY;
uniform float u_power;
uniform float u_sampleCount;
void main() {
  vec2 p = P();
  vec2 c = vec2(u_centerX, u_centerY);
  int n = int(clamp(u_sampleCount, 1.0, 12.0));
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 12; i++) {
    if (i >= n) break;
    float s = clamp(1.0 - u_power * float(i), 0.05, 2.0);
    acc += S(c + (p - c) / s);
  }
  outColor = acc / float(n);
}`,
    // 圆形模糊（低采样盒式 + 双线性近似高斯）
    circleBlur: HEAD + `
uniform float u_size;
void main() {
  vec2 p = P();
  float size = clamp(u_size, 1.0, 60.0);
  vec2 stepUv = vec2(size / u_res.x, size / u_res.y);
  vec4 acc = vec4(0.0);
  int n = 0;
  for (int y = -4; y <= 4; y++) {
    for (int x = -4; x <= 4; x++) {
      vec2 off = vec2(float(x), float(y)) / 4.0 * stepUv;
      acc += S(p + off); n++;
    }
  }
  outColor = acc / float(n);
}`
  };
  var COPY_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
in vec2 v_uv;
out vec4 outColor;
void main() { outColor = texture(u_tex, v_uv); }`;
  var GlFx = class {
    constructor() {
      this.canvas = document.createElement("canvas");
      this.gl = null;
      this.ok = false;
      this.progs = /* @__PURE__ */ new Map();
      this.failed = /* @__PURE__ */ new Set();
      this.w = 0;
      this.h = 0;
      this.tex = [null, null];
      this.fbo = [null, null];
      this._init();
    }
    _init() {
      try {
        const gl = this.canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
        if (!gl) return;
        this.gl = gl;
        this.vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        this.copyProg = this._link(VERT, COPY_FRAG);
        if (!this.copyProg) return;
        for (let i = 0; i < 2; i++) {
          this.tex[i] = this._mkTex();
          this.fbo[i] = gl.createFramebuffer();
        }
        this.ok = true;
      } catch (_) {
        this.ok = false;
      }
    }
    _mkTex() {
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    }
    _compile(type, src) {
      const gl = this.gl;
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    }
    _link(vsrc, fsrc) {
      const gl = this.gl;
      const v = this._compile(gl.VERTEX_SHADER, vsrc), f = this._compile(gl.FRAGMENT_SHADER, fsrc);
      if (!v || !f) {
        if (v) gl.deleteShader(v);
        if (f) gl.deleteShader(f);
        return null;
      }
      const p = gl.createProgram();
      gl.attachShader(p, v);
      gl.attachShader(p, f);
      gl.bindAttribLocation(p, 0, "a_pos");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        gl.deleteProgram(p);
        return null;
      }
      gl.deleteShader(v);
      gl.deleteShader(f);
      const locs = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(p, i);
        if (info) locs[info.name] = gl.getUniformLocation(p, info.name);
      }
      return { p, locs };
    }
    _prog(name) {
      if (this.progs.has(name)) return this.progs.get(name);
      if (this.failed.has(name)) return null;
      const src = FRAGS[name];
      if (!src) {
        this.failed.add(name);
        return null;
      }
      const prog = this._link(VERT, src);
      if (!prog) {
        this.failed.add(name);
        return null;
      }
      this.progs.set(name, prog);
      return prog;
    }
    _ensureSize(w, h) {
      if (this.w === w && this.h === h) return;
      const gl = this.gl;
      this.canvas.width = w;
      this.canvas.height = h;
      this.w = w;
      this.h = h;
      for (let i = 0; i < 2; i++) {
        gl.bindTexture(gl.TEXTURE_2D, this.tex[i]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[i]);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex[i], 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    _draw(prog, tex, time, vars, w, h) {
      const gl = this.gl;
      gl.useProgram(prog.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (prog.locs.u_tex) gl.uniform1i(prog.locs.u_tex, 0);
      if (prog.locs.u_res) gl.uniform2f(prog.locs.u_res, w, h);
      if (prog.locs.u_time) gl.uniform1f(prog.locs.u_time, time);
      for (const [k, v] of Object.entries(vars || {})) {
        const loc = prog.locs["u_" + k];
        if (!loc) continue;
        if (Array.isArray(v)) {
          if (v.length === 4) gl.uniform4f(loc, +v[0], +v[1], +v[2], +v[3]);
          else if (v.length === 3) gl.uniform3f(loc, +v[0], +v[1], +v[2]);
          else if (v.length === 2) gl.uniform2f(loc, +v[0], +v[1]);
        } else if (typeof v === "number" && Number.isFinite(v)) gl.uniform1f(loc, v);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    /**
     * 把 srcCanvas 依次经过 passes 渲染到最后一张纹理并拷贝到本对象 canvas。
     * passes: [{ name, time (秒), vars: {power: 0.01, color:[r,g,b,a], ...} }]
     * 返回 true = GL 路径成功；false = 不可用（调用方回退 Canvas2D）。
     */
    apply(srcCanvas, passes) {
      if (!this.ok) return false;
      const gl = this.gl;
      const w = srcCanvas.width, h = srcCanvas.height;
      if (!w || !h || !passes || !passes.length) return false;
      try {
        this._ensureSize(w, h);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.bindTexture(gl.TEXTURE_2D, this.tex[0]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        let cur = 0, drawn = 0;
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        for (const pass of passes) {
          const prog = this._prog(pass.name);
          if (!prog) continue;
          const dst = 1 - cur;
          const fbo = this.fbo[dst];
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex[dst], 0);
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
          gl.viewport(0, 0, w, h);
          this._draw(prog, this.tex[cur], +pass.time || 0, pass.vars, w, h);
          cur = dst;
          drawn++;
        }
        if (!drawn) return false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
        this._draw(this.copyProg, this.tex[cur], 0, {}, w, h);
        gl.finish();
        return true;
      } catch (_) {
        return false;
      }
    }
  };

  // js/editor.js
  var W = STAGE_W;
  var H = STAGE_H;
  var dp = (v) => v * DP;
  var HIT_FX_COLS = 8;
  var HIT_FX_ROWS = 7;
  var HIT_FX_DUR = 230;
  var HIT_FX_SCALE = 0.9;
  var UNDO_SNAPSHOT_REFS = 15e5;
  function passType(p) {
    return p === 1 ? 1 : p === 2 ? 4 : p === 3 ? 3 : 2;
  }
  var Editor = class {
    constructor(canvas, audio2, cb = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
      this.audio = audio2;
      this.cb = cb;
      this.meta = { name: "\u672A\u547D\u540D", composer: "", charter: "", level: "", bpm: 120, speed: 1, linePosPct: 60, delayMs: 0, hLines: 4, vLines: 8, bpmOffsetMs: 0, bpmSegments: [], tabId: "" };
      this.lines = [];
      this.notes = [];
      this.activeLineId = 0;
      this.nextLineId = 1;
      this.selected = /* @__PURE__ */ new Set();
      this.selectedLines = /* @__PURE__ */ new Set();
      this.pass = 1;
      this.playMode = false;
      this.manualPlay = false;
      this.editMode = true;
      this.timelineScale = 0.1;
      this.gridMode = 0;
      this.highlightAllLines = false;
      this.placeLinesAll = false;
      this.quickSwitch = false;
      this.hGridRotate = false;
      this.reverseEnabled = false;
      this.markReverse = false;
      this.ghostPlace = false;
      this.ghostShow = 0;
      this.ghostFrame = false;
      this.overlapFrame = false;
      this.smoothMove = false;
      this.autoEdgeScroll = true;
      this.realProcess = 0;
      this.editDoubleHint = false;
      this.fullMode = false;
      this.noteInfoMode = false;
      this.soundEnabled = false;
      this.compatMode = 0;
      this.pinchEnabled = false;
      this.hideBars = false;
      this.hideSideBars = false;
      this.noiseOverlay = true;
      this.noiseJamEnabled = true;
      this.noiseEditActive = false;
      this.noiseEditIndex = -1;
      this.noiseCorner = 0;
      this.noiseViewZoom = 1;
      this.noiseViewPanX = 0;
      this.noiseViewPanY = 0;
      this.noiseCreatePending = false;
      this.noiseCreateDrag = null;
      this.noiseJams = /* @__PURE__ */ new Set();
      this.jamShakeUntil = 0;
      this._noiseDrag = null;
      this._noiseIndex = new NoiseTimeIndex();
      this.videoEls = /* @__PURE__ */ new Map();
      this.videoUrls = /* @__PURE__ */ new Map();
      this.effects = [];
      this._glfx = null;
      this.resPack = null;
      this._activePid = null;
      this._pinch = null;
      this._fxSnap = null;
      this.quickOpMode = 0;
      this.edgeScrollSpeed = 0;
      this._edgeLastT = 0;
      this._edgeSweepAt = 0;
      this.lineEditActive = false;
      this.selectedKfTime = -1;
      this.kfEditTime = -1;
      this.lineEditHand = 0;
      this.lineEditStartRot = 0;
      this.lineEditStartAng = 0;
      this.lineEditStartScale = 1;
      this.lineEditStartDist = 1;
      this.panelOpen = false;
      this.clipOpen = false;
      this.panelTab = 0;
      this.panelExpandedLayers = /* @__PURE__ */ new Set();
      this.panelScroll = 0;
      this.noiseAreas = [];
      this.videos = [];
      this.extraEffects = "";
      this.declaredLayers = /* @__PURE__ */ new Set();
      this.clipEntries = [];
      this.clipSeq = 0;
      this.finger = null;
      this.fingers = /* @__PURE__ */ new Map();
      this.boxActive = false;
      this.boxStartedAt = 0;
      this.boxX0 = 0;
      this.boxY0 = 0;
      this.boxX1 = 0;
      this.boxY1 = 0;
      this.selectingBox = false;
      this.lastBoxSweepAt = 0;
      this.editSeekTargetMs = null;
      this.seekPreviewMs = null;
      this.scrubBaseMs = 0;
      this.scrubAcc = 0;
      this.previewMsCb = null;
      this.undoStack = [];
      this.redoStack = [];
      this.tx = null;
      this._restoring = false;
      this._idxDirty = true;
      this._idxMap = /* @__PURE__ */ new Map();
      this._ovDirty = true;
      this._ov = [];
      this.judged = /* @__PURE__ */ new Set();
      this.sndScheduled = /* @__PURE__ */ new Set();
      this.hitFx = [];
      this.holdFx = [];
      this.manualHold = /* @__PURE__ */ new Set();
      this.combo = 0;
      this.maxCombo = 0;
      this.hitCount = 0;
      this.goodCount = 0;
      this.missCount = 0;
      this.playTotalNotes = 0;
      this.manualStartMs = 0;
      this.lastJudgeNow = 0;
      this.hudTitle = "";
      this.hudLevel = "";
      this.lastPauseTapReal = 0;
      this._playEnded = false;
      this.assets = {};
      this.sheets = {};
      this.bgImage = null;
      this.bgBlur = null;
      this.tintCache = /* @__PURE__ */ new Map();
      this.textureUrls = /* @__PURE__ */ new Map();
      this.lineTexImages = /* @__PURE__ */ new Map();
      this._lastMetaRefresh = 0;
      this._hitLead = 0.012;
      this._frames = 0;
      this._fps = 60;
      this._fpsT = performance.now();
      this._raf = null;
      this._needFrame = true;
      this._boundLoop = this._loop.bind(this);
      this._lastReal = performance.now();
      this._pointerMoveBound = this._onPointerMove.bind(this);
      this._pointerUpBound = this._onPointerUp.bind(this);
      this._attach();
    }
    // ================================================================ 资源
    async loadAssets() {
      const names = ["click", "click_mh", "hold", "hold_mh", "flick", "flick_mh", "drag", "drag_mh", "hit_fx"];
      await Promise.all(names.map((n) => new Promise((res) => {
        const im = new Image();
        im.onload = () => {
          this.assets[n] = im;
          res();
        };
        im.onerror = () => {
          this.assets[n] = null;
          res();
        };
        im.src = `assets/notes/${n}.png`;
      })));
      this.hitFxCols = 8;
      this.hitFxRows = 7;
      this.hitFxDuration = 230;
      this.hitFxScale = 0.9;
      if (this.resPack) await this._applyResPackAssets(this.resPack);
      this._rebuildMhScale();
      const base = this.assets.hit_fx;
      if (base) {
        this.sheets.hitFx = base;
        this.sheets.hitFxPerfect = this._tintSheet(base, "#FFEC9F");
        this.sheets.hitFxGood = this._tintSheet(base, "#B4E1FF");
      }
      this._needFrame = true;
      this._kick();
    }
    _rebuildMhScale() {
      this.mhScale = {
        1: this.assets.click && this.assets.click_mh ? clamp(this.assets.click_mh.naturalWidth / this.assets.click.naturalWidth, 1, 2) : 1,
        2: this.assets.hold && this.assets.hold_mh ? clamp(this.assets.hold_mh.naturalWidth / this.assets.hold.naturalWidth, 1, 2) : 1,
        3: this.assets.flick && this.assets.flick_mh ? clamp(this.assets.flick_mh.naturalWidth / this.assets.flick.naturalWidth, 1, 2) : 1,
        4: this.assets.drag && this.assets.drag_mh ? clamp(this.assets.drag_mh.naturalWidth / this.assets.drag.naturalWidth, 1, 2) : 1
      };
    }
    _loadImageBlob(blob) {
      return new Promise((res) => {
        const url = URL.createObjectURL(blob);
        const im = new Image();
        im.onload = () => {
          res(im);
          setTimeout(() => URL.revokeObjectURL(url), 5e3);
        };
        im.onerror = () => {
          res(null);
          URL.revokeObjectURL(url);
        };
        im.src = url;
      });
    }
    /** 资源包：{ images:{click:Blob,...}, hitFxCols, hitFxRows, hitFxDurationMs, hitFxScale, sounds:{click:Blob,...}, name } */
    async _applyResPackAssets(rp) {
      const names = ["click", "click_mh", "hold", "hold_mh", "flick", "flick_mh", "drag", "drag_mh", "hit_fx"];
      for (const n of names) {
        const b = rp.images && rp.images[n];
        if (b) {
          const im = await this._loadImageBlob(b);
          if (im) this.assets[n] = im;
        }
      }
      this.hitFxCols = clamp(rp.hitFxCols || 8, 1, 64);
      this.hitFxRows = clamp(rp.hitFxRows || 7, 1, 64);
      this.hitFxDuration = clamp(rp.hitFxDurationMs || 230, 30, 5e3);
      this.hitFxScale = clamp(rp.hitFxScale || 0.9, 0.1, 5);
      this.tintCache.clear();
      if (this.audio && this.audio.setCustomSfx) this.audio.setCustomSfx(rp.sounds || null);
    }
    /** 应用 / 取消资源包（rp = null 恢复内置） */
    async applyResPack(rp) {
      this.resPack = rp || null;
      await this.loadAssets();
    }
    _tintSheet(img, color) {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const x = c.getContext("2d");
        x.drawImage(img, 0, 0);
        x.globalCompositeOperation = "source-in";
        x.fillStyle = color;
        x.fillRect(0, 0, c.width, c.height);
        return c;
      } catch (_) {
        return img;
      }
    }
    getTintedSprite(img, color) {
      const key = color;
      if (!img || color < 0) return img;
      const cacheKey = (img === this.assets.click ? "click" : img === this.assets.click_mh ? "click_mh" : img === this.assets.hold ? "hold" : img === this.assets.hold_mh ? "hold_mh" : img === this.assets.flick ? "flick" : img === this.assets.flick_mh ? "flick_mh" : img === this.assets.drag ? "drag" : "drag_mh") + "_" + key;
      let c = this.tintCache.get(cacheKey);
      if (c) return c;
      try {
        c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const x = c.getContext("2d");
        x.drawImage(img, 0, 0);
        x.globalCompositeOperation = "multiply";
        x.fillStyle = "#" + (color >>> 0).toString(16).padStart(6, "0").slice(-6);
        x.fillRect(0, 0, c.width, c.height);
        x.globalCompositeOperation = "destination-in";
        x.drawImage(img, 0, 0);
        if (this.tintCache.size > 64) this.tintCache.clear();
        this.tintCache.set(cacheKey, c);
        return c;
      } catch (_) {
        return img;
      }
    }
    setBackgroundImage(blob) {
      if (!blob) {
        this.bgImage = null;
        this.bgBlur = null;
        this._needFrame = true;
        return;
      }
      const url = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => {
        this.bgImage = im;
        try {
          const c = document.createElement("canvas");
          c.width = 320;
          c.height = 180;
          const x = c.getContext("2d");
          x.filter = "blur(12px)";
          const s = Math.max(320 / im.naturalWidth, 180 / im.naturalHeight);
          const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
          x.drawImage(im, (320 - dw) / 2, (180 - dh) / 2, dw, dh);
          this.bgBlur = c;
        } catch (_) {
          this.bgBlur = null;
        }
        this._needFrame = true;
        this._kick();
      };
      im.src = url;
    }
    setLineTexture(line, blob) {
      if (!blob) return;
      const key = line.texture || "tex_" + line.id;
      line.texture = key;
      let url = this.textureUrls.get(key);
      if (!url) {
        url = URL.createObjectURL(blob);
        this.textureUrls.set(key, url);
      }
      this._loadLineTex(key, url);
      line._texBlob = blob;
      invalidateLine(line);
    }
    _loadLineTex(key, url) {
      if (this.lineTexImages.has(key)) return;
      const im = new Image();
      im.onload = () => {
        this.lineTexImages.set(key, im);
        this._needFrame = true;
        this._kick();
      };
      im.src = url;
    }
    registerAssetTexture(name, blob) {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      this.textureUrls.set(name, url);
      this.assets["tex:" + name] = blob;
      this._loadLineTex(name, url);
    }
    // ================================================================ 响应式 Canvas
    resize(fit = 1, dpr = window.devicePixelRatio || 1) {
      const eff = clamp(fit * dpr, 0.5, 3);
      const bw = Math.max(320, Math.round(W * eff)), bh = Math.max(180, Math.round(H * eff));
      if (this.canvas.width !== bw || this.canvas.height !== bh) {
        this.canvas.width = bw;
        this.canvas.height = bh;
      }
      this._backingScale = bw / W;
      this._needFrame = true;
      this._kick();
    }
    invalidate() {
      this._needFrame = true;
      this._kick();
    }
    // ================================================================ 工程装载
    loadProject(meta, draft, assets = {}) {
      this.meta = { ...this.meta, ...meta };
      this.hudTitle = this.meta.name;
      this.hudLevel = this.meta.level;
      this.lines = [];
      this.notes = [];
      this.nextLineId = 1;
      this.activeLineId = 0;
      this.selected.clear();
      this.selectedLines.clear();
      this.clipEntries = [];
      this.declaredLayers.clear();
      this.noiseAreas = [];
      this.videos = [];
      this.extraEffects = "";
      this.effects = [];
      this.undoStack = [];
      this.redoStack = [];
      this.tx = null;
      this.lineEditActive = false;
      this.noiseEditActive = false;
      this.noiseEditIndex = -1;
      this.noiseCreatePending = false;
      this.noiseCreateDrag = null;
      this._noiseDrag = null;
      this.selectedKfTime = -1;
      this.kfEditTime = -1;
      this.pass = 1;
      this.playMode = false;
      this.manualPlay = false;
      this.editMode = true;
      this.timelineScale = 0.1;
      this.gridMode = 0;
      this.editSeekTargetMs = null;
      this.seekPreviewMs = null;
      this._idxDirty = true;
      this._ovDirty = true;
      this.noiseJams.clear();
      this.jamShakeUntil = 0;
      this.fingers.clear();
      this.finger = null;
      if (draft && draft.lines && draft.lines.length) {
        this.lines = draft.lines.map((l) => {
          const nl = makeLine(l.id, l);
          nl.fatherId = l.fatherId ?? -1;
          invalidateLine(nl);
          return nl;
        });
        this.notes = (draft.notes || []).map((n) => makeNote(n.type, n.startMs, n.endMs, n.posX, n.pass, n.lineId, n.above, n));
        this.nextLineId = Math.max(...this.lines.map((l) => l.id)) + 1;
        this.activeLineId = this.lines[0].id;
        this.clipEntries = draft.clipEntries || [];
        const bpm = +this.meta.bpm || 120;
        const segs = this.meta.bpmSegments && this.meta.bpmSegments.length ? this.meta.bpmSegments : [{ startMs: 0, bpm }];
        const bpmMap = new BpmMap(segs.map((sg) => ({ startBeat: beatsAt(sg.startMs, segs), bpm: sg.bpm })));
        this.noiseAreas = (draft.noiseAreas || []).map((a) => {
          if (!a) return null;
          if (a.raw && a.left === void 0) return parseNoiseAuto(a.raw, bpmMap, +this.meta.bpmOffsetMs || 0);
          return makeNoiseArea(a);
        }).filter(Boolean);
        this.videos = (draft.videos || []).map((v) => ({ fileName: v.fileName || String(v.path || "").replace(/\\/g, "/").split("/").pop() || "", path: v.path || v.fileName || "", startMs: +(v.startMs ?? 0) || 0, scaleMode: +(v.scaleMode ?? 0) || 0, alpha: clamp(+(v.alpha ?? 1), 0, 1), dim: clamp(+(v.dim ?? 0), 0, 1) })).filter((v) => v.fileName);
        this.extraEffects = draft.extraEffects || "";
        this.declaredLayers = new Set(draft.declaredLayers || []);
        this._metaSnap = draft.metaSnap || null;
      }
      if (!this.lines.length) {
        const l = makeLine(0, { posPct: clamp(Math.round(this.meta.linePosPct ?? 60), 0, 100), speed: clamp(+this.meta.speed || 1, 0, 100), name: "line" });
        this.lines.push(l);
        this.activeLineId = l.id;
        this.nextLineId = 1;
      }
      for (const l of this.lines) {
        if (lineKind(l) === "Image" && l.texture) {
          const blob = assets[l.texture] || this.assets["tex:" + l.texture];
          if (blob) this.registerAssetTexture(l.texture, blob);
        }
      }
      this._loadVideos(assets);
      this._parseEffects();
      this.audio.setRate(1);
      this._needFrame = true;
      this._notifyMeta();
      this._kick();
    }
    // ---------------------------------------------------------------- 视频背景
    _loadVideos(assets = {}) {
      for (const [, item] of this.videoEls) {
        try {
          item.el.pause();
          item.el.remove();
        } catch (_) {
        }
      }
      this.videoEls.clear();
      for (const u of this.videoUrls.values()) {
        try {
          URL.revokeObjectURL(u);
        } catch (_) {
        }
      }
      this.videoUrls.clear();
      for (const v of this.videos) {
        const fn = v.fileName;
        if (!fn) continue;
        const blob = assets[fn] || v.path && assets[v.path] || this.assets["tex:" + fn] || this.assets["tex:" + v.path];
        if (!blob || typeof document === "undefined") continue;
        try {
          const url = URL.createObjectURL(blob);
          const el3 = document.createElement("video");
          el3.muted = true;
          el3.playsInline = true;
          el3.preload = "auto";
          el3.src = url;
          el3.loop = false;
          el3.style.display = "none";
          document.body.appendChild(el3);
          this._bindVideoEl(el3);
          this.videoEls.set(fn, { el: el3, url });
          this.videoUrls.set(fn, url);
        } catch (_) {
        }
      }
    }
    /** 视频帧就绪 / seek 完成 → 请求重绘（编辑页暂停时取帧播放） */
    _bindVideoEl(el3) {
      const repaint = () => {
        this._needFrame = true;
        try {
          this._kick();
        } catch (_) {
        }
      };
      try {
        el3.addEventListener("loadeddata", repaint);
        el3.addEventListener("seeked", repaint);
        el3.addEventListener("canplay", repaint);
      } catch (_) {
      }
    }
    /** 视频素材还没就绪时补挂（例如导入时 assets 异步） */
    attachVideoAsset(fileName, blob) {
      if (!fileName || !blob) return;
      const fn = String(fileName).replace(/\\/g, "/").split("/").pop();
      const old = this.videoEls.get(fn);
      if (old) {
        try {
          old.el.pause();
          old.el.remove();
          URL.revokeObjectURL(old.url);
        } catch (_) {
        }
      }
      try {
        const url = URL.createObjectURL(blob);
        const el3 = document.createElement("video");
        el3.muted = true;
        el3.playsInline = true;
        el3.preload = "auto";
        el3.src = url;
        el3.style.display = "none";
        document.body.appendChild(el3);
        this._bindVideoEl(el3);
        this.videoEls.set(fn, { el: el3, url });
        this.videoUrls.set(fn, url);
      } catch (_) {
      }
    }
    _pauseVideos() {
      for (const [, item] of this.videoEls) {
        try {
          if (!item.el.paused) item.el.pause();
        } catch (_) {
        }
      }
    }
    _drawVideos(ctx, now, play) {
      if (!this.videos.length || !this.videoEls.size) return;
      const playingNow = !!(play && this.audio.playing);
      for (const v of this.videos) {
        const item = this.videoEls.get(v.fileName);
        if (!item) continue;
        const el3 = item.el;
        const startMs = Math.max(0, +(v.startMs || 0));
        if (now < startMs) {
          if (!el3.paused) {
            try {
              el3.pause();
            } catch (_) {
            }
          }
          if (el3.currentTime) {
            try {
              el3.currentTime = 0;
            } catch (_) {
            }
          }
          continue;
        }
        const dur = Number.isFinite(el3.duration) && el3.duration > 0 ? el3.duration : Infinity;
        const desired = Math.min((now - startMs) / 1e3, dur);
        const cur = el3.currentTime || 0;
        const drift = desired - cur;
        if (playingNow) {
          if (el3.paused) {
            const p = el3.play();
            if (p && p.catch) p.catch(() => {
            });
          }
          if (Math.abs(drift) > 0.45) {
            try {
              el3.currentTime = desired;
            } catch (_) {
            }
            try {
              el3.playbackRate = 1;
            } catch (_) {
            }
          } else {
            const rate = clamp(1 + drift * 1.2, 0.85, 1.15);
            if (Math.abs(rate - (el3.playbackRate || 1)) > 5e-3) {
              try {
                el3.playbackRate = rate;
              } catch (_) {
              }
            }
          }
        } else {
          if (!el3.paused) {
            try {
              el3.pause();
            } catch (_) {
            }
          }
          if (Math.abs(drift) > 0.03) {
            try {
              el3.currentTime = desired;
            } catch (_) {
            }
          }
          if (Math.abs((el3.playbackRate || 1) - 1) > 1e-3) {
            try {
              el3.playbackRate = 1;
            } catch (_) {
            }
          }
        }
        const vw = el3.videoWidth || 0, vh = el3.videoHeight || 0;
        if (!vw || !vh || el3.readyState < 2) continue;
        const mode = +(v.scaleMode ?? 0);
        let dw, dh, dx, dy;
        if (mode === 2) {
          dw = W;
          dh = H;
          dx = 0;
          dy = 0;
        } else if (mode === 1) {
          const sc = Math.min(W / vw, H / vh);
          dw = vw * sc;
          dh = vh * sc;
          dx = (W - dw) / 2;
          dy = (H - dh) / 2;
        } else {
          const sc = Math.max(W / vw, H / vh);
          dw = vw * sc;
          dh = vh * sc;
          dx = (W - dw) / 2;
          dy = (H - dh) / 2;
        }
        const alpha = clamp(+(v.alpha ?? 1), 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        try {
          ctx.drawImage(el3, dx, dy, dw, dh);
        } catch (_) {
        }
        ctx.restore();
        const dim = clamp(+(v.dim ?? 0), 0, 1);
        if (dim > 0) {
          ctx.save();
          ctx.globalAlpha = dim;
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
      }
    }
    // ---------------------------------------------------------------- 异象 effects
    _parseEffects() {
      this.effects = [];
      if (!this.extraEffects) return;
      try {
        const arr = JSON.parse(this.extraEffects);
        if (!Array.isArray(arr)) return;
        const bpm = +this.meta.bpm || 120;
        const segs = this.meta.bpmSegments && this.meta.bpmSegments.length ? this.meta.bpmSegments : [{ startMs: 0, bpm }];
        const toMs = (node) => {
          let beats = 0;
          if (typeof node === "number") beats = node;
          else if (Array.isArray(node) && node.length >= 3) beats = (+node[0] || 0) + (+node[1] || 0) / (+node[2] || 1);
          else if (Array.isArray(node) && node.length) beats = +node[0] || 0;
          return Math.max(0, Math.round(beatsAt(0, segs) + 0));
        };
        const beatsToMs = (beats) => {
          const list = segs.length ? segs : [{ startMs: 0, bpm }];
          if (beats <= 0) return 0;
          let cur = list[0];
          for (const s of list) {
            if (s.startMs <= 0) continue;
            const sb = beatsAt(s.startMs, list);
            if (beats >= sb) cur = s;
            else break;
          }
          const base = beatsAt(cur.startMs, list);
          return Math.round(cur.startMs + (beats - base) * 6e4 / cur.bpm);
        };
        const timeMs = (node) => {
          let beats = 0;
          if (typeof node === "number") beats = node;
          else if (Array.isArray(node) && node.length >= 3) beats = (+node[0] || 0) + (+node[1] || 0) / (+node[2] || 1);
          else if (Array.isArray(node) && node.length) beats = +node[0] || 0;
          return beatsToMs(beats);
        };
        for (const o of arr) {
          if (!o || typeof o !== "object") continue;
          const shader = String(o.shader || "").trim();
          if (!shader) continue;
          const startMs = timeMs(o.start), endMs = timeMs(o.end);
          if (endMs <= startMs) continue;
          const vars = {};
          const valOf = (x) => Array.isArray(x) ? x.map(Number) : +x;
          if (o.vars && typeof o.vars === "object") for (const [k, v] of Object.entries(o.vars)) {
            if (typeof v === "number") vars[k] = { v };
            else if (Array.isArray(v) && v.length && typeof v[0] === "number") vars[k] = { v: v.map(Number) };
            else if (Array.isArray(v) && v.length) vars[k] = { keys: v.map((kv) => ({ t: timeMs(kv.start), v: valOf(kv.end ?? kv.start ?? 0) })).sort((a, b) => a.t - b.t) };
          }
          this.effects.push({ shader, startMs, endMs, vars, global: !!o.global });
        }
      } catch (_) {
        this.effects = [];
      }
    }
    _fxVal(fx, name, now, def) {
      const it = fx.vars && fx.vars[name];
      if (!it) return def;
      if (it.v !== void 0) return it.v;
      const ks = it.keys || [];
      if (!ks.length) return def;
      if (now <= ks[0].t) return ks[0].v;
      if (now >= ks[ks.length - 1].t) return ks[ks.length - 1].v;
      let lo = 0;
      for (let i = 0; i < ks.length; i++) {
        if (ks[i].t <= now) lo = i;
        else break;
      }
      const a = ks[lo], b = ks[Math.min(lo + 1, ks.length - 1)];
      const p = clamp((now - a.t) / Math.max(1, b.t - a.t), 0, 1);
      if (Array.isArray(a.v) || Array.isArray(b.v)) {
        const A = Array.isArray(a.v) ? a.v : [], B = Array.isArray(b.v) ? b.v : [];
        const n = Math.max(A.length, B.length);
        return Array.from({ length: n }, (_, i) => {
          const x = A[i] ?? B[i] ?? 0, y = B[i] ?? A[i] ?? 0;
          return x + (y - x) * p;
        });
      }
      return a.v + (b.v - a.v) * p;
    }
    _fxVar(fx, name, now, def) {
      const v = this._fxVal(fx, name, now, def);
      return typeof v === "number" && Number.isFinite(v) ? v : def;
    }
    _fxVec(fx, name, now, def) {
      const v = this._fxVal(fx, name, now, def);
      return Array.isArray(v) ? v : def;
    }
    _applyEffects(ctx, now, s) {
      const active = this.effects.filter((fx) => now >= fx.startMs && now < fx.endMs);
      if (!active.length) return;
      const cw = this.canvas.width, ch = this.canvas.height;
      const fxNameOf = (fx) => fx.shader.replace(/^.*\//, "").replace(/\.(glsl|frag|fs)$/i, "").toLowerCase().replace(/[_\s-]/g, "");
      if (this._glfx === null) {
        try {
          this._glfx = new GlFx();
        } catch (_) {
          this._glfx = false;
        }
      }
      if (this._glfx && this._glfx.ok) {
        const ALIAS = { radialblur: "radialBlur", circleblur: "circleBlur" };
        const KNOWN = ["grayscale", "chromatic", "pixel", "vignette", "noise", "fisheye", "shockwave", "glitch", "radialBlur", "circleBlur"];
        const passes = [];
        for (const fx of active) {
          const name = ALIAS[fxNameOf(fx)] || fxNameOf(fx);
          if (!KNOWN.includes(name)) continue;
          const f = (k, d) => this._fxVar(fx, k, now, d);
          const vars = {};
          if (name === "grayscale") vars.factor = f("factor", 1);
          else if (name === "chromatic") vars.power = f("power", 0.01);
          else if (name === "pixel") vars.size = f("size", 10);
          else if (name === "vignette") {
            vars.radius = f("radius", 15);
            vars.extend = f("extend", 0.25);
            vars.color = this._fxVec(fx, "color", now, [0, 0, 0, 1]);
          } else if (name === "noise") {
            vars.seed = f("seed", 81);
            vars.power = f("power", 0.03);
          } else if (name === "fisheye") vars.power = f("power", -0.1);
          else if (name === "shockwave") {
            vars.progress = f("progress", 0.2);
            vars.centerX = f("centerX", 0.5);
            vars.centerY = f("centerY", 0.5);
            vars.width = f("width", 0.1);
            vars.distortion = f("distortion", 0.8);
            vars.expand = f("expand", 10);
          } else if (name === "glitch") {
            vars.power = f("power", 0.03);
            vars.rate = f("rate", 0.6);
            vars.speed = f("speed", 5);
            vars.blockCount = f("blockCount", 30.5);
          } else if (name === "radialBlur") {
            vars.centerX = f("centerX", 0.5);
            vars.centerY = f("centerY", 0.5);
            vars.power = f("power", 0.01);
            vars.sampleCount = f("sampleCount", 6);
          } else if (name === "circleBlur") vars.size = f("size", 10);
          passes.push({ name, time: now / 1e3, vars });
        }
        if (passes.length && this._glfx.apply(this.canvas, passes)) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = "source-over";
          ctx.drawImage(this._glfx.canvas, 0, 0, cw, ch);
          ctx.restore();
          return;
        }
      }
      if (!this._fxSnap) this._fxSnap = document.createElement("canvas");
      const snap = this._fxSnap;
      if (snap.width !== cw || snap.height !== ch) {
        snap.width = cw;
        snap.height = ch;
      }
      const sx = snap.getContext("2d");
      sx.setTransform(1, 0, 0, 1, 0, 0);
      sx.clearRect(0, 0, cw, ch);
      sx.drawImage(this.canvas, 0, 0);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (const fx of active) {
        const p = clamp((now - fx.startMs) / (fx.endMs - fx.startMs), 0, 1);
        const name = fx.shader.replace(/^.*\//, "").replace(/\.(glsl|frag|fs)$/i, "").toLowerCase();
        const k = clamp(this._fxVar(fx, "intensity", now, 1), 0, 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        if (name === "grayscale") {
          ctx.filter = `grayscale(${clamp(k, 0, 1)})`;
          ctx.drawImage(snap, 0, 0);
          ctx.filter = "none";
        } else if (name === "vignette") {
          ctx.drawImage(snap, 0, 0);
          const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.25, cw / 2, ch / 2, Math.max(cw, ch) * 0.62);
          g.addColorStop(0, "rgba(0,0,0,0)");
          g.addColorStop(1, `rgba(0,0,0,${clamp(0.85 * k, 0, 1)})`);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, cw, ch);
        } else if (name === "noise") {
          ctx.drawImage(snap, 0, 0);
          ctx.globalAlpha = clamp(0.18 * k, 0, 0.6);
          for (let i = 0; i < 900; i++) {
            const x = Math.random() * cw, y = Math.random() * ch, r = 1 + Math.random() * 3;
            ctx.fillStyle = Math.random() < 0.5 ? "#fff" : "#000";
            ctx.fillRect(x, y, r, r);
          }
          ctx.globalAlpha = 1;
        } else if (name === "pixel") {
          const cells = Math.max(8, Math.round(80 - 50 * clamp(k, 0, 1)));
          const tw = cells, th = Math.max(1, Math.round(cells * ch / cw));
          const tmp = this._fxTmp || (this._fxTmp = document.createElement("canvas"));
          tmp.width = tw;
          tmp.height = th;
          const tx = tmp.getContext("2d");
          tx.imageSmoothingEnabled = false;
          tx.drawImage(snap, 0, 0, tw, th);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(tmp, 0, 0, cw, ch);
          ctx.imageSmoothingEnabled = true;
        } else if (name === "chromatic") {
          const off = Math.round(4 + 10 * clamp(k, 0, 1));
          const tmp = this._fxTmp || (this._fxTmp = document.createElement("canvas"));
          tmp.width = cw;
          tmp.height = ch;
          const tx = tmp.getContext("2d");
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, cw, ch);
          const chan = (color, dx) => {
            tx.globalCompositeOperation = "source-over";
            tx.drawImage(snap, 0, 0);
            tx.globalCompositeOperation = "multiply";
            tx.fillStyle = color;
            tx.fillRect(0, 0, cw, ch);
            ctx.globalCompositeOperation = "lighter";
            ctx.drawImage(tmp, dx, 0);
          };
          chan("#ff0000", -off);
          chan("#00ff00", 0);
          chan("#0000ff", off);
          ctx.globalCompositeOperation = "source-over";
        } else if (name === "glitch") {
          ctx.drawImage(snap, 0, 0);
          const slices = 14, amp = 0.04 + 0.12 * clamp(k, 0, 1);
          for (let i = 0; i < slices; i++) {
            const y = Math.random() * ch, h = (0.01 + Math.random() * 0.05) * ch;
            const dx = (Math.random() - 0.5) * amp * cw;
            ctx.drawImage(snap, 0, y, cw, h, dx, y, cw, h);
          }
        } else if (name === "radialblur" || name === "radial_blur") {
          const amt = clamp(k, 0, 1);
          for (let i = 0; i < 6; i++) {
            const sc = 1 + amt * 0.06 * (i / 5);
            ctx.globalAlpha = i === 0 ? 1 : 0.28;
            ctx.drawImage(snap, (cw - cw * sc) / 2, (ch - ch * sc) / 2, cw * sc, ch * sc);
          }
          ctx.globalAlpha = 1;
        } else if (name === "circleblur" || name === "circle_blur") {
          ctx.filter = `blur(${Math.round(2 + 8 * clamp(k, 0, 1))}px)`;
          ctx.drawImage(snap, 0, 0);
          ctx.filter = "none";
        } else if (name === "shockwave" || name === "fisheye") {
          const sc = 1 + 0.05 * Math.sin(p * Math.PI) * clamp(k, 0, 1);
          ctx.drawImage(snap, (cw - cw * sc) / 2, (ch - ch * sc) / 2, cw * sc, ch * sc);
        } else {
          ctx.drawImage(snap, 0, 0);
        }
      }
      ctx.restore();
    }
    /** 改项目/编辑参数（BPM、BPM 偏移、横线数、竖线数、流速）——与 Android 编辑页 5 个输入框对齐 */
    setMetaField(key, value) {
      if (!Number.isFinite(value)) return false;
      this.beginTx();
      if (key === "hLines") this.meta.hLines = clamp(Math.round(value), 1, 96);
      else if (key === "vLines") this.meta.vLines = clamp(Math.round(value), 1, 64);
      else if (key === "bpm") {
        this.meta.bpm = clamp(value, 20, 1e3);
        this.meta.bpmSegments = [];
      } else if (key === "bpmOffsetMs") this.meta.bpmOffsetMs = clamp(value, -6e4, 6e4);
      else if (key === "speed") {
        const v = clamp(value, 0.01, 100);
        this.meta.speed = v;
        const l = this.activeLine;
        if (l) {
          l.speed = v;
          invalidateLine(l);
        }
      } else {
        this.tx = null;
        return false;
      }
      this.touch();
      this.endTx();
      this._needFrame = true;
      this.cb.onMetaChanged?.(this.meta);
      this.cb.onLinesChanged?.();
      this.cb.onInfo?.();
      return true;
    }
    makeDraft() {
      return {
        v: 3,
        metaSnap: {
          bpm: +this.meta.bpm || 120,
          bpmOffsetMs: +this.meta.bpmOffsetMs || 0,
          hLines: this.meta.hLines || 4,
          vLines: this.meta.vLines || 8,
          speed: +this.meta.speed || 1,
          bpmSegments: deepClone(this.meta.bpmSegments || [])
        },
        lines: this.lines.map((l) => {
          const c = deepClone(l);
          delete c._cache;
          delete c._texBlob;
          c._cache = null;
          return c;
        }),
        notes: this.notes.map((n) => ({ ...n })),
        clipEntries: deepClone(this.clipEntries),
        noiseAreas: deepClone(this.noiseAreas),
        videos: deepClone(this.videos),
        extraEffects: this.extraEffects,
        declaredLayers: Array.from(this.declaredLayers)
      };
    }
    // ================================================================ 查询
    get activeLine() {
      return this.lines.find((l) => l.id === this.activeLineId) || this.lines[0];
    }
    lineOf(n) {
      return this.lines.find((l) => l.id === n.lineId) || this.lines[0];
    }
    lineById(id) {
      return this.lines.find((l) => l.id === id);
    }
    activeLineIndex() {
      return Math.max(0, this.lines.findIndex((l) => l.id === this.activeLineId));
    }
    pxPerMsBase() {
      return basePxPerMs(this.timelineScale, H);
    }
    pxPerMsAt(line, now) {
      return this.pxPerMsBase() * speedAt(line, now);
    }
    cellMs() {
      return Math.max(1, 6e4 / (Number(this.meta.bpm) || 120) / Math.max(1, this.meta.hLines || 4));
    }
    quantMs(ms) {
      const c = this.cellMs(), off = +this.meta.bpmOffsetMs || 0;
      return Math.round(Math.round((ms - off) / c) * c + off);
    }
    quantizeX(sx) {
      const p = clamp(sx / W, 0, 1), cell = 1 / Math.max(1, this.meta.vLines || 8);
      const q = clamp(Math.round(p / cell), 0, this.meta.vLines || 8) * cell;
      return q * 2 - 1;
    }
    rawPosX(sx) {
      return clamp(sx / W * 2 - 1, -1, 1);
    }
    posXFromLocal(xl) {
      const halfW = W / 2;
      if (this.smoothMove) return clamp(xl / halfW, -1, 1);
      const cell = W / Math.max(1, this.meta.vLines || 8);
      const q = Math.round((xl + halfW) / cell) * cell - halfW;
      return clamp(q / halfW, -1, 1);
    }
    getIndex(lineId) {
      if (this._idxDirty) {
        this._idxMap = /* @__PURE__ */ new Map();
        for (let i = 0; i < this.notes.length; i++) {
          const n = this.notes[i];
          let a = this._idxMap.get(n.lineId);
          if (!a) {
            a = [];
            this._idxMap.set(n.lineId, a);
          }
          a.push(i);
        }
        this._holdBackMap = /* @__PURE__ */ new Map();
        for (const [lid, a] of this._idxMap) {
          a.sort((x, y) => this.notes[x].startMs - this.notes[y].startMs);
          let hb = 0;
          for (const i of a) {
            const nn = this.notes[i];
            if (nn.type === 2) {
              const d = nn.endMs - nn.startMs;
              if (d > hb) hb = d;
            }
          }
          this._holdBackMap.set(lid, hb);
        }
        this._idxDirty = false;
      }
      return this._idxMap.get(lineId) || EMPTY;
    }
    markNotesDirty() {
      this._idxDirty = true;
      this._ovDirty = true;
      this._needFrame = true;
    }
    getOverlap() {
      if (!this._ovDirty) return this._ov;
      const ov = new Array(this.notes.length).fill(false);
      if (this.notes.length <= 2e4) {
        const last = /* @__PURE__ */ new Map();
        for (let i = 0; i < this.notes.length; i++) {
          const n = this.notes[i];
          const key = n.lineId + "|" + n.startMs + "|" + clamp(Math.trunc((n.posX + 1) * 1e3), 0, 2e3);
          const prev = last.get(key);
          if (prev !== void 0) ov[prev] = true;
          last.set(key, i);
        }
      }
      this._ov = ov;
      this._ovDirty = false;
      return ov;
    }
    lowerBound(order, t) {
      let lo = 0, hi = order.length;
      while (lo < hi) {
        const m = lo + hi >> 1;
        if (this.notes[order[m]].startMs < t) lo = m + 1;
        else hi = m;
      }
      return lo;
    }
    upperBound(order, t) {
      let lo = 0, hi = order.length;
      while (lo < hi) {
        const m = lo + hi >> 1;
        if (this.notes[order[m]].startMs <= t) lo = m + 1;
        else hi = m;
      }
      return lo;
    }
    // ================================================================ 变换（含判定线关键帧编辑覆盖）
    frameOf(line, now, out = [0, 0, 0], depth = 0) {
      let p;
      if (this.lineEditActive && line.id === this.activeLineId && this.kfEditTime >= 0) {
        const kf = lineCache(line).kfs.find((k) => k.timeMs === this.kfEditTime);
        p = kf ? [kf.moveX, kf.moveY, kf.rotate] : [line.moveX, line.moveY, line.rotate];
      } else p = poseOf(line, now);
      return this._frameFromPose(line, p, now, out, depth);
    }
    _frameFromPose(line, p, now, out, depth) {
      const tx = p[0] * W / 2;
      const ty = H * (line.posPct / 100) - H / 2 + p[1] * H / 2;
      let cx = W / 2 + tx, cy = H / 2 + ty, rot = p[2];
      const fid = line.fatherId;
      if (fid >= 0 && fid !== line.id && depth < 8) {
        const par = this.lineById(fid);
        if (par) {
          const fp = this.frameOf(par, now, [0, 0, 0], depth + 1);
          const a = fp[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
          cx = fp[0] + tx * c + ty * s;
          cy = fp[1] - tx * s + ty * c;
          if (line.rotWithFather) rot += fp[2];
        }
      }
      out[0] = cx;
      out[1] = cy;
      out[2] = rot;
      return out;
    }
    scaleOf(line, now, out = [1, 1]) {
      if (this.lineEditActive && line.id === this.activeLineId && this.kfEditTime >= 0) {
        const kf = lineCache(line).kfs.find((k) => k.timeMs === this.kfEditTime);
        if (kf) {
          out[0] = kf.scaleX;
          out[1] = kf.scaleY;
          return out;
        }
      }
      return scaleAt(line, now, out);
    }
    effectiveBufferKf(line, t) {
      if (this.lineEditActive && line.id === this.activeLineId && this.kfEditTime >= 0) {
        const kf = lineCache(line).kfs.find((k) => k.timeMs === this.kfEditTime);
        if (kf) return kf;
      }
      const kfs = lineCache(line).kfs;
      let hit = null;
      for (const k of kfs) if (k.timeMs <= t) hit = k;
      else break;
      return hit;
    }
    localY(line, n, noteMs, now) {
      return noteLocalY(line, n, noteMs, now, this.timelineScale, H);
    }
    distPx(line, n, noteMs, now) {
      return noteDistPx(line, n, noteMs, now, this.timelineScale, H);
    }
    noteScreenPos(n, now, lcX, lcY, rot, out = [0, 0]) {
      const l = this.lineOf(n);
      const a = -rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const xl = n.posX * W / 2 * noteXFactor(l, n, now);
      const yl = this.localY(l, n, n.startMs, now);
      out[0] = lcX + xl * c - yl * s;
      out[1] = lcY + xl * s + yl * c;
      return out;
    }
    distToLine(line, x, y, now) {
      const f = this.frameOf(line, now);
      const a = -f[2] * Math.PI / 180;
      return Math.abs((x - f[0]) * Math.sin(a) - (y - f[1]) * Math.cos(a));
    }
    nearestLine(x, y, now) {
      let best = this.lines[0], bd = Infinity;
      for (const l of this.lines) {
        const d = this.distToLine(l, x, y, now);
        if (d < bd) {
          bd = d;
          best = l;
        }
      }
      return best;
    }
    extraLineAt(x, y, now) {
      for (const l of this.lines) {
        if (lineKind(l) === "Normal") continue;
        const f = this.frameOf(l, now), sc = this.scaleOf(l, now, [1, 1]);
        if (lineKind(l) === "Image") {
          const im = this.lineTexImages.get(l.texture);
          const iw = (im ? im.naturalWidth : 300) * sc[0] * (W / 1350), ih = (im ? im.naturalHeight : 160) * sc[1] * (W / 1350);
          const a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
          const dx = x - f[0], dy = y - f[1], lx = dx * c - dy * s, ly = dx * s + dy * c;
          if (Math.abs(lx) <= iw / 2 && Math.abs(ly) <= ih / 2) return l;
        } else {
          if (this.distToLine(l, x, y, now) < dp(44)) return l;
        }
      }
      return null;
    }
    getNow(perf = performance.now()) {
      if (this.editSeekTargetMs !== null) return this.editSeekTargetMs;
      if (this.seekPreviewMs !== null) return this.seekPreviewMs;
      return this.audio.currentMs(perf);
    }
    durationMs() {
      return this.audio.durationMs || 0;
    }
    // ================================================================ 撤销 / 重做
    snapshot() {
      const lines = this.lines.map((l) => {
        const c = deepClone(l);
        delete c._texBlob;
        c._cache = null;
        return c;
      });
      let refs = 0;
      for (const l of lines) refs += l.keyframes.length;
      return {
        lines,
        notes: this.notes.map((n) => ({ ...n })),
        clipEntries: deepClone(this.clipEntries),
        noiseAreas: deepClone(this.noiseAreas),
        videos: deepClone(this.videos),
        extraEffects: this.extraEffects,
        declaredLayers: Array.from(this.declaredLayers),
        activeLineId: this.activeLineId,
        nextLineId: this.nextLineId,
        meta: { bpm: +this.meta.bpm || 120, bpmOffsetMs: +this.meta.bpmOffsetMs || 0, hLines: this.meta.hLines || 4, vLines: this.meta.vLines || 8, speed: +this.meta.speed || 1, bpmSegments: deepClone(this.meta.bpmSegments || []) },
        _refs: refs
      };
    }
    beginTx() {
      if (!this.tx) this.tx = { snap: this.snapshot(), dirty: false };
    }
    touch() {
      if (this.tx) this.tx.dirty = true;
      this._needFrame = true;
    }
    endTx() {
      if (this.tx) {
        const t = this.tx;
        this.tx = null;
        if (t.dirty && !this._restoring) {
          this.undoStack.push(t.snap);
          const limit = 200;
          while (this.undoStack.length > limit) this.undoStack.shift();
          let refs = 0;
          for (const s of this.undoStack) refs += s._refs || 0;
          while (this.undoStack.length > 1 && refs > UNDO_SNAPSHOT_REFS) {
            const s = this.undoStack.shift();
            refs -= s._refs || 0;
          }
          this.redoStack = [];
        }
      }
      this._notifyStats();
    }
    withUndo(fn) {
      this.beginTx();
      try {
        const r = fn();
        if (r !== false) this.touch();
        return r;
      } finally {
        this.endTx();
      }
    }
    restoreSnap(s) {
      this._restoring = true;
      try {
        this.lines = s.lines.map((l) => {
          const nl = makeLine(l.id, l);
          nl._cache = null;
          return nl;
        });
        this.notes = s.notes.map((n) => ({ ...n }));
        this.clipEntries = deepClone(s.clipEntries || []);
        this.noiseAreas = deepClone(s.noiseAreas || []);
        this.videos = deepClone(s.videos || []);
        this.extraEffects = s.extraEffects || "";
        this.declaredLayers = new Set(s.declaredLayers || []);
        this.activeLineId = this.lineById(s.activeLineId) ? s.activeLineId : this.lines[0]?.id ?? 0;
        this.nextLineId = s.nextLineId || Math.max(0, ...this.lines.map((l) => l.id)) + 1;
        if (s.meta) {
          this.meta.bpm = s.meta.bpm;
          this.meta.bpmOffsetMs = s.meta.bpmOffsetMs;
          this.meta.hLines = s.meta.hLines;
          this.meta.vLines = s.meta.vLines;
          this.meta.speed = s.meta.speed;
          this.meta.bpmSegments = deepClone(s.meta.bpmSegments || []);
        }
        this.selected.clear();
        this.selectedLines.clear();
        if (this.lineEditActive && !this.lineById(this.activeLineId)) this.lineEditActive = false;
        this._idxDirty = true;
        this._ovDirty = true;
        this._needFrame = true;
      } finally {
        this._restoring = false;
      }
      this._notifyMeta();
      this._notifyStats();
      this.cb.onLinesChanged?.();
    }
    undo() {
      if (this.tx) {
        this.tx = null;
      }
      const s = this.undoStack.pop();
      if (!s) return false;
      this.redoStack.push(this.snapshot());
      while (this.redoStack.length > 200) this.redoStack.shift();
      this.restoreSnap(s);
      return true;
    }
    redo() {
      const s = this.redoStack.pop();
      if (!s) return false;
      this.undoStack.push(this.snapshot());
      while (this.undoStack.length > 200) this.undoStack.shift();
      this.restoreSnap(s);
      return true;
    }
    undoDepth() {
      return this.undoStack.length;
    }
    redoDepth() {
      return this.redoStack.length;
    }
    _notifyMeta() {
      this.cb.onMetaRestored?.(this.meta);
      this.cb.onInfo?.();
    }
    _notifyStats() {
      this.cb.onInfo?.();
      this._needFrame = true;
    }
    // ================================================================ 基础编辑操作
    addNote(n) {
      this.beginTx();
      this.notes.push(n);
      this.markNotesDirty();
      this.touch();
      this.cb.onChartChanged?.();
      return this.notes.length - 1;
    }
    setNoteRaw(i, n) {
      if (i < 0 || i >= this.notes.length) return;
      this.notes[i] = n;
      this.markNotesDirty();
      this.touch();
      this.cb.onChartChanged?.();
    }
    removeNotes(indices) {
      if (!indices || !indices.size) return;
      this.beginTx();
      const arr = Array.from(indices).filter((i) => i >= 0 && i < this.notes.length).sort((a, b) => b - a);
      if (!arr.length) return;
      for (const i of arr) this.notes.splice(i, 1);
      this.markNotesDirty();
      this.touch();
      this.selected.clear();
      this.manualHold.clear();
      this.cb.onChartChanged?.();
    }
    deleteSelected() {
      this.removeNotes(new Set(this.selected));
    }
    setActiveLine(id) {
      if (!this.lineById(id) || id === this.activeLineId) return;
      this.activeLineId = id;
      this.selectedKfTime = -1;
      this.kfEditTime = -1;
      this.cb.onLinesChanged?.();
      this.cb.onLinePose?.();
      this._needFrame = true;
    }
    invalidateAllLines() {
      for (const l of this.lines) invalidateLine(l);
      this._ovDirty = true;
    }
    _lineHasNonLinearSpeed(line) {
      const tr = speedTrackOf(line);
      for (let i = 0; i < tr.times.length; i++) if (tr.s0[i] < 0 || tr.s1[i] < 0) return true;
      return false;
    }
    _minPositiveSpeed(line) {
      let m = Infinity;
      const base = line.speed;
      if (Number.isFinite(base) && base > 1e-4) m = Math.min(m, base);
      for (const k of lineCache(line).kfs) if (k.speed > 1e-4 && k.speed < m) m = k.speed;
      return m === Infinity ? 0 : m;
    }
    // ================================================================ 播放 / 打歌
    startPlaySession(startAtMs, manual = false) {
      this.playMode = true;
      this.manualPlay = manual;
      this.resetJudged();
      this.combo = 0;
      this.maxCombo = 0;
      this.missCount = 0;
      this.hitCount = 0;
      this.goodCount = 0;
      this.playTotalNotes = this.notes.filter((n) => !n.fake).length;
      this.lastJudgeNow = startAtMs;
      this.hitFx = [];
      this.holdFx = [];
      this.manualHold.clear();
      this.noiseJams.clear();
      this.jamShakeUntil = 0;
      this.manualStartMs = Math.round(startAtMs);
      this.fingers.clear();
      this.finger = null;
      this._pinch = null;
      this._twoFingerScrub = null;
      this.closeLinePanel();
      this.closeClipPanel();
      this.lineEditActive = false;
      this.noiseEditActive = false;
      this._playEnded = false;
      this.cb.onInfo?.();
      this._needFrame = true;
    }
    stopPlaySession() {
      this.playMode = false;
      this.manualPlay = false;
      this.hitFx = [];
      this.holdFx = [];
      this.manualHold.clear();
      this.noiseJams.clear();
      this.fingers.clear();
      this.finger = null;
      this._pinch = null;
      this._twoFingerScrub = null;
      this._pauseVideos();
      this.lineEditActive = false;
      this.cb.onInfo?.();
      this._needFrame = true;
    }
    resetJudged() {
      this.judged = /* @__PURE__ */ new Set();
      this.sndScheduled = /* @__PURE__ */ new Set();
    }
    judgeHit(i, now, opts = {}) {
      if (this.judged.has(i)) return;
      const n = this.notes[i];
      if (!n) return;
      this.judged.add(i);
      if (!opts.silentCount) {
        this.hitCount++;
        this.combo++;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      }
      const off = Math.abs(now - n.startMs);
      const accuracyNote = n.type === 1 || n.type === 2;
      const goodFx = accuracyNote && off > PERFECT_MS;
      if (accuracyNote && off > PERFECT_MS) this.goodCount++;
      const l = this.lineOf(n), f = this.frameOf(l, now);
      const a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const xl = n.posX * W / 2 * noteXFactor(l, n, now);
      this.spawnHitFx(f[0] + xl * c, f[1] + xl * s, goodFx ? 1 : 0);
      if (!opts.noSound) {
        if (!this.sndScheduled.has(i)) {
          this.sndScheduled.add(i);
          this.audio.playHit(n.type);
        }
      }
      if (n.type === 2) this.holdFx.push({ idx: i, untilMs: n.endMs, tier: goodFx ? 1 : 0 });
      this._needFrame = true;
    }
    spawnHitFx(x, y, tier = 0) {
      this.hitFx.push({ x, y, at: performance.now(), tier });
      if (this.hitFx.length > 16) this.hitFx.shift();
    }
    _judgeOverlayAlpha(ms) {
      return 1;
    }
    tick(now, perf) {
      if (!this.playMode || this.editMode) return;
      if (this.manualPlay) {
        this._manualTick(now, perf);
        return;
      }
      this._updateFingerJams(now);
      if (now + 300 < this.lastJudgeNow) {
        this.resetJudged();
        this.combo = 0;
        this.maxCombo = 0;
        this.missCount = 0;
        this.goodCount = 0;
        this.hitCount = 0;
        this.manualStartMs = now;
      }
      const order = this._sortedOrder || (this._sortedOrder = this.notes.map((_, i) => i).sort((a, b) => this.notes[a].startMs - this.notes[b].startMs));
      const lo = this.lowerBound(order, now - AUTO_HIT_WINDOW_MS - 8);
      for (let k = lo; k < order.length; k++) {
        const i = order[k], n = this.notes[i];
        if (n.startMs > now) break;
        if (this.judged.has(i)) continue;
        if (n.fake) {
          if (now >= (n.type === 2 ? n.endMs : n.startMs)) this.judged.add(i);
          continue;
        }
        const age = now - n.startMs;
        if (age < 0) break;
        if (age > AUTO_HIT_WINDOW_MS) {
          this.judged.add(i);
          continue;
        }
        this.judgeHit(i, now, { noSound: false });
      }
      if (this.soundEnabled && this.audio.playing) {
        const horizon = Math.min(0.12, 0.12);
        const hiLo = this.lowerBound(order, now - 20);
        for (let k = hiLo; k < order.length; k++) {
          const i = order[k], n = this.notes[i];
          if (n.startMs > now + horizon * 1e3 + 40) break;
          if (n.fake || this.judged.has(i) || this.sndScheduled.has(i)) continue;
          if (n.startMs < now - 120) continue;
          this.sndScheduled.add(i);
          const when = this.audio.ctxTimeForMs(n.startMs);
          this.audio.playHit(n.type, when);
        }
      }
      this.lastJudgeNow = now;
    }
    // ---------------------------------------------------------------- 手动打歌
    _fingerValid(id) {
      const f = this.fingers.get(id);
      return !!(f && f.down);
    }
    _manualXHalf() {
      return Math.max(W * X_DIFF_MAX_RATIO, noteWidthPx(W, H) * 0.5);
    }
    _noteLineX(i, now) {
      const n = this.notes[i], l = this.lineOf(n), f = this.frameOf(l, now);
      const a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const xl = n.posX * W / 2 * noteXFactor(l, n, now);
      return f[0] + xl * c;
    }
    _initOrder() {
      if (!this._sortedOrder || this._sortedOrder.length !== this.notes.length) {
        this._sortedOrder = this.notes.map((_, i) => i).sort((a, b) => this.notes[a].startMs - this.notes[b].startMs);
      }
      return this._sortedOrder;
    }
    _manualCandidates(now, win) {
      const order = this._initOrder();
      const out = [];
      let lo = this.lowerBound(order, now - win);
      for (let k = lo; k < order.length; k++) {
        const i = order[k], n = this.notes[i];
        if (n.startMs > now + win) break;
        if (!n.fake && !this.judged.has(i)) out.push(i);
      }
      return out;
    }
    _manualDown(id, x, y, now) {
      if (this._fingerJammed(id)) return;
      const win = AUTO_HIT_WINDOW_MS;
      const cand = this._manualCandidates(now, win);
      const half = this._manualXHalf();
      let best = -1, bestScore = Infinity;
      for (const i of cand) {
        const n = this.notes[i];
        if (n.type !== 1 && n.type !== 2) continue;
        if (this._noteBlockedByNoise(n, now)) continue;
        const px = this._noteLineX(i, now);
        const d = Math.abs(x - px);
        if (d > half) continue;
        const score = Math.abs(n.startMs - now) + d * 0.4;
        if (score < bestScore) {
          bestScore = score;
          best = i;
        }
      }
      if (best < 0) return;
      this.judgeHit(best, now);
      if (this.notes[best].type === 2) this.manualHold.add(best);
      this._needFrame = true;
    }
    _manualMove(now) {
      const need = dp(22);
      let any = false;
      for (const f of this.fingers.values()) if (f.down && !this._fingerJammed(f.id) && f.travelX >= need && now - f.moveAt <= 140) {
        any = true;
        break;
      }
      if (!any) return;
      const cand = this._manualCandidates(now, AUTO_HIT_WINDOW_MS);
      const half = this._manualXHalf();
      for (const i of cand) {
        const n = this.notes[i];
        if (n.type !== 3) continue;
        if (n.startMs - now > MANUAL_LEAD_MS) continue;
        if (this._noteBlockedByNoise(n, now)) continue;
        const px = this._noteLineX(i, now);
        for (const f of this.fingers.values()) {
          if (!f.down || this._fingerJammed(f.id) || f.travelX < need || now - f.moveAt > 140) continue;
          if (Math.abs(f.x - px) > half) continue;
          this.judgeHit(i, now);
          f.travelX = 0;
          break;
        }
      }
    }
    _manualTick(now, perf) {
      this._updateFingerJams(now);
      const win = AUTO_HIT_WINDOW_MS;
      const order = this._initOrder();
      const fromMs = now - win - 2e3, until = now - win;
      let lo = this.lowerBound(order, fromMs);
      for (let k = lo; k < order.length; k++) {
        const i = order[k], n = this.notes[i];
        if (n.startMs > until) break;
        if (n.startMs < this.manualStartMs) continue;
        if (!n.fake && !this.judged.has(i)) {
          this.judged.add(i);
          this.combo = 0;
          this.missCount++;
        }
      }
      for (const i of Array.from(this.manualHold)) {
        const n = this.notes[i];
        if (!n) {
          this.manualHold.delete(i);
          continue;
        }
        if (now >= n.endMs) {
          this.manualHold.delete(i);
          continue;
        }
        const px = this._noteLineX(i, now);
        let holding = false;
        if (!this._noteBlockedByNoise(n, now)) {
          for (const f of this.fingers.values()) if (f.down && !this._fingerJammed(f.id) && Math.abs(f.x - px) <= this._manualXHalf()) {
            holding = true;
            break;
          }
        }
        if (!holding) {
          this.combo = 0;
          this.manualHold.delete(i);
          this.holdFx = this.holdFx.filter((h) => h.idx !== i);
        }
      }
      const cand = this._manualCandidates(now, win);
      for (const i of cand) {
        const n = this.notes[i];
        if (n.type !== 4) continue;
        if (n.startMs - now > MANUAL_LEAD_MS) continue;
        if (this._noteBlockedByNoise(n, now)) continue;
        const px = this._noteLineX(i, now);
        let hitId = null;
        for (const f of this.fingers.values()) if (f.down && !this._fingerJammed(f.id) && Math.abs(f.x - px) <= this._manualXHalf()) {
          hitId = f;
          break;
        }
        if (hitId) this.judgeHit(i, now);
      }
      this.lastJudgeNow = now;
      this._needFrame = true;
    }
    // ================================================================ 撤销 / 选择 / 复制粘贴 / 校准
    copySelection(cut = false) {
      const sel = Array.from(this.selected).filter((i) => i < this.notes.length).sort((a, b) => a - b);
      if (!sel.length) return 0;
      const notes = sel.map((i) => ({ ...this.notes[i] }));
      this.clipEntries.push({ notes, cut, id: ++this.clipSeq });
      if (this.clipEntries.length > 30) this.clipEntries.shift();
      if (cut) {
        this.removeNotes(new Set(sel));
      }
      this.cb.onClipChanged?.();
      return notes.length;
    }
    pasteClipboard(index = this.clipEntries.length - 1) {
      const e = this.clipEntries[index];
      if (!e || !e.notes.length) return 0;
      this.beginTx();
      const now = Math.round(this.getNow());
      const min = Math.min(...e.notes.map((n) => n.startMs));
      let added = 0;
      for (const sn of e.notes) {
        const dur = Math.max(0, sn.endMs - sn.startMs);
        const start = Math.max(0, now + (sn.startMs - min));
        const n = { ...sn, startMs: start, endMs: start + dur, lineId: this.lineById(sn.lineId) ? sn.lineId : this.activeLineId };
        this.notes.push(n);
        added++;
      }
      this.markNotesDirty();
      this.touch();
      this.endTx();
      return added;
    }
    removeClipEntry(index) {
      if (index >= 0 && index < this.clipEntries.length) {
        this.clipEntries.splice(index, 1);
        this.cb.onClipChanged?.();
      }
    }
    clearClipboard() {
      this.clipEntries = [];
      this.cb.onClipChanged?.();
    }
    countCalibratable() {
      let n = 0;
      for (const note of this.notes) if (this._calibratedTime(note, note.startMs) !== note.startMs) n++;
      return n;
    }
    _calibratedTime(note, t) {
      const c = this.cellMs(), off = +this.meta.bpmOffsetMs || 0, hl = Math.max(1, this.meta.hLines || 4);
      const idx = Math.round((t - off) / c);
      const rem = (idx % hl + hl) % hl;
      if (rem === 0) return t;
      const base = Math.round(idx / hl) * hl;
      const near = rem <= hl / 2 ? base : base + hl;
      const diff = near - idx;
      const back = Math.abs(diff) === 1 ? (idx - base === 1 || idx - near === -1) && rem === 1 ? -1 : 1 : 0;
      if (Math.abs(diff) === 1) return Math.round(near * c + off);
      return t;
    }
    autoCalibrate() {
      let changed = 0;
      this.beginTx();
      for (let i = 0; i < this.notes.length; i++) {
        const n = this.notes[i];
        const t = this._calibratedTime(n, n.startMs);
        if (t !== n.startMs) {
          const dur = n.endMs - n.startMs;
          this.notes[i] = { ...n, startMs: t, endMs: t + dur };
          changed++;
        }
      }
      if (changed) {
        this.markNotesDirty();
        this.touch();
      }
      this.endTx();
      return changed;
    }
    selectedNotes() {
      return Array.from(this.selected).filter((i) => i < this.notes.length).sort((a, b) => a - b).map((i) => this.notes[i]);
    }
    applyNoteInfo(edit) {
      if (!this.selected.size) return 0;
      let changed = 0;
      this.beginTx();
      for (const i of Array.from(this.selected)) {
        const old = this.notes[i];
        if (!old) continue;
        const n = edit({ ...old });
        if (!n) continue;
        if (JSON.stringify(n) === JSON.stringify(old)) continue;
        this.notes[i] = n;
        changed++;
      }
      if (changed) {
        this.markNotesDirty();
        this.touch();
      }
      this.endTx();
      return changed;
    }
    deleteSelectionByPanel() {
      const n = this.selected.size;
      if (!n) return 0;
      this.beginTx();
      this.deleteSelected();
      this.touch();
      this.endTx();
      return n;
    }
    mirrorSelection() {
      return this.applyNoteInfo((n) => ({ ...n, posX: clamp(-n.posX, -1, 1) }));
    }
    selectionAnchor(now) {
      if (!this.selected.size) return null;
      let sx = 0, sy = 0, cnt = 0;
      for (const i of this.selected) {
        const n = this.notes[i];
        if (!n) continue;
        const l = this.lineOf(n), f = this.frameOf(l, now);
        const p = this.noteScreenPos(n, now, f[0], f[1], f[2]);
        sx += p[0];
        sy += p[1];
        cnt++;
      }
      return cnt ? [sx / cnt, sy / cnt] : null;
    }
    // ================================================================ 判定线 / 关键帧操作
    addLineAtScreenY(sy) {
      this.beginTx();
      const src = this.activeLine;
      const l = makeLine(this.nextLineId++, {
        posPct: clamp(Math.round(sy / H * 100), 0, 100),
        speed: src.speed,
        alpha: 1,
        zOrder: src.zOrder,
        name: nextLineName(this.lines, "Normal")
      });
      this.lines.push(l);
      this.activeLineId = l.id;
      this.selectedLines.clear();
      this.selectedKfTime = -1;
      this.touch();
      this.endTx();
      this.cb.onLinesChanged?.();
      this.cb.onLinePose?.();
      return l;
    }
    addLineSmart() {
      const used = this.lines.map((l) => l.posPct).sort((a, b) => a - b);
      let bestGap = -1, bestPct = 50, prev = 0;
      for (const p of [...used, 100]) {
        const gap = p - prev;
        if (gap > bestGap) {
          bestGap = gap;
          bestPct = (prev + p) / 2;
        }
        prev = p;
      }
      return this.addLineAtScreenY(H * bestPct / 100);
    }
    addTextLine(text) {
      this.beginTx();
      const l = makeLine(this.nextLineId++, { posPct: 50, speed: 1, alpha: 1, name: nextLineName(this.lines, "Text"), lineText: String(text ?? ""), zOrder: this.activeLine.zOrder || 0 });
      this.lines.push(l);
      this.activeLineId = l.id;
      this.selectedLines.clear();
      this.touch();
      this.endTx();
      this.cb.onLinesChanged?.();
      this.cb.onLinePose?.();
      return l;
    }
    addImageLine(name, blob) {
      return new Promise((resolve) => {
        const im = new Image();
        const url = URL.createObjectURL(blob);
        im.onload = () => {
          this.beginTx();
          const s = clamp(1350 / im.naturalWidth, 0.02, 20);
          const l = makeLine(this.nextLineId++, { posPct: 50, speed: 1, alpha: 1, name: nextLineName(this.lines, "Image"), texture: name, scaleX: s, scaleY: s, zOrder: this.activeLine.zOrder || 0 });
          l._texBlob = blob;
          this.lines.push(l);
          this.activeLineId = l.id;
          this.selectedLines.clear();
          this.registerAssetTexture(name, blob);
          this.touch();
          this.endTx();
          this.cb.onLinesChanged?.();
          this.cb.onLinePose?.();
          resolve(l);
        };
        im.onerror = () => resolve(null);
        im.src = url;
      });
    }
    setLineZOrder(id, value) {
      const l = this.lineById(id);
      if (!l || !Number.isFinite(value)) return false;
      if (l.zOrder === value) return true;
      this.withUndo(() => {
        l.zOrder = value;
      });
      this.cb.onLinesChanged?.();
      return true;
    }
    /** 当前要编辑的关键帧：优先“选中的帧”，否则是此刻正在生效的那一帧；没有关键帧返回 null */
    editKfOf(l = this.activeLine, now = this.getNow()) {
      if (!l) return null;
      const kfs = lineCache(l).kfs;
      if (!kfs.length) return null;
      if (this.kfEditTime >= 0) {
        const k = kfs.find((q) => q.timeMs === this.kfEditTime);
        if (k) return k;
      }
      let hit = kfs[0];
      for (const k of kfs) {
        if (k.timeMs <= now + 1e-6) hit = k;
        else break;
      }
      return hit;
    }
    activeTextLine() {
      const l = this.activeLine;
      return l && lineKind(l) === "Text" ? l : null;
    }
    setActiveLineProp(prop, value) {
      const l = this.activeLine;
      if (!l || !Number.isFinite(value)) return;
      this.beginTx();
      const kf = this.editKfOf(l, this.getNow());
      if (kf) {
        if (prop === "rotate") kf.rotate = value;
        else if (prop === "moveX") kf.moveX = clamp(value, -1, 1);
        else if (prop === "moveY") kf.moveY = clamp(value, -1, 1);
        else if (prop === "alpha") kf.alpha = clamp(value, 0, 1);
        else if (prop === "speed") kf.speed = clamp(value, 0, 100);
        else if (prop === "scale") {
          kf.scaleX = clamp(value, 0.05, 20);
          kf.scaleY = clamp(value, 0.05, 20);
        }
        invalidateLine(l);
      } else {
        if (prop === "rotate") l.rotate = value;
        else if (prop === "moveX") l.moveX = clamp(value, -1, 1);
        else if (prop === "moveY") l.moveY = clamp(value, -1, 1);
        else if (prop === "alpha") l.alpha = clamp(value, 0, 1);
        else if (prop === "speed") {
          l.speed = clamp(value, 0, 100);
          this.meta.speed = l.speed;
        } else if (prop === "scale") {
          l.scaleX = clamp(value, 0.05, 20);
          l.scaleY = clamp(value, 0.05, 20);
        }
        invalidateLine(l);
      }
      this.touch();
      this.endTx();
      this.cb.onLinePose?.();
    }
    writeLineScale(l, s, now = this.getNow()) {
      const kf = this.editKfOf(l, now);
      if (kf) {
        kf.scaleX = s;
        kf.scaleY = s;
        invalidateLine(l);
        return;
      }
      l.scaleX = s;
      l.scaleY = s;
      invalidateLine(l);
    }
    editTargetPose() {
      const l = this.activeLine;
      const kf = this.editKfOf(l);
      if (kf) return [kf.moveX, kf.moveY, kf.rotate];
      return [l.moveX, l.moveY, l.rotate];
    }
    addKeyframe() {
      const l = this.activeLine, t = Math.round(this.getNow());
      const p = poseOf(l, t), sc = scaleAt(l, t, [1, 1]);
      this.beginTx();
      l.keyframes = l.keyframes.filter((k) => k.timeMs !== t);
      l.keyframes.push({ timeMs: t, moveX: this.kfEditTime >= 0 ? this.editTargetPose()[0] : p[0], moveY: this.kfEditTime >= 0 ? this.editTargetPose()[1] : p[1], rotate: this.kfEditTime >= 0 ? this.editTargetPose()[2] : p[2], speed: speedAt(l, t), alpha: alphaAt(l, t), scaleX: sc[0], scaleY: sc[1] });
      l.keyframes.sort((a, b) => a.timeMs - b.timeMs);
      invalidateLine(l);
      this.touch();
      this.endTx();
      this.selectedKfTime = t;
      this.kfEditTime = t;
      this.cb.onLinePose?.();
      this.spawnHitFx(W / 2, H / 2, 0);
    }
    focusLineForEdit(id) {
      const l = this.lineById(id);
      if (!l) return;
      this.setActiveLine(id);
      if (this.playMode) return;
      this.selectedLines.add(id);
      if (!this.editMode) this.cb.onRequestPause?.();
      this.editMode = true;
      this.lineEditActive = true;
      this.lineEditHand = 0;
      this.kfEditTime = -1;
      this.selectedKfTime = -1;
      const kfs = lineCache(l).kfs;
      if (kfs.length) {
        const now = this.getNow();
        let best = kfs[0], bd = Math.abs(best.timeMs - now);
        for (const k of kfs) {
          const d = Math.abs(k.timeMs - now);
          if (d < bd) {
            bd = d;
            best = k;
          }
        }
        const maxMs = this.durationMs() > 0 ? this.durationMs() : best.timeMs;
        this.seekTo(Math.max(0, Math.min(maxMs, best.timeMs)));
      }
      this.cb.onLineEdit?.(true);
      this.cb.onLinesChanged?.();
      this.cb.onLinePose?.();
      this.invalidate();
    }
    closeLineEdit() {
      if (!this.lineEditActive) return;
      this.lineEditActive = false;
      this.lineEditHand = 0;
      this.selectedKfTime = -1;
      this.kfEditTime = -1;
      this.cb.onLineEdit?.(false);
      this.cb.onLinePose?.();
      this.invalidate();
    }
    seekTo(ms) {
      const dur = this.durationMs();
      const maxP = dur > 0 ? Math.max(0, dur - 1) : 6e5;
      const c = clamp(Math.round(ms), 0, maxP);
      this.editSeekTargetMs = null;
      this.seekPreviewMs = null;
      this.audio.seek(c);
      this.cb.onSeeked?.(c);
      this._needFrame = true;
      this.cb.onInfo?.();
    }
    // ================================================================ 鼠标 / 指针事件（左键 = 单指触屏）
    _attach() {
      const c = this.canvas;
      c.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        this.audio.ensure();
        const p = this._pt(e);
        try {
          c.setPointerCapture?.(e.pointerId);
        } catch (_) {
        }
        this._onPointerDown(p.x, p.y, e);
      });
      c.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    _pt(e) {
      const r = this.canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
    }
    _eventPerf(e) {
      const now = performance.now();
      let ts = e.timeStamp;
      if (!Number.isFinite(ts) || ts > now + 2 || now - ts > 250) ts = now;
      return ts;
    }
    _eventNow(e) {
      return this.audio.currentMs(this._eventPerf(e));
    }
    _addWinListeners() {
      window.addEventListener("pointermove", this._pointerMoveBound);
      window.addEventListener("pointerup", this._pointerUpBound);
      window.addEventListener("pointercancel", this._pointerUpBound);
    }
    _onPointerDown(x, y, e) {
      const pid = e.pointerId ?? 1;
      const perf = this._eventPerf(e);
      const now = this.seekPreviewMs !== null ? this.seekPreviewMs : this.editSeekTargetMs !== null ? this.editSeekTargetMs : this.audio.currentMs(perf);
      if (this.panelOpen || this.clipOpen) {
        this.closeLinePanel();
        this.closeClipPanel();
        return;
      }
      if (this.playMode && !this.editMode) {
        if (this.inPauseButton(x, y)) {
          const real = performance.now();
          if (real - this.lastPauseTapReal <= 1e3) {
            this.lastPauseTapReal = 0;
            this.cb.onPauseTap?.();
          } else this.lastPauseTapReal = real;
          return;
        }
        const f2 = { id: pid, down: true, x, y, travelX: 0, moveAt: 0, lastX: x };
        this.fingers.set(pid, f2);
        this._updateFingerJams(now);
        if (this.manualPlay) this._manualDown(pid, x, y, now);
        this._addWinListeners();
        return;
      }
      if (this.editMode) {
        if (this.finger && this.finger.active) {
          const near = performance.now() - this.finger.downReal <= 200;
          if (near && this.pinchEnabled && !this.lineEditActive && !this.noiseEditActive && !this.noiseCreatePending) {
            this._pinch = { id2: pid, dist: Math.max(1, Math.hypot(x - this.finger.curX, y - this.finger.curY)), scale0: this.timelineScale };
            this.finger.active = false;
            this.finger.mode = 0;
          } else if (!this.lineEditActive && !this.noiseEditActive && !this.noiseCreatePending) {
            this._twoFingerScrub = { id2: pid, prevY: y, baseMs: this.getNow() };
            this.finger.active = false;
            this.finger.mode = 0;
            this.finger.gestureCancel = true;
          }
          return;
        }
        this.beginTx();
        this._activePid = pid;
        this.finger = { downReal: performance.now(), downX: x, downY: y, curX: x, curY: y, prevY: y, active: true, mode: 0, targetNote: -1, groupOrigin: null, moved: false, willDelete: false, lineDown: false, lineNear: false, downLineId: this.activeLineId, lineId: this.activeLineId, blockedKind: null, above: true, scrubAcc: 0, edge: 0 };
        this._addWinListeners();
        if (this.noiseCreatePending) {
          this._noiseCreateDown(x, y, now);
          this._needFrame = true;
          this.invalidate();
          return;
        }
        if (this.noiseEditActive) {
          this._noiseEditDown(x, y, now);
          this._needFrame = true;
          this.invalidate();
          return;
        }
        if (this.lineEditActive) this._lineEditDown(x, y, now);
        else this._editDown(x, y, now);
        this.invalidate();
        return;
      }
      if (this.fullMode) {
        this.beginTx();
        this._activePid = pid;
        this.finger = { downReal: performance.now(), downX: x, downY: y, curX: x, curY: y, active: true, mode: 6, moved: false, chainCell: -1, lineId: this.activeLineId, above: true };
        this.fingers.set(pid, this.finger);
        this._placeFeedback(x, y, this.pass);
        this._addWinListeners();
        this.invalidate();
        return;
      }
      this.beginTx();
      const f = { id: pid, downReal: performance.now(), downPlay: now, downX: x, downY: y, curX: x, curY: y, active: true, lastFillSlot: -1, lineId: this.activeLineId, above: true };
      if (this.reverseEnabled) {
        const l = this.activeLine, fr = this.frameOf(l, now), a = fr[2] * Math.PI / 180;
        const yl = (x - fr[0]) * Math.sin(a) + (y - fr[1]) * Math.cos(a);
        f.above = yl < 0;
      }
      this.fingers.set(pid, f);
      this._placeFeedback(x, y, this.pass);
      if (this.pass !== 4) {
        const q = this.quantMs(f.downPlay);
        this.addNote(makeNote(passType(this.pass), q, q, this.quantizeX(x), this.pass, f.lineId, f.above, { fake: this.ghostPlace }));
        f.lastFillSlot = Math.round((q - (+this.meta.bpmOffsetMs || 0)) / this.cellMs());
      }
      this._addWinListeners();
      this.invalidate();
    }
    _onPointerMove(e) {
      e.preventDefault();
      const pid = e.pointerId ?? 1;
      const p = this._pt(e);
      if (this._pinch && pid === this._pinch.id2) {
        const f = this.finger;
        if (f) {
          const d = Math.hypot(p.x - f.curX, p.y - f.curY);
          const sc = clamp(this._pinch.scale0 * d / Math.max(1, this._pinch.dist), 0.01, 100);
          this.timelineScale = sc;
          this.cb.onScale?.(sc);
          this._needFrame = true;
        }
        return;
      }
      if (this._twoFingerScrub && pid === this._twoFingerScrub.id2 && this.editMode) {
        const s = this._twoFingerScrub;
        const dy = p.y - s.prevY;
        s.prevY = p.y;
        const line = this.activeLine;
        const sp = Math.max(0.5, Math.abs(speedAt(line, this.getNow())));
        const pxPerMs = Math.max(4e-3, this.pxPerMsBase() * sp);
        const cur = this.editSeekTargetMs !== null ? this.editSeekTargetMs : s.baseMs;
        const dur = this.durationMs();
        const maxP = dur > 0 ? Math.max(0, dur - 1) : 6e5;
        this.editSeekTargetMs = clamp(cur + dy / pxPerMs, 0, maxP);
        this._needFrame = true;
        return;
      }
      if (this.editMode && pid !== this._activePid) return;
      if (this.fullMode && !this.editMode && pid !== this._activePid) return;
      const perf = this._eventPerf(e);
      const now = this.editSeekTargetMs !== null ? this.editSeekTargetMs : this.playMode && !this.editMode ? this.audio.currentMs(perf) : this.getNow(perf);
      this._onMove(p.x, p.y, e, now);
    }
    _onPointerUp(e) {
      const pid = e.pointerId ?? 1;
      const p = this._pt(e);
      if (this._pinch && pid === this._pinch.id2) {
        this._pinch = null;
        this.finger = null;
        this._activePid = null;
        this.fingers.clear();
        this.endTx();
        this._needFrame = true;
        this.invalidate();
        return;
      }
      if (this._twoFingerScrub && pid === this._twoFingerScrub.id2) {
        this._twoFingerScrub = null;
        if (this.editMode && this.editSeekTargetMs !== null) {
          const t = this.editSeekTargetMs;
          this.editSeekTargetMs = null;
          this.seekTo(t);
        }
        const f = this.finger;
        if (f) {
          f.active = false;
          f.mode = 0;
        }
        return;
      }
      if (this.editMode && pid !== this._activePid) return;
      const perf = this._eventPerf(e);
      const now = this.editSeekTargetMs !== null ? this.editSeekTargetMs : this.playMode && !this.editMode ? this.audio.currentMs(perf) : this.getNow(perf);
      this._onUp(p.x, p.y, e, now);
      if (this.editMode || this.playMode || this.fullMode || !this.fingers.size) {
        window.removeEventListener("pointermove", this._pointerMoveBound);
        window.removeEventListener("pointerup", this._pointerUpBound);
        window.removeEventListener("pointercancel", this._pointerUpBound);
      }
    }
    _onMove(x, y, e, now) {
      const pid = e.pointerId ?? 1;
      if (this.playMode && !this.editMode) {
        const f2 = this.fingers.get(pid);
        if (f2 && f2.down) {
          const move = Math.abs(x - f2.x);
          f2.travelX += move;
          if (move > dp(1)) f2.moveAt = now;
          f2.x = x;
          f2.y = y;
          this._updateFingerJams(now);
          if (this.manualPlay) this._manualMove(now);
        }
        this._needFrame = true;
        return;
      }
      if (this.editMode) {
        const f2 = this.finger;
        if (!f2 || !f2.active) return;
        f2.curX = x;
        f2.curY = y;
        if (this.noiseCreatePending) {
          this._noiseCreateMove(x, y);
          this._needFrame = true;
          return;
        }
        if (this.noiseEditActive) {
          this._noiseEditMove(x, y, now);
          this._needFrame = true;
          return;
        }
        if (this.lineEditActive) {
          this._lineEditMove(x, y, now);
          this._needFrame = true;
          return;
        }
        this._editMove(x, y, now);
        this._needFrame = true;
        return;
      }
      if (this.fullMode) {
        const f2 = this.finger;
        if (!f2) return;
        f2.curX = x;
        f2.curY = y;
        const held = performance.now() - f2.downReal;
        const dx = x - f2.downX, dy = y - f2.downY;
        if (f2.mode === 6) {
          if (held >= 300 && Math.abs(dx) > dp(26) && Math.abs(dy) <= Math.abs(dx)) {
            f2.mode = 8;
            this._fillDragChain(f2, now);
          }
        } else if (f2.mode === 8) this._fillDragChain(f2, now);
        this._needFrame = true;
        return;
      }
      const f = this.fingers.get(pid);
      if (f) {
        f.curX = x;
        f.curY = y;
      }
      this._needFrame = true;
    }
    _onUp(x, y, e, now) {
      const pid = e.pointerId ?? 1;
      if (this.playMode && !this.editMode) {
        this.fingers.delete(pid);
        this.noiseJams.delete(pid);
        this._needFrame = true;
        return;
      }
      if (this.editMode) {
        const f2 = this.finger;
        if (!f2 || !f2.active) {
          this.finger = null;
          this._activePid = null;
          this.endTx();
          return;
        }
        f2.curX = x;
        f2.curY = y;
        if (this.noiseCreatePending || this.noiseCreateDrag) {
          this._noiseCreateUp(x, y, now);
          this.finger = null;
          this._activePid = null;
          this._pinch = null;
          this.endTx();
          this.invalidate();
          return;
        }
        if (this.noiseEditActive) {
          this._noiseEditUp(now);
          this.finger = null;
          this._activePid = null;
          this._pinch = null;
          this.endTx();
          this.invalidate();
          return;
        }
        if (this.lineEditActive) this._lineEditUp(now);
        else this._editUp(now);
        this.finger = null;
        this._activePid = null;
        this._pinch = null;
        this.endTx();
        this.invalidate();
        return;
      }
      if (this.fullMode) {
        const f2 = this.finger;
        if (f2) this._finishFullMode(f2, now);
        this.finger = null;
        this._activePid = null;
        this.fingers.clear();
        this.endTx();
        this.invalidate();
        return;
      }
      const f = this.fingers.get(pid);
      if (!f || !f.active) {
        this.fingers.delete(pid);
        if (!this.fingers.size) this.endTx();
        return;
      }
      f.active = false;
      f.curX = x;
      f.curY = y;
      const dur = performance.now() - f.downReal;
      const upMs = this.quantMs(now);
      if (this.pass === 4) {
        const s0 = this.quantMs(f.downPlay), minLen = Math.round(this.cellMs() * 2);
        const e0 = dur >= 240 ? Math.max(upMs, s0 + minLen) : s0 + minLen;
        this.addNote(makeNote(2, s0, e0, this.quantizeX(f.downX), 4, f.lineId, f.above, { fake: this.ghostPlace }));
      } else if (dur >= 240) {
        const slot = this.cellMs();
        const curSlot = Math.round(upMs / slot);
        let sIdx = f.lastFillSlot + 1, guard = 0;
        while (sIdx <= curSlot && guard < 64) {
          const t = Math.round(sIdx * slot);
          if (t <= upMs) {
            this.addNote(makeNote(passType(this.pass), t, t, this.quantizeX(f.curX), this.pass, f.lineId, f.above, { fake: this.ghostPlace }));
            f.lastFillSlot = sIdx;
          }
          sIdx++;
          guard++;
        }
      }
      this.fingers.delete(pid);
      if (this.finger === f) this.finger = null;
      if (!this.fingers.size) {
        this.endTx();
        this.invalidate();
      }
    }
    _placeFeedback(x, y, p) {
      if (!this.audio.playing) return;
      this.spawnHitFx(x, y, 0);
      this.audio.playHit(passType(p === 4 ? 2 : p));
    }
    // ---------------------------------------------------------------- 编辑模式手势
    findNoteAt(x, y, now) {
      const ov = this.getOverlap();
      const baseHit = dp(26), noteW = noteWidthPx(W, H);
      let best = -1, bestD2 = Infinity;
      for (const l of this.lines) {
        if (!this.quickSwitch && l.id !== this.activeLineId) continue;
        const f = this.frameOf(l, now), a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        for (const i of this.getIndex(l.id)) {
          const n = this.notes[i];
          const xl = n.posX * W / 2 * noteXFactor(l, n, now), yl = this.localY(l, n, n.startMs, now);
          const px = f[0] + xl * c - yl * s, py = f[1] + xl * s + yl * c;
          const dx = x - px, dy = y - py, limit = ov[i] ? noteW * 0.85 : baseHit;
          if (Math.abs(dx) > limit || Math.abs(dy) > limit) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 <= limit * limit && d2 < bestD2) {
            bestD2 = d2;
            best = i;
          }
        }
      }
      return best;
    }
    findFrameNoteAt(x, y, now, onlySelected) {
      let best = -1, bestD = Infinity;
      const halfW = W / Math.max(1, this.meta.vLines || 8) * 0.72 * Math.max(1, this.compatMode >= 2 ? 2.4 : this.compatMode === 1 ? 1.6 : 1);
      const halfH = dp(18) * Math.max(1, this.compatMode >= 2 ? 2.4 : this.compatMode === 1 ? 1.6 : 1);
      for (const l of this.lines) {
        if (!this.quickSwitch && l.id !== this.activeLineId) continue;
        const f = this.frameOf(l, now), a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        const idx = onlySelected ? Array.from(this.selected) : this.getIndex(l.id);
        for (const i of idx) {
          const n = this.notes[i];
          if (!n || n.lineId !== l.id) continue;
          const xl = n.posX * W / 2 * noteXFactor(l, n, now), yl = this.localY(l, n, n.startMs, now);
          const px = f[0] + xl * c - yl * s, py = f[1] + xl * s + yl * c;
          if (x < px - halfW || x > px + halfW || y < py - halfH || y > py + halfH) continue;
          const d = (x - px) ** 2 + (y - py) ** 2;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
      return best;
    }
    _editDown(x, y, now) {
      const f = this.finger;
      const nearL = this.nearestLine(x, y, now);
      f.lineId = this.activeLineId;
      f.downLineId = nearL.id;
      const distLine = this.distToLine(nearL, x, y, now);
      const hitMul = this.compatMode >= 1 ? 1.6 : 1;
      const lineHalf = dp(3) + (this.compatMode >= 2 ? dp(6) : this.compatMode === 1 ? dp(3) : 0);
      f.lineDown = distLine < lineHalf;
      f.lineNear = distLine < dp(30) * hitMul;
      let hit = this.findNoteAt(x, y, now);
      if (hit < 0 && this.compatMode >= 1) {
        const fh = this.findFrameNoteAt(x, y, now, this.compatMode === 1);
        if (fh >= 0) hit = fh;
        else if (this.compatMode === 1 && this.findFrameNoteAt(x, y, now, false) >= 0) {
          f.mode = 0;
          return;
        }
      }
      const extra = hit < 0 ? this.extraLineAt(x, y, now) : null;
      if (extra) {
        f.downLineId = extra.id;
        f.lineDown = true;
        f.lineNear = true;
        this.setActiveLine(extra.id);
        f.lineId = extra.id;
        this.selected.clear();
        f.mode = 6;
        return;
      }
      if (hit < 0 && this.quickSwitch && f.lineNear) {
        this.setActiveLine(nearL.id);
        f.lineId = nearL.id;
        f.mode = 5;
        return;
      }
      if (hit >= 0 && this.notes[hit].lineId !== this.activeLineId) {
        this.setActiveLine(this.notes[hit].lineId);
        f.lineId = this.activeLineId;
      }
      if (hit >= 0) {
        if (this.selected.has(hit)) f.willDelete = true;
        else {
          this.selected.clear();
          this.selected.add(hit);
        }
        f.mode = 2;
        f.targetNote = hit;
        f.groupOrigin = new Map(Array.from(this.selected).filter((i) => this.notes[i]).map((i) => [i, { ...this.notes[i] }]));
        return;
      }
      if (this.selected.size) {
        this.selected.clear();
        f.mode = 0;
        return;
      }
      const target = this.activeLine;
      f.mode = 1;
      if (target && lineKind(target) !== "Normal") f.blockedKind = lineKind(target);
      else this._placeFeedback(x, y, this.pass);
    }
    _editMove(x, y, now) {
      const f = this.finger;
      this._updateEdgeScroll(y);
      if (f.mode === 2) {
        if (Math.abs(y - f.downY) > dp(6) || Math.abs(x - f.downX) > dp(6)) f.moved = true;
        if (!f.moved) return;
        if (this.selected.size > 1 && !f.groupDrag) {
          f.groupDrag = true;
          f.groupOrigin = new Map(Array.from(this.selected).filter((i) => this.notes[i]).map((i) => [i, { ...this.notes[i] }]));
        }
        if (f.groupDrag) {
          const o = f.groupOrigin;
          if (!o) return;
          const line = this.activeLine;
          const spPx = Math.max(4e-3, this.pxPerMsBase() * Math.max(0.5, Math.abs(speedAt(line, now))));
          const edgeShift = f.edgeExtra || 0;
          let dT, dX;
          if (this.smoothMove) {
            dT = Math.trunc((f.downY - y) / spPx) + edgeShift;
            dX = (x - f.downX) / W * 2;
          } else {
            const gridPx = Math.max(0.01, this.cellMs() * this.pxPerMsBase() * speedAt(line, now));
            const cellPx = W / Math.max(1, this.meta.vLines || 8);
            const dCells = Math.round(f.downY / gridPx) - Math.round(y / gridPx);
            dT = dCells * Math.round(this.cellMs()) + edgeShift;
            dX = (Math.round(x / cellPx) - Math.round(f.downX / cellPx)) * (2 / Math.max(1, this.meta.vLines || 8));
          }
          for (const [idx0, n0] of o) {
            if (idx0 >= this.notes.length) continue;
            const ns = Math.max(0, n0.startMs + dT), dur = Math.max(0, n0.endMs - n0.startMs);
            this.setNoteRaw(idx0, { ...n0, startMs: ns, endMs: ns + dur, posX: clamp(n0.posX + dX, -1, 1) });
          }
        } else {
          const idx0 = f.targetNote;
          if (idx0 < 0 || idx0 >= this.notes.length) return;
          const n = this.notes[idx0], ln = this.lineOf(n), fr = this.frameOf(ln, now);
          const dur = Math.max(0, n.endMs - n.startMs);
          const ang = fr[2] * Math.PI / 180;
          const dx = x - fr[0], dy = y - fr[1];
          const xl = dx * Math.cos(ang) - dy * Math.sin(ang);
          const yl = dx * Math.sin(ang) + dy * Math.cos(ang);
          const yForTime = n.above ? yl : -yl;
          const xf = Math.max(1e-6, noteXFactor(ln, n, now));
          const pos = this.smoothMove ? this.rawPosX(xl / xf + W / 2) : this.quantizeX(xl / xf + W / 2);
          const rawT = timeForDistPx(ln, n, now, yForTime, this.timelineScale, H);
          const t = this.smoothMove ? rawT : this.quantMs(rawT);
          this.setNoteRaw(idx0, { ...n, startMs: t, endMs: t + Math.max(dur, 0), posX: pos });
        }
      } else if (f.mode === 1 || f.mode === 5) {
        const canScrub = f.mode === 5 ? true : this.pass !== 4;
        if (canScrub && Math.abs(y - f.downY) > dp(8)) {
          f.mode = 3;
          f.prevY = f.downY;
          f.scrubAcc = 0;
          f.scrubRem = 0;
          this.scrubBaseMs = this.audio.currentMs();
          this.editSeekTargetMs = this.scrubBaseMs;
        }
      } else if (f.mode === 3) {
        const line = this.activeLine;
        let sp = Math.max(0.5, Math.abs(speedAt(line, now)));
        const pxPerMs = Math.max(4e-3, this.pxPerMsBase() * sp);
        const dy = y - f.prevY;
        f.prevY = y;
        f.scrubAcc += dy / pxPerMs;
        const whole = Math.round(f.scrubAcc);
        if (whole !== 0) {
          f.scrubAcc -= whole;
          const dur = this.durationMs();
          const cur = this.editSeekTargetMs !== null ? this.editSeekTargetMs : this.scrubBaseMs;
          const maxP = dur > 0 ? Math.max(0, dur - 1) : 6e5;
          this.editSeekTargetMs = clamp(cur + whole, 0, maxP);
        }
      } else if (f.mode === 4) {
        this.boxX1 = x;
        this.boxY1 = y;
        this.selectingBox = true;
        this._boxSweep(false, now);
      }
    }
    _editUp(now) {
      const f = this.finger;
      if (!f) return;
      if (f.mode === 3) {
        if (this.editSeekTargetMs !== null) {
          const t = this.editSeekTargetMs;
          this.editSeekTargetMs = null;
          this.seekTo(t);
        }
      } else if (f.mode === 4) {
        this._boxSweep(false, this.getNow());
        this.boxActive = false;
        this.selectingBox = false;
      } else if (f.mode === 2) {
        if (!f.moved) {
          if (this.noteInfoMode) {
            const anchor = this.selectionAnchor(now);
            if (anchor) this.cb.onNoteInfo?.(anchor[0], anchor[1]);
          } else if (f.willDelete) this.deleteSelected();
        }
      } else if (f.mode === 1) {
        if (f.blockedKind) {
          this.cb.onPlaceBlocked?.(f.blockedKind);
          return;
        }
        const ln = this.lineById(f.lineId) || this.nearestLine(f.downX, f.downY, now);
        const fr = this.frameOf(ln, now), lcX = fr[0], lcY = fr[1];
        const C = Math.cos(fr[2] * Math.PI / 180), S = Math.sin(fr[2] * Math.PI / 180);
        const dragging = Math.abs(f.curY - f.downY) >= dp(6);
        const placedType = this.pass === 4 ? 2 : passType(this.pass);
        const xfAt = (tMs) => Math.max(1e-6, noteXFactor(ln, makeNote(placedType, tMs, tMs, 0, this.pass, ln.id, true), now));
        const probeX = dragging ? (f.downX + f.curX) / 2 : f.curX, probeY = dragging ? (f.downY + f.curY) / 2 : f.curY;
        const ylAt = (xx, yy) => (xx - lcX) * S + (yy - lcY) * C;
        const aboveForPlace = !this.reverseEnabled ? true : ylAt(probeX, probeY) < 0;
        const sign = aboveForPlace ? 1 : -1;
        const xlAt = (xx, yy) => {
          const dx = xx - lcX, dy = yy - lcY;
          return dx * C - dy * S;
        };
        const yTime = (yy) => {
          const dx = f.downX - lcX, dy = yy - lcY;
          const yl = dx * S + dy * C;
          const probe = makeNote(placedType, 0, 0, 0, this.pass, ln.id, aboveForPlace, { speed: 1 });
          const raw = timeForDistPx(ln, probe, now, sign * yl, this.timelineScale, H);
          return this.smoothMove ? raw : this.quantMs(raw);
        };
        if (this.pass === 4 && dragging) {
          const t1 = yTime(f.downY), t2 = yTime(f.curY);
          const start = Math.min(t1, t2), end = Math.max(Math.max(t1, t2), start + Math.round(this.cellMs()));
          const pos = this.posXFromLocal(xlAt(f.downX, f.downY) / xfAt(start));
          this.addNote(makeNote(2, start, end, pos, 4, ln.id, aboveForPlace, { fake: this.ghostPlace }));
          if (this.audio.playing) this.spawnHitFx(f.curX, f.curY, 0);
        } else {
          const t = yTime(f.curY);
          const pos = this.posXFromLocal(xlAt(f.curX, f.curY) / xfAt(t));
          if (this.pass === 4) this.addNote(makeNote(2, t, t + Math.round(this.cellMs() * 2), pos, 4, ln.id, aboveForPlace, { fake: this.ghostPlace }));
          else this.addNote(makeNote(passType(this.pass), t, t, pos, this.pass, ln.id, aboveForPlace, { fake: this.ghostPlace }));
          if (this.audio.playing) this.spawnHitFx(f.curX, f.curY, 0);
        }
      }
      this.edgeScrollSpeed = 0;
      if (f.edgeExtra && this.editSeekTargetMs !== null) {
        const t = this.editSeekTargetMs;
        this.editSeekTargetMs = null;
        this.seekTo(t);
      }
    }
    // ---------------------------------------------------------------- 拖音符 / 框选贴边自动滚时间轴（autoEdgeScroll）
    /** 指针贴到上/下遮罩 → 计算时间轴滚动速度（越靠边越快），返回每帧毫秒数（正 = 向未来） */
    _updateEdgeScroll(y) {
      const topEdge = dp(98), botEdge = H - dp(102);
      let k = 0;
      if (y < topEdge) k = clamp((topEdge - y) / dp(76), 0, 1);
      else if (y > botEdge) k = -clamp((y - botEdge) / dp(76), 0, 1);
      this.edgeScrollSpeed = this.autoEdgeScroll ? k * 18 : 0;
      return this.edgeScrollSpeed;
    }
    _addEditSeek(dt) {
      if (!dt) return;
      const dur = this.durationMs();
      const maxP = dur > 0 ? Math.max(0, dur - 1) : 6e5;
      const cur = this.editSeekTargetMs !== null ? this.editSeekTargetMs : this.seekPreviewMs !== null ? this.seekPreviewMs : this.audio.currentMs();
      this.editSeekTargetMs = clamp(cur + dt, 0, maxP);
      this._needFrame = true;
    }
    /** 每帧（_loop）调用：贴边时滚动并让被拖的音符 / 框选跟着走 */
    _edgeScrollTick(perf) {
      const f = this.finger;
      if (!this.editMode || !this.edgeScrollSpeed || !f || !f.active) {
        this._edgeLastT = perf;
        return;
      }
      if (f.mode !== 2 && f.mode !== 4) {
        this._edgeLastT = perf;
        return;
      }
      const realDt = clamp(perf - (this._edgeLastT || perf), 0, 66);
      this._edgeLastT = perf;
      const dt = this.edgeScrollSpeed * 18 * realDt / 16.667 * 0.5;
      if (!dt) return;
      this._addEditSeek(dt);
      f.edgeExtra = (f.edgeExtra || 0) + dt;
      if (f.mode === 2) {
        if (f.groupDrag) {
        } else {
          const idx = f.targetNote;
          const n = idx >= 0 ? this.notes[idx] : null;
          if (n) {
            const dur = Math.max(0, n.endMs - n.startMs);
            const ns = Math.max(0, Math.round(n.startMs + dt));
            this.setNoteRaw(idx, { ...n, startMs: ns, endMs: ns + dur });
          }
        }
      } else if (f.mode === 4 && perf - this._edgeSweepAt >= 40) {
        this._edgeSweepAt = perf;
        this.boxX1 = f.curX;
        this.boxY1 = f.curY;
        this._boxSweep(false, this.getNow());
      }
      this._needFrame = true;
    }
    _boxSweep(clear, now) {
      const x0 = Math.min(this.boxX0, this.boxX1), x1 = Math.max(this.boxX0, this.boxX1);
      const y0 = Math.min(this.boxY0, this.boxY1), y1 = Math.max(this.boxY0, this.boxY1);
      if (clear) this.selected.clear();
      for (const l of this.lines) {
        if (!this.highlightAllLines && l.id !== this.activeLineId) continue;
        const f = this.frameOf(l, now), a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        const idx = this.getIndex(l.id);
        for (const i of idx) {
          const n = this.notes[i];
          const xl = n.posX * W / 2 * noteXFactor(l, n, now), yl = this.localY(l, n, n.startMs, now);
          const nx = f[0] + xl * c - yl * s, ny = f[1] + xl * s + yl * c;
          if (nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1) this.selected.add(i);
        }
      }
    }
    // 每帧调用：长按 0.5s 生效（框选膨胀 / 判定线编辑）
    _tickLongPress(nowReal) {
      const f = this.finger;
      if (f && f.active && this.editMode && !this.lineEditActive && (f.mode === 1 || f.mode === 2 || f.mode === 6) && !f.moved) {
        const moved = Math.abs(f.curY - f.downY) > dp(6) || Math.abs(f.curX - f.downX) > dp(6);
        if (!moved && nowReal - f.downReal >= 500) {
          if (f.lineDown) {
            this.focusLineForEdit(f.downLineId);
            f.lineDown = false;
            f.mode = 0;
          } else {
            this.boxActive = true;
            this.boxStartedAt = nowReal;
            this.boxX0 = f.downX;
            this.boxY0 = f.downY;
            this.boxX1 = f.downX;
            this.boxY1 = f.downY;
            this.selected.clear();
            this.selectingBox = false;
            f.mode = 4;
          }
        }
      }
      if (!this.editMode && !this.fullMode && !this.playMode || !this.editMode && !this.fullMode && this.playMode && !this.manualPlay) {
        if (this.pass !== 4) for (const g of this.fingers.values()) {
          if (!g || !g.active || performance.now() - g.downReal < 240) continue;
          const slot = this.cellMs(), off = +this.meta.bpmOffsetMs || 0;
          const curSlot = Math.round((this.getNow() - off) / slot);
          let s = g.lastFillSlot + 1, guard = 0;
          while (s <= curSlot && guard < 64) {
            const t = Math.round(s * slot + off);
            this.addNote(makeNote(passType(this.pass), t, t, this.quantizeX(g.curX), this.pass, g.lineId, g.above, { fake: this.ghostPlace }));
            g.lastFillSlot = s;
            s++;
            guard++;
          }
        }
      }
      if (this.boxActive && nowReal - this.boxStartedAt > 300) this.boxActive = false;
    }
    _fillDragChain(f, now) {
      const cellW = 2 / Math.max(1, this.meta.vLines || 8);
      const cellOf = (x) => clamp(Math.round((this.quantizeX(x) + 1) / cellW), 0, this.meta.vLines || 8);
      const baseQ = this.quantMs(f.downPlay), step = Math.max(1, Math.round(this.cellMs()));
      let lastT = f.lastFillSlot >= 0 ? f.lastFillSlot : baseQ;
      if (f.chainCell < 0) {
        const start = cellOf(f.downX);
        this.addNote(makeNote(4, baseQ, baseQ, -1 + start * cellW, 2, f.lineId, true, { fake: this.ghostPlace }));
        f.chainCell = start;
        f.lastFillSlot = baseQ;
        lastT = baseQ;
      }
      const cur = cellOf(f.curX);
      if (cur === f.chainCell) return;
      const dir = cur > f.chainCell ? 1 : -1;
      let c = f.chainCell + dir;
      let guard = 0;
      while (guard++ < 128) {
        let q = this.quantMs(now);
        if (q < lastT + step) q = lastT + step;
        this.addNote(makeNote(4, q, q, -1 + c * cellW, 2, f.lineId, true, { fake: this.ghostPlace }));
        lastT = q;
        if (c === cur) break;
        c += dir;
      }
      f.chainCell = cur;
      f.lastFillSlot = lastT;
    }
    _finishFullMode(f, now) {
      const held = performance.now() - f.downReal;
      const dx = f.curX - f.downX, dy = f.curY - f.downY, dist = Math.hypot(dx, dy);
      const q = this.quantMs(f.downPlay);
      if (f.mode === 8) {
      } else if (held >= 300) this.addNote(makeNote(2, q, q + Math.max(150, held), this.quantizeX(f.downX), 4, f.lineId, true, { fake: this.ghostPlace }));
      else if (dist >= dp(30) && held < 320) this.addNote(makeNote(3, q, q, this.quantizeX(f.curX), 3, f.lineId, true, { fake: this.ghostPlace }));
      else this.addNote(makeNote(1, q, q, this.quantizeX(f.downX), 1, f.lineId, true, { fake: this.ghostPlace }));
    }
    // ---------------------------------------------------------------- 判定线编辑手势
    inPauseButton(x, y) {
      return x >= dp(4) && x <= dp(44) && y >= dp(16) && y <= dp(56);
    }
    _lineEditDown(x, y, now) {
      const f = this.finger;
      const l = this.activeLine;
      const c = this.frameOf(l, now);
      f.mode = 0;
      f.lineEditHand = 0;
      if (Math.abs(x - c[0]) < dp(36) && Math.abs(y - c[1]) < dp(36)) {
        this.lineEditHand = 1;
        return;
      }
      const arA = Math.hypot(x - (c[0] - dp(40)), y - (c[1] - dp(40))), arB = Math.hypot(x - (c[0] + dp(40)), y - (c[1] + dp(40)));
      if (arA < dp(34) || arB < dp(34)) {
        this.lineEditHand = 2;
        this.lineEditStartRot = Math.atan2(y - c[1], x - c[0]) * 180 / Math.PI;
        this.lineEditStartAng = this.editTargetPose()[2];
        return;
      }
      const sc = [Math.hypot(x - c[0], y - (c[1] - dp(96))), Math.hypot(x - c[0], y - (c[1] + dp(96))), Math.hypot(x - (c[0] - dp(96)), y - c[1]), Math.hypot(x - (c[0] + dp(96)), y - c[1])];
      if (Math.min(...sc) < dp(26)) {
        this.lineEditHand = 3;
        const s = this.scaleOf(l, now, [1, 1]);
        this.lineEditStartScale = s[0];
        this.lineEditStartDist = Math.max(dp(1), Math.hypot(x - c[0], y - c[1]));
        return;
      }
      const d1 = Math.hypot(x - (c[0] - dp(40)), y - (c[1] + dp(40))), d2 = Math.hypot(x - (c[0] + dp(40)), y - (c[1] - dp(40)));
      if (d1 < dp(26) || d2 < dp(26)) {
        this.addKeyframe();
        return;
      }
      if (x < dp(40)) {
        const kfs = lineCache(l).kfs, hitR = dp(26) * (this.compatMode >= 1 ? 1.6 : 1);
        const pxMs = this.pxPerMsAt(l, now);
        for (const k of kfs) {
          const ky = c[1] - (k.timeMs - now) * pxMs;
          if (ky < dp(30) || ky > H - dp(130)) continue;
          if (Math.abs(y - ky) < hitR) {
            if (this.selectedKfTime === k.timeMs) {
              this.withUndo(() => {
                l.keyframes = l.keyframes.filter((q) => q.timeMs !== k.timeMs);
                invalidateLine(l);
              });
              this.selectedKfTime = -1;
              this.kfEditTime = -1;
              this.cb.onLinePose?.();
            } else {
              this.selectedKfTime = k.timeMs;
              this.kfEditTime = k.timeMs;
              this.seekTo(k.timeMs);
              this.cb.onLinePose?.();
            }
            return;
          }
        }
        f.mode = 3;
        f.prevY = y;
        f.scrubAcc = 0;
        f.scrubRem = 0;
        this.scrubBaseMs = this.audio.currentMs();
        this.editSeekTargetMs = this.scrubBaseMs;
        return;
      }
      if (this.distToLine(l, x, y, now) < dp(30) * (this.compatMode >= 1 ? 1.6 : 1)) {
        this.addKeyframe();
        return;
      }
      this.closeLineEdit();
    }
    _lineEditMove(x, y, now) {
      const f = this.finger;
      const l = this.activeLine;
      if (f.mode === 3) {
        const pxPerMs = Math.max(4e-3, this.pxPerMsBase() * Math.max(0.5, Math.abs(speedAt(l, now))));
        const dy = y - f.prevY;
        f.prevY = y;
        f.scrubAcc += dy / pxPerMs;
        const whole = Math.round(f.scrubAcc);
        if (whole !== 0) {
          f.scrubAcc -= whole;
          const dur = this.durationMs();
          const cur = this.editSeekTargetMs ?? this.scrubBaseMs;
          this.editSeekTargetMs = clamp(cur + whole, 0, dur > 0 ? Math.max(0, dur - 1) : 6e5);
        }
        return;
      }
      if (this.lineEditHand === 1) {
        const nx = clamp((x - W / 2) / (W / 2), -1, 1);
        const ny = clamp((y - H * (l.posPct / 100)) / (H / 2), -1, 1);
        this.beginTx();
        const kf = this.editKfOf(l, now);
        if (kf) {
          kf.moveX = nx;
          kf.moveY = ny;
          invalidateLine(l);
        } else {
          l.moveX = nx;
          l.moveY = ny;
        }
        this.touch();
        this.cb.onLinePose?.();
      } else if (this.lineEditHand === 2) {
        const c = this.frameOf(l, now);
        const ang = Math.atan2(y - c[1], x - c[0]) * 180 / Math.PI;
        const nr = this.lineEditStartAng - (ang - this.lineEditStartRot);
        this.beginTx();
        const kf = this.editKfOf(l, now);
        if (kf) {
          kf.rotate = nr;
          invalidateLine(l);
        } else l.rotate = nr;
        this.touch();
        this.cb.onLinePose?.();
      } else if (this.lineEditHand === 3) {
        const c = this.frameOf(l, now);
        const dist = Math.max(dp(1), Math.hypot(x - c[0], y - c[1]));
        const s = clamp(this.lineEditStartScale * (dist / this.lineEditStartDist), 0.05, 20);
        this.beginTx();
        this.writeLineScale(l, s, now);
        this.touch();
        this.cb.onLinePose?.();
      }
    }
    _lineEditUp(now) {
      const f = this.finger;
      if (f && f.mode === 3 && this.editSeekTargetMs !== null) {
        const t = this.editSeekTargetMs;
        this.editSeekTargetMs = null;
        this.seekTo(t);
      }
      this.lineEditHand = 0;
      this.cb.onLinePose?.();
    }
    // ================================================================ 侧边面板 / 剪贴板
    openLinePanel() {
      if (this.clipOpen) this.closeClipPanel();
      if (!this.lineEditActive) this.selectedLines.clear();
      this.panelOpen = true;
      this.panelScroll = 0;
      this.cb.onPanelState?.();
      this._needFrame = true;
    }
    closeLinePanel(keepSel = false) {
      if (!keepSel) this.selectedLines.clear();
      if (!this.panelOpen) return;
      this.panelOpen = false;
      this.cb.onPanelState?.();
      this._needFrame = true;
    }
    openClipPanel() {
      if (this.panelOpen) this.closeLinePanel();
      this.clipOpen = true;
      this.cb.onPanelState?.();
      this._needFrame = true;
    }
    closeClipPanel() {
      if (!this.clipOpen) return;
      this.clipOpen = false;
      this.cb.onPanelState?.();
      this._needFrame = true;
    }
    isSidePanelOpen() {
      return this.panelOpen || this.clipOpen;
    }
    // ================================================================ 噪域（解析 / 采样 / 编辑 / 断触）
    noiseHitIndex(px, py, now) {
      const idx = this._noiseIndex;
      idx.build(this.noiseAreas);
      const cand = idx.query(now).sort((a, b) => b - a);
      for (const i of cand) {
        const a = this.noiseAreas[i];
        if (!a || !noiseAlive(a, now)) continue;
        const sm = noiseSample(a, now, W, H);
        if (sm && noiseSampleContains(sm, px, py)) return i;
      }
      return -1;
    }
    focusNoiseForEdit(index) {
      const a = this.noiseAreas[index];
      if (!a) return;
      if (this.lineEditActive) this.closeLineEdit();
      this.noiseCreatePending = false;
      this.noiseCreateDrag = null;
      this.noiseEditActive = true;
      this.noiseEditIndex = index;
      this.noiseCorner = 0;
      this.cb.onNoiseEdit?.(true);
      this.cb.onNoiseButtons?.();
      this.cb.onNoiseInfo?.(a, this.noiseCorner);
      this.invalidate();
    }
    stopNoiseEdit() {
      if (!this.noiseEditActive && !this.noiseCreatePending) return;
      this.noiseEditActive = false;
      this.noiseEditIndex = -1;
      this.noiseCreatePending = false;
      this.noiseCreateDrag = null;
      this._noiseDrag = null;
      this.cb.onNoiseEdit?.(false);
      this.cb.onNoiseButtons?.();
      this._needFrame = true;
    }
    currentNoiseCornerXY() {
      const a = this.noiseAreas[this.noiseEditIndex];
      if (!a) return [0, 0];
      const rc = noiseRectAt(a, Math.round(this.getNow()));
      return [this.noiseCorner === 0 || this.noiseCorner === 2 ? rc[0] : rc[2], this.noiseCorner < 2 ? rc[3] : rc[1]];
    }
    _ensureNoiseRectKeys(a) {
      if (!a.rectKeys || !a.rectKeys.length) {
        const rc = noiseRectAt(a, Math.round(this.getNow()));
        a.rectKeys = [{ timeMs: 0, left: rc[0], bottom: rc[1], right: rc[2], top: rc[3] }];
      }
      if (a.tracks) a.tracks = {};
    }
    _noiseKeyAt(a, t, rc) {
      let k = a.rectKeys.find((q) => q.timeMs === t);
      if (!k) {
        const r = rc || noiseRectAt(a, t);
        k = { timeMs: t, left: r[0], bottom: r[1], right: r[2], top: r[3] };
        a.rectKeys.push(k);
        a.rectKeys.sort((x, y) => x.timeMs - y.timeMs);
      }
      return k;
    }
    addNoiseKeyframe() {
      const a = this.noiseAreas[this.noiseEditIndex];
      if (!a) return;
      this.beginTx();
      this._ensureNoiseRectKeys(a);
      const t = Math.round(this.getNow());
      const rc = noiseRectAt(a, t);
      a.rectKeys = a.rectKeys.filter((k) => k.timeMs !== t).concat([{ timeMs: t, left: rc[0], bottom: rc[1], right: rc[2], top: rc[3] }]).sort((x, y) => x.timeMs - y.timeMs);
      a.dirty = true;
      a.tracks = {};
      this.touch();
      this.endTx();
      this.cb.onNoiseInfo?.(a, this.noiseCorner);
      this.invalidate();
    }
    setNoiseCornerX(v) {
      const a = this.noiseAreas[this.noiseEditIndex];
      if (!a || !Number.isFinite(v)) return;
      this.beginTx();
      this._ensureNoiseRectKeys(a);
      const t = Math.round(this.getNow());
      const k = this._noiseKeyAt(a, t);
      if (this.noiseCorner === 0 || this.noiseCorner === 2) k.left = Math.min(v, k.right - 1);
      else k.right = Math.max(v, k.left + 1);
      a.dirty = true;
      this.touch();
      this.endTx();
      this.cb.onNoiseInfo?.(a, this.noiseCorner);
      this.invalidate();
    }
    setNoiseCornerY(v) {
      const a = this.noiseAreas[this.noiseEditIndex];
      if (!a || !Number.isFinite(v)) return;
      this.beginTx();
      this._ensureNoiseRectKeys(a);
      const t = Math.round(this.getNow());
      const k = this._noiseKeyAt(a, t);
      if (this.noiseCorner < 2) k.top = Math.max(v, k.bottom + 1);
      else k.bottom = Math.min(v, k.top - 1);
      a.dirty = true;
      this.touch();
      this.endTx();
      this.cb.onNoiseInfo?.(a, this.noiseCorner);
      this.invalidate();
    }
    toggleNoiseVisible() {
      const a = this.noiseAreas[this.noiseEditIndex];
      if (!a) return;
      a.visible = a.visible === false;
      a.dirty = true;
      this.touch();
      this.cb.onNoiseInfo?.(a, this.noiseCorner);
      this.invalidate();
    }
    toggleNoiseWarning() {
      const a = this.noiseAreas[this.noiseEditIndex];
      if (!a) return;
      a.warning = !a.warning;
      a.dirty = true;
      this.touch();
      this.cb.onNoiseInfo?.(a, this.noiseCorner);
      this.invalidate();
    }
    selectNoiseCorner(c) {
      this.noiseCorner = c;
      this.cb.onNoiseButtons?.();
      this.cb.onNoiseInfo?.(this.noiseAreas[this.noiseEditIndex], c);
      this._needFrame = true;
    }
    copyNoiseArea(index) {
      const src = this.noiseAreas[index];
      if (!src) return -1;
      const c = makeNoiseArea({ ...deepClone(src), name: (src.name || "\u566A\u57DF") + " \u526F\u672C", dirty: true, raw: null });
      this.withUndo(() => {
        this.noiseAreas.splice(index + 1, 0, c);
      });
      this.cb.onLinesChanged?.();
      this.invalidate();
      return index + 1;
    }
    removeNoiseArea(index) {
      if (!this.noiseAreas[index]) return;
      this.withUndo(() => {
        this.noiseAreas.splice(index, 1);
        if (this.noiseEditIndex === index) {
          this.stopNoiseEdit();
        } else if (this.noiseEditIndex > index) this.noiseEditIndex--;
      });
      this.cb.onLinesChanged?.();
      this.invalidate();
    }
    renameNoiseArea(index, name) {
      const a = this.noiseAreas[index];
      if (!a) return;
      this.withUndo(() => {
        a.name = String(name || "");
        a.dirty = true;
      });
      this.cb.onLinesChanged?.();
      this.invalidate();
    }
    /** 在画布上拖出一个新噪域（长按页脚「＋ 新建噪域」后进入） */
    beginNoiseCreate() {
      if (this.lineEditActive) this.closeLineEdit();
      this.stopNoiseEdit();
      this.noiseCreatePending = true;
      this.noiseCreateDrag = null;
      this.cb.onNoiseEdit?.(false);
      this.cb.onInfo?.();
      this.invalidate();
    }
    _screenToWorld(x, y) {
      const cw = chartWidthPx(W, H), chH = cw * 9 / 16;
      return [(x - W / 2) / (cw / 1350), (H / 2 - y) / (chH / 900)];
    }
    _noiseCreateDown(x, y, now) {
      this.noiseCreateDrag = { x0: x, y0: y, x1: x, y1: y };
    }
    _noiseCreateMove(x, y) {
      if (this.noiseCreateDrag) {
        this.noiseCreateDrag.x1 = x;
        this.noiseCreateDrag.y1 = y;
        this._needFrame = true;
      }
    }
    _noiseCreateUp(x, y, now) {
      const d = this.noiseCreateDrag;
      this.noiseCreateDrag = null;
      this.noiseCreatePending = false;
      if (!d) return;
      const x0 = Math.min(d.x0, x), x1 = Math.max(d.x0, x), y0 = Math.min(d.y0, y), y1 = Math.max(d.y0, y);
      if (x1 - x0 < dp(10) || y1 - y0 < dp(10)) {
        this.invalidate();
        return;
      }
      const [wl, wt] = this._screenToWorld(x0, y0), [wr, wb] = this._screenToWorld(x1, y1);
      const t = Math.round(now);
      const a = makeNoiseArea({
        name: `\u566A\u57DF ${this.noiseAreas.length + 1}`,
        left: wl,
        bottom: wb,
        right: wr,
        top: wt,
        appearMs: t,
        disappearMs: Infinity,
        intervals: [{ startMs: t, endMs: 9e15, readyFlash: 0.5 }],
        rectKeys: [{ timeMs: t, left: wl, bottom: wb, right: wr, top: wt }],
        visible: true,
        warning: false,
        dirty: true,
        raw: null
      });
      this.withUndo(() => {
        this.noiseAreas.push(a);
      });
      this.cb.onLinesChanged?.();
      this.focusNoiseForEdit(this.noiseAreas.length - 1);
    }
    /** 噪域编辑模式下的画布手势：拖四角 / 拖整块 / 点空白退出 */
    _noiseEditDown(x, y, now) {
      const a = this.noiseAreas[this.noiseEditIndex];
      if (!a) {
        this.stopNoiseEdit();
        return;
      }
      const sm = noiseSample(a, now, W, H);
      const cornerMap = [0, 1, 3, 2];
      let hitCorner = -1, best = dp(46);
      if (sm) for (let c = 0; c < 4; c++) {
        const idx = cornerMap[c];
        const d = Math.hypot(x - sm.xs[idx], y - sm.ys[idx]);
        if (d < best) {
          best = d;
          hitCorner = c;
        }
      }
      if (hitCorner >= 0) {
        this.noiseCorner = hitCorner;
        const [wx, wy] = this._screenToWorld(x, y);
        this._noiseDrag = { mode: "corner", corner: hitCorner, ox: wx - (hitCorner === 0 || hitCorner === 2 ? sm.l : sm.r), oy: wy - (hitCorner < 2 ? sm.t : sm.b), startX: x, startY: y };
        this.beginTx();
        this.cb.onNoiseButtons?.();
        this.cb.onNoiseInfo?.(a, hitCorner);
        return;
      }
      if (sm && noiseSampleContains(sm, x, y)) {
        const [wx, wy] = this._screenToWorld(x, y);
        this._noiseDrag = { mode: "move", corner: 0, start: [wx, wy], rect: noiseRectAt(a, now) };
        this.beginTx();
        return;
      }
      this.stopNoiseEdit();
    }
    _noiseEditMove(x, y, now) {
      const a = this.noiseAreas[this.noiseEditIndex];
      const d = this._noiseDrag;
      if (!a || !d) return;
      const [wx, wy] = this._screenToWorld(x, y);
      this._ensureNoiseRectKeys(a);
      const t = Math.round(now);
      const k = this._noiseKeyAt(a, t);
      if (d.mode === "corner") {
        const c = d.corner;
        if (c === 0 || c === 2) k.left = Math.min(wx, k.right - 2);
        else k.right = Math.max(wx, k.left + 2);
        if (c < 2) k.top = Math.max(wy, k.bottom + 2);
        else k.bottom = Math.min(wy, k.top - 2);
        this.noiseCorner = c;
      } else {
        const dx = wx - d.start[0], dy = wy - d.start[1];
        k.left = d.rect[0] + dx;
        k.right = d.rect[2] + dx;
        k.bottom = d.rect[1] + dy;
        k.top = d.rect[3] + dy;
      }
      a.dirty = true;
      this.touch();
      this.cb.onNoiseInfo?.(a, this.noiseCorner);
      this._needFrame = true;
    }
    _noiseEditUp() {
      if (this._noiseDrag) {
        this._noiseDrag = null;
        this.endTx();
      }
    }
    // ---------------------------------------------------------------- 噪域断触（打歌时）
    _notePosOnLine(n, now) {
      const l = this.lineOf(n), f = this.frameOf(l, now);
      const a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const xl = n.posX * W / 2 * noteXFactor(l, n, now);
      return [f[0] + xl * c, f[1] + xl * s];
    }
    _noteBlockedByNoise(n, now) {
      if (!this.noiseAreas.length) return false;
      const p = this._notePosOnLine(n, now);
      return !!noiseJammedAt(this.noiseAreas, p[0], p[1], now, W, H);
    }
    _updateFingerJams(now) {
      if (!this.noiseAreas.length) {
        if (this.noiseJams.size) this.noiseJams.clear();
        return;
      }
      let added = false;
      for (const [id, f] of this.fingers) {
        if (!f || !f.down) {
          this.noiseJams.delete(id);
          continue;
        }
        if (this.noiseJams.has(id)) continue;
        const a = noiseJammedAt(this.noiseAreas, f.x, f.y, now, W, H);
        if (a) {
          this.noiseJams.add(id);
          added = true;
        }
      }
      if (added) this._onNoiseJam(now);
    }
    _onNoiseJam(now) {
      try {
        this.audio.playJam?.();
        this.audio.duck?.(320);
      } catch (_) {
      }
      this.jamShakeUntil = performance.now() + 280;
      this._needFrame = true;
    }
    /** 手指是否被噪域掐住（手动打歌用） */
    _fingerJammed(id) {
      return this.noiseJams.has(id);
    }
    // ================================================================ 渲染主循环
    _kick() {
      if (this._raf != null) return;
      this._raf = requestAnimationFrame(this._boundLoop);
    }
    _loop(t) {
      this._raf = null;
      const perf = performance.now();
      const playing = this.audio.playing;
      if (this.playMode && !this.editMode && this.audio.isEnded(perf)) {
        if (!this._playEnded) {
          this._playEnded = true;
          this.cb.onPlayEnd?.();
        }
      }
      this._tickLongPress(perf);
      this._edgeScrollTick(perf);
      if (this._needFrame || playing || this.playMode || this.finger || this.boxActive || this.hitFx.length || this.audio.playing) {
        this._needFrame = false;
        this.render(perf);
      }
      const needMore = playing || this.playMode || this.finger || this.boxActive || this.edgeScrollSpeed !== 0 || this.hitFx.length > 0 || this.holdFx.length > 0 || this.manualHold.size > 0 || performance.now() < this.jamShakeUntil;
      if (needMore) this._kick();
    }
    render(perf = performance.now()) {
      const ctx = this.ctx;
      const s = this._backingScale || 1;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#14161E";
      ctx.fillRect(0, 0, W, H);
      const shakeLeft = this.jamShakeUntil - performance.now();
      if (shakeLeft > 0) {
        const amp = dp(5) * (shakeLeft / 280);
        ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
      }
      if (!this.lines.length) return;
      const now = this.getNow(perf);
      const realMs = perf;
      if (this.playMode && !this.editMode) this.tick(now, perf);
      const useBlur = this.playMode && !this.editMode;
      const bg = useBlur && this.bgBlur ? this.bgBlur : this.bgImage;
      if (bg) {
        const iw = bg.naturalWidth || bg.width, ih = bg.naturalHeight || bg.height;
        const sc = Math.max(W / iw, H / ih), dw = iw * sc, dh = ih * sc;
        ctx.drawImage(bg, (W - dw) / 2, (H - dh) / 2, dw, dh);
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(0, 0, W, H);
      }
      this._drawVideos(ctx, now, useBlur);
      const active = this.activeLine;
      const pxPerMs = this.pxPerMsAt(active, now);
      const cellW = W / Math.max(1, this.meta.vLines || 8);
      const noteW = noteWidthPx(W, H);
      const cMs = this.cellMs();
      const frame = this.frameOf(active, now);
      const judgeY = frame[1];
      const showH = this.gridMode === 0 || this.gridMode === 2, showV = this.gridMode === 1 || this.gridMode === 2;
      if (showH) {
        const gridPx = cMs * pxPerMs;
        const hl = Math.max(1, this.meta.hLines || 4);
        let step = 1;
        if (gridPx < dp(2)) step = hl;
        while (gridPx * step < dp(2) && step < 1e6) step *= 2;
        const stepPx = gridPx * step;
        const showBeatLabels = hl * stepPx >= dp(18);
        if (stepPx > 0.5) {
          const off = +this.meta.bpmOffsetMs || 0;
          const gi0 = Math.floor((now - off) / cMs);
          ctx.save();
          if (this.hGridRotate) {
            ctx.translate(frame[0], judgeY);
            ctx.rotate(-frame[2] * Math.PI / 180);
          }
          const drawHLine = (yy, gi, labelX) => {
            const rem = (gi % hl + hl) % hl;
            const isBeat = rem === 0;
            if (isBeat) {
              const beatNo = Math.floor(gi / hl);
              if (beatNo >= 0 && showBeatLabels) {
                ctx.font = `${dp(12)}px ${FONT}`;
                ctx.textAlign = "left";
                ctx.textBaseline = "middle";
                ctx.lineWidth = dp(3);
                ctx.strokeStyle = "rgba(0,0,0,0.867)";
                ctx.strokeText(String(beatNo), labelX, yy);
                ctx.fillStyle = "rgba(255,255,255,0.8)";
                ctx.fillText(String(beatNo), labelX, yy);
              }
              ctx.strokeStyle = "rgba(255,255,255,0.2)";
              ctx.lineWidth = dp(3);
            } else {
              ctx.strokeStyle = "rgba(255,255,255,0.102)";
              ctx.lineWidth = dp(1.5);
            }
            ctx.beginPath();
            ctx.moveTo(this.hGridRotate ? -W * 1.6 : 0, yy);
            ctx.lineTo(this.hGridRotate ? W * 1.6 : W, yy);
            ctx.stroke();
          };
          if (this.hGridRotate) {
            const half = W * 1.6;
            let gi = Math.floor(gi0 / step) * step;
            let yy = (now - off - gi * cMs) * pxPerMs;
            while (yy < H * 1.28) {
              drawHLine(yy, gi, -half + dp(5));
              gi -= step;
              yy += stepPx;
            }
            gi = Math.floor(gi0 / step) * step + step;
            yy = (now - off - gi * cMs) * pxPerMs;
            while (yy > -H * 1.28) {
              drawHLine(yy, gi, -half + dp(5));
              gi += step;
              yy -= stepPx;
            }
          } else {
            let gi = Math.floor(gi0 / step) * step;
            let yy = judgeY + (now - off - gi * cMs) * pxPerMs;
            while (yy < H + 10) {
              drawHLine(yy, gi, dp(5));
              gi -= step;
              yy += stepPx;
            }
            gi = Math.floor(gi0 / step) * step + step;
            yy = judgeY + (now - off - gi * cMs) * pxPerMs;
            while (yy > -10) {
              drawHLine(yy, gi, dp(5));
              gi += step;
              yy -= stepPx;
            }
          }
          ctx.restore();
        }
      }
      if (this.playMode && this.noiseAreas.length) this._drawNoise(ctx, now, true);
      const topH = this.hideBars ? 0 : this._maskTopH || 0, botH = this.hideBars ? 0 : this._maskBotH || 0;
      this._drawMaskBands(ctx, topH, botH);
      const multi = this.lines.length > 1;
      const dhAll = (this.playMode || this.editDoubleHint) && this.notes.length <= 5e3 ? this._computeDoubleHints(now) : null;
      const dimOthers = this.editMode && !this.playMode && (!this.highlightAllLines || this.panelOpen);
      for (let li = 0; li < this.lines.length; li++) {
        const l = this.lines[li];
        const lf = this.frameOf(l, now), lcX = lf[0], lcY = lf[1], rot = lf[2];
        const sc = this.scaleOf(l, now, [1, 1]);
        const isActive = l.id === this.activeLineId;
        const dimmed = dimOthers && !isActive;
        const editingThis = this.lineEditActive && isActive;
        const cAt = colorAt(l, now);
        let lineColor = "#ffffff";
        if (editingThis) lineColor = "#FFEB3B";
        else if (cAt !== null) lineColor = "#" + (16777216 | cAt).toString(16).slice(1);
        else if (!this.editMode || isActive) lineColor = "#ffffff";
        else if (dimmed) lineColor = "rgba(255,255,255,0.267)";
        else lineColor = "rgba(255,255,255,0.6)";
        const lineScaled = Math.abs(sc[1] - 1) > 1e-4;
        const worldStroke = lineScaled ? 76e-4 : 0.01;
        const strokeW = worldStroke * (lineScaled ? Math.abs(sc[1]) : 1) * (H / 2);
        const lineA = alphaAt(l, now);
        const lineHiddenByNeg = this.playMode && lineA < 0;
        const coverLine = l.cover && !lineHiddenByNeg;
        if (coverLine) this._drawNotesOfLine(ctx, l, now, noteW, lcX, lcY, rot, dhAll, dimmed);
        const aMul = clamp(lineA, 0, 1) * (dimmed && cAt !== null ? 0.27 : 1);
        const lineAlpha = clamp(aMul, 0, 1);
        ctx.save();
        ctx.translate(lcX, lcY);
        ctx.rotate(-rot * Math.PI / 180);
        if (lineA > 4e-3 && lineAlpha > 1e-3) {
          ctx.globalAlpha = lineAlpha;
          const kind = lineKind(l);
          if (kind === "Image") {
            const im = this.lineTexImages.get(l.texture);
            const k = W / 1350;
            if (im) {
              const iw = im.naturalWidth * sc[0] * k, ih = im.naturalHeight * sc[1] * k;
              ctx.globalAlpha = lineAlpha * (dimmed ? 0.3 : 1);
              ctx.drawImage(im, -iw / 2, -ih / 2, iw, ih);
            } else {
              ctx.globalAlpha = lineAlpha;
              ctx.strokeStyle = "rgba(255,152,0,0.533)";
              ctx.lineWidth = dp(2);
              ctx.strokeRect(-dp(160), -dp(90), dp(320), dp(180));
            }
          } else if (kind === "Text") {
            const k = W / 1350;
            const size = Math.max(dp(6), 50 * sc[1] * k);
            const txt = textAt(l, now);
            if (txt) {
              ctx.font = `${size}px ${FONT}`;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle = cAt !== null ? "#" + (16777216 | cAt).toString(16).slice(1) : "#ffffff";
              ctx.globalAlpha = lineAlpha * (dimmed ? 0.3 : 1);
              const sx = Math.abs(sc[1]) > 1e-5 ? clamp(sc[0] / sc[1], 0.05, 20) : 1;
              const st = textFxState(l.textEnterFx, l.textExitFx, l.textEnterMs, l.textExitMs, now, 0, this.durationMs() || 6e4, txt.length, this.durationMs() || 6e4);
              if (st[0] > 0 && st[1] > 0) {
                ctx.save();
                ctx.scale(sx, 1);
                ctx.globalAlpha = lineAlpha * (dimmed ? 0.3 : 1) * st[1];
                ctx.fillText(txt.substring(0, st[0]), 0, 0);
                ctx.restore();
              }
            }
          } else {
            const halfLen = this._halfLen(lcX, lcY, rot) + strokeW;
            ctx.strokeStyle = lineColor;
            ctx.lineWidth = strokeW;
            ctx.lineCap = "butt";
            ctx.beginPath();
            ctx.moveTo(-halfLen, 0);
            ctx.lineTo(halfLen, 0);
            ctx.stroke();
          }
        }
        if (this.gridMode !== 3 && lineKind(l) === "Normal") {
          const tickA = !this.editMode ? 26 : isActive ? 50 : dimmed ? 16 : 26;
          ctx.globalAlpha = 1;
          ctx.strokeStyle = `rgba(255,255,255,${(tickA / 255).toFixed(3)})`;
          ctx.lineWidth = dp(2);
          ctx.beginPath();
          for (let k = 1; k < (this.meta.vLines || 8); k++) {
            const xx = cellW * k - W / 2;
            ctx.moveTo(xx, -dp(16));
            ctx.lineTo(xx, dp(16));
          }
          ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,0.392)";
          ctx.lineWidth = dp(2);
          ctx.beginPath();
          ctx.moveTo(0, -dp(12));
          ctx.lineTo(0, dp(12));
          ctx.stroke();
          if (showV && this.editMode && (this.placeLinesAll || isActive)) {
            ctx.strokeStyle = "rgba(255,255,255,0.125)";
            ctx.lineWidth = dp(1.5);
            const cover = H * 1.2;
            ctx.beginPath();
            for (let k = 1; k < (this.meta.vLines || 8); k++) {
              const xx = cellW * k - W / 2;
              ctx.moveTo(xx, -cover);
              ctx.lineTo(xx, cover);
            }
            ctx.stroke();
          }
        }
        ctx.restore();
        ctx.globalAlpha = 1;
        if (multi && this.editMode) {
          ctx.font = `${dp(11)}px ${FONT}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.fillStyle = isActive ? "#00E5FF" : dimmed ? "rgba(255,255,255,0.251)" : "rgba(255,255,255,0.502)";
          ctx.fillText("L" + li, lcX + dp(6), lcY - dp(10));
        }
        if (!lineHiddenByNeg && !coverLine) this._drawNotesOfLine(ctx, l, now, noteW, lcX, lcY, rot, dhAll, dimmed);
      }
      ctx.globalAlpha = 1;
      if (this.lineEditActive) this._drawLineEditUi(ctx, now);
      if (this.editMode) {
        if (this.boxActive) {
          const p = clamp((realMs - this.boxStartedAt) / 300, 0, 1);
          const size = dp(150) * p;
          ctx.strokeStyle = "rgba(255,255,255,0.867)";
          ctx.lineWidth = dp(2.5);
          this._roundRect(ctx, this.boxX0 - size / 2, this.boxY0 - size / 2, size, size, dp(14) * p);
          ctx.stroke();
          ctx.fillStyle = `rgba(255,255,255,${(50 * (1 - p / 2) / 255).toFixed(3)})`;
          this._roundRect(ctx, this.boxX0 - size / 2, this.boxY0 - size / 2, size, size, dp(14) * p);
          ctx.fill();
        } else if (this.selectingBox) {
          const rx0 = Math.min(this.boxX0, this.boxX1), ry0 = Math.min(this.boxY0, this.boxY1), rx1 = Math.max(this.boxX0, this.boxX1), ry1 = Math.max(this.boxY0, this.boxY1);
          ctx.fillStyle = "rgba(255,255,255,0.251)";
          ctx.fillRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
          ctx.strokeStyle = "rgba(255,255,255,0.8)";
          ctx.lineWidth = dp(2.5);
          ctx.strokeRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
        }
        const f = this.finger;
        if (this.pass === 4 && f && f.active && f.mode === 1 && !this.lineEditActive) {
          const halfW = noteW * 0.6, ph = noteW * 0.5, y1 = f.downY, y2 = f.curY;
          if (Math.abs(y2 - y1) < dp(6)) {
            ctx.strokeStyle = "rgba(255,255,255,0.667)";
            ctx.lineWidth = dp(2);
            this._roundRect(ctx, f.downX - halfW, y1 - dp(10), halfW * 2, dp(20), dp(4));
            ctx.stroke();
          } else {
            const hold = this.assets.hold;
            ctx.globalAlpha = 110 / 255;
            if (hold) ctx.drawImage(hold, f.downX - ph, Math.min(y1, y2), ph * 2, Math.abs(y2 - y1));
            ctx.globalAlpha = 1;
            ctx.fillStyle = "rgba(255,255,255,0.667)";
            ctx.fillRect(f.downX - halfW, y1 - dp(2), halfW * 2, dp(4));
            ctx.fillRect(f.downX - halfW, y2 - dp(2), halfW * 2, dp(4));
          }
        }
      }
      this._drawHitFx(ctx, realMs);
      if (!this.editMode && this.manualPlay) {
        for (const f of this.fingers.values()) {
          if (!f.down) continue;
          const pulse = 0.5 + 0.5 * Math.sin(realMs / 110);
          ctx.fillStyle = "rgba(0,229,255,0.188)";
          ctx.beginPath();
          ctx.arc(f.x, f.y, dp(34) + dp(6) * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(0,229,255,0.8)";
          ctx.lineWidth = dp(2.5);
          ctx.beginPath();
          ctx.arc(f.x, f.y, dp(22), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      if (!this.playMode && (this.noiseOverlay || this.noiseEditActive || this.noiseEditIndex >= 0) && this.noiseAreas.length) this._drawNoise(ctx, now, false);
      if (this.playMode && !this.editMode) this._drawHud(ctx, now);
      ctx.globalAlpha = 1;
      if (this.playMode && !this.editMode && this.effects.length) this._applyEffects(ctx, now, s);
    }
    _roundRect(ctx, x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    _halfLen(lcX, lcY, rot) {
      const a = -rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const d = (x, y) => Math.abs((x - lcX) * c + (y - lcY) * s);
      return Math.max(1, d(0, 0), d(W, 0), d(0, H), d(W, H));
    }
    _drawMaskBands(ctx, topH, botH) {
      if (topH <= 1 && botH <= 1) return;
      const tail = dp(14), edge = "rgba(0,0,0,0.784)", inner = "rgba(0,0,0,0.6)";
      if (topH > 1) {
        const end = topH + tail, inn = clamp(topH / end, 0.05, 0.95);
        const g = ctx.createLinearGradient(0, 0, 0, end);
        g.addColorStop(0, edge);
        g.addColorStop(inn * 0.55, inner);
        g.addColorStop(inn, inner);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, end);
      }
      if (botH > 1) {
        const end = botH + tail, inn = clamp(botH / end, 0.05, 0.95);
        const g = ctx.createLinearGradient(0, H - end, 0, H);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(1 - inn, inner);
        g.addColorStop(1 - inn * 0.55, inner);
        g.addColorStop(1, edge);
        ctx.fillStyle = g;
        ctx.fillRect(0, H - end, W, end);
      }
    }
    _maskDimMul(sy) {
      const topH = this.hideBars ? 0 : this._maskTopH || 0, botH = this.hideBars ? 0 : this._maskBotH || 0;
      if (topH > 1 && sy < topH) return 0.5 + 0.5 * clamp(sy / topH, 0, 1);
      if (botH > 1) {
        const y0 = H - botH;
        if (sy > y0) return 1 - 0.5 * clamp((sy - y0) / botH, 0, 1);
      }
      return 1;
    }
    _computeDoubleHints(now) {
      const n = this.notes.length;
      const mark = new Array(n).fill(false);
      const order = this._initOrder();
      const span = Math.round(H / Math.max(1e-3, this.pxPerMsBase()) / Math.max(0.1, speedAt(this.activeLine, now))) + 1e3;
      const from = now - span, to = now + span, win = Math.round(this.cellMs() * 0.5);
      const live = [];
      for (let k = this.lowerBound(order, from); k < order.length; k++) {
        const i = order[k], note = this.notes[i];
        if (note.startMs > to) break;
        if (!note.fake && (!this.playMode || !this.judged.has(i))) live.push(i);
      }
      let j = 1;
      for (let a = 0; a < live.length; a++) {
        if (j <= a) j = a + 1;
        const ta = this.notes[live[a]].startMs;
        while (j < live.length && this.notes[live[j]].startMs - ta <= win) {
          mark[live[a]] = true;
          mark[live[j]] = true;
          j++;
        }
      }
      return mark;
    }
    _visibleRange(l, now) {
      const minSpd = this._minPositiveSpeed(l);
      const tr = speedTrackOf(l);
      let neg = false;
      for (let i = 0; i < tr.times.length; i++) if (tr.s0[i] < 0 || tr.s1[i] < 0) neg = true;
      if (minSpd <= 1e-4 || neg) return [0, this.getIndex(l.id).length];
      const base = this.pxPerMsBase();
      const span = Math.ceil(H * 2.4 / (base * minSpd)) + 2500;
      const idx = this.getIndex(l.id);
      const holdBack = this._holdBackMap && this._holdBackMap.get(l.id) || 0;
      const from = Math.max(0, this.lowerBound(idx, now - span - holdBack) - 1);
      const to = Math.min(idx.length, this.upperBound(idx, now + span) + 1);
      return [from, to];
    }
    _drawNotesOfLine(ctx, l, now, cellW, lcX, lcY, rot, dh, dimmed) {
      const idx = this.getIndex(l.id);
      if (!idx.length) return;
      const [from, to] = this._visibleRange(l, now);
      const ov = this.getOverlap();
      const sel = this.editMode ? this.selected : null;
      for (let k = from; k < to; k++) {
        const i = idx[k], n = this.notes[i];
        if (this.playMode && this.judged.has(i)) {
          if (n.type === 2 && !n.fake && now < n.endMs) this._drawNote(ctx, n, now, cellW, 1, !!(dh && dh[i]), l, lcX, lcY, rot, false, 0, 0);
          continue;
        }
        let alpha = 1;
        if (dimmed) alpha *= 0.3;
        if (n.fake && this.ghostShow === 1) alpha *= 0.3;
        if (!this.playMode && this.realProcess !== 0 && (this.judged.has(i) || n.startMs < now - AUTO_HIT_WINDOW_MS)) {
          if (this.realProcess === 2) continue;
          alpha *= 0.3;
        }
        const tilt = !this.playMode && !!ov[i];
        this._drawNote(ctx, n, now, cellW, alpha, !!(dh && dh[i]), l, lcX, lcY, rot, tilt);
        const needBlue = !this.playMode && this.markReverse && !n.above;
        const needGreen = !this.playMode && n.fake && this.ghostFrame;
        const isSel = sel && sel.has(i);
        if (needBlue || needGreen || isSel || tilt && this.overlapFrame && !this.playMode) {
          const pos = this.noteScreenPos(n, now, lcX, lcY, rot);
          const fh = this._noteFrameHalf(n, l, now, cellW, !!(dh && dh[i]));
          const fRot = -rot + (n.above ? 0 : 180) + (tilt ? 45 : 0);
          const hs = (p, h, rr, color, lw) => {
            ctx.save();
            ctx.translate(p[0], p[1]);
            ctx.rotate(rr * Math.PI / 180);
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
            ctx.strokeRect(-h[0], -h[1], h[0] * 2, h[1] * 2);
            ctx.restore();
          };
          if (needBlue || needGreen) {
            const fs = dp(2.5);
            hs(pos, [fh[0] + fs, fh[1] + fs], fRot, needBlue ? "#00B0FF" : "#00E676", dp(3));
            hs(pos, fh, fRot, needBlue && needGreen ? "#00B0FF" : needBlue ? "#00B0FF" : "#00E676", dp(3));
          }
          if (isSel) hs(pos, fh, fRot, "#FF5252", dp(2.5));
          if (tilt && this.overlapFrame && !this.playMode && !isSel) hs(pos, fh, fRot, "#FF9800", dp(2.5));
        }
      }
    }
    _noteFrameHalf(n, l, now, cellW, isDouble) {
      const cw = cellW * (n.size ?? 1) * ctrlSizeOf(l, n, now);
      const mh = isDouble || this.playMode ? this.mhScale[n.type] || 1 : 1;
      const nw = cw * mh;
      let hh = nw * 0.12;
      if (n.type === 1) hh = nw * 100 / 998;
      else if (n.type === 3) hh = nw * 172 / 998;
      else if (n.type === 4) hh = nw * 50 / 948;
      else {
        const y0 = this.localY(l, n, n.startMs, now), y1 = this.localY(l, n, n.endMs, now);
        hh = Math.max(Math.abs(y0 - y1) / 2, dp(4.5));
        return [Math.max(1, nw / 2) + dp(4), hh + dp(4)];
      }
      return [Math.max(1, nw / 2) + dp(4), hh + dp(4)];
    }
    _drawNote(ctx, n, now, cellW, alphaMul, isDouble, l, lcX, lcY, rotDeg, tilt, _u1, _u2) {
      isDouble = isDouble || this.playMode;
      if (this.playMode) {
        if (n.fake && now >= n.startMs && n.type !== 2) return;
        if (n.type === 2 && now >= n.endMs) return;
      }
      const xFac = noteXFactor(l, n, now);
      const cw2 = cellW * (n.size ?? 1) * ctrlSizeOf(l, n, now);
      const yStart = this.localY(l, n, n.startMs, now);
      let yEnd = yStart;
      if (n.type === 2) {
        yEnd = this.localY(l, n, n.endMs, now);
        const top = Math.min(yStart, yEnd), bot = Math.max(yStart, yEnd);
        if (top > H + 120 || bot < -H - 120) return;
      } else if (yStart > H + 120 || yStart < -H - 120) return;
      let aMul = (n.alpha ?? 1) * ctrlAlphaOf(l, n, now);
      if ((n.visibleTime ?? 999999) < n.startMs / 1e3) {
        const full = n.startMs - (n.visibleTime ?? 0) * 1e3;
        if (full > 0) aMul *= clamp(now / full, 0, 1);
      }
      const finalA = clamp(alphaMul * aMul, 0, 1);
      if (finalA <= 1e-3) return;
      const x = n.posX * W / 2 * xFac;
      const hw = cw2 * 1.6, ra = -rotDeg * Math.PI / 180, c = Math.cos(ra), s = Math.sin(ra);
      const sx0 = lcX + (x - hw) * c - yStart * s, sx1 = lcX + (x + hw) * c - yStart * s;
      const pad2 = W * 0.25;
      if (Math.max(sx0, sx1) < -pad2 || Math.min(sx0, sx1) > W + pad2) return;
      const sy = lcY + x * s + yStart * c;
      const dimMul = this._maskDimMul(sy);
      const drawA = clamp(finalA * dimMul, 0, 1);
      ctx.save();
      ctx.translate(lcX, lcY);
      ctx.rotate(-rotDeg * Math.PI / 180);
      ctx.globalAlpha = drawA;
      let img = null, nw = cw2, nh = 1, xd = x, yd = yStart;
      if (n.type === 1) {
        img = (isDouble ? this.assets.click_mh : null) || this.assets.click;
        if (isDouble) nw = cw2 * (this.mhScale[1] || 1);
        nh = nw * (img ? img.naturalHeight / img.naturalWidth : 100 / 998);
        if (!n.above) {
          ctx.translate(x, yStart);
          ctx.rotate(Math.PI);
          ctx.translate(-x, -yStart);
        }
        if (tilt) {
          ctx.translate(x, yStart);
          ctx.rotate(Math.PI / 4);
          ctx.translate(-x, -yStart);
        }
        if (n.tint >= 0) img = this.getTintedSprite(img, n.tint);
        if (img) ctx.drawImage(img, x - nw / 2, yStart - nh / 2, nw, nh);
      } else if (n.type === 3) {
        img = (isDouble ? this.assets.flick_mh : null) || this.assets.flick;
        if (isDouble) nw = cw2 * (this.mhScale[3] || 1);
        nh = nw * (img ? img.naturalHeight / img.naturalWidth : 172 / 998);
        if (!n.above) {
          ctx.translate(x, yStart);
          ctx.rotate(Math.PI);
          ctx.translate(-x, -yStart);
        }
        if (tilt) {
          ctx.translate(x, yStart);
          ctx.rotate(Math.PI / 4);
          ctx.translate(-x, -yStart);
        }
        if (n.tint >= 0) img = this.getTintedSprite(img, n.tint);
        if (img) ctx.drawImage(img, x - nw / 2, yStart - nh / 2, nw, nh);
      } else if (n.type === 4) {
        img = (isDouble ? this.assets.drag_mh : null) || this.assets.drag;
        if (isDouble) nw = cw2 * (this.mhScale[4] || 1);
        nh = nw * (img ? img.naturalHeight / img.naturalWidth : 50 / 948);
        if (!n.above) {
          ctx.translate(x, yStart);
          ctx.rotate(Math.PI);
          ctx.translate(-x, -yStart);
        }
        if (tilt) {
          ctx.translate(x, yStart);
          ctx.rotate(Math.PI / 4);
          ctx.translate(-x, -yStart);
        }
        if (n.tint >= 0) img = this.getTintedSprite(img, n.tint);
        if (img) ctx.drawImage(img, x - nw / 2, yStart - nh / 2, nw, nh);
      } else {
        img = (isDouble ? this.assets.hold_mh : null) || this.assets.hold;
        let top = Math.min(yStart, yEnd), bot = Math.max(yStart, yEnd);
        if (bot - top < dp(9)) {
          const mid = (top + bot) / 2;
          top = mid - dp(4.5);
          bot = mid + dp(4.5);
        }
        if (this.playMode) {
          if (n.above) bot = Math.min(bot, 0);
          else top = Math.max(top, 0);
        }
        const bw = cw2 * (isDouble ? this.mhScale[2] || 1 : 1);
        if (bot > top + 0.5) {
          if (!n.above) {
            ctx.translate(x, (top + bot) / 2);
            ctx.rotate(Math.PI);
            ctx.translate(-x, -(top + bot) / 2);
          }
          if (tilt) {
            ctx.translate(x, (top + bot) / 2);
            ctx.rotate(Math.PI / 4);
            ctx.translate(-x, -(top + bot) / 2);
          }
          if (n.tint >= 0) img = this.getTintedSprite(img, n.tint);
          if (img) ctx.drawImage(img, x - bw / 2, top, bw, bot - top);
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    _drawHitFx(ctx, realMs) {
      if (!this.hitFx.length) return;
      const sheet = this.sheets.hitFx;
      if (!sheet) return;
      const COLS = this.hitFxCols || HIT_FX_COLS, ROWS = this.hitFxRows || HIT_FX_ROWS, DUR = this.hitFxDuration || HIT_FX_DUR;
      const fw = sheet.naturalWidth / COLS, fh = sheet.naturalHeight / ROWS, total = COLS * ROWS;
      const size = dp(150) * (this.hitFxScale || HIT_FX_SCALE);
      for (let k = this.hitFx.length - 1; k >= 0; k--) {
        const fx = this.hitFx[k], age = realMs - fx.at;
        if (age > DUR) {
          this.hitFx.splice(k, 1);
          continue;
        }
        if (age < 0) continue;
        const idx = clamp(Math.floor(age * total / DUR), 0, total - 1);
        const col = idx % COLS, row = Math.floor(idx / COLS);
        const im = fx.tier === 0 ? this.sheets.hitFxPerfect || sheet : this.sheets.hitFxGood || sheet;
        ctx.globalAlpha = 1;
        ctx.drawImage(im, col * fw, row * fh, fw, fh, fx.x - size / 2, fx.y - size / 2, size, size);
      }
      if (this.playMode && this.holdFx.length) {
        const now = this.getNow();
        for (let k = this.holdFx.length - 1; k >= 0; k--) {
          const h = this.holdFx[k];
          const n = this.notes[h.idx];
          if (!n || now > h.untilMs) {
            this.holdFx.splice(k, 1);
            continue;
          }
          if (!this.manualHold.has(h.idx) && this.manualPlay) continue;
          const l = this.lineOf(n), f = this.frameOf(l, now);
          const a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
          const xl = n.posX * W / 2 * noteXFactor(l, n, now);
          const px = f[0] + xl * c, py = f[1] + xl * s;
          const pulse = 0.82 + 0.18 * Math.sin(now / 160);
          const size2 = dp(150) * (this.hitFxScale || HIT_FX_SCALE) * pulse, idx = Math.floor(total / 2), col = idx % COLS, row = Math.floor(idx / COLS);
          const im = h.tier === 0 ? this.sheets.hitFxPerfect || sheet : this.sheets.hitFxGood || sheet;
          ctx.globalAlpha = 215 / 255;
          ctx.drawImage(im, col * fw, row * fh, fw, fh, px - size2 / 2, py - size2 / 2, size2, size2);
        }
        ctx.globalAlpha = 1;
      }
    }
    _drawNoise(ctx, now, play) {
      if (!this.noiseAreas.length) return;
      let count = 0;
      const idx = this._noiseIndex;
      idx.build(this.noiseAreas);
      const cand = idx.query(now);
      for (let ci = 0; ci < cand.length; ci++) {
        const i = cand[ci];
        const a = this.noiseAreas[i];
        if (!a || a.visible === false) continue;
        if (!noiseAlive(a, now)) {
          if (play) continue;
        }
        const sm = noiseSample(a, now, W, H);
        if (!sm) continue;
        const xs = sm.xs, ys = sm.ys;
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
        if (maxX < 0 || minX > W || maxY < 0 || minY > H) continue;
        if (++count > 240) break;
        const intensity = play ? sm.intensity : noiseActive(a, now) ? 1 : 0;
        const active = play && sm.active;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(xs[0], ys[0]);
        for (let k = 1; k < 4; k++) ctx.lineTo(xs[k], ys[k]);
        ctx.closePath();
        if (active) {
          ctx.fillStyle = `rgba(255,40,40,${(0.16 + 0.12 * intensity).toFixed(3)})`;
          ctx.fill();
          ctx.save();
          ctx.clip();
          const bw = Math.max(6, (maxX - minX) / 22), bh = Math.max(6, (maxY - minY) / 12);
          for (let gx = minX; gx < maxX; gx += bw) for (let gy = minY; gy < maxY; gy += bh) {
            const h = Math.abs(Math.sin((gx * 12.9898 + gy * 78.233 + i * 31.7) * 0.7));
            if (h > 0.62) {
              ctx.fillStyle = h > 0.86 ? "rgba(255,60,60,0.55)" : "rgba(40,0,0,0.45)";
              ctx.fillRect(gx, gy, bw - 1, bh - 1);
            }
          }
          ctx.restore();
          ctx.shadowColor = "rgba(255,40,40,0.9)";
          ctx.shadowBlur = dp(14);
          ctx.strokeStyle = `rgba(255,70,70,${(0.65 + 0.3 * intensity).toFixed(3)})`;
        } else {
          ctx.fillStyle = a.warning ? "rgba(255,179,64,0.08)" : `rgba(120,160,255,${(0.05 + 0.25 * intensity).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = a.warning ? "rgba(255,179,64,0.7)" : intensity > 0 ? `rgba(255,150,150,${(0.4 + 0.5 * intensity).toFixed(3)})` : "rgba(150,190,255,0.55)";
        }
        ctx.lineWidth = play ? dp(2) : dp(1.5);
        ctx.setLineDash(play ? [] : [dp(6), dp(4)]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        if (!play && i === this.noiseEditIndex) {
          ctx.save();
          ctx.strokeStyle = "#FFEB3B";
          ctx.lineWidth = dp(2.5);
          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let k = 1; k < 4; k++) ctx.lineTo(xs[k], ys[k]);
          ctx.closePath();
          ctx.stroke();
          for (let k = 0; k < 4; k++) {
            ctx.fillStyle = "#FFEB3B";
            ctx.fillRect(xs[k] - dp(5), ys[k] - dp(5), dp(10), dp(10));
          }
          ctx.restore();
        }
      }
      if (!play && this.noiseCreateDrag) {
        const d = this.noiseCreateDrag;
        ctx.save();
        ctx.fillStyle = "rgba(255,60,60,0.15)";
        ctx.strokeStyle = "rgba(255,80,80,0.9)";
        ctx.lineWidth = dp(2);
        ctx.setLineDash([dp(6), dp(4)]);
        ctx.fillRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
        ctx.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
        ctx.restore();
      }
    }
    _drawLineEditUi(ctx, now) {
      const l = this.activeLine, c = this.frameOf(l, now), kfs = lineCache(l).kfs, pxMs = this.pxPerMsAt(l, now);
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(dp(40), 0);
      ctx.lineTo(dp(40), H);
      ctx.stroke();
      for (const k of kfs) {
        const ky = c[1] - (k.timeMs - now) * pxMs;
        if (ky < dp(30) || ky > H - dp(130)) continue;
        const sel = this.selectedKfTime === k.timeMs;
        const d = dp(5);
        ctx.beginPath();
        ctx.moveTo(dp(26), ky - d);
        ctx.lineTo(dp(26) + d, ky);
        ctx.lineTo(dp(26), ky + d);
        ctx.lineTo(dp(26) - d, ky);
        ctx.closePath();
        ctx.fillStyle = sel ? "#FF5252" : "#ffffff";
        ctx.fill();
        if (sel) {
          ctx.strokeStyle = "#FF5252";
          ctx.lineWidth = dp(2);
          ctx.strokeRect(dp(14), ky - dp(11), dp(24), dp(22));
        }
      }
      ctx.save();
      ctx.translate(c[0], c[1]);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = dp(2.5);
      ctx.strokeRect(-dp(18), -dp(18), dp(36), dp(36));
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(-dp(16), -dp(16), dp(4), dp(4));
      ctx.fillRect(dp(12), dp(12), dp(4), dp(4));
      for (const [ax, ay, rot] of [[-dp(40), -dp(40), 0], [dp(40), dp(40), Math.PI]]) {
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.arc(0, 0, dp(13), -Math.PI * 0.75, Math.PI * 0.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(dp(13), dp(2));
        ctx.lineTo(dp(13), -dp(6));
        ctx.lineTo(dp(6), -dp(2));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      for (const [ax, ay] of [[0, -dp(96)], [0, dp(96)], [-dp(96), 0], [dp(96), 0]]) {
        ctx.beginPath();
        ctx.moveTo(ax - dp(6), ay - dp(6));
        ctx.lineTo(ax + dp(6), ay - dp(6));
        ctx.lineTo(ax, ay + dp(6));
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-dp(40) - dp(6), dp(40) - dp(6), dp(12), dp(12));
      ctx.fillRect(dp(40) - dp(6), -dp(40) - dp(6), dp(12), dp(12));
      ctx.restore();
      ctx.font = `${dp(12)}px ${FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(`\u5224\u5B9A\u7EBF\u7F16\u8F91 \xB7 ${lineLabel(l)} \xB7 ${this.selectedKfTime >= 0 ? "\u5E27 " + (this.selectedKfTime / 1e3).toFixed(2) + "s" : "\u62D6\u52A8\u767D\u6846\u79FB\u52A8 / \u7BAD\u5934\u65CB\u8F6C\u7F29\u653E / \u70B9\u7EBF\u6253\u5E27"}`, dp(52), dp(86));
    }
    _drawHud(ctx, now) {
      const w = W, h = H;
      const bx = dp(16), by = dp(26), bw = dp(5), bh = dp(20), gap = dp(6);
      ctx.fillStyle = "rgba(255,255,255,0.902)";
      if (this.audio.playing) {
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillRect(bx + bw + gap, by, bw, bh);
      } else {
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, by + bh);
        ctx.lineTo(bx + dp(15), by + bh / 2);
        ctx.closePath();
        ctx.fill();
      }
      const dur = this.durationMs();
      if (dur > 0) {
        const p = clamp(now / dur, 0, 1), barH = dp(5), barY = dp(10);
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.fillRect(0, barY, w * p, barH);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(w * p - dp(1), barY - dp(1.5), dp(2), barH + dp(3));
      }
      let total = this.playTotalNotes || this.notes.filter((n) => !n.fake).length;
      if (this.manualPlay) {
        total = this.notes.filter((n) => !n.fake && n.startMs >= this.manualStartMs).length;
      }
      const score = total <= 0 ? 0 : Math.round(1e6 * this.hitCount / total);
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#ffffff";
      ctx.font = `${dp(32)}px ${FONT}`;
      ctx.fillText(String(score).padStart(7, "0"), w - dp(8), dp(40));
      ctx.fillStyle = "rgba(255,255,255,0.667)";
      ctx.font = `${dp(14)}px ${FONT}`;
      ctx.fillText("SCORE", w - dp(8), dp(60));
      if (this.combo >= 3) {
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        ctx.font = `${dp(32)}px ${FONT}`;
        ctx.fillText(String(this.combo), w / 2, dp(40));
        ctx.fillStyle = "rgba(255,255,255,0.667)";
        ctx.font = `${dp(14)}px ${FONT}`;
        ctx.fillText("COMBO", w / 2, dp(60));
      }
      ctx.font = `${dp(20)}px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      const baseY = h - h * 0.028, margin = w * 0.015;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      const lv = this.hudLevel || "";
      ctx.fillText("", margin, baseY);
      const maxW = w * 0.4 - (lv ? 60 : 0);
      let title = this.hudTitle || "\u672A\u547D\u540D";
      if (ctx.measureText(title).width > maxW) {
        while (title.length > 1 && ctx.measureText(title + "\u2026").width > maxW) title = title.slice(0, -1);
        title += "\u2026";
      }
      ctx.fillText(title, margin, baseY);
      if (lv) {
        ctx.textAlign = "right";
        ctx.fillText(lv, w - margin, baseY);
      }
      ctx.textBaseline = "alphabetic";
    }
  };
  var FONT = 'Roboto, "Noto Sans SC", "Microsoft YaHei", sans-serif';
  var EMPTY = [];

  // js/record-ui.js
  init_util();
  init_store();
  init_util();

  // js/pez.js
  init_util();

  // js/zipstream.js
  var SIG_EOCD = 101010256;
  var SIG_CEN = 33639248;
  var SIG_LOC = 67324752;
  var SIG_ZIP64_EOCD = 101075792;
  var SIG_ZIP64_LOC = 117853008;
  var UTF8 = new TextDecoder("utf-8");
  function u64(dv, off) {
    return dv.getUint32(off, true) + dv.getUint32(off + 4, true) * 4294967296;
  }
  function zipStreamSupported() {
    return typeof DecompressionStream === "function" && typeof Response === "function";
  }
  var ZipStream = class _ZipStream {
    /** @param {ArrayBuffer} buf */
    constructor(buf) {
      this.buf = buf;
      this.entries = /* @__PURE__ */ new Map();
      this._parse();
    }
    static async open(blobOrBuffer) {
      const buf = blobOrBuffer instanceof ArrayBuffer ? blobOrBuffer : await blobOrBuffer.arrayBuffer();
      return new _ZipStream(buf);
    }
    _parse() {
      const dv = new DataView(this.buf);
      const len = this.buf.byteLength;
      let eocd = -1;
      const min = Math.max(0, len - 22 - 65535);
      for (let i = len - 22; i >= min; i--) {
        if (dv.getUint32(i, true) === SIG_EOCD) {
          eocd = i;
          break;
        }
      }
      if (eocd < 0) throw new Error("\u4E0D\u662F\u6709\u6548\u7684 zip\uFF1A\u627E\u4E0D\u5230\u4E2D\u592E\u76EE\u5F55");
      let total = dv.getUint16(eocd + 10, true);
      let cdSize = dv.getUint32(eocd + 12, true);
      let cdOff = dv.getUint32(eocd + 16, true);
      const need64 = total === 65535 || cdSize === 4294967295 || cdOff === 4294967295;
      if (need64) {
        const loc = eocd - 20;
        if (loc < 0 || dv.getUint32(loc, true) !== SIG_ZIP64_LOC) throw new Error("ZIP64 \u7F3A\u5C11 EOCD Locator");
        const rec = u64(dv, loc + 8);
        if (rec < 0 || rec + 56 > len || dv.getUint32(rec, true) !== SIG_ZIP64_EOCD) throw new Error("ZIP64 EOCD \u65E0\u6548");
        total = u64(dv, rec + 32);
        cdSize = u64(dv, rec + 40);
        cdOff = u64(dv, rec + 48);
      }
      if (!Number.isFinite(cdSize) || !Number.isFinite(cdOff) || cdOff + cdSize > len) throw new Error("zip \u4E2D\u592E\u76EE\u5F55\u8D8A\u754C");
      let p = cdOff;
      for (let i = 0; i < total; i++) {
        if (p + 46 > len || dv.getUint32(p, true) !== SIG_CEN) break;
        const flag = dv.getUint16(p + 8, true);
        const method = dv.getUint16(p + 10, true);
        const crc = dv.getUint32(p + 16, true);
        let compSize = dv.getUint32(p + 20, true);
        let uncompSize = dv.getUint32(p + 24, true);
        const nameLen = dv.getUint16(p + 28, true);
        const extraLen = dv.getUint16(p + 30, true);
        const cmtLen = dv.getUint16(p + 32, true);
        const diskStart = dv.getUint16(p + 34, true);
        let locOff = dv.getUint32(p + 42, true);
        if (uncompSize === 4294967295 || compSize === 4294967295 || locOff === 4294967295 || diskStart === 65535) {
          let ep = p + 46 + nameLen;
          const ee = ep + extraLen;
          while (ep + 4 <= ee) {
            const hid = dv.getUint16(ep, true), hsz = dv.getUint16(ep + 2, true);
            if (hid === 1) {
              let q = ep + 4;
              if (uncompSize === 4294967295 && q + 8 <= ep + 4 + hsz) {
                uncompSize = u64(dv, q);
                q += 8;
              }
              if (compSize === 4294967295 && q + 8 <= ep + 4 + hsz) {
                compSize = u64(dv, q);
                q += 8;
              }
              if (locOff === 4294967295 && q + 8 <= ep + 4 + hsz) {
                locOff = u64(dv, q);
                q += 8;
              }
              break;
            }
            ep += 4 + hsz;
          }
        }
        const nameBytes = new Uint8Array(this.buf, p + 46, nameLen);
        let name = UTF8.decode(nameBytes);
        p += 46 + nameLen + extraLen + cmtLen;
        if (!name || name.endsWith("/")) continue;
        if (locOff + 30 > len || dv.getUint32(locOff, true) !== SIG_LOC) continue;
        const lNameLen = dv.getUint16(locOff + 26, true);
        const lExtraLen = dv.getUint16(locOff + 28, true);
        const dataStart = locOff + 30 + lNameLen + lExtraLen;
        if (dataStart + compSize > len) continue;
        this.entries.set(name, { name, flag, method, crc, compSize, uncompSize, dataStart });
      }
      if (!this.entries.size) throw new Error("zip \u5185\u6CA1\u6709\u53EF\u8BFB\u6761\u76EE");
    }
    names() {
      return Array.from(this.entries.keys());
    }
    has(name) {
      return this.entries.has(name);
    }
    info(name) {
      return this.entries.get(name) || null;
    }
    /** 取原始条目字节（不校验 CRC；JSZip 校验也只在需要时）。返回 Uint8Array */
    async bytes(name) {
      const e = this.entries.get(name);
      if (!e) throw new Error("zip \u5185\u6CA1\u6709\u6761\u76EE\uFF1A" + name);
      const raw = new Uint8Array(this.buf, e.dataStart, e.compSize);
      if (e.method === 0) return raw;
      if (e.method !== 8) throw new Error("\u4E0D\u652F\u6301\u7684 zip \u538B\u7F29\u65B9\u5F0F\uFF1A" + e.method);
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      const out = await new Response(stream).arrayBuffer();
      return new Uint8Array(out);
    }
    async text(name) {
      return UTF8.decode(await this.bytes(name));
    }
    async blob(name, type = "") {
      return new Blob([await this.bytes(name)], { type });
    }
  };

  // js/pez.js
  function cancelErr() {
    const e = new Error("cancelled");
    e.cancelled = true;
    return e;
  }
  var baseName = (n) => String(n).replace(/\\/g, "/").split("/").pop();
  function pickEntry(names, want, exts) {
    const list = names.filter((n) => !String(n).endsWith("/"));
    if (want) {
      const w = String(want).replace(/\\/g, "/").split("/").pop().toLowerCase();
      const hit = list.find((n) => baseName(n).toLowerCase() === w);
      if (hit) return hit;
    }
    if (exts && exts.length) {
      const hit = list.find((n) => exts.includes((n.split(".").pop() || "").toLowerCase()));
      if (hit) return hit;
    }
    return null;
  }
  function parseInfoTxt(text) {
    const out = {};
    for (const line of String(text || "").replace(/\r/g, "").split("\n")) {
      if (!line || line.startsWith("#")) continue;
      const i = line.indexOf(":");
      if (i < 0) continue;
      out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    return out;
  }
  var AUDIO_EXTS = ["mp3", "ogg", "wav", "flac", "aac", "m4a", "opus"];
  var IMG_EXTS = ["png", "jpg", "jpeg", "webp", "bmp", "gif", "avif"];
  var MIME_BY_EXT = { mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", flac: "audio/flac", aac: "audio/aac", m4a: "audio/mp4", opus: "audio/ogg", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", bmp: "image/bmp", mp4: "video/mp4", webm: "video/webm", mkv: "video/x-matroska", json: "application/json", glsl: "text/plain", frag: "text/plain", txt: "text/plain" };
  function mimeOf(n) {
    return MIME_BY_EXT[(String(n).split(".").pop() || "").toLowerCase()] || "";
  }
  function tripleBeatsOf(a) {
    return Array.isArray(a) ? (+a[0] || 0) + (+a[1] || 0) / (+a[2] || 1) : 0;
  }
  function parseExtraVideos(extra) {
    const arr = Array.isArray(extra && extra.videos) ? extra.videos : [];
    if (!arr.length) return [];
    const items = [];
    if (typeof extra.bpm === "number" && extra.bpm > 0) items.push({ startBeat: 0, bpm: extra.bpm });
    else if (Array.isArray(extra.bpm)) for (const o of extra.bpm) {
      if (o && +o.bpm > 0) items.push({ startBeat: tripleBeatsOf(o.time), bpm: +o.bpm });
    }
    if (!items.length) items.push({ startBeat: 0, bpm: 120 });
    const bpmMap = new BpmMap(items);
    const out = [];
    for (const v of arr) {
      if (!v) continue;
      const path = String(v.path || v.fileName || v.name || "");
      if (!path) continue;
      const fileName = path.replace(/\\/g, "/").split("/").pop();
      const beats = Array.isArray(v.time) ? tripleBeatsOf(v.time) : +v.time || 0;
      const scale = String(v.scale || "cropCenter");
      const scaleMode = scale === "inside" ? 1 : scale === "fit" ? 2 : 0;
      const anim = (x, d) => {
        if (typeof x === "number" && Number.isFinite(x)) return x;
        if (Array.isArray(x) && x.length) {
          const e = x[x.length - 1];
          const vv = +(e && (e.end ?? e.start ?? e.value));
          if (Number.isFinite(vv)) return vv;
        }
        return d;
      };
      out.push({ fileName, path, startMs: Math.max(0, Math.round(bpmMap.msAtBeats(beats))), scaleMode, alpha: clamp(anim(v.alpha, 1), 0, 1), dim: clamp(anim(v.dim, 0), 0, 1) });
    }
    return out;
  }
  async function importPez(file, opt = {}) {
    const prog = (p, label) => {
      try {
        opt.onProgress?.(clamp(p, 0, 1), label || "");
      } catch (_) {
      }
    };
    const ck = () => {
      if (opt.isCancelled && opt.isCancelled()) throw cancelErr();
    };
    const name = file.name || "chart";
    const lower = name.toLowerCase();
    prog(0.01, "\u8BFB\u53D6\u6587\u4EF6\u2026");
    ck();
    if (lower.endsWith(".json") || lower.endsWith(".txt") || lower.endsWith(".pec")) {
      const txt = await file.text();
      ck();
      return importChartText(txt, name);
    }
    let names = null, readText = null, readBlob = null, via = "";
    if (zipStreamSupported()) {
      try {
        const zs = await ZipStream.open(file);
        names = zs.names();
        readText = (n) => zs.text(n);
        readBlob = (n) => zs.blob(n, mimeOf(n));
        via = "zipstream";
      } catch (e) {
        if (e && /usize|越界|中央目录|条目/.test(String(e.message)) && !/ZIP64/.test(String(e.message))) {
        }
      }
    }
    ck();
    if (!names) {
      if (!window.JSZip) throw new Error("\u7F3A\u5C11 ZIP \u89E3\u6790\u5E93");
      let zip;
      try {
        zip = await window.JSZip.loadAsync(file);
      } catch (_) {
        const txt = await file.text();
        return importChartText(txt, name);
      }
      names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
      readText = (n) => zip.files[n].async("string");
      readBlob = async (n) => {
        const b = await zip.files[n].async("blob");
        const m = mimeOf(n);
        return m && !b.type ? new Blob([b], { type: m }) : b;
      };
      via = "jszip";
    }
    prog(0.08, "\u89E3\u6790\u4E2D\u592E\u76EE\u5F55\u2026");
    ck();
    const infoName = pickEntry(names, "info.txt", null);
    const info = infoName ? parseInfoTxt(await readText(infoName)) : {};
    const allNames = names.filter((n) => !String(n).endsWith("/"));
    const baseOf = baseName;
    let chartName = pickEntry(names, info.Chart, ["json"]);
    if (!chartName) chartName = pickEntry(names, "chart.json", ["json"]);
    let chartText = null, obj = null, isPecEntry = false;
    if (chartName) {
      chartText = await readText(chartName);
      try {
        obj = JSON.parse(chartText);
      } catch (_) {
        obj = null;
      }
      if (!obj && looksLikePec(chartText)) isPecEntry = true;
    }
    ck();
    if (!obj && !isPecEntry) {
      let scanned = 0;
      for (const n of allNames) {
        if (++scanned % 8 === 0) {
          ck();
          prog(0.08 + 0.1 * Math.min(1, scanned / Math.max(1, allNames.length)), "\u626B\u63CF\u8C31\u9762\u2026");
        }
        const low = n.toLowerCase();
        if (low.endsWith(".json")) {
          const t = await readText(n);
          try {
            const o = JSON.parse(t);
            if (o && (o.META || o.judgeLineList)) {
              chartName = n;
              chartText = t;
              obj = o;
              break;
            }
          } catch (_) {
          }
        }
      }
    }
    if (!obj && !isPecEntry) {
      const pecName = allNames.find((n) => n.toLowerCase().endsWith(".pec"));
      if (pecName) {
        const t = await readText(pecName);
        if (looksLikePec(t)) {
          chartName = pecName;
          chartText = t;
          isPecEntry = true;
        }
      }
    }
    if (!obj && !isPecEntry) throw new Error("\u538B\u7F29\u5305\u91CC\u6CA1\u6709\u627E\u5230 chart.json / .pec \u8C31\u9762");
    prog(0.22, "\u89E3\u6790\u8C31\u9762\u2026");
    ck();
    const audioName = pickEntry(names, info.Song || info.Music, AUDIO_EXTS);
    const imageName = pickEntry(names, info.Picture || info.Image, IMG_EXTS);
    const extraName = pickEntry(names, "extra.json", null);
    let extra = {};
    if (extraName) {
      try {
        extra = JSON.parse(await readText(extraName));
      } catch (_) {
      }
    }
    const extraEffects = Array.isArray(extra.effects) ? JSON.stringify(extra.effects) : extra.effects ? String(extra.effects) : "";
    const videos = parseExtraVideos(extra);
    const extraAssets = {};
    const skip = new Set([imageName, audioName, chartName, infoName, extraName].filter(Boolean));
    const extras = allNames.filter((n) => {
      if (skip.has(n)) return false;
      const base = baseOf(n);
      return !!base && base.toLowerCase() !== "chart.json";
    });
    for (let i = 0; i < extras.length; i++) {
      ck();
      const n = extras[i];
      prog(0.24 + 0.5 * (i / Math.max(1, extras.length)), "\u8BFB\u53D6\u9644\u52A0\u7D20\u6750 " + baseOf(n));
      try {
        extraAssets[baseOf(n)] = await readBlob(n);
      } catch (_) {
      }
    }
    ck();
    const metaSrc = obj ? obj.META || {} : {};
    const override = {
      name: info.Name || metaSrc.name || name.replace(/\.[^.]+$/, ""),
      composer: info.Composer || info.Artist || metaSrc.composer || "",
      charter: info.Charter || info.Designer || metaSrc.charter || "",
      level: info.Level || metaSrc.level || ""
    };
    let parsed;
    if (obj) {
      if (!obj.META && Array.isArray(obj.judgeLineList)) parsed = parsePgr(obj, { extraAssets, metaOverride: override });
      else if (obj.META) parsed = parseRpe(obj, { videos, extraEffects, extraAssets, metaOverride: override });
      else throw new Error("\u8C31\u9762\u7F3A\u5C11 META\uFF08\u4E0D\u662F RPE \u8C31\u9762\uFF09");
    } else {
      parsed = parsePec(chartText, { extraAssets, metaOverride: override });
    }
    prog(0.8, "\u8BFB\u53D6\u97F3\u9891\u2026");
    ck();
    const audioBlob = audioName ? await readBlob(audioName, "audio") : null;
    ck();
    prog(0.92, "\u8BFB\u53D6\u80CC\u666F\u56FE\u2026");
    const imageBlob = imageName ? await readBlob(imageName, "image") : null;
    ck();
    prog(0.98, "\u6574\u7406\u9879\u76EE\u2026");
    return {
      ...parsed,
      info,
      obj,
      chartText,
      audioBlob,
      via,
      audioName: audioName ? baseOf(audioName) : "",
      imageBlob,
      imageName: imageName ? baseOf(imageName) : ""
    };
  }
  function importChartText(text, name = "chart.json") {
    let obj = null;
    try {
      obj = JSON.parse(text);
    } catch (_) {
      obj = null;
    }
    if (obj === null) {
      if (looksLikePec(text)) {
        const parsed2 = parsePec(text, { metaOverride: { name: name.replace(/\.[^.]+$/, "") } });
        return { ...parsed2, info: {}, obj: null, chartText: text, audioBlob: null, audioName: "", imageBlob: null, imageName: "" };
      }
      throw new Error("\u8C31\u9762\u6587\u672C\u65E2\u4E0D\u662F\u5408\u6CD5 JSON\uFF0C\u4E5F\u4E0D\u662F\u53EF\u8BC6\u522B\u7684 PEC \u6587\u672C\u8C31");
    }
    if (!obj || typeof obj !== "object") throw new Error("\u8C31\u9762\u5185\u5BB9\u65E0\u6CD5\u8BC6\u522B");
    if (!obj.META && Array.isArray(obj.judgeLineList)) {
      const parsed2 = parsePgr(obj, { metaOverride: { name: name.replace(/\.[^.]+$/, "") } });
      return { ...parsed2, info: {}, obj, chartText: text, audioBlob: null, audioName: "", imageBlob: null, imageName: "" };
    }
    if (!obj.META) throw new Error("\u4E0D\u652F\u6301\u7684\u8C31\u9762\u683C\u5F0F\uFF08\u7F3A\u5C11 META\uFF09");
    const parsed = parseRpe(obj, {});
    parsed.meta.name = parsed.meta.name || name.replace(/\.[^.]+$/, "");
    return { ...parsed, info: {}, obj, chartText: text, audioBlob: null, audioName: "", imageBlob: null, imageName: "" };
  }
  function sniffAudioExt(blob, name) {
    const e = (name || "").split(".").pop().toLowerCase();
    if (AUDIO_EXTS.includes(e)) return e;
    const t = (blob && blob.type || "").toLowerCase();
    if (t.includes("ogg")) return "ogg";
    if (t.includes("wav")) return "wav";
    if (t.includes("flac")) return "flac";
    if (t.includes("mp4") || t.includes("m4a") || t.includes("aac")) return "m4a";
    if (t.includes("opus")) return "opus";
    return "mp3";
  }
  function extOfImage(name, blob) {
    const e = (name || "").split(".").pop().toLowerCase();
    if (IMG_EXTS.includes(e)) return e;
    if (blob && blob.type) {
      const t = blob.type.split("/").pop().toLowerCase().replace("jpeg", "jpg");
      if (IMG_EXTS.includes(t)) return t;
    }
    return "png";
  }
  function buildInfoTxt(meta, chartFileName, musicName, imageName) {
    const one = (s) => String(s ?? "").replace(/[\r\n]+/g, " ");
    return [
      "#",
      `Name: ${one(meta.name)}`,
      "Path: 1",
      `Song: ${musicName}`,
      `Picture: ${imageName}`,
      `Chart: ${chartFileName}`,
      `Level: ${one(meta.level)}`,
      `Composer: ${one(meta.composer)}`,
      `Charter: ${one(meta.charter)}`,
      "Illustration: ",
      ""
    ].join("\n");
  }
  function videoFileName(v) {
    if (!v) return "";
    if (typeof v === "string") return v;
    return String(v.path || v.fileName || v.name || "").replace(/\\/g, "/").split("/").pop();
  }
  function shaderPathsOf(effectsText) {
    const out = [];
    if (!effectsText) return out;
    try {
      const arr = JSON.parse(effectsText);
      if (Array.isArray(arr)) for (const e of arr) {
        const s = e && e.shader;
        if (typeof s === "string" && s.startsWith("/")) out.push(s.replace(/^\/+/, ""));
      }
    } catch (_) {
    }
    return out;
  }
  async function buildPezBlob(meta, lines, notes, opt = {}) {
    const prog = (p, label) => {
      try {
        opt.onProgress?.(clamp(p, 0, 1), label || "");
      } catch (_) {
      }
    };
    const ck = () => {
      if (opt.isCancelled && opt.isCancelled()) throw cancelErr();
    };
    if (!window.JSZip) throw new Error("\u7F3A\u5C11 ZIP \u6253\u5305\u5E93");
    const zip = new window.JSZip();
    prog(0.03, "\u51C6\u5907\u7D20\u6750\u2026");
    ck();
    let audioBlob = opt.audioBlob || null, audioName = opt.audioName || "";
    const ext0 = (audioName.split(".").pop() || "").toLowerCase();
    if (audioBlob && !AUDIO_EXTS.includes(ext0)) {
      prog(0.08, "\u8F6C\u7801\u97F3\u8F68\u4E3A WAV\u2026");
      try {
        const wav = await transcodeBlobToWav(audioBlob);
        if (wav) {
          audioBlob = wav;
          audioName = (audioName.replace(/\.[^.]+$/, "") || "music") + ".wav";
        }
      } catch (_) {
      }
    }
    ck();
    prog(0.2, "\u751F\u6210\u8C31\u9762\u2026");
    const audioFile = audioBlob ? `music.${sniffAudioExt(audioBlob, audioName)}` : "";
    const imgExt = opt.imageBlob ? extOfImage(opt.imageName, opt.imageBlob) : "png";
    const imageFile = opt.imageBlob ? `bg.${imgExt}` : "";
    const chartJson = buildChartJson(meta, lines, notes, audioFile, imageFile, opt.noiseAreas || []);
    zip.file("chart.json", chartJson);
    zip.file("info.txt", buildInfoTxt(meta, "chart.json", audioFile, imageFile));
    if (audioBlob) zip.file(audioFile, audioBlob);
    if (opt.imageBlob) zip.file(imageFile, opt.imageBlob);
    const added = /* @__PURE__ */ new Set(["chart.json", "info.txt", audioFile, imageFile]);
    const assets = opt.extraAssets || {};
    for (const [name, blob2] of Object.entries(assets)) {
      if (!blob2) continue;
      const base = String(name).replace(/\\/g, "/").split("/").pop();
      if (!base || added.has(base)) continue;
      zip.file(base, blob2);
      added.add(base);
    }
    for (const l of lines) {
      if (lineKind(l) === "Image" && l.texture && !added.has(l.texture)) {
        const tb = l.textureBlob || l._texBlob || assets[l.texture];
        if (tb) {
          zip.file(l.texture, tb);
          added.add(l.texture);
        }
      }
    }
    for (const v of opt.videos || []) {
      const fn = videoFileName(v);
      if (!fn || added.has(fn)) continue;
      const blob2 = assets[fn] || assets[fn.replace(/^\/+/, "")];
      if (blob2) {
        zip.file(fn, blob2);
        added.add(fn);
      }
    }
    for (const sp of shaderPathsOf(opt.extraEffects || "")) {
      const base = sp.split("/").pop();
      if (!base || added.has(base)) continue;
      const blob2 = assets[sp] || assets[base];
      if (blob2) {
        zip.file(sp, blob2);
        added.add(sp);
      }
    }
    const extraJson = buildExtraJson(meta, opt.videos || [], opt.extraEffects || "");
    const hasExtra = opt.videos && opt.videos.length || opt.extraEffects && opt.extraEffects.trim();
    if (hasExtra) zip.file("extra.json", extraJson);
    ck();
    prog(0.28, "\u538B\u7F29\u6253\u5305\u2026");
    const blob = await zip.generateAsync(
      { type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 }, streamFiles: true },
      (m) => {
        prog(0.3 + 0.68 * (m && m.percent || 0) / 100, "\u538B\u7F29\u6253\u5305\u2026");
      }
    );
    ck();
    prog(1, "\u5B8C\u6210");
    return blob;
  }

  // js/ai.js
  init_util();
  var FORMAT_DOC = `\u3010\u8F93\u51FA\u683C\u5F0F\uFF08\u5FC5\u987B\u4E25\u683C\u9075\u5B88\uFF09\u3011
\u53EA\u8F93\u51FA JSON Lines\uFF1A\u6BCF\u884C\u4E00\u4E2A JSON \u5BF9\u8C61\uFF0C\u4E0D\u8981 markdown \u4EE3\u7801\u5757\u3001\u4E0D\u8981\u6570\u7EC4\u3001\u4E0D\u8981\u89E3\u91CA\u6587\u5B57\u3001\u4E0D\u8981\u6CE8\u91CA\u3002
\u53EF\u7528\u5BF9\u8C61\uFF1A
1) \u97F3\u7B26\uFF1A{"note":\u7C7B\u578B,"t":\u8D77\u59CB\u6BEB\u79D2,"x":\u6A2A\u5411\u4F4D\u7F6E-1~1,"end":\u7ED3\u675F\u6BEB\u79D2(\u53EF\u7701\u7565),"line":\u5224\u5B9A\u7EBFid(\u53EF\u7701\u7565),"fake":0,"above":1}
   \u53EF\u52A0\u6269\u5C55\u5C5E\u6027\uFF08\u53EF\u7701\u7565\uFF09\uFF1A"speed":\u4E0B\u843D\u901F\u5EA6\u500D\u73870.05~50\u3001"yOffset":\u7EB5\u5411\u504F\u79FB-5000~5000\u3001"alpha":0~1\u3001"size":0.05~20\u3001"visibleTime":\u63D0\u524D\u53EF\u89C1\u79D2\u65700~999999
2) \u65B0\u5EFA\u5224\u5B9A\u7EBF\uFF1A{"nl":\u65B0id,"pos":\u7EB5\u5411\u767E\u5206\u6BD40~100,"speed":\u6D41\u901F,"name":"\u540D\u5B57"}
   \u53EF\u52A0\uFF1A"layer":\u56FE\u5C42\u53F7\u3001"alpha":\u900F\u660E\u5EA60~1\u3001"scaleX"/"scaleY":\u7F29\u653E\u3001"tex":"\u8D34\u56FE\u6587\u4EF6\u540D"(\u56FE\u7247\u7EBF)\u3001"text":"\u6587\u5B57\u5185\u5BB9"(\u6587\u5B57\u7EBF)
3) \u4FEE\u6539\u5224\u5B9A\u7EBF\uFF1A{"line":id,"pos":0~100,"speed":\u6D41\u901F,"rot":\u89D2\u5EA6,"x":-1~1,"y":-1~1,"alpha":0~1,"scaleX":\u7F29\u653E,"scaleY":\u7F29\u653E,"layer":\u56FE\u5C42\u53F7,"text":"\u65B0\u6587\u5B57","tex":"\u65B0\u8D34\u56FE\u6587\u4EF6\u540D"}
4) \u5224\u5B9A\u7EBF\u5173\u952E\u5E27\uFF1A{"kf":\u5224\u5B9A\u7EBFid,"t":\u6BEB\u79D2,"x":-1~1,"y":-1~1,"r":\u89D2\u5EA6,"sp":\u6D41\u901F,"a":\u900F\u660E\u5EA60~1}
5) \u4FEE\u6B63\u5355\u4E2A\u97F3\u7B26\uFF1A{"fix":\u97F3\u7B26\u4E0B\u6807,"t":\u65B0\u6BEB\u79D2,"x":\u65B0\u4F4D\u7F6E,"end":\u65B0\u7ED3\u675F\u6BEB\u79D2,"note":\u65B0\u952E\u578B1~4,"line":\u5224\u5B9A\u7EBFid,"above":1,"fake":0}
6) \u5220\u9664\u97F3\u7B26\uFF1A{"del":\u4E0B\u6807} \u6216 {"del":[\u4E0B\u6807,...]}
7) \u6807\u8BB0\uFF1A{"fake":[\u4E0B\u6807,...]} \u5047\u97F3\u7B26\uFF1B{"rev":[\u4E0B\u6807,...]} \u53CD\u8F6C\u97F3\u7B26
8) \u5220\u5224\u5B9A\u7EBF\u5173\u952E\u5E27\uFF1A{"kfdel":\u5224\u5B9A\u7EBFid,"t":\u6BEB\u79D2}
9) \u65B0\u5EFA\u566A\u57DF\uFF1A{"na":1,"l":\u5DE6,"b":\u4E0B,"r":\u53F3,"t":\u4E0A,"appear":\u5F00\u59CB\u6BEB\u79D2,"disappear":\u7ED3\u675F\u6BEB\u79D2,"invert":0,"visible":1,"warning":0,"layer":"\u56FE\u5C42id"}
   \uFF08l/b/r/t \u662F RPE \u4E16\u754C\u5750\u6807\uFF1Ax\u2208\xB1675\u3001y\u2208\xB1450\uFF09
10) \u6539/\u5220\u566A\u57DF\uFF1A{"area":\u4E0B\u6807,"l":..,"b":..,"r":..,"t":..,"appear":..,"disappear":..,"invert":..,"visible":..,"warning":..,"layer":".."} \u6216 {"area":\u4E0B\u6807,"delete":1}
\u97F3\u7B26\u65F6\u95F4\u5FC5\u987B\u843D\u5728 0~\u66F2\u957F \u4E4B\u95F4\uFF1Bx \u5FC5\u987B\u5728 -1~1\uFF1B\u957F\u6761(Hold/Drag)\u8981\u7ED9 end \u4E14 end>t\u3002`;
  var SYSTEM_DOC = `\u4F60\u662F Phigros/Phira \u8C31\u9762\u7F16\u8F91\u5668 FRPHI \u7684\u5236\u8C31\u52A9\u624B\u3002FRPHI \u7684\u8C31\u9762\u6A21\u578B\uFF1A
- \u97F3\u7B26\u7C7B\u578B\uFF1A1 Tap(\u84DD) / 2 Hold(\u957F\u6761) / 3 Flick(\u7EA2) / 4 Drag(\u9EC4)\uFF1B\u65F6\u95F4\u6BEB\u79D2\uFF1Bx\u2208-1~1\uFF1Babove \u6B63\u53CD\u9762\uFF1Bfake \u5047\u97F3\u7B26\u3002
- \u5224\u5B9A\u7EBF\uFF1A\u591A\u6761\uFF1B\u4F4D\u7F6E pos 0~100%\uFF1B\u5173\u952E\u5E27\u542B x/y/r(\u89D2\u5EA6)/sp(\u6D41\u901F)/a(\u900F\u660E\u5EA6)/scaleX/scaleY\u3002
- \u566A\u57DF\uFF1ARPE blockAreaList\uFF0C\u4E16\u754C\u5750\u6807 x\u2208\xB1675\u3001y\u2208\xB1450\u3002
\u5F53\u7528\u6237\u8981\u6C42\u5199\u8C31/\u6539\u8C31\u65F6\uFF0C\u6309\u4E0B\u9762\u7684 JSON Lines \u534F\u8BAE\u8F93\u51FA\uFF08\u53EF\u4EE5\u5939\u5E26\u4E00\u53E5\u7B80\u77ED\u4E2D\u6587\u8BF4\u660E\uFF0C\u4F46\u6BCF\u4E00\u884C JSON \u5FC5\u987B\u72EC\u5360\u4E00\u884C\u4E14\u53EF\u89E3\u6790\uFF09\u3002`;
  function buildSystemPrompt(ep, digest) {
    let sys = SYSTEM_DOC + "\n\n" + FORMAT_DOC;
    if (ep && ep.persona && ep.persona.trim()) sys += "\n\n\u3010\u7528\u6237\u81EA\u5B9A\u4E49\u4EBA\u8BBE\u3011\n" + ep.persona.trim();
    if (digest) sys += "\n\n\u3010\u5F53\u524D\u8C31\u9762\u3011\n" + digest;
    return sys;
  }
  function chartDigest(ed) {
    if (!ed) return "";
    const lines = [];
    lines.push(`\u66F2\u540D\u300C${ed.meta.name || "\u672A\u547D\u540D"}\u300D BPM ${trimNum(ed.meta.bpm)} \u504F\u79FB ${trimNum(ed.meta.bpmOffsetMs || 0)}ms \u6A2A\u7EBF ${ed.meta.hLines} \u7AD6\u7EBF ${ed.meta.vLines} \u96BE\u5EA6 ${ed.meta.level || "\u672A\u8BBE\u7F6E"}`);
    lines.push(`\u97F3\u7B26 ${ed.notes.length} \u4E2A\uFF0C\u5224\u5B9A\u7EBF ${ed.lines.length} \u6761\uFF0C\u566A\u57DF ${ed.noiseAreas.length} \u5757\uFF0C\u66F2\u957F ${Math.round(ed.durationMs() / 1e3)}s`);
    const ls = ed.lines.slice(0, 12).map((l) => `${l.id}:${lineLabel(l)}@${l.posPct}%`).join(" ");
    lines.push("\u5224\u5B9A\u7EBF\u5217\u8868\uFF08id:\u540D\u5B57@\u4F4D\u7F6E\uFF09\uFF1A" + (ls || "\u65E0"));
    try {
      const cnt = [0, 0, 0, 0, 0];
      let fake = 0, minT = Infinity, maxT = -Infinity;
      for (const n of ed.notes) {
        const k = n.type >= 1 && n.type <= 4 ? n.type : 1;
        cnt[k]++;
        if (n.fake) fake++;
        if (n.startMs < minT) minT = n.startMs;
        if (n.endMs > maxT) maxT = n.endMs;
      }
      if (ed.notes.length) lines.push(`\u952E\u578B\u5206\u5E03\uFF1A\u84DD ${cnt[1]} / \u957F\u6761 ${cnt[2]} / \u7EA2 ${cnt[3]} / \u9EC4 ${cnt[4]}\uFF1B\u5047\u97F3\u7B26 ${fake}\uFF1B\u65F6\u95F4\u8303\u56F4 ${Math.round(minT)}~${Math.round(maxT)}ms`);
      const al = ed.activeLine || ed.lines.find((l) => l.id === ed.activeLineId) || ed.lines[0];
      if (al) lines.push(`\u5F53\u524D\u5224\u5B9A\u7EBF ${al.id}:${lineLabel(al)} \u4F4D\u7F6E ${al.posPct}% \u900F\u660E\u5EA6 ${Math.round((al.alpha ?? 1) * 100)}% \u901F\u5EA6 ${trimNum(al.speed ?? 1)} \u5173\u952E\u5E27 ${(al.keyframes || []).length} \u4E2A`);
      const sel = ed.selected && typeof ed.selected.size === "number" ? ed.selected.size : 0;
      const now = typeof ed.getNow === "function" ? Math.round(ed.getNow()) : 0;
      lines.push(`\u64AD\u653E\u5934 ${now}ms\uFF1B\u5DF2\u9009\u97F3\u7B26 ${sel} \u4E2A\uFF1B\u7F3A\u7701\u5199\u5165\u5224\u5B9A\u7EBF ${ed.activeLineId ?? 0}\uFF1B\u53EF\u64A4\u9500\u6B65\u6570 ${(ed.undoStack || []).length}`);
    } catch (_) {
    }
    return lines.join("\n");
  }
  async function chatStream(ep, messages, onDelta, signal) {
    const url = ep.baseUrl.replace(/\/+$/, "") + "/chat/completions";
    const res = await fetch(url, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + ep.apiKey },
      body: JSON.stringify({ model: ep.model || "gpt-4o-mini", messages, temperature: 0.6, stream: true })
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      const err = new Error("HTTP " + res.status + (t ? " " + t.slice(0, 160) : ""));
      err.status = res.status;
      err.httpCode = res.status;
      throw err;
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!res.body || ct.includes("application/json") && !ct.includes("event-stream")) {
      const j = await res.json();
      const content = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || "";
      if (content) onDelta(content);
      return content;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", full = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") continue;
        try {
          const j = JSON.parse(data);
          const d = j.choices && j.choices[0] && (j.choices[0].delta ? j.choices[0].delta.content : j.choices[0].message && j.choices[0].message.content);
          if (d) {
            full += d;
            onDelta(d);
          }
        } catch (_) {
        }
      }
    }
    if (!full && buf.trim()) {
      try {
        const j = JSON.parse(buf);
        const d = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        if (d) {
          full = d;
          onDelta(d);
        }
      } catch (_) {
      }
    }
    return full;
  }
  function splitJsonObjects(full) {
    const out = [];
    const text = String(full || "").replace(/```[a-zA-Z]*\n?/g, "");
    let i = 0, n = text.length;
    while (i < n) {
      if (text[i] !== "{") {
        i++;
        continue;
      }
      let depth = 0, inStr = false, esc = false, j = i, end = -1;
      for (; j < n; j++) {
        const c = text[j];
        if (inStr) {
          if (esc) esc = false;
          else if (c === "\\") esc = true;
          else if (c === '"') inStr = false;
        } else if (c === '"') inStr = true;
        else if (c === "{") depth++;
        else if (c === "}") {
          depth--;
          if (depth === 0) {
            end = j;
            break;
          }
        }
      }
      if (end < 0) break;
      try {
        const o = JSON.parse(text.slice(i, end + 1));
        if (o && typeof o === "object") out.push(o);
      } catch (_) {
      }
      i = end + 1;
    }
    return out;
  }
  function applyAiJsonLines(text, ed) {
    if (!ed) return { applied: [], changed: 0 };
    const objs = splitJsonObjects(text);
    if (!objs.length) return { applied: [], changed: 0 };
    const dur = Math.max(1e3, Math.round(ed.durationMs() || 6e4));
    const applied = [];
    let changed = 0;
    const idMap = /* @__PURE__ */ new Map();
    const resolveLine = (id) => {
      if (id === void 0 || id === null) return ed.activeLineId;
      if (idMap.has(id)) return idMap.get(id);
      return ed.lineById(id) ? id : ed.activeLineId;
    };
    ed.beginTx();
    try {
      for (const o of objs) {
        if (o.note !== void 0) {
          const type = clamp(Math.round(+o.note || 1), 1, 4);
          const t = clamp(Math.round(+o.t || 0), 0, dur);
          let end = o.end !== void 0 ? Math.round(+o.end) : type === 2 ? t + 500 : t;
          end = Math.max(t, Math.min(dur, end));
          const lineId = resolveLine(o.line);
          const extra = { fake: +o.fake === 1 || o.fake === true, above: o.above === void 0 ? true : +o.above === 1 || o.above === true };
          for (const k of ["speed", "yOffset", "alpha", "size", "visibleTime"]) if (o[k] !== void 0 && Number.isFinite(+o[k])) extra[k] = +o[k];
          if (extra.alpha !== void 0) extra.alpha = clamp(extra.alpha, 0, 1);
          ed.notes.push(makeNote(type, t, end, clamp(+o.x || 0, -1, 1), passOfType(type), lineId, extra.above, extra));
          changed++;
          applied.push(`+\u97F3\u7B26 ${type}@${t}ms`);
        } else if (o.nl !== void 0) {
          const id = ed.nextLineId++;
          idMap.set(+o.nl, id);
          const opts = { name: o.name || nextLineName(ed.lines, o.text ? "Text" : o.tex ? "Image" : "Normal"), posPct: clamp(+(o.pos ?? 50), -200, 300), speed: clamp(+(o.speed ?? 1), 0, 100), zOrder: +(o.layer ?? 0) || 0 };
          if (o.alpha !== void 0) opts.alpha = clamp(+o.alpha, -1, 1);
          if (o.scaleX !== void 0) opts.scaleX = clamp(+o.scaleX, 0.01, 50);
          if (o.scaleY !== void 0) opts.scaleY = clamp(+o.scaleY, 0.01, 50);
          if (o.tex) opts.texture = String(o.tex);
          if (o.text) opts.lineText = String(o.text);
          const l = makeLine(id, opts);
          if (o.tex) l.texture = String(o.tex);
          ed.lines.push(l);
          changed++;
          applied.push(`+\u5224\u5B9A\u7EBF ${id}`);
        } else if (o.line !== void 0) {
          const l = ed.lineById(resolveLine(o.line)) || ed.lineById(+o.line);
          if (!l) continue;
          if (o.pos !== void 0) l.posPct = clamp(+o.pos, -200, 300);
          if (o.speed !== void 0) l.speed = clamp(+o.speed, 0, 100);
          if (o.rot !== void 0) l.rotate = +o.rot;
          if (o.x !== void 0) l.moveX = clamp(+o.x, -1, 1);
          if (o.y !== void 0) l.moveY = clamp(+o.y, -1, 1);
          if (o.alpha !== void 0) l.alpha = clamp(+o.alpha, -1, 1);
          if (o.scaleX !== void 0) l.scaleX = clamp(+o.scaleX, 0.01, 50);
          if (o.scaleY !== void 0) l.scaleY = clamp(+o.scaleY, 0.01, 50);
          if (o.layer !== void 0) l.zOrder = Math.round(+o.layer) || 0;
          if (o.text !== void 0) l.lineText = String(o.text);
          if (o.tex !== void 0) l.texture = String(o.tex);
          invalidateLine(l);
          changed++;
          applied.push(`\u6539\u7EBF ${l.id}`);
        } else if (o.kf !== void 0) {
          const l = ed.lineById(resolveLine(o.kf)) || ed.lineById(+o.kf);
          if (!l) continue;
          const t = Math.round(+o.t || 0);
          const kfs = l.keyframes.filter((k) => k.timeMs !== t);
          const prev = l.keyframes.slice().sort((a, b) => a.timeMs - b.timeMs).filter((k) => k.timeMs <= t).pop();
          kfs.push({ timeMs: t, moveX: o.x !== void 0 ? clamp(+o.x, -1, 1) : prev ? prev.moveX : l.moveX, moveY: o.y !== void 0 ? clamp(+o.y, -1, 1) : prev ? prev.moveY : l.moveY, rotate: o.r !== void 0 ? +o.r : prev ? prev.rotate : l.rotate, speed: o.sp !== void 0 ? clamp(+o.sp, 0, 100) : prev ? prev.speed : l.speed, alpha: o.a !== void 0 ? clamp(+o.a, 0, 1) : prev ? prev.alpha : l.alpha, scaleX: prev ? prev.scaleX : l.scaleX, scaleY: prev ? prev.scaleY : l.scaleY });
          kfs.sort((a, b) => a.timeMs - b.timeMs);
          l.keyframes = kfs;
          invalidateLine(l);
          changed++;
          applied.push(`+\u5173\u952E\u5E27 ${l.id}@${t}`);
        } else if (o.kfdel !== void 0) {
          const l = ed.lineById(resolveLine(o.kfdel)) || ed.lineById(+o.kfdel);
          if (!l) continue;
          const t = Math.round(+o.t || 0);
          const before = l.keyframes.length;
          l.keyframes = l.keyframes.filter((k) => k.timeMs !== t);
          if (l.keyframes.length !== before) {
            invalidateLine(l);
            changed++;
            applied.push(`-\u5173\u952E\u5E27 ${l.id}@${t}`);
          }
        } else if (o.fix !== void 0) {
          const idx = Math.round(+o.fix);
          const n = ed.notes[idx];
          if (!n) continue;
          if (o.t !== void 0) {
            const dt = Math.round(+o.t) - n.startMs;
            n.startMs += dt;
            n.endMs += dt;
          }
          if (o.end !== void 0) n.endMs = Math.max(n.startMs, Math.round(+o.end));
          if (o.x !== void 0) n.posX = clamp(+o.x, -1, 1);
          if (o.note !== void 0) {
            n.type = clamp(Math.round(+o.note), 1, 4);
            n.pass = passOfType(n.type);
          }
          if (o.line !== void 0) n.lineId = resolveLine(o.line);
          if (o.above !== void 0) n.above = +o.above === 1 || o.above === true;
          if (o.fake !== void 0) n.fake = +o.fake === 1 || o.fake === true;
          for (const k of ["speed", "yOffset", "alpha", "size", "visibleTime"]) if (o[k] !== void 0 && Number.isFinite(+o[k])) n[k] = +o[k];
          changed++;
          applied.push(`\u6539\u97F3\u7B26 #${idx}`);
        } else if (o.del !== void 0) {
          const list = (Array.isArray(o.del) ? o.del : [o.del]).map((v) => Math.round(+v)).filter((v) => v >= 0 && v < ed.notes.length).sort((a, b) => b - a);
          for (const idx of list) {
            ed.notes.splice(idx, 1);
            changed++;
          }
          if (list.length) applied.push(`-${list.length} \u97F3\u7B26`);
        } else if (o.fake !== void 0 || o.rev !== void 0) {
          const list = (Array.isArray(o.fake || o.rev) ? o.fake || o.rev : [o.fake ?? o.rev]).map((v) => Math.round(+v));
          for (const idx of list) {
            const n = ed.notes[idx];
            if (!n) continue;
            if (o.fake !== void 0) n.fake = true;
            else n.above = !n.above;
            changed++;
          }
          applied.push(o.fake !== void 0 ? `\u5047\u97F3\u7B26\xD7${list.length}` : `\u53CD\u8F6C\xD7${list.length}`);
        } else if (o.na !== void 0) {
          const t = Math.round(+o.appear || 0), d = o.disappear !== void 0 ? Math.round(+o.disappear) : Infinity;
          const numd = (v, d2) => Number.isFinite(+v) ? +v : d2;
          const l = numd(o.l, -250), b = numd(o.b, -150), r = numd(o.r, 250), tp = numd(o.t, 150);
          const a = makeNoiseArea({ name: `\u566A\u57DF ${ed.noiseAreas.length + 1}`, left: Math.min(l, r), right: Math.max(l, r), bottom: Math.min(b, tp), top: Math.max(b, tp), appearMs: t, disappearMs: d, invert: +o.invert === 1, intervals: [{ startMs: t, endMs: Number.isFinite(d) ? d : 9e15, readyFlash: 0.5 }], layerId: o.layer ? String(o.layer) : "", visible: o.visible === void 0 ? true : +o.visible === 1, warning: +o.warning === 1, dirty: true });
          ed.noiseAreas.push(a);
          changed++;
          applied.push("+\u566A\u57DF");
        } else if (o.area !== void 0) {
          const idx = Math.round(+o.area);
          const a = ed.noiseAreas[idx];
          if (!a) continue;
          if (+o.delete === 1) {
            ed.noiseAreas.splice(idx, 1);
            changed++;
            applied.push(`-\u566A\u57DF ${idx}`);
            continue;
          }
          const rc = [a.left ?? -250, a.bottom ?? -150, a.right ?? 250, a.top ?? 150];
          const nl = o.l !== void 0 ? +o.l : rc[0], nb = o.b !== void 0 ? +o.b : rc[1], nr = o.r !== void 0 ? +o.r : rc[2], nt = o.t !== void 0 ? +o.t : rc[3];
          a.left = Math.min(nl, nr);
          a.right = Math.max(nl, nr);
          a.bottom = Math.min(nb, nt);
          a.top = Math.max(nb, nt);
          if (o.appear !== void 0) a.appearMs = Math.round(+o.appear);
          if (o.disappear !== void 0) a.disappearMs = Math.round(+o.disappear);
          if (o.invert !== void 0) a.invert = +o.invert === 1;
          if (o.visible !== void 0) a.visible = +o.visible === 1;
          if (o.warning !== void 0) a.warning = +o.warning === 1;
          if (o.layer !== void 0) a.layerId = String(o.layer);
          a.rectKeys = [];
          a.tracks = {};
          a.dirty = true;
          changed++;
          applied.push(`\u6539\u566A\u57DF ${idx}`);
        }
      }
      if (changed) {
        ed.markNotesDirty();
        ed.touch();
      }
    } finally {
      ed.endTx();
    }
    if (changed) {
      ed.cb.onLinesChanged?.();
      ed.cb.onInfo?.();
      ed.invalidate?.();
    }
    return { applied, changed };
  }
  var STYLE_TAP_WORDS = ["\u84DD\u952E", "\u84DD\u8272\u7684\u952E", "tap", "\u5355\u51FB", "\u5355\u70B9", "\u70B9\u51FB"];
  var STYLE_DRAG_WORDS = ["\u9EC4\u952E", "\u9EC4\u8272\u7684\u952E", "drag", "\u6ED1\u952E", "\u62D6\u52A8"];
  var STYLE_FLICK_WORDS = ["\u7EA2\u952E", "\u7EA2\u8272\u7684\u952E", "flick", "\u7529", "\u5212\u952E"];
  var STYLE_HOLD_WORDS = ["\u957F\u6761", "\u957F\u6309", "hold", "\u9762\u6761"];
  var STYLE_MORE_WORDS = ["\u591A\u70B9", "\u591A\u4E00\u4E9B", "\u591A\u4E9B", "\u66F4\u591A", "\u591A\u4E00\u70B9", "\u591A", "\u5BC6", "\u589E\u52A0", "\u52A0\u591A", "\u70B9"];
  var STYLE_LESS_WORDS = ["\u5C11\u70B9", "\u5C11\u4E00\u4E9B", "\u5C11\u4E9B", "\u66F4\u5C11", "\u5C11", "\u4E0D\u8981", "\u522B", "\u51CF\u5C11", "\u592A\u591A\u4E86", "\u592A\u591A", "\u6CA1\u90A3\u4E48\u591A"];
  var STYLE_DENSE_WORDS = ["\u66F4\u5BC6", "\u5BC6\u4E00\u70B9", "\u5BC6\u70B9", "\u5BC6\u96C6", "\u591A\u70B9\u97F3\u7B26", "\u97F3\u7B26\u591A\u70B9", "\u94FA\u6EE1", "\u585E\u6EE1", "\u5BC6", "\u52A0\u82B1", "\u66F4\u4E30\u5BCC", "\u591A\u653E", "\u5BC6\u4E9B"];
  var STYLE_SPARSE_WORDS = ["\u66F4\u758F", "\u758F\u4E00\u70B9", "\u758F\u70B9", "\u7A00\u758F", "\u7A7A\u4E00\u70B9", "\u7B80\u5355\u70B9", "\u97F3\u7B26\u5C11", "\u5C11\u653E\u70B9", "\u7559\u767D", "\u7A00\u4E00\u70B9", "\u7A00\u4E9B", "\u7A00\u70B9", "\u7B80\u6D01"];
  function styleParse(text) {
    const s = String(text || "").toLowerCase();
    let tap = 1, drag = 1, flick = 1, hold = 1, density = 1;
    const dirFor = (word, hit) => {
      const around = s.slice(Math.max(0, hit - 8), Math.min(s.length, hit + word.length + 8));
      let more = null, less = null;
      for (const w of STYLE_MORE_WORDS) if (around.includes(w) && (more === null || w.length > more.length)) more = w;
      for (const w of STYLE_LESS_WORDS) if (around.includes(w) && (less === null || w.length > less.length)) less = w;
      if (less !== null && (more === null || less.length >= more.length)) return -1;
      if (more !== null) return 1;
      return 0;
    };
    const scan = (words) => {
      for (const w of words) {
        let i = s.indexOf(w);
        while (i >= 0) {
          const d = dirFor(w, i);
          if (d !== 0) return d;
          i = s.indexOf(w, i + w.length);
        }
      }
      if (words.some((w) => s.includes(w))) return 1;
      return 0;
    };
    const bump = (base, d) => d > 0 ? 2.2 : d < 0 ? 0.35 : base;
    const t = scan(STYLE_TAP_WORDS);
    if (t !== 0) tap = bump(tap, t);
    const d2 = scan(STYLE_DRAG_WORDS);
    if (d2 !== 0) drag = bump(drag, d2);
    const f = scan(STYLE_FLICK_WORDS);
    if (f !== 0) flick = bump(flick, f);
    const h = scan(STYLE_HOLD_WORDS);
    if (h !== 0) hold = bump(hold, h);
    const dense = STYLE_DENSE_WORDS.some((w) => s.includes(w));
    const sparse = STYLE_SPARSE_WORDS.some((w) => s.includes(w));
    if (dense && !sparse) density = 1.25;
    if (sparse && !dense) density = 0.8;
    if (tap > 1 && density === 1) density = 1.12;
    const spec = {
      tap,
      drag,
      flick,
      hold,
      density,
      // 兼容旧字段（UI 描述 / 旧调用方）
      blue: tap > 1,
      yellow: drag > 1,
      red: flick > 1,
      denser: density > 1.02,
      sparser: density < 0.98,
      level: null
    };
    const ml = s.match(/(\d+)\s*级/);
    if (ml) spec.level = clamp(+ml[1], 0, 20);
    spec.any = tap !== 1 || drag !== 1 || flick !== 1 || hold !== 1 || density !== 1;
    return spec;
  }
  function styleDescribe(spec) {
    if (!spec) return "";
    const p = [];
    if (spec.tap !== void 0) {
      if (spec.tap !== 1) p.push(spec.tap > 1 ? "\u84DD\u952E\u66F4\u591A" : "\u84DD\u952E\u66F4\u5C11");
      if (spec.drag !== 1) p.push(spec.drag > 1 ? "\u9EC4\u952E\u66F4\u591A" : "\u9EC4\u952E\u66F4\u5C11");
      if (spec.flick !== 1) p.push(spec.flick > 1 ? "\u7EA2\u952E\u66F4\u591A" : "\u7EA2\u952E\u66F4\u5C11");
      if (spec.hold !== void 0 && typeof spec.hold === "number" && spec.hold !== 1) p.push(spec.hold > 1 ? "\u957F\u6761\u66F4\u591A" : "\u957F\u6761\u66F4\u5C11");
      if (spec.density !== void 0) {
        if (spec.density > 1.02) p.push("\u66F4\u5BC6");
        else if (spec.density < 0.98) p.push("\u66F4\u758F");
      }
      return p.join("\u3001") || "\u65E0\u7279\u522B\u8981\u6C42";
    }
    if (spec.blue) p.push("\u84DD\u952E\u4E3A\u4E3B");
    if (spec.yellow) p.push("\u9EC4\u952E");
    if (spec.red) p.push("\u7EA2\u952E");
    if (spec.hold) p.push("\u957F\u6761");
    if (spec.denser) p.push("\u66F4\u5BC6");
    if (spec.sparser) p.push("\u66F4\u7A00");
    return p.join("\u3001");
  }
  function enforceStyle(notes, spec, durationMs, bpm, lineId) {
    if (!spec || !spec.any || !notes.length) return notes;
    const dur = Math.max(1, +durationMs || 1);
    const beatMs = 6e4 / (+bpm > 1 ? +bpm : 120);
    const tap = spec.tap !== void 0 ? spec.tap : spec.blue ? 2.2 : 1;
    const drag = spec.drag !== void 0 ? spec.drag : spec.yellow ? 2.2 : 1;
    const flick = spec.flick !== void 0 ? spec.flick : spec.red ? 2.2 : 1;
    const hold = spec.hold !== void 0 && typeof spec.hold === "number" ? spec.hold : typeof spec.hold === "boolean" && spec.hold ? 2.2 : 1;
    const density = spec.density !== void 0 ? spec.density : spec.denser ? 1.25 : spec.sparser ? 0.8 : 1;
    let out = notes.slice().sort((a, b) => a.startMs - b.startMs).map((n) => ({ ...n }));
    const wTap = 0.55 * tap, wDrag = 0.22 * drag, wFlick = 0.15 * flick, wHold = 0.08 * hold;
    const sum = wTap + wDrag + wFlick + wHold || 1;
    const share = [wTap / sum, wDrag / sum, wFlick / sum, wHold / sum];
    const typeOfSlot = [1, 4, 3, 2];
    const slotOf = (t) => t === 1 ? 0 : t === 4 ? 1 : t === 3 ? 2 : 3;
    const count = [0, 0, 0, 0];
    for (const n of out) count[slotOf(n.type)]++;
    const weight = [tap, drag, flick, hold];
    const target = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      target[i] = Math.round(share[i] * out.length);
      if (weight[i] > 1) target[i] = Math.max(target[i], count[i]);
    }
    for (let i = 0; i < out.length; i++) {
      const slot = slotOf(out[i].type);
      if (count[slot] <= target[slot]) continue;
      let bestSlot = -1, bestGap = 0;
      for (let j = 0; j < 4; j++) {
        const gap = target[j] - count[j];
        if (gap > bestGap) {
          bestGap = gap;
          bestSlot = j;
        }
      }
      if (bestSlot < 0) break;
      const n = out[i], nt = typeOfSlot[bestSlot];
      if (nt === 1) {
        if (n.type === 2 || n.type === 4 || n.type === 3) {
          n.type = 1;
          n.endMs = n.startMs;
          n.pass = passOfType(1);
        }
      } else if (nt === 2) {
        n.type = 2;
        n.pass = passOfType(2);
        n.endMs = clamp(n.startMs + 380, n.startMs + 120, Math.max(n.startMs + 120, dur));
      } else {
        n.type = nt;
        n.endMs = n.startMs;
        n.pass = passOfType(nt);
      }
      count[slot]--;
      count[bestSlot]++;
    }
    if (density > 1.02) out = addStyleNotes(out, tap, drag, flick, hold, dur, beatMs, lineId);
    else if (density < 0.98) out = thinStyleNotes(out, density);
    return out.sort((a, b) => a.startMs - b.startMs);
  }
  function addStyleNotes(notes, tap, drag, flick, hold, durationMs, beatMs, lineId) {
    if (!notes.length) return notes;
    const stepMs = Math.max(90, Math.floor(beatMs / 2));
    const tol = Math.max(45, Math.floor(beatMs / 6));
    const occupied = notes.map((n) => n.startMs).sort((a, b) => a - b);
    const busy = (t2) => {
      let lo = 0, hi = occupied.length - 1;
      while (lo <= hi) {
        const mid = lo + hi >> 1;
        const v = occupied[mid];
        if (Math.abs(v - t2) <= tol) return true;
        if (v < t2) lo = mid + 1;
        else hi = mid - 1;
      }
      return false;
    };
    const slotType = tap >= drag && tap >= flick && tap >= hold ? 1 : drag >= flick && drag >= hold ? 4 : flick >= hold ? 3 : 2;
    const grid = [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75];
    const cap = Math.round(notes.length * 0.45);
    const added = [];
    let t = stepMs, gi = 0;
    while (t < durationMs && added.length < cap && cap > 0) {
      if (!busy(t)) {
        const x = grid[gi % grid.length];
        gi++;
        const end = slotType === 2 ? Math.min(durationMs, t + 360) : t;
        added.push(makeNote(slotType, t, end, x, passOfType(slotType), lineId, true, {}));
      }
      t += stepMs;
    }
    if (!added.length) return notes;
    return notes.concat(added).sort((a, b) => a.startMs - b.startMs);
  }
  function thinStyleNotes(notes, density) {
    const keep = clamp(density, 0.4, 0.95);
    const drop = Math.max(2, Math.round(1 / (1 - keep)));
    if (notes.length < drop * 2) return notes;
    const out = [];
    for (let i = 0; i < notes.length; i++) if (i % drop !== drop - 1) out.push(notes[i]);
    return out.length ? out : notes;
  }
  async function decodeAudioBlob(blob) {
    const arr = await blob.arrayBuffer();
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const AC = window.AudioContext || window.webkitAudioContext;
    let ctx = null;
    try {
      ctx = OC ? new OC(1, 1, 44100) : AC ? new AC() : null;
    } catch (_) {
      ctx = AC ? new AC() : null;
    }
    if (!ctx) throw new Error("\u65E0\u97F3\u9891\u89E3\u7801\u80FD\u529B");
    const buf = await new Promise((res, rej) => {
      try {
        const p = ctx.decodeAudioData(arr.slice(0), res, rej);
        if (p && p.catch) p.catch(rej);
      } catch (e) {
        rej(e);
      }
    });
    return buf;
  }
  function analyzeBeatsBuffer(buf, onProgress) {
    const sr = buf.sampleRate, ch0 = buf.getChannelData(0), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    const HOP_MS = 10, hop = Math.max(1, Math.floor(sr * HOP_MS / 1e3));
    const maxSamples = Math.min(ch0.length, Math.floor(sr * 120));
    const frames = Math.floor(maxSamples / hop);
    const full = new Float32Array(frames), low = new Float32Array(frames);
    const lpA = 1 - Math.exp(-2 * Math.PI * 150 / sr);
    let lp = 0, lastF = 0, lastL = 0;
    for (let f = 0; f < frames; f++) {
      let ef = 0, el3 = 0;
      const s0 = f * hop;
      for (let i = 0; i < hop; i++) {
        const s = (ch0[s0 + i] || 0) + (ch1 ? ch1[s0 + i] || 0 : 0);
        const m = ch1 ? s * 0.5 : s;
        lp += lpA * (m - lp);
        ef += m * m;
        el3 += lp * lp;
      }
      ef = Math.sqrt(ef / hop);
      el3 = Math.sqrt(el3 / hop);
      full[f] = Math.max(0, ef - lastF);
      low[f] = Math.max(0, el3 - lastL);
      lastF = ef;
      lastL = el3;
      if (onProgress && (f & 1023) === 0) {
        try {
          onProgress(f / frames);
        } catch (_) {
        }
      }
    }
    let bestBpm = 120, bestScore = -1, secondScore = 0;
    for (let bpm2 = 60; bpm2 <= 200; bpm2 += 0.5) {
      const lag = 60 / bpm2 * 1e3 / HOP_MS;
      const l1 = Math.round(lag), l2 = Math.round(lag * 2), l4 = Math.round(lag * 4);
      let sc = 0, cnt = 0;
      for (let i = 0; i + l4 < frames; i++) {
        sc += full[i] * full[i + l1] + full[i + l1] * full[i + l2] * 0.8 + full[i] * full[i + l4] * 1.2;
        cnt++;
      }
      sc = cnt ? sc / cnt : 0;
      sc *= bpm2 < 80 ? 0.75 : bpm2 < 95 ? 0.92 : bpm2 <= 185 ? 1 : 0.9;
      if (sc > bestScore) {
        secondScore = bestScore;
        bestScore = sc;
        bestBpm = bpm2;
      } else if (sc > secondScore) secondScore = sc;
    }
    let bpm = bestBpm;
    if (bpm < 85 && bpm * 2 <= 200) bpm *= 2;
    bpm = Math.round(bpm * 10) / 10;
    const periodF = 60 / bpm * 1e3 / HOP_MS;
    const pInt = Math.round(periodF);
    let bestOff = 0, bestV = -1;
    for (let off = 0; off < pInt; off++) {
      let v = 0, c = 0;
      for (let i = off; i < frames; i += pInt) {
        v += full[i];
        c++;
      }
      v = c ? v / c : 0;
      if (v > bestV) {
        bestV = v;
        bestOff = off;
      }
    }
    const meanOnset = full.reduce((a, b) => a + b, 0) / Math.max(1, frames);
    const meanLow = low.reduce((a, b) => a + b, 0) / Math.max(1, frames);
    const beats = [];
    const totalMs = Math.min(buf.duration * 1e3, 12e4);
    const addBeat = (ms, strength, lowV, highV) => {
      const f = clamp(Math.round(ms / HOP_MS), 0, frames - 1);
      let str = 0, lo = 0;
      for (let d = -2; d <= 2; d++) {
        const k = f + d;
        if (k >= 0 && k < frames) {
          str = Math.max(str, full[k]);
          lo = Math.max(lo, low[k]);
        }
      }
      beats.push({ ms: Math.round(ms), strength: str || strength, low: lo, high: highV || str });
    };
    for (let k = 0; ; k++) {
      const ms = bestOff * HOP_MS + k * (6e4 / bpm);
      if (ms > totalMs) break;
      const f = clamp(Math.round(ms / HOP_MS), 0, frames - 1);
      addBeat(ms, full[f], low[f], full[f]);
      const hms = ms + 3e4 / bpm;
      if (hms <= totalMs) {
        const hf = clamp(Math.round(hms / HOP_MS), 0, frames - 1);
        const hs = full[hf];
        if (hs > meanOnset * 1.8 && hs > full[Math.max(0, f)] * 0.9) addBeat(hms, hs, low[hf], hs);
      }
    }
    const conf = secondScore > 0 ? clamp((bestScore - secondScore) / (bestScore + 1e-9), 0, 1) : 0.5;
    return { bpm, offsetMs: Math.round(bestOff * HOP_MS), confidence: conf, durationMs: Math.round(buf.duration * 1e3), beats, meanOnset, meanLow };
  }
  var PAT = (() => {
    const S = (x, type = 1, holdMs = 0) => ({ x, type, holdMs });
    return {
      jack: { name: "\u7EB5\u8FDE", steps: Array.from({ length: 8 }, () => S(0.5)) },
      interaction: { name: "\u4EA4\u4E92", steps: [-0.6, 0.6, -0.6, 0.6, -0.6, 0.6, -0.6, 0.6].map((x) => S(x)) },
      stairUp: { name: "\u697C\u68AF\u4E0A\u884C", steps: [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 0.25].map((x) => S(x)) },
      stairDown: { name: "\u697C\u68AF\u4E0B\u884C", steps: [0.75, 0.5, 0.25, 0, -0.25, -0.5, -0.75, -0.25].map((x) => S(x)) },
      scatter: { name: "\u6563\u70B9", steps: [0.75, -0.25, 0.25, -0.75, 0, 0.5, -0.5, 0.25].map((x) => S(x)) },
      dragRun: { name: "\u626B\u952E", steps: [-0.4, -0.2, 0, 0.2, 0.4, 0.2, 0, -0.2].map((x) => S(x, 4)) },
      flickRun: { name: "\u7EA2\u952E\u6BB5", steps: [S(0.6, 3), S(-0.6, 3), S(0.3, 1), S(-0.3, 3), S(0.6, 3), S(-0.3, 1), S(0.3, 3), S(-0.6, 1)] },
      holdRun: { name: "\u957F\u6761\u6BB5", steps: [S(-0.5, 2, 380), S(-0.5, 1), S(0.5, 2, 380), S(0.5, 1), S(-0.25, 2, 300), S(-0.25, 1), S(0.25, 1), S(0.25, 1)] },
      jumpMix: { name: "\u8DF3\u8DC3", steps: [0.75, -0.75, 0.5, -0.5, 0, 0.6, -0.6, 0.25].map((x) => S(x)) }
    };
  })();
  function patternSequence(difficulty) {
    const d = clamp(Number.isFinite(difficulty) ? difficulty : 8, 0, 20);
    if (d <= 6) return [PAT.jack, PAT.holdRun, PAT.interaction, PAT.stairUp, PAT.dragRun, PAT.scatter];
    if (d <= 12) return [PAT.jack, PAT.interaction, PAT.stairUp, PAT.scatter, PAT.dragRun, PAT.stairDown, PAT.flickRun];
    return [PAT.stairUp, PAT.scatter, PAT.interaction, PAT.flickRun, PAT.stairDown, PAT.jumpMix, PAT.jack];
  }
  function applyPatternStep(n, st, durationMs) {
    const type = st.type;
    let end = n.startMs;
    if (type === 2) end = Math.min(durationMs, n.startMs + (st.holdMs > 0 ? st.holdMs : 300));
    return { ...n, type, pass: passOfType(type), posX: clamp(st.x, -1, 1), endMs: end, above: true, fake: false };
  }
  function patternRewrite(notes, difficulty, durationMs) {
    if (!notes || !notes.length) return notes || [];
    const seq = patternSequence(difficulty);
    const out = [];
    let i = 0, chunk = 0;
    while (i < notes.length) {
      const tpl = seq[chunk % seq.length];
      const shift = chunk * 3 % tpl.steps.length;
      let k = 0;
      while (i < notes.length && k < tpl.steps.length) {
        out.push(applyPatternStep(notes[i], tpl.steps[(k + shift) % tpl.steps.length], durationMs));
        i++;
        k++;
      }
      chunk++;
    }
    return out;
  }
  function autoGapMs(difficulty, bpm) {
    const beatMs = 6e4 / (+bpm > 1 ? +bpm : 120);
    const beats = difficulty >= 12 ? 0.45 : difficulty >= 6 ? 0.5 : 0.75;
    return Math.round(clamp(beatMs * beats, 60, 900));
  }
  function autoPick(beats, target) {
    if (beats.length <= target) return beats;
    const step = Math.max(1, Math.ceil(beats.length / target));
    const out = [];
    for (let i = 0; i < beats.length && out.length < target; i += step) out.push(beats[i]);
    return out;
  }
  function autoChart(beats, level, lineId, durationMs, bpm, styleSpec) {
    if (!Array.isArray(beats) || !beats.length) return [];
    const dur = Math.max(1, +durationMs || 1);
    const d = clamp(Number.isFinite(level) ? level : 8, 0, 20);
    const beatMs = 6e4 / (+bpm > 1 ? +bpm : 120);
    const target = Math.max(20, Math.round((0.7 + d * 0.13) * (dur / 1e3)));
    const minGap = autoGapMs(d, bpm);
    const sorted = beats.filter((b) => b && Number.isFinite(b.ms) && b.ms >= 0 && b.ms <= dur).sort((a, b) => a.ms - b.ms);
    const src = sorted.length ? sorted : beats.slice().sort((a, b) => a.ms - b.ms);
    const spaced = [];
    let last = -1e9;
    for (const b of src) {
      if (b.ms - last >= minGap) {
        spaced.push(b);
        last = b.ms;
      }
    }
    const picked = autoPick(spaced.length ? spaced : src, target);
    if (!picked.length) return [];
    const base = picked.map((b) => makeNote(1, b.ms, b.ms, 0, 1, lineId, true, {}));
    let out = patternRewrite(base, d, dur);
    out = out.map((n, i) => {
      const b = picked[i] || {};
      const sus = +b.sustainMs || 0;
      if (d <= 15 && sus >= 300 && n.type === 1) {
        return { ...n, type: 2, pass: 4, endMs: Math.min(dur, n.startMs + clamp(sus, 300, 1200)) };
      }
      return n;
    });
    const doubleEvery = d >= 12 ? 6 : d >= 8 ? 9 : 0;
    if (doubleEvery > 0) {
      const extra = [];
      for (let i = 0; i < out.length; i++) {
        if (i % doubleEvery !== 0) continue;
        const b = picked[i];
        if (!b || (+b.strength || 0) < 0.72) continue;
        const n = out[i];
        const x2 = n.posX >= 0 ? -0.75 : 0.75;
        extra.push(makeNote(1, n.startMs, n.startMs, x2, 1, lineId, true, {}));
      }
      out = out.concat(extra);
    }
    out.sort((a, b) => a.startMs - b.startMs);
    if (styleSpec && styleSpec.any) out = enforceStyle(out, styleSpec, dur, bpm, lineId);
    return out;
  }
  async function runOffline(text, ed, ctx = {}) {
    const s = String(text || "").toLowerCase();
    const raw = String(text || "");
    if (!ed) return homeOffline(raw, ctx);
    if (/导出|export/.test(s)) {
      if (!ed.notes.length) return "\u8FD8\u6CA1\u6709\u653E\u4EFB\u4F55\u97F3\u7B26\uFF0C\u5BFC\u51FA\u4E0D\u4E86\u3002";
      if (ctx.exportFn) await ctx.exportFn(true);
      return `\u5DF2\u5BFC\u51FA\uFF1A${ed.meta.name || "chart"}.zip\uFF08\u5171 ${ed.notes.length} \u4E2A\u97F3\u7B26\uFF0C\u6D4F\u89C8\u5668\u5DF2\u5F00\u59CB\u4E0B\u8F7D\uFF09\u3002`;
    }
    if (/(清空|清除|删光|清掉).*(音符|谱面|全部)|^清空$/.test(raw)) {
      const n = ed.notes.length;
      ed.withUndo(() => {
        ed.notes = [];
        ed.markNotesDirty();
        ed.selected.clear();
      });
      ed.cb.onInfo?.();
      ed.invalidate?.();
      return `\u5DF2\u6E05\u7A7A ${n} \u4E2A\u97F3\u7B26\uFF08\u53EF\u7528\u64A4\u9500\u56DE\u9000\uFF09\u3002`;
    }
    if (/(修复|对齐|校准|错位)/.test(raw)) {
      const n = ed.autoCalibrate();
      ed.cb.onInfo?.();
      ed.invalidate?.();
      return n > 0 ? `\u5DF2\u628A ${n} \u4E2A\u504F\u79BB\u7C97\u7EBF\u4E00\u683C\u7684\u97F3\u7B26\u5438\u9644\u56DE\u7C97\u7EBF\uFF08\u53EF\u64A4\u9500\uFF09\u3002` : "\u6CA1\u6709\u9700\u8981\u6821\u51C6\u7684\u97F3\u7B26\uFF1A\u6240\u6709\u97F3\u7B26\u90FD\u5728\u683C\u70B9\u4E0A\u3002";
    }
    if (/(动画|动起来|判定线.*动|加.*关键帧)/.test(raw)) {
      const l = ed.activeLine;
      const t0 = Math.max(0, Math.round(ed.getNow()));
      const span = Math.max(2e3, Math.round((ed.durationMs() || 8e3) / 2 / 1e3) * 1e3);
      ed.withUndo(() => {
        l.keyframes = l.keyframes.filter((k) => k.timeMs !== t0 && k.timeMs !== t0 + span);
        l.keyframes.push({ timeMs: t0, moveX: -0.25, moveY: 0, rotate: -35, speed: Math.max(0.5, l.speed), alpha: l.alpha, scaleX: 1, scaleY: 1 });
        l.keyframes.push({ timeMs: t0 + span, moveX: 0.25, moveY: 0, rotate: 35, speed: Math.max(0.5, l.speed), alpha: l.alpha, scaleX: 1, scaleY: 1 });
        l.keyframes.sort((a, b) => a.timeMs - b.timeMs);
        invalidateLine(l);
      });
      ed.cb.onLinesChanged?.();
      ed.invalidate?.();
      return `\u5DF2\u7ED9\u300C${lineLabel(l)}\u300D\u5728 ${(t0 / 1e3).toFixed(2)}s ~ ${((t0 + span) / 1e3).toFixed(2)}s \u52A0\u4E0A\u79FB\u52A8/\u65CB\u8F6C\u5173\u952E\u5E27\uFF08\u53EF\u64A4\u9500\uFF09\u3002`;
    }
    if (/(写谱|写一份|写个|生成|来一份|来首|自动写谱|做谱|改谱|加点|加音符|蓝键|黄键|红键|长条)/.test(raw)) {
      const spec = styleParse(raw);
      let level = spec.level !== null ? spec.level : 8;
      const mlv = raw.match(/(?:难度|等级|lv)\s*(\d+)/i);
      if (mlv) level = clamp(+mlv[1], 0, 20);
      let count = 0;
      const mc = raw.match(/(\d+)\s*(?:个|颗|枚|块)/);
      if (mc) count = clamp(+mc[1], 4, 800);
      const replace = /(写谱|写一份|写个|生成|来一份|重写|做谱)/.test(raw) && !/(加点|加音符|改谱|添加)/.test(raw);
      const dur = ed.durationMs() || 6e4;
      let notesToAdd = null, engine = "beat";
      if (ctx.getMusicBlob) {
        try {
          const blob = await ctx.getMusicBlob();
          if (blob) {
            const buf = await decodeAudioBlob(blob);
            const an = analyzeBeatsBuffer(buf);
            let beats = an.beats;
            if (count > 0 && beats.length > count) {
              const step = beats.length / count;
              beats = Array.from({ length: count }, (_, i) => beats[Math.floor(i * step)]);
            }
            notesToAdd = autoChart(beats, level, ed.activeLineId, dur, ed.meta.bpm || an.bpm, spec);
            engine = `\u8282\u62CD\u5F15\u64CE\uFF08BPM ${an.bpm}\uFF0C\u7F6E\u4FE1\u5EA6 ${Math.round(an.confidence * 100)}%\uFF09`;
          }
        } catch (_) {
          notesToAdd = null;
        }
      }
      if (!notesToAdd || !notesToAdd.length) {
        engine = "\u7F51\u683C";
        const n = count > 0 ? count : 16;
        const cell = ed.cellMs(), off = +ed.meta.bpmOffsetMs || 0, v = Math.max(1, ed.meta.vLines || 8);
        let t0 = Math.round(Math.round((ed.getNow() - off) / cell) * cell + off);
        if (replace && ed.getNow() < cell * 2) t0 = Math.round(off);
        const maxNotes = Math.max(0, Math.floor((dur - t0) / cell) - 1);
        const total = Math.min(n, maxNotes > 0 ? maxNotes : n);
        notesToAdd = [];
        let seed = (total * 9301 + 49297) % 233280;
        const rnd = () => {
          seed = (seed * 9301 + 49297) % 233280;
          return seed / 233280;
        };
        for (let i = 0; i < total; i++) {
          const t = t0 + Math.round(i * cell * (total > 64 ? Math.max(1, maxNotes * 0.8 / total) : 1));
          if (t > dur - 60) break;
          const type = spec.any ? spec.drag > 1 && rnd() < 0.3 ? 4 : spec.flick > 1 && rnd() > 0.72 ? 3 : spec.hold > 1 && i % 8 === 3 ? 2 : spec.tap >= 1 ? 1 : rnd() > 0.86 ? 4 : 1 : rnd() > 0.86 ? 4 : 1;
          const col = Math.floor(rnd() * (v + 1));
          const posX = clamp(-1 + col * (2 / v), -1, 1);
          notesToAdd.push(type === 2 ? makeNote(2, t, Math.min(dur, t + Math.round(cell * 4)), posX, 4, ed.activeLineId, true, {}) : makeNote(type, t, t, posX, passOfType(type), ed.activeLineId, true, {}));
        }
        notesToAdd = enforceStyle(notesToAdd, spec, dur, ed.meta.bpm, ed.activeLineId);
      }
      ed.beginTx();
      if (replace) ed.notes = notesToAdd;
      else ed.notes = ed.notes.concat(notesToAdd);
      ed.markNotesDirty();
      ed.touch();
      ed.endTx();
      if (notesToAdd.length) ed.seekTo(Math.max(0, notesToAdd[0].startMs - 400));
      ed.cb.onInfo?.();
      ed.invalidate?.();
      return `\u5DF2${replace ? "\u5199\u5165" : "\u6DFB\u52A0"} ${notesToAdd.length} \u4E2A\u97F3\u7B26\uFF08${engine}${spec.any ? "\uFF0C" + styleDescribe(spec) : ""}\uFF09\uFF0CBPM ${trimNum(ed.meta.bpm)}\u3002\u53EF\u64A4\u9500\u3002`;
    }
    if (/bpm|速度|节拍/.test(raw)) {
      if (ctx.getMusicBlob) {
        try {
          const blob = await ctx.getMusicBlob();
          if (blob) {
            const buf = await decodeAudioBlob(blob);
            const an = analyzeBeatsBuffer(buf);
            return `\u672C\u5730\u68C0\u6D4B\u7ED3\u679C\uFF1ABPM ${an.bpm}\uFF08\u9996\u4E2A\u91CD\u62CD ${an.offsetMs}ms\uFF0C\u7F6E\u4FE1\u5EA6 ${Math.round(an.confidence * 100)}%\uFF09\u3002\u53EF\u4EE5\u8BF4\u300C\u5E94\u7528 BPM\u300D\u8BA9\u4E3B\u9875 BPM \u6539\u6210 ${an.bpm}\u3002`;
          }
        } catch (_) {
        }
      }
      return `\u5F53\u524D\u9879\u76EE BPM \u4E3A ${trimNum(ed.meta.bpm)}\uFF08\u504F\u79FB ${trimNum(ed.meta.bpmOffsetMs || 0)} ms\uFF0C\u6A2A\u7EBF ${ed.meta.hLines}\uFF0C\u7AD6\u7EBF ${ed.meta.vLines}\uFF09\u3002\u53EF\u4EE5\u5728\u4E3B\u754C\u9762\u70B9\u300C\u68C0\u6D4B BPM\u300D\uFF0C\u6216\u5728\u300C\u5176\u4ED6 \u2192 \u7F16\u8F91\u300D\u91CC\u76F4\u63A5\u6539\u3002`;
    }
    return "\u6536\u5230\u3002\u79BB\u7EBF\u89C4\u5219\u652F\u6301\uFF1A\n\xB7 \u5199\u4E00\u4EFD 12 \u7EA7\u8C31\uFF0C\u84DD\u952E\u591A\u70B9 / \u5199\u4E00\u4EFD 64 \u4E2A\u97F3\u7B26\u7684\u8C31\n\xB7 \u4FEE\u590D\u9519\u4F4D\u97F3\u7B26 \xB7 \u589E\u52A0\u5224\u5B9A\u7EBF\u52A8\u753B \xB7 \u6E05\u7A7A\u97F3\u7B26 \xB7 \u5BFC\u51FA\u8C31\u9762 \xB7 \u95EE BPM\n\u914D\u7F6E AI \u63A5\u53E3\u540E\u53EF\u7528\u81EA\u7136\u8BED\u8A00\u6539\u8C31\uFF08JSON Lines \u534F\u8BAE\u4F1A\u76F4\u63A5\u5957\u7528\u5230\u8C31\u9762\uFF09\u3002";
  }
  var LS_MEM = "frphi_ai_memory";
  var LS_MEM_COUNT = "frphi_ai_mem_count";
  var MEMORY_KEEP_RECENT = 10;
  function loadAiMemory() {
    try {
      return (localStorage.getItem(LS_MEM) || "").trim();
    } catch (_) {
      return "";
    }
  }
  function saveAiMemory(text) {
    try {
      const s = String(text || "").trim();
      if (s) localStorage.setItem(LS_MEM, s);
      else localStorage.removeItem(LS_MEM);
    } catch (_) {
    }
  }
  function clearAiMemory() {
    try {
      localStorage.removeItem(LS_MEM);
      localStorage.removeItem(LS_MEM_COUNT);
    } catch (_) {
    }
  }
  function memoryCompressedCount() {
    try {
      if (!loadAiMemory()) return 0;
      return Math.max(0, parseInt(localStorage.getItem(LS_MEM_COUNT) || "0", 10) || 0);
    } catch (_) {
      return 0;
    }
  }
  function setMemoryCompressedCount(n) {
    try {
      localStorage.setItem(LS_MEM_COUNT, String(Math.max(0, Math.round(n) || 0)));
    } catch (_) {
    }
  }
  function isContextOverflow(e) {
    if (!e) return false;
    const code = e.status || e.httpCode || 0;
    if (code === 413) return true;
    const m = String(e.message || e).toLowerCase();
    return /context length|context_length|maximum context|context window|too many tokens|maximum number of tokens|prompt is too long|input is too long|reduce the length|request too large|exceeds the maximum|token limit|上下文长度|超过最大|token 上限/.test(m);
  }
  async function chatOnce(ep, messages, opt = {}) {
    const url = ep.baseUrl.replace(/\/+$/, "") + "/chat/completions";
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + ep.apiKey },
      body: JSON.stringify({ model: ep.model || "gpt-4o-mini", messages, temperature: opt.temperature ?? 0.3, max_tokens: opt.maxTokens || 1300, stream: false })
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      const err = new Error("HTTP " + res.status + (t ? " " + t.slice(0, 160) : ""));
      err.status = res.status;
      err.httpCode = res.status;
      throw err;
    }
    const j = await res.json();
    return j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || "";
  }
  async function compressHistory(ep, history, from, to, onStep) {
    const start = clamp(from, 0, history.length), end = clamp(to, start, history.length);
    if (end <= start || !ep || !ep.baseUrl || !ep.apiKey) return false;
    let mem = loadAiMemory(), i = start;
    try {
      while (i < end) {
        let next = i, chars = 0;
        while (next < end && next - i < 12 && (next === i || chars < 6e3)) {
          chars += String(history[next][1] || "").length;
          next++;
        }
        const chunk = history.slice(i, next).map(([me, t]) => (me ? "\u7528\u6237\uFF1A" : "AI\uFF1A") + String(t || "").trim()).filter((s) => s.length > 3).join("\n");
        const msgs = [
          { role: "system", content: "\u4F60\u662F FRPHI \u7684\u8BB0\u5FC6\u6574\u7406\u5668\u3002\u628A\u3010\u5DF2\u6709\u8BB0\u5FC6\u3011\u548C\u3010\u5BF9\u8BDD\u7247\u6BB5\u3011\u5408\u5E76\u6210\u4E00\u4EFD\u957F\u671F\u8BB0\u5FC6\uFF1A\u4FDD\u7559\u7528\u6237\u504F\u597D\u3001\u9879\u76EE/\u8C31\u9762\u8BBE\u5B9A\u3001\u5DF2\u7ECF\u505A\u8FC7\u7684\u51B3\u5B9A\u3001\u5C1A\u672A\u5B8C\u6210\u7684\u4E8B\uFF1B\u5220\u6389\u5BD2\u6684\u548C\u91CD\u590D\u5185\u5BB9\u3002\u7528 Markdown \u5C0F\u6807\u9898\u548C\u77ED\u6761\u76EE\uFF0C\u4E0D\u8D85\u8FC7 1200 \u5B57\u3002\u53EA\u8F93\u51FA\u8BB0\u5FC6\u6B63\u6587\uFF0C\u4E0D\u8981\u89E3\u91CA\u3002" },
          { role: "user", content: "\u3010\u5DF2\u6709\u8BB0\u5FC6\u3011\n" + (mem || "\uFF08\u7A7A\uFF09") + "\n\n\u3010\u5BF9\u8BDD\u7247\u6BB5\u3011\n" + chunk + "\n\n\u8BF7\u8F93\u51FA\u5408\u5E76\u540E\u7684\u957F\u671F\u8BB0\u5FC6\u3002" }
        ];
        const out = (await chatOnce(ep, msgs, { maxTokens: 1300, temperature: 0.3 })).trim();
        if (!out) return false;
        mem = out;
        i = next;
        onStep && onStep(i - start, end - start);
      }
      saveAiMemory(mem);
      setMemoryCompressedCount(end);
      return true;
    } catch (_) {
      return false;
    }
  }
  function stripHtml(s) {
    return String(s || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
  }
  function parseDdgResults(html, max = 8) {
    const out = [];
    const re = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(html)) && out.length < max) {
      const t = stripHtml(m[1]);
      if (t) out.push(t);
    }
    return out;
  }
  function parseBingResults(html, max = 8) {
    const out = [];
    const re = /<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html)) && out.length < max) {
      const t = stripHtml(m[1]);
      if (t) out.push(t);
    }
    return out;
  }
  async function httpGetText(url, timeoutMs = 15e3) {
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), timeoutMs);
      const r = await fetch(url, { signal: ctrl.signal, headers: { "Accept": "text/html,application/xhtml+xml,*/*" } });
      clearTimeout(to);
      if (r.status < 200 || r.status >= 300) return null;
      const t = await r.text();
      return t.length > 6e5 ? t.slice(0, 6e5) : t;
    } catch (_) {
      return null;
    }
  }
  async function agentSearch(q) {
    const s = String(q || "").trim();
    if (!s) return null;
    const enc = encodeURIComponent(s);
    const ddg = await httpGetText("https://html.duckduckgo.com/html/?q=" + enc);
    if (ddg) {
      const titles = parseDdgResults(ddg);
      if (titles.length) return `\u641C\u7D22\u300C${s}\u300D\u7ED3\u679C\uFF1A
` + titles.map((t) => "\xB7 " + t).join("\n");
    }
    const bing = await httpGetText("https://www.bing.com/search?q=" + enc);
    if (bing) {
      const titles = parseBingResults(bing);
      if (titles.length) return `\u641C\u7D22\u300C${s}\u300D\u7ED3\u679C\uFF1A
` + titles.map((t) => "\xB7 " + t).join("\n");
      return `\u641C\u7D22\u300C${s}\u300D\u9875\u9762\u6458\u8981\uFF1A
` + stripHtml(bing).slice(0, 2500);
    }
    return null;
  }
  async function agentFetch(url) {
    const u = String(url || "").trim();
    if (!/^https?:\/\//i.test(u)) return null;
    const html = await httpGetText(u);
    if (!html) return null;
    return `\u7F51\u9875 ${u} \u7684\u6B63\u6587\u6458\u8981\uFF1A
` + stripHtml(html).slice(0, 3e3);
  }
  async function runAgentTool(cmd) {
    const c = cmd && cmd.cmd;
    if (c === "search") return await agentSearch(cmd.q || "");
    if (c === "fetch") return await agentFetch(cmd.url || "");
    return null;
  }
  function splitAgentCommands(full) {
    const text = String(full || "");
    const cmds = [];
    let out = "", i = 0, n = text.length;
    while (i < n) {
      if (text[i] !== "{") {
        out += text[i];
        i++;
        continue;
      }
      let depth = 0, inStr = false, esc = false, j = i, end = -1;
      for (; j < n; j++) {
        const c = text[j];
        if (inStr) {
          if (esc) esc = false;
          else if (c === "\\") esc = true;
          else if (c === '"') inStr = false;
        } else if (c === '"') inStr = true;
        else if (c === "{") depth++;
        else if (c === "}") {
          depth--;
          if (depth === 0) {
            end = j;
            break;
          }
        }
      }
      if (end < 0) {
        out += text.slice(i);
        break;
      }
      const objStr = text.slice(i, end + 1);
      let o = null;
      try {
        o = JSON.parse(objStr);
      } catch (_) {
        o = null;
      }
      if (o && typeof o === "object" && o.cmd !== void 0) cmds.push(o);
      else out += objStr;
      i = end + 1;
    }
    return { text: out.replace(/\n{3,}/g, "\n\n").trim(), cmds };
  }
  var AGENT_KEYS_BOOL = ["smoothMove", "autoEdgeScroll", "doubleHint", "sound", "overlapFrame", "markReverse", "lineHi", "placeLines", "quickSwitch", "hRotate", "ghostPlace", "ghostFrame", "fullMode", "pinchEnabled", "reverse", "hideBars", "hideSideBars", "noteInfo"];
  var AGENT_KEYS_INT = { compatMode: [0, 2], gridMode: [0, 3], ghostShow: [0, 1], realProcess: [0, 2], quickOp: [0, 2] };
  function agentAsBool(v) {
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0;
    const s = String(v ?? "");
    if (/开|true|启用|1/.test(s)) return true;
    if (/关|false|停|0/.test(s)) return false;
    return null;
  }
  async function executeAgentCommand(cmd, ctx = {}) {
    const name = cmd && cmd.cmd;
    if (!name) return null;
    if (name === "search" || name === "fetch") return null;
    if (name === "setting") {
      const key = String(cmd.key || "");
      if (!key || !ctx.setSetting) return null;
      if (AGENT_KEYS_BOOL.includes(key)) {
        const b = agentAsBool(cmd.value);
        if (b === null) return null;
        ctx.setSetting(key, b);
        return `\u5DF2${b ? "\u5F00\u542F" : "\u5173\u95ED"} ${key}\uFF08\u8FDB\u7F16\u8F91\u9875\u751F\u6548\uFF09`;
      }
      if (AGENT_KEYS_INT[key]) {
        const v = Math.round(+cmd.value);
        if (!Number.isFinite(v)) return null;
        const [lo, hi] = AGENT_KEYS_INT[key];
        const nv = clamp(v, lo, hi);
        ctx.setSetting(key, nv);
        return `\u5DF2\u628A ${key} \u8BBE\u4E3A ${nv}\uFF08\u8FDB\u7F16\u8F91\u9875\u751F\u6548\uFF09`;
      }
      return null;
    }
    if (name === "meta") {
      if (!ctx.applyMeta) return null;
      const fields = {};
      for (const k of ["name", "composer", "charter", "level", "bpm", "bpmOffset", "speed", "linePos", "delay", "hLines", "vLines"]) if (cmd[k] !== void 0) fields[k] = cmd[k];
      if (!Object.keys(fields).length) return null;
      const r = await ctx.applyMeta(fields);
      return r || null;
    }
    if (name === "room") return ctx.roomOp ? await ctx.roomOp(cmd.action) || null : null;
    if (name === "project") return ctx.projectOp ? await ctx.projectOp(cmd) || null : null;
    if (name === "song") {
      if (!ctx.generateSong) return null;
      const secs = clamp(Math.round(+cmd.seconds || 30), 5, 180), bpm = clamp(+cmd.bpm || 120, 40, 240);
      return await ctx.generateSong(secs, bpm) || null;
    }
    if (name === "bpm") {
      if (!ctx.getMusicBlob) return null;
      try {
        const blob = await ctx.getMusicBlob();
        if (!blob) return "\u5F53\u524D\u9879\u76EE\u6CA1\u6709\u97F3\u4E50\u3002";
        const buf = await decodeAudioBlob(blob);
        const an = analyzeBeatsBuffer(buf);
        let msg = `\u672C\u5730\u68C0\u6D4B\u7ED3\u679C\uFF1ABPM ${an.bpm}\uFF08\u9996\u4E2A\u91CD\u62CD ${an.offsetMs}ms\uFF0C\u7F6E\u4FE1\u5EA6 ${Math.round(an.confidence * 100)}%\uFF09`;
        if (+cmd.apply === 1 && ctx.applyMeta) {
          const r = await ctx.applyMeta({ bpm: an.bpm, bpmOffset: an.offsetMs });
          msg += "\uFF1B" + (r || "\u5DF2\u5E94\u7528");
        }
        return msg + "\u3002";
      } catch (_) {
        return "BPM \u68C0\u6D4B\u5931\u8D25\uFF08\u97F3\u9891\u53EF\u80FD\u65E0\u6CD5\u89E3\u7801\uFF09\u3002";
      }
    }
    if (name === "export") {
      if (!ctx.exportFn) return null;
      if (ctx.checkNotes && !ctx.checkNotes()) return "\u8FD8\u6CA1\u6709\u653E\u4EFB\u4F55\u97F3\u7B26\uFF0C\u5BFC\u51FA\u4E0D\u4E86\u3002";
      await ctx.exportFn(true);
      return "\u5DF2\u5BFC\u51FA\u8C31\u9762\uFF08\u6D4F\u89C8\u5668\u5DF2\u5F00\u59CB\u4E0B\u8F7D\uFF09\u3002";
    }
    if (name === "clear_chat") {
      if (ctx.clearChat) {
        await ctx.clearChat();
        return "\u5DF2\u6E05\u7A7A\u804A\u5929\u8BB0\u5F55\u548C\u672C\u5730\u8BB0\u5FC6";
      }
      return null;
    }
    if (name === "undo") {
      return ctx.undoAgent ? ctx.undoAgent() : null;
    }
    return null;
  }
  async function homeOffline(raw, ctx) {
    const s = raw.toLowerCase();
    if (/(生成歌曲|生成.*歌|来一首歌|写一首歌|合成)/.test(raw)) {
      if (!ctx.generateSong) return "\u5F53\u524D\u9875\u9762\u65E0\u6CD5\u751F\u6210\u6B4C\u66F2\u3002";
      const m = raw.match(/(\d+)\s*秒/);
      const secs = m ? clamp(+m[1], 5, 180) : 30;
      const mb = raw.match(/(\d+(?:\.\d+)?)\s*bpm/i);
      const bpm = mb ? +mb[1] : 120;
      return await ctx.generateSong(secs, bpm);
    }
    if (/bpm|节拍|速度/.test(raw)) return "\u8BF7\u56DE\u4E3B\u754C\u9762\u70B9\u300C\u68C0\u6D4B BPM\u300D\uFF0C\u6216\u5728\u7F16\u8F91\u9875 AI \u91CC\u95EE BPM\u3002";
    return "\u4E3B\u754C\u9762 AI \u652F\u6301\uFF1A\u914D\u7F6E\u63A5\u53E3\u540E\u81EA\u7531\u5BF9\u8BDD / \u8BA9 AI \u6539\u9879\u76EE\u4FE1\u606F\uFF1B\u672A\u914D\u7F6E\u63A5\u53E3\u65F6\u53EF\u8BF4\u300C\u751F\u6210\u6B4C\u66F2 30 \u79D2 120bpm\u300D\u3002\u8FDB\u5165\u7F16\u8F91\u9875\u540E AI \u53EF\u4EE5\u5199\u8C31\u3001\u6539\u8C31\u3001\u52A0\u5173\u952E\u5E27\u3001\u5BFC\u51FA\u3002";
  }
  var AGENT_DOC = `

\u3010agent \u547D\u4EE4\u3011
\u9700\u8981\u64CD\u4F5C FRPHI \u65F6\uFF0C\u628A\u547D\u4EE4\u505A\u6210\u5355\u72EC\u4E00\u884C JSON\uFF08\u5E26 "cmd" \u5B57\u6BB5\uFF09\uFF0C\u7CFB\u7EDF\u4F1A\u81EA\u52A8\u6267\u884C\u5E76\u628A\u7ED3\u679C\u544A\u8BC9\u4F60\uFF1B\u4E0D\u9700\u8981\u64CD\u4F5C\u65F6\u76F4\u63A5\u56DE\u7B54\u5373\u53EF\uFF08\u95F2\u804A\u3001\u5199\u4F5C\u3001\u89E3\u91CA\u90FD\u884C\uFF09\u3002
{"cmd":"search","q":"\u641C\u7D22\u8BCD"} / {"cmd":"fetch","url":"https://\u2026"} \u2014\u2014 \u8054\u7F51\u641C\u7D22 / \u6293\u7F51\u9875\uFF0C\u7CFB\u7EDF\u4F1A\u628A\u7ED3\u679C\u56DE\u704C\u7ED9\u4F60\u7EE7\u7EED\u4F5C\u7B54
{"cmd":"bpm","apply":1} \u2014\u2014 \u7528\u672C\u5730\u8282\u62CD\u5F15\u64CE\u5206\u6790\u5F53\u524D\u9879\u76EE\u97F3\u4E50\uFF08apply=1 \u540C\u65F6\u5E94\u7528 BPM \u4E0E\u504F\u79FB\uFF09
{"cmd":"export"} \u2014\u2014 \u5BFC\u51FA\u5F53\u524D\u8C31\u9762 .pez
{"cmd":"setting","key":"smoothMove","value":true} \u2014\u2014 \u6539\u7F16\u8F91\u9875\u5F00\u5173\uFF08smoothMove/autoEdgeScroll/doubleHint/sound/overlapFrame/markReverse/lineHi/placeLines/quickSwitch/hRotate/ghostPlace/ghostFrame/fullMode/pinchEnabled/reverse/hideBars/hideSideBars/noteInfo\uFF1B\u6570\u5B57\uFF1AcompatMode 0~2\u3001gridMode 0~3\u3001ghostShow 0~1\u3001realProcess 0~2\u3001quickOp 0~2\uFF09
{"cmd":"meta","name":"\u66F2\u540D","composer":"\u66F2\u5E08","charter":"\u8C31\u5E08","level":"\u96BE\u5EA6","bpm":140,"speed":1,"linePos":60,"delay":0,"bpmOffset":0,"hLines":4,"vLines":8} \u2014\u2014 \u6539\u5F53\u524D\u9879\u76EE\u4FE1\u606F
{"cmd":"room","action":"open"} / {"cmd":"room","action":"close"} \u2014\u2014 \u6253\u5F00\u8054\u673A\u9762\u677F / \u9000\u51FA\u8054\u673A\u623F\u95F4
{"cmd":"project","action":"new"} / "copy" / "delete_all" / "delete_except"(names:[\u2026]) / "delete"(name \u6216 id) / "export" \u2014\u2014 \u9879\u76EE\u7BA1\u7406
{"cmd":"song","seconds":30,"bpm":120} \u2014\u2014 \u5408\u6210\u4E00\u6BB5\u7B80\u5355\u65CB\u5F8B\u5E76\u8BBE\u4E3A\u5F53\u524D\u9879\u76EE\u97F3\u4E50
{"cmd":"clear_chat"} \u2014\u2014 \u6E05\u7A7A\u804A\u5929\u8BB0\u5F55\u4E0E\u672C\u5730\u8BB0\u5FC6\uFF1B{"cmd":"undo"} \u2014\u2014 \u64A4\u56DE\u4E0A\u4E00\u6761 AI \u64CD\u4F5C`;
  async function runAiTurn({ text, ed, history, getMusicBlob, onDelta, exportFn, generateSong: generateSong2, applyMeta: applyMeta2, agentCtx = {}, onStatus }) {
    const ep = (await Promise.resolve().then(() => (init_store(), store_exports))).activeAiEndpoint();
    const configured = !!(ep && ep.baseUrl && ep.apiKey);
    const chatHistory = Array.isArray(history) ? history : [];
    const ctx = { ...agentCtx, ed, getMusicBlob, exportFn, applyMeta: applyMeta2 || agentCtx.applyMeta, generateSong: generateSong2 || agentCtx.generateSong };
    if (!configured) {
      if (!ed && applyMeta2) {
        const m = rawMetaCommand(text);
        if (m) {
          const r = await applyMeta2(m);
          if (r) return { reply: r, offline: true, applied: [] };
        }
      }
      const reply2 = await runOffline(text, ed, { getMusicBlob, exportFn, generateSong: generateSong2 });
      return { reply: reply2, offline: true, applied: [] };
    }
    const digest = ed ? chartDigest(ed) : "";
    const buildMessages = (userFull) => {
      const mem = loadAiMemory();
      let sys = buildSystemPrompt(ep, digest) + AGENT_DOC;
      if (mem) sys += "\n\n\u3010\u957F\u671F\u8BB0\u5FC6\uFF08\u672C\u5730 memory.md\uFF09\u3011\n" + mem;
      const msgs = [{ role: "system", content: sys }];
      const start = mem ? clamp(memoryCompressedCount(), 0, chatHistory.length) : 0;
      for (const [mine, t] of chatHistory.slice(start)) msgs.push({ role: mine ? "user" : "assistant", content: String(t || "").slice(0, 8e3) });
      msgs.push({ role: "user", content: userFull });
      return msgs;
    };
    const request = async (userFull, delta) => {
      const doStream = async () => {
        const ctrl = new AbortController();
        const to = setTimeout(() => ctrl.abort(), 9e4);
        try {
          return await chatStream(ep, buildMessages(userFull), delta, ctrl.signal);
        } finally {
          clearTimeout(to);
        }
      };
      try {
        return await doStream();
      } catch (e) {
        const done = memoryCompressedCount();
        if (isContextOverflow(e) && chatHistory.length > done + MEMORY_KEEP_RECENT) {
          onStatus && onStatus("\u4E0A\u4E0B\u6587\u8D85\u957F\uFF0C\u6B63\u5728\u628A\u8F83\u65E9\u7684\u5BF9\u8BDD\u538B\u7F29\u8FDB\u672C\u5730 memory.md\u2026");
          const ok = await compressHistory(ep, chatHistory, done, chatHistory.length - MEMORY_KEEP_RECENT, (a, b) => onStatus && onStatus(`\u538B\u7F29\u8BB0\u5FC6 ${a}/${b}\u2026`));
          if (ok) return await doStream();
        }
        throw e;
      }
    };
    let full = "";
    try {
      full = await request(text, (d) => onDelta && onDelta(d));
    } catch (e) {
      const reply2 = `\u63A5\u53E3\u8BF7\u6C42\u5931\u8D25\uFF08${e && e.message ? e.message : e}\uFF09\u3002\u5DF2\u5207\u6362\u79BB\u7EBF\u89C4\u5219\u3002

` + await runOffline(text, ed, { getMusicBlob, exportFn, generateSong: generateSong2 });
      return { reply: reply2, offline: true, applied: [] };
    }
    if (!full) return { reply: "\uFF08\u6CA1\u6709\u56DE\u590D\uFF09", offline: false, applied: [] };
    let finalText = full;
    let sp = splitAgentCommands(full);
    const toolCmds = sp.cmds.filter((c) => c.cmd === "search" || c.cmd === "fetch");
    if (toolCmds.length) {
      onStatus && onStatus("AI \u6B63\u5728\u8054\u7F51\u68C0\u7D22\u2026");
      const results = [];
      for (const c of toolCmds) {
        const r = await runAgentTool(c);
        results.push(r || (c.cmd === "search" ? `\u641C\u7D22\u300C${c.q || ""}\u300D\u5931\u8D25\uFF08\u7F51\u7EDC\u4E0D\u53EF\u8FBE\u6216\u8DE8\u57DF\u88AB\u62E6\u622A\uFF09` : `\u6293\u53D6 ${c.url || ""} \u5931\u8D25\uFF08\u7F51\u7EDC\u4E0D\u53EF\u8FBE\u6216\u8DE8\u57DF\u88AB\u62E6\u622A\uFF09`));
      }
      const follow = "\u3010\u5DE5\u5177\u7ED3\u679C\u3011\n" + results.join("\n\n") + "\n\n\u8BF7\u57FA\u4E8E\u4E0A\u9762\u7684\u7ED3\u679C\u76F4\u63A5\u56DE\u7B54\u7528\u6237" + (sp.text.trim() ? `\uFF08\u4F60\u4E4B\u524D\u7684\u56DE\u7B54\uFF1A${sp.text.slice(0, 1200)}\uFF09` : `\uFF08\u7528\u6237\u539F\u59CB\u8BF7\u6C42\uFF1A${text}\uFF09`) + '\uFF1B\u5982\u679C\u7528\u6237\u8981\u5E94\u7528 BPM\uFF0C\u5C31\u8F93\u51FA {"cmd":"bpm","apply":1} \u6216 {"cmd":"meta","bpm":\u6570\u503C}\u3002';
      try {
        onDelta && onDelta("\n\n");
        const full2 = await chatStream(ep, buildMessages(follow), (d) => onDelta && onDelta(d));
        if (full2 && full2.trim()) finalText = full2;
        sp = splitAgentCommands(finalText);
      } catch (_) {
        const plain = [sp.text, "\uFF08\u8054\u7F51\u5DE5\u5177\u7ED3\u679C\uFF1A\n" + results.join("\n") + "\uFF09"].filter(Boolean).join("\n\n");
        sp = { text: plain, cmds: sp.cmds.filter((c) => c.cmd !== "search" && c.cmd !== "fetch") };
      }
    }
    const cmdResults = [];
    for (const c of sp.cmds) {
      try {
        const r = await executeAgentCommand(c, ctx);
        if (r) cmdResults.push(r);
      } catch (e) {
        cmdResults.push(`\u547D\u4EE4 ${c.cmd} \u5931\u8D25\uFF1A${e && e.message ? e.message : e}`);
      }
    }
    let applied = [];
    if (ed && sp.text) {
      const r = applyAiJsonLines(sp.text, ed);
      applied = r.applied || [];
    }
    let reply = String(sp.text || "").trim();
    if (cmdResults.length) reply = (reply ? reply + "\n\n" : "") + cmdResults.join("\n");
    return { reply: reply || "\uFF08\u6CA1\u6709\u56DE\u590D\uFF09", offline: false, applied, cmdResults };
  }
  function rawMetaCommand(text) {
    const out = {};
    const m = (re, key, fn) => {
      const r = String(text).match(re);
      if (r) out[key] = fn ? fn(r[1]) : r[1];
    };
    m(/(?:曲名|歌名|名字)\s*(?:改成|设为|叫|改为|是)?\s*[「"']?([^」"'，。,]+)/, "name", (v) => v.trim());
    m(/(?:曲师|作者)\s*(?:改成|设为|改为|是)?\s*[「"']?([^」"'，。,]+)/, "composer", (v) => v.trim());
    m(/(?:谱师|制谱)\s*(?:改成|设为|改为|是)?\s*[「"']?([^」"'，。,]+)/, "charter", (v) => v.trim());
    m(/(?:难度|等级)\s*(?:改成|设为|改为|是)?\s*([^\s，。,]+)/, "level", (v) => v.trim());
    m(/bpm\s*(?:改成|设为|改为|调到|是|=)?\s*(\d+(?:\.\d+)?)/i, "bpm", (v) => v);
    m(/(?:bpm\s*偏移|偏移)\s*(?:改成|设为|改为|是)?\s*(-?\d+(?:\.\d+)?)/i, "bpmOffset", (v) => v);
    m(/(?:横线数?)\s*(?:改成|设为|改为|是)?\s*(\d+)/, "hLines", (v) => v);
    m(/(?:竖线数?)\s*(?:改成|设为|改为|是)?\s*(\d+)/, "vLines", (v) => v);
    return Object.keys(out).length ? out : null;
  }

  // js/focusnav.js
  var SEL = "button, .p-row, .drawer-item, .tab-chip, [data-kb-item]";
  function visible(el3) {
    if (!el3 || el3.disabled) return false;
    const r = el3.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el3);
    if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) return false;
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    if (top && !el3.contains(top) && !top.contains(el3)) return false;
    return true;
  }
  function collectFocusItems(root) {
    if (!root) return [];
    const list = Array.from(root.querySelectorAll(SEL)).filter(visible);
    return list.filter((el3) => !list.some((p) => p !== el3 && p.contains(el3)));
  }
  function nearestIndex(rects, cur, dir) {
    if (!rects.length) return -1;
    if (cur < 0 || cur >= rects.length) return dir > 0 ? 0 : rects.length - 1;
    const a = rects[cur];
    const cx = a.left + a.width / 2, cy = a.top + a.height / 2;
    let best = cur, bestScore = Infinity;
    for (let i = 0; i < rects.length; i++) {
      if (i === cur) continue;
      const b = rects[i];
      const dx = b.left + b.width / 2 - cx, dy = b.top + b.height / 2 - cy;
      const ok = dir === -2 ? dx < -4 : dir === 2 ? dx > 4 : dir === -1 ? dy < -4 : dy > 4;
      if (!ok) continue;
      const score = Math.abs(dir) === 2 ? Math.abs(dx) + Math.abs(dy) * 3 : Math.abs(dy) + Math.abs(dx) * 3;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }
  function ensureVisible(el3) {
    let p = el3.parentElement;
    while (p && p !== document.body) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1) {
        const er = el3.getBoundingClientRect(), pr = p.getBoundingClientRect();
        const pad2 = 10;
        if (er.bottom > pr.bottom - pad2) p.scrollTop += er.bottom - pr.bottom + pad2;
        else if (er.top < pr.top + pad2) p.scrollTop -= pr.top - er.top + pad2;
        return;
      }
      p = p.parentElement;
    }
  }
  var FocusNav = class {
    constructor() {
      this.el = null;
      this.root = null;
      this.kind = "";
      this.items = [];
      this.index = -1;
      this._raf = 0;
    }
    _box() {
      if (this.el) return this.el;
      const d = document.createElement("div");
      d.id = "kbFocusBox";
      d.className = "kb-focus-box hidden";
      document.body.appendChild(d);
      this.el = d;
      return d;
    }
    clear() {
      this.root = null;
      this.kind = "";
      this.items = [];
      this.index = -1;
      if (this.el) this.el.classList.add("hidden");
      if (this._raf) {
        cancelAnimationFrame(this._raf);
        this._raf = 0;
      }
    }
    /** 切换作用域（优先级变化 / 面板重绘）；同一作用域内只是刷新条目 */
    setScope(root, kind = "") {
      if (this.root === root && this.kind === kind) {
        this.refresh();
        return false;
      }
      this.root = root;
      this.kind = kind;
      this.index = -1;
      this.refresh();
      return true;
    }
    refresh() {
      if (!this.root) {
        this.items = [];
        this.index = -1;
        if (this.el) this.el.classList.add("hidden");
        return;
      }
      this.items = collectFocusItems(this.root);
      if (this.index >= this.items.length) this.index = this.items.length - 1;
      this._paint();
    }
    current() {
      return this.index >= 0 ? this.items[this.index] || null : null;
    }
    move(dir) {
      if (!this.root) return -1;
      if (!this.items.length) this.refresh();
      if (!this.items.length) return -1;
      const rects = this.items.map((e) => e.getBoundingClientRect());
      this.index = nearestIndex(rects, this.index, dir);
      const el3 = this.items[this.index];
      if (el3) ensureVisible(el3);
      this._paint();
      return this.index;
    }
    _paint() {
      const box = this._box();
      if (this._raf) {
        cancelAnimationFrame(this._raf);
        this._raf = 0;
      }
      const el3 = this.current();
      if (!el3 || !document.body.contains(el3)) {
        box.classList.add("hidden");
        return;
      }
      const step = () => {
        const cur = this.current();
        if (!cur || !document.body.contains(cur)) {
          box.classList.add("hidden");
          this._raf = 0;
          return;
        }
        const r = cur.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) {
          box.classList.add("hidden");
        } else {
          box.classList.remove("hidden");
          box.style.left = Math.round(r.left) + "px";
          box.style.top = Math.round(r.top) + "px";
          box.style.width = Math.round(r.width) + "px";
          box.style.height = Math.round(r.height) + "px";
        }
        this._raf = requestAnimationFrame(step);
      };
      step();
    }
    /** 对当前焦点项执行动作：'click' | 'long' | 'swipeLeft' | 'swipeLeft2' | 'swipeRight' | 'swipeRight2' */
    act(kind = "click") {
      if (this.index < 0) {
        this.move(1);
        return false;
      }
      const el3 = this.current();
      if (!el3) return false;
      const tag = el3.tagName;
      const native = tag === "BUTTON" || tag === "INPUT" || tag === "A";
      if (kind === "click") {
        if (el3.dataset && el3.dataset.kbAct) {
          el3.dispatchEvent(new CustomEvent("kb-act", { bubbles: true }));
        } else if (native) el3.click();
        else simulatePointerClick(el3);
        return true;
      }
      if (kind === "long") {
        if (typeof el3._kbLong === "function") {
          el3._kbLong();
          return true;
        }
        return false;
      }
      if (kind.startsWith("swipe")) {
        const left = kind === "swipeLeft" || kind === "swipeLeft2";
        const second = kind === "swipeLeft2" || kind === "swipeRight2";
        if (typeof el3._kbSwipe === "function") {
          el3._kbSwipe(left ? "left" : "right", second);
          return true;
        }
        return false;
      }
      return false;
    }
  };
  function simulatePointerClick(el3) {
    const r = el3.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const base = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, pointerId: 991, pointerType: "mouse", isPrimary: true };
    el3.dispatchEvent(new PointerEvent("pointerdown", { ...base, buttons: 1 }));
    window.dispatchEvent(new PointerEvent("pointerup", { ...base, buttons: 0 }));
    el3.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
  }

  // js/coop.js
  var CH_NAME = "frphi_coop_v1";
  var COOP_ROLE_NONE = 0;
  var COOP_ROLE_HOST = 1;
  var COOP_ROLE_CLIENT = 2;
  var COOP_COLOR_NONE = 0;
  var COOP_COLOR_BLUE = 1;
  var COOP_COLOR_GREEN = 2;
  var COOP_MAX_CLIENTS = 8;
  var MAX_CHART_CHARS = 8 * 1024 * 1024;
  var PING_MS = 1e3;
  var TIMEOUT_MS = 6e3;
  function randCid() {
    return "c" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }
  function genDigits(n) {
    let s = "";
    for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 10);
    return s;
  }
  function randToken() {
    return "q" + Math.random().toString(36).slice(2, 10);
  }
  function devName() {
    return "\u7F51\u9875\u7AEF\u73A9\u5BB6";
  }
  var Coop = {
    role: COOP_ROLE_NONE,
    password: "",
    quickToken: "",
    myCid: "",
    myId: 0,
    hostName: "",
    players: [],
    // [{ id, name, cid, ip, color, confirmed }]
    chartText: "",
    metaJson: "",
    gameDelaySec: 1,
    gameOn: false,
    gamePaused: false,
    pendingAsk: false,
    pendingDelay: 1,
    chatLog: [],
    // [{ n, d, at, mine }]
    logs: [],
    media: null,
    // { music: Blob|null, musicLabel, image: Blob|null, imageLabel } 房主共享给客户端
    cb: {},
    // { onPlayers, onChart, onChat, onStatus, onClosed, onAskStart, onStart, onStop, onPause, onResume, onJoinErr, onFound, onGameEnd, onMedia }
    _ch: null,
    _ws: null,
    _lastSeen: /* @__PURE__ */ new Map(),
    _hostSeen: 0,
    _timer: null,
    _chartTimer: null,
    _discover: null,
    _joinWait: null,
    _mediaRx: null,
    // WebSocket 中继分片接收状态（跨设备房间媒体）
    isInRoom() {
      return this.role !== COOP_ROLE_NONE;
    },
    me() {
      return this.players.find((p) => p.id === this.myId) || null;
    },
    blue() {
      return this.players.find((p) => p.color === COOP_COLOR_BLUE) || null;
    },
    greens() {
      return this.players.filter((p) => p.color === COOP_COLOR_GREEN);
    },
    orderedPlayers() {
      return this.players.slice().sort((a, b) => a.id - b.id);
    },
    log(msg) {
      this.logs.push(`[${(/* @__PURE__ */ new Date()).toLocaleTimeString()}] ${msg}`);
      if (this.logs.length > 200) this.logs.splice(0, 100);
    },
    status(msg) {
      try {
        this.cb.onStatus?.(msg);
      } catch (_) {
      }
    }
  };
  function emit(t, obj) {
    const send = (m) => {
      try {
        if (Coop._ch) Coop._ch.postMessage(m);
      } catch (_) {
      }
      try {
        if (Coop._ws && Coop._ws.readyState === 1) Coop._ws.send(JSON.stringify(m));
      } catch (_) {
      }
    };
    send({ ...obj, t, from: Coop.myCid, at: Date.now() });
  }
  function publicPlayers() {
    return Coop.players.map((p) => ({ id: p.id, name: p.name, ip: p.ip, color: p.color, confirmed: p.confirmed }));
  }
  function emitBc(m) {
    try {
      if (Coop._ch) Coop._ch.postMessage(m);
    } catch (_) {
    }
  }
  function emitWsRaw(m) {
    try {
      if (Coop._ws && Coop._ws.readyState === 1) Coop._ws.send(JSON.stringify(m));
    } catch (_) {
    }
  }
  var MEDIA_CHUNK = 32 * 1024;
  function bytesToB64(u8) {
    let s = "";
    const step = 32768;
    for (let i = 0; i < u8.length; i += step) s += String.fromCharCode.apply(null, u8.subarray(i, i + step));
    return btoa(s);
  }
  function b64ToBytes(b64) {
    const s = atob(b64);
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }
  function sendMediaOverWs(to, media) {
    if (!Coop._ws || Coop._ws.readyState !== 1) return;
    const items = [];
    for (const kind of ["music", "image"]) {
      const b = media && media[kind];
      if (b && typeof b === "object" && typeof b.arrayBuffer === "function") items.push({ kind, label: kind === "music" ? media.musicLabel || "" : media.imageLabel || "", mime: b.type || "", size: b.size || 0 });
    }
    if (!items.length) return;
    emitWsRaw({ t: "mediainfo", to, from: Coop.myCid, at: Date.now(), items });
    for (const it of items) {
      const b = media[it.kind];
      b.arrayBuffer().then((ab) => {
        const u8 = new Uint8Array(ab);
        const total = Math.ceil(u8.length / MEDIA_CHUNK);
        for (let seq = 0; seq < total; seq++) {
          const part = u8.subarray(seq * MEDIA_CHUNK, Math.min(u8.length, (seq + 1) * MEDIA_CHUNK));
          emitWsRaw({ t: "mediachunk", to, from: Coop.myCid, at: Date.now(), kind: it.kind, seq, total, data: bytesToB64(part) });
        }
      }).catch(() => {
      });
    }
  }
  function handleMediaWs(m) {
    if (m.to && m.to !== Coop.myCid) return;
    if (m.t === "mediainfo") {
      const rx2 = { items: Array.isArray(m.items) ? m.items : [], parts: {}, got: {}, total: {}, from: m.from || "" };
      Coop._hostSeen = Date.now();
      Coop._mediaRx = rx2;
      Coop.status("\u623F\u4E3B\u6B63\u5728\u4F20\u8F93\u623F\u95F4\u7D20\u6750\u2026");
      return;
    }
    const rx = Coop._mediaRx;
    if (!rx || rx.from && m.from && rx.from !== m.from) return;
    const kind = String(m.kind || "");
    if (!kind) return;
    const it = rx.items.find((x) => x.kind === kind);
    if (!it) return;
    const seq = m.seq | 0, total = m.total | 0;
    const buckets = rx.parts[kind] = rx.parts[kind] || {};
    if (!(seq in buckets) && seq >= 0 && seq < total) buckets[seq] = b64ToBytes(String(m.data || ""));
    rx.got[kind] = Object.keys(buckets).length;
    rx.total[kind] = total;
    if (total > 0 && rx.got[kind] >= total) {
      const ordered = [];
      for (let i = 0; i < total; i++) ordered.push(buckets[i] || new Uint8Array(0));
      const buf = new Blob(ordered, { type: it.mime || "" });
      rx.blobs = rx.blobs || {};
      rx.blobs[kind] = buf;
      rx.labels = rx.labels || {};
      rx.labels[kind] = it.label || "";
      delete rx.parts[kind];
      delete rx.got[kind];
      delete rx.total[kind];
      if (rx.items.every((x) => rx.blobs[x.kind])) {
        const done = { music: rx.blobs.music || null, musicLabel: rx.labels.music || "", image: rx.blobs.image || null, imageLabel: rx.labels.image || "" };
        Coop._mediaRx = null;
        try {
          Coop.cb.onMedia?.(done);
        } catch (_) {
        }
        Coop.status("\u5DF2\u6536\u5230\u623F\u95F4\u7D20\u6750");
      }
    }
  }
  function openChannel() {
    if (Coop._ch) return Coop._ch;
    if (typeof BroadcastChannel === "undefined") return null;
    const ch = new BroadcastChannel(CH_NAME);
    ch.onmessage = (ev) => onMessage(ev.data);
    Coop._ch = ch;
    return ch;
  }
  function openRelay(url) {
    if (!url || typeof WebSocket === "undefined") return;
    try {
      const ws = new WebSocket(url);
      ws.onmessage = (ev) => {
        try {
          onMessage(JSON.parse(ev.data));
        } catch (_) {
        }
      };
      ws.onopen = () => {
        Coop.log("\u4E2D\u7EE7\u5DF2\u8FDE\u63A5 " + url);
      };
      ws.onclose = () => {
        Coop.log("\u4E2D\u7EE7\u5DF2\u65AD\u5F00");
      };
      Coop._ws = ws;
    } catch (_) {
      Coop._ws = null;
    }
  }
  function closeChannel() {
    try {
      if (Coop._ch) Coop._ch.close();
    } catch (_) {
    }
    try {
      if (Coop._ws) Coop._ws.close();
    } catch (_) {
    }
    Coop._ch = null;
    Coop._ws = null;
  }
  function startTimers() {
    stopTimers();
    Coop._timer = setInterval(() => {
      const now = Date.now();
      if (Coop.role === COOP_ROLE_HOST) {
        let changed = false;
        for (const p of Coop.players.slice()) {
          if (p.id === 0) continue;
          if (now - (Coop._lastSeen.get(p.cid) || 0) > TIMEOUT_MS) {
            Coop.players = Coop.players.filter((x) => x !== p);
            changed = true;
            Coop.log("\u5BA2\u6237\u7AEF\u8D85\u65F6\u65AD\u5F00\uFF1A" + p.name);
          }
        }
        emit("ping", { host: Coop.hostName, role: 1 });
        if (changed) {
          emit("players", { p: publicPlayers() });
          notifyPlayers();
        }
        if (Coop.pendingAsk) {
          const others = Coop.players.filter((p) => p.id !== 0);
          if (others.length && others.every((p) => p.confirmed)) {
            const d = Coop.pendingDelay;
            Coop.pendingAsk = false;
            startGame(d);
          }
        }
      } else if (Coop.role === COOP_ROLE_CLIENT) {
        emit("ping", {});
        if (Coop._hostSeen && now - Coop._hostSeen > TIMEOUT_MS + 2e3) closeAndNotify("\u4E0E\u623F\u4E3B\u7684\u8FDE\u63A5\u5DF2\u65AD\u5F00");
      }
    }, PING_MS);
  }
  function stopTimers() {
    if (Coop._timer) {
      clearInterval(Coop._timer);
      Coop._timer = null;
    }
    if (Coop._chartTimer) {
      clearTimeout(Coop._chartTimer);
      Coop._chartTimer = null;
    }
  }
  function notifyPlayers() {
    try {
      Coop.cb.onPlayers?.(Coop.players.slice());
    } catch (_) {
    }
  }
  function closeAndNotify(msg) {
    const cb = Coop.cb;
    leave(false);
    try {
      cb.onClosed?.(msg);
    } catch (_) {
    }
  }
  function onMessage(m) {
    if (!m || typeof m !== "object") return;
    if (m.from && m.from === Coop.myCid && !m.to) return;
    if (m.t === "mediainfo" || m.t === "mediachunk") {
      if (Coop.role === COOP_ROLE_CLIENT) handleMediaWs(m);
      return;
    }
    if (Coop.role === COOP_ROLE_HOST) hostHandle(m);
    else if (Coop.role === COOP_ROLE_CLIENT) clientHandle(m);
    else if (m.t === "beacon" && Coop._discover && (!m.to || m.to === Coop.myCid)) {
      const d = Coop._discover;
      Coop._discover = null;
      try {
        d(m);
      } catch (_) {
      }
    }
  }
  function hostHandle(m) {
    const t = m.t;
    if (t === "join") {
      if (Coop.players.length > COOP_MAX_CLIENTS) {
        emit("joinerr", { to: m.from, msg: "\u623F\u95F4\u5DF2\u6EE1" });
        return;
      }
      const ok = m.pw === Coop.password || Coop.quickToken && m.pw === Coop.quickToken;
      if (!ok) {
        emit("joinerr", { to: m.from, msg: "\u5BC6\u7801\u9519\u8BEF" });
        Coop.log("\u62D2\u7EDD\u52A0\u5165\uFF1A\u5BC6\u7801\u9519\u8BEF");
        return;
      }
      if (Coop.players.some((p) => p.cid === m.from)) {
      }
      const id = Math.max(0, ...Coop.players.map((p) => p.id)) + 1;
      let pl = Coop.players.find((p) => p.cid === m.from);
      if (!pl) {
        pl = { id, name: String(m.name || "\u8BBE\u5907" + id).slice(0, 24), cid: m.from, ip: "\u672C\u673A", color: COOP_COLOR_NONE, confirmed: false };
        Coop.players.push(pl);
      }
      Coop._lastSeen.set(m.from, Date.now());
      emit("joinok", { to: m.from, id: pl.id, chart: Coop.chartText, meta: Coop.metaJson, players: publicPlayers() });
      if (Coop.media && (Coop.media.music || Coop.media.image)) {
        const bcPayload = { t: "media", to: m.from, from: Coop.myCid, at: Date.now(), music: Coop.media.music || null, musicLabel: Coop.media.musicLabel || "", image: Coop.media.image || null, imageLabel: Coop.media.imageLabel || "" };
        emitBc(bcPayload);
        sendMediaOverWs(m.from, Coop.media);
      }
      emit("players", { p: publicPlayers() });
      notifyPlayers();
      Coop.log("\u5BA2\u6237\u7AEF\u52A0\u5165\uFF1A" + pl.name + "\uFF08id=" + pl.id + "\uFF09");
      Coop.status("\u6709\u8BBE\u5907\u52A0\u5165\uFF1A" + pl.name);
    } else if (t === "ping") {
      if (m.from) Coop._lastSeen.set(m.from, Date.now());
    } else if (t === "leave") {
      const p = Coop.players.find((x) => x.cid === m.from);
      if (p) {
        Coop.players = Coop.players.filter((x) => x !== p);
        emit("players", { p: publicPlayers() });
        notifyPlayers();
        Coop.log("\u8BBE\u5907\u79BB\u5F00\uFF1A" + p.name);
      }
    } else if (t === "discover") {
      emit("beacon", { to: m.from, room: true, name: Coop.hostName, pwDigits: Coop.password.length, quickToken: Coop.quickToken, players: Coop.players.length });
    } else if (t === "chart") {
      const d = String(m.d || "");
      if (d.length > MAX_CHART_CHARS) {
        Coop.log("\u5BF9\u7AEF\u53D1\u6765\u7684\u8C31\u9762\u8FC7\u5927\uFF0C\u5DF2\u5FFD\u7565");
        return;
      }
      Coop.chartText = d;
      emit("chart", { d, src: m.from || "" });
      try {
        Coop.cb.onChart?.(d, true, m.from || "");
      } catch (_) {
      }
    } else if (t === "chat") {
      const d = String(m.d || "").slice(0, 512), n = String(m.n || "\u8BBE\u5907");
      Coop.chatLog.push({ n, d, at: Date.now(), mine: !!m.from && m.from === Coop.myCid });
      try {
        Coop.cb.onChat?.(n, d);
      } catch (_) {
      }
      emit("chat", { n, d });
    } else if (t === "frame") {
      applyFrame(m.i | 0, m.c | 0);
    } else if (t === "confirm") {
      const p = Coop.players.find((x) => x.id === (m.i | 0));
      if (p) {
        p.confirmed = true;
        emit("players", { p: publicPlayers() });
        notifyPlayers();
      }
    } else if (t === "ask") {
      Coop.pendingAsk = true;
      Coop.pendingDelay = +m.delay || Coop.gameDelaySec;
      for (const p of Coop.players) if (p.id !== 0) p.confirmed = false;
      emit("ask", { delay: Coop.pendingDelay });
      notifyPlayers();
    } else if (t === "start") {
      Coop.gameOn = true;
      Coop.gamePaused = false;
      emit("start", { delay: +m.delay || Coop.gameDelaySec });
      try {
        Coop.cb.onStart?.(+m.delay || Coop.gameDelaySec);
      } catch (_) {
      }
    } else if (t === "stop") {
      Coop.gameOn = false;
      Coop.gamePaused = false;
      emit("stop", {});
      try {
        Coop.cb.onStop?.();
      } catch (_) {
      }
    } else if (t === "pause") {
      Coop.gamePaused = true;
      emit("pause", {});
      try {
        Coop.cb.onPause?.();
      } catch (_) {
      }
    } else if (t === "resume") {
      Coop.gamePaused = false;
      emit("resume", {});
      try {
        Coop.cb.onResume?.();
      } catch (_) {
      }
    } else if (t === "kick") {
      const i = m.i | 0;
      if (i === 0) {
        emit("bye", { msg: "\u623F\u4E3B\u5173\u95ED\u4E86\u623F\u95F4" });
        closeAndNotify("\u623F\u95F4\u5DF2\u5173\u95ED");
        return;
      }
      const p = Coop.players.find((x) => x.id === i);
      if (!p) return;
      Coop.players = Coop.players.filter((x) => x !== p);
      emit("bye", { to: p.cid, msg: "\u4F60\u5DF2\u88AB\u8E22\u51FA\u623F\u95F4" });
      emit("players", { p: publicPlayers() });
      notifyPlayers();
      Coop.log("\u8E22\u51FA\u73A9\u5BB6\uFF1A" + p.name);
    }
  }
  function applyFrame(i, c) {
    const p = Coop.players.find((x) => x.id === i);
    if (!p) return;
    if (c === COOP_COLOR_BLUE) {
      for (const o of Coop.players) if (o !== p && o.color === COOP_COLOR_BLUE) o.color = COOP_COLOR_NONE;
    }
    p.color = p.color === c ? COOP_COLOR_NONE : c;
    p.confirmed = false;
    emit("players", { p: publicPlayers() });
    notifyPlayers();
  }
  function clientHandle(m) {
    if (m.to && m.to !== Coop.myCid) return;
    const t = m.t;
    if (t === "joinok") {
      Coop._hostSeen = Date.now();
      Coop.myId = m.id | 0;
      Coop.players = Array.isArray(m.players) ? m.players.map((p) => ({ ...p })) : [];
      Coop.chartText = String(m.chart || "");
      Coop.metaJson = String(m.meta || "");
      if (Coop._joinWait) {
        const w = Coop._joinWait;
        Coop._joinWait = null;
        clearTimeout(w.to);
        w.resolve(true);
      }
      notifyPlayers();
      try {
        Coop.cb.onChart?.(Coop.chartText, false, "");
      } catch (_) {
      }
      Coop.log("\u5DF2\u52A0\u5165\u623F\u95F4\uFF0Cid=" + Coop.myId);
      Coop.status("\u5DF2\u52A0\u5165\u623F\u95F4");
    } else if (t === "joinerr") {
      const msg = String(m.msg || "\u52A0\u5165\u5931\u8D25");
      if (Coop._joinWait) {
        const w = Coop._joinWait;
        Coop._joinWait = null;
        clearTimeout(w.to);
        w.resolve(false);
      }
      leave(false);
      try {
        Coop.cb.onJoinErr?.(msg);
      } catch (_) {
      }
    } else if (t === "media") {
      Coop._hostSeen = Date.now();
      const okBlob = (b) => b && typeof b === "object" && typeof b.size === "number" || b === null;
      if (!okBlob(m.music) || !okBlob(m.image)) return;
      try {
        Coop.cb.onMedia?.({ music: m.music || null, musicLabel: m.musicLabel || "", image: m.image || null, imageLabel: m.imageLabel || "" });
      } catch (_) {
      }
    } else if (t === "players") {
      Coop._hostSeen = Date.now();
      Coop.players = Array.isArray(m.p) ? m.p.map((p) => ({ ...p })) : [];
      notifyPlayers();
    } else if (t === "chart") {
      Coop._hostSeen = Date.now();
      Coop.chartText = String(m.d || "");
      try {
        Coop.cb.onChart?.(Coop.chartText, true, m.src || "");
      } catch (_) {
      }
    } else if (t === "chat") {
      Coop._hostSeen = Date.now();
      const d = String(m.d || "").slice(0, 512), n = String(m.n || "\u8BBE\u5907");
      Coop.chatLog.push({ n, d, at: Date.now(), mine: false });
      try {
        Coop.cb.onChat?.(n, d);
      } catch (_) {
      }
    } else if (t === "ask") {
      Coop.pendingAsk = true;
      Coop.pendingDelay = +m.delay || Coop.gameDelaySec;
      try {
        Coop.cb.onAskStart?.(Coop.pendingDelay);
      } catch (_) {
      }
    } else if (t === "start") {
      Coop._hostSeen = Date.now();
      Coop.gameOn = true;
      Coop.gamePaused = false;
      Coop.pendingAsk = false;
      try {
        Coop.cb.onStart?.(+m.delay || Coop.gameDelaySec);
      } catch (_) {
      }
    } else if (t === "stop") {
      Coop.gameOn = false;
      Coop.gamePaused = false;
      Coop.pendingAsk = false;
      try {
        Coop.cb.onStop?.();
      } catch (_) {
      }
    } else if (t === "pause") {
      Coop.gamePaused = true;
      try {
        Coop.cb.onPause?.();
      } catch (_) {
      }
    } else if (t === "resume") {
      Coop.gamePaused = false;
      try {
        Coop.cb.onResume?.();
      } catch (_) {
      }
    } else if (t === "bye") {
      const msg = String(m.msg || "\u623F\u95F4\u5DF2\u5173\u95ED");
      closeAndNotify(msg);
    } else if (t === "ping") {
      Coop._hostSeen = Date.now();
    }
  }
  function hostRoom({ name = "", pwDigits = 4, chart = "", meta = "", relay = "" } = {}) {
    leave(false);
    openChannel();
    if (!Coop._ch && !relay) return "";
    Coop.role = COOP_ROLE_HOST;
    Coop.myCid = randCid();
    Coop.myId = 0;
    Coop.password = genDigits(Math.max(2, Math.min(8, pwDigits | 0 || 4)));
    Coop.quickToken = randToken();
    Coop.hostName = String(name || devName()).slice(0, 24);
    Coop.players = [{ id: 0, name: Coop.hostName, cid: Coop.myCid, ip: "\u672C\u673A", color: COOP_COLOR_NONE, confirmed: false }];
    Coop.chartText = String(chart || "");
    Coop.metaJson = String(meta || "");
    Coop.chatLog = [];
    Coop.logs = [];
    Coop.gameOn = false;
    Coop.gamePaused = false;
    Coop.pendingAsk = false;
    Coop._lastSeen.set(Coop.myCid, Date.now());
    if (relay) openRelay(relay);
    startTimers();
    notifyPlayers();
    Coop.log("\u5DF2\u5F00\u623F\uFF0C\u5BC6\u7801 " + Coop.password.length + " \u4F4D");
    Coop.status("\u623F\u95F4\u5DF2\u5F00");
    return Coop.password;
  }
  async function joinRoom({ pw = "", name = "", relay = "" } = {}) {
    leave(false);
    openChannel();
    if (!Coop._ch && !relay) return { ok: false, msg: "\u6D4F\u89C8\u5668\u4E0D\u652F\u6301\u8054\u673A\u901A\u9053" };
    Coop.role = COOP_ROLE_CLIENT;
    Coop.myCid = randCid();
    Coop.myId = -1;
    Coop.players = [];
    Coop.chartText = "";
    Coop.chatLog = [];
    if (relay) openRelay(relay);
    const done = new Promise((resolve) => {
      const to = setTimeout(() => {
        if (Coop._joinWait) {
          Coop._joinWait = null;
          resolve(false);
          if (Coop.role === COOP_ROLE_CLIENT) leave(false);
          try {
            Coop.cb.onJoinErr?.("\u672A\u627E\u5230\u623F\u95F4\u6216\u5BC6\u7801\u9519\u8BEF\uFF08\u623F\u4E3B\u9700\u8981\u5148\u5728\u540C\u4E00\u6D4F\u89C8\u5668\u91CC\u5F00\u623F\uFF09");
          } catch (_) {
          }
        }
      }, 4e3);
      Coop._joinWait = { resolve, to };
    });
    startTimers();
    emit("join", { pw: String(pw || ""), name: String(name || devName()).slice(0, 24) });
    Coop.log("\u6B63\u5728\u52A0\u5165\u623F\u95F4\u2026");
    const ok = await done;
    if (!ok) return { ok: false, msg: "\u672A\u627E\u5230\u623F\u95F4\u6216\u5BC6\u7801\u9519\u8BEF" };
    return { ok: true, id: Coop.myId, players: Coop.players };
  }
  function discoverRoom(timeoutMs = 2e3, relay = "") {
    openChannel();
    if (relay) openRelay(relay);
    Coop.myCid = Coop.myCid || randCid();
    return new Promise((resolve) => {
      let done = false;
      const to = setTimeout(() => {
        if (!done) {
          done = true;
          Coop._discover = null;
          resolve(null);
        }
      }, timeoutMs);
      Coop._discover = (m) => {
        if (done) return;
        done = true;
        clearTimeout(to);
        Coop._discover = null;
        resolve({ name: m.name || "", pwDigits: m.pwDigits | 0, quickToken: m.quickToken || "", players: m.players | 0 });
      };
      emit("discover", {});
    });
  }
  function setRoomMedia(media) {
    Coop.media = media ? { music: media.music || null, musicLabel: media.musicLabel || "", image: media.image || null, imageLabel: media.imageLabel || "" } : null;
  }
  function leave(notify = true) {
    const wasRole = Coop.role;
    stopTimers();
    if (wasRole && notify) {
      if (wasRole === COOP_ROLE_CLIENT) emit("leave", {});
      else if (wasRole === COOP_ROLE_HOST) emit("bye", { msg: "\u623F\u4E3B\u5173\u95ED\u4E86\u623F\u95F4" });
    }
    Coop.role = COOP_ROLE_NONE;
    Coop.myId = 0;
    Coop.players = [];
    Coop.chartText = "";
    Coop.metaJson = "";
    Coop.media = null;
    Coop.gameOn = false;
    Coop.gamePaused = false;
    Coop.pendingAsk = false;
    Coop._hostSeen = 0;
    Coop._lastSeen.clear();
    Coop._joinWait = null;
    Coop._discover = null;
    Coop._mediaRx = null;
    closeChannel();
    notifyPlayers();
  }
  function sendChart(text) {
    if (!Coop.isInRoom()) return;
    const d = String(text || "");
    if (d.length > MAX_CHART_CHARS) return;
    Coop.chartText = d;
    emit("chart", { d, src: Coop.myCid });
  }
  function scheduleChart(getText) {
    if (!Coop.isInRoom() || typeof getText !== "function") return;
    if (Coop._chartTimer) clearTimeout(Coop._chartTimer);
    Coop._chartTimer = setTimeout(() => {
      Coop._chartTimer = null;
      try {
        const t = getText();
        if (typeof t === "string" && t && t !== Coop.chartText) sendChart(t);
      } catch (_) {
      }
    }, 150);
  }
  function sendChat(text) {
    const d = String(text || "").trim().slice(0, 512);
    if (!d || !Coop.isInRoom()) return;
    const n = Coop.hostName && Coop.role === COOP_ROLE_HOST ? Coop.hostName : Coop.me()?.name || devName();
    Coop.chatLog.push({ n, d, at: Date.now(), mine: true });
    emit("chat", { n, d });
    try {
      Coop.cb.onChat?.(n, d);
    } catch (_) {
    }
  }
  function setFrame(id, color) {
    if (!Coop.isInRoom()) return;
    if (Coop.role === COOP_ROLE_HOST) applyFrame(id | 0, color | 0);
    else emit("frame", { i: id | 0, c: color | 0 });
  }
  function confirmPlayer(id = Coop.myId) {
    if (!Coop.isInRoom()) return;
    if (Coop.role === COOP_ROLE_HOST) {
      const p = Coop.players.find((x) => x.id === (id | 0));
      if (p) {
        p.confirmed = true;
        emit("players", { p: publicPlayers() });
        notifyPlayers();
      }
    } else emit("confirm", { i: id | 0 });
  }
  function askStart(delay = Coop.gameDelaySec) {
    if (Coop.role !== COOP_ROLE_HOST) return;
    Coop.pendingAsk = true;
    Coop.pendingDelay = +delay || Coop.gameDelaySec;
    for (const p of Coop.players) if (p.id !== 0) p.confirmed = false;
    emit("ask", { delay: Coop.pendingDelay });
    notifyPlayers();
    Coop.log("\u5DF2\u53D1\u51FA\u5F00\u59CB\u8BF7\u6C42\uFF08\u7B49\u5F85\u6253\u65B9\u786E\u8BA4\uFF09");
    if (Coop.players.filter((p) => p.id !== 0).length === 0) {
      Coop.pendingAsk = false;
      startGame(Coop.pendingDelay);
    }
  }
  function requestStart(delay = Coop.gameDelaySec) {
    if (!Coop.isInRoom()) return;
    if (Coop.role === COOP_ROLE_HOST) {
      askStart(delay);
      return;
    }
    Coop.pendingAsk = true;
    Coop.pendingDelay = +delay || Coop.gameDelaySec;
    emit("ask", { delay: Coop.pendingDelay });
  }
  function startGame(delay = Coop.gameDelaySec) {
    if (Coop.role !== COOP_ROLE_HOST) return;
    Coop.gameOn = true;
    Coop.gamePaused = false;
    Coop.pendingAsk = false;
    emit("start", { delay: +delay || Coop.gameDelaySec });
    try {
      Coop.cb.onStart?.(+delay || Coop.gameDelaySec);
    } catch (_) {
    }
  }
  function stopGame() {
    if (!Coop.isInRoom()) return;
    Coop.gameOn = false;
    Coop.gamePaused = false;
    emit("stop", {});
    try {
      Coop.cb.onStop?.();
    } catch (_) {
    }
  }
  function pauseGame() {
    if (!Coop.isInRoom()) return;
    Coop.gamePaused = true;
    emit("pause", {});
    try {
      Coop.cb.onPause?.();
    } catch (_) {
    }
  }
  function resumeGame() {
    if (!Coop.isInRoom()) return;
    Coop.gamePaused = false;
    emit("resume", {});
    try {
      Coop.cb.onResume?.();
    } catch (_) {
    }
  }
  function kickPlayer(id) {
    if (!Coop.isInRoom()) return;
    if (Coop.role === COOP_ROLE_HOST) hostHandle({ t: "kick", i: id | 0 });
    else emit("kick", { i: id | 0 });
  }

  // js/record-ui.js
  var W2 = 1600;
  var H2 = 900;
  var dp2 = (v) => v * DP;
  var MENU_ON = "#FFEB3B";
  var MENU_OFF = "#FFFFFF";
  var ON_OFF = (on) => on ? MENU_ON : MENU_OFF;
  function initRecordUI(editor2, audio2, api) {
    const R = {
      menuOpen: false,
      draggingSeek: false,
      saveFlashUntil: 0,
      saveFlashText: "",
      barsBeforePlay: null,
      gridBeforePlay: null,
      scaleBeforePlay: null,
      roundManualPlay: false,
      endingOpen: false,
      pauseOpen: false,
      countdownTimer: null,
      countingDown: false,
      noteInfoDelta: false,
      noteInfoSound: "",
      aiOpen: false,
      aiBusy: false,
      playerOpen: false,
      aiHistory: loadAiChat(),
      panelAnimT: 0,
      sidebarOpenAt: 0,
      linePanelTab: 0
    };
    const nav = new FocusNav();
    R.nav = nav;
    let ticker = null;
    function updateBars() {
      const sideOpen = editor2.isSidePanelOpen();
      const hidden = editor2.hideBars || sideOpen;
      $("topBar").classList.toggle("hidden", hidden);
      $("bottomBar").classList.toggle("hidden", hidden);
      $("btnShowBars").classList.toggle("hidden", !(editor2.hideBars && !editor2.playMode && !sideOpen));
      if (!hidden) {
        const topH = $("topBar").offsetHeight, botH = H2 - $("bottomBar").offsetTop;
        editor2._maskTopH = topH > 0 ? topH : 0;
        editor2._maskBotH = botH > 0 ? botH : 0;
      } else {
        editor2._maskTopH = 0;
        editor2._maskBotH = 0;
      }
      const showLeft = !editor2.lineEditActive && !editor2.noiseEditActive && !(editor2.playMode && editor2.hideBars) && !editor2.hideSideBars && !editor2.clipOpen;
      const showRight = !(editor2.playMode && editor2.hideBars) && !editor2.hideSideBars && !editor2.panelOpen;
      $("edgeBarLeft").style.display = showLeft ? "block" : "none";
      $("edgeBarRight").style.display = showRight ? "block" : "none";
      const hb = $("btnHideBars");
      if (hb) {
        hb.textContent = editor2.hideBars ? "\u5F00" : "\u5173";
        hb.style.color = ON_OFF(editor2.hideBars);
      }
      editor2.invalidate();
    }
    function setHideBars(hide, persist) {
      editor2.hideBars = hide;
      if (persist) {
        state.recPrefs.hideBars = hide;
        saveRecPrefs();
      }
      updateBars();
    }
    function applyHudMeta() {
      editor2.hudTitle = editor2.meta.name || "\u672A\u547D\u540D";
      editor2.hudLevel = editor2.meta.level || "";
    }
    function refreshInfo() {
      applyHudMeta();
      const info = $("txtInfo");
      if (editor2.playMode) {
        info.classList.add("hidden");
        return;
      }
      info.classList.remove("hidden");
      $("recTitle").textContent = editor2.meta.name || "\u672A\u547D\u540D";
      if (R.saveFlashUntil && performance.now() < R.saveFlashUntil) {
        info.textContent = R.saveFlashText;
        return;
      }
      const segs = editor2.meta.bpmSegments || [];
      const segTxt = segs.length > 1 ? `\uFF08${segs.length} \u6BB5\uFF09` : "";
      if (editor2.editMode) {
        const ln = editor2.lines.length > 1 ? ` \xB7 \u7EBF${editor2.activeLineIndex() + 1}/${editor2.lines.length}` : "";
        info.textContent = "\u7F16\u8F91\u6A21\u5F0F" + ln + (segTxt ? " \xB7 BPM" + segTxt : "");
        return;
      }
      const st = [0, 0, 0, 0, 0];
      for (const n of editor2.notes) {
        st[0]++;
        if (n.pass >= 1 && n.pass <= 3) st[n.pass]++;
        if (n.fake) st[4]++;
      }
      info.textContent = `BPM ${trimNum(editor2.meta.bpm)}${segTxt} \xB7 \u6A2A\u7EBF ${editor2.meta.hLines} \xB7 \u7AD6\u7EBF ${editor2.meta.vLines} \xB7 \u603B ${st[0]}\uFF081:${st[1]} 2:${st[2]} 3:${st[3]}${st[4] > 0 ? " \u5047:" + st[4] : ""}\uFF09`;
    }
    function refreshSeekUi() {
      const dur = audio2.durationMs || 0;
      const sb = $("seekBar");
      const max = Math.max(1, Math.floor(dur));
      if (+sb.max !== max) sb.max = String(max);
      if (!R.draggingSeek) {
        const cur = clamp(Math.round(editor2.getNow()), 0, max);
        sb.value = String(cur);
        const p = dur > 0 ? clamp(cur / dur * 100, 0, 100) : 0;
        sb.style.setProperty("--fill", p + "%");
        $("txtTime").textContent = `${fmtHms(cur)}-${fmtHms(dur)}`;
      }
    }
    function fmtNum2(v) {
      return fmtNum(v);
    }
    function refreshPassButtons() {
      const btns = [$("btnPass1"), $("btnPass2"), $("btnPass3"), $("btnPass4")];
      if (editor2.noiseEditActive) {
        const labels = ["\u5DE6\u4E0A\u89D2", "\u53F3\u4E0A\u89D2", "\u5DE6\u4E0B\u89D2", "\u53F3\u4E0B\u89D2"];
        btns.forEach((b, i) => {
          b.textContent = labels[i];
          b.classList.toggle("on", i === editor2.noiseCorner);
        });
      } else {
        const labels = ["\u7B2C\u4E00\u6B21", "\u7B2C\u4E8C\u6B21", "\u7B2C\u4E09\u6B21", "\u7B2C\u56DB\u6B21"];
        btns.forEach((b, i) => {
          b.textContent = labels[i];
          b.classList.toggle("on", i + 1 === editor2.pass);
        });
      }
    }
    function switchPass(p) {
      if (editor2.playMode) exitPlay();
      editor2.pass = p;
      refreshPassButtons();
      refreshInfo();
      editor2.invalidate();
    }
    function setScale(v, updateInput) {
      const x = clamp(v, 0.01, 100);
      editor2.timelineScale = x;
      if (updateInput) $("scaleEdit").value = fmtNum(x);
      editor2.invalidate();
    }
    function updatePlayButtonLabels() {
      if (editor2.playMode && editor2.manualPlay) {
        $("btnPlayManual").textContent = "STOP";
        $("btnRestart").textContent = "AUTOPLAY";
      } else if (editor2.playMode) {
        $("btnRestart").textContent = "STOP";
        $("btnPlayManual").textContent = "PLAY";
      } else {
        $("btnRestart").textContent = "AUTOPLAY";
        $("btnPlayManual").textContent = "PLAY";
      }
    }
    function enterPlay(manual) {
      if (!audio2.buffer || audio2.durationMs <= 0) {
        toast("\u97F3\u9891\u672A\u5C31\u7EEA");
        return;
      }
      closeOtherMenu();
      closeAiPanel();
      R.roundManualPlay = !!manual;
      let startAt = Math.round(editor2.getNow());
      if (editor2.durationMs() > 0 && startAt >= editor2.durationMs() - 500) startAt = 0;
      editor2.editMode = false;
      editor2.manualPlay = !!manual;
      R.barsBeforePlay = editor2.hideBars;
      setHideBars(true, false);
      R.gridBeforePlay = editor2.gridMode;
      editor2.gridMode = 3;
      R.scaleBeforePlay = editor2.timelineScale;
      setScale(0.6, true);
      if (editor2.lineEditActive) editor2.closeLineEdit();
      editor2.closeLinePanel();
      editor2.closeClipPanel();
      editor2.stopNoiseEdit();
      audio2.seek(startAt);
      audio2.setRate(R.curSpeed || 1);
      audio2.play();
      editor2.startPlaySession(startAt, !!manual);
      $("btnPause").textContent = "\u6682\u505C";
      updatePlayButtonLabels();
      updateBars();
      refreshInfo();
      refreshSeekUi();
      logEvent("autoplay", `start at=${startAt}ms notes=${editor2.notes.length} scale=0.6`);
    }
    function exitPlay() {
      editor2.stopPlaySession();
      editor2.manualPlay = false;
      audio2.pause();
      editor2.editMode = true;
      if (R.gridBeforePlay !== null) {
        editor2.gridMode = R.gridBeforePlay;
        R.gridBeforePlay = null;
      }
      if (R.scaleBeforePlay !== null) {
        setScale(R.scaleBeforePlay, true);
        R.scaleBeforePlay = null;
      }
      if (R.barsBeforePlay !== null) {
        setHideBars(R.barsBeforePlay, false);
        R.barsBeforePlay = null;
      }
      R.roundManualPlay = false;
      $("btnPause").textContent = "\u7EE7\u7EED";
      updatePlayButtonLabels();
      updateBars();
      refreshInfo();
      refreshMenuButtons();
      R.pauseOpen = false;
      $("pauseMenu").classList.add("hidden");
      clearCountdown();
    }
    function clearCountdown() {
      R.countingDown = false;
      if (R.countdownTimer) {
        clearTimeout(R.countdownTimer);
        R.countdownTimer = null;
      }
      $("countdownOverlay").classList.add("hidden");
    }
    function showPauseMenu() {
      if (R.pauseOpen || R.endingOpen) return;
      R.pauseOpen = true;
      audio2.pause();
      $("pauseMenu").classList.remove("hidden");
      $("btnPause").textContent = "\u7EE7\u7EED";
      editor2.invalidate();
    }
    function hidePauseMenu() {
      R.pauseOpen = false;
      $("pauseMenu").classList.add("hidden");
    }
    function resumeAfterPause() {
      hidePauseMenu();
      if (!editor2.playMode) return;
      let target = Math.max(0, Math.round(editor2.getNow()) - 3e3);
      if (editor2.durationMs() > 0) target = clamp(target, 0, Math.max(0, editor2.durationMs() - 5));
      audio2.seek(target);
      editor2.startPlaySession(target, editor2.manualPlay);
      let n = 3;
      const ov = $("countdownOverlay");
      ov.classList.remove("hidden");
      ov.textContent = String(n);
      R.countingDown = true;
      const step = () => {
        n--;
        if (n <= 0) {
          ov.classList.add("hidden");
          R.countingDown = false;
          R.countdownTimer = null;
          audio2.play();
          editor2.editMode = false;
          editor2.lastJudgeNow = target;
          $("btnPause").textContent = "\u6682\u505C";
          editor2.invalidate();
        } else {
          ov.textContent = String(n);
          R.countdownTimer = setTimeout(step, 900);
        }
      };
      R.countdownTimer = setTimeout(step, 900);
    }
    function restartPlay() {
      hidePauseMenu();
      clearCountdown();
      const manual = editor2.manualPlay || R.roundManualPlay;
      audio2.seek(0);
      audio2.setRate(R.curSpeed || 1);
      editor2.startPlaySession(0, manual);
      audio2.play();
      $("btnPause").textContent = "\u6682\u505C";
      updatePlayButtonLabels();
      editor2._needFrame = true;
      editor2._kick();
    }
    function finishAndShowEnding() {
      const wasManual = editor2.manualPlay || R.roundManualPlay;
      R.endingWasManual = wasManual;
      let total = editor2.playTotalNotes || editor2.notes.filter((n) => !n.fake).length;
      if (wasManual) total = editor2.notes.filter((n) => !n.fake && n.startMs >= (editor2.manualStartMs || 0)).length;
      const hit = editor2.hitCount, good = editor2.goodCount, maxCombo = editor2.maxCombo, miss = editor2.missCount;
      if (editor2.playMode) exitPlay();
      if (R.endingOpen) return;
      const score = total <= 0 ? 0 : clamp(Math.round(1e6 * hit / total), 0, 1e6);
      const key = editor2.meta.tabId || "default";
      const best = getScore(key);
      const isNew = score > best;
      if (isNew) setScore(key, score);
      const perfect = Math.max(0, hit - good);
      const acc = total > 0 ? (perfect + good * 0.65) / total : 0;
      const fullCombo = total > 0 && maxCombo >= total;
      let grade, color;
      if (score >= 1e6) {
        grade = "\u03C6";
        color = "#FFD54F";
      } else if (score < 7e5) {
        grade = "F";
        color = "#9AA0A6";
      } else if (score < 82e4) {
        grade = "C";
        color = "#FF8A65";
      } else if (score < 88e4) {
        grade = "B";
        color = "#81C784";
      } else if (score < 92e4) {
        grade = "A";
        color = "#64B5F6";
      } else if (score < 96e4) {
        grade = "S-";
        color = "#BA68C8";
      } else if (fullCombo) {
        grade = "V";
        color = "#4DD0E1";
      } else {
        grade = "S";
        color = "#BA68C8";
      }
      const ov = $("endingOverlay");
      $("endingTitle").textContent = editor2.meta.name || "\u672A\u547D\u540D";
      $("endingLevel").textContent = editor2.meta.level || "";
      const stats = $("endingStats");
      stats.innerHTML = "";
      const top = el("div", "es-top");
      const g = el("div", "es-grade", grade);
      g.style.color = color;
      top.appendChild(g);
      top.appendChild(el("div", "es-score", String(score).padStart(7, "0")));
      stats.appendChild(top);
      const bestLine = el("div", "es-best");
      bestLine.innerHTML = isNew ? `<span class="new">\u65B0\u7EAA\u5F55  +${String(score - Math.max(0, best)).padStart(7, "0")}</span>` : `\u6700\u9AD8  ${String(Math.max(0, best)).padStart(7, "0")}`;
      stats.appendChild(bestLine);
      stats.appendChild(el("div", "es-acc", `\u51C6\u5EA6 ${(acc * 100).toFixed(2)}%    |    \u547D\u4E2D ${hit} / ${total}`));
      const grid = el("div", "es-grid");
      for (const [k, v] of [["PERFECT", perfect], ["GOOD", good], ["BAD", 0], ["MISS", miss]]) {
        grid.appendChild(el("div", "k", k));
        grid.appendChild(el("div", "v", String(v)));
      }
      stats.appendChild(grid);
      stats.appendChild(el("div", "es-fc", `\u6700\u9AD8\u8FDE\u51FB  ${maxCombo} / ${total}`));
      const track = el("div");
      track.style.cssText = "height:8px;background:rgba(255,255,255,.333);border-radius:4px;overflow:hidden;max-width:62%;margin-top:4px";
      const fill = el("div");
      fill.style.cssText = `height:100%;width:${total > 0 ? clamp(maxCombo / total * 100, 0, 100) : 0}%;background:#fff;border-radius:4px`;
      track.appendChild(fill);
      stats.appendChild(track);
      try {
        if (editor2.bgBlur) ov.style.backgroundImage = `url("${editor2.bgBlur.toDataURL("image/jpeg", 0.8)}")`;
        else if (editor2.bgImage) ov.style.backgroundImage = `url("${editor2.bgImage.src}")`;
        else ov.style.backgroundImage = "";
      } catch (_) {
        ov.style.backgroundImage = "";
      }
      ov.style.backgroundSize = "cover";
      ov.style.backgroundPosition = "center";
      if (editor2.bgImage) ov.style.backgroundColor = "#181C26";
      const cover = $("endingCover");
      if (state.playCoverUrl) {
        cover.style.backgroundImage = `url("${state.playCoverUrl}")`;
      } else {
        cover.style.backgroundImage = "";
        cover.style.background = "#C8CDD6";
      }
      ov.classList.remove("hidden");
      R.endingOpen = true;
      const scoreEl = stats.querySelector(".es-score");
      if (scoreEl) {
        const t0 = performance.now(), dur = 650;
        const step = (t) => {
          if (!R.endingOpen) return;
          const p = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 3);
          scoreEl.textContent = String(Math.round(score * e)).padStart(7, "0");
          if (p < 1) requestAnimationFrame(step);
        };
        scoreEl.textContent = "0000000";
        requestAnimationFrame(step);
      }
      if (g) {
        g.style.transition = "none";
        g.style.transform = "scale(0.35)";
        g.style.opacity = "0";
        requestAnimationFrame(() => {
          g.style.transition = "transform .32s cubic-bezier(.2,1.4,.4,1), opacity .25s";
          g.style.transform = "scale(1)";
          g.style.opacity = "1";
        });
      }
      const animRows = Array.from(stats.children).filter((c) => c !== top);
      for (const r of animRows) {
        r.style.opacity = "0";
        r.style.transform = "translateY(10px)";
      }
      requestAnimationFrame(() => {
        if (!R.endingOpen) return;
        animRows.forEach((r, i) => {
          r.style.transition = `opacity .28s ease ${120 + i * 60}ms, transform .28s ease ${120 + i * 60}ms`;
          r.style.opacity = "1";
          r.style.transform = "translateY(0)";
        });
      });
    }
    function closeEnding() {
      $("endingOverlay").classList.add("hidden");
      R.endingOpen = false;
    }
    function fillMenuInputs() {
      $("scaleEdit").value = fmtNum(editor2.timelineScale);
      $("speedEdit").value = fmtNum(R.curSpeed || 1);
      $("hLinesMenuEdit").value = String(editor2.meta.hLines || 4);
      $("vLinesMenuEdit").value = String(editor2.meta.vLines || 8);
      $("bpmMenuEdit").value = fmtNum(editor2.meta.bpm || 120);
      $("bpmOffsetMenuEdit").value = fmtNum(editor2.meta.bpmOffsetMs || 0);
      $("menuSpeedEdit").value = fmtNum(editor2.activeLine ? editor2.activeLine.speed : 1);
      $("coopDelayEdit").value = fmtNum(state.recPrefs.gameDelaySec ?? 1);
      $("renderFpsEdit").value = String(Math.round(deviceFps()));
    }
    function deviceFps() {
      return R.fpsEstimate || 60;
    }
    function refreshMenuButtons() {
      const set = (id, text, color) => {
        const e = $(id);
        if (e) {
          e.textContent = text;
          e.style.color = color;
        }
      };
      set("btnHideBars", editor2.hideBars ? "\u5F00" : "\u5173", ON_OFF(editor2.hideBars));
      set("btnCompat", editor2.compatMode === 1 ? "\u6846\u67B6" : editor2.compatMode === 2 ? "\u5168\u90E8" : "\u5173\u95ED", editor2.compatMode === 0 ? MENU_OFF : MENU_ON);
      const q = state.recPrefs.quickOp || 0;
      set("btnQuickOp", q === 1 ? "\u5F00\u542F" : q === 2 ? "\u5FEB\u901F" : "\u5173\u95ED", q === 2 ? "#FFEB3B" : q === 1 ? MENU_ON : MENU_OFF);
      set("btnHideSideBars", editor2.hideSideBars ? "\u5F00" : "\u5173", ON_OFF(editor2.hideSideBars));
      set("btnSmooth", editor2.smoothMove ? "\u5F00" : "\u5173", ON_OFF(editor2.smoothMove));
      set("btnPinchZoom", editor2.pinchEnabled ? "\u5F00" : "\u5173", ON_OFF(editor2.pinchEnabled));
      set("btnSound", editor2.soundEnabled ? "\u5F00" : "\u5173", ON_OFF(editor2.soundEnabled));
      set("btnFullMode", editor2.fullMode ? "\u5F00\u542F" : "\u5173\u95ED", ON_OFF(editor2.fullMode));
      set("btnAutoScroll", editor2.autoEdgeScroll ? "\u5F00" : "\u5173", ON_OFF(editor2.autoEdgeScroll));
      set("btnNoteInfo", editor2.noteInfoMode ? "\u5F00\u542F" : "\u5173\u95ED", ON_OFF(editor2.noteInfoMode));
      set("btnQuick", editor2.quickSwitch ? "\u5F00" : "\u5173", ON_OFF(editor2.quickSwitch));
      set("btnLineHi", editor2.highlightAllLines ? "\u5F00" : "\u5173", ON_OFF(editor2.highlightAllLines));
      set("btnPlaceLines", editor2.placeLinesAll ? "\u5168\u90E8" : "\u5355\u4E2A", ON_OFF(editor2.placeLinesAll));
      set("btnGrid", editor2.gridMode === 1 ? "\u7AD6\u7EBF" : editor2.gridMode === 2 ? "\u5168\u90E8" : editor2.gridMode === 3 ? "\u9690\u85CF" : "\u6A2A\u7EBF", editor2.gridMode === 3 ? "rgba(255,255,255,.6)" : MENU_OFF);
      set("btnHRotate", editor2.hGridRotate ? "\u5F00" : "\u5173", ON_OFF(editor2.hGridRotate));
      set("btnDoubleHint", editor2.editDoubleHint ? "\u5F00" : "\u5173", ON_OFF(editor2.editDoubleHint));
      set("btnReverse", editor2.reverseEnabled ? "\u5F00" : "\u5173", ON_OFF(editor2.reverseEnabled));
      set("btnShowReverse", editor2.markReverse ? "\u5F00" : "\u5173", ON_OFF(editor2.markReverse));
      set("btnGhostPlace", editor2.ghostPlace ? "\u5F00" : "\u5173", ON_OFF(editor2.ghostPlace));
      set("btnGhostShow", editor2.ghostShow === 1 ? "\u6DE1\u5316" : "\u663E\u793A", editor2.ghostShow === 1 ? MENU_ON : MENU_OFF);
      set("btnGhostFrame", editor2.ghostFrame ? "\u5F00" : "\u5173", ON_OFF(editor2.ghostFrame));
      set("btnOverlapFrame", editor2.overlapFrame ? "\u5F00" : "\u5173", ON_OFF(editor2.overlapFrame));
      set("btnRealProcess", editor2.realProcess === 1 ? "\u6DE1\u5316" : editor2.realProcess === 2 ? "\u9690\u85CF" : "\u663E\u793A", ON_OFF(editor2.realProcess !== 0));
    }
    function openOtherMenu(show) {
      const scrim = $("menuScrim"), panel = $("menuPanel");
      if (show) {
        fillMenuInputs();
        refreshMenuButtons();
        const h = !$("bottomBar").classList.contains("hidden") ? $("bottomBar").offsetTop : Math.round(H2 * 0.82);
        panel.style.height = Math.max(dp2(220), h) + "px";
        panel.classList.remove("hidden", "closing");
        panel.classList.remove("opening");
        void panel.offsetWidth;
        panel.classList.add("opening");
        scrim.classList.remove("hidden");
        R.menuOpen = true;
        panel.style.animation = "";
      } else {
        if (!R.menuOpen) return;
        scrim.classList.add("hidden");
        R.menuOpen = false;
        panel.classList.remove("opening");
        panel.classList.add("closing");
        setTimeout(() => {
          if (!R.menuOpen) {
            panel.classList.add("hidden");
            panel.classList.remove("closing");
          }
        }, 200);
      }
    }
    const closeOtherMenu = () => openOtherMenu(false);
    function toggleOtherMenu() {
      openOtherMenu(!R.menuOpen);
    }
    function panelEntries() {
      const tab = editor2.panelTab;
      const out = [];
      const lines = (l) => editor2.lines.indexOf(l);
      if (tab === 4) {
        editor2.videos.forEach((v, i) => out.push({ kind: "video", videoIndex: i }));
        return out;
      }
      if (tab === 5) {
        for (let i = 0; i < editor2.noiseAreas.length; i++) out.push({ kind: "noise", noiseIndex: i, layer: editor2.noiseAreas[i].layerId || "" });
        return out;
      }
      const kind = tab === 2 ? "Text" : tab === 3 ? "Image" : null;
      const tabLines = editor2.lines.filter((l) => tab === 0 || tab === 1 ? tab === 0 ? true : lineKind(l) === "Normal" : lineKind(l) === kind);
      const layers = Array.from(/* @__PURE__ */ new Set([...editor2.lines.map((l) => l.zOrder || 0), ...editor2.declaredLayers])).sort((a, b) => b - a);
      if (layers.length <= 1) {
        for (const l of tabLines) out.push({ kind: "line", lineIndex: lines(l), layer: l.zOrder || 0 });
        if (tab === 0) for (let i = 0; i < editor2.noiseAreas.length; i++) out.push({ kind: "noise", noiseIndex: i, layer: editor2.noiseAreas[i].layerId || "" });
        return out;
      }
      for (const layer of layers) {
        const members = tabLines.filter((l) => (l.zOrder || 0) === layer);
        const noiseMembers = tab === 0 ? editor2.noiseAreas.map((a, i) => ({ a, i })).filter(({ a }) => (a.layerId || "") === String(layer) || (a.layerId || "") === "") : [];
        const expanded = editor2.panelExpandedLayers.has(layer);
        if (expanded) {
          out.push({ kind: "folder", layer, memberCount: members.length, expanded });
          for (const l of members) out.push({ kind: "line", lineIndex: lines(l), layer, indent: true });
          if (tab === 0) for (const { i } of noiseMembers) out.push({ kind: "noise", noiseIndex: i, layer: String(layer), indent: true });
        } else {
          out.push({ kind: "folder", layer, memberCount: members.length + (tab === 0 ? noiseMembers.length : 0), expanded: false, collapsed: true });
        }
      }
      return out;
    }
    function layerTypeSuffix(layer) {
      let n = false, im = false, tx = false, nz = false;
      for (const l of editor2.lines) if ((l.zOrder || 0) === layer) {
        const k = lineKind(l);
        if (k === "Image") im = true;
        else if (k === "Text") tx = true;
        else n = true;
      }
      for (const a of editor2.noiseAreas) if ((a.layerId || "") === String(layer)) nz = true;
      let s = "";
      if (n) s += "-\u5224\u5B9A\u7EBF";
      if (im) s += "-\u56FE\u7247";
      if (tx) s += "-\u6587\u5B57";
      if (nz) s += "-\u566A\u57DF";
      return s;
    }
    function videoSub(v) {
      const sm = ["\u88C1\u526A", "\u5B8C\u6574", "\u62C9\u4F38"][v.scaleMode | 0] || "\u88C1\u526A";
      return `${((v.startMs || 0) / 1e3).toFixed(2)}s \xB7 ${sm} \xB7 \u900F\u660E${fmt2(v.alpha ?? 1)} \xB7 \u660F\u6697${fmt2(v.dim ?? 0)}`;
    }
    let panelEntriesCache = [];
    function renderSidePanel() {
      const panel = $("linePanel");
      panel.classList.toggle("hidden", !editor2.panelOpen);
      if (editor2.panelOpen) requestAnimationFrame(() => panel.classList.add("open"));
      else panel.classList.remove("open");
      if (!editor2.panelOpen) return;
      const tab = editor2.panelTab;
      let title = "";
      const cntLines = (k) => editor2.lines.filter((l) => k === null ? true : lineKind(l) === k).length;
      if (tab === 0) title = `\u6DF7\u5408 ${editor2.lines.length + editor2.noiseAreas.length + editor2.videos.length} \u4E2A`;
      else if (tab === 1) title = `\u5224\u5B9A\u7EBF ${cntLines("Normal")} \u6761`;
      else if (tab === 2) title = `\u6587\u5B57 ${cntLines("Text")} \u4E2A`;
      else if (tab === 3) title = `\u56FE\u7247 ${cntLines("Image")} \u5F20`;
      else if (tab === 4) title = `\u89C6\u9891 ${editor2.videos.length} \u6BB5`;
      else title = `\u566A\u57DF ${editor2.noiseAreas.length} \u5757`;
      $("panelTitle").textContent = title;
      const dots = $("panelDots");
      dots.innerHTML = "";
      for (let i = 0; i < 6; i++) {
        const d = el("i", i === tab ? "on" : "");
        dots.appendChild(d);
      }
      const labels = ["\uFF0B \u65B0\u5EFA\u56FE\u5C42", "\uFF0B \u65B0\u5EFA\u5224\u5B9A\u7EBF", "\uFF0B \u65B0\u5EFA\u6587\u5B57", "\uFF0B \u65B0\u5EFA\u56FE\u7247", "\uFF0B \u65B0\u5EFA\u89C6\u9891", "\uFF0B \u65B0\u5EFA\u566A\u57DF"];
      $("panelAddBtn").textContent = labels[tab];
      const list = $("panelList");
      list.innerHTML = "";
      const entries = panelEntries();
      panelEntriesCache = entries;
      entries.forEach((e, entryIdx) => {
        if (e.kind === "folder") {
          const row = el("div", "p-row folder");
          const box = el("div", "f-box");
          box.appendChild(el("div", "f-name", `\u56FE\u5C42${e.layer}${layerTypeSuffix(e.layer)}`));
          box.appendChild(el("div", "f-sub", e.expanded ? "\u70B9\u51FB\u6536\u8D77" : `${e.memberCount} \u9879 \xB7 \u70B9\u51FB\u5C55\u5F00`));
          row.appendChild(box);
          row.dataset.entryIdx = String(entryIdx);
          const layerIds = editor2.lines.filter((l) => (l.zOrder || 0) === e.layer).map((l) => l.id);
          const framedAll = layerIds.length && layerIds.every((id) => editor2.selectedLines.has(id));
          if (framedAll) row.style.boxShadow = `inset 0 0 0 ${dp2(2)}px #FF5252`;
          row.addEventListener("click", () => {
            if (editor2.panelExpandedLayers.has(e.layer)) editor2.panelExpandedLayers.delete(e.layer);
            else editor2.panelExpandedLayers.add(e.layer);
            renderSidePanel();
          });
          attachRowSwipe(row, { type: "folder", layer: e.layer, entryIdx }, entries);
          list.appendChild(row);
        } else if (e.kind === "line") {
          const l = editor2.lines[e.lineIndex];
          if (!l) return;
          const active = l.id === editor2.activeLineId;
          const row = el("div", "p-row" + (active ? " active" : ""));
          row.dataset.entryIdx = String(entryIdx);
          if (e.indent) row.style.paddingLeft = dp2(16) + "px";
          row.appendChild(el("div", "p-name", lineLabel(l)));
          const nc = editor2.getIndex(l.id).length;
          const now = editor2.getNow();
          row.appendChild(el("div", "p-sub", `${l.posPct}% \xB7 \u6D41\u901F\xD7${fmt2(speedAt(l, now))} \xB7 \u5E27${lineCache(l).kfs.length} \xB7 \u97F3${nc}`));
          if (editor2.selectedLines.has(l.id)) row.style.boxShadow = `inset 0 0 0 ${dp2(2)}px #FF5252`;
          row.addEventListener("click", () => {
            editor2.setActiveLine(l.id);
            renderSidePanel();
          });
          attachRowSwipe(row, { type: "line", lineId: l.id, entryIdx }, entries);
          list.appendChild(row);
        } else if (e.kind === "noise") {
          const a = editor2.noiseAreas[e.noiseIndex];
          if (!a) return;
          const row = el("div", "p-row" + (editor2.noiseEditActive && editor2.noiseEditIndex === e.noiseIndex ? " active" : ""));
          row.dataset.entryIdx = String(entryIdx);
          if (e.indent) row.style.paddingLeft = dp2(16) + "px";
          row.appendChild(el("div", "p-name", a.name || `\u566A\u57DF ${e.noiseIndex + 1}`));
          row.appendChild(el("div", "p-sub", `${a.layerId ? a.layerId + " \xB7 " : ""}${a.warning ? "\u8B66\u793A\u533A" : "\u771F\u566A\u57DF"}${a.visible === false ? " \xB7 \u9690\u85CF" : ""}${a.intervals && a.intervals.length ? " \xB7 \u6FC0\u6D3B" + a.intervals.length + "\u6BB5" : ""}${a.rectKeys && a.rectKeys.length ? " \xB7 \u5173\u952E\u5E27" + a.rectKeys.length : ""}`));
          row.addEventListener("click", () => {
            if (editor2.playMode) exitPlay();
            if (!editor2.editMode) {
              audio2.pause();
              editor2.editMode = true;
            }
            editor2.focusNoiseForEdit(e.noiseIndex);
            renderSidePanel();
          });
          attachRowSwipe(row, { type: "noise", noiseIndex: e.noiseIndex, entryIdx }, entries);
          list.appendChild(row);
        } else if (e.kind === "video") {
          const v = editor2.videos[e.videoIndex];
          if (!v) return;
          const row = el("div", "p-row");
          row.dataset.entryIdx = String(entryIdx);
          row.appendChild(el("div", "p-name", v.fileName || "\u89C6\u9891"));
          row.appendChild(el("div", "p-sub", videoSub(v)));
          row.addEventListener("click", () => {
            R.selVideoIndex = e.videoIndex;
            renderSidePanel();
          });
          attachRowSwipe(row, { type: "video", videoIndex: e.videoIndex, entryIdx }, entries);
          list.appendChild(row);
        }
      });
    }
    function attachRowSwipe(row, info, entries) {
      let sx = 0, sy = 0, down = false, longTimer = null, longFired = false, mode = "", moved = false, dragTarget = null;
      const clear = () => clearTimeout(longTimer);
      row.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.stopPropagation();
        down = true;
        sx = e.clientX;
        sy = e.clientY;
        longFired = false;
        mode = "";
        moved = false;
        dragTarget = null;
        row.style.transition = "none";
        clear();
        longTimer = setTimeout(() => {
          if (!down) return;
          longFired = true;
          row.style.transition = "transform .09s";
          row.style.transform = "scale(1.06)";
          if (info.type === "line") {
            const l = editor2.lineById(info.lineId);
            if (l) {
              if (editor2.selectedLines.has(l.id)) editor2.selectedLines.delete(l.id);
              editor2.focusLineForEdit(l.id);
            }
          } else if (info.type === "folder") {
            const ids = editor2.lines.filter((l) => (l.zOrder || 0) === info.layer).map((l) => l.id);
            const all = ids.length && ids.every((id) => editor2.selectedLines.has(id));
            if (all) ids.forEach((id) => editor2.selectedLines.delete(id));
            else ids.forEach((id) => editor2.selectedLines.add(id));
          }
          renderSidePanel();
        }, 500);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      });
      const onMove = (e) => {
        const scale = state.fit || 1;
        const dx = (e.clientX - sx) / scale, dy = (e.clientY - sy) / scale;
        if (!moved && (Math.abs(dx) > dp2(6) || Math.abs(dy) > dp2(6))) moved = true;
        if (!mode && moved) {
          if (Math.abs(dx) > dp2(8) && Math.abs(dx) > Math.abs(dy) * 0.9) {
            mode = dx < 0 ? "left" : "right";
            clear();
            longFired = false;
            row.style.transition = "none";
          } else if (longFired && Math.abs(dy) > dp2(8)) {
            mode = "reorder";
            row.style.zIndex = "6";
            row.style.transition = "none";
          } else clear();
        }
        if (mode === "left" || mode === "right") {
          row.style.transform = `translateX(${dx}px)`;
          const w = row.getBoundingClientRect().width / scale;
          let hint = row.querySelector(".swipe-hint");
          if (Math.abs(dx) >= w * 0.6) {
            if (!hint) {
              hint = el("div", "swipe-hint");
              row.appendChild(hint);
            }
            hint.className = "swipe-hint " + (mode === "right" ? "del" : "copy");
            hint.textContent = mode === "right" ? info.type === "folder" ? "\u677E\u624B\u5220\u9664\u56FE\u5C42" : info.type === "video" ? "\u677E\u624B\u5220\u9664\u89C6\u9891" : info.type === "noise" ? "\u677E\u624B\u5220\u9664\u566A\u57DF" : "\u677E\u624B\u5220\u9664" : info.type === "folder" ? "\u677E\u624B\u590D\u5236\u56FE\u5C42" : info.type === "video" ? "\u677E\u624B\u590D\u5236\u89C6\u9891" : info.type === "noise" ? "\u677E\u624B\u590D\u5236\u566A\u57DF" : "\u677E\u624B\u590D\u5236";
          } else if (hint) hint.remove();
        } else if (mode === "reorder") {
          row.style.transform = `translateY(${dy}px) scale(1.04)`;
          const elAt = document.elementFromPoint(e.clientX, e.clientY);
          const tr = elAt && elAt.closest ? elAt.closest("#panelList .p-row") : null;
          $$("#panelList .p-row").forEach((r) => {
            if (r !== row) r.style.outline = "";
          });
          dragTarget = null;
          if (tr && tr !== row) {
            tr.style.outline = `${dp2(2)}px solid #00E5FF`;
            const ti = +tr.dataset.entryIdx;
            if (Number.isFinite(ti)) dragTarget = entries[ti] || null;
          }
        }
      };
      const onUp = async (e) => {
        clear();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        if (!down) return;
        down = false;
        const scale = state.fit || 1;
        const dx = (e.clientX - sx) / scale, dy = (e.clientY - sy) / scale;
        const w = row.getBoundingClientRect().width / scale;
        row.style.transition = "transform .12s";
        row.style.transform = "";
        row.style.zIndex = "";
        row.querySelector(".swipe-hint")?.remove();
        $$("#panelList .p-row").forEach((r) => {
          r.style.outline = "";
        });
        if (mode === "reorder") {
          if (dragTarget) reorderEntry(info, dragTarget);
          renderSidePanel();
          return;
        }
        if (mode === "right" && dx >= w * 0.6) {
          await doDelete();
        } else if (mode === "left" && dx <= -w * 0.6) {
          doCopy(false);
        }
        renderSidePanel();
      };
      const doDelete = async () => {
        if (info.type === "line") {
          editor2.beginTx();
          editor2.notes = editor2.notes.filter((n) => n.lineId !== info.lineId);
          editor2.lines = editor2.lines.filter((l) => l.id !== info.lineId);
          if (!editor2.lines.length) editor2.lines.push(makeLine(editor2.nextLineId++, { name: "line", posPct: 60 }));
          if (editor2.activeLineId === info.lineId) editor2.activeLineId = editor2.lines[0].id;
          editor2.invalidateAllLines();
          editor2.markNotesDirty();
          editor2.touch();
          editor2.endTx();
          if (editor2.lineEditActive) editor2.closeLineEdit();
          editor2.selectedLines.delete(info.lineId);
          refreshLineInputs();
          refreshInfo();
        } else if (info.type === "folder") {
          const ids = editor2.lines.filter((l) => (l.zOrder || 0) === info.layer).map((l) => l.id);
          if (!ids.length) {
            editor2.withUndo(() => {
              editor2.declaredLayers.delete(info.layer);
              editor2.panelExpandedLayers.delete(info.layer);
            });
          } else if (editor2.lines.length > ids.length) {
            editor2.beginTx();
            editor2.notes = editor2.notes.filter((n) => !ids.includes(n.lineId));
            editor2.lines = editor2.lines.filter((l) => !ids.includes(l.id));
            editor2.declaredLayers.delete(info.layer);
            editor2.panelExpandedLayers.delete(info.layer);
            if (!editor2.lineById(editor2.activeLineId)) editor2.activeLineId = editor2.lines[0].id;
            editor2.invalidateAllLines();
            editor2.markNotesDirty();
            editor2.touch();
            editor2.endTx();
            refreshInfo();
            refreshLineInputs();
          }
        } else if (info.type === "noise") {
          editor2.removeNoiseArea(info.noiseIndex);
          refreshInfo();
        } else if (info.type === "video") {
          editor2.beginTx();
          const [v] = editor2.videos.splice(info.videoIndex, 1);
          editor2.touch();
          editor2.endTx();
          if (v) {
            const fn = v.fileName;
            if (!editor2.videos.some((x) => x.fileName === fn)) {
              try {
                await idbDel(`asset:${state.rec?.tabId}:${fn}`);
              } catch (_) {
              }
            }
            editor2._loadVideos({});
          }
          refreshInfo();
        }
      };
      const doCopy = (second) => {
        if (info.type === "line") copyLineById(info.lineId, !!second);
        else if (info.type === "folder") copyLayer(info.layer, !!second);
        else if (info.type === "noise") editor2.copyNoiseArea(info.noiseIndex);
        else if (info.type === "video") copyVideo(info.videoIndex);
      };
      row._kbLong = () => {
        if (info.type === "line") {
          const l = editor2.lineById(info.lineId);
          if (l) {
            if (editor2.selectedLines.has(l.id)) editor2.selectedLines.delete(l.id);
            else editor2.selectedLines.add(l.id);
            editor2.focusLineForEdit(l.id);
          }
        } else if (info.type === "folder") {
          const ids = editor2.lines.filter((l) => (l.zOrder || 0) === info.layer).map((l) => l.id);
          if (ids.length) {
            const all = ids.every((id) => editor2.selectedLines.has(id));
            if (all) ids.forEach((id) => editor2.selectedLines.delete(id));
            else ids.forEach((id) => editor2.selectedLines.add(id));
          }
        } else if (info.type === "noise") {
          editor2.focusNoiseForEdit(info.noiseIndex);
        } else if (info.type === "video") {
          editVideoProps(info.videoIndex);
        }
        renderSidePanel();
      };
      row._kbSwipe = (dir, second) => {
        if (dir === "right") doDelete().then(() => renderSidePanel());
        else {
          doCopy(second);
          renderSidePanel();
        }
      };
    }
    function layerOrderList() {
      return Array.from(/* @__PURE__ */ new Set([...editor2.lines.map((l) => l.zOrder || 0), ...editor2.declaredLayers])).sort((a, b) => b - a);
    }
    function mergeLayer(fromLayer, toLayer) {
      if (fromLayer === toLayer) return 0;
      const members = editor2.lines.filter((l) => (l.zOrder || 0) === fromLayer);
      editor2.beginTx();
      for (const l of members) {
        l.zOrder = toLayer;
        editor2.selectedLines.delete(l.id);
      }
      for (const a of editor2.noiseAreas) if ((a.layerId || "") === String(fromLayer)) a.layerId = String(toLayer);
      editor2.declaredLayers.delete(fromLayer);
      editor2.panelExpandedLayers.delete(fromLayer);
      editor2.invalidateAllLines();
      editor2.touch();
      editor2.endTx();
      return members.length;
    }
    function repositionLayer(dragLayer, targetLayer) {
      if (dragLayer === targetLayer) return 0;
      const order = layerOrderList();
      const fromIdx = order.indexOf(dragLayer);
      if (fromIdx < 0) return 0;
      order.splice(fromIdx, 1);
      const toIdx = order.indexOf(targetLayer);
      order.splice(toIdx < 0 ? order.length : toIdx, 0, dragLayer);
      const remap = /* @__PURE__ */ new Map();
      for (let i = 0; i < order.length; i++) remap.set(order[i], order.length - i);
      editor2.beginTx();
      for (const l of editor2.lines) {
        const nz = remap.get(l.zOrder || 0);
        if (nz != null) l.zOrder = nz;
      }
      if (editor2.declaredLayers.size) editor2.declaredLayers = new Set(Array.from(editor2.declaredLayers).map((v) => remap.get(v) ?? v));
      if (editor2.panelExpandedLayers.size) editor2.panelExpandedLayers = new Set(Array.from(editor2.panelExpandedLayers).map((v) => remap.get(v) ?? v));
      editor2.invalidateAllLines();
      editor2.touch();
      editor2.endTx();
      return order.length;
    }
    function reorderEntry(src, dst) {
      if (!src || !dst || src === dst) return;
      if (src.type === "folder") {
        const ids = editor2.lines.filter((l) => (l.zOrder || 0) === src.layer).map((l) => l.id);
        const framed = ids.length > 0 && ids.every((id) => editor2.selectedLines.has(id));
        if (dst.kind === "folder" && dst.layer !== src.layer) {
          if (framed) mergeLayer(src.layer, dst.layer);
          else repositionLayer(src.layer, dst.layer);
        } else if (dst.kind === "line") {
          const dl = editor2.lines[dst.lineIndex];
          const tl = dl ? dl.zOrder || 0 : null;
          if (tl !== null && tl !== src.layer) {
            if (framed) mergeLayer(src.layer, tl);
            else repositionLayer(src.layer, tl);
          }
        }
        refreshInfo();
        refreshLineInputs();
        return;
      }
      if (src.type === "line") {
        const l = editor2.lineById(src.lineId);
        if (!l) return;
        let targetLayer = null, anchor = null;
        if (dst.kind === "folder") targetLayer = dst.layer;
        else if (dst.kind === "line") {
          anchor = editor2.lines[dst.lineIndex] || null;
          if (anchor) targetLayer = anchor.zOrder || 0;
        } else return;
        if (targetLayer === null) return;
        const moving = editor2.selectedLines.has(l.id) && editor2.selectedLines.size > 1 ? editor2.lines.filter((x) => editor2.selectedLines.has(x.id)) : [l];
        editor2.beginTx();
        for (const x of moving) {
          x.zOrder = targetLayer;
          invalidateLine(x);
        }
        if (anchor && !moving.includes(anchor)) {
          const idxs = moving.map((x) => editor2.lines.indexOf(x)).sort((a, b) => b - a);
          for (const i of idxs) editor2.lines.splice(i, 1);
          const at = editor2.lines.indexOf(anchor);
          editor2.lines.splice(at + 1, 0, ...moving);
        } else if (dst.kind === "folder") {
          const first = editor2.lines.find((x) => !moving.includes(x) && (x.zOrder || 0) === targetLayer);
          if (first) {
            const idxs = moving.map((x) => editor2.lines.indexOf(x)).sort((a, b) => b - a);
            for (const i of idxs) editor2.lines.splice(i, 1);
            const at = editor2.lines.indexOf(first);
            editor2.lines.splice(at < 0 ? 0 : at, 0, ...moving);
          }
        }
        editor2.invalidateAllLines();
        editor2.touch();
        editor2.endTx();
      } else if (src.type === "noise") {
        const a = editor2.noiseAreas[src.noiseIndex];
        if (!a) return;
        editor2.beginTx();
        if (dst.kind === "noise") {
          const to = editor2.noiseAreas[dst.noiseIndex];
          if (to) a.layerId = to.layerId || "";
        } else if (dst.kind === "folder") a.layerId = String(dst.layer);
        else {
          editor2.tx = null;
          return;
        }
        a.dirty = true;
        editor2.touch();
        editor2.endTx();
      } else if (src.type === "video") {
        if (dst.kind === "video") {
          editor2.beginTx();
          const [v] = editor2.videos.splice(src.videoIndex, 1);
          editor2.videos.splice(dst.videoIndex, 0, v);
          editor2.touch();
          editor2.endTx();
        }
      }
      refreshInfo();
      refreshLineInputs();
    }
    function bindLongPressRow(row, ms, onLong) {
      let timer = null, down = false, sx = 0, sy = 0;
      row.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.stopPropagation();
        down = true;
        sx = e.clientX;
        sy = e.clientY;
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (down) onLong();
        }, ms);
      });
      row.addEventListener("pointermove", (e) => {
        if (down && (Math.abs(e.clientX - sx) > 6 || Math.abs(e.clientY - sy) > 6)) clearTimeout(timer);
      });
      const up = () => {
        down = false;
        clearTimeout(timer);
      };
      row.addEventListener("pointerup", up);
      row.addEventListener("pointercancel", up);
    }
    async function chooseCopyLine(id) {
      const pick = await showDialog({ title: "\u590D\u5236\u5224\u5B9A\u7EBF", message: "\u8981\u8FDE\u540C\u8FD9\u6761\u7EBF\u4E0A\u7684\u97F3\u7B26\u4E00\u8D77\u590D\u5236\u5417\uFF1F", buttons: ["\u53D6\u6D88", "\u4E0D\u5E26\u97F3\u7B26", "\u5E26\u97F3\u7B26"] });
      if (pick === "\u4E0D\u5E26\u97F3\u7B26") copyLineById(id, false);
      else if (pick === "\u5E26\u97F3\u7B26") copyLineById(id, true);
    }
    function copyLineById(id, withNotes) {
      const src = editor2.lineById(id);
      if (!src) return null;
      editor2.beginTx();
      const nl = deepClone(src);
      nl.id = editor2.nextLineId++;
      nl.name = nextLineName(editor2.lines, lineKind(src));
      nl.keyframes = deepClone(src.keyframes);
      nl._cache = null;
      nl._texBlob = src._texBlob;
      editor2.lines.push(nl);
      if (withNotes) for (const n of editor2.notes.filter((n2) => n2.lineId === id)) editor2.notes.push({ ...n, lineId: nl.id });
      editor2.invalidateAllLines();
      editor2.markNotesDirty();
      editor2.touch();
      editor2.endTx();
      editor2.activeLineId = nl.id;
      renderSidePanel();
      refreshInfo();
      refreshLineInputs();
      return nl;
    }
    function copyLayer(layer, withNotes) {
      editor2.beginTx();
      const newLayer = (Math.max(-1, ...editor2.lines.map((l) => l.zOrder || 0), ...editor2.declaredLayers) || -1) + 1;
      const srcLines = editor2.lines.filter((l) => (l.zOrder || 0) === layer);
      const map = /* @__PURE__ */ new Map();
      for (const src of srcLines) {
        const nl = deepClone(src);
        nl.id = editor2.nextLineId++;
        nl.name = nextLineName(editor2.lines, lineKind(src));
        nl.zOrder = newLayer;
        nl._cache = null;
        nl._texBlob = src._texBlob;
        map.set(src.id, nl.id);
        editor2.lines.push(nl);
      }
      if (withNotes) {
        for (const n of editor2.notes) if (map.has(n.lineId)) editor2.notes.push({ ...n, lineId: map.get(n.lineId) });
      }
      editor2.invalidateAllLines();
      editor2.markNotesDirty();
      editor2.touch();
      editor2.endTx();
      renderSidePanel();
      refreshInfo();
      refreshLineInputs();
    }
    function addLayer() {
      const all = [...editor2.lines.map((l) => l.zOrder || 0), ...editor2.declaredLayers];
      const nl = (all.length ? Math.max(...all) : -1) + 1;
      editor2.withUndo(() => {
        editor2.declaredLayers.add(nl);
        editor2.panelExpandedLayers.add(nl);
      });
      renderSidePanel();
    }
    function copyVideo(index) {
      const v = editor2.videos[index];
      if (!v) return;
      const nv = { ...v };
      editor2.withUndo(() => {
        editor2.videos.splice(index + 1, 0, nv);
      });
      renderSidePanel();
      refreshInfo();
    }
    async function addVideoFlow() {
      const f = await pickFile2("video/*,.mp4,.webm,.mkv,.mov,.m4v");
      if (!f) return;
      const tid = state.rec && state.rec.tabId;
      if (!tid) return;
      const base = (f.name || "video.mp4").replace(/\s+/g, "_");
      await idbPut(`asset:${tid}:${base}`, f);
      const cur = await idbGet(`assetlist:${tid}`) || [];
      if (!cur.includes(base)) {
        cur.push(base);
        await idbPut(`assetlist:${tid}`, cur);
      }
      editor2.withUndo(() => {
        editor2.videos.push({ fileName: base, path: base, startMs: 0, scaleMode: 0, alpha: 1, dim: 0 });
      });
      editor2.attachVideoAsset(base, f);
      renderSidePanel();
      refreshInfo();
      toast("\u5DF2\u65B0\u5EFA\u89C6\u9891\u80CC\u666F");
    }
    async function editVideoProps(index) {
      const v = editor2.videos[index];
      if (!v) return;
      const mk = async (label, value, extra) => showDialog({ title: label, input: { label: "", value: String(value), placeholder: extra || "" }, buttons: ["\u53D6\u6D88", "\u786E\u5B9A"] });
      const s = await mk("\u5F00\u59CB\u65F6\u95F4\uFF08\u79D2\uFF09", ((v.startMs || 0) / 1e3).toFixed(2));
      if (s === null) return;
      const startMs = Math.max(0, Math.round((parseFloat(s) || 0) * 1e3));
      const scalePick = await showDialog({ title: "\u7F29\u653E\u65B9\u5F0F", message: "\u5F53\u524D\uFF1A" + ["\u88C1\u526A\u5C45\u4E2D", "\u5B8C\u6574\u663E\u793A", "\u62C9\u4F38\u94FA\u6EE1"][v.scaleMode | 0], buttons: ["\u53D6\u6D88", "\u88C1\u526A\u5C45\u4E2D", "\u5B8C\u6574\u663E\u793A", "\u62C9\u4F38\u94FA\u6EE1"] });
      if (scalePick === null) return;
      const scaleMode = scalePick === "\u5B8C\u6574\u663E\u793A" ? 1 : scalePick === "\u62C9\u4F38\u94FA\u6EE1" ? 2 : 0;
      const a = await mk("\u900F\u660E\u5EA6\uFF080~1\uFF09", v.alpha ?? 1);
      if (a === null) return;
      const d = await mk("\u660F\u6697\u5EA6\uFF080~1\uFF09", v.dim ?? 0);
      if (d === null) return;
      editor2.withUndo(() => {
        v.startMs = startMs;
        v.scaleMode = scaleMode;
        v.alpha = clamp(parseFloat(a) || 0, 0, 1);
        v.dim = clamp(parseFloat(d) || 0, 0, 1);
      });
      renderSidePanel();
      refreshInfo();
    }
    function panelAddAction() {
      const tab = editor2.panelTab;
      if (tab === 0) {
        addLayer();
      } else if (tab === 1) {
        editor2.addLineSmart();
        renderSidePanel();
      } else if (tab === 2) {
        showDialog({ title: "\u65B0\u5EFA\u6587\u5B57\u7EBF", input: { label: "\u6587\u5B57\u5185\u5BB9", value: "FRPHI", placeholder: "\u8F93\u5165\u6587\u5B57" }, buttons: ["\u53D6\u6D88", "\u786E\u5B9A"] }).then((v) => {
          if (v === null) return;
          editor2.addTextLine(String(v));
          renderSidePanel();
        });
      } else if (tab === 3) {
        pickFile2("image/*").then(async (f) => {
          if (!f) return;
          const name = (f.name || "line.png").replace(/\s+/g, "_");
          await editor2.addImageLine(name, f);
          const tid = state.rec && state.rec.tabId;
          if (tid) {
            await idbPut(`asset:${tid}:${name}`, f);
            const cur = await idbGet(`assetlist:${tid}`) || [];
            if (!cur.includes(name)) {
              cur.push(name);
              await idbPut(`assetlist:${tid}`, cur);
            }
          }
          renderSidePanel();
        });
      } else if (tab === 4) {
        addVideoFlow();
      } else if (tab === 5) {
        editor2.beginNoiseCreate();
        toast("\u5728\u753B\u5E03\u4E0A\u62D6\u51FA\u4E00\u4E2A\u77E9\u5F62\u6765\u65B0\u5EFA\u566A\u57DF");
      }
    }
    function switchPanelTab(dir) {
      const next = editor2.panelTab + dir;
      if (next < 0 || next > 5) return;
      editor2.panelTab = next;
      editor2.panelScroll = 0;
      renderSidePanel();
    }
    function frclipEncode(notes) {
      const fmt = (v) => {
        const r = Math.round(v * 1e4) / 1e4;
        return Number.isInteger(r) ? String(r) : String(r);
      };
      const out = ["#FRCLIP 1"];
      for (const n of notes) {
        let s = `N ${n.type} ${Math.round(n.startMs)} ${Math.round(n.endMs)} ${fmt(n.posX)} ${n.above ? 1 : 0} ${n.fake ? 1 : 0} ${n.pass ?? passOfType(n.type)}`;
        if ((n.speed ?? 1) !== 1 || (n.yOffset ?? 0) !== 0 || (n.alpha ?? 1) !== 1 || (n.size ?? 1) !== 1 || (n.visibleTime ?? 999999) !== 999999) {
          s += ` ${fmt(n.speed ?? 1)} ${fmt(n.yOffset ?? 0)} ${fmt(n.alpha ?? 1)} ${fmt(n.size ?? 1)} ${fmt(n.visibleTime ?? 999999)}`;
        }
        out.push(s);
      }
      return out.join("\n") + "\n";
    }
    function frclipDecode(text) {
      const out = [];
      for (const raw of String(text || "").replace(/\r/g, "").split("\n")) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        if (!line.startsWith("N ")) continue;
        const p = line.slice(2).split(/\s+/).filter(Boolean);
        if (p.length < 7) continue;
        const type = parseInt(p[0], 10);
        const st = parseFloat(p[1]), en = parseFloat(p[2]), x = parseFloat(p[3]);
        if (!Number.isFinite(type) || !Number.isFinite(st) || !Number.isFinite(en) || !Number.isFinite(x)) continue;
        const extra = {};
        const spd = parseFloat(p[7]);
        if (Number.isFinite(spd)) extra.speed = spd;
        const yo = parseFloat(p[8]);
        if (Number.isFinite(yo)) extra.yOffset = yo;
        const al = parseFloat(p[9]);
        if (Number.isFinite(al)) extra.alpha = al;
        const sz = parseFloat(p[10]);
        if (Number.isFinite(sz)) extra.size = sz;
        const vt = parseFloat(p[11]);
        if (Number.isFinite(vt)) extra.visibleTime = vt;
        out.push(makeNote(clamp(type, 1, 4), Math.max(0, st), Math.max(st, en), clamp(x, -1, 1), parseInt(p[6], 10) || passOfType(type), 0, (parseInt(p[4], 10) || 1) !== 0, { fake: (parseInt(p[5], 10) || 0) !== 0, ...extra }));
      }
      return out;
    }
    function renderClipPanel() {
      const panel = $("clipPanel");
      panel.classList.toggle("hidden", !editor2.clipOpen);
      if (editor2.clipOpen) requestAnimationFrame(() => panel.classList.add("open"));
      else panel.classList.remove("open");
      if (!editor2.clipOpen) return;
      $("clipTitle").textContent = `\u526A\u8D34\u677F ${editor2.clipEntries.length} \u6761`;
      const list = $("clipList");
      list.innerHTML = "";
      const mk = (text, sub, cls, onClick) => {
        const row = el("div", "c-row " + (cls || ""));
        row.appendChild(el("div", "c-name", text));
        if (sub) row.appendChild(el("div", "c-sub", sub));
        row.addEventListener("click", (e) => {
          e.stopPropagation();
          onClick?.();
        });
        list.appendChild(row);
        return row;
      };
      mk("\u6E05\u7A7A\u526A\u8D34\u677F", "", "blue", () => {
        editor2.clearClipboard();
        renderClipPanel();
      });
      mk("\u5BFC\u5165 .frclip", "", "blue", async () => {
        const f = await pickFile2(".frclip,.txt,.json");
        if (!f) return;
        try {
          const txt = await f.text();
          let arr = null;
          if (/^#FRCLIP/m.test(txt) || /^N\s/m.test(txt)) arr = frclipDecode(txt);
          if (!arr) {
            const obj = JSON.parse(txt);
            const list2 = Array.isArray(obj) ? obj : Array.isArray(obj.notes) ? [obj] : null;
            if (list2) arr = list2.map((n) => makeNote(n.type || 1, n.startMs || 0, n.endMs ?? n.startMs ?? 0, n.posX || 0, n.pass || passOfType(n.type || 1), n.lineId ?? 0, n.above !== false, n));
          }
          if (!arr || !arr.length) throw new Error("\u683C\u5F0F\u4E0D\u6B63\u786E");
          editor2.clipEntries.push({ notes: arr, cut: false, id: ++editor2.clipSeq });
          editor2.clipEntries = editor2.clipEntries.slice(-30);
          renderClipPanel();
          toast(`\u5DF2\u5BFC\u5165 ${arr.length} \u4E2A\u97F3\u7B26\u5230\u526A\u8D34\u677F`);
        } catch (e) {
          toast("\u5BFC\u5165\u5931\u8D25");
        }
      });
      const entries = editor2.clipEntries;
      for (let k = entries.length - 1; k >= 0; k--) {
        const e = entries[k];
        const first = e.notes.reduce((m, n) => Math.min(m, n.startMs), Infinity);
        const sub = `${e.notes.length} \u4E2A\u97F3\u7B26 \xB7 \u8D77\u70B9 ${fmt2((Number.isFinite(first) ? first : 0) / 1e3)}s \xB7 \u70B9\u51FB\u7C98\u8D34 \xB7 \u5DE6\u6ED1\u5220\u9664 \xB7 \u53F3\u6ED1\u5BFC\u51FA`;
        const row = mk(`\u7C98\u8D34\uFF08${e.cut ? "\u526A\u5207" : "\u590D\u5236"} ${e.notes.length} \u4E2A\uFF09`, sub, "", null);
        let sx = 0, sy = 0, down = false, mode = "", moved = false;
        row.addEventListener("pointerdown", (ev) => {
          if (ev.button !== 0 && ev.pointerType === "mouse") return;
          ev.stopPropagation();
          down = true;
          sx = ev.clientX;
          sy = ev.clientY;
          mode = "";
          moved = false;
          row.style.transition = "none";
          const mv = (e2) => {
            if (!down) return;
            const sc = state.fit || 1, dx = (e2.clientX - sx) / sc, dy = (e2.clientY - sy) / sc;
            if (!moved && (Math.abs(dx) > dp2(6) || Math.abs(dy) > dp2(6))) moved = true;
            if (!mode && moved && Math.abs(dx) > Math.abs(dy)) mode = dx < 0 ? "left" : "right";
            if (mode) row.style.transform = `translateX(${dx}px)`;
          };
          const up = async (e2) => {
            if (!down) return;
            down = false;
            window.removeEventListener("pointermove", mv);
            window.removeEventListener("pointerup", up);
            window.removeEventListener("pointercancel", up);
            const sc = state.fit || 1, dx = (e2.clientX - sx) / sc;
            const w = row.getBoundingClientRect().width / sc || dp2(200);
            row.style.transition = "transform .12s";
            row.style.transform = "";
            if (mode === "left" && dx <= -w * 0.6) {
              editor2.clipEntries.splice(k, 1);
              renderClipPanel();
              refreshInfo();
            } else if (mode === "right" && dx >= w * 0.6) {
              const txt = frclipEncode(e.notes);
              downloadBlob(new Blob([txt], { type: "text/plain;charset=utf-8" }), `clip_${e.notes.length}.frclip`);
              toast("\u5DF2\u5BFC\u51FA .frclip");
            } else if (!moved) {
              editor2.pasteClipboard(k);
              refreshInfo();
              renderClipPanel();
            }
          };
          window.addEventListener("pointermove", mv);
          window.addEventListener("pointerup", up);
          window.addEventListener("pointercancel", up);
        });
      }
      if (!list.dataset.bound) {
        list.dataset.bound = "1";
        list.addEventListener("wheel", (ev) => {
          list.scrollTop += ev.deltaY;
        }, { passive: true });
      }
    }
    function pickFile2(accept) {
      return new Promise((resolve) => {
        const inp = $("filePicker");
        inp.value = "";
        inp.accept = accept || "";
        const h = () => {
          inp.removeEventListener("change", h);
          resolve(inp.files && inp.files[0] ? inp.files[0] : null);
        };
        inp.addEventListener("change", h);
        inp.click();
      });
    }
    function refreshLineInputs() {
      const l = editor2.activeLine;
      if (!l) return;
      const t = editor2.selectedKfTime >= 0 ? editor2.selectedKfTime : -1;
      const nowT = editor2.getNow();
      const kf = editor2.editKfOf(l, nowT);
      $("editAngle").value = fmtNum(kf ? kf.rotate : l.rotate);
      $("editLX").value = fmtNum(kf ? kf.moveX : l.moveX);
      $("editLY").value = fmtNum(kf ? kf.moveY : l.moveY);
      $("editLineSpeed").value = fmtNum(kf ? speedAt(l, nowT) : l.speed);
      $("editAlpha").value = fmtNum((kf ? alphaAt(l, nowT) : l.alpha) * 100);
      const sc = editor2.scaleOf(l, nowT, [1, 1]);
      $("editLineScale").value = fmtNum(kf ? sc[0] : l.scaleX);
      if (document.activeElement !== $("editLayer")) $("editLayer").value = String(l.zOrder || 0);
      $("txtSpeedLabel").textContent = t >= 0 ? `\u5E27 ${(t / 1e3).toFixed(2)}s` : "\u6D41\u901F";
      $("btnLineText").classList.toggle("hidden", lineKind(l) !== "Text");
      if (editor2.lineEditActive && !$("textAnimPanel").classList.contains("hidden")) refreshTextAnimInputs();
    }
    function refreshTextAnimInputs() {
      const l = editor2.activeTextLine?.();
      if (!l) return;
      $("btnEnterFx").textContent = l.textEnterFx === 2 ? "\u6253\u5B57" : l.textEnterFx === 1 ? "\u6E10\u663E" : "\u65E0";
      $("btnExitFx").textContent = l.textExitFx === 2 ? "\u6253\u5B57" : l.textExitFx === 1 ? "\u6E10\u9690" : "\u65E0";
      if (document.activeElement !== $("editEnterMs")) $("editEnterMs").value = fmtNum(l.textEnterMs / 1e3);
      if (document.activeElement !== $("editExitMs")) $("editExitMs").value = fmtNum(l.textExitMs / 1e3);
    }
    function writeTextFx() {
      const l = editor2.activeTextLine?.();
      if (!l) return;
      const inMs = Math.max(0, Math.round((parseFloat($("editEnterMs").value) || 0.3) * 1e3));
      const outMs = Math.max(0, Math.round((parseFloat($("editExitMs").value) || 0.3) * 1e3));
      const inFx = $("btnEnterFx").textContent === "\u6253\u5B57" ? 2 : $("btnEnterFx").textContent === "\u6E10\u663E" ? 1 : 0;
      const outFx = $("btnExitFx").textContent === "\u6253\u5B57" ? 2 : $("btnExitFx").textContent === "\u6E10\u9690" ? 1 : 0;
      editor2.beginTx();
      l.textEnterFx = inFx;
      l.textExitFx = outFx;
      l.textEnterMs = inMs;
      l.textExitMs = outMs;
      invalidateLine(l);
      editor2.touch();
      editor2.endTx();
    }
    function showTextAnim(show) {
      $("textAnimPanel").classList.toggle("hidden", !show);
      $("textAnimDivider").classList.toggle("hidden", !show);
      if (show) refreshTextAnimInputs();
    }
    function sameText(sel, getter, fmt) {
      if (!sel.length) return "";
      const a = fmt(getter(sel[0]));
      return sel.every((n) => fmt(getter(n)) === a) ? a : "";
    }
    function showNoteInfoPanel(x, y) {
      const sel = editor2.selectedNotes();
      if (!sel.length) return;
      const panel = $("noteInfoPanel");
      panel.classList.remove("hidden");
      panel.classList.add("has-apply");
      populateNoteInfo(sel);
      const pw = panel.offsetWidth || dp2(360), ph = Math.min(panel.offsetHeight || dp2(520), H2 - dp2(20));
      panel.style.left = clamp(x + dp2(18), dp2(8), W2 - pw - dp2(8)) + "px";
      panel.style.top = clamp(y - ph * 0.4, dp2(8), H2 - ph - dp2(8)) + "px";
    }
    function closeNoteInfoPanel() {
      $("noteInfoPanel").classList.add("hidden");
    }
    function populateNoteInfo(sel) {
      if (!sel.length) {
        closeNoteInfoPanel();
        return;
      }
      const first = sel[0], n = sel.length;
      $("niHead").textContent = n > 1 ? `\u5DF2\u9009 ${n} \u4E2A\u97F3\u7B26\uFF08\u6574\u7EC4\u6539\uFF09` : "\u5355\u4E2A\u97F3\u7B26";
      const setChips = (group, activeVal) => {
        $$(`.ni-chips[data-group="${group}"] button`).forEach((b) => b.classList.toggle("on", activeVal !== null && String(activeVal) === b.dataset.v));
      };
      setChips("type", sel.every((x) => x.type === first.type) ? first.type : null);
      setChips("above", sel.every((x) => x.above === first.above) ? first.above ? 1 : 0 : null);
      setChips("fake", sel.every((x) => x.fake === first.fake) ? first.fake ? 1 : 0 : null);
      setChips("delta", R.noteInfoDelta ? 1 : 0);
      const setInput = (id, value) => {
        const e = $(id);
        e.value = value;
        e.placeholder = value === "" ? "\u6DF7\u5408" : "";
      };
      setInput("niStart", sameText(sel, (x) => x.startMs, (v) => String(Math.round(v))));
      setInput("niEnd", sameText(sel, (x) => x.endMs, (v) => String(Math.round(v))));
      setInput("niX", sameText(sel, (x) => x.posX * 675, (v) => fmtNum(v)));
      setInput("niSpeed", sameText(sel, (x) => x.speed ?? 1, (v) => fmtNum(v)));
      setInput("niSize", sameText(sel, (x) => x.size ?? 1, (v) => fmtNum(v)));
      setInput("niAlpha", sameText(sel, (x) => (x.alpha ?? 1) * 255, (v) => fmtNum(v)));
      setInput("niYoff", sameText(sel, (x) => x.yOffset ?? 0, (v) => fmtNum(v)));
      setInput("niVis", sameText(sel, (x) => x.visibleTime ?? 999999, (v) => fmtNum(v)));
      setInput("niJudgeArea", sameText(sel, (x) => x.judgeArea ?? 1, (v) => fmtNum(v)));
      setInput("niTint", sameText(sel, (x) => x.tint, (v) => rgbText(v)));
      setInput("niTintHit", sameText(sel, (x) => x.tintHit, (v) => rgbText(v)));
      $("niSound").textContent = R.noteInfoSound === "" ? "\u9ED8\u8BA4\u97F3\u6548" : R.noteInfoSound;
      $("niApply").textContent = `\u5E94\u7528\u5230 ${n} \u4E2A\u97F3\u7B26`;
    }
    function applyNoteInfoPanel() {
      const num = (id) => {
        const s = $(id).value.trim();
        if (s === "") return null;
        const v = parseFloat(s);
        return Number.isFinite(v) ? v : null;
      };
      const startV = num("niStart"), endV = num("niEnd"), xV = num("niX"), spV = num("niSpeed"), sizeV = num("niSize");
      const alphaV = num("niAlpha"), yoffV = num("niYoff"), visV = num("niVis"), jaV = num("niJudgeArea");
      const tintS = $("niTint").value.trim(), tintHitS = $("niTintHit").value.trim();
      const tintV = tintS === "" ? null : parseRgb(tintS), tintHitV = tintHitS === "" ? null : parseRgb(tintHitS);
      const delta = R.noteInfoDelta;
      const changed = editor2.applyNoteInfo((n) => {
        if (startV !== null) {
          if (delta) {
            const dt = Math.round(startV), ns = Math.max(0, n.startMs + dt), dur = Math.max(0, n.endMs - n.startMs);
            n.startMs = ns;
            n.endMs = ns + dur;
          } else {
            n.startMs = Math.max(0, Math.round(startV));
          }
        }
        if (endV !== null) {
          if (delta) n.endMs = Math.max(n.startMs, n.endMs + Math.round(endV));
          else n.endMs = Math.max(n.startMs, Math.round(endV));
        }
        if (xV !== null) n.posX = clamp((delta ? n.posX * 675 + xV : xV) / 675, -1, 1);
        if (spV !== null) n.speed = Math.max(0.01, delta ? (n.speed ?? 1) + spV : spV);
        if (sizeV !== null) n.size = Math.max(0.01, delta ? (n.size ?? 1) + sizeV : sizeV);
        if (alphaV !== null) n.alpha = clamp((delta ? (n.alpha ?? 1) * 255 + alphaV : alphaV) / 255, 0, 1);
        if (yoffV !== null) n.yOffset = delta ? (n.yOffset ?? 0) + yoffV : yoffV;
        if (visV !== null) n.visibleTime = delta ? Math.max(0, (n.visibleTime ?? 999999) + visV) : Math.max(0, visV);
        if (jaV !== null) n.judgeArea = Math.max(0, delta ? (n.judgeArea ?? 1) + jaV : jaV);
        if (tintV !== null) n.tint = tintV;
        if (tintHitV !== null) n.tintHit = tintHitV;
        if (R.noteInfoSound !== null) {
          if (R.noteInfoSound === "" && !delta) n.hitsound = "";
          else if (R.noteInfoSound !== "") n.hitsound = R.noteInfoSound;
        }
        return n;
      });
      if (!changed) {
        toast("\u6CA1\u6709\u6539\u52A8");
        return;
      }
      refreshInfo();
      const sel = editor2.selectedNotes();
      if (sel.length) populateNoteInfo(sel);
      else closeNoteInfoPanel();
    }
    function renderAiMessages() {
      const box = $("aiMessages");
      box.innerHTML = "";
      if (!R.aiHistory.length) box.appendChild(el("div", "ai-msg bot", "\u6211\u662F FRPHI \u7684 AI \u52A9\u624B\u3002\n\u53EF\u4EE5\u8BD5\u8BD5\uFF1A\u300C\u5199\u4E00\u4EFD 12 \u7EA7\u8C31\uFF0C\u84DD\u952E\u591A\u70B9\u300D\u300C\u4FEE\u590D\u9519\u4F4D\u97F3\u7B26\u300D\u300C\u589E\u52A0\u5224\u5B9A\u7EBF\u52A8\u753B\u300D\u300C\u6E05\u7A7A\u97F3\u7B26\u300D\u300C\u5BFC\u51FA\u8C31\u9762\u300D\u3002\n\u672A\u914D\u7F6E\u63A5\u53E3\u65F6\u7528\u672C\u5730\u8282\u62CD\u5F15\u64CE\u5199\u8C31\uFF08\u8DDF\u97F3\u9891\u91CD\u97F3\u8D70\uFF09\uFF1B\u957F\u6309\u4E3B\u9875 AI \u53EF\u914D\u7F6E\u63A5\u53E3 / \u4EBA\u8BBE\uFF0C\u914D\u7F6E\u540E\u652F\u6301\u6D41\u5F0F\u5BF9\u8BDD\u5E76\u76F4\u63A5\u5957\u7528 AI \u8FD4\u56DE\u7684 JSON Lines \u6539\u8C31\u6307\u4EE4\u3002"));
      for (const [mine, text] of R.aiHistory) box.appendChild(el("div", "ai-msg " + (mine ? "mine" : "bot"), text));
      box.scrollTop = box.scrollHeight;
    }
    function openAiPanel() {
      R.aiOpen = true;
      const disk = loadAiChat();
      if (disk.length !== R.aiHistory.length) R.aiHistory = disk;
      $("aiScrim").classList.remove("hidden");
      $("aiPanel").classList.remove("hidden");
      renderAiMessages();
      editor2.invalidate();
    }
    function closeAiPanel() {
      R.aiOpen = false;
      $("aiScrim").classList.add("hidden");
      $("aiPanel").classList.add("hidden");
    }
    const musicBlobOfRec = async () => {
      const tid = state.rec && state.rec.tabId;
      if (!tid) return null;
      return await idbGet(`media:${tid}:music`);
    };
    function recSetSetting(key, value) {
      state.recPrefs[key] = value;
      saveRecPrefs();
      refreshMenuButtons();
      editor2.invalidate();
      return true;
    }
    async function recApplyMeta(fields) {
      const changed = [];
      for (const [k, v] of Object.entries(fields || {})) {
        if (k === "name" || k === "composer" || k === "charter" || k === "level") {
          editor2.meta[k] = String(v);
          changed.push(k);
        } else if (k === "bpm") {
          if (editor2.setMetaField("bpm", +v)) changed.push("bpm");
        } else if (k === "speed") {
          if (editor2.setMetaField("speed", +v)) changed.push("speed");
        } else if (k === "bpmOffset") {
          if (editor2.setMetaField("bpmOffsetMs", +v)) changed.push("bpmOffset");
        } else if (k === "hLines") {
          if (editor2.setMetaField("hLines", +v)) changed.push("hLines");
        } else if (k === "vLines") {
          if (editor2.setMetaField("vLines", +v)) changed.push("vLines");
        } else if (k === "linePos") {
          editor2.meta.linePosPct = clamp(+v, 0, 100);
          changed.push("linePos");
        } else if (k === "delay") {
          editor2.meta.delayMs = clamp(+v, -2e3, 2e3);
          changed.push("delay");
        }
      }
      if (!changed.length) return null;
      refreshInfo();
      refreshLineInputs();
      editor2.cb.onMetaRestored?.(editor2.meta);
      editor2.invalidate();
      return `\u5DF2\u4FEE\u6539\uFF1A${changed.join("\u3001")}`;
    }
    async function recClearChat() {
      R.aiHistory.length = 0;
      saveAiChat(R.aiHistory);
      clearAiMemory();
      renderAiMessages();
    }
    async function sendAi(raw) {
      const text = String(raw || "").trim();
      if (!text || R.aiBusy) return;
      const box = $("aiMessages");
      box.appendChild(el("div", "ai-msg mine", text));
      box.scrollTop = box.scrollHeight;
      R.aiHistory.push([true, text]);
      saveAiChat(R.aiHistory);
      const bubble = el("div", "ai-msg bot busy", "\u6B63\u5728\u56DE\u590D\u2026");
      box.appendChild(bubble);
      box.scrollTop = box.scrollHeight;
      R.aiBusy = true;
      $("btnAiSend").disabled = true;
      let shown = "";
      let reply = "";
      try {
        const res = await runAiTurn({
          text,
          ed: editor2,
          history: R.aiHistory.slice(0, -1),
          getMusicBlob: musicBlobOfRec,
          onDelta: (d) => {
            shown += d;
            bubble.textContent = shown;
            box.scrollTop = box.scrollHeight;
          },
          exportFn: (silent) => exportPez(!!silent),
          applyMeta: recApplyMeta,
          agentCtx: {
            setSetting: recSetSetting,
            checkNotes: () => editor2.notes.length > 0,
            roomOp: async (action) => api.coopRoomOp ? await api.coopRoomOp(action) : null,
            clearChat: recClearChat,
            undoAgent: () => {
              if (editor2.undo()) {
                refreshInfo();
                return "\u5DF2\u64A4\u56DE\u4E0A\u4E00\u6B65\u7F16\u8F91\uFF08\u4E0E\u7F16\u8F91\u9875\u5171\u7528\u64A4\u9500\u6808\uFF09";
              }
              return "\u6CA1\u6709\u53EF\u64A4\u9500\u7684\u64CD\u4F5C";
            }
          },
          onStatus: (st) => {
            if (st) {
              bubble.textContent = st;
              box.scrollTop = box.scrollHeight;
            }
          }
        });
        reply = res.reply || shown || "\uFF08\u6CA1\u6709\u56DE\u590D\uFF09";
        if (res.applied && res.applied.length) reply += `

\u5DF2\u5957\u7528 ${res.applied.length} \u9879\u6539\u52A8\uFF1A${res.applied.slice(0, 6).join("\u3001")}${res.applied.length > 6 ? "\u2026" : ""}\uFF08\u53EF\u64A4\u9500\uFF09`;
      } catch (e) {
        reply = "\u5904\u7406\u5931\u8D25\uFF1A" + (e && e.message ? e.message : e);
      }
      bubble.classList.remove("busy");
      bubble.textContent = reply;
      R.aiBusy = false;
      $("btnAiSend").disabled = false;
      R.aiHistory.push([false, reply]);
      saveAiChat(R.aiHistory);
      box.scrollTop = box.scrollHeight;
      refreshInfo();
      renderSidePanel();
      refreshLineInputs();
    }
    async function aiSendHome(text, ctx = {}) {
      const box = ctx.list || null;
      let bubble = null, shown = "";
      if (box) {
        bubble = el("div", "rp-msg bot", "\u6B63\u5728\u56DE\u590D\u2026");
        box.appendChild(bubble);
        box.scrollTop = box.scrollHeight;
      }
      const res = await runAiTurn({
        text,
        ed: null,
        history: ctx.history || [],
        onDelta: (d) => {
          shown += d;
          if (bubble) {
            bubble.textContent = shown;
            box.scrollTop = box.scrollHeight;
          }
        },
        generateSong: ctx.generateSong,
        applyMeta: ctx.applyMeta,
        agentCtx: ctx.agentCtx || {},
        onStatus: (st) => {
          if (st && bubble) {
            bubble.textContent = st;
            box.scrollTop = box.scrollHeight;
          }
        }
      });
      const reply = res.reply || shown || "\uFF08\u6CA1\u6709\u56DE\u590D\uFF09";
      if (bubble) bubble.textContent = reply;
      return reply;
    }
    async function exportPez(silent = false) {
      if (!editor2.notes.length) {
        toast("\u8FD8\u6CA1\u6709\u653E\u4EFB\u4F55\u97F3\u7B26");
        return;
      }
      const rec = state.rec;
      const tabId = rec.tabId;
      const audioBlob = await idbGet(`media:${tabId}:music`);
      const imageBlob = await idbGet(`media:${tabId}:image`);
      const noise = editor2.noiseAreas;
      const extraAssets = {};
      for (const k of await idbKeys(`asset:${tabId}:`)) {
        const b = await idbGet(k);
        if (b) extraAssets[k.slice(`asset:${tabId}:`.length)] = b;
      }
      const files = async (opt = {}) => buildPezBlob(editor2.meta, editor2.lines, editor2.notes, {
        audioBlob,
        audioName: rec.tab?.musicLabel || "",
        imageBlob,
        imageName: rec.tab?.imageLabel || "",
        noiseAreas: noise,
        videos: editor2.videos,
        extraEffects: editor2.extraEffects,
        extraAssets,
        ...opt
      });
      const fname = `${sanitizeName(editor2.meta.name || "chart")}.zip`;
      if (silent) {
        const blob2 = await files();
        downloadBlob(blob2, fname);
        return;
      }
      const root = $("modalRoot");
      root.innerHTML = "";
      root.classList.remove("hidden");
      const card = el("div", "modal-card");
      card.appendChild(el("div", "modal-title", "\u5BFC\u51FA\u8C31\u9762"));
      const body = el("div", "modal-body", "\u51C6\u5907\u5BFC\u51FA\u2026");
      card.appendChild(body);
      const bar = el("div", "modal-progress");
      const fill = el("i");
      bar.appendChild(fill);
      card.appendChild(bar);
      const txt = el("div", "modal-progress-text", "0%");
      card.appendChild(txt);
      const actions = el("div", "modal-actions");
      const cancel = el("button", "modal-btn plain", "\u53D6\u6D88");
      const ok = el("button", "modal-btn primary", "\u786E\u8BA4");
      ok.disabled = true;
      ok.style.opacity = ".5";
      actions.append(cancel, ok);
      card.appendChild(actions);
      root.appendChild(card);
      let cancelled = false, finished = false, closed = false, blob = null;
      const paint = (p, label) => {
        if (cancelled) return;
        const pc = Math.min(100, Math.round(p));
        fill.style.width = pc + "%";
        txt.textContent = finished && !blob ? "\u5BFC\u51FA\u5931\u8D25" : pc + "%";
        if (label) body.textContent = label;
      };
      cancel.onclick = () => {
        cancelled = true;
        closed = true;
        root.classList.add("hidden");
        root.innerHTML = "";
      };
      ok.onclick = () => {
        if (!blob) return;
        downloadBlob(blob, fname);
        closed = true;
        root.classList.add("hidden");
        root.innerHTML = "";
        toast("\u5DF2\u5BFC\u51FA");
      };
      try {
        blob = await files({ isCancelled: () => cancelled, onProgress: (p, label) => paint(p * 100, label) });
        finished = true;
        if (cancelled) return;
        paint(100);
        if (!closed) {
          ok.disabled = false;
          ok.style.opacity = "1";
          body.textContent = "\u5BFC\u51FA\u5B8C\u6210";
        }
      } catch (e) {
        finished = true;
        if (cancelled || e && (e.cancelled || e.message === "cancelled")) return;
        txt.textContent = "\u5BFC\u51FA\u5931\u8D25";
        body.textContent = String(e && e.message || e);
        if (!closed) {
          cancel.textContent = "\u5173\u95ED";
        }
      }
    }
    async function openRecord(tab, opts) {
      if (!tab) return;
      audio2.pause();
      const meta = { ...tabMeta(tab) };
      state.rec = { tab, tabId: tab.id, fromPlayPage: !!opts.fromPlayPage, autoManualPlay: !!opts.autoManualPlay, curSpeed: 1 };
      R.menuOpen = false;
      R.endingOpen = false;
      R.pauseOpen = false;
      R.countingDown = false;
      R.aiOpen = false;
      R.barsBeforePlay = null;
      R.gridBeforePlay = null;
      R.scaleBeforePlay = null;
      R.roundManualPlay = false;
      $("modalRoot").classList.add("hidden");
      $("modalRoot").innerHTML = "";
      $("menuScrim").classList.add("hidden");
      $("menuPanel").classList.add("hidden");
      $("menuPanel").classList.remove("opening", "closing");
      $("endingOverlay").classList.add("hidden");
      $("pauseMenu").classList.add("hidden");
      $("countdownOverlay").classList.add("hidden");
      $("aiScrim").classList.add("hidden");
      $("aiPanel").classList.add("hidden");
      $("noteInfoPanel").classList.add("hidden");
      $("linePanel").classList.add("hidden");
      $("linePanel").classList.remove("open");
      $("clipPanel").classList.add("hidden");
      $("clipPanel").classList.remove("open");
      $("linePanelGroup").classList.add("hidden");
      $("lineEditPanel").classList.remove("hidden");
      $("textAnimPanel").classList.add("hidden");
      $("textAnimDivider").classList.add("hidden");
      $("noiseEditPanel").classList.add("hidden");
      const assets = {};
      const keys = await idbKeys(`asset:${tab.id}:`);
      for (const k of keys) {
        const blob = await idbGet(k);
        if (blob) assets[k.slice(`asset:${tab.id}:`.length)] = blob;
      }
      R.recAssets = assets;
      const draft = await loadDraftSmart(tab.id);
      const P = state.recPrefs;
      editor2.compatMode = P.compatMode || 0;
      editor2.soundEnabled = !!P.sound;
      editor2.pinchEnabled = !!P.pinchEnabled;
      editor2.reverseEnabled = !!P.reverse;
      editor2.hideSideBars = !!P.hideSideBars;
      editor2.hideBars = !!P.hideBars;
      editor2.quickOpMode = P.quickOp || 0;
      editor2.smoothMove = !!P.smoothMove;
      editor2.autoEdgeScroll = P.autoEdgeScroll !== false;
      editor2.editDoubleHint = !!P.doubleHint;
      editor2.overlapFrame = !!P.overlapFrame;
      editor2.markReverse = !!P.markReverse;
      editor2.highlightAllLines = !!P.lineHi;
      editor2.placeLinesAll = !!P.placeLines;
      editor2.quickSwitch = !!P.quickSwitch;
      editor2.hGridRotate = !!P.hRotate;
      editor2.gridMode = P.gridMode || 0;
      editor2.ghostPlace = !!P.ghostPlace;
      editor2.ghostShow = P.ghostShow ? 1 : 0;
      editor2.ghostFrame = !!P.ghostFrame;
      editor2.realProcess = P.realProcess || 0;
      editor2.fullMode = !!P.fullMode;
      editor2.noteInfoMode = !!P.noteInfo;
      editor2.noiseOverlay = true;
      editor2.noiseJamEnabled = true;
      editor2.loadProject(meta, draft, assets);
      editor2.pass = 1;
      editor2.editMode = true;
      editor2.playMode = false;
      editor2.manualPlay = false;
      editor2.timelineScale = 0.1;
      editor2.panelTab = 0;
      editor2.panelExpandedLayers.clear();
      audio2.stopSource();
      audio2.playing = false;
      audio2.offsetMs = 0;
      audio2.durationMs = 0;
      audio2.buffer = null;
      audio2.rate = 1;
      editor2.bgImage = null;
      editor2.bgBlur = null;
      const musicBlob = tab.music ? await idbGet(`media:${tab.id}:music`) : null;
      if (musicBlob) {
        try {
          const d = await audio2.loadAudio(musicBlob);
          if (d <= 0) logEvent("audio", "\u97F3\u9891\u89E3\u7801\u5931\u8D25");
        } catch (e) {
          toast("\u97F3\u9891\u64AD\u653E\u5931\u8D25");
          logEvent("audio", "\u97F3\u9891\u89E3\u7801\u5931\u8D25: " + e);
        }
      }
      const imgBlob = tab.image ? await idbGet(`media:${tab.id}:image`) : null;
      if (imgBlob) editor2.setBackgroundImage(imgBlob);
      R.curSpeed = 1;
      $("recTitle").textContent = meta.name || "\u672A\u547D\u540D";
      $("scaleEdit").value = "0.1";
      $("speedEdit").value = "1";
      $("menuSpeedEdit").value = fmtNum(editor2.activeLine.speed);
      refreshLineInputs();
      refreshPassButtons();
      refreshMenuButtons();
      renderClipPanel();
      renderSidePanel();
      renderAiMessages();
      updatePlayButtonLabels();
      $("btnPause").textContent = "\u7EE7\u7EED";
      api.showView("record");
      fitStageNow();
      updateBars();
      refreshInfo();
      refreshSeekUi();
      if (!ticker) ticker = setInterval(recTicker, 100);
      if (!editor2._loopHooked) {
        editor2._loopHooked = true;
      }
      editor2.invalidate();
      editor2._kick();
      if (opts.autoManualPlay && audio2.buffer) setTimeout(() => enterPlay(true), 60);
      logEvent("boot", `\u6253\u5F00\u7F16\u8F91\u9875\u300C${meta.name || "\u672A\u547D\u540D"}\u300Dtab=${tab.id}`);
    }
    function fitStageNow() {
      const fit = state.fit;
      editor2.resize(fit, window.devicePixelRatio || 1);
      if (!R.playingStart) {
        editor2._needFrame = true;
        editor2._kick();
      }
    }
    async function saveDraft() {
      const rec = state.rec;
      if (!rec) return false;
      const d = editor2.makeDraft();
      if (rec.tab) {
        rec.tab.lastMod = Date.now();
      }
      api.saveTabMetaFromEditor(editor2.meta);
      try {
        return await saveDraftSmart(rec.tabId, d);
      } catch (_) {
        return false;
      }
    }
    function exitRecord(to) {
      audio2.pause();
      if (editor2.playMode) exitPlay();
      if (ticker) {
        clearInterval(ticker);
        ticker = null;
      }
      clearCountdown();
      closeAiPanel();
      closeOtherMenu();
      closeNoteInfoPanel();
      clearTimeout(R.aiTimer);
      api.saveTabMetaFromEditor(editor2.meta);
      state.rec = null;
      if (to === "play") {
        api.showView("play");
        api.showPlayView();
        api.renderPlayList();
      } else {
        api.showView("home");
        api.showHome();
      }
    }
    function recTicker() {
      if (state.view !== "record") return;
      refreshSeekUi();
      if (!editor2.playMode) {
      }
    }
    async function onBackClick() {
      const rec = state.rec;
      if (!rec) return;
      if (rec.fromPlayPage) {
        audio2.pause();
        if (editor2.playMode) editor2.stopPlaySession();
        if (ticker) {
          clearInterval(ticker);
          ticker = null;
        }
        state.rec = null;
        api.showView("play");
        api.showPlayView();
        return;
      }
      const pick = await showDialog({ title: "\u4FDD\u5B58\u8FD9\u6B21\u6539\u52A8\uFF1F", message: "", buttons: [{ label: "\u53D6\u6D88", cls: "plain" }, { label: "\u4E0D\u4FDD\u5B58", cls: "plain" }, { label: "\u4FDD\u5B58", cls: "primary" }] });
      if (pick === "\u4FDD\u5B58") {
        const ok = await saveDraft();
        exitRecord("home");
        toast(ok ? "\u5DF2\u4FDD\u5B58\u5230\u9879\u76EE\u8349\u7A3F" : "\u4FDD\u5B58\u5931\u8D25\uFF1A\u5B58\u50A8\u7A7A\u95F4\u4E0D\u8DB3");
      } else if (pick === "\u4E0D\u4FDD\u5B58") {
        exitRecord("home");
      }
    }
    async function onSaveClick() {
      const ok = await saveDraft();
      R.saveFlashText = ok ? "\u4FDD\u5B58\u6210\u529F" : "\u4FDD\u5B58\u5931\u8D25";
      R.saveFlashUntil = performance.now() + 1e3;
      refreshInfo();
    }
    const callbacks = {
      onInfo: () => refreshInfo(),
      onMetaRestored: (meta) => {
        api.saveTabMetaFromEditor(meta);
        $("bpmMenuEdit").value = fmtNum(meta.bpm);
        $("bpmOffsetMenuEdit").value = fmtNum(meta.bpmOffsetMs || 0);
        $("hLinesMenuEdit").value = String(meta.hLines);
        $("vLinesMenuEdit").value = String(meta.vLines);
        $("menuSpeedEdit").value = fmtNum(meta.speed || 1);
        refreshLineInputs();
        refreshInfo();
      },
      onMetaChanged: () => {
        api.saveTabMetaFromEditor(editor2.meta);
        refreshInfo();
        api.scheduleCoopChart?.();
      },
      onLinesChanged: () => {
        renderSidePanel();
        refreshLineInputs();
        refreshInfo();
        api.scheduleCoopChart?.();
      },
      onLinePose: () => {
        refreshLineInputs();
      },
      onLineEdit: (show) => {
        $("linePanelGroup").classList.toggle("hidden", !show);
        if (!show) {
          showTextAnim(false);
          editor2.selectedKfTime = -1;
        } else {
          showTextAnim(false);
          refreshLineInputs();
        }
        updateBars();
      },
      onNoiseEdit: (show) => {
        $("noiseEditPanel").classList.toggle("hidden", !show);
        if (show) {
          $("linePanelGroup").classList.add("hidden");
          const a = editor2.noiseAreas[editor2.noiseEditIndex];
          if (a) callbacks.onNoiseInfo(a, editor2.noiseCorner);
          editor2.seekTo(editor2.getNow());
        } else {
          $("noiseX").blur();
          $("noiseY").blur();
        }
        refreshPassButtons();
        updateBars();
        renderSidePanel();
      },
      onScale: (v) => {
        if (document.activeElement !== $("scaleEdit")) $("scaleEdit").value = fmtNum(v);
      },
      onNoiseInfo: (a, corner) => {
        if (!a) return;
        const xy = editor2.currentNoiseCornerXY();
        if (document.activeElement !== $("noiseX")) $("noiseX").value = fmtNum(xy[0]);
        if (document.activeElement !== $("noiseY")) $("noiseY").value = fmtNum(xy[1]);
        $("btnNoiseVisible").textContent = a.visible === false ? "\u9690\u85CF" : "\u663E\u793A";
        $("btnNoiseVisible").style.color = a.visible === false ? MENU_OFF : MENU_ON;
        $("btnNoiseWarning").textContent = a.warning ? "\u8B66\u793A\u533A" : "\u771F\u566A\u57DF";
        $("btnNoiseWarning").style.color = a.warning ? "#FFB340" : MENU_ON;
        refreshPassButtons();
      },
      onNoiseButtons: () => refreshPassButtons(),
      onPanelState: () => {
        updateBars();
        renderSidePanel();
        renderClipPanel();
      },
      onClipChanged: () => renderClipPanel(),
      onRequestPause: () => {
        audio2.pause();
        editor2.editMode = true;
        $("btnPause").textContent = "\u7EE7\u7EED";
        refreshInfo();
      },
      onPauseTap: () => showPauseMenu(),
      onPlayEnd: () => finishAndShowEnding(),
      onNoteInfo: (x, y) => showNoteInfoPanel(x, y),
      onPlaceBlocked: (kind) => toast(`${kind === "Text" ? "\u6587\u5B57\u7EBF" : "\u56FE\u7247\u7EBF"}\u4E0D\u80FD\u653E\u7F6E\u97F3\u7B26\uFF08\u53EF\u62D6\u52A8\u6413\u65F6\u95F4\u8F74\uFF09`),
      onSeeked: (ms) => {
        refreshSeekUi();
        $("seekBar").value = String(Math.round(clamp(ms, 0, Math.max(1, audio2.durationMs || 1))));
      },
      onChartChanged: () => {
        refreshInfo();
        api.scheduleCoopChart?.();
      }
    };
    $("btnBack").addEventListener("click", onBackClick);
    $("btnSave").addEventListener("click", onSaveClick);
    $("btnPlayer").addEventListener("click", () => {
      if (api.togglePlayerWindow) {
        api.togglePlayerWindow();
        return;
      }
      toast(Coop.isInRoom() ? "\u8054\u673A\u7A97\u53E3\u4E0D\u53EF\u7528" : "\u672A\u8054\u673A\uFF08\u56DE\u4E3B\u754C\u9762\u53F3\u4FA7\u62BD\u5C49\u5F00\u623F/\u52A0\u5165\uFF09");
    });
    $("btnExport").addEventListener("click", () => exportPez(false));
    $("btnAi").addEventListener("click", () => {
      openOtherMenu(false);
      if (R.aiOpen) closeAiPanel();
      else openAiPanel();
    });
    $("btnOther").addEventListener("click", toggleOtherMenu);
    $("btnOther2").addEventListener("click", toggleOtherMenu);
    $("menuScrim").addEventListener("click", closeOtherMenu);
    $("btnShowBars").addEventListener("click", () => setHideBars(false, true));
    for (let i = 1; i <= 4; i++) {
      const b = $("btnPass" + i);
      b.addEventListener("click", () => {
        if (editor2.noiseEditActive) editor2.selectNoiseCorner(i - 1);
        else switchPass(i);
        refreshPassButtons();
      });
      let lp = null;
      b.addEventListener("pointerdown", () => {
        if (!editor2.noiseEditActive) return;
        lp = setTimeout(() => {
          editor2.selectNoiseCorner(i - 1);
          editor2.invalidate();
        }, 500);
      });
      const cancel = () => {
        clearTimeout(lp);
      };
      b.addEventListener("pointerup", cancel);
      b.addEventListener("pointercancel", cancel);
      b.addEventListener("pointerleave", cancel);
    }
    $("btnPlayManual").addEventListener("click", () => {
      if (editor2.playMode && editor2.manualPlay) exitPlay();
      else {
        if (editor2.playMode) exitPlay();
        enterPlay(true);
      }
    });
    $("btnRestart").addEventListener("click", () => {
      if (editor2.playMode && !editor2.manualPlay) exitPlay();
      else {
        if (editor2.playMode) exitPlay();
        enterPlay(false);
      }
    });
    $("btnPause").addEventListener("click", () => {
      if (!audio2.buffer) return;
      if (audio2.playing) {
        audio2.pause();
        $("btnPause").textContent = "\u7EE7\u7EED";
        editor2.editMode = true;
        editor2.invalidate();
        refreshInfo();
      } else {
        if (R.countingDown) return;
        audio2.play();
        editor2.editMode = false;
        $("btnPause").textContent = "\u6682\u505C";
        audio2.setRate(R.curSpeed || 1);
        editor2.invalidate();
        refreshInfo();
      }
    });
    $("btnCopy").addEventListener("click", () => {
      editor2.copySelection(false);
      refreshInfo();
    });
    bindPress($("btnCopy"), () => {
      editor2.copySelection(true);
      refreshInfo();
    });
    $("btnPaste").addEventListener("click", () => {
      editor2.pasteClipboard();
      refreshInfo();
    });
    bindPress($("btnPaste"), () => editor2.openClipPanel());
    $("btnUndo").addEventListener("click", () => {
      if (editor2.playMode) {
        toast("\u6253\u6B4C\u4E2D\u4E0D\u80FD\u64A4\u9500\uFF0C\u5148\u6309 STOP");
        return;
      }
      if (editor2.undo()) {
        refreshInfo();
        toast(`\u5DF2\u64A4\u9500\uFF08\u8FD8\u53EF\u64A4\u9500 ${editor2.undoDepth()} \u6B65\uFF09`);
      } else toast("\u6CA1\u6709\u53EF\u64A4\u9500\u7684\u64CD\u4F5C");
    });
    bindPress($("btnUndo"), () => {
      if (editor2.playMode) {
        toast("\u6253\u6B4C\u4E2D\u4E0D\u80FD\u91CD\u505A\uFF0C\u5148\u6309 STOP");
        return;
      }
      if (editor2.redo()) {
        refreshInfo();
        toast(`\u5DF2\u91CD\u505A\uFF08\u8FD8\u53EF\u91CD\u505A ${editor2.redoDepth()} \u6B65\uFF09`);
      } else toast("\u6CA1\u6709\u53EF\u91CD\u505A\u7684\u64CD\u4F5C");
    });
    $("btnRedo").addEventListener("click", () => {
      if (editor2.playMode) {
        toast("\u6253\u6B4C\u4E2D\u4E0D\u80FD\u91CD\u505A\uFF0C\u5148\u6309 STOP");
        return;
      }
      if (editor2.redo()) {
        refreshInfo();
        toast(`\u5DF2\u91CD\u505A\uFF08\u8FD8\u53EF\u91CD\u505A ${editor2.redoDepth()} \u6B65\uFF09`);
      } else toast("\u6CA1\u6709\u53EF\u91CD\u505A\u7684\u64CD\u4F5C");
    });
    function bindPress(node, onLong) {
      let t = null, fired = false, sx = 0, sy = 0;
      if (typeof onLong === "function") node._kbLong = onLong;
      node.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        fired = false;
        sx = e.clientX;
        sy = e.clientY;
        clearTimeout(t);
        t = setTimeout(() => {
          fired = true;
          onLong?.();
        }, 500);
      });
      node.addEventListener("pointermove", (e) => {
        if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) clearTimeout(t);
      });
      node.addEventListener("pointerup", () => clearTimeout(t));
      node.addEventListener("pointercancel", () => clearTimeout(t));
      node.addEventListener("click", (e) => {
        if (fired) {
          e.stopImmediatePropagation();
          e.preventDefault();
          fired = false;
        }
      }, true);
    }
    bindPress($("btnOther"), () => {
      if (!editor2.noiseOverlay) {
        editor2.noiseOverlay = true;
        editor2.noiseJamEnabled = true;
        toast("\u566A\u57DF\uFF1A\u663E\u793A + \u65AD\u89E6");
      } else if (editor2.noiseJamEnabled) {
        editor2.noiseJamEnabled = false;
        toast("\u566A\u57DF\uFF1A\u53EA\u663E\u793A\u4E0D\u65AD\u89E6");
      } else {
        editor2.noiseOverlay = false;
        toast("\u566A\u57DF\uFF1A\u9690\u85CF");
      }
      editor2.invalidate();
    });
    const seekBar = $("seekBar");
    const seekStart = () => {
      if (R.draggingSeek) return;
      R.draggingSeek = true;
      if (audio2.playing) {
        audio2.pause();
        $("btnPause").textContent = "\u7EE7\u7EED";
      }
    };
    seekBar.addEventListener("pointerdown", seekStart);
    seekBar.addEventListener("input", () => {
      if (!R.draggingSeek) seekStart();
      const v = +seekBar.value;
      editor2.seekPreviewMs = v;
      editor2.editSeekTargetMs = null;
      seekBar.style.setProperty("--fill", (audio2.durationMs > 0 ? clamp(v / audio2.durationMs * 100, 0, 100) : 0) + "%");
      $("txtTime").textContent = `${fmtHms(v)}-${fmtHms(audio2.durationMs || 0)}`;
      editor2.invalidate();
    });
    const seekEnd = () => {
      if (!R.draggingSeek) return;
      R.draggingSeek = false;
      const v = +seekBar.value;
      editor2.seekPreviewMs = null;
      editor2.seekTo(v);
      refreshSeekUi();
    };
    seekBar.addEventListener("change", seekEnd);
    seekBar.addEventListener("pointerup", () => {
      if (R.draggingSeek) setTimeout(seekEnd, 0);
    });
    const numChange = (id, fn) => {
      const e = $(id);
      const run = () => {
        const v = parseFloat(e.value);
        if (Number.isFinite(v)) fn(v);
      };
      e.addEventListener("change", run);
      e.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          run();
          e.blur();
        }
      });
    };
    numChange("scaleEdit", (v) => {
      setScale(v, true);
    });
    numChange("speedEdit", (v) => {
      if (v < 0.01 || v > 100) {
        $("speedEdit").value = fmtNum(R.curSpeed);
        return;
      }
      R.curSpeed = v;
      $("speedEdit").value = fmtNum(v);
      audio2.setRate(v);
    });
    numChange("hLinesMenuEdit", (v) => {
      editor2.setMetaField("hLines", v);
      $("hLinesMenuEdit").value = String(editor2.meta.hLines);
    });
    numChange("vLinesMenuEdit", (v) => {
      editor2.setMetaField("vLines", v);
      $("vLinesMenuEdit").value = String(editor2.meta.vLines);
    });
    numChange("bpmMenuEdit", (v) => {
      editor2.setMetaField("bpm", v);
      $("bpmMenuEdit").value = fmtNum(editor2.meta.bpm);
    });
    numChange("bpmOffsetMenuEdit", (v) => {
      editor2.setMetaField("bpmOffsetMs", v);
      $("bpmOffsetMenuEdit").value = fmtNum(editor2.meta.bpmOffsetMs);
    });
    numChange("menuSpeedEdit", (v) => {
      editor2.setMetaField("speed", v);
      $("menuSpeedEdit").value = fmtNum(editor2.activeLine.speed);
    });
    numChange("coopDelayEdit", (v) => {
      const d = clamp(v, 0, 10);
      state.recPrefs.gameDelaySec = d;
      $("coopDelayEdit").value = fmtNum(d);
      saveRecPrefs();
    });
    numChange("renderFpsEdit", (v) => {
      $("renderFpsEdit").value = String(clamp(Math.round(v) || 60, 1, 999));
    });
    const menuToggle = (id, fn) => $(id).addEventListener("click", () => {
      fn();
      saveRecPrefs();
      refreshMenuButtons();
      editor2.invalidate();
    });
    menuToggle("btnHideBars", () => setHideBars(!editor2.hideBars, true));
    menuToggle("btnCompat", () => {
      editor2.compatMode = (editor2.compatMode + 1) % 3;
      state.recPrefs.compatMode = editor2.compatMode;
      api.applyCompatSidebars?.();
    });
    menuToggle("btnQuickOp", () => {
      state.recPrefs.quickOp = ((state.recPrefs.quickOp || 0) + 1) % 3;
      editor2.quickOpMode = state.recPrefs.quickOp;
      toast(["\u5FEB\u6377\u64CD\u4F5C\uFF1A\u5173\u95ED", "\u5FEB\u6377\u64CD\u4F5C\uFF1A\u5F00\u542F", "\u5FEB\u6377\u64CD\u4F5C\uFF1A\u5FEB\u901F"][editor2.quickOpMode]);
    });
    menuToggle("btnHideSideBars", () => {
      editor2.hideSideBars = !editor2.hideSideBars;
      state.recPrefs.hideSideBars = editor2.hideSideBars;
      api.applySideBarVisibility?.();
    });
    menuToggle("btnSmooth", () => {
      editor2.smoothMove = !editor2.smoothMove;
      state.recPrefs.smoothMove = editor2.smoothMove;
    });
    menuToggle("btnPinchZoom", () => {
      editor2.pinchEnabled = !editor2.pinchEnabled;
      state.recPrefs.pinchEnabled = editor2.pinchEnabled;
    });
    menuToggle("btnSound", () => {
      editor2.soundEnabled = !editor2.soundEnabled;
      state.recPrefs.sound = editor2.soundEnabled;
    });
    menuToggle("btnFullMode", () => {
      editor2.fullMode = !editor2.fullMode;
      state.recPrefs.fullMode = editor2.fullMode;
    });
    menuToggle("btnAutoScroll", () => {
      editor2.autoEdgeScroll = !editor2.autoEdgeScroll;
      state.recPrefs.autoEdgeScroll = editor2.autoEdgeScroll;
    });
    menuToggle("btnNoteInfo", () => {
      editor2.noteInfoMode = !editor2.noteInfoMode;
      state.recPrefs.noteInfo = editor2.noteInfoMode;
      if (!editor2.noteInfoMode) closeNoteInfoPanel();
    });
    menuToggle("btnQuick", () => {
      editor2.quickSwitch = !editor2.quickSwitch;
      state.recPrefs.quickSwitch = editor2.quickSwitch;
    });
    menuToggle("btnLineHi", () => {
      editor2.highlightAllLines = !editor2.highlightAllLines;
      state.recPrefs.lineHi = editor2.highlightAllLines;
    });
    menuToggle("btnPlaceLines", () => {
      editor2.placeLinesAll = !editor2.placeLinesAll;
      state.recPrefs.placeLines = editor2.placeLinesAll;
    });
    menuToggle("btnGrid", () => {
      editor2.gridMode = (editor2.gridMode + 1) % 4;
      state.recPrefs.gridMode = editor2.gridMode;
    });
    menuToggle("btnHRotate", () => {
      editor2.hGridRotate = !editor2.hGridRotate;
      state.recPrefs.hRotate = editor2.hGridRotate;
    });
    menuToggle("btnDoubleHint", () => {
      editor2.editDoubleHint = !editor2.editDoubleHint;
      state.recPrefs.doubleHint = editor2.editDoubleHint;
    });
    menuToggle("btnReverse", () => {
      editor2.reverseEnabled = !editor2.reverseEnabled;
      state.recPrefs.reverse = editor2.reverseEnabled;
    });
    menuToggle("btnShowReverse", () => {
      editor2.markReverse = !editor2.markReverse;
      state.recPrefs.markReverse = editor2.markReverse;
    });
    menuToggle("btnGhostPlace", () => {
      editor2.ghostPlace = !editor2.ghostPlace;
      state.recPrefs.ghostPlace = editor2.ghostPlace;
    });
    menuToggle("btnGhostShow", () => {
      editor2.ghostShow = (editor2.ghostShow + 1) % 2;
      state.recPrefs.ghostShow = editor2.ghostShow;
    });
    menuToggle("btnGhostFrame", () => {
      editor2.ghostFrame = !editor2.ghostFrame;
      state.recPrefs.ghostFrame = editor2.ghostFrame;
    });
    menuToggle("btnOverlapFrame", () => {
      editor2.overlapFrame = !editor2.overlapFrame;
      state.recPrefs.overlapFrame = editor2.overlapFrame;
    });
    menuToggle("btnRealProcess", () => {
      editor2.realProcess = (editor2.realProcess + 1) % 3;
      state.recPrefs.realProcess = editor2.realProcess;
    });
    $("btnCalib").addEventListener("click", async () => {
      if (!editor2.notes.length) {
        toast("\u8FD8\u6CA1\u6709\u653E\u4EFB\u4F55\u97F3\u7B26");
        return;
      }
      const n = editor2.countCalibratable();
      if (!n) {
        toast("\u6CA1\u6709\u9700\u8981\u6821\u51C6\u7684\u97F3\u7B26");
        return;
      }
      const ok = await confirmDialog("\u81EA\u52A8\u6821\u51C6", `\u628A ${n} \u4E2A\u843D\u5728\u300C\u79BB\u7C97\u7EBF\u4E00\u683C\u300D\u4E0A\u7684\u97F3\u7B26\u5438\u9644\u5230\u7C97\u7EBF\uFF1F

\uFF08\u957F\u6761\u53EA\u632A\u5934\u90E8\u3001\u957F\u5EA6\u4E0D\u53D8\uFF1B\u53EF\u4EE5\u64A4\u9500\uFF09`, "\u6821\u51C6", "\u53D6\u6D88");
      if (ok) {
        const c = editor2.autoCalibrate();
        refreshInfo();
        toast(`\u5DF2\u6821\u51C6 ${c} \u4E2A\u97F3\u7B26\uFF08\u53EF\u64A4\u9500\uFF09`);
      }
    });
    $$(".ai-run").forEach((b) => b.addEventListener("click", () => {
      if (editor2.playMode) exitPlay();
      openOtherMenu(false);
      openAiPanel();
      const mode = +b.dataset.mode;
      sendAi(mode === 0 ? "\u5199\u8C31" : mode === 1 ? "\u4FEE\u590D\u9519\u4F4D\u97F3\u7B26" : "\u589E\u52A0\u5224\u5B9A\u7EBF\u52A8\u753B");
    }));
    const bindProp = (id, fn) => {
      const e = $(id);
      const run = () => {
        const v = parseFloat(e.value);
        if (Number.isFinite(v)) fn(v);
      };
      e.addEventListener("change", run);
      e.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          run();
          e.blur();
        }
      });
    };
    bindProp("editAngle", (v) => editor2.setActiveLineProp("rotate", v));
    bindProp("editAlpha", (v) => editor2.setActiveLineProp("alpha", v > 100 ? v / 255 : v / 100));
    bindProp("editLX", (v) => editor2.setActiveLineProp("moveX", v));
    bindProp("editLY", (v) => editor2.setActiveLineProp("moveY", v));
    bindProp("editLineSpeed", (v) => {
      if (v >= 0 && v <= 100) editor2.setActiveLineProp("speed", v);
    });
    bindProp("editLineScale", (v) => {
      if (v > 0) editor2.setActiveLineProp("scale", v);
    });
    bindProp("editLayer", (v) => {
      editor2.setLineZOrder(editor2.activeLineId, Math.round(v));
      refreshLineInputs();
    });
    bindProp("noiseX", (v) => editor2.setNoiseCornerX(v));
    bindProp("noiseY", (v) => editor2.setNoiseCornerY(v));
    $("btnLineText").addEventListener("click", () => {
      const l = editor2.activeLine;
      if (!l || lineKind(l) !== "Text") return;
      showDialog({ title: "\u6587\u5B57\u5185\u5BB9", input: { label: "\u6587\u5B57", value: l.lineText || "", placeholder: "\u8F93\u5165\u6587\u5B57" }, buttons: ["\u53D6\u6D88", "\u786E\u5B9A"] }).then((v) => {
        if (v === null) return;
        editor2.beginTx();
        l.lineText = String(v);
        invalidateLine(l);
        editor2.touch();
        editor2.endTx();
        refreshLineInputs();
        editor2.invalidate();
      });
    });
    $("btnNoiseKey").addEventListener("click", () => {
      editor2.addNoiseKeyframe();
      toast("\u5DF2\u5728\u5F53\u524D\u65F6\u95F4\u6253\u5173\u952E\u5E27");
    });
    $("btnNoiseClose").addEventListener("click", () => {
      editor2.stopNoiseEdit();
    });
    $("btnNoiseVisible").addEventListener("click", () => editor2.toggleNoiseVisible());
    $("btnNoiseWarning").addEventListener("click", () => editor2.toggleNoiseWarning());
    $("btnEnterFx").addEventListener("click", () => {
      const t = $("btnEnterFx").textContent;
      $("btnEnterFx").textContent = t === "\u65E0" ? "\u6E10\u663E" : t === "\u6E10\u663E" ? "\u6253\u5B57" : "\u65E0";
      writeTextFx();
    });
    $("btnExitFx").addEventListener("click", () => {
      const t = $("btnExitFx").textContent;
      $("btnExitFx").textContent = t === "\u65E0" ? "\u6E10\u9690" : t === "\u6E10\u9690" ? "\u6253\u5B57" : "\u65E0";
      writeTextFx();
    });
    $("editEnterMs").addEventListener("change", writeTextFx);
    $("editExitMs").addEventListener("change", writeTextFx);
    $("btnApplyAllText").addEventListener("click", () => {
      const l = editor2.activeTextLine?.();
      if (!l) return;
      const inFx = $("btnEnterFx").textContent === "\u6253\u5B57" ? 2 : $("btnEnterFx").textContent === "\u6E10\u663E" ? 1 : 0;
      const outFx = $("btnExitFx").textContent === "\u6253\u5B57" ? 2 : $("btnExitFx").textContent === "\u6E10\u9690" ? 1 : 0;
      const inMs = Math.max(0, Math.round((parseFloat($("editEnterMs").value) || 0.3) * 1e3));
      const outMs = Math.max(0, Math.round((parseFloat($("editExitMs").value) || 0.3) * 1e3));
      editor2.beginTx();
      for (const ln of editor2.lines) if (lineKind(ln) === "Text") {
        ln.textEnterFx = inFx;
        ln.textExitFx = outFx;
        ln.textEnterMs = inMs;
        ln.textExitMs = outMs;
        invalidateLine(ln);
      }
      editor2.touch();
      editor2.endTx();
    });
    {
      const lp = $("lineEditPanel");
      let sy = 0, down = false, sx = 0;
      lp.addEventListener("pointerdown", (e) => {
        if (e.target.closest("input,button")) return;
        down = true;
        sy = e.clientY;
        sx = e.clientX;
      });
      lp.addEventListener("pointerup", (e) => {
        if (!down) return;
        down = false;
        const dy = (e.clientY - sy) / (state.fit || 1), dx = Math.abs(e.clientX - sx) / (state.fit || 1);
        if (!editor2.activeTextLine?.()) return;
        if (dy > dp2(36) && dx < dp2(60)) showTextAnim(true);
        else if (dy < -dp2(36) && dx < dp2(60)) showTextAnim(false);
      });
    }
    $("edgeBarRight").addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      editor2.openLinePanel();
      renderSidePanel();
    });
    $("edgeBarLeft").addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      editor2.openClipPanel();
      renderClipPanel();
    });
    {
      const h = $("panelHeader");
      let sx = 0, down = false;
      h.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        down = true;
        sx = e.clientX;
        try {
          h.setPointerCapture(e.pointerId);
        } catch (_) {
        }
      });
      const up = (e) => {
        if (!down) return;
        down = false;
        const dx = (e.clientX - sx) / (state.fit || 1);
        const w = $("linePanel").offsetWidth || dp2(214);
        if (Math.abs(dx) >= w * 0.6) switchPanelTab(dx < 0 ? 1 : -1);
      };
      h.addEventListener("pointerup", up);
      h.addEventListener("pointercancel", () => {
        down = false;
      });
    }
    $("panelAddBtn").addEventListener("click", panelAddAction);
    bindPress($("panelAddBtn"), () => {
      if (editor2.panelTab <= 3) {
        addLayer();
        toast("\u5DF2\u65B0\u5EFA\u7A7A\u56FE\u5C42");
      } else {
        panelAddAction();
      }
    });
    $("panelList").addEventListener("wheel", (e) => {
      e.preventDefault();
      $("panelList").scrollTop += e.deltaY;
    }, { passive: false });
    $("aiScrim").addEventListener("click", closeAiPanel);
    $("btnAiSend").addEventListener("click", () => {
      const v = $("aiInput").value;
      $("aiInput").value = "";
      sendAi(v);
    });
    $("aiInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const v = $("aiInput").value;
        $("aiInput").value = "";
        sendAi(v);
      }
    });
    $("btnAiClear").addEventListener("click", async () => {
      if (await confirmDialog("\u6E05\u7A7A\u804A\u5929\u8BB0\u5F55", "\u6E05\u7A7A\u5168\u90E8 AI \u804A\u5929\u8BB0\u5F55\u4E0E\u672C\u5730\u8BB0\u5FC6\uFF08memory.md\uFF09\uFF1F", "\u6E05\u7A7A", "\u53D6\u6D88", true)) {
        R.aiHistory.length = 0;
        saveAiChat(R.aiHistory);
        clearAiMemory();
        renderAiMessages();
      }
    });
    $("btnAiUndo").addEventListener("click", () => {
      if (editor2.undo()) {
        refreshInfo();
        toast(`\u5DF2\u64A4\u9500\uFF08\u8FD8\u53EF\u64A4\u9500 ${editor2.undoDepth()} \u6B65\uFF09`);
      } else toast("\u6CA1\u6709\u53EF\u64A4\u9500\u7684\u64CD\u4F5C");
    });
    bindPress($("btnAiUndo"), () => {
      if (editor2.redo()) {
        refreshInfo();
        toast("\u5DF2\u91CD\u505A");
      }
    });
    $("pauseContinue").addEventListener("click", resumeAfterPause);
    $("pauseRestart").addEventListener("click", restartPlay);
    $("pauseExit").addEventListener("click", () => {
      hidePauseMenu();
      finishAndShowEnding();
    });
    $("endingRetry").addEventListener("click", () => {
      closeEnding();
      const wasManual = R.endingWasManual || R.roundManualPlay || editor2.manualPlay;
      if (!editor2.playMode) enterPlay(wasManual);
      setTimeout(restartPlay, 30);
    });
    $("endingProceed").addEventListener("click", () => {
      closeEnding();
      const rec = state.rec;
      if (rec && rec.fromPlayPage) {
        exitRecord("play");
      } else if (editor2.playMode) exitPlay();
    });
    $$(".ni-chips").forEach((grp) => {
      const group = grp.dataset.group;
      grp.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        const v = +b.dataset.v;
        if (group === "type") {
          const oneCell = Math.round(6e4 / (editor2.meta.bpm || 120) / Math.max(1, editor2.meta.hLines || 4));
          editor2.applyNoteInfo((n) => {
            if (n.type === v) return n;
            if (v === 2) return { ...n, type: 2, endMs: n.endMs > n.startMs ? Math.max(n.endMs, n.startMs + oneCell) : n.startMs + oneCell * 2, pass: 4 };
            return { ...n, type: v, pass: passOfType(v), endMs: n.startMs };
          });
          refreshInfo();
        } else if (group === "above") {
          editor2.applyNoteInfo((n) => ({ ...n, above: v === 1 }));
        } else if (group === "fake") {
          editor2.applyNoteInfo((n) => ({ ...n, fake: v === 1 }));
        } else if (group === "delta") {
          R.noteInfoDelta = v === 1;
        }
        const sel = editor2.selectedNotes();
        if (sel.length) populateNoteInfo(sel);
        else closeNoteInfoPanel();
      });
    });
    $("niSound").addEventListener("click", () => {
      R.noteInfoSound = R.noteInfoSound === "" ? "tap.mp3" : R.noteInfoSound === "tap.mp3" ? "drag.mp3" : R.noteInfoSound === "drag.mp3" ? "flick.mp3" : "";
      $("niSound").textContent = R.noteInfoSound === "" ? "\u9ED8\u8BA4\u97F3\u6548" : R.noteInfoSound;
      editor2.applyNoteInfo((n) => ({ ...n, hitsound: R.noteInfoSound }));
      refreshInfo();
    });
    $("niApply").addEventListener("click", applyNoteInfoPanel);
    $("niDelete").addEventListener("click", () => {
      const n = editor2.deleteSelectionByPanel();
      closeNoteInfoPanel();
      if (n > 0) toast(`\u5220\u9664 ${n} \u4E2A\u97F3\u7B26`);
      refreshInfo();
    });
    $("niMirror").addEventListener("click", () => {
      const n = editor2.mirrorSelection();
      if (n > 0) toast(`\u955C\u50CF ${n} \u4E2A\u97F3\u7B26`);
      else toast("\u4F4D\u7F6E\u6CA1\u53D8");
      const sel = editor2.selectedNotes();
      if (sel.length) populateNoteInfo(sel);
    });
    $("niClose").addEventListener("click", closeNoteInfoPanel);
    let slashHeld = false, slashUsed = false, quickWinKey = "";
    function kbTyping() {
      const a = document.activeElement;
      return a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable);
    }
    function navScope() {
      if (state.view !== "record" || !state.rec) return { scope: "", root: null };
      if (editor2.panelOpen) return { scope: "line", root: $("linePanel") };
      if (editor2.clipOpen) return { scope: "clip", root: $("clipPanel") };
      if (R.menuOpen) return { scope: "menu", root: $("menuPanel") };
      if (!$("noteInfoPanel").classList.contains("hidden")) return { scope: "note", root: $("noteInfoPanel") };
      if (R.aiOpen) return { scope: "ai", root: $("aiPanel") };
      if (winIsOpen("player")) return { scope: "player", root: $("playerWindow") };
      return { scope: "", root: null };
    }
    function winIsOpen(kind) {
      if (kind === "clip") return editor2.clipOpen;
      if (kind === "line") return editor2.panelOpen;
      if (kind === "other") return R.menuOpen;
      if (kind === "player") {
        const pw = $("playerWindow");
        return !!(pw && !pw.classList.contains("hidden"));
      }
      return false;
    }
    function openWin(kind) {
      if (kind === "clip") {
        if (!editor2.clipOpen) editor2.openClipPanel();
        return true;
      }
      if (kind === "line") {
        if (!editor2.panelOpen) {
          editor2.openLinePanel();
          renderSidePanel();
        }
        return true;
      }
      if (kind === "other") {
        if (!R.menuOpen) toggleOtherMenu();
        return true;
      }
      if (kind === "player") {
        if (api.togglePlayerWindow) {
          api.togglePlayerWindow(true);
          R.playerOpen = true;
          return true;
        }
        return false;
      }
      return false;
    }
    function closeWin(kind) {
      if (kind === "clip") {
        if (editor2.clipOpen) editor2.closeClipPanel();
        return;
      }
      if (kind === "line") {
        if (editor2.panelOpen) editor2.closeLinePanel(true);
        return;
      }
      if (kind === "other") {
        if (R.menuOpen) closeOtherMenu();
        return;
      }
      if (kind === "player") {
        api.togglePlayerWindow?.(false);
        R.playerOpen = false;
      }
    }
    function toggleWin(kind) {
      if (winIsOpen(kind)) closeWin(kind);
      else openWin(kind);
    }
    function winKindOf(e) {
      if (e.code === "Tab") return "player";
      if (e.code === "ShiftLeft") return "clip";
      if (e.code === "AltLeft") return "line";
      if (e.code === "AltRight") return "other";
      return "";
    }
    function kbLayeredBack() {
      nav.clear();
      if (R.menuOpen) {
        closeOtherMenu();
        return true;
      }
      if (winIsOpen("player")) {
        api.togglePlayerWindow?.(false);
        R.playerOpen = false;
        return true;
      }
      if (R.aiOpen) {
        closeAiPanel();
        return true;
      }
      if (editor2.panelOpen) {
        editor2.closeLinePanel(true);
        return true;
      }
      if (editor2.clipOpen) {
        editor2.closeClipPanel();
        return true;
      }
      if (editor2.noiseCreatePending || editor2.noiseEditActive) {
        editor2.stopNoiseEdit();
        return true;
      }
      if (editor2.lineEditActive) {
        editor2.closeLineEdit();
        return true;
      }
      if (!$("noteInfoPanel").classList.contains("hidden")) {
        closeNoteInfoPanel();
        return true;
      }
      if (R.pauseOpen) {
        hidePauseMenu();
        return true;
      }
      return false;
    }
    window.addEventListener("keydown", (e) => {
      if (state.view !== "record" || !state.rec) return;
      const mode = state.recPrefs.quickOp | 0;
      if (!mode) return;
      if (kbTyping()) {
        if (e.key === "Escape") {
          try {
            document.activeElement.blur();
          } catch (_) {
          }
        }
        return;
      }
      const k = e.key;
      if (R.endingOpen) {
        if (k === "Escape") {
          e.preventDefault();
          closeEnding();
          const wasManual = R.endingWasManual || editor2.manualPlay;
          if (!editor2.playMode) enterPlay(wasManual);
          setTimeout(restartPlay, 30);
        } else if (k === "Enter") {
          e.preventDefault();
          closeEnding();
          const rec = state.rec;
          if (rec && rec.fromPlayPage) exitRecord("play");
          else if (editor2.playMode) exitPlay();
        }
        return;
      }
      if (k === "Escape") {
        if (kbLayeredBack()) e.preventDefault();
        return;
      }
      const sc = navScope();
      nav.setScope(sc.root, sc.scope);
      if (sc.scope) {
        const dir = k === "ArrowUp" ? -1 : k === "ArrowDown" ? 1 : k === "ArrowLeft" ? -2 : k === "ArrowRight" ? 2 : 0;
        if (dir) {
          e.preventDefault();
          nav.move(dir);
          return;
        }
        if (k === "Enter") {
          e.preventDefault();
          if (!e.repeat) {
            const cur = nav.current();
            if (cur && (cur.tagName === "INPUT" || cur.tagName === "TEXTAREA")) cur.blur();
            else nav.act("click");
          }
          return;
        }
        if (k === "/") {
          e.preventDefault();
          if (!e.repeat) {
            slashHeld = true;
            slashUsed = false;
          }
          return;
        }
        if (k === "," || k === "<") {
          e.preventDefault();
          if (!e.repeat) {
            if (slashHeld) slashUsed = true;
            nav.act(slashHeld ? "swipeLeft2" : "swipeLeft");
          }
          return;
        }
        if (k === "." || k === ">") {
          e.preventDefault();
          if (!e.repeat) {
            if (slashHeld) slashUsed = true;
            nav.act(slashHeld ? "swipeRight2" : "swipeRight");
          }
          return;
        }
      }
      const wk = winKindOf(e);
      if (wk) {
        if (e.code !== "ShiftLeft") e.preventDefault();
        if (!e.repeat) {
          if (mode === 2) {
            if (quickWinKey !== wk) {
              quickWinKey = wk;
              openWin(wk);
            }
          } else toggleWin(wk);
        }
        return;
      }
      if (k === " ") {
        e.preventDefault();
        if (!e.repeat) $("btnPause").click();
        return;
      }
      if (k === "w" || k === "W") {
        e.preventDefault();
        setScale(editor2.timelineScale + 0.1, true);
        return;
      }
      if (k === "s" || k === "S") {
        e.preventDefault();
        setScale(editor2.timelineScale - 0.1, true);
        return;
      }
      if (k === "q" || k === "Q") {
        e.preventDefault();
        const d = editor2.durationMs();
        const cur = editor2.editSeekTargetMs ?? editor2.getNow();
        editor2.seekTo(clamp(Math.round(cur + editor2.cellMs()), 0, d > 0 ? d - 1 : 6e5));
        return;
      }
      if (k === "a" || k === "A" || k === "e" || k === "E") {
        e.preventDefault();
        const d = editor2.durationMs();
        const cur = editor2.editSeekTargetMs ?? editor2.getNow();
        editor2.seekTo(clamp(Math.round(cur - editor2.cellMs()), 0, d > 0 ? d - 1 : 6e5));
        return;
      }
      if (!sc.scope && k === "ArrowUp") {
        e.preventDefault();
        setScale(editor2.timelineScale + 0.1, true);
        return;
      }
      if (!sc.scope && k === "ArrowDown") {
        e.preventDefault();
        setScale(editor2.timelineScale - 0.1, true);
        return;
      }
      if (!sc.scope && k === "ArrowLeft") {
        e.preventDefault();
        const d = editor2.durationMs();
        editor2.seekTo(clamp(Math.round(editor2.getNow() - 1e3), 0, d > 0 ? d - 1 : 6e5));
        return;
      }
      if (!sc.scope && k === "ArrowRight") {
        e.preventDefault();
        const d = editor2.durationMs();
        editor2.seekTo(clamp(Math.round(editor2.getNow() + 1e3), 0, d > 0 ? d - 1 : 6e5));
        return;
      }
      if (e.code === "ShiftRight") {
        e.preventDefault();
        if (!e.repeat) $("btnRestart").click();
        return;
      }
      if (k === "1" || k === "2" || k === "3" || k === "4") {
        e.preventDefault();
        if (!e.repeat) $("btnPass" + k).click();
        return;
      }
      if (k === "Enter" || e.code === "NumpadEnter") {
        e.preventDefault();
        if (!e.repeat) $("btnPlayManual").click();
        return;
      }
      if (e.ctrlKey && !e.repeat && (k === "c" || k === "C")) {
        e.preventDefault();
        editor2.copySelection(false);
        refreshInfo();
        return;
      }
      if (e.ctrlKey && !e.repeat && (k === "x" || k === "X")) {
        e.preventDefault();
        editor2.copySelection(true);
        refreshInfo();
        return;
      }
      if (e.ctrlKey && !e.repeat && (k === "v" || k === "V")) {
        e.preventDefault();
        editor2.pasteClipboard();
        refreshInfo();
        return;
      }
      if (e.ctrlKey && !e.repeat && (k === "z" || k === "Z")) {
        e.preventDefault();
        $("btnUndo").click();
        return;
      }
      if (k === "z" || k === "Z") {
        e.preventDefault();
        $("btnUndo").click();
        return;
      }
      if (k === "y" || k === "Y") {
        e.preventDefault();
        $("btnRedo").click();
        return;
      }
    });
    window.addEventListener("keyup", (e) => {
      if (state.view !== "record" || !state.rec) return;
      const mode = state.recPrefs.quickOp | 0;
      if (!mode) return;
      if (e.key === "/") {
        const held = slashHeld;
        slashHeld = false;
        if (held && !slashUsed && nav.root) nav.act("long");
        slashUsed = false;
        return;
      }
      const wk = winKindOf(e);
      if (wk && mode === 2 && quickWinKey === wk) {
        quickWinKey = "";
        closeWin(wk);
      }
    });
    (function fpsLoop() {
      let last = performance.now(), frames = 0;
      const step = (t) => {
        frames++;
        if (t - last >= 1e3) {
          R.fpsEstimate = Math.round(frames * 1e3 / (t - last));
          frames = 0;
          last = t;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    })();
    function applyCoopChart2(env, src = "") {
      if (!env || !env.d) return;
      if (src && Coop.myCid && src === Coop.myCid) return;
      editor2.loadProject({ ...editor2.meta, ...env.m || {} }, env.d, R.recAssets || {});
      refreshInfo();
      refreshLineInputs();
      renderSidePanel();
      renderClipPanel();
      updateBars();
      refreshMenuButtons();
      $("btnPause").textContent = editor2.playMode ? "\u6682\u505C" : "\u7EE7\u7EED";
    }
    function coopStart(delay = 0) {
      const run = () => {
        if (!Coop.isInRoom()) return;
        closeOtherMenu();
        closeAiPanel();
        closeNoteInfoPanel();
        const me = Coop.me();
        const manual = !!(me && me.color === 2);
        if (R.endingOpen) closeEnding();
        if (editor2.playMode) exitPlay();
        if ((!audio2.buffer || !(audio2.durationMs > 0)) && (R.coopWaitAudio || 0) < 20) {
          R.coopWaitAudio = (R.coopWaitAudio || 0) + 1;
          R.coopStartTimer = setTimeout(run, 150);
          return;
        }
        R.coopWaitAudio = 0;
        enterPlay(manual);
      };
      if (R.coopStartTimer) clearTimeout(R.coopStartTimer);
      R.coopWaitAudio = 0;
      const ms = Math.max(0, Math.round((+delay || 0) * 1e3));
      if (ms <= 0) run();
      else R.coopStartTimer = setTimeout(run, ms);
    }
    function coopStop() {
      if (R.coopStartTimer) {
        clearTimeout(R.coopStartTimer);
        R.coopStartTimer = null;
      }
      if (R.endingOpen) closeEnding();
      if (editor2.playMode) exitPlay();
    }
    function coopPause() {
      if (editor2.playMode && !R.pauseOpen) showPauseMenu();
    }
    function coopResume() {
      if (editor2.playMode && R.pauseOpen) resumeAfterPause();
    }
    return {
      callbacks,
      openRecord,
      aiSendHome,
      aiSend: sendAi,
      exportPez,
      sendAi,
      enterPlay,
      exitPlay,
      saveDraft,
      refreshInfo,
      focusNav: nav,
      navScope,
      panelOps: { mergeLayer, repositionLayer, reorderEntry, layerOrderList },
      applyCoopChart: applyCoopChart2,
      coopStart,
      coopStop,
      coopPause,
      coopResume
    };
  }

  // js/pixel.js
  var TOOL_BRUSH = 0;
  var TOOL_ERASER = 1;
  var TOOL_BUCKET = 2;
  var TOOL_PICKER = 3;
  var TOOL_SELECT = 4;
  var SHAPE_FREE = 0;
  var SHAPE_LINE = 1;
  var SHAPE_SQUARE = 2;
  var SHAPE_RECT = 3;
  var SHAPE_CIRCLE = 4;
  var SHAPE_ELLIPSE = 5;
  var SHAPE_TRI_EQ = 6;
  var SHAPE_TRI = 7;
  var MAX_UNDO_BIG = 8;
  var MAX_UNDO_SMALL = 24;
  var PIXEL_TEX_LABELS = {
    click: "\u84DD\u952E",
    hold: "\u957F\u6761",
    flick: "\u7EA2\u952E",
    drag: "\u9EC4\u952E",
    click_mh: "\u84DD\u952E\u53CC\u62BC",
    hold_mh: "\u957F\u6761\u53CC\u62BC",
    flick_mh: "\u7EA2\u952E\u53CC\u62BC",
    drag_mh: "\u9EC4\u952E\u53CC\u62BC",
    hit_fx: "\u6253\u51FB\u7279\u6548"
  };
  var MIME = "image/png";
  function el2(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== void 0) e.textContent = text;
    return e;
  }
  function clamp2(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function hsv2rgb(h, s, v) {
    h = (h % 360 + 360) % 360;
    const c = v * s, x = c * (1 - Math.abs(h / 60 % 2 - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  function rgb2hsv(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = 60 * ((g - b) / d % 6);
      else if (mx === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    return [h, mx ? d / mx : 0, mx];
  }
  var hex2 = (n) => n.toString(16).padStart(2, "0");
  function rgbHex(r, g, b) {
    return "#" + hex2(r) + hex2(g) + hex2(b);
  }
  var PixelBoard = class {
    /** opts: { file, label, width, height, dataUrl, blob, maxSide, onSave } */
    constructor(opts = {}) {
      this.opts = opts;
      this.file = opts.file || "click";
      this.label = opts.label || PIXEL_TEX_LABELS[this.file] || this.file;
      this.W = Math.max(1, Math.round(opts.width || 64));
      this.H = Math.max(1, Math.round(opts.height || 64));
      this.layers = [];
      this.active = 0;
      this.undoStack = [];
      this.redoStack = [];
      this.maxUndo = this.W * this.H > 3e5 ? MAX_UNDO_BIG : MAX_UNDO_SMALL;
      this.tool = TOOL_BRUSH;
      this.shape = SHAPE_FREE;
      this.brushSize = 8;
      this.alphaPercent = 100;
      this.h = 0;
      this.s = 1;
      this.v = 1;
      this.recent = [];
      this.sel = null;
      this.clip = null;
      this.floating = null;
      this.zoom = 1;
      this.vx = 0;
      this.vy = 0;
      this.showGrid = true;
      this.stroke = null;
      this.shapePreview = null;
      this.cursor = null;
      this.ptrs = /* @__PURE__ */ new Map();
      this.pinch = null;
      this.spaceDown = false;
      this._pan = null;
      this._buildDom();
      this._bind();
    }
    // ---------------------------------------------------------------- DOM
    _buildDom() {
      const ov = el2("div", "pb-overlay");
      this.overlay = ov;
      const top = el2("div", "pb-top");
      this.titleEl = el2("div", "pb-title", `\u50CF\u7D20\u753B\u677F \xB7 ${this.label}\uFF08${this.file}\uFF09`);
      this.dimEl = el2("div", "pb-dim", `${this.W}\xD7${this.H}`);
      const mkBtn = (text, cls, fn) => {
        const b = el2("button", "pb-btn" + (cls ? " " + cls : ""), text);
        b.addEventListener("click", fn);
        return b;
      };
      this.undoBtn = mkBtn("\u64A4\u9500", "", () => this.undo());
      this.redoBtn = mkBtn("\u91CD\u505A", "", () => this.redo());
      const fitBtn = mkBtn("\u91CD\u7F6E\u89C6\u56FE", "", () => {
        this.fitView();
        this.render();
      });
      this.zoomEl = el2("span", "pb-zoom", "100%");
      const saveBtn = mkBtn("\u4FDD\u5B58\u5230\u8D44\u6E90\u5305", "primary", () => this._save());
      const cancelBtn = mkBtn("\u53D6\u6D88", "", () => this.close(null));
      top.append(this.titleEl, this.dimEl, this.undoBtn, this.redoBtn, fitBtn, this.zoomEl, el2("div", "pb-spacer"), saveBtn, cancelBtn);
      const main = el2("div", "pb-main");
      const left = el2("div", "pb-left");
      left.appendChild(el2("div", "pb-sec", "\u5DE5\u5177"));
      const toolRow = el2("div", "pb-grid2");
      const tools = [["\u753B\u7B14", TOOL_BRUSH], ["\u6A61\u76AE", TOOL_ERASER], ["\u6CB9\u6F06\u6876", TOOL_BUCKET], ["\u5438\u8272", TOOL_PICKER], ["\u6846\u9009", TOOL_SELECT]];
      this.toolBtns = /* @__PURE__ */ new Map();
      for (const [name, id] of tools) {
        const b = el2("button", "pb-tool", name);
        b.dataset.tool = String(id);
        b.addEventListener("click", () => {
          this.tool = id;
          if (id === TOOL_SELECT) this.shape = SHAPE_FREE;
          this._syncUi();
        });
        this.toolBtns.set(id, b);
        toolRow.appendChild(b);
      }
      left.appendChild(toolRow);
      left.appendChild(el2("div", "pb-sec", "\u5F62\u72B6"));
      const shapeRow = el2("div", "pb-grid2");
      const shapes = [["\u81EA\u7531", SHAPE_FREE], ["\u76F4\u7EBF", SHAPE_LINE], ["\u6B63\u65B9\u5F62", SHAPE_SQUARE], ["\u957F\u65B9\u5F62", SHAPE_RECT], ["\u5706\u5F62", SHAPE_CIRCLE], ["\u692D\u5706\u5F62", SHAPE_ELLIPSE], ["\u6B63\u4E09\u89D2\u5F62", SHAPE_TRI_EQ], ["\u4E09\u89D2\u5F62", SHAPE_TRI]];
      this.shapeBtns = /* @__PURE__ */ new Map();
      for (const [name, id] of shapes) {
        const b = el2("button", "pb-tool", name);
        b.dataset.shape = String(id);
        b.addEventListener("click", () => {
          this.shape = id;
          if (id !== SHAPE_FREE && this.tool !== TOOL_BRUSH && this.tool !== TOOL_ERASER) this.tool = TOOL_BRUSH;
          if (id === SHAPE_FREE && this.tool === TOOL_SELECT) {
          }
          this._syncUi();
        });
        this.shapeBtns.set(id, b);
        shapeRow.appendChild(b);
      }
      left.appendChild(shapeRow);
      left.appendChild(el2("div", "pb-sec", "\u753B\u7B14\u5927\u5C0F"));
      this.sizeInput = el2("input", "pb-num");
      this.sizeInput.type = "number";
      this.sizeInput.min = "1";
      this.sizeInput.max = "128";
      this.sizeInput.value = String(this.brushSize);
      this.sizeInput.addEventListener("change", () => {
        this.brushSize = clamp2(Math.round(+this.sizeInput.value) || 8, 1, 128);
        this.sizeInput.value = String(this.brushSize);
      });
      left.appendChild(this.sizeInput);
      left.appendChild(el2("div", "pb-sec", "\u900F\u660E\u5EA6 %"));
      this.alphaInput = el2("input", "pb-range");
      this.alphaInput.type = "range";
      this.alphaInput.min = "0";
      this.alphaInput.max = "100";
      this.alphaInput.value = "100";
      this.alphaInput.addEventListener("input", () => {
        this.alphaPercent = +this.alphaInput.value;
        this._syncColorUi();
        this.render();
      });
      left.appendChild(this.alphaInput);
      left.appendChild(el2("div", "pb-sec", "\u9009\u533A"));
      const selRow = el2("div", "pb-grid2");
      const mkSel = (t, fn) => {
        const b = el2("button", "pb-tool", t);
        b.addEventListener("click", fn);
        selRow.appendChild(b);
        return b;
      };
      mkSel("\u590D\u5236", () => this.copySelection(false));
      mkSel("\u526A\u5207", () => this.copySelection(true));
      mkSel("\u7C98\u8D34", () => this.pasteClipboard());
      mkSel("\u5220\u9664", () => this.deleteSelection());
      mkSel("\u53D6\u6D88\u9009\u533A", () => {
        this.sel = null;
        this.render();
      });
      mkSel("\u653E\u5927 \xD72", () => this.scaleSelection(2));
      mkSel("\u7F29\u5C0F \xF72", () => this.scaleSelection(0.5));
      mkSel("\u9009\u4E2D\u5168\u90E8", () => {
        this.sel = { x: 0, y: 0, w: this.W, h: this.H };
        this.render();
      });
      left.appendChild(selRow);
      const center = el2("div", "pb-center");
      this.canvas = el2("canvas", "pb-canvas");
      center.appendChild(this.canvas);
      const right = el2("div", "pb-right");
      right.appendChild(el2("div", "pb-sec", "\u989C\u8272"));
      const colorWrap = el2("div", "pb-color");
      this.svCanvas = el2("canvas", "pb-sv");
      this.svCanvas.width = 150;
      this.svCanvas.height = 120;
      this.svCanvas.style.width = "150px";
      this.svCanvas.style.height = "120px";
      this.hueCanvas = el2("canvas", "pb-hue");
      this.hueCanvas.width = 18;
      this.hueCanvas.height = 120;
      this.hueCanvas.style.width = "18px";
      this.hueCanvas.style.height = "120px";
      colorWrap.append(this.svCanvas, this.hueCanvas);
      right.appendChild(colorWrap);
      const rgbRow = el2("div", "pb-row");
      this.swatch = el2("div", "pb-swatch");
      const mkNumIn = (ph, max) => {
        const i = el2("input", "pb-num sm");
        i.type = "number";
        i.min = "0";
        i.max = String(max);
        i.placeholder = ph;
        return i;
      };
      this.rIn = mkNumIn("R", 255);
      this.gIn = mkNumIn("G", 255);
      this.bIn = mkNumIn("B", 255);
      rgbRow.append(this.swatch, this.rIn, this.gIn, this.bIn);
      right.appendChild(rgbRow);
      const hexRow = el2("div", "pb-row");
      this.hexIn = el2("input", "pb-hex");
      this.hexIn.placeholder = "#FFFFFF";
      hexRow.append(this.hexIn);
      right.appendChild(hexRow);
      const applyRgb = () => {
        const r = clamp2(Math.round(+this.rIn.value) || 0, 0, 255), g = clamp2(Math.round(+this.gIn.value) || 0, 0, 255), b = clamp2(Math.round(+this.bIn.value) || 0, 0, 255);
        const [h, s, v] = rgb2hsv(r, g, b);
        this.h = h;
        this.s = v ? s : this.s;
        this.v = v;
        this._syncColorUi();
        this.render();
      };
      this.rIn.addEventListener("change", applyRgb);
      this.gIn.addEventListener("change", applyRgb);
      this.bIn.addEventListener("change", applyRgb);
      this.hexIn.addEventListener("change", () => {
        const m = /^#?([0-9a-f]{6})$/i.exec(this.hexIn.value.trim());
        if (!m) {
          this._syncColorUi();
          return;
        }
        const n = parseInt(m[1], 16);
        this.rIn.value = n >> 16 & 255;
        this.gIn.value = n >> 8 & 255;
        this.bIn.value = n & 255;
        applyRgb();
      });
      right.appendChild(el2("div", "pb-sec", "\u6700\u8FD1\u989C\u8272"));
      this.recentRow = el2("div", "pb-recent");
      right.appendChild(this.recentRow);
      right.appendChild(el2("div", "pb-sec", "\u56FE\u5C42\uFF08\u5E95 \u2192 \u9876\uFF09"));
      this.layerList = el2("div", "pb-layers");
      right.appendChild(this.layerList);
      const lrow = el2("div", "pb-grid3");
      const mkL = (t, fn) => {
        const b = el2("button", "pb-tool", t);
        b.addEventListener("click", fn);
        lrow.appendChild(b);
        return b;
      };
      mkL("\u65B0\u5EFA", () => this.addLayer());
      mkL("\u590D\u5236", () => this.duplicateLayer());
      mkL("\u5220\u9664", () => this.removeLayer());
      mkL("\u4E0A\u79FB", () => this.moveLayer(1));
      mkL("\u4E0B\u79FB", () => this.moveLayer(-1));
      right.appendChild(lrow);
      const opRow = el2("div", "pb-row");
      opRow.append(el2("span", "pb-lbl", "\u56FE\u5C42\u900F\u660E\u5EA6"));
      this.layerOpacity = el2("input", "pb-range flex");
      this.layerOpacity.type = "range";
      this.layerOpacity.min = "0";
      this.layerOpacity.max = "100";
      this.layerOpacity.value = "100";
      this.layerOpacity.addEventListener("input", () => {
        const l = this.layers[this.active];
        if (l) {
          l.opacity = +this.layerOpacity.value / 100;
          this.render();
        }
      });
      this.layerOpacity.addEventListener("change", () => {
        this._commitLayerOpacity();
      });
      opRow.appendChild(this.layerOpacity);
      right.appendChild(opRow);
      main.append(left, center, right);
      ov.append(top, main);
      document.body.appendChild(ov);
      this._syncUi();
    }
    // ---------------------------------------------------------------- 初始化图层
    async init() {
      let base = null;
      try {
        const url = this.opts.dataUrl || (this.opts.blob ? URL.createObjectURL(this.opts.blob) : "");
        if (url) {
          const img = new Image();
          img.src = url;
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = () => rej(new Error("load"));
          });
          if (this.opts.blob) setTimeout(() => URL.revokeObjectURL(url), 1e3);
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            const maxSide = this.opts.maxSide || 0;
            this.W = img.naturalWidth;
            this.H = img.naturalHeight;
            if (maxSide && Math.max(this.W, this.H) > maxSide) {
              const k = maxSide / Math.max(this.W, this.H);
              this.W = Math.round(this.W * k);
              this.H = Math.round(this.H * k);
            }
            const c = document.createElement("canvas");
            c.width = this.W;
            c.height = this.H;
            c.getContext("2d").drawImage(img, 0, 0, this.W, this.H);
            base = c;
          }
        }
      } catch (_) {
        base = null;
      }
      this.dimEl.textContent = `${this.W}\xD7${this.H}`;
      this.maxUndo = this.W * this.H > 3e5 ? MAX_UNDO_BIG : MAX_UNDO_SMALL;
      const layer = this._mkLayer("\u56FE\u5C42 1");
      if (base) layer.ctx.drawImage(base, 0, 0);
      this.layers = [layer];
      this.active = 0;
      this._refreshLayers();
      this._syncColorUi();
      this._resizeCanvas();
      this.fitView();
      this.render();
    }
    _mkLayer(name) {
      const c = document.createElement("canvas");
      c.width = this.W;
      c.height = this.H;
      return { name, canvas: c, ctx: c.getContext("2d", { willReadFrequently: true }), visible: true, opacity: 1 };
    }
    get activeLayer() {
      return this.layers[clamp2(this.active, 0, this.layers.length - 1)];
    }
    // ---------------------------------------------------------------- 历史
    _snapshot() {
      return {
        active: this.active,
        layers: this.layers.map((l) => ({ name: l.name, visible: l.visible, opacity: l.opacity, img: l.ctx.getImageData(0, 0, this.W, this.H) }))
      };
    }
    _restore(s) {
      this.layers = s.layers.map((d) => {
        const l = this._mkLayer(d.name);
        l.visible = d.visible;
        l.opacity = d.opacity;
        l.ctx.putImageData(d.img, 0, 0);
        return l;
      });
      this.active = clamp2(s.active, 0, this.layers.length - 1);
    }
    _pushUndo() {
      this.undoStack.push(this._snapshot());
      while (this.undoStack.length > this.maxUndo) this.undoStack.shift();
      this.redoStack.length = 0;
      this._syncUi();
    }
    undo() {
      if (!this.undoStack.length) return;
      this.redoStack.push(this._snapshot());
      this._restore(this.undoStack.pop());
      this.sel = null;
      this.floating = null;
      this._refreshLayers();
      this.render();
    }
    redo() {
      if (!this.redoStack.length) return;
      this.undoStack.push(this._snapshot());
      this._restore(this.redoStack.pop());
      this.sel = null;
      this.floating = null;
      this._refreshLayers();
      this.render();
    }
    // ---------------------------------------------------------------- 颜色
    _rgb() {
      return hsv2rgb(this.h, this.s, this.v);
    }
    _css(alphaPct = this.alphaPercent) {
      const [r, g, b] = this._rgb();
      return `rgba(${r},${g},${b},${(clamp2(alphaPct, 0, 100) / 100).toFixed(3)})`;
    }
    _syncColorUi() {
      const [r, g, b] = this._rgb();
      if (this.rIn) {
        this.rIn.value = String(r);
        this.gIn.value = String(g);
        this.bIn.value = String(b);
      }
      if (this.hexIn) this.hexIn.value = rgbHex(r, g, b).toUpperCase();
      if (this.swatch) this.swatch.style.background = this._css(this.alphaPercent);
      if (this.recentRow) {
        this.recentRow.innerHTML = "";
        for (const hex of this.recent) {
          const d = el2("div", "pb-recent-dot");
          d.style.background = hex;
          d.title = hex;
          d.addEventListener("click", () => {
            const m = /^#?([0-9a-f]{6})$/i.exec(hex);
            if (!m) return;
            const n = parseInt(m[1], 16);
            const [h, s, v] = rgb2hsv(n >> 16 & 255, n >> 8 & 255, n & 255);
            this.h = h;
            this.s = v ? s : this.s;
            this.v = v;
            this._syncColorUi();
            this.render();
          });
          this.recentRow.appendChild(d);
        }
      }
      this._drawHue();
      this._drawSv();
    }
    _drawHue() {
      const c = this.hueCanvas, x = c.getContext("2d");
      const g = x.createLinearGradient(0, 0, 0, c.height);
      for (let i = 0; i <= 6; i++) {
        const [r, gg, b] = hsv2rgb(i * 60, 1, 1);
        g.addColorStop(i / 6, `rgb(${r},${gg},${b})`);
      }
      x.fillStyle = g;
      x.fillRect(0, 0, c.width, c.height);
      const y = this.h / 360 * c.height;
      x.strokeStyle = "#fff";
      x.lineWidth = 2;
      x.strokeRect(1, clamp2(y - 2, 1, c.height - 4), c.width - 2, 4);
    }
    _drawSv() {
      const c = this.svCanvas, x = c.getContext("2d");
      const w = c.width, h = c.height;
      const [r, g, b] = hsv2rgb(this.h, 1, 1);
      x.fillStyle = `rgb(${r},${g},${b})`;
      x.fillRect(0, 0, w, h);
      let gr = x.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, w, h);
      gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "rgba(0,0,0,0)");
      gr.addColorStop(1, "rgba(0,0,0,1)");
      x.fillStyle = gr;
      x.fillRect(0, 0, w, h);
      const cx = this.s * (w - 1), cy = (1 - this.v) * (h - 1);
      x.strokeStyle = "#000";
      x.lineWidth = 2;
      x.beginPath();
      x.arc(cx, cy, 5, 0, Math.PI * 2);
      x.stroke();
      x.strokeStyle = "#fff";
      x.lineWidth = 1;
      x.beginPath();
      x.arc(cx, cy, 6, 0, Math.PI * 2);
      x.stroke();
    }
    _pushRecent(hex) {
      this.recent = [hex, ...this.recent.filter((c) => c !== hex)].slice(0, 8);
      this._syncColorUi();
    }
    // ---------------------------------------------------------------- 视图
    _resizeCanvas() {
      const dpr = window.devicePixelRatio || 1;
      const cw = Math.max(50, this.canvas.clientWidth), ch = Math.max(50, this.canvas.clientHeight);
      if (this.canvas.width !== Math.round(cw * dpr) || this.canvas.height !== Math.round(ch * dpr)) {
        this.canvas.width = Math.round(cw * dpr);
        this.canvas.height = Math.round(ch * dpr);
      }
      this._cssW = cw;
      this._cssH = ch;
      this._dpr = dpr;
    }
    fitView() {
      this._resizeCanvas();
      const cw = this._cssW, ch = this._cssH;
      const z = Math.min(cw / this.W, ch / this.H) * 0.9;
      this.zoom = clamp2(z, 0.05, 64);
      this.vx = (cw - this.W * this.zoom) / 2;
      this.vy = (ch - this.H * this.zoom) / 2;
      this._syncZoomLabel();
    }
    _syncZoomLabel() {
      if (this.zoomEl) this.zoomEl.textContent = Math.round(this.zoom * 100) + "%";
    }
    _b2s(bx, by) {
      return [this.vx + bx * this.zoom, this.vy + by * this.zoom];
    }
    _s2b(sx, sy) {
      return [(sx - this.vx) / this.zoom, (sy - this.vy) / this.zoom];
    }
    // ---------------------------------------------------------------- 渲染
    render() {
      this._resizeCanvas();
      const ctx = this.canvas.getContext("2d"), dpr = this._dpr, cw = this._cssW, ch = this._cssH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = "#14161E";
      ctx.fillRect(0, 0, cw, ch);
      const [x0, y0] = this._b2s(0, 0), dw = this.W * this.zoom, dh = this.H * this.zoom;
      if (!this._checker) {
        const pc = document.createElement("canvas");
        pc.width = pc.height = 16;
        const px = pc.getContext("2d");
        px.fillStyle = "#2A2E39";
        px.fillRect(0, 0, 16, 16);
        px.fillStyle = "#3A4050";
        px.fillRect(0, 0, 8, 8);
        px.fillRect(8, 8, 8, 8);
        this._checker = ctx.createPattern(pc, "repeat");
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, dw, dh);
      ctx.clip();
      ctx.fillStyle = this._checker;
      ctx.fillRect(x0, y0, dw, dh);
      ctx.imageSmoothingEnabled = false;
      for (const l of this.layers) {
        if (!l.visible) continue;
        ctx.globalAlpha = l.opacity;
        ctx.drawImage(l.canvas, x0, y0, dw, dh);
      }
      ctx.globalAlpha = 1;
      if (this.floating) ctx.drawImage(this.floating.canvas, x0 + this.floating.x * this.zoom, y0 + this.floating.y * this.zoom, this.floating.w * this.zoom, this.floating.h * this.zoom);
      ctx.restore();
      if (this.showGrid && this.zoom >= 6) {
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i <= this.W; i++) {
          const x = Math.round(x0 + i * this.zoom) + 0.5;
          ctx.moveTo(x, y0);
          ctx.lineTo(x, y0 + dh);
        }
        for (let j = 0; j <= this.H; j++) {
          const y = Math.round(y0 + j * this.zoom) + 0.5;
          ctx.moveTo(x0, y);
          ctx.lineTo(x0 + dw, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 - 0.5, y0 - 0.5, dw + 1, dh + 1);
      if (this.sel) {
        const sx = x0 + this.sel.x * this.zoom, sy = y0 + this.sel.y * this.zoom, sw = this.sel.w * this.zoom, sh = this.sel.h * this.zoom;
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#000";
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.lineDashOffset = 3;
        ctx.strokeStyle = "#00E5FF";
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.restore();
      }
      if (this.shapePreview) {
        const p = this.shapePreview;
        ctx.save();
        ctx.lineWidth = Math.max(1, this.brushSize * this.zoom * 0.15);
        ctx.strokeStyle = this.tool === TOOL_ERASER ? "rgba(255,82,82,0.9)" : "rgba(255,255,255,0.85)";
        this._shapePath(ctx, x0, y0, p.x0, p.y0, p.x1, p.y1, true);
        ctx.restore();
      }
      if (this.cursor && (this.tool === TOOL_BRUSH || this.tool === TOOL_ERASER) && this.shape === SHAPE_FREE) {
        const r = Math.max(1, this.brushSize / 2 * this.zoom);
        ctx.strokeStyle = "rgba(255,255,255,0.75)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(this.cursor.sx, this.cursor.sy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    /** 形状路径：screen=true 时用视图变换（offX/offY=位图原点屏幕坐标，乘 zoom）；false 时直接按位图坐标落笔 */
    _shapePath(ctx, offX, offY, bx0, by0, bx1, by1, screen) {
      const z = screen ? this.zoom : 1;
      const X = (bx) => screen ? offX + bx * z : bx, Y = (by) => screen ? offY + by * z : by;
      const a = [X(bx0), Y(by0)], b = [X(bx1), Y(by1)];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const sdx = Math.sign(dx) || 1, sdy = Math.sign(dy) || 1;
      const adx = Math.abs(dx), ady = Math.abs(dy);
      ctx.beginPath();
      if (this.shape === SHAPE_LINE) {
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        return;
      }
      if (this.shape === SHAPE_SQUARE) {
        const side = Math.max(adx, ady);
        ctx.rect(Math.min(a[0], a[0] + sdx * side), Math.min(a[1], a[1] + sdy * side), side, side);
      } else if (this.shape === SHAPE_RECT) {
        ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), adx, ady);
      } else if (this.shape === SHAPE_CIRCLE) {
        const r = Math.max(adx, ady) / 2;
        ctx.arc(a[0] + sdx * r, a[1] + sdy * r, r, 0, Math.PI * 2);
      } else if (this.shape === SHAPE_ELLIPSE) {
        ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(0.5, adx / 2), Math.max(0.5, ady / 2), 0, 0, Math.PI * 2);
      } else if (this.shape === SHAPE_TRI_EQ) {
        const side = Math.max(adx, ady);
        const bx = Math.min(a[0], a[0] + sdx * side), by = Math.min(a[1], a[1] + sdy * side);
        ctx.moveTo(bx + side / 2, by);
        ctx.lineTo(bx + side, by + side);
        ctx.lineTo(bx, by + side);
        ctx.closePath();
      } else if (this.shape === SHAPE_TRI) {
        const bx = Math.min(a[0], b[0]), by = Math.min(a[1], b[1]);
        ctx.moveTo(bx + adx / 2, by);
        ctx.lineTo(bx + adx, by + ady);
        ctx.lineTo(bx, by + ady);
        ctx.closePath();
      }
      if (this.shape === SHAPE_CIRCLE || this.shape === SHAPE_ELLIPSE || this.shape === SHAPE_SQUARE || this.shape === SHAPE_RECT || this.shape === SHAPE_TRI_EQ || this.shape === SHAPE_TRI) {
        if (screen) ctx.stroke();
        else {
          ctx.fill();
        }
      }
    }
    // ---------------------------------------------------------------- 绘制动作
    _paintParams(ctx) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(1, this.brushSize);
      if (this.tool === TOOL_ERASER) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.fillStyle = "rgba(0,0,0,1)";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = this._css(this.alphaPercent);
        ctx.fillStyle = this._css(this.alphaPercent);
      }
    }
    _fillCircle(ctx, x, y) {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.5, this.brushSize / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    _floodFill(bx, by) {
      const l = this.activeLayer, x0 = Math.floor(bx), y0 = Math.floor(by);
      if (x0 < 0 || y0 < 0 || x0 >= this.W || y0 >= this.H) return;
      const img = l.ctx.getImageData(0, 0, this.W, this.H), d = img.data, W4 = this.W, H4 = this.H;
      const i0 = (y0 * W4 + x0) * 4;
      const tr = d[i0], tg = d[i0 + 1], tb = d[i0 + 2], ta = d[i0 + 3];
      const [fr, fg, fb] = this._rgb();
      const fa = Math.round(this.alphaPercent / 100 * 255);
      if (tr === fr && tg === fg && tb === fb && ta === fa) return;
      const match = (i) => d[i] === tr && d[i + 1] === tg && d[i + 2] === tb && d[i + 3] === ta;
      const stack = [[x0, y0]];
      while (stack.length) {
        const [x, y] = stack.pop();
        let lx = x, rx = x;
        while (lx >= 0 && match((y * W4 + lx) * 4)) lx--;
        lx++;
        while (rx < W4 && match((y * W4 + rx) * 4)) rx++;
        rx--;
        if (lx > rx) continue;
        for (let xx = lx; xx <= rx; xx++) {
          const i = (y * W4 + xx) * 4;
          d[i] = fr;
          d[i + 1] = fg;
          d[i + 2] = fb;
          d[i + 3] = fa;
        }
        for (const yy of [y - 1, y + 1]) if (yy >= 0 && yy < H4) {
          for (let xx = lx; xx <= rx; xx++) if (match((yy * W4 + xx) * 4)) {
            stack.push([xx, yy]);
            break;
          }
        }
      }
      l.ctx.putImageData(img, 0, 0);
    }
    _pickComposite(bx, by) {
      const x = Math.floor(bx), y = Math.floor(by);
      if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
      for (let i = this.layers.length - 1; i >= 0; i--) {
        const l = this.layers[i];
        if (!l.visible) continue;
        const d = l.ctx.getImageData(x, y, 1, 1).data;
        if (d[3] === 0) continue;
        const [h, s, v] = rgb2hsv(d[0], d[1], d[2]);
        this.h = h;
        this.s = v ? s : this.s;
        this.v = v;
        this.alphaPercent = Math.round(d[3] / 255 * 100);
        if (this.alphaInput) this.alphaInput.value = String(this.alphaPercent);
        this._syncColorUi();
        return;
      }
    }
    // ---------------------------------------------------------------- 指针事件
    _pt(e) {
      const r = this.canvas.getBoundingClientRect();
      return { sx: e.clientX - r.left, sy: e.clientY - r.top };
    }
    _onDown(e) {
      e.preventDefault();
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {
      }
      const pid = e.pointerId ?? 1;
      const p = this._pt(e);
      this.ptrs.set(pid, p);
      if (this.ptrs.size === 1 && (this.spaceDown || e.button === 1)) {
        this._pan = { pid, sx: p.sx, sy: p.sy, vx: this.vx, vy: this.vy };
        return;
      }
      if (this.ptrs.size === 2) {
        const [a, b] = Array.from(this.ptrs.values());
        this._cancelStroke();
        this.pinch = { d: Math.max(1, Math.hypot(a.sx - b.sx, a.sy - b.sy)), mx: (a.sx + b.sx) / 2, my: (a.sy + b.sy) / 2, zoom0: this.zoom, vx0: this.vx, vy0: this.vy };
        return;
      }
      if (this.pinch) return;
      const [bx, by] = this._s2b(p.sx, p.sy);
      if (this.tool === TOOL_PICKER) {
        this._pickComposite(bx, by);
        return;
      }
      if (this.tool === TOOL_BUCKET) {
        this._pushUndo();
        this._floodFill(bx, by);
        this._pushRecent(rgbHex(...this._rgb()));
        this.render();
        return;
      }
      if (this.tool === TOOL_SELECT) {
        const s = this.sel;
        if (s && bx >= s.x && by >= s.y && bx < s.x + s.w && by < s.y + s.h) {
          this._pushUndo();
          const l2 = this.activeLayer;
          const img = l2.ctx.getImageData(s.x, s.y, s.w, s.h);
          l2.ctx.clearRect(s.x, s.y, s.w, s.h);
          const fc = document.createElement("canvas");
          fc.width = s.w;
          fc.height = s.h;
          fc.getContext("2d").putImageData(img, 0, 0);
          this.floating = { canvas: fc, w: s.w, h: s.h, x: s.x, y: s.y, ox: Math.floor(bx), oy: Math.floor(by) };
          this._dragSel = { pid, ox: s.x, oy: s.y, bx0: Math.floor(bx), by0: Math.floor(by) };
          this.render();
          return;
        }
        if (this.floating) this._commitFloating();
        this._selDrag = { pid, x0: clamp2(Math.floor(bx), 0, this.W), y0: clamp2(Math.floor(by), 0, this.H) };
        this.sel = { x: this._selDrag.x0, y: this._selDrag.y0, w: 0, h: 0 };
        return;
      }
      if (this.floating) this._commitFloating();
      this._pushUndo();
      const l = this.activeLayer;
      if (this.shape === SHAPE_FREE) {
        l.ctx.save();
        this._paintParams(l.ctx);
        this.stroke = { pid, bx, by, l };
        this._fillCircle(l.ctx, bx, by);
        l.ctx.restore();
        this.render();
      } else {
        this.stroke = { pid, bx, by, l, shape: true };
        this.shapePreview = { x0: bx, y0: by, x1: bx, y1: by };
        this.render();
      }
    }
    _onMove(e) {
      const pid = e.pointerId ?? 1;
      const p = this._pt(e);
      if (this.ptrs.has(pid)) this.ptrs.set(pid, p);
      if (this._pan && this._pan.pid === pid) {
        this.vx = this._pan.vx + (p.sx - this._pan.sx);
        this.vy = this._pan.vy + (p.sy - this._pan.sy);
        this.render();
        return;
      }
      if (this.pinch && this.ptrs.size >= 2) {
        const [a, b] = Array.from(this.ptrs.values());
        const d = Math.max(1, Math.hypot(a.sx - b.sx, a.sy - b.sy));
        const mx = (a.sx + b.sx) / 2, my = (a.sy + b.sy) / 2;
        const nz = clamp2(this.pinch.zoom0 * d / this.pinch.d, 0.05, 64);
        const [bx2, by2] = [(this.pinch.mx - this.pinch.vx0) / this.pinch.zoom0, (this.pinch.my - this.pinch.vy0) / this.pinch.zoom0];
        this.zoom = nz;
        this.vx = mx - bx2 * nz;
        this.vy = my - by2 * nz;
        this._syncZoomLabel();
        if (this.tool === TOOL_SELECT && this.sel && !this.floating) {
          const f = nz / this.pinch.zoom0;
          if (Math.abs(f - 1) > 0.02) {
            const base = this.pinch.zoom0;
            this.pinch.zoom0 = nz;
            this.scaleSelection(f);
          }
        }
        this.render();
        return;
      }
      const [bx, by] = this._s2b(p.sx, p.sy);
      this.cursor = { sx: p.sx, sy: p.sy, bx, by };
      if (this._selDrag && this._selDrag.pid === pid) {
        const x1 = clamp2(Math.floor(bx), 0, this.W), y1 = clamp2(Math.floor(by), 0, this.H);
        const x0 = this._selDrag.x0, y0 = this._selDrag.y0;
        this.sel = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.max(1, Math.abs(x1 - x0)), h: Math.max(1, Math.abs(y1 - y0)) };
        this.render();
        return;
      }
      if (this._dragSel && this._dragSel.pid === pid && this.floating) {
        this.floating.x = clamp2(this._dragSel.ox + Math.round(bx - this._dragSel.bx0), -this.floating.w, this.W);
        this.floating.y = clamp2(this._dragSel.oy + Math.round(by - this._dragSel.by0), -this.floating.h, this.H);
        this.render();
        return;
      }
      if (this.stroke && this.stroke.pid === pid) {
        const l = this.stroke.l;
        if (this.shape === SHAPE_FREE) {
          l.ctx.save();
          this._paintParams(l.ctx);
          l.ctx.beginPath();
          l.ctx.moveTo(this.stroke.bx, this.stroke.by);
          l.ctx.lineTo(bx, by);
          l.ctx.stroke();
          l.ctx.restore();
          this.stroke.bx = bx;
          this.stroke.by = by;
          this.render();
        } else if (this.shapePreview) {
          this.shapePreview.x1 = bx;
          this.shapePreview.y1 = by;
          this.render();
        }
        return;
      }
      this.render();
    }
    _onUp(e) {
      const pid = e.pointerId ?? 1;
      this.ptrs.delete(pid);
      if (this._pan && this._pan.pid === pid) {
        this._pan = null;
        return;
      }
      if (this.pinch && this.ptrs.size < 2) {
        this.pinch = null;
        return;
      }
      if (this._selDrag && this._selDrag.pid === pid) {
        this._selDrag = null;
        if (this.sel) {
          this.sel.w = Math.max(1, this.sel.w);
          this.sel.h = Math.max(1, this.sel.h);
        }
        this.render();
        return;
      }
      if (this._dragSel && this._dragSel.pid === pid) {
        this._dragSel = null;
        if (this.floating) {
          this.sel = { x: this.floating.x, y: this.floating.y, w: this.floating.w, h: this.floating.h };
          this._commitFloating();
        }
        this.render();
        return;
      }
      if (this.stroke && this.stroke.pid === pid) {
        const l = this.stroke.l, st = this.stroke;
        this.stroke = null;
        if (st.shape && this.shapePreview) {
          const p = this.shapePreview;
          this.shapePreview = null;
          const savedShape = this.shape;
          l.ctx.save();
          this._paintParams(l.ctx);
          this._shapePath(l.ctx, 0, 0, p.x0, p.y0, p.x1, p.y1, false);
          l.ctx.restore();
          this.shape = savedShape;
        }
        this._pushRecent(rgbHex(...this._rgb()));
        this.render();
      }
    }
    _cancelStroke() {
      if (this.stroke) {
        this.stroke = null;
        this.shapePreview = null;
        if (this.undoStack.length) {
          this._restore(this.undoStack.pop());
          this._refreshLayers();
        }
      }
    }
    // ---------------------------------------------------------------- 图层
    addLayer() {
      this._pushUndo();
      const l = this._mkLayer(`\u56FE\u5C42 ${this.layers.length + 1}`);
      this.layers.splice(this.active + 1, 0, l);
      this.active++;
      this._refreshLayers();
      this.render();
    }
    duplicateLayer() {
      this._pushUndo();
      const s = this.activeLayer;
      const l = this._mkLayer(s.name + " \u526F\u672C");
      l.visible = s.visible;
      l.opacity = s.opacity;
      l.ctx.drawImage(s.canvas, 0, 0);
      this.layers.splice(this.active + 1, 0, l);
      this.active++;
      this._refreshLayers();
      this.render();
    }
    removeLayer() {
      if (this.layers.length <= 1) return;
      this._pushUndo();
      this.layers.splice(this.active, 1);
      this.active = clamp2(this.active - 1, 0, this.layers.length - 1);
      this._refreshLayers();
      this.render();
    }
    moveLayer(dir) {
      const to = this.active + dir;
      if (to < 0 || to >= this.layers.length) return;
      this._pushUndo();
      const [l] = this.layers.splice(this.active, 1);
      this.layers.splice(to, 0, l);
      this.active = to;
      this._refreshLayers();
      this.render();
    }
    _commitLayerOpacity() {
      const l = this.activeLayer;
      if (!l) return;
      this._syncUi();
    }
    _refreshLayers() {
      if (!this.layerList) return;
      this.layerList.innerHTML = "";
      for (let i = this.layers.length - 1; i >= 0; i--) {
        const l2 = this.layers[i];
        const row = el2("div", "pb-layer" + (i === this.active ? " active" : ""));
        const vis = el2("button", "pb-vis", l2.visible ? "\u25CF" : "\u25CB");
        vis.title = "\u663E\u793A/\u9690\u85CF";
        vis.addEventListener("click", (e) => {
          e.stopPropagation();
          l2.visible = !l2.visible;
          this._refreshLayers();
          this.render();
        });
        const name = el2("div", "pb-layer-name", l2.name);
        row.append(vis, name);
        row.addEventListener("click", () => {
          this.active = i;
          this._refreshLayers();
          this.render();
        });
        this.layerList.appendChild(row);
      }
      const l = this.activeLayer;
      if (l && this.layerOpacity) this.layerOpacity.value = String(Math.round((l.opacity ?? 1) * 100));
    }
    // ---------------------------------------------------------------- 选区操作
    copySelection(cut) {
      const s = this.sel;
      if (!s || s.w < 1 || s.h < 1) return false;
      const l = this.activeLayer;
      const img = l.ctx.getImageData(s.x, s.y, s.w, s.h);
      const c = document.createElement("canvas");
      c.width = s.w;
      c.height = s.h;
      c.getContext("2d").putImageData(img, 0, 0);
      this.clip = { canvas: c, w: s.w, h: s.h };
      if (cut) {
        this._pushUndo();
        l.ctx.clearRect(s.x, s.y, s.w, s.h);
        this.render();
      }
      return true;
    }
    pasteClipboard() {
      if (!this.clip) return false;
      this._pushUndo();
      const x = this.sel ? this.sel.x : clamp2(Math.round((this.W - this.clip.w) / 2), 0, Math.max(0, this.W - this.clip.w));
      const y = this.sel ? this.sel.y : clamp2(Math.round((this.H - this.clip.h) / 2), 0, Math.max(0, this.H - this.clip.h));
      this.activeLayer.ctx.drawImage(this.clip.canvas, x, y);
      this.sel = { x, y, w: this.clip.w, h: this.clip.h };
      this.render();
      return true;
    }
    deleteSelection() {
      const s = this.sel;
      if (!s) return false;
      this._pushUndo();
      this.activeLayer.ctx.clearRect(s.x, s.y, s.w, s.h);
      this.render();
      return true;
    }
    scaleSelection(f) {
      const s = this.sel;
      if (!s || s.w < 1 || s.h < 1) return false;
      const nw = clamp2(Math.round(s.w * f), 1, this.W), nh = clamp2(Math.round(s.h * f), 1, this.H);
      if (nw === s.w && nh === s.h) return false;
      const l = this.activeLayer;
      const img = l.ctx.getImageData(s.x, s.y, s.w, s.h);
      const tmp = document.createElement("canvas");
      tmp.width = s.w;
      tmp.height = s.h;
      tmp.getContext("2d").putImageData(img, 0, 0);
      this._pushUndo();
      l.ctx.clearRect(s.x, s.y, s.w, s.h);
      l.ctx.imageSmoothingEnabled = false;
      l.ctx.drawImage(tmp, s.x, s.y, nw, nh);
      this.sel = { x: s.x, y: s.y, w: clamp2(nw, 1, this.W - s.x), h: clamp2(nh, 1, this.H - s.y) };
      this.render();
      return true;
    }
    _commitFloating() {
      const f = this.floating;
      if (!f) return;
      this.activeLayer.ctx.drawImage(f.canvas, Math.round(f.x), Math.round(f.y));
      this.sel = { x: clamp2(Math.round(f.x), 0, this.W - 1), y: clamp2(Math.round(f.y), 0, this.H - 1), w: f.w, h: f.h };
      this.floating = null;
      this.render();
    }
    // ---------------------------------------------------------------- 事件绑定
    _bind() {
      const c = this.canvas;
      c.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse" && e.button !== 1) return;
        this._onDown(e);
      });
      c.addEventListener("pointermove", (e) => this._onMove(e));
      c.addEventListener("pointerup", (e) => this._onUp(e));
      c.addEventListener("pointercancel", (e) => {
        this._cancelStroke();
        this._onUp(e);
      });
      c.addEventListener("pointerleave", () => {
        this.cursor = null;
        this.render();
      });
      c.addEventListener("contextmenu", (e) => e.preventDefault());
      c.addEventListener("wheel", (e) => {
        e.preventDefault();
        const p = this._pt(e);
        const [bx, by] = this._s2b(p.sx, p.sy);
        const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.zoom = clamp2(this.zoom * f, 0.05, 64);
        this.vx = p.sx - bx * this.zoom;
        this.vy = p.sy - by * this.zoom;
        this._syncZoomLabel();
        this.render();
      }, { passive: false });
      const svPick = (e) => {
        const r = this.svCanvas.getBoundingClientRect();
        const s = clamp2((e.clientX - r.left) / r.width, 0, 1), v = 1 - clamp2((e.clientY - r.top) / r.height, 0, 1);
        this.s = s;
        this.v = v;
        this._syncColorUi();
        this.render();
      };
      let svDown = false;
      this.svCanvas.addEventListener("pointerdown", (e) => {
        svDown = true;
        svPick(e);
        this.svCanvas.setPointerCapture?.(e.pointerId);
      });
      this.svCanvas.addEventListener("pointermove", (e) => {
        if (svDown) svPick(e);
      });
      this.svCanvas.addEventListener("pointerup", () => {
        svDown = false;
      });
      const huePick = (e) => {
        const r = this.hueCanvas.getBoundingClientRect();
        this.h = clamp2((e.clientY - r.top) / r.height, 0, 1) * 360;
        this._syncColorUi();
        this.render();
      };
      let hueDown = false;
      this.hueCanvas.addEventListener("pointerdown", (e) => {
        hueDown = true;
        huePick(e);
        this.hueCanvas.setPointerCapture?.(e.pointerId);
      });
      this.hueCanvas.addEventListener("pointermove", (e) => {
        if (hueDown) huePick(e);
      });
      this.hueCanvas.addEventListener("pointerup", () => {
        hueDown = false;
      });
      this._key = (e) => {
        if (!this.overlay.isConnected) return;
        const tag = e.target && e.target.tagName;
        const typing = tag === "INPUT" || tag === "TEXTAREA";
        if (typing) {
          if (e.key === "Enter" || e.key === "Escape") e.target.blur();
          return;
        }
        const k = e.key;
        if (e.ctrlKey && (k === "z" || k === "Z")) {
          e.preventDefault();
          this.undo();
          return;
        }
        if (e.ctrlKey && (k === "y" || k === "Y")) {
          e.preventDefault();
          this.redo();
          return;
        }
        if (e.ctrlKey && (k === "c" || k === "C")) {
          e.preventDefault();
          this.copySelection(false);
          return;
        }
        if (e.ctrlKey && (k === "x" || k === "X")) {
          e.preventDefault();
          this.copySelection(true);
          return;
        }
        if (e.ctrlKey && (k === "v" || k === "V")) {
          e.preventDefault();
          this.pasteClipboard();
          return;
        }
        if (k === "Delete" || k === "Backspace") {
          e.preventDefault();
          this.deleteSelection();
          return;
        }
        if (k === " ") {
          e.preventDefault();
          this.spaceDown = true;
          return;
        }
        if (k === "Escape") {
          e.preventDefault();
          if (this.floating) {
            this._commitFloating();
          } else if (this.sel) {
            this.sel = null;
            this.render();
          } else this.close(null);
          return;
        }
        if (k === "Enter") {
          e.preventDefault();
          if (this.floating) this._commitFloating();
          return;
        }
        const hot = { b: TOOL_BRUSH, e: TOOL_ERASER, g: TOOL_BUCKET, i: TOOL_PICKER, m: TOOL_SELECT };
        if (hot[k.toLowerCase()] !== void 0) {
          this.tool = hot[k.toLowerCase()];
          this._syncUi();
          this.render();
        }
      };
      this._keyUp = (e) => {
        if (e.key === " ") this.spaceDown = false;
      };
      window.addEventListener("keydown", this._key);
      window.addEventListener("keyup", this._keyUp);
      this._onResize = () => {
        this._resizeCanvas();
        this.fitView();
        this.render();
      };
      window.addEventListener("resize", this._onResize);
    }
    _syncUi() {
      if (this.toolBtns) for (const [id, b] of this.toolBtns) b.classList.toggle("on", id === this.tool);
      if (this.shapeBtns) for (const [id, b] of this.shapeBtns) b.classList.toggle("on", id === this.shape);
      if (this.undoBtn) {
        this.undoBtn.disabled = !this.undoStack.length;
        this.redoBtn.disabled = !this.redoStack.length;
      }
    }
    // ---------------------------------------------------------------- 保存 / 关闭
    flatten() {
      const c = document.createElement("canvas");
      c.width = this.W;
      c.height = this.H;
      const x = c.getContext("2d");
      for (const l of this.layers) {
        if (!l.visible) continue;
        x.globalAlpha = l.opacity;
        x.drawImage(l.canvas, 0, 0);
      }
      return c;
    }
    async exportBlob() {
      const c = this.flatten();
      return await new Promise((res) => {
        try {
          c.toBlob((b) => res(b), MIME);
        } catch (_) {
          res(null);
        }
      });
    }
    async _save() {
      const blob = await this.exportBlob();
      if (!blob) {
        this.close(null);
        return;
      }
      this.close({ blob, file: this.file, label: this.label, width: this.W, height: this.H, dataUrl: this.flatten().toDataURL(MIME) });
    }
    close(result) {
      try {
        window.removeEventListener("keydown", this._key);
        window.removeEventListener("keyup", this._keyUp);
        window.removeEventListener("resize", this._onResize);
      } catch (_) {
      }
      this.overlay.remove();
      if (this._resolve) {
        const r = this._resolve;
        this._resolve = null;
        r(result);
      }
    }
  };
  function openPixelBoard(opts = {}) {
    const board = new PixelBoard(opts);
    const p = new Promise((res) => {
      board._resolve = res;
    });
    board.ready = board.init().then(() => board);
    if (typeof window !== "undefined") window.__frphiPixelBoard = board;
    board.done = p;
    return board;
  }

  // js/app.js
  init_util();
  var W3 = 1600;
  var H3 = 900;
  var dp3 = (v) => v * DP;
  var audio = null;
  var editor = null;
  var recordUI = null;
  var rightPanelToken = 0;
  var thumbUrls = /* @__PURE__ */ new Map();
  function fitStage() {
    const fit = Math.min(window.innerWidth / W3, window.innerHeight / H3);
    state.fit = fit;
    $("stage").style.setProperty("--fit", String(fit));
    if (editor) editor.resize(fit, window.devicePixelRatio || 1);
    resizeCalibCanvas(fit);
    if (editor) editor.invalidate();
    layoutPlayCover();
  }
  function layoutPlayCover() {
    const col = document.querySelector("#playView .play-right");
    const cover = $("playCover");
    if (!col || !cover) return;
    const colW = col.clientWidth, colH = col.clientHeight;
    if (colW <= 0 || colH <= 0) return;
    const availW = Math.max(dp3(40), colW - dp3(12)), availH = Math.max(dp3(60), colH - dp3(40));
    let h = availH, w = h * 9 / 16;
    if (w > availW) {
      w = availW;
      h = w * 16 / 9;
    }
    cover.style.width = w + "px";
    cover.style.height = h + "px";
  }
  function applyCompatSidebars() {
    const on = state.recPrefs.compatMode >= 1;
    for (const id of ["sideBarTouch", "sideBarRightTouch", "sideBarRightPlayTouch"]) {
      const e = $(id);
      if (!e) continue;
      e.classList.toggle("compat", on);
    }
  }
  function showView(view) {
    state.view = view;
    for (const v of ["home", "play", "record", "calib"]) {
      const e = $(v + "View");
      if (e) e.classList.toggle("active", v === view);
    }
    document.body.dataset.view = view;
    if (typeof renderPlayerWindow === "function") renderPlayerWindow();
  }
  var pickResolve = null;
  var pickAccept = "";
  function pickFile(accept) {
    return new Promise((resolve) => {
      pickAccept = accept || "";
      const inp = $("filePicker");
      inp.value = "";
      inp.accept = pickAccept;
      pickResolve = resolve;
      inp.click();
    });
  }
  $("filePicker").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    const r = pickResolve;
    pickResolve = null;
    if (r) r(f || null);
  });
  var HOME_FIELDS = {
    editName: "name",
    editComposer: "composer",
    editCharter: "charter",
    editLevel: "level",
    editBpm: "bpm",
    editBpmOffset: "bpmOffset",
    editSpeed: "speed",
    editLinePos: "linePos",
    editDelay: "delay",
    editHLines: "hLines",
    editVLines: "vLines"
  };
  function syncCurrentFromInputs() {
    if (!state.tabs.length || state.current < 0 || state.current >= state.tabs.length) return;
    const t = state.tabs[state.current];
    for (const [id, key] of Object.entries(HOME_FIELDS)) {
      const e = $(id);
      if (e) t[key] = e.value.trim();
    }
    t.music = t.music || null;
    t.image = t.image || null;
    const chip = $$("#tabBar .tab-chip")[state.current];
    if (chip) chip.textContent = t.name || "\u672A\u547D\u540D";
  }
  function restoreTab(t) {
    $("editName").value = t.name || "";
    $("editComposer").value = t.composer || "";
    $("editCharter").value = t.charter || "";
    $("editLevel").value = t.level || "";
    $("editBpm").value = t.bpm || "120";
    $("editSpeed").value = t.speed || "1.0";
    $("editLinePos").value = t.linePos || "60";
    $("editDelay").value = t.delay || "0";
    $("editBpmOffset").value = t.bpmOffset || "0";
    $("editHLines").value = t.hLines || "4";
    $("editVLines").value = t.vLines || "8";
    $("txtMusic").textContent = "\u97F3\u9891\uFF1A" + (t.music ? t.musicLabel || "\u5DF2\u9009\u62E9" : "\u672A\u9009\u62E9");
    $("txtImage").textContent = "\u80CC\u666F\uFF1A" + (t.image ? t.imageLabel || "\u5DF2\u9009\u62E9" : "\u672A\u9009\u62E9");
    refreshHomeTime(t);
  }
  function clearInputs() {
    for (const [id, def] of [["editName", ""], ["editComposer", ""], ["editCharter", ""], ["editLevel", ""], ["editBpm", "120"], ["editSpeed", "1.0"], ["editLinePos", "60"], ["editDelay", "0"], ["editBpmOffset", "0"], ["editHLines", "4"], ["editVLines", "8"]]) $(id).value = def;
    $("txtMusic").textContent = "\u97F3\u9891\uFF1A\u672A\u9009\u62E9";
    $("txtImage").textContent = "\u80CC\u666F\uFF1A\u672A\u9009\u62E9";
    $("txtCreated").textContent = "\u521B\u5EFA\u65F6\u95F4\uFF1A\u2014";
    $("txtLastMod").textContent = "\u4FEE\u6539\u65F6\u95F4\uFF1A\u2014";
  }
  function refreshHomeTime(t) {
    const ms = t && t.lastMod > 0 ? t.lastMod : 0;
    $("txtLastMod").textContent = ms > 0 ? "\u4FEE\u6539\u65F6\u95F4\uFF1A" + fmtDate(ms) : "\u4FEE\u6539\u65F6\u95F4\uFF1A\u2014";
    $("txtCreated").textContent = t && t.createdMs > 0 ? "\u521B\u5EFA\u65F6\u95F4\uFF1A" + fmtDate(t.createdMs) : "\u521B\u5EFA\u65F6\u95F4\uFF1A\u2014";
  }
  function renderTabs() {
    const bar = $("tabBar");
    bar.innerHTML = "";
    state.tabs.forEach((t, i) => {
      const chip = el("button", "tab-chip" + (i === state.current ? " active" : ""), t.name || "\u672A\u547D\u540D");
      chip.addEventListener("click", () => switchTab(i));
      bar.appendChild(chip);
    });
    const add = el("button", "tab-add", "\uFF0B");
    add.addEventListener("click", () => {
      syncCurrentFromInputs();
      state.tabs.push(defaultTab());
      state.current = state.tabs.length - 1;
      restoreTab(state.tabs[state.current]);
      saveTabs();
      renderTabs();
    });
    bar.appendChild(add);
    const act = bar.querySelector(".tab-chip.active");
    if (act) {
      const left = act.offsetLeft - (bar.clientWidth - act.offsetWidth) / 2;
      bar.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }
    renderPlayList();
  }
  function switchTab(i) {
    if (i < 0 || i >= state.tabs.length || i === state.current) return;
    syncCurrentFromInputs();
    saveTabs();
    state.current = i;
    restoreTab(state.tabs[i]);
    renderTabs();
  }
  function deleteTab(i) {
    const removed = state.tabs[i];
    if (!removed) return;
    syncCurrentFromInputs();
    const keepId = state.tabs[state.current]?.id;
    state.tabs.splice(i, 1);
    if (!state.tabs.length) {
      state.current = 0;
      clearInputs();
    } else {
      let cur = state.current;
      if (i < cur) cur--;
      else if (i === cur) cur = Math.min(cur, state.tabs.length - 1);
      state.current = clamp(cur, 0, state.tabs.length - 1);
      restoreTab(state.tabs[state.current]);
    }
    saveTabs();
    renderTabs();
    purgeTabFiles(removed.id);
  }
  async function purgeTabFiles(id) {
    deleteDraftRaw(id);
    await idbDelPrefix(`media:${id}:`);
    await idbDelPrefix(`asset:${id}:`);
  }
  function duplicateTab(i) {
    const src = state.tabs[i];
    if (!src) return;
    const t = { ...defaultTab(), ...deepClone(src), id: uid(), createdMs: Date.now(), lastMod: Date.now(), roomRole: null, roomSource: null };
    state.tabs.push(t);
    loadDraftSmart(src.id).then((d) => {
      if (d) saveDraftRaw(t.id, d);
    });
    (async () => {
      for (const kind of ["music", "image"]) {
        const b = await idbGet(`media:${src.id}:${kind}`);
        if (b) await idbPut(`media:${t.id}:${kind}`, b);
      }
    })();
    saveTabs();
    renderTabs();
  }
  async function mediaBlob(tabId, kind) {
    const key = `media:${tabId}:${kind}`;
    if (state.mediaCache.has(key)) return state.mediaCache.get(key);
    const blob = await idbGet(key);
    if (blob) state.mediaCache.set(key, blob);
    return blob || null;
  }
  async function setProjectMusic(tab, blob, label) {
    await idbPut(`media:${tab.id}:music`, blob);
    state.mediaCache.set(`media:${tab.id}:music`, blob);
    tab.music = `idb:${tab.id}:music`;
    tab.musicLabel = label;
    tab.lastMod = Date.now();
    if (state.tabs[state.current] === tab) {
      $("txtMusic").textContent = "\u97F3\u9891\uFF1A" + label;
      refreshHomeTime(tab);
    }
  }
  async function setProjectImage(tab, blob, label) {
    await idbPut(`media:${tab.id}:image`, blob);
    state.mediaCache.set(`media:${tab.id}:image`, blob);
    tab.image = `idb:${tab.id}:image`;
    tab.imageLabel = label;
    tab.lastMod = Date.now();
    if (state.tabs[state.current] === tab) {
      $("txtImage").textContent = "\u80CC\u666F\uFF1A" + label;
      refreshHomeTime(tab);
    }
    thumbUrls.delete(tab.id);
    if (state.drawerOpen) renderDrawer();
    else if (state.rightOpen) renderDrawer();
    renderPlayList();
    renderTabs();
  }
  function showHome() {
    showView("home");
    applyCompatSidebars();
    applySideBarVisibility();
    if (state.tabs.length) {
      restoreTab(state.tabs[clamp(state.current, 0, state.tabs.length - 1)]);
      renderTabs();
    } else {
      clearInputs();
      renderTabs();
    }
    renderDrawer();
  }
  async function onPickMusic() {
    const file = await pickFile("audio/*,video/*,.mp3,.ogg,.wav,.flac,.m4a,.aac,.mp4,.webm,.mkv");
    if (!file) return;
    if (!state.tabs.length) {
      state.tabs.push(defaultTab());
      state.current = 0;
      restoreTab(state.tabs[0]);
      renderTabs();
    }
    syncCurrentFromInputs();
    const tab = state.tabs[state.current];
    let blob = file, label = file.name;
    if (isVideoFileName(file.name, file.type)) {
      const root = $("modalRoot");
      root.innerHTML = "";
      root.classList.remove("hidden");
      const card = el("div", "modal-card");
      card.appendChild(el("div", "modal-title", "\u63D0\u53D6\u97F3\u8F68"));
      card.appendChild(el("div", "modal-body", `\u6B63\u5728\u4ECE\u300C${file.name}\u300D\u63D0\u53D6\u97F3\u8F68\u2026`));
      root.appendChild(card);
      await new Promise((r) => setTimeout(r, 30));
      const wav = await transcodeBlobToWav(file);
      root.classList.add("hidden");
      root.innerHTML = "";
      if (!wav) {
        await showDialog({ title: "\u63D0\u53D6\u97F3\u8F68\u5931\u8D25", message: "\u8FD9\u4E2A\u89C6\u9891\u91CC\u6CA1\u6709\u53EF\u89E3\u7801\u7684\u97F3\u8F68\uFF0C\u6362\u4E00\u4E2A\u89C6\u9891\u6216\u76F4\u63A5\u9009\u62E9\u97F3\u9891\u6587\u4EF6\u3002", buttons: ["\u786E\u5B9A"] });
        return;
      }
      blob = wav;
      label = file.name.replace(/\.[^.]+$/, "") + ".wav\uFF08\u5DF2\u63D0\u53D6\u97F3\u8F68\uFF09";
    }
    await setProjectMusic(tab, blob, label);
    saveTabs();
    renderTabs();
  }
  async function onPickImage() {
    const file = await pickFile("image/*");
    if (!file) return;
    if (!state.tabs.length) {
      state.tabs.push(defaultTab());
      state.current = 0;
      restoreTab(state.tabs[0]);
      renderTabs();
    }
    syncCurrentFromInputs();
    const tab = state.tabs[state.current];
    await setProjectImage(tab, file, file.name);
    saveTabs();
  }
  async function importFile(forPlayPage) {
    const file = await pickFile(".pez,.zip,.json,.txt,.pec,application/zip,application/json");
    if (!file) return;
    const root = $("modalRoot");
    root.innerHTML = "";
    root.classList.remove("hidden");
    const card = el("div", "modal-card");
    card.appendChild(el("div", "modal-title", "\u5BFC\u5165\u8C31\u9762"));
    const body = el("div", "modal-body", `\u51C6\u5907\u5BFC\u5165\u300C${file.name}\u300D\u2026`);
    card.appendChild(body);
    const bar = el("div", "modal-progress");
    const fill = el("i");
    bar.appendChild(fill);
    card.appendChild(bar);
    const txt = el("div", "modal-progress-text", "0%");
    card.appendChild(txt);
    const actions = el("div", "modal-actions");
    const cancel = el("button", "modal-btn plain", "\u53D6\u6D88");
    actions.appendChild(cancel);
    card.appendChild(actions);
    root.appendChild(card);
    let cancelled = false;
    cancel.onclick = () => {
      cancelled = true;
      root.classList.add("hidden");
      root.innerHTML = "";
    };
    await new Promise((r) => setTimeout(r, 20));
    const paint = (p, label) => {
      if (cancelled) return;
      const pc = Math.round(clamp(p, 0, 1) * 100);
      fill.style.width = pc + "%";
      txt.textContent = pc + "%" + (label ? " \xB7 " + label : "");
    };
    try {
      const parsed = await importPez(file, { isCancelled: () => cancelled, onProgress: paint });
      if (cancelled) return;
      root.classList.add("hidden");
      root.innerHTML = "";
      await applyImported(parsed, forPlayPage);
    } catch (e) {
      if (cancelled || e && (e.cancelled || e.message === "cancelled")) return;
      root.classList.add("hidden");
      root.innerHTML = "";
      await showDialog({ title: "\u5BFC\u5165\u5931\u8D25", message: String(e && e.message || e), buttons: ["\u786E\u5B9A"] });
    }
  }
  async function applyImported(parsed, forPlayPage) {
    const t = defaultTab();
    t.name = parsed.meta.name || "";
    t.composer = parsed.meta.composer || "";
    t.charter = parsed.meta.charter || "";
    t.level = parsed.meta.level || "";
    t.bpm = String(parsed.bpm || 120);
    t.bpmOffset = String(round3(parsed.bpmOffsetMs || 0));
    t.bpmSegments = (parsed.bpmSegments || []).length > 1 ? parsed.bpmSegments.map((s) => `${s.startMs}:${s.bpm}`).join("|") : "";
    t.linePos = "50";
    t.delay = "0";
    t.hLines = String(parsed.hLines || 4);
    t.vLines = String(parsed.vLines || 8);
    t.speed = String(round3(parsed.lines[0] && parsed.lines[0].speed || 1));
    t.createdMs = Date.now();
    t.lastMod = Date.now();
    if (parsed.audioBlob) {
      await idbPut(`media:${t.id}:music`, parsed.audioBlob);
      t.music = `idb:${t.id}:music`;
      t.musicLabel = parsed.audioName || "\u5DF2\u5BFC\u5165\u97F3\u9891";
    }
    if (parsed.imageBlob) {
      await idbPut(`media:${t.id}:image`, parsed.imageBlob);
      t.image = `idb:${t.id}:image`;
      t.imageLabel = parsed.imageName || "\u5DF2\u5BFC\u5165\u56FE\u7247";
    }
    const assetNames = [];
    for (const [name, blob] of Object.entries(parsed.extraAssets || {})) if (blob) {
      await idbPut(`asset:${t.id}:${name}`, blob);
      assetNames.push(name);
    }
    if (assetNames.length) await idbPut(`assetlist:${t.id}`, assetNames);
    saveDraftRaw(t.id, {
      v: 3,
      metaSnap: { bpm: parsed.bpm, bpmOffsetMs: parsed.bpmOffsetMs, hLines: parsed.hLines, vLines: parsed.vLines, speed: +t.speed || 1, bpmSegments: parsed.bpmSegments || [] },
      lines: parsed.lines.map((l) => {
        const c = deepClone(l);
        delete c._texBlob;
        c._cache = null;
        return c;
      }),
      notes: parsed.notes,
      clipEntries: [],
      noiseAreas: parsed.noiseAreas || [],
      videos: parsed.videos || [],
      extraEffects: parsed.extraEffects || "",
      declaredLayers: []
    });
    logEvent("import", `\u5BFC\u5165\u300C${t.name || "\u672A\u547D\u540D"}\u300D(${parsed.format || "rpe"})\uFF1A${parsed.notes.length} \u97F3\u7B26 / ${parsed.lines.length} \u7EBF / ${(parsed.noiseAreas || []).length} \u566A\u57DF`);
    if (parsed.warnings && parsed.warnings.length) {
      setTimeout(() => {
        showDialog({ title: "\u5BFC\u5165\u63D0\u793A", message: parsed.warnings.join("\n"), buttons: ["\u786E\u5B9A"] });
      }, 60);
    }
    if (forPlayPage) {
      state.playTabs.push(t);
      savePlayStore();
      renderPlayList();
      requestAnimationFrame(() => {
        const sc = $("playListScroll");
        const idx = state.playTabs.length - 1;
        sc.scrollTop = idx * dp3(100);
        updatePlaySelection();
      });
    } else {
      syncCurrentFromInputs();
      state.tabs.push(t);
      state.current = state.tabs.length - 1;
      saveTabs();
      restoreTab(t);
      renderTabs();
      showView("home");
    }
  }
  async function detectBpmForTab() {
    syncCurrentFromInputs();
    const tab = state.tabs[state.current];
    if (!tab) return;
    const blob = tab.music ? await mediaBlob(tab.id, "music") : null;
    if (!blob) {
      await showDialog({ title: "\u68C0\u6D4B BPM", message: "\u8FD8\u6CA1\u6709\u9009\u62E9\u97F3\u4E50\u3002", buttons: ["\u786E\u5B9A"] });
      return;
    }
    const root = $("modalRoot");
    root.innerHTML = "";
    root.classList.remove("hidden");
    const card = el("div", "modal-card");
    card.appendChild(el("div", "modal-title", "\u68C0\u6D4B BPM"));
    const body = el("div", "modal-body", "\u6B63\u5728\u89E3\u7801\u97F3\u9891\u2026");
    card.appendChild(body);
    const bar = el("div", "modal-progress");
    const fill = el("i");
    bar.appendChild(fill);
    card.appendChild(bar);
    const actions = el("div", "modal-actions");
    const cancel = el("button", "modal-btn plain", "\u53D6\u6D88");
    actions.appendChild(cancel);
    card.appendChild(actions);
    root.appendChild(card);
    let cancelled = false;
    cancel.onclick = () => {
      cancelled = true;
      root.classList.add("hidden");
      root.innerHTML = "";
    };
    await new Promise((r) => setTimeout(r, 30));
    let res = null;
    try {
      res = await analyzeBpm(blob, (p, txt) => {
        if (cancelled) throw new Error("cancelled");
        fill.style.width = Math.round(clamp(p, 0, 1) * 100) + "%";
        if (txt) body.textContent = txt;
      });
    } catch (e) {
      if (String(e && e.message) === "cancelled") return;
      res = null;
    }
    if (cancelled) return;
    root.classList.add("hidden");
    root.innerHTML = "";
    if (!res) {
      await showDialog({ title: "\u68C0\u6D4B BPM", message: "\u97F3\u9891\u5206\u6790\u5931\u8D25\uFF08\u6587\u4EF6\u53EF\u80FD\u4E0D\u662F\u6D4F\u89C8\u5668\u53EF\u89E3\u7801\u7684\u97F3\u9891\uFF09\u3002", buttons: ["\u786E\u5B9A"] });
      return;
    }
    const conf = Math.round((res.confidence || 0) * 100);
    const pick = await showDialog({ title: "\u68C0\u6D4B\u7ED3\u679C", message: `\u68C0\u6D4B\u5230 BPM\uFF1A${trimNum(res.bpm)}
\u9996\u4E2A\u91CD\u62CD\uFF1A${Math.round(res.offsetMs)} ms
\u7F6E\u4FE1\u5EA6\uFF1A${conf}%

\u8981\u628A\u7ED3\u679C\u5E94\u7528\u5230\u5F53\u524D\u9879\u76EE\u5417\uFF1F`, buttons: ["\u53D6\u6D88", "\u5E94\u7528 BPM", "\u8FDE\u504F\u79FB\u4E00\u8D77\u5E94\u7528"] });
    if (pick === "\u5E94\u7528 BPM" || pick === "\u8FDE\u504F\u79FB\u4E00\u8D77\u5E94\u7528") {
      tab.bpm = String(trimNum(res.bpm));
      tab.bpmSegments = "";
      if (pick === "\u8FDE\u504F\u79FB\u4E00\u8D77\u5E94\u7528") tab.bpmOffset = String(Math.round(res.offsetMs));
      saveTabs();
      restoreTab(tab);
      renderTabs();
    }
  }
  async function analyzeBpm(blob, onProgress) {
    audio.ensure();
    if (!audio.ctx) return null;
    const arr = await blob.arrayBuffer();
    const buf = await new Promise((res, rej) => {
      try {
        const p = audio.ctx.decodeAudioData(arr.slice(0), res, rej);
        if (p && p.catch) p.catch(rej);
      } catch (e) {
        rej(e);
      }
    });
    onProgress && onProgress(0.1, "\u6B63\u5728\u5206\u6790\u97F3\u9891\u2026");
    const sr0 = buf.sampleRate, ch0 = buf.getChannelData(0), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    const HOP_MS = 10, hop = Math.max(1, Math.floor(sr0 * HOP_MS / 1e3));
    const maxSamples = Math.min(ch0.length, sr0 * 120);
    const frames = Math.floor(maxSamples / hop);
    const full = new Float32Array(frames), low = new Float32Array(frames);
    const lpA = 1 - Math.exp(-2 * Math.PI * 150 / sr0);
    let lp = 0, lastF = 0, lastL = 0;
    for (let f = 0; f < frames; f++) {
      let ef = 0, el3 = 0;
      const s0 = f * hop;
      for (let i = 0; i < hop; i++) {
        const raw = (ch0[s0 + i] || 0) + (ch1 ? ch1[s0 + i] || 0 : 0);
        const m = ch1 ? raw * 0.5 : raw;
        lp += lpA * (m - lp);
        ef += m * m;
        el3 += lp * lp;
      }
      ef = Math.sqrt(ef / hop);
      el3 = Math.sqrt(el3 / hop);
      full[f] = Math.max(0, ef - lastF);
      low[f] = Math.max(0, el3 - lastL);
      lastF = ef;
      lastL = el3;
    }
    onProgress && onProgress(0.35, "\u6B63\u5728\u7B97\u8282\u62CD\u2026");
    let bestBpm = 120, bestScore = -1, secondScore = 0;
    for (let bpm = 60; bpm <= 200; bpm += 0.5) {
      const lag = 60 / bpm * 1e3 / HOP_MS;
      const l1 = Math.round(lag), l2 = Math.round(lag * 2), l4 = Math.round(lag * 4);
      let sc = 0, cnt = 0;
      for (let i = 0; i + l4 < frames; i++) {
        sc += full[i] * full[i + l1] * 1 + full[i + l1] * full[i + l2] * 0.8 + full[i] * full[i + l4] * 1.2 + low[i] * low[i + l1] * 0.6;
        cnt++;
      }
      sc = cnt ? sc / cnt : 0;
      const prior = bpm < 80 ? 0.75 : bpm < 95 ? 0.92 : bpm <= 185 ? 1 : 0.9;
      sc *= prior;
      if (sc > bestScore) {
        secondScore = bestScore;
        bestScore = sc;
        bestBpm = bpm;
      } else if (sc > secondScore) secondScore = sc;
    }
    let finalBpm = bestBpm;
    if (finalBpm < 85 && finalBpm * 2 <= 200) finalBpm *= 2;
    finalBpm = Math.round(finalBpm * 10) / 10;
    onProgress && onProgress(0.8, "\u6B63\u5728\u5BF9\u9F50\u9996\u4E2A\u91CD\u62CD\u2026");
    const pInt = Math.round(60 / finalBpm * 1e3 / HOP_MS);
    let bestOff = 0, bestV = -1;
    for (let off = 0; off < pInt; off++) {
      let v = 0, c = 0;
      for (let i = off; i < frames; i += pInt) {
        v += full[i] + low[i] * 0.8;
        c++;
      }
      v = c ? v / c : 0;
      if (v > bestV) {
        bestV = v;
        bestOff = off;
      }
    }
    const confidence = secondScore > 0 ? clamp((bestScore - secondScore) / (bestScore + 1e-9), 0, 1) : 0.5;
    onProgress && onProgress(1, "\u5B8C\u6210");
    return { bpm: finalBpm, offsetMs: bestOff * HOP_MS, confidence, durationMs: Math.round(buf.duration * 1e3) };
  }
  function dismissOneLevel() {
    if (state.rightOpen) {
      closeRightPanel();
      return true;
    }
    if (state.framedTab && state.framedTab !== boundSourceId()) {
      state.framedTab = null;
      renderDrawer();
      return true;
    }
    return false;
  }
  function boundSourceId() {
    return null;
  }
  function openDrawer(open) {
    if (state.drawerOpen === open) return;
    if (!open) {
      if (state.rightOpen) closeRightPanel();
      state.framedTab = null;
    }
    state.drawerOpen = open;
    const panel = $("drawerPanel"), scrim = $("drawerScrim"), bar = $("sideBar");
    if (open) {
      renderDrawer();
      scrim.classList.remove("hidden");
      panel.classList.remove("hidden");
      requestAnimationFrame(() => panel.classList.add("open"));
      bar.style.opacity = "0";
    } else {
      panel.classList.remove("open");
      scrim.classList.add("hidden");
      bar.style.opacity = state.recPrefs.hideSideBars ? "0" : "1";
      setTimeout(() => {
        if (!state.drawerOpen) panel.classList.add("hidden");
      }, 180);
    }
  }
  function applySideBarVisibility() {
    const a = state.recPrefs.hideSideBars ? "0" : "1";
    for (const id of ["sideBar", "sideBarRight", "sideBarRightPlay"]) {
      const e = $(id);
      if (e) e.style.opacity = a;
    }
  }
  async function thumbFor(t) {
    if (thumbUrls.has(t.id)) return thumbUrls.get(t.id);
    const blob = t.image ? await mediaBlob(t.id, "image") : null;
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    thumbUrls.set(t.id, url);
    return url;
  }
  function renderDrawer() {
    const list = $("drawerList");
    if (!list) return;
    list.innerHTML = "";
    {
      const item = el("div", "drawer-item");
      const box = el("button", "drawer-plus", "+");
      item.appendChild(box);
      bindClickLong(box, () => openRightPanel("client"), () => openRightPanel("respack"));
      list.appendChild(item);
    }
    {
      const item = el("div", "drawer-item");
      const box = el("button", "drawer-logbox", "\u65E5\u5FD7");
      item.appendChild(box);
      bindClickLong(box, () => exportAllLogs(), () => openRightPanel("about"));
      list.appendChild(item);
    }
    if (!state.tabs.length) {
      list.appendChild(el("div", "drawer-empty", "\u8FD8\u6CA1\u6709\u9879\u76EE"));
      addAiDrawerItem(list);
      return;
    }
    state.tabs.forEach((t, i) => {
      const item = el("div", "drawer-item");
      item.dataset.index = String(i);
      if (i === state.current) item.classList.add("active");
      if (t.id === state.framedTab) item.classList.add("framed");
      if (t.roomRole === "host") item.classList.add("host");
      item.appendChild(el("div", "drawer-name", t.name || "\u672A\u547D\u540D"));
      if (t.roomRole) {
        const sub = el("div", "drawer-sub", t.roomRole === "host" ? "\u8054\u673A \xB7 \u670D\u52A1\u7AEF\u526F\u672C" : t.roomRole === "pseudo" ? "\u8054\u673A \xB7 \u4F20\u8C31\u8005\uFF08\u4F2A\u623F\u4E3B\uFF09" : "\u8054\u673A \xB7 \u5DF2\u52A0\u5165\u623F\u95F4");
        sub.style.color = t.roomRole === "host" ? "#7FB6FF" : t.roomRole === "pseudo" ? "#C79BFF" : "#7CFF9B";
        item.appendChild(sub);
      }
      const th = el("div", "drawer-thumb");
      const ph = t.name ? t.name[0] || "?" : "?";
      th.innerHTML = `<div class="ph">${escapeHtml(ph)}</div>`;
      thumbFor(t).then((url) => {
        if (url) {
          th.style.backgroundImage = `url("${url}")`;
          th.innerHTML = "";
        }
      });
      item.appendChild(th);
      attachDrawerItem(item, i);
      list.appendChild(item);
    });
    addAiDrawerItem(list);
  }
  function addAiDrawerItem(list) {
    const item = el("div", "drawer-item ai");
    const box = el("button", "drawer-ai", "AI");
    item.appendChild(box);
    bindClickLong(box, () => openRightPanel("aiChat"), () => openRightPanel("aiSettings"));
    list.appendChild(item);
  }
  function bindClickLong(node, onClick, onLong) {
    let timer = null, longFired = false, sx = 0, sy = 0, down = false;
    if (typeof onLong === "function") node._kbLong = onLong;
    node.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();
      down = true;
      longFired = false;
      sx = e.clientX;
      sy = e.clientY;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (down) {
          longFired = true;
          onLong?.();
        }
      }, 500);
      window.addEventListener("pointermove", mv);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
    });
    const mv = (e) => {
      if (down && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) clearTimeout(timer);
    };
    const cancel = () => {
      down = false;
      clearTimeout(timer);
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
    const up = (e) => {
      if (!down) return;
      const fire = !longFired;
      cancel();
      if (fire) onClick?.();
    };
    node.addEventListener("click", (e) => {
      e.stopPropagation();
    });
  }
  function attachDrawerItem(item, index) {
    let sx = 0, sy = 0, timer = null, armed = false, swiping = false, dragging = false, moved = false, longFired = false, dragTarget = index;
    const onDown = (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      sx = e.clientX;
      sy = e.clientY;
      armed = false;
      swiping = false;
      dragging = false;
      moved = false;
      longFired = false;
      dragTarget = index;
      clearTimeout(timer);
      timer = setTimeout(() => {
        armed = true;
        longFired = true;
        item.style.transition = "transform .09s";
        item.style.transform = "scale(1.06)";
        item.style.zIndex = "5";
      }, 500);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };
    const onMove = (e) => {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
      if (!swiping && !dragging) {
        if (Math.abs(dx) > dp3(8) && Math.abs(dx) > Math.abs(dy) * 0.9) {
          swiping = true;
          clearTimeout(timer);
          armed = false;
          longFired = false;
          item.style.transition = "none";
        } else if (armed && Math.abs(dy) > dp3(8)) {
          dragging = true;
          item.style.transition = "none";
          const h = (item.getBoundingClientRect().height || 80) / (state.fit || 1);
          const idx = clamp(index + Math.round(dy / (state.fit || 1) / h), 0, state.tabs.length - 1);
          dragTarget = idx;
        }
      }
      if (swiping) {
        item.style.transform = `translateX(${dx / (state.fit || 1)}px)`;
      } else if (dragging) {
        const scale = state.fit || 1;
        item.style.transform = `translate(${0}px, ${dy / scale}px) scale(1.06)`;
        const h = item.getBoundingClientRect().height / scale + dp3(4);
        $$("#drawerList .drawer-item").forEach((c, k) => {
          if (c === item) return;
          let ty = 0;
          if (k <= index && k > dragTarget) ty = h;
          if (k >= index && k < dragTarget) ty = -h;
          c.style.transition = "transform .13s";
          c.style.transform = ty ? `translateY(${ty}px)` : "";
        });
      }
    };
    const onUp = (e) => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      const scale = state.fit || 1;
      item.style.transition = "transform .12s";
      const dx = (e.clientX - sx) / scale, dy = (e.clientY - sy) / scale;
      if (dragging) {
        item.style.transform = "";
        item.style.zIndex = "";
        $$("#drawerList .drawer-item").forEach((c) => {
          c.style.transition = "transform .12s";
          c.style.transform = "";
        });
        if (dragTarget !== index) {
          const curId = state.tabs[state.current]?.id;
          const [it] = state.tabs.splice(index, 1);
          state.tabs.splice(clamp(dragTarget, 0, state.tabs.length), 0, it);
          state.current = Math.max(0, state.tabs.findIndex((t2) => t2.id === curId));
          saveTabs();
          renderTabs();
          renderDrawer();
        }
        return;
      }
      if (swiping) {
        item.style.transform = "";
        const need = item.getBoundingClientRect().width / scale * 0.6;
        if (dx <= -need) {
          confirmDeleteTab(index);
          return;
        }
        if (dx >= need) {
          showChartOps(index);
          return;
        }
        return;
      }
      const t = state.tabs[index];
      if (!t) return;
      if (t.roomRole) {
        openRecordForTab(t, { fromPlayPage: false });
        openDrawer(false);
        return;
      }
      if (armed) {
        if (state.framedTab === t.id) {
          state.rightMode = "host";
          openRightPanel("host");
        } else {
          state.framedTab = t.id;
          renderDrawer();
        }
      } else if (state.framedTab === t.id) {
        openRightPanel("host");
      } else if (!dismissOneLevel()) {
        if (longFired) return;
        switchTab(index);
        openDrawer(false);
      }
    };
    item._kbLong = () => {
      const t = state.tabs[index];
      if (!t) return;
      if (t.roomRole) {
        openRecordForTab(t, { fromPlayPage: false });
        openDrawer(false);
        return;
      }
      if (state.framedTab === t.id) {
        state.rightMode = "host";
        openRightPanel("host");
      } else {
        state.framedTab = t.id;
        renderDrawer();
      }
    };
    item.addEventListener("pointerdown", onDown);
  }
  async function confirmDeleteTab(index) {
    const t = state.tabs[index];
    if (!t) return;
    const ok = await confirmDialog("\u5220\u9664\u9879\u76EE", `\u5220\u9664\u300C${t.name || "\u672A\u547D\u540D"}\u300D\uFF1F`, "\u5220\u9664", "\u53D6\u6D88", true);
    if (ok) {
      deleteTab(index);
      if (state.drawerOpen) renderDrawer();
    }
  }
  async function showChartOps(index) {
    const t = state.tabs[index];
    if (!t) return;
    const pick = await showDialog({ title: t.name || "\u672A\u547D\u540D", message: "\u9009\u62E9\u64CD\u4F5C", buttons: [{ label: "\u53D6\u6D88", cls: "plain" }, { label: "\u590D\u5236", cls: "primary" }, { label: "\u5BFC\u51FA\u8C31\u9762", cls: "primary" }] });
    if (pick === "\u590D\u5236") {
      duplicateTab(index);
      if (state.drawerOpen) renderDrawer();
    } else if (pick === "\u5BFC\u51FA\u8C31\u9762") await exportTabAt(index);
  }
  async function exportTabAt(index) {
    const t = state.tabs[index];
    if (!t) return false;
    if (index === state.current) syncCurrentFromInputs();
    const draft = await loadDraftSmart(t.id);
    const meta = tabMeta(t);
    const extraAssets = {};
    try {
      for (const k of await idbKeys(`asset:${t.id}:`)) {
        const b = await idbGet(k);
        if (b) extraAssets[k.slice(`asset:${t.id}:`.length)] = b;
      }
    } catch (_) {
    }
    const ok = await exportWithProgress("\u5BFC\u51FA\u8C31\u9762", `${sanitizeName(t.name || "chart")}.zip`, async (opt) => buildPezBlob(meta, draft?.lines || [], draft?.notes || [], {
      audioBlob: t.music ? await mediaBlob(t.id, "music") : null,
      audioName: t.musicLabel || "",
      imageBlob: t.image ? await mediaBlob(t.id, "image") : null,
      imageName: t.imageLabel || "",
      noiseAreas: draft?.noiseAreas || [],
      videos: draft?.videos || [],
      extraEffects: draft?.extraEffects || "",
      extraAssets,
      ...opt
    }));
    return !!ok;
  }
  async function exportWithProgress(title, filename, buildFn) {
    const root = $("modalRoot");
    root.innerHTML = "";
    root.classList.remove("hidden");
    const card = el("div", "modal-card");
    card.appendChild(el("div", "modal-title", title));
    const body = el("div", "modal-body", "\u51C6\u5907\u5BFC\u51FA\u2026");
    card.appendChild(body);
    const bar = el("div", "modal-progress");
    const fill = el("i");
    bar.appendChild(fill);
    card.appendChild(bar);
    const txt = el("div", "modal-progress-text", "0%");
    card.appendChild(txt);
    const actions = el("div", "modal-actions");
    const cancel = el("button", "modal-btn plain", "\u53D6\u6D88");
    actions.appendChild(cancel);
    card.appendChild(actions);
    root.appendChild(card);
    let cancelled = false;
    cancel.onclick = () => {
      cancelled = true;
      root.classList.add("hidden");
      root.innerHTML = "";
    };
    await new Promise((r) => setTimeout(r, 20));
    try {
      const blob = await buildFn({
        isCancelled: () => cancelled,
        onProgress: (p, label) => {
          if (cancelled) return;
          const pc = Math.round(clamp(p, 0, 1) * 100);
          fill.style.width = pc + "%";
          txt.textContent = pc + "%";
          if (label) body.textContent = label;
        }
      });
      if (cancelled) return false;
      root.classList.add("hidden");
      root.innerHTML = "";
      downloadBlob(blob, filename);
      toast("\u5DF2\u5BFC\u51FA");
      return true;
    } catch (e) {
      if (cancelled || e && (e.cancelled || e.message === "cancelled")) return false;
      root.classList.add("hidden");
      root.innerHTML = "";
      await showDialog({ title: title + "\u5931\u8D25", message: String(e && e.message || e), buttons: ["\u786E\u5B9A"] });
      return false;
    }
  }
  function exportAllLogs() {
    let text = state.log.join("\n") || "\uFF08\u6682\u65E0\u65E5\u5FD7\uFF09";
    const crashes = takeCrashLogs();
    if (crashes.length) {
      text += "\n\n==== \u4E0A\u6B21\u5D29\u6E83 ====\n" + crashes.map((c) => `[${new Date(c.t).toLocaleString()}] ${c.msg}
${c.stack || ""}`).join("\n\n");
    }
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    downloadBlob(blob, "frphi_log.txt");
  }
  function maybeShowPrivacy() {
    if (isPrivacyAccepted()) return;
    const show = async () => {
      let t = typeof window !== "undefined" && window.__FRPHI_PRIVACY__ || "";
      if (!t) {
        try {
          const r = await fetch("assets/privacy_policy.txt");
          if (r.ok) t = await r.text();
        } catch (_) {
        }
      }
      if (!t) t = "FRPHI \u7F51\u9875\u7AEF\u5168\u90E8\u6570\u636E\u4FDD\u5B58\u5728\u672C\u673A\u6D4F\u89C8\u5668\uFF08localStorage / IndexedDB\uFF09\uFF0C\u4E0D\u4F1A\u4E0A\u4F20\u5230\u4EFB\u4F55\u670D\u52A1\u5668\uFF0C\u9664\u975E\u4F60\u4E3B\u52A8\u914D\u7F6E\u5E76\u8C03\u7528 AI \u63A5\u53E3\u3002";
      const pick = await showDialog({
        title: "FRPHI \u9690\u79C1\u653F\u7B56",
        html: `<div style="max-height:46vh;overflow:auto;white-space:pre-wrap">${escapeHtml(t)}</div>`,
        buttons: [{ label: "\u4E0D\u540C\u610F", cls: "plain" }, { label: "\u540C\u610F", cls: "primary" }]
      });
      if (pick === "\u540C\u610F") {
        acceptPrivacy();
        return;
      }
      await showDialog({ title: "FRPHI", message: "\u9700\u8981\u540C\u610F\u9690\u79C1\u653F\u7B56\u540E\u624D\u80FD\u4F7F\u7528 FRPHI\u3002", buttons: ["\u77E5\u9053\u4E86"] });
      await show();
    };
    show();
  }
  function installCrashLog() {
    window.addEventListener("error", (e) => {
      try {
        pushCrashLog({ t: Date.now(), msg: e && e.message || "error", stack: e && e.error && e.error.stack || `${e.filename || ""}:${e.lineno || ""}` });
      } catch (_) {
      }
    });
    window.addEventListener("unhandledrejection", (e) => {
      try {
        const r = e && e.reason;
        pushCrashLog({ t: Date.now(), msg: "unhandledrejection: " + (r && r.message ? r.message : String(r)), stack: r && r.stack || "" });
      } catch (_) {
      }
    });
  }
  function bindPlayBar(elm) {
    let sx = 0, sy = 0, down = false, follow = false, nonFollow = false, startProgress = 0;
    elm.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();
      down = true;
      sx = e.clientX;
      sy = e.clientY;
      follow = false;
      nonFollow = false;
      startProgress = state.view === "play" ? 1 : 0;
      elm.setPointerCapture?.(e.pointerId);
    });
    elm.addEventListener("pointermove", (e) => {
      if (!down) return;
      e.stopPropagation();
      const dx = e.clientX - sx, dy = e.clientY - sy, scale = state.fit || 1;
      const onMain = startProgress < 0.5;
      const rightDir = onMain ? dy > 0 : dy < 0;
      const vertical = Math.abs(dy) > Math.abs(dx);
      if ((Math.abs(dx) > 8 || Math.abs(dy) > 8) && (!rightDir || !vertical)) nonFollow = true;
      if (rightDir && vertical && !nonFollow) follow = true;
    });
    const up = (e) => {
      if (!down) return;
      down = false;
      e.stopPropagation();
      const dx = (e.clientX - sx) / (state.fit || 1), dy = (e.clientY - sy) / (state.fit || 1);
      const onMain = startProgress < 0.5;
      if (!follow || nonFollow) {
        toggleHomePlay();
        return;
      }
      const p = dy / H3;
      const crossed = onMain ? p >= 0.6 : p <= -0.6;
      if (crossed) toggleHomePlay();
    };
    elm.addEventListener("pointerup", up);
    elm.addEventListener("pointercancel", () => {
      down = false;
    });
  }
  function toggleHomePlay() {
    switchHomePlay(state.view === "home");
  }
  function switchHomePlay(toPlay) {
    if (toPlay) {
      syncCurrentFromInputs();
      saveTabs();
      renderPlayList();
      showView("play");
      layoutPlayCover();
      try {
        $("playView").animate([{ transform: "translateY(-100%)" }, { transform: "translateY(0)" }], { duration: 200, easing: "cubic-bezier(.2,.8,.3,1)" });
      } catch (_) {
      }
    } else {
      showHome();
      try {
        $("homeView").animate([{ transform: "translateY(-25%)" }, { transform: "translateY(0)" }], { duration: 180, easing: "ease-out" });
      } catch (_) {
      }
    }
  }
  function openRightPanel(mode) {
    state.rightMode = mode;
    state.rightOpen = true;
    rightPanelToken++;
    renderRightPanel();
    const div = $("drawerDivider"), rp = $("rightPanel");
    div.classList.remove("hidden");
    rp.classList.remove("hidden");
    requestAnimationFrame(() => rp.classList.add("open"));
    renderDrawer();
  }
  function closeRightPanel() {
    if (!state.rightOpen) return;
    state.rightOpen = false;
    const token = ++rightPanelToken;
    const rp = $("rightPanel");
    rp.classList.remove("open");
    setTimeout(() => {
      if (token === rightPanelToken && !state.rightOpen) {
        $("drawerDivider").classList.add("hidden");
        rp.classList.add("hidden");
      }
    }, 170);
  }
  function renderRightPanel() {
    const body = $("rightPanelBody");
    body.innerHTML = "";
    const mode = state.rightMode;
    if (mode === "about") {
      body.appendChild(el("div", "rp-title", "\u7248\u6743\u58F0\u660E \xB7 Credits"));
      const msg = el("div", "rp-msg");
      msg.textContent = "FRPHI \u539F\u521B\u4EE3\u7801\u4EE5 GNU GPL-3.0 \u5F00\u6E90\u3002\n\n\xB7 \u8C31\u9762\u89E3\u6790 / \u5224\u5B9A / \u6E32\u67D3\u8BED\u4E49\u53C2\u8003 Phira\uFF08GPL-3.0\uFF09\u4E0E Re:PhiEdit\uFF08MIT\uFF09\u7B49\u4E0A\u6E38\u9879\u76EE\uFF0C\u5747\u4E3A\u72EC\u7ACB\u5B9E\u73B0\u3002\n\xB7 BPM \u68C0\u6D4B\u7B97\u6CD5\u601D\u8DEF\u53C2\u8003 SoundTouch\uFF08LGPL-2.1\uFF09\u3001aubio\uFF08GPL-3.0\uFF09\u4E0E librosa\uFF08ISC\uFF09\u3002\n\xB7 \u566A\u57DF\u6570\u636E\u8BED\u4E49\u53C2\u8003 Re:PhiEdit Next\uFF08PolyForm Noncommercial 1.0.0\uFF09\uFF0CFRPHI \u72EC\u7ACB\u91CD\u5199\u3002\n\xB7 \u8C31\u9762\u4E2D\u7684\u97F3\u4E50\u3001\u66F2\u7ED8\u7B49\u7D20\u6750\u7248\u6743\u5F52\u5404\u81EA\u6743\u5229\u4EBA\u6240\u6709\u3002\n\n\u7F51\u9875\u7AEF\u4E3A Android \u7248\u7684 1:1 \u79FB\u690D\uFF1A\u903B\u8F91\u821E\u53F0 1600\xD7900\uFF0816:9\uFF09\uFF0C\u6240\u6709\u624B\u52BF\u7531\u9F20\u6807\u5DE6\u952E\u6A21\u62DF\u89E6\u5C4F\u3002";
      body.appendChild(msg);
      const row = el("div", "rp-line");
      const b1 = el("button", "rp-btn", "GPL-3.0");
      const b2 = el("button", "rp-btn", "\u9690\u79C1\u653F\u7B56");
      const b3 = el("button", "rp-btn", "\u5173\u95ED");
      b1.onclick = () => showGpl();
      b2.onclick = () => showPrivacy();
      b3.onclick = () => closeRightPanel();
      row.append(b1, b2, b3);
      body.appendChild(row);
    } else if (mode === "respack") {
      renderResPackPanel(body);
    } else if (mode === "aiChat") {
      renderHomeAi(body);
    } else if (mode === "aiSettings") {
      renderAiSettingsPanel(body);
    } else if (mode === "host" || mode === "client") {
      renderCoopPanel(body, mode);
    } else {
      const isHost = mode === "host";
      body.appendChild(el("div", "rp-title", isHost ? "\u8054\u673A \xB7 \u670D\u52A1\u7AEF" : "\u8054\u673A \xB7 \u52A0\u5165\u623F\u95F4"));
      body.appendChild(el("div", "rp-msg", "\u623F\u95F4\u72B6\u6001\uFF1A\u672A\u8FDE\u63A5\n\u7F51\u9875\u7AEF\u4FDD\u7559\u8054\u673A\u9762\u677F\u4E0E\u64CD\u4F5C\u5165\u53E3\uFF1B\u623F\u95F4\u53D1\u73B0\u4E0E\u76F4\u8FDE\u4F9D\u8D56 Android \u7AEF FRPHI \u7684\u5C40\u57DF\u7F51\u670D\u52A1\u3002"));
      if (isHost) {
        const row2 = el("div", "rp-line");
        row2.style.marginTop = "6px";
        row2.append(el("span", "rp-sub", "\u5BC6\u7801\u4F4D\u6570\uFF1A"));
        for (const n of [2, 4, 6, 8]) {
          const b2 = el("button", "rp-btn small", String(n));
          b2.onclick = () => toast("\u5DF2\u8BBE\u7F6E\u5BC6\u7801\u4F4D\u6570 " + n);
          row2.append(b2);
        }
        body.appendChild(row2);
        const b = el("button", "rp-btn blue", "\u5F00\u623F");
        b.style.marginTop = "8px";
        b.onclick = () => toast("\u7F51\u9875\u7AEF\u672A\u542F\u7528\u8054\u673A\u670D\u52A1");
        body.appendChild(b);
      } else {
        for (const ph of ["\u670D\u52A1\u5668 IP\uFF08\u5982 192.168.1.5\uFF09", "\u7AEF\u53E3", "\u623F\u95F4\u5BC6\u7801"]) {
          const inp = el("input", "rp-box");
          inp.placeholder = ph;
          inp.style.marginTop = "5px";
          body.appendChild(inp);
        }
        const row2 = el("div", "rp-line");
        row2.style.marginTop = "8px";
        const b1 = el("button", "rp-btn blue", "\u52A0\u5165\u623F\u95F4");
        const b2 = el("button", "rp-btn", "\u627E\u623F\u95F4");
        b1.onclick = () => toast("\u7F51\u9875\u7AEF\u672A\u542F\u7528\u8054\u673A\u670D\u52A1");
        b2.onclick = () => toast("\u7F51\u9875\u7AEF\u672A\u542F\u7528\u8054\u673A\u670D\u52A1");
        row2.append(b1, b2);
        body.appendChild(row2);
      }
      const row = el("div", "rp-line");
      row.style.marginTop = "8px";
      const c = el("button", "rp-btn", "\u5173\u95ED");
      c.onclick = () => closeRightPanel();
      row.appendChild(c);
      body.appendChild(row);
    }
  }
  function coopName() {
    try {
      return localStorage.getItem("frphi_coop_name") || "\u7F51\u9875\u7AEF\u73A9\u5BB6";
    } catch (_) {
      return "\u7F51\u9875\u7AEF\u73A9\u5BB6";
    }
  }
  function coopNameSave(v) {
    try {
      localStorage.setItem("frphi_coop_name", String(v || "\u7F51\u9875\u7AEF\u73A9\u5BB6").trim().slice(0, 24));
    } catch (_) {
    }
  }
  function coopChartText() {
    try {
      if (state.view === "record" && state.rec && editor) return JSON.stringify({ m: editor.meta, d: editor.makeDraft() });
      const t = state.tabs[state.current];
      if (!t) return "";
      return JSON.stringify({ m: tabMeta(t), d: loadDraftRaw(t.id) || null });
    } catch (_) {
      return "";
    }
  }
  function applyCoopChart(text, src = "") {
    if (!text || src && Coop.myCid && src === Coop.myCid) return;
    let env;
    try {
      env = JSON.parse(text);
    } catch (_) {
      return;
    }
    if (!env || !env.d) return;
    if (state.view === "record" && state.rec && recordUI && recordUI.applyCoopChart) {
      recordUI.applyCoopChart(env, src);
      return;
    }
    let tab = state.tabs.find((t) => t.roomRole === "client");
    const fresh = !tab;
    if (!tab) {
      tab = { ...defaultTab(), roomRole: "client", createdMs: Date.now() };
      state.tabs.push(tab);
    }
    const m = env.m || {};
    tab.name = m.name || tab.name || "\u8054\u673A\u8C31\u9762";
    tab.composer = m.composer || "";
    tab.charter = m.charter || "";
    tab.level = m.level || "";
    tab.bpm = String(m.bpm ?? 120);
    tab.bpmOffset = String(m.bpmOffsetMs ?? 0);
    tab.speed = String(m.speed ?? 1);
    tab.linePos = String(Math.round(m.linePosPct ?? 60));
    tab.delay = String(m.delayMs ?? 0);
    tab.hLines = String(m.hLines ?? 4);
    tab.vLines = String(m.vLines ?? 8);
    tab.bpmSegments = m.bpmSegments && m.bpmSegments.length > 1 ? m.bpmSegments.map((s) => `${s.startMs}:${s.bpm}`).join("|") : "";
    tab.lastMod = Date.now();
    saveDraftRaw(tab.id, env.d);
    saveTabs();
    renderTabs();
    if (fresh) logEvent("coop", "\u5DF2\u521B\u5EFA\u8054\u673A\u4E34\u65F6\u9879\u76EE");
    if (state.drawerOpen) renderDrawer();
  }
  async function refreshRoomMedia() {
    if (Coop.role !== COOP_ROLE_HOST) return;
    try {
      const tab = state.rec && state.rec.tab ? state.rec.tab : state.tabs[state.current];
      if (!tab) return;
      const music = tab.music ? await mediaBlob(tab.id, "music") : null;
      const image = tab.image ? await mediaBlob(tab.id, "image") : null;
      setRoomMedia({ music, musicLabel: tab.musicLabel || "", image, imageLabel: tab.imageLabel || "" });
    } catch (_) {
    }
  }
  function closeCoopRoom() {
    if (!Coop.isInRoom()) return "\u5F53\u524D\u6CA1\u6709\u8054\u673A\u623F\u95F4";
    leave(true);
    if (state.rec && editor && editor.playMode && recordUI) recordUI.coopStop();
    renderRightPanel();
    renderPlayerWindow();
    return "\u5DF2\u9000\u51FA\u8054\u673A\u623F\u95F4";
  }
  function renderCoopPanel(body, mode) {
    body.appendChild(el("div", "rp-title", mode === "host" ? "\u8054\u673A \xB7 \u670D\u52A1\u7AEF" : "\u8054\u673A \xB7 \u52A0\u5165\u623F\u95F4"));
    if (Coop.isInRoom()) {
      const isHost = Coop.role === COOP_ROLE_HOST;
      body.appendChild(el("div", "rp-msg", (isHost ? `\u623F\u95F4\u5DF2\u5F00 \xB7 \u5BC6\u7801\uFF1A${Coop.password}\uFF08${Coop.password.length} \u4F4D\uFF09` : `\u5DF2\u52A0\u5165\u623F\u95F4\uFF08id=${Coop.myId}\uFF09`) + `
\u73A9\u5BB6 ${Coop.players.length} \u4EBA \xB7 \u540C\u6D4F\u89C8\u5668\u591A\u5F00\u6807\u7B7E\u9875\u5373\u53EF\u8054\u673A\uFF1B\u8DE8\u8BBE\u5907\u8BF7\u586B WebSocket \u4E2D\u7EE7\u5730\u5740\u3002`));
      const list = el("div", "rp-list");
      body.appendChild(list);
      for (const p of Coop.orderedPlayers()) {
        const row2 = el("div", "rp-item" + (p.id === Coop.myId ? " active" : ""));
        row2.appendChild(el("div", "rp-item-name", p.name + (p.id === 0 ? " \xB7 \u623F\u4E3B" : "") + (p.color === 1 ? " \xB7 \u5199\u8C31(\u84DD)" : p.color === 2 ? " \xB7 \u6253\u8C31(\u7EFF)" : "") + (p.confirmed ? " \xB7 \u5DF2\u786E\u8BA4" : "")));
        row2.appendChild(el("div", "rp-item-sub", `id=${p.id}${p.cid === Coop.myCid ? "\uFF08\u6211\uFF09" : ""}`));
        list.appendChild(row2);
      }
      const row = el("div", "rp-line");
      row.style.marginTop = "8px";
      const b1 = el("button", "rp-btn blue", "\u8FDB\u5165\u7F16\u8F91\u9875");
      b1.onclick = () => {
        closeRightPanel();
        const tab = state.tabs.find((t) => t.roomRole === "client") || state.tabs[state.current];
        if (tab) openRecordForTab(tab, { fromPlayPage: false });
      };
      const b2 = el("button", "rp-btn", "\u9000\u51FA\u623F\u95F4");
      b2.onclick = () => {
        closeCoopRoom();
      };
      const b3 = el("button", "rp-btn", "\u5173\u95ED");
      b3.onclick = () => closeRightPanel();
      row.append(b1, b2, b3);
      body.appendChild(row);
      return;
    }
    if (mode === "host") {
      body.appendChild(el("div", "rp-msg", "\u5F00\u623F\u540E\u5176\u4ED6\u6807\u7B7E\u9875/\u8BBE\u5907\u8F93\u5165\u5BC6\u7801\u5373\u53EF\u52A0\u5165\u3002\u8FDB\u5165\u7F16\u8F91\u9875\u540E\u70B9\u300C\u73A9\u5BB6\u5217\u8868\u300D\u53EF\u6846\u84DD\u65B9\uFF08\u5199\u8C31\uFF09/ \u7EFF\u65B9\uFF08\u6253\u8C31\uFF09\u3001\u5F00\u59CB\u300C\u4F60\u5199\u6211\u6253\u300D\u3002"));
      const nameI = el("input", "rp-box");
      nameI.placeholder = "\u623F\u4E3B\u6635\u79F0";
      nameI.value = coopName();
      nameI.style.marginTop = "5px";
      body.appendChild(nameI);
      const relayI = el("input", "rp-box");
      relayI.placeholder = "WebSocket \u4E2D\u7EE7\u5730\u5740\uFF08\u53EF\u9009\uFF0C\u8DE8\u8BBE\u5907\u7528 ws://\u2026\uFF09";
      relayI.style.marginTop = "5px";
      body.appendChild(relayI);
      let digits = 4;
      const row = el("div", "rp-line");
      row.style.marginTop = "6px";
      row.append(el("span", "rp-sub", "\u5BC6\u7801\u4F4D\u6570\uFF1A"));
      const dbtns = [];
      for (const n of [2, 4, 6, 8]) {
        const b = el("button", "rp-btn small" + (n === 4 ? " blue" : ""), String(n));
        b.onclick = () => {
          digits = n;
          dbtns.forEach((x) => x.classList.toggle("blue", x === b));
        };
        dbtns.push(b);
        row.append(b);
      }
      body.appendChild(row);
      const go = el("button", "rp-btn blue", "\u5F00\u623F");
      go.style.marginTop = "8px";
      go.onclick = () => {
        coopNameSave(nameI.value);
        const pw = hostRoom({ name: nameI.value.trim() || coopName(), pwDigits: digits, relay: relayI.value.trim(), chart: coopChartText() });
        if (!pw) {
          toast("\u5F00\u623F\u5931\u8D25\uFF1A\u6D4F\u89C8\u5668\u4E0D\u652F\u6301\u8054\u673A\u901A\u9053");
          return;
        }
        refreshRoomMedia();
        renderRightPanel();
        toast("\u623F\u95F4\u5DF2\u5F00\uFF0C\u5BC6\u7801 " + pw);
      };
      body.appendChild(go);
      const c = el("button", "rp-btn", "\u5173\u95ED");
      c.style.marginTop = "6px";
      c.onclick = () => closeRightPanel();
      body.appendChild(c);
    } else {
      body.appendChild(el("div", "rp-msg", "\u8F93\u5165\u623F\u4E3B\u663E\u793A\u7684\u5BC6\u7801\u52A0\u5165\u623F\u95F4\uFF1B\u6216\u70B9\u300C\u627E\u623F\u95F4\u300D\u81EA\u52A8\u53D1\u73B0\u540C\u6D4F\u89C8\u5668\u7684\u623F\u95F4\u5E76\u5FEB\u901F\u52A0\u5165\u3002"));
      const nameI = el("input", "rp-box");
      nameI.placeholder = "\u6635\u79F0";
      nameI.value = coopName();
      nameI.style.marginTop = "5px";
      body.appendChild(nameI);
      const pwI = el("input", "rp-box");
      pwI.placeholder = "\u623F\u95F4\u5BC6\u7801";
      pwI.style.marginTop = "5px";
      body.appendChild(pwI);
      const relayI = el("input", "rp-box");
      relayI.placeholder = "WebSocket \u4E2D\u7EE7\u5730\u5740\uFF08\u53EF\u9009\uFF09";
      relayI.style.marginTop = "5px";
      body.appendChild(relayI);
      const row = el("div", "rp-line");
      row.style.marginTop = "8px";
      const b1 = el("button", "rp-btn blue", "\u52A0\u5165\u623F\u95F4");
      const b2 = el("button", "rp-btn", "\u627E\u623F\u95F4");
      const b3 = el("button", "rp-btn", "\u5173\u95ED");
      const doJoin = async (pw) => {
        coopNameSave(nameI.value);
        const res = await joinRoom({ pw, name: nameI.value.trim() || coopName(), relay: relayI.value.trim() });
        if (!res.ok) {
          toast("\u52A0\u5165\u5931\u8D25\uFF1A" + (res.msg || "\u672A\u627E\u5230\u623F\u95F4\u6216\u5BC6\u7801\u9519\u8BEF"));
          renderRightPanel();
          return;
        }
        renderRightPanel();
        applyCoopChart(Coop.chartText, "");
        toast("\u5DF2\u52A0\u5165\u623F\u95F4");
      };
      b1.onclick = () => doJoin(pwI.value.trim());
      b2.onclick = async () => {
        toast("\u6B63\u5728\u627E\u623F\u95F4\u2026");
        const found = await discoverRoom(2400, relayI.value.trim());
        if (!found) {
          toast("\u9644\u8FD1\u6CA1\u6709\u627E\u5230\u623F\u95F4");
          return;
        }
        const res = await joinRoom({ pw: found.quickToken, name: nameI.value.trim() || coopName(), relay: relayI.value.trim() });
        if (!res.ok) {
          toast("\u52A0\u5165\u5931\u8D25\uFF1A" + (res.msg || ""));
          return;
        }
        renderRightPanel();
        applyCoopChart(Coop.chartText, "");
        toast("\u5DF2\u5FEB\u901F\u52A0\u5165\uFF1A" + (found.name || "\u623F\u95F4"));
      };
      row.append(b1, b2, b3);
      body.appendChild(row);
      b3.onclick = () => closeRightPanel();
    }
  }
  function renderPlayerWindow() {
    const win = $("playerWindow");
    if (!win) return;
    const open = !!state.playerWinOpen && state.view === "record";
    win.classList.toggle("hidden", !open);
    if (!open) return;
    const inRoom = Coop.isInRoom();
    const me = Coop.me();
    $("pwTitle").textContent = inRoom ? Coop.role === COOP_ROLE_HOST ? "\u73A9\u5BB6\u5217\u8868 \xB7 \u623F\u4E3B" : "\u73A9\u5BB6\u5217\u8868 \xB7 \u5DF2\u52A0\u5165" : "\u73A9\u5BB6\u5217\u8868 \xB7 \u672A\u8054\u673A";
    $("pwStatus").textContent = inRoom ? `\u6211\uFF1Aid=${Coop.myId}${me && me.color === 1 ? "\uFF08\u5199\u8C31 \u84DD\uFF09" : me && me.color === 2 ? "\uFF08\u6253\u8C31 \u7EFF\uFF09" : "\uFF08\u672A\u6846\u4F4F\uFF09"} \xB7 ${Coop.players.length}/9 \u4EBA` + (Coop.gamePaused ? " \xB7 \u5DF2\u6682\u505C" : "") : "\u672A\u8054\u673A\uFF1A\u56DE\u4E3B\u754C\u9762\u53F3\u4FA7\u62BD\u5C49\u5F00\u623F / \u52A0\u5165\u623F\u95F4";
    const list = $("pwList");
    list.innerHTML = "";
    if (inRoom) for (const p of Coop.orderedPlayers()) {
      const row = el("div", "pw-item");
      const dot = el("div", "pw-dot");
      dot.style.background = p.color === 1 ? "#1E88E5" : p.color === 2 ? "#43A047" : "#666";
      row.appendChild(dot);
      row.appendChild(el("div", "pw-name", p.name + (p.id === 0 ? " \xB7 \u623F\u4E3B" : "") + (p.id === Coop.myId ? "\uFF08\u6211\uFF09" : "") + (p.confirmed ? " \xB7 \u5DF2\u786E\u8BA4" : "") + (p.id === Coop.myId ? ` \xB7 id=${p.id}` : "")));
      const mk = (t, cls, fn) => {
        const b = el("button", "pw-btn" + (cls ? " " + cls : ""), t);
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          fn();
          renderPlayerWindow();
        });
        return b;
      };
      row.appendChild(mk("\u84DD", p.color === 1 ? "on-blue" : "", () => setFrame(p.id, 1)));
      row.appendChild(mk("\u7EFF", p.color === 2 ? "on-green" : "", () => setFrame(p.id, 2)));
      if (Coop.role === COOP_ROLE_HOST && p.id !== 0) row.appendChild(mk("\u2715", "danger", () => kickPlayer(p.id)));
      list.appendChild(row);
    }
    const log = $("pwChatLog");
    log.innerHTML = "";
    for (const c of Coop.chatLog.slice(-30)) log.appendChild(el("div", "", `${c.n}\uFF1A${c.d}`));
    log.scrollTop = log.scrollHeight;
    const act = $("pwActions");
    act.innerHTML = "";
    if (inRoom) {
      const isHost = Coop.role === COOP_ROLE_HOST;
      const isBlue = !!(me && me.color === 1);
      const mkA = (t, cls, fn) => {
        const b = el("button", "pw-btn" + (cls ? " " + cls : ""), t);
        b.addEventListener("click", () => {
          fn();
          renderPlayerWindow();
        });
        act.appendChild(b);
      };
      if (isHost || isBlue) mkA(Coop.gameOn ? "\u91CD\u65B0\u5F00\u59CB\u4F60\u5199\u6211\u6253" : "\u5F00\u59CB\u4F60\u5199\u6211\u6253", "on-blue", () => requestStart(state.recPrefs.gameDelaySec ?? 1));
      if (Coop.pendingAsk && !isHost) mkA("\u786E\u8BA4\u5F00\u59CB", "on-blue", () => confirmPlayer());
      if (Coop.gameOn) {
        if (!Coop.gamePaused) mkA("\u6682\u505C", "", () => pauseGame());
        else mkA("\u7EE7\u7EED", "", () => resumeGame());
        mkA("\u505C\u6B62", "danger", () => stopGame());
      }
    }
  }
  function togglePlayerWindow(open) {
    state.playerWinOpen = open === void 0 ? !state.playerWinOpen : !!open;
    renderPlayerWindow();
    return state.playerWinOpen;
  }
  function bindPlayerWindow() {
    $("pwClose").addEventListener("click", () => togglePlayerWindow(false));
    const send = () => {
      const inp = $("pwChatInput");
      const t = inp.value.trim();
      if (!t) return;
      inp.value = "";
      sendChat(t);
      renderPlayerWindow();
    };
    $("pwChatSend").addEventListener("click", send);
    $("pwChatInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        send();
      }
    });
  }
  function bindCoopCallbacks() {
    Coop.cb.onPlayers = () => {
      if (state.rightOpen && (state.rightMode === "host" || state.rightMode === "client")) renderRightPanel();
      renderPlayerWindow();
    };
    Coop.cb.onStatus = (msg) => {
      logEvent("coop", String(msg || ""));
      if (state.rightOpen) renderRightPanel();
    };
    Coop.cb.onChart = (text, remote, src) => {
      applyCoopChart(text, src || "");
    };
    Coop.cb.onChat = () => renderPlayerWindow();
    Coop.cb.onMedia = async (m) => {
      const tab = state.tabs.find((t) => t.roomRole === "client");
      if (!tab) return;
      try {
        if (m.music) {
          await idbPut(`media:${tab.id}:music`, m.music);
          tab.music = `idb:${tab.id}:music`;
          tab.musicLabel = m.musicLabel || "\u623F\u95F4\u97F3\u9891";
        }
        if (m.image) {
          await idbPut(`media:${tab.id}:image`, m.image);
          tab.image = `idb:${tab.id}:image`;
          tab.imageLabel = m.imageLabel || "\u623F\u95F4\u80CC\u666F";
        }
        saveTabs();
        if (state.view === "record" && state.rec && state.rec.tabId === tab.id && !(editor && editor.playMode) && !Coop.gameOn && !Coop.pendingAsk) openRecordForTab(tab, { fromPlayPage: false });
      } catch (_) {
      }
    };
    Coop.cb.onJoinErr = (msg) => {
      toast("\u52A0\u5165\u5931\u8D25\uFF1A" + msg);
      if (state.rightOpen) renderRightPanel();
    };
    Coop.cb.onAskStart = (delay) => {
      toast("\u623F\u4E3B\u8BF7\u6C42\u5F00\u59CB\u300C\u4F60\u5199\u6211\u6253\u300D");
      confirmDialog("\u4F60\u5199\u6211\u6253", `\u623F\u4E3B\u8BF7\u6C42\u5F00\u59CB\u300C\u4F60\u5199\u6211\u6253\u300D\uFF08\u5EF6\u8FDF ${delay}s\uFF09\u3002\u63A5\u53D7\u5417\uFF1F`, "\u63A5\u53D7", "\u62D2\u7EDD", false).then((ok) => {
        if (ok) confirmPlayer();
      });
    };
    Coop.cb.onStart = (delay) => {
      const doStart = () => {
        if (!Coop.isInRoom()) return;
        if (recordUI) recordUI.coopStart(0);
        renderPlayerWindow();
      };
      const wait = Math.max(0, Math.round((+delay || 0) * 1e3));
      setTimeout(() => {
        if (state.view === "record" && state.rec) {
          doStart();
          return;
        }
        const tab = state.tabs.find((t) => t.roomRole === "client") || state.tabs[state.current];
        if (!tab) return;
        Promise.resolve(openRecordForTab(tab, { fromPlayPage: false })).then(doStart, doStart);
      }, wait);
    };
    Coop.cb.onStop = () => {
      if (recordUI) recordUI.coopStop();
      renderPlayerWindow();
    };
    Coop.cb.onPause = () => {
      if (recordUI) recordUI.coopPause();
      renderPlayerWindow();
    };
    Coop.cb.onResume = () => {
      if (recordUI) recordUI.coopResume();
      renderPlayerWindow();
    };
    Coop.cb.onClosed = (msg) => {
      if (recordUI && state.rec) recordUI.coopStop();
      renderPlayerWindow();
      if (state.rightOpen) renderRightPanel();
      if (msg) toast(msg);
    };
  }
  function parseInfoYml(text) {
    const out = {};
    for (const line of String(text || "").split(/\r?\n/)) {
      if (!line || line.startsWith("#") || /^[\s\t]/.test(line)) continue;
      const i = line.indexOf(":");
      if (i <= 0) continue;
      out[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    }
    return out;
  }
  async function importResPackZip(file) {
    if (!window.JSZip) {
      toast("\u7F3A\u5C11 ZIP \u89E3\u6790\u5E93");
      return false;
    }
    let zip;
    try {
      zip = await window.JSZip.loadAsync(file);
    } catch (_) {
      await showDialog({ title: "\u5BFC\u5165\u8D44\u6E90\u5305\u5931\u8D25", message: "\u4E0D\u662F\u6709\u6548\u7684 zip \u6587\u4EF6\u3002", buttons: ["\u786E\u5B9A"] });
      return false;
    }
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    const infoName = names.find((n) => n.replace(/\\/g, "/").split("/").pop().toLowerCase() === "info.yml");
    if (!infoName) {
      await showDialog({ title: "\u5BFC\u5165\u8D44\u6E90\u5305\u5931\u8D25", message: "\u538B\u7F29\u5305\u91CC\u7F3A\u5C11 info.yml\uFF08\u4E0D\u662F Phira \u8D44\u6E90\u5305\uFF09\u3002", buttons: ["\u786E\u5B9A"] });
      return false;
    }
    const baseDir = infoName.replace(/\\/g, "/").split("/").slice(0, -1).join("/");
    const info = parseInfoYml(await zip.files[infoName].async("string"));
    const findFile = (fname) => names.find((n) => n.replace(/\\/g, "/") === (baseDir ? baseDir + "/" : "") + fname) || names.find((n) => n.replace(/\\/g, "/").split("/").pop().toLowerCase() === fname.toLowerCase());
    const want = ["click.png", "hold.png", "flick.png", "drag.png", "click_mh.png", "hold_mh.png", "flick_mh.png", "drag_mh.png", "hit_fx.png"];
    const images = {};
    const missing = [];
    for (const f of want) {
      const n = findFile(f);
      if (n) images[f.replace(".png", "")] = await zip.files[n].async("blob");
      else if (!f.includes("_mh")) missing.push(f);
    }
    if (missing.length) {
      await showDialog({ title: "\u5BFC\u5165\u8D44\u6E90\u5305\u5931\u8D25", message: "\u8D44\u6E90\u5305\u7F3A\u5C11\u5FC5\u8981\u8D34\u56FE\uFF1A" + missing.join("\u3001"), buttons: ["\u786E\u5B9A"] });
      return false;
    }
    const sounds = {};
    for (const s of ["click", "drag", "flick"]) for (const ext of ["ogg", "wav", "mp3"]) {
      const n = findFile(s + "." + ext);
      if (n) {
        sounds[s] = await zip.files[n].async("blob");
        break;
      }
    }
    const id = uid();
    for (const [k, b] of Object.entries(images)) await idbPut(`respack:${id}:${k}.png`, b);
    for (const [k, b] of Object.entries(sounds)) await idbPut(`respack:${id}:${k}.sound`, b);
    const hitFx = info.hitFx ? String(info.hitFx).match(/-?\d+/g) : null;
    const rp = {
      id,
      name: info.name || file.name.replace(/\.[^.]+$/, ""),
      author: info.author || "",
      hitFxCols: hitFx ? +hitFx[0] : 8,
      hitFxRows: hitFx ? +hitFx[1] : 7,
      hitFxDurationMs: Math.round((parseFloat(info.hitFxDuration) || 0.5) * 1e3),
      hitFxScale: parseFloat(info.hitFxScale) || 1
    };
    const meta = loadResPackMeta();
    meta.list.push(rp);
    meta.active = id;
    saveResPackMeta(meta);
    await applyResPackById(id);
    toast("\u5DF2\u5BFC\u5165\u5E76\u4F7F\u7528\u8D44\u6E90\u5305\uFF1A" + rp.name);
    return true;
  }
  async function applyResPackById(id) {
    const meta = loadResPackMeta();
    meta.active = id || "";
    saveResPackMeta(meta);
    if (!id) {
      await editor.applyResPack(null);
      return;
    }
    const rp = meta.list.find((x) => x.id === id);
    if (!rp) return;
    const images = {}, sounds = {};
    for (const k of await idbKeys(`respack:${id}:`)) {
      const b = await idbGet(k);
      if (!b) continue;
      const name = k.slice(`respack:${id}:`.length);
      if (name.endsWith(".png")) images[name.slice(0, -4)] = b;
      else if (name.endsWith(".sound")) sounds[name.slice(0, -6)] = b;
    }
    await editor.applyResPack({ name: rp.name, images, sounds, hitFxCols: rp.hitFxCols, hitFxRows: rp.hitFxRows, hitFxDurationMs: rp.hitFxDurationMs, hitFxScale: rp.hitFxScale });
  }
  async function respackOps(rp) {
    const pick = await showDialog({ title: rp.name, message: "\u8D44\u6E90\u5305\u64CD\u4F5C", buttons: ["\u53D6\u6D88", "\u5BFC\u51FA\u8D44\u6E90\u5305", "\u5220\u9664"] });
    if (pick === "\u5BFC\u51FA\u8D44\u6E90\u5305") {
      const zip = new window.JSZip();
      const info = `name: ${rp.name}
author: ${rp.author || ""}
hitFx: [${rp.hitFxCols}, ${rp.hitFxRows}]
hitFxDuration: ${(rp.hitFxDurationMs || 500) / 1e3}
hitFxScale: ${rp.hitFxScale || 1}
`;
      zip.file("info.yml", info);
      for (const k of await idbKeys(`respack:${rp.id}:`)) {
        const b = await idbGet(k);
        if (!b) continue;
        const name = k.slice(`respack:${rp.id}:`.length);
        zip.file(name.endsWith(".sound") ? name.slice(0, -6) + ".ogg" : name, b);
      }
      const blob = await zip.generateAsync({ type: "blob" });
      downloadBlob(blob, sanitizeName(rp.name) + ".zip");
      toast("\u5DF2\u5BFC\u51FA\u8D44\u6E90\u5305");
    } else if (pick === "\u5220\u9664") {
      await idbDelPrefix(`respack:${rp.id}:`);
      const meta = loadResPackMeta();
      meta.list = meta.list.filter((x) => x.id !== rp.id);
      if (meta.active === rp.id) meta.active = "";
      saveResPackMeta(meta);
      if (!meta.active) await editor.applyResPack(null);
      renderRightPanel();
    }
  }
  function renderResPackPanel(body) {
    body.appendChild(el("div", "rp-title", "\u8D44\u6E90\u5305"));
    const meta = loadResPackMeta();
    body.appendChild(el("div", "rp-msg", meta.list.length ? "\u70B9\u6761\u76EE\u5207\u6362\u4F7F\u7528\uFF1B\u957F\u6309\u6761\u76EE\u53EF\u5BFC\u51FA / \u5220\u9664\u3002\u81EA\u5B9A\u4E49\u8D44\u6E90\u5305\u4F1A\u66FF\u6362\u7F16\u8F91\u4E0E\u6253\u6B4C\u65F6\u7684\u8D34\u56FE\u3001\u6253\u51FB\u7279\u6548\u4E0E\u97F3\u6548\u3002" : "\u5F53\u524D\u4F7F\u7528\u5185\u7F6E\u8D34\u56FE\u4E0E\u97F3\u6548\u3002\u53EF\u5BFC\u5165 Phira \u8D44\u6E90\u5305 zip\uFF08info.yml + click/hold/flick/drag(+_mh).png + hit_fx.png + \u97F3\u6548\uFF09\u3002"));
    const list = el("div", "rp-list");
    body.appendChild(list);
    const row0 = el("div", "rp-item" + (!meta.active ? " active" : ""));
    row0.appendChild(el("div", "rp-item-name", "\u5185\u7F6E\u8D44\u6E90\u5305"));
    row0.appendChild(el("div", "rp-item-sub", meta.active ? "\u70B9\u51FB\u4F7F\u7528" : "\u4F7F\u7528\u4E2D"));
    row0.onclick = async () => {
      await applyResPackById("");
      renderRightPanel();
    };
    list.appendChild(row0);
    for (const rp of meta.list) {
      const row2 = el("div", "rp-item" + (meta.active === rp.id ? " active" : ""));
      row2.appendChild(el("div", "rp-item-name", rp.name));
      row2.appendChild(el("div", "rp-item-sub", `${rp.author || "\u672A\u77E5\u4F5C\u8005"} \xB7 ${meta.active === rp.id ? "\u4F7F\u7528\u4E2D" : "\u70B9\u51FB\u4F7F\u7528"}`));
      row2.onclick = async () => {
        await applyResPackById(rp.id);
        renderRightPanel();
      };
      bindClickLong(row2, () => {
      }, () => respackOps(rp));
      list.appendChild(row2);
    }
    const row = el("div", "rp-line");
    row.style.marginTop = "8px";
    const b1 = el("button", "rp-btn blue", "\u5BFC\u5165\u8D44\u6E90\u5305");
    const b2 = el("button", "rp-btn", "\u50CF\u7D20\u753B\u677F");
    const b3 = el("button", "rp-btn", "\u5173\u95ED");
    b1.onclick = async () => {
      const f = await pickFile(".zip,.respack,application/zip");
      if (f) {
        const ok = await importResPackZip(f);
        if (ok) renderRightPanel();
      }
    };
    b2.onclick = () => openPixelBoardFlow();
    b3.onclick = () => closeRightPanel();
    row.append(b1, b2, b3);
    body.appendChild(row);
    body.appendChild(el("div", "rp-sub", "\u50CF\u7D20\u753B\u677F\uFF1A\u753B\u7B14 / \u6A61\u76AE / \u6CB9\u6F06\u6876 / \u5438\u8272\u3001\u5F62\u72B6\u3001\u8272\u73AF+RGB+\u900F\u660E\u5EA6\u3001\u591A\u56FE\u5C42\u3001\u64A4\u9500\u91CD\u505A\u3001\u6846\u9009\u590D\u5236/\u7C98\u8D34/\u7F29\u653E\uFF1B\u4FDD\u5B58\u540E\u6210\u4E3A\u5F53\u524D\u8D44\u6E90\u5305\u7684\u8D34\u56FE\u8986\u76D6\u3002"));
  }
  async function openPixelBoardFlow() {
    const keys = ["click", "hold", "flick", "drag", "click_mh", "hold_mh", "flick_mh", "drag_mh", "hit_fx"];
    const labels = keys.map((k) => PIXEL_TEX_LABELS[k]);
    const pick = await showDialog({ title: "\u50CF\u7D20\u753B\u677F", message: "\u9009\u62E9\u8981\u7F16\u8F91\u7684\u8D34\u56FE\uFF08\u4FDD\u5B58\u540E\u5199\u5165\u5F53\u524D\u8D44\u6E90\u5305\uFF09", buttons: ["\u53D6\u6D88", ...labels] });
    if (!pick || pick === "\u53D6\u6D88") return;
    const file = keys[labels.indexOf(pick)];
    if (!file) return;
    const meta = loadResPackMeta();
    const activeId = meta.active || "";
    let blob = null;
    try {
      if (activeId) blob = await idbGet(`respack:${activeId}:${file}.png`);
    } catch (_) {
    }
    const builtin = (window.__FRPHI_TEX__ || {})[file] || "";
    const board = openPixelBoard({
      file,
      label: PIXEL_TEX_LABELS[file],
      blob: blob || void 0,
      dataUrl: blob ? void 0 : builtin,
      maxSide: file === "hit_fx" ? 0 : 0
    });
    window.__frphiPixelBoard = board;
    const res = await board.done;
    if (!res) return;
    if (!window.frphi) window.frphi = {};
    window.frphi.lastPixelResult = { file: res.file, width: res.width, height: res.height, size: res.blob.size };
    let m = loadResPackMeta();
    let rp = m.list.find((x) => x.id === (m.active || ""));
    if (!rp) {
      rp = { id: uid(), name: "\u50CF\u7D20\u753B\u677F\u8D44\u6E90\u5305", author: "\u50CF\u7D20\u753B\u677F", hitFxCols: 8, hitFxRows: 7, hitFxDurationMs: 230, hitFxScale: 0.9 };
      m.list.push(rp);
    }
    await idbPut(`respack:${rp.id}:${res.file}.png`, res.blob);
    m.active = rp.id;
    saveResPackMeta(m);
    await applyResPackById(rp.id);
    renderRightPanel();
    toast("\u5DF2\u4FDD\u5B58\u5230\u8D44\u6E90\u5305\uFF1A" + rp.name);
  }
  function renderAiSettingsPanel(body) {
    body.appendChild(el("div", "rp-title", "AI \u63A5\u53E3\u8BBE\u7F6E"));
    const list = loadAiEndpoints();
    const active = loadAiActiveIndex();
    body.appendChild(el("div", "rp-msg", "\u70B9\u6761\u76EE\u9009\u7528\u63A5\u53E3\uFF1B\u957F\u6309\u7F16\u8F91\uFF08\u5730\u5740 / Key / \u6A21\u578B / \u4EBA\u8BBE\uFF09\uFF1B\u672A\u586B Key \u65F6\u81EA\u52A8\u8D70\u672C\u5730\u8282\u62CD\u5F15\u64CE\u79BB\u7EBF\u5199\u8C31\u3002"));
    const box = el("div", "rp-list");
    body.appendChild(box);
    list.forEach((ep, i) => {
      const row2 = el("div", "rp-item" + (i === active ? " active" : ""));
      row2.appendChild(el("div", "rp-item-name", ep.name + (i === active ? "\uFF08\u4F7F\u7528\u4E2D\uFF09" : "")));
      row2.appendChild(el("div", "rp-item-sub", (ep.baseUrl || "\u672A\u586B\u5730\u5740") + " \xB7 " + (ep.model || "") + (ep.apiKey ? " \xB7 \u5DF2\u586B Key" : " \xB7 \u672A\u586B Key") + (ep.persona ? " \xB7 \u81EA\u5B9A\u4E49\u4EBA\u8BBE" : "")));
      row2.onclick = () => {
        saveAiEndpoints(list, i);
        renderRightPanel();
        toast("\u5DF2\u9009\u7528\uFF1A" + ep.name);
      };
      bindClickLong(row2, () => {
      }, () => openAiEndpointEditor(i));
      box.appendChild(row2);
    });
    const row = el("div", "rp-line");
    row.style.marginTop = "8px";
    const add = el("button", "rp-btn blue", "\u65B0\u5EFA\u63A5\u53E3");
    const close = el("button", "rp-btn", "\u5173\u95ED");
    add.onclick = () => openAiEndpointEditor(-1);
    close.onclick = () => closeRightPanel();
    row.append(add, close);
    body.appendChild(row);
  }
  function openAiEndpointEditor(index) {
    const list = loadAiEndpoints();
    const active = loadAiActiveIndex();
    const ep = index >= 0 ? list[index] : { name: `\u81EA\u5B9A\u4E49 ${list.length}`, baseUrl: "", apiKey: "", model: "gpt-4o-mini", persona: "" };
    const root = $("modalRoot");
    root.innerHTML = "";
    root.classList.remove("hidden");
    const card = el("div", "modal-card");
    card.appendChild(el("div", "modal-title", index >= 0 ? "\u7F16\u8F91\u63A5\u53E3" : "\u65B0\u5EFA\u63A5\u53E3"));
    const mkInput = (label, val, ph, multi) => {
      card.appendChild(el("div", "modal-body", label));
      const t = el(multi ? "textarea" : "input");
      t.style.cssText = "width:100%;margin-top:4px;border:1px solid #D0D5DD;border-radius:8px;padding:8px;font-size:13px;user-select:text;-webkit-user-select:text";
      t.value = val || "";
      t.placeholder = ph || "";
      if (multi) t.rows = 4;
      card.appendChild(t);
      return t;
    };
    const nameI = mkInput("\u540D\u79F0", ep.name, "");
    const urlI = mkInput("\u63A5\u53E3\u5730\u5740\uFF08OpenAI \u517C\u5BB9\uFF0C\u2026/v1\uFF09", ep.baseUrl, "https://api.deepseek.com/v1");
    const keyI = mkInput("API Key", ep.apiKey, "sk-\u2026");
    const modelI = mkInput("\u6A21\u578B", ep.model, "deepseek-chat");
    const personaI = mkInput("\u4EBA\u8BBE\uFF08\u81EA\u5B9A\u4E49\u7CFB\u7EDF\u63D0\u793A\u8BCD\uFF0C\u53EF\u7559\u7A7A\uFF09", ep.persona, "", true);
    const actions = el("div", "modal-actions");
    const del = el("button", "modal-btn plain", index > 0 ? "\u5220\u9664" : "\u6E05\u7A7A");
    const cancel = el("button", "modal-btn plain", "\u53D6\u6D88");
    const ok = el("button", "modal-btn primary", "\u4FDD\u5B58");
    actions.append(del, cancel, ok);
    card.appendChild(actions);
    root.appendChild(card);
    const close = () => {
      root.classList.add("hidden");
      root.innerHTML = "";
    };
    cancel.onclick = close;
    ok.onclick = () => {
      const n = { ...ep, name: nameI.value.trim() || ep.name, baseUrl: urlI.value.trim().replace(/\/+$/, ""), apiKey: keyI.value.trim(), model: modelI.value.trim() || "gpt-4o-mini", persona: personaI.value };
      if (index >= 0) list[index] = n;
      else list.push(n);
      saveAiEndpoints(list, index >= 0 ? active : list.length - 1);
      close();
      renderRightPanel();
      toast("\u5DF2\u4FDD\u5B58\u63A5\u53E3");
    };
    del.onclick = () => {
      if (index > 0) {
        list.splice(index, 1);
        saveAiEndpoints(list, clamp(active >= index ? active - 1 : active, 0, list.length - 1));
      } else {
        list[0] = { ...OFFICIAL_AI };
        saveAiEndpoints(list, 0);
      }
      close();
      renderRightPanel();
    };
  }
  async function generateSong(secs, bpm) {
    const tab = state.tabs[state.current];
    if (!tab) return "\u5F53\u524D\u6CA1\u6709\u9879\u76EE";
    syncCurrentFromInputs();
    const wav = synthToneWav(secs, bpm);
    await setProjectMusic(tab, wav, `AI \u751F\u6210\u6B4C\u66F2\uFF08${secs}\u79D2\uFF09`);
    saveTabs();
    renderTabs();
    if (state.drawerOpen) renderDrawer();
    return `\u5DF2\u751F\u6210 ${secs} \u79D2\u7684\u7B80\u5355\u65CB\u5F8B\uFF08BPM ${bpm}\uFF09\uFF0C\u5E76\u8BBE\u4E3A\u5F53\u524D\u9879\u76EE\u7684\u97F3\u4E50\u3002`;
  }
  function applyMeta(obj) {
    const tab = state.tabs[state.current];
    if (!tab) return null;
    syncCurrentFromInputs();
    const map = { name: "editName", composer: "editComposer", charter: "editCharter", level: "editLevel", bpm: "editBpm", bpmOffset: "editBpmOffset", speed: "editSpeed", linePos: "editLinePos", delay: "editDelay", hLines: "editHLines", vLines: "editVLines" };
    const changed = [];
    for (const [k, id] of Object.entries(map)) if (obj[k] !== void 0 && obj[k] !== null && $(id)) {
      $(id).value = String(obj[k]);
      changed.push(k);
    }
    if (!changed.length) return null;
    if (obj.bpm !== void 0) tab.bpmSegments = "";
    syncCurrentFromInputs();
    saveTabs();
    renderTabs();
    restoreTab(tab);
    return `\u5DF2\u4FEE\u6539\uFF1A${changed.join("\u3001")}`;
  }
  async function showGpl() {
    let txt = "GNU GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007\n\nFRPHI \u539F\u521B\u4EE3\u7801\u4EE5 GPL-3.0 \u5F00\u6E90\u3002\u5B8C\u6574\u8BB8\u53EF\u8BC1\u6587\u672C\u89C1 Android \u9879\u76EE app/src/main/res/raw/gpl3.txt \u6216 https://www.gnu.org/licenses/gpl-3.0.txt";
    await showDialog({ title: "GNU GPL-3.0", html: `<div style="white-space:pre-wrap">${escapeHtml(txt)}</div>`, buttons: ["\u5173\u95ED"], doc: true });
  }
  async function showPrivacy() {
    let t = typeof window !== "undefined" && window.__FRPHI_PRIVACY__ || "";
    if (!t) {
      try {
        const r = await fetch("assets/privacy_policy.txt");
        if (r.ok) t = await r.text();
      } catch (_) {
      }
    }
    if (t) {
      await showDialog({ title: "FRPHI \u9690\u79C1\u653F\u7B56", html: `<div style="white-space:pre-wrap">${escapeHtml(t)}</div>`, buttons: ["\u5173\u95ED"], doc: true });
      return;
    }
    await showDialog({ title: "FRPHI \u9690\u79C1\u653F\u7B56", message: "\u7F51\u9875\u7AEF\u5168\u90E8\u6570\u636E\u4FDD\u5B58\u5728\u672C\u673A\u6D4F\u89C8\u5668\uFF08localStorage / IndexedDB\uFF09\uFF0C\u4E0D\u4F1A\u4E0A\u4F20\u5230\u4EFB\u4F55\u670D\u52A1\u5668\uFF0C\u9664\u975E\u4F60\u4E3B\u52A8\u914D\u7F6E\u5E76\u8C03\u7528 AI \u63A5\u53E3\u3002", buttons: ["\u5173\u95ED"] });
  }
  var agentUndo = [];
  function pushAgentUndo(label, fn) {
    agentUndo.push({ label, fn });
    while (agentUndo.length > 10) agentUndo.shift();
  }
  function applyMetaAgent(fields) {
    const t = state.tabs[state.current];
    if (!t) return null;
    const o = {};
    if (fields.name !== void 0) o.name = String(fields.name);
    if (fields.composer !== void 0) o.composer = String(fields.composer);
    if (fields.charter !== void 0) o.charter = String(fields.charter);
    if (fields.level !== void 0) o.level = String(fields.level);
    if (fields.bpm !== void 0) {
      const v = +fields.bpm;
      if (v > 20 && v < 1e3) o.bpm = trimNum(v);
    }
    if (fields.speed !== void 0) {
      const v = +fields.speed;
      if (v > 0.05 && v < 100) o.speed = trimNum(v);
    }
    if (fields.linePos !== void 0) o.linePos = String(clamp(Math.round(+fields.linePos) || 60, 0, 100));
    if (fields.delay !== void 0) o.delay = String(clamp(Math.round(+fields.delay) || 0, -2e3, 2e3));
    if (fields.bpmOffset !== void 0) o.bpmOffset = String(round3(clamp(+fields.bpmOffset || 0, -6e4, 6e4)));
    if (fields.hLines !== void 0) o.hLines = String(clamp(Math.round(+fields.hLines) || 4, 1, 16));
    if (fields.vLines !== void 0) o.vLines = String(clamp(Math.round(+fields.vLines) || 8, 1, 32));
    if (!Object.keys(o).length) return null;
    const text = applyMeta(o);
    return text;
  }
  function removeTabKeepFiles(i) {
    const curId = state.tabs[state.current]?.id;
    const [removed] = state.tabs.splice(i, 1);
    if (!state.tabs.length) {
      state.current = 0;
      clearInputs();
    } else {
      let cur = state.current;
      if (i < cur) cur--;
      else if (i === cur) cur = Math.min(cur, state.tabs.length - 1);
      state.current = clamp(cur, 0, state.tabs.length - 1);
      restoreTab(state.tabs[state.current]);
    }
    saveTabs();
    renderTabs();
    if (state.drawerOpen) renderDrawer();
    return removed;
  }
  async function runProjectCmd(cmd) {
    const act = cmd.action || "";
    if (act === "new") {
      syncCurrentFromInputs();
      const t = defaultTab();
      state.tabs.push(t);
      state.current = state.tabs.length - 1;
      restoreTab(t);
      saveTabs();
      renderTabs();
      if (state.drawerOpen) renderDrawer();
      pushAgentUndo("\u65B0\u5EFA\u9879\u76EE", () => {
        removeTabKeepFiles(state.tabs.findIndex((x) => x.id === t.id));
      });
      return "\u5DF2\u65B0\u5EFA\u4E00\u4E2A\u7A7A\u9879\u76EE";
    }
    if (act === "copy") {
      const src = state.tabs[state.current];
      if (!src) return "\u5F53\u524D\u6CA1\u6709\u9879\u76EE";
      syncCurrentFromInputs();
      const before = new Set(state.tabs.map((t) => t.id));
      duplicateTab(state.current);
      const created = state.tabs.find((t) => !before.has(t.id));
      if (created) pushAgentUndo(`\u590D\u5236\u9879\u76EE\u300C${created.name || "\u672A\u547D\u540D"}\u300D`, () => {
        removeTabKeepFiles(state.tabs.findIndex((x) => x.id === created.id));
      });
      return `\u5DF2\u590D\u5236\u9879\u76EE\u300C${src.name || "\u672A\u547D\u540D"}\u300D`;
    }
    if (act === "delete_all") {
      if (!state.tabs.length) return "\u5F53\u524D\u6CA1\u6709\u9879\u76EE";
      const snap = state.tabs.slice();
      const cur = state.current;
      for (const t of snap) {
        const d = await loadDraftSmart(t.id);
        if (d) snapDrafts.set(t.id, d);
      }
      syncCurrentFromInputs();
      state.tabs = [];
      state.current = 0;
      clearInputs();
      saveTabs();
      renderTabs();
      if (state.drawerOpen) renderDrawer();
      pushAgentUndo(`\u6E05\u7A7A\u6240\u6709\u9879\u76EE\uFF08${snap.length} \u4E2A\uFF09`, () => {
        state.tabs = snap.slice();
        state.current = clamp(cur, 0, Math.max(0, snap.length - 1));
        saveTabs();
        renderTabs();
        if (state.tabs.length) restoreTab(state.tabs[state.current]);
        if (state.drawerOpen) renderDrawer();
      });
      return `\u5DF2\u6E05\u7A7A\u6240\u6709\u9879\u76EE\uFF08${snap.length} \u4E2A\uFF0C\u53EF\u64A4\u56DE\uFF09`;
    }
    if (act === "delete_except" || act === "keep") {
      let names = Array.isArray(cmd.names) ? cmd.names.map(String) : cmd.name ? [String(cmd.name)] : [state.tabs[state.current]?.name || ""];
      if (!names.length) return "\u6CA1\u6709\u6307\u5B9A\u8981\u4FDD\u7559\u7684\u9879\u76EE";
      const victims = state.tabs.map((t, i) => ({ t, i })).filter(({ t }) => !names.includes(t.name));
      if (!victims.length) return "\u6CA1\u6709\u9700\u8981\u5220\u9664\u7684\u9879\u76EE";
      syncCurrentFromInputs();
      const saved = [];
      for (const { t, i } of victims) saved.push({ t, i, draft: await loadDraftSmart(t.id) });
      for (const { t, i } of victims.sort((a, b) => b.i - a.i)) removeTabKeepFiles(i);
      pushAgentUndo(`\u5220\u9664 ${victims.length} \u4E2A\u9879\u76EE`, () => {
        for (const s of saved.sort((a, b) => a.i - b.i)) {
          state.tabs.splice(clamp(s.i, 0, state.tabs.length), 0, s.t);
          if (s.draft) saveDraftRaw(s.t.id, s.draft);
        }
        saveTabs();
        renderTabs();
        if (state.tabs.length) restoreTab(state.tabs[clamp(state.current, 0, state.tabs.length - 1)]);
        if (state.drawerOpen) renderDrawer();
      });
      return `\u5DF2\u5220\u9664 ${victims.length} \u4E2A\u9879\u76EE\uFF08\u4FDD\u7559 ${names.join("\u3001")}\uFF09`;
    }
    if (act === "delete") {
      const byId = String(cmd.id || ""), byName = String(cmd.name || "");
      let idx = byId ? state.tabs.findIndex((t) => t.id === byId) : -1;
      if (idx < 0 && byName) idx = state.tabs.findIndex((t) => t.name === byName);
      if (idx < 0) return "\u6CA1\u627E\u5230\u8BE5\u9879\u76EE";
      syncCurrentFromInputs();
      const target = state.tabs[idx];
      const draft = await loadDraftSmart(target.id);
      const prevCur = state.current;
      removeTabKeepFiles(idx);
      pushAgentUndo(`\u5220\u9664\u9879\u76EE\u300C${target.name || "\u672A\u547D\u540D"}\u300D`, () => {
        state.tabs.splice(clamp(idx, 0, state.tabs.length), 0, target);
        if (draft) saveDraftRaw(target.id, draft);
        state.current = clamp(prevCur, 0, state.tabs.length - 1);
        saveTabs();
        renderTabs();
        restoreTab(state.tabs[state.current]);
        if (state.drawerOpen) renderDrawer();
      });
      return `\u5DF2\u5220\u9664\u9879\u76EE\u300C${target.name || "\u672A\u547D\u540D"}\u300D\uFF08\u53EF\u64A4\u56DE\uFF09`;
    }
    if (act === "export") {
      const t = state.tabs[state.current];
      if (!t) return "\u5F53\u524D\u6CA1\u6709\u9879\u76EE";
      const ok = await exportTabAt(state.current);
      return ok ? `\u5DF2\u5BFC\u51FA\u300C${t.name || "\u672A\u547D\u540D"}\u300D\u8C31\u9762\uFF08\u6D4F\u89C8\u5668\u5DF2\u5F00\u59CB\u4E0B\u8F7D\uFF09` : "\u5BFC\u51FA\u5DF2\u53D6\u6D88";
    }
    return null;
  }
  var snapDrafts = /* @__PURE__ */ new Map();
  function homeAgentCtx() {
    return {
      applyMeta: async (fields) => applyMetaAgent(fields),
      setSetting: (k, v) => {
        state.recPrefs[k] = v;
        saveRecPrefs();
        return true;
      },
      roomOp: async (action) => {
        if (action === "open") {
          openRightPanel(state.tabs.length ? "host" : "client");
          return "\u5DF2\u6253\u5F00\u8054\u673A\u9762\u677F";
        }
        if (action === "close") return typeof closeCoopRoom === "function" ? closeCoopRoom() : "\u5F53\u524D\u6CA1\u6709\u8054\u673A\u623F\u95F4";
        return null;
      },
      projectOp: (cmd) => runProjectCmd(cmd),
      generateSong: (secs, bpm) => generateSong(secs, bpm),
      clearChat: async () => {
        const h = loadAiChat();
        h.length = 0;
        saveAiChat(h);
        clearAiMemory();
        if (state.rightOpen) renderRightPanel();
      },
      undoAgent: () => {
        const top = agentUndo.pop();
        if (!top) return "\u6CA1\u6709\u53EF\u64A4\u56DE\u7684 AI \u64CD\u4F5C";
        top.fn();
        return "\u5DF2\u64A4\u56DE\uFF1A" + top.label;
      }
    };
  }
  function renderHomeAi(body) {
    body.appendChild(el("div", "rp-title", "AI \u52A9\u624B"));
    const list = el("div", "rp-chat-list");
    body.appendChild(list);
    const history = loadAiChat();
    const repaint = () => {
      list.innerHTML = "";
      if (!history.length) list.appendChild(el("div", "rp-msg bot", "\u6211\u662F FRPHI \u7684 AI \u52A9\u624B\u3002\u4E3B\u9875\u4E0E\u7F16\u8F91\u9875\u5171\u7528\u540C\u4E00\u4EFD\u804A\u5929\u8BB0\u5F55\u3002\n\u672A\u914D\u7F6E\u63A5\u53E3\u65F6\u652F\u6301\uFF1A\u300C\u751F\u6210\u6B4C\u66F2 30 \u79D2 120bpm\u300D\u300C\u628A BPM \u6539\u6210 140\u300D\u300C\u66F2\u540D\u6539\u6210 xxx\u300D\uFF1B\u914D\u7F6E\u63A5\u53E3\u540E\u53EF\u76F4\u63A5\u5BF9\u8BDD\uFF0C\u8FDB\u7F16\u8F91\u9875\u540E\u53EF\u5199\u8C31/\u6539\u8C31/\u52A0\u5173\u952E\u5E27/\u5BFC\u51FA\u3002"));
      for (const [mine, text] of history) list.appendChild(el("div", "rp-msg " + (mine ? "mine" : "bot"), text));
      list.scrollTop = list.scrollHeight;
    };
    repaint();
    const input = el("input", "rp-box");
    input.placeholder = "\u7ED9 AI \u53D1\u6D88\u606F\u2026";
    input.style.marginTop = "6px";
    const row = el("div", "rp-line");
    row.style.marginTop = "6px";
    const send = el("button", "rp-btn blue", "\u53D1\u9001");
    const settings = el("button", "rp-btn", "\u63A5\u53E3\u8BBE\u7F6E");
    const clear = el("button", "rp-btn", "\u6E05\u7A7A");
    const song = el("button", "rp-btn", "\u751F\u6210\u6B4C\u66F2");
    row.append(send, settings, clear, song);
    body.append(input, row);
    const doSend = async (preset) => {
      const text = String(preset !== void 0 ? preset : input.value).trim();
      if (!text) return;
      if (preset === void 0) input.value = "";
      history.push([true, text]);
      saveAiChat(history);
      repaint();
      let reply = "\uFF08AI \u5F15\u64CE\u672A\u5C31\u7EEA\uFF09";
      if (recordUI) {
        try {
          reply = await recordUI.aiSendHome(text, { history: history.slice(0, -1), list, generateSong, applyMeta, agentCtx: homeAgentCtx() });
        } catch (e) {
          reply = "\u5904\u7406\u5931\u8D25\uFF1A" + (e && e.message ? e.message : e);
        }
      }
      history.push([false, reply]);
      saveAiChat(history);
      repaint();
    };
    send.onclick = () => doSend();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        doSend();
      }
    });
    settings.onclick = () => {
      state.rightMode = "aiSettings";
      renderRightPanel();
    };
    clear.onclick = async () => {
      if (await confirmDialog("\u6E05\u7A7A\u804A\u5929\u8BB0\u5F55", "\u6E05\u7A7A\u5168\u90E8 AI \u804A\u5929\u8BB0\u5F55\u4E0E\u672C\u5730\u8BB0\u5FC6\uFF08memory.md\uFF09\uFF1F", "\u6E05\u7A7A", "\u53D6\u6D88", true)) {
        history.length = 0;
        saveAiChat(history);
        clearAiMemory();
        repaint();
      }
    };
    song.onclick = async () => {
      const s = await showDialog({ title: "AI \u751F\u6210\u6B4C\u66F2", input: { label: "\u65F6\u957F\uFF08\u79D2\uFF0C5~180\uFF09", value: "30" }, buttons: ["\u53D6\u6D88", "\u786E\u5B9A"] });
      if (s === null) return;
      const b = await showDialog({ title: "AI \u751F\u6210\u6B4C\u66F2", input: { label: "BPM\uFF0840~240\uFF09", value: "120" }, buttons: ["\u53D6\u6D88", "\u786E\u5B9A"] });
      if (b === null) return;
      await doSend(`\u751F\u6210\u6B4C\u66F2 ${clamp(parseInt(s, 10) || 30, 5, 180)} \u79D2 ${clamp(parseFloat(b) || 120, 40, 240)}bpm`);
    };
  }
  function renderPlayList() {
    const list = $("playList");
    if (!list) return;
    list.innerHTML = "";
    const stride = dp3(100);
    const plus = el("div", "play-item plus");
    plus.appendChild(el("span", "plus-sign", "\uFF0B"));
    plus.addEventListener("click", () => importFile(true));
    list.appendChild(plus);
    state.playTabs.forEach((c, i) => {
      const score = getScore(c.id);
      const item = el("div", "play-item");
      const left = el("div", "pi-left");
      left.appendChild(el("div", "pi-name", c.name || "\u672A\u547D\u540D"));
      if (c.level) left.appendChild(el("div", "pi-level", c.level));
      const mid = el("div", "pi-mid");
      const right = el("div", "pi-right");
      if (score >= 0) {
        const [grade, color] = playGrade(score);
        const g = el("div", "pi-grade", grade);
        g.style.color = color;
        right.appendChild(g);
        right.appendChild(el("div", "pi-score", String(score).padStart(7, "0")));
      }
      item.append(left, mid, right);
      attachPlayItem(item, i);
      list.appendChild(item);
    });
    const n = state.playTabs.length;
    if (state.selectedPlayIndex >= n) state.selectedPlayIndex = n ? n - 1 : -1;
    updatePlaySelection();
  }
  function playGrade(score) {
    if (score >= 1e6) return ["\u03C6", "#FFD54F"];
    if (score < 7e5) return ["F", "#9AA0A6"];
    if (score < 82e4) return ["C", "#FF8A65"];
    if (score < 88e4) return ["B", "#81C784"];
    if (score < 92e4) return ["A", "#64B5F6"];
    if (score < 96e4) return ["S-", "#BA68C8"];
    return ["S", "#BA68C8"];
  }
  function attachPlayItem(item, index) {
    let timer = null, sx = 0, sy = 0, down = false, longFired = false;
    item.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();
      down = true;
      longFired = false;
      sx = e.clientX;
      sy = e.clientY;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!down) return;
        longFired = true;
        const c = state.playTabs[index];
        if (!c) return;
        confirmDialog("\u5220\u9664\u66F2\u5B50", `\u5220\u9664\u300C${c.name || "\u672A\u547D\u540D"}\u300D\uFF1F`, "\u5220\u9664", "\u53D6\u6D88", true).then((ok) => {
          if (!ok) return;
          state.playTabs.splice(index, 1);
          savePlayStore();
          purgeTabFiles(c.id);
          state.selectedPlayIndex = -1;
          renderPlayList();
        });
      }, 500);
    });
    const move = (e) => {
      if (down && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) clearTimeout(timer);
    };
    const up = () => {
      if (!down) return;
      down = false;
      clearTimeout(timer);
      if (!longFired) selectPlayItem(index, true);
    };
    item.addEventListener("pointermove", move);
    item.addEventListener("pointerup", up);
    item.addEventListener("pointercancel", () => {
      down = false;
      clearTimeout(timer);
    });
  }
  function selectPlayItem(index, smooth) {
    const sc = $("playListScroll");
    const stride = dp3(100);
    const top = index * stride;
    if (smooth) sc.scrollTo({ top, behavior: "smooth" });
    else sc.scrollTop = top;
    state.selectedPlayIndex = index;
    updatePlaySelection();
  }
  function updatePlaySelection() {
    const sc = $("playListScroll");
    const stride = dp3(100);
    const items = $$("#playList .play-item").slice(1);
    const n = state.playTabs.length;
    let idx = n <= 0 ? -1 : clamp(Math.floor((sc.scrollTop + 3) / stride), 0, n - 1);
    state.selectedPlayIndex = idx;
    items.forEach((v, i) => v.classList.toggle("selected", i === idx));
  }
  async function startSelectedChart() {
    const c = state.playTabs[state.selectedPlayIndex];
    if (!c) {
      toast("\u5148\u70B9\u300C\uFF0B\u300D\u5BFC\u5165\u4E00\u9996\u66F2\u5B50");
      return;
    }
    syncCurrentFromInputs();
    saveTabs();
    await openRecordForTab(c, { fromPlayPage: true, autoManualPlay: true });
  }
  function showPlayView() {
    showView("play");
    applyCompatSidebars();
    applySideBarVisibility();
    renderPlayList();
    layoutPlayCover();
    const sc = $("playListScroll");
    if (sc && state.playTabs.length && sc.scrollTop === 0) {
    }
    updatePlaySelection();
  }
  function restorePlayImages() {
    (async () => {
      const cover = await idbGet("play:cover");
      if (cover) {
        if (state.playCoverUrl) URL.revokeObjectURL(state.playCoverUrl);
        state.playCoverUrl = URL.createObjectURL(cover);
        $("playCover").style.backgroundImage = `url("${state.playCoverUrl}")`;
      }
      const bg = await idbGet("play:bg");
      if (bg) {
        if (state.playBgUrl) URL.revokeObjectURL(state.playBgUrl);
        state.playBgUrl = URL.createObjectURL(bg);
        $("playBg").style.backgroundImage = `url("${state.playBgUrl}")`;
      }
    })();
  }
  async function trimTransparentBlob(file) {
    try {
      const bmp = await new Promise((res, rej) => {
        const im = new Image();
        const u = URL.createObjectURL(file);
        im.onload = () => {
          URL.revokeObjectURL(u);
          res(im);
        };
        im.onerror = () => {
          URL.revokeObjectURL(u);
          rej(new Error("img"));
        };
        im.src = u;
      });
      const w = bmp.naturalWidth, h = bmp.naturalHeight;
      if (!w || !h) return file;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const x = c.getContext("2d");
      x.drawImage(bmp, 0, 0);
      let d;
      try {
        d = x.getImageData(0, 0, w, h).data;
      } catch (_) {
        return file;
      }
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
        if (d[(y * w + xx) * 4 + 3] > 8) {
          if (xx < x0) x0 = xx;
          if (xx > x1) x1 = xx;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      if (x1 < x0 || y1 < y0) return file;
      if (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1) return file;
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
      const c2 = document.createElement("canvas");
      c2.width = cw;
      c2.height = ch;
      c2.getContext("2d").drawImage(bmp, x0, y0, cw, ch, 0, 0, cw, ch);
      const blob = await new Promise((res) => c2.toBlob((b) => res(b), "image/png"));
      return blob || file;
    } catch (_) {
      return file;
    }
  }
  async function pickPlayImage(kind) {
    const file0 = await pickFile("image/*");
    if (!file0) return;
    const file = await trimTransparentBlob(file0);
    const key = kind === "cover" ? "play:cover" : "play:bg";
    await idbPut(key, file);
    const url = URL.createObjectURL(file);
    if (kind === "cover") {
      if (state.playCoverUrl) URL.revokeObjectURL(state.playCoverUrl);
      state.playCoverUrl = url;
      $("playCover").style.backgroundImage = `url("${url}")`;
    } else {
      if (state.playBgUrl) URL.revokeObjectURL(state.playBgUrl);
      state.playBgUrl = url;
      $("playBg").style.backgroundImage = `url("${url}")`;
    }
    savePlayStore();
  }
  async function resetPlayImage(kind) {
    const key = kind === "cover" ? "play:cover" : "play:bg";
    await idbDel(key);
    if (kind === "cover") {
      if (state.playCoverUrl) URL.revokeObjectURL(state.playCoverUrl);
      state.playCoverUrl = null;
      $("playCover").style.backgroundImage = "";
    } else {
      if (state.playBgUrl) URL.revokeObjectURL(state.playBgUrl);
      state.playBgUrl = null;
      $("playBg").style.backgroundImage = "";
    }
    savePlayStore();
    toast(kind === "cover" ? "\u5DF2\u6062\u590D\u9ED8\u8BA4\u5C01\u9762" : "\u5DF2\u6062\u590D\u9ED8\u8BA4\u80CC\u666F");
  }
  function bindPlayTwoFingerReset() {
    const pv = $("playView");
    const ptrs = /* @__PURE__ */ new Map();
    let timer = null;
    const cancel = () => {
      clearTimeout(timer);
      timer = null;
    };
    pv.addEventListener("pointerdown", (e) => {
      if (state.view !== "play") return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, target: e.target });
      if (ptrs.size >= 2 && !timer) {
        const first = Array.from(ptrs.values())[0];
        const kind = first.target && first.target.closest && first.target.closest("#playCover") ? "cover" : "bg";
        timer = setTimeout(() => {
          timer = null;
          resetPlayImage(kind);
          ptrs.clear();
        }, 500);
      }
    });
    const up = (e) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) cancel();
    };
    pv.addEventListener("pointerup", up);
    pv.addEventListener("pointercancel", up);
    pv.addEventListener("pointerleave", up);
  }
  function bindHomeTwoFingerSwipe() {
    const hv = $("homeView");
    const ptrs = /* @__PURE__ */ new Map();
    let startX = null, consumed = false;
    const avgX = () => {
      let s = 0;
      for (const p of ptrs.values()) s += p.x;
      return s / Math.max(1, ptrs.size);
    };
    hv.addEventListener("pointerdown", (e) => {
      if (state.view !== "home") return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        startX = avgX();
        consumed = false;
      } else if (ptrs.size > 2) {
        startX = avgX();
        consumed = true;
      }
    });
    hv.addEventListener("pointermove", (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;
      if (ptrs.size !== 2 || startX === null || consumed) return;
      const dx = (avgX() - startX) / (state.fit || 1);
      const th = dp3(70);
      if (Math.abs(dx) >= th && state.tabs.length > 1) {
        const dir = dx < 0 ? 1 : -1;
        const next = clamp(state.current + dir, 0, state.tabs.length - 1);
        consumed = true;
        if (next !== state.current) {
          syncCurrentFromInputs();
          switchTab(next);
          logEvent("ui", `\u53CC\u6307\u6A2A\u6ED1\u5207\u6362\u9879\u76EE \u2192 ${next}`);
        }
      }
    });
    const up = (e) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) {
        startX = null;
        consumed = false;
      }
    };
    hv.addEventListener("pointerup", up);
    hv.addEventListener("pointercancel", up);
    hv.addEventListener("pointerleave", up);
  }
  var cali = {
    active: false,
    started: false,
    finished: false,
    total: 10,
    deltas: [],
    usedDips: /* @__PURE__ */ new Set(),
    nodes: [],
    startCtx: 0,
    firstDipPos: 1600,
    cycleMs: 2e3,
    beatMs: 400,
    fallMs: 900,
    audioLagMs: 0,
    flashAt: 0,
    fx: [],
    raf: null,
    tapRaf: null
  };
  function resizeCalibCanvas(fit) {
    const c = $("calibCanvas");
    if (!c) return;
    const eff = clamp((fit || state.fit) * (window.devicePixelRatio || 1), 0.5, 3);
    const w = Math.max(320, Math.round(W3 * eff)), h = Math.max(180, Math.round(H3 * eff));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
  }
  function caliCleanup() {
    cali.active = false;
    if (cali.raf) cancelAnimationFrame(cali.raf);
    cali.raf = null;
    for (const n of cali.nodes) {
      try {
        n.stop();
      } catch (_) {
      }
      try {
        n.disconnect();
      } catch (_) {
      }
    }
    cali.nodes = [];
    cali.fx = [];
  }
  function caliPosMs() {
    if (!audio.ctx) return 0;
    let ct = audio.ctx.currentTime;
    try {
      const ts = audio.ctx.getOutputTimestamp ? audio.ctx.getOutputTimestamp() : null;
      if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
        const est = ts.contextTime + (performance.now() - ts.performanceTime) / 1e3;
        if (Math.abs(est - ct) < 0.3) ct = est;
      }
    } catch (_) {
    }
    return Math.max(0, (ct - cali.startCtx) * 1e3);
  }
  function caliScheduleTone(when, durMs, freq, vol) {
    const ctx = audio.ctx;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const dur = durMs / 1e3;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 4e-3);
    g.gain.setValueAtTime(vol, Math.max(when + 4e-3, when + dur - 0.03));
    g.gain.linearRampToValueAtTime(0, when + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + dur + 0.02);
    cali.nodes.push(osc, g);
  }
  function caliScheduleAll() {
    const ctx = audio.ensure();
    if (!ctx) return;
    const start = ctx.currentTime + 0.18;
    cali.startCtx = start;
    cali.nodes = [];
    for (let round = 0; round < 30; round++) {
      const base = start + round * 2;
      for (let k = 0; k < 4; k++) caliScheduleTone(base + k * 0.4, 45, 1200, 0.3);
      caliScheduleTone(base + 1.6, 130, 1800, 0.45);
    }
    cali.finished = false;
    cali.deltas = [];
    cali.usedDips.clear();
    cali.audioLagMs = 0;
    cali.flashAt = 0;
    cali.fx = [];
    $("txtCalibDesc").textContent = "\u8DDF\u7740\u8282\u594F\u300C\u55D2\u55D2\u55D2\u55D2\u2014\u6EF4\u300D\uFF0C\u542C\u5230\u300C\u6EF4\u300D\u5C31\u70B9\u4E00\u4E0B\u5C4F\u5E55\u3002\u524D\u51E0\u4E0B\u97F3\u7B26\u53EF\u80FD\u6BD4\u58F0\u97F3\u65E9\u5230\u7EBF\uFF08\u8033\u673A\u8F93\u51FA\u5EF6\u8FDF\uFF09\uFF0C\u51E0\u6B21\u4E4B\u540E\u4F1A\u81EA\u52A8\u5BF9\u9F50\u3002";
    $("txtCalibProgress").textContent = `0 / ${cali.total}`;
    $("txtCalibResult").textContent = "";
    $("btnCalibApply").classList.add("hidden");
  }
  function startCalibration() {
    audio.ensure();
    caliCleanup();
    cali.active = true;
    cali.started = true;
    caliScheduleAll();
    if (cali.tapRaf) cancelAnimationFrame(cali.tapRaf);
    cali.tapRaf = requestAnimationFrame(caliDraw);
  }
  function caliDraw() {
    if (!cali.active) return;
    const c = $("calibCanvas"), ctx = c.getContext("2d");
    const s = c.width / W3;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.fillStyle = "#0B0E15";
    ctx.fillRect(0, 0, W3, H3);
    const jy = H3 * 0.72;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, jy);
    ctx.lineTo(W3, jy);
    ctx.stroke();
    const real = performance.now();
    if (cali.fx.length && editor.sheets.hitFx) {
      const sheet = editor.sheets.hitFx, fw = sheet.naturalWidth / 8, fh = sheet.naturalHeight / 7, total = 56;
      for (let k = cali.fx.length - 1; k >= 0; k--) {
        const f = cali.fx[k], age = real - f.at;
        if (age > 460) {
          cali.fx.splice(k, 1);
          continue;
        }
        const idx = clamp(Math.floor(age * total / 460), 0, 55), col = idx % 8, row = Math.floor(idx / 8), size = dp3(150) * 0.9;
        ctx.drawImage(sheet, col * fw, row * fh, fw, fh, f.x - size / 2, f.y - size / 2, size, size);
      }
    }
    const since = real - cali.flashAt;
    if (cali.flashAt && since < 260) {
      const a = 1 - since / 260;
      ctx.fillStyle = `rgba(0,229,255,${(a * 110 / 255).toFixed(3)})`;
      ctx.fillRect(0, jy - dp3(10), W3, dp3(20));
    }
    if (cali.started) {
      const now = caliPosMs();
      const pxPerMs = H3 * 0.55 / cali.fallMs;
      const cycleIdx = Math.floor((now - cali.firstDipPos) / cali.cycleMs);
      const tap = editor.assets.click;
      for (let cc = cycleIdx - 1; cc <= cycleIdx + 1; cc++) {
        const dipAt = cali.firstDipPos + cc * cali.cycleMs;
        const hitAt = dipAt;
        const dt = hitAt - now;
        if (dt < -150 || dt > cali.fallMs + 60) continue;
        const y = jy - dt * pxPerMs;
        if (y < -dp3(40) || y > jy + dp3(30)) continue;
        const alpha = dt < 0 ? clamp(1 - -dt / 150, 0, 1) : 1;
        if (tap) {
          const tw = W3 * 0.1317, th = tw * tap.naturalHeight / tap.naturalWidth;
          ctx.globalAlpha = alpha;
          ctx.drawImage(tap, W3 / 2 - tw / 2, y - th / 2, tw, th);
          ctx.globalAlpha = 1;
        }
      }
      ctx.fillStyle = "rgba(255,255,255,0.333)";
      ctx.beginPath();
      ctx.arc(0, jy, dp3(3), 0, Math.PI * 2);
      ctx.arc(W3, jy, dp3(3), 0, Math.PI * 2);
      ctx.fill();
    }
    cali.tapRaf = requestAnimationFrame(caliDraw);
  }
  function caliOnTap(x, y) {
    if (cali.finished || !cali.started) return;
    const real = performance.now();
    cali.flashAt = real;
    cali.fx.push({ x, y, at: real });
    if (cali.fx.length > 10) cali.fx.shift();
    audio.playSfx("cali_hit", null, 1);
    const pos = caliPosMs();
    const first = cali.firstDipPos, cyc = cali.cycleMs, early = 300, late = 600;
    const k = Math.round((pos - first) / cyc);
    const dipPos = first + k * cyc;
    const d = pos - dipPos;
    if (d < -early || d > late) return;
    if (cali.usedDips.has(dipPos)) return;
    if (cali.deltas.length >= cali.total) return;
    cali.usedDips.add(dipPos);
    cali.deltas.push(d);
    const sorted = cali.deltas.slice().sort((a, b) => a - b);
    const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    cali.audioLagMs = clamp(med, 0, 400);
    $("txtCalibProgress").textContent = `${cali.deltas.length} / ${cali.total}`;
    $("txtCalibResult").textContent = `\u6700\u8FD1\u4E00\u6B21\uFF1A${d >= 0 ? "+" : ""}${Math.round(d)} ms`;
    if (cali.deltas.length >= cali.total) caliFinish();
  }
  function caliFinish() {
    cali.finished = true;
    cali.started = false;
    const sorted = cali.deltas.slice().sort((a, b) => a - b);
    const median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    const v = clamp(Math.trunc(median), -500, 500);
    const lo = Math.min(...cali.deltas), hi = Math.max(...cali.deltas);
    $("txtCalibDesc").textContent = "\u6821\u51C6\u5B8C\u6210";
    $("txtCalibResult").textContent = `\u5EFA\u8BAE\u5EF6\u8FDF\uFF1A${v} ms\uFF08${cali.total} \u6B21\u4E2D\u4F4D\u6570\uFF0C\u8303\u56F4 ${Math.round(lo)} ~ ${Math.round(hi)}\uFF09`;
    $("btnCalibApply").textContent = `\u5E94\u7528 ${v} ms`;
    $("btnCalibApply").classList.remove("hidden");
    cali.answer = v;
  }
  async function openRecordForTab(tab, opts) {
    await recordUI.openRecord(tab, opts || {});
  }
  function saveTabMetaFromEditor(meta) {
    const rec = state.rec;
    if (!rec) return;
    const t = rec.tab || state.tabs.find((x) => x.id === rec.tabId) || state.playTabs.find((x) => x.id === rec.tabId);
    if (!t) return;
    if (meta) {
      t.bpm = String(trimNum(meta.bpm || 120));
      t.bpmOffset = String(trimNum(meta.bpmOffsetMs || 0));
      t.hLines = String(meta.hLines || 4);
      t.vLines = String(meta.vLines || 8);
      t.speed = String(trimNum(meta.speed || 1));
      t.level = meta.level ?? t.level;
      t.name = meta.name ?? t.name;
      t.composer = meta.composer ?? t.composer;
      t.charter = meta.charter ?? t.charter;
      t.delay = String(meta.delayMs ?? t.delay);
      t.bpmSegments = meta.bpmSegments && meta.bpmSegments.length > 1 ? meta.bpmSegments.map((s) => `${s.startMs}:${s.bpm}`).join("|") : "";
    }
    t.lastMod = Date.now();
    saveTabs();
    savePlayStore();
  }
  async function boot() {
    loadRecPrefs();
    loadScores();
    audio = new AudioEngine();
    const callbacks = {};
    editor = new Editor($("recordCanvas"), audio, callbacks);
    await editor.loadAssets();
    recordUI = initRecordUI(editor, audio, {
      openRecordForTab,
      saveTabMetaFromEditor,
      showView,
      showHome,
      showPlayView,
      renderTabs,
      renderPlayList,
      restoreTab,
      refreshHome: () => {
        if (state.tabs[state.current]) restoreTab(state.tabs[state.current]);
        renderTabs();
      },
      applyCompatSidebars,
      applySideBarVisibility,
      getCurrentTab: () => state.tabs[state.current],
      exportCurrentProject: () => {
      },
      scheduleCoopChart: () => {
        scheduleChart(coopChartText);
        refreshRoomMedia();
      },
      togglePlayerWindow: (open) => togglePlayerWindow(open)
    });
    Object.assign(callbacks, recordUI.callbacks);
    bindPlayerWindow();
    bindCoopCallbacks();
    window.addEventListener("resize", fitStage);
    fitStage();
    installCrashLog();
    const had = loadTabs();
    if (!had) state.tabs.push(defaultTab());
    const playStore = loadPlayStore();
    cleanupOrphans();
    applyCompatSidebars();
    applySideBarVisibility();
    $("sideBar").style.opacity = state.recPrefs.hideSideBars ? "0" : "1";
    $("sideBarRight").style.opacity = state.recPrefs.hideSideBars ? "0" : "1";
    $("sideBarRightPlay").style.opacity = state.recPrefs.hideSideBars ? "0" : "1";
    if (state.tabs.length) {
      state.current = clamp(state.current, 0, state.tabs.length - 1);
      restoreTab(state.tabs[state.current]);
    } else clearInputs();
    renderTabs();
    renderDrawer();
    showView("home");
    maybeShowPrivacy();
    try {
      const rm = loadResPackMeta();
      if (rm.active) await applyResPackById(rm.active);
    } catch (_) {
    }
    restorePlayImages();
    restorePlayBgCoverFromStore(playStore);
    bindDragScroll($("homeScroll"), (t) => t.closest("input,button,.drawer-panel,.right-panel,.side-bar-touch,.fab"));
    for (const [id, key] of Object.entries(HOME_FIELDS)) {
      const e = $(id);
      e.addEventListener("input", () => {
        syncCurrentFromInputs();
        const chip = $$("#tabBar .tab-chip")[state.current];
        if (chip) chip.textContent = state.tabs[state.current]?.name || "\u672A\u547D\u540D";
      });
    }
    $("btnPickMusic").addEventListener("click", onPickMusic);
    $("btnPickImage").addEventListener("click", onPickImage);
    $("btnImport").addEventListener("click", () => importFile(false));
    $("btnStart").addEventListener("click", () => {
      syncCurrentFromInputs();
      if (!state.tabs.length) {
        toast("\u5148\u70B9\u4E0A\u9762\u7684 \uFF0B \u65B0\u5EFA\u4E00\u4E2A\u9879\u76EE");
        return;
      }
      openRecordForTab(state.tabs[state.current], { fromPlayPage: false });
    });
    $("btnDetectBpm").addEventListener("click", detectBpmForTab);
    $("btnCalibrate").addEventListener("click", () => {
      cali.answer = null;
      showView("calib");
      resizeCalibCanvas(state.fit);
      startCalibration();
    });
    $("sideBarTouch").addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      const sy = e.clientY;
      let opened = false;
      const mv = (ev) => {
        if (!state.drawerOpen && Math.abs(ev.clientY - sy) > dp3(6)) {
          openDrawer(true);
          opened = true;
        }
      };
      const up = () => {
        window.removeEventListener("pointermove", mv);
        window.removeEventListener("pointerup", up);
        if (!state.drawerOpen) openDrawer(true);
      };
      window.addEventListener("pointermove", mv);
      window.addEventListener("pointerup", up);
    });
    $("drawerScrim").addEventListener("click", () => {
      if (!dismissOneLevel()) openDrawer(false);
    });
    $("drawerPanel").addEventListener("click", (e) => {
      if (!e.target.closest(".drawer-item")) {
        if (!dismissOneLevel()) openDrawer(false);
      }
    });
    $("drawerScroll").addEventListener("wheel", (e) => {
      $("drawerScroll").scrollTop += e.deltaY;
    }, { passive: true });
    bindPlayBar($("sideBarRightTouch"));
    bindPlayBar($("sideBarRightPlayTouch"));
    let snapTimer = null;
    $("playListScroll").addEventListener("scroll", () => {
      updatePlaySelection();
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => {
        const sc = $("playListScroll");
        const stride = dp3(100);
        const maxTop = Math.max(0, sc.scrollHeight - sc.clientHeight);
        const idx = clamp(Math.round(sc.scrollTop / stride), 0, state.playTabs.length);
        const target = Math.min(maxTop, idx * stride);
        if (Math.abs(sc.scrollTop - target) > 3) sc.scrollTo({ top: target, behavior: "smooth" });
      }, 140);
    }, { passive: true });
    $("playListScroll").addEventListener("wheel", (e) => {
      e.preventDefault();
      $("playListScroll").scrollTop += e.deltaY;
    }, { passive: false });
    $("btnPlayStart").addEventListener("click", startSelectedChart);
    bindLongPressEl($("playCover"), () => pickPlayImage("cover"));
    bindPlayTwoFingerReset();
    bindHomeTwoFingerSwipe();
    bindPlayBgLongPress();
    $("calibView").addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      const r = $("calibCanvas").getBoundingClientRect();
      caliOnTap((e.clientX - r.left) / r.width * W3, (e.clientY - r.top) / r.height * H3);
    });
    $("btnCalibApply").addEventListener("click", () => {
      const v = cali.answer ?? 0;
      cali.active = false;
      if (cali.tapRaf) cancelAnimationFrame(cali.tapRaf);
      caliCleanup();
      syncCurrentFromInputs();
      const tab = state.tabs[state.current];
      if (tab) {
        tab.delay = String(v);
        saveTabs();
        restoreTab(tab);
      }
      showView("home");
      showHome();
    });
    $("btnCalibRetry").addEventListener("click", () => startCalibration());
    $("btnCalibBack").addEventListener("click", () => {
      cali.active = false;
      cali.started = false;
      if (cali.tapRaf) {
        cancelAnimationFrame(cali.tapRaf);
        cali.tapRaf = null;
      }
      caliCleanup();
      showView("home");
      showHome();
    });
    document.addEventListener("contextmenu", (e) => e.preventDefault());
    document.addEventListener("mousedown", (e) => {
      if (e.button === 1) e.preventDefault();
    });
    const unlock = () => {
      audio.ensure();
    };
    window.addEventListener("pointerdown", unlock, { capture: true, once: false });
    logEvent("boot", "FRPHI Web \u542F\u52A8\u5B8C\u6210");
    window.frphi = {
      state,
      editor,
      audio,
      recordUI,
      openRecordForTab,
      showHome,
      switchHomePlay,
      cali,
      pickPlayImage,
      importPez,
      applyImported,
      buildPezBlob,
      generateSong,
      applyMeta,
      applyResPackById,
      resetPlayImage,
      openPixelBoard,
      openPixelBoardFlow,
      homeAgentCtx,
      runProjectCmd: (cmd) => homeAgentCtx().projectOp(cmd),
      coop: Coop,
      Coop,
      renderCoopPanel,
      renderPlayerWindow,
      togglePlayerWindow,
      applyCoopChart,
      hostRoom,
      joinRoom,
      closeCoopRoom,
      renderRightPanel,
      openRightPanel,
      coopOps: { setFrame, confirmPlayer, requestStart, pauseGame, resumeGame, stopGame, kickPlayer, sendChat, discoverRoom },
      refreshRoomMedia
    };
  }
  function restorePlayBgCoverFromStore(playStore) {
  }
  function bindPlayBgLongPress() {
    const pv = $("playView");
    let timer = null, down = false, sx = 0, sy = 0, fired = false;
    pv.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (state.view !== "play") return;
      if (e.target.closest(".play-cover,.play-item,#btnPlayStart,.side-bar,.side-bar-touch")) return;
      down = true;
      fired = false;
      sx = e.clientX;
      sy = e.clientY;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (down) {
          fired = true;
          pickPlayImage("bg");
        }
      }, 500);
    });
    pv.addEventListener("pointermove", (e) => {
      if (down && (Math.abs(e.clientX - sx) > dp3(10) / (state.fit || 1) || Math.abs(e.clientY - sy) > dp3(10) / (state.fit || 1))) {
        clearTimeout(timer);
      }
    });
    const up = () => {
      down = false;
      clearTimeout(timer);
    };
    pv.addEventListener("pointerup", up);
    pv.addEventListener("pointercancel", up);
  }
  function bindLongPressEl(elm, onLong, guard) {
    let timer = null, sx = 0, sy = 0, down = false, fired = false;
    elm.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (guard && !guard()) return;
      down = true;
      fired = false;
      sx = e.clientX;
      sy = e.clientY;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (down) {
          fired = true;
          onLong();
        }
      }, 500);
    });
    elm.addEventListener("pointermove", (e) => {
      if (down && (Math.abs(e.clientX - sx) > dp3(10) / (state.fit || 1) || Math.abs(e.clientY - sy) > dp3(10) / (state.fit || 1))) clearTimeout(timer);
    });
    const up = () => {
      down = false;
      clearTimeout(timer);
    };
    elm.addEventListener("pointerup", up);
    elm.addEventListener("pointercancel", up);
  }
  function bindDragScroll(scroller, ignore) {
    let down = false, sy = 0, startTop = 0, moved = false, pid = null;
    scroller.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (ignore && ignore(e.target)) return;
      down = true;
      sy = e.clientY;
      startTop = scroller.scrollTop;
      moved = false;
      pid = e.pointerId;
    });
    scroller.addEventListener("pointermove", (e) => {
      if (!down) return;
      const dy = e.clientY - sy;
      if (!moved && Math.abs(dy) > 4) {
        moved = true;
        try {
          scroller.setPointerCapture(pid);
        } catch (_) {
        }
      }
      if (moved) {
        e.preventDefault();
        scroller.scrollTop = startTop - dy / (state.fit || 1);
      }
    });
    const up = () => {
      down = false;
      moved = false;
    };
    scroller.addEventListener("pointerup", up);
    scroller.addEventListener("pointercancel", up);
  }
  async function cleanupOrphans() {
    try {
      const ids = /* @__PURE__ */ new Set([...state.tabs.map((t) => t.id), ...state.playTabs.map((t) => t.id)]);
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith("frphi_draft_") && !ids.has(key.slice("frphi_draft_".length))) localStorage.removeItem(key);
      }
    } catch (_) {
    }
  }
  boot().catch((e) => {
    console.error(e);
    document.body.innerHTML = `<pre style="color:#fff;padding:24px;white-space:pre-wrap">FRPHI \u542F\u52A8\u5931\u8D25\uFF1A
${e && (e.stack || e.message || e)}</pre>`;
  });
})();
