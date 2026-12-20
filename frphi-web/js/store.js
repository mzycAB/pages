// FRPHI 网页端 — 本地存储与全局状态
import { uid, deepClone, round3, clamp, idbPut, idbGet, idbDel } from './util.js';

const LS = {
  tabs: 'frphi_tabs', play: 'frphi_play', rec: 'frphi_rec', scores: 'frphi_scores',
  draft: (id) => `frphi_draft_${id}`, aiChat: 'frphi_ai_chat', aiCfg: 'frphi_ai_cfg', privacy: 'frphi_privacy',
  aiEndpoints: 'frphi_ai_endpoints', respack: 'frphi_respack', crash: 'frphi_crash_log',
};

export function defaultTab() {
  return {
    id: uid(), name: '', composer: '', charter: '', level: '', bpm: '120', speed: '1.0', linePos: '60', delay: '0',
    bpmOffset: '0', bpmSegments: '', hLines: '4', vLines: '8', music: null, image: null,
    musicLabel: null, imageLabel: null, lastMod: 0, createdMs: Date.now(), roomRole: null, roomSource: null,
  };
}

/** 编辑页开关默认值（与 Android applyRecorderSettings 对齐） */
export const REC_PREF_DEFAULTS = {
  reverse: false, compatMode: 0, hideBars: false, hideSideBars: false, pinchEnabled: false, quickOp: 0, sound: false,
  smoothMove: false, autoEdgeScroll: true, doubleHint: false, overlapFrame: false, markReverse: false,
  lineHi: false, placeLines: false, quickSwitch: false, hRotate: false, gridMode: 0,
  ghostPlace: false, ghostShow: 0, ghostFrame: false, realProcess: 0, fullMode: false, noteInfo: false,
  gameDelaySec: 1,
};

export const state = {
  view: 'home',
  tabs: [],
  current: 0,
  playTabs: [],
  selectedPlayIndex: -1,
  framedTab: null,
  drawerOpen: false,
  rightOpen: false,
  rightMode: 'client',
  playBgUrl: null,
  playCoverUrl: null,
  rec: null, // 当前编辑页会话
  recPrefs: { ...REC_PREF_DEFAULTS },
  scores: {},
  log: [],
  fit: 1,
  mediaCache: new Map(), // key -> Blob
  tabMetaSnap: null,
};

export function logEvent(tag, text) {
  const t = new Date();
  const s = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:${String(t.getSeconds()).padStart(2, '0')} [${tag}] ${text}`;
  state.log.push(s); if (state.log.length > 1500) state.log.splice(0, 500);
}

export function saveTabs() {
  try {
    localStorage.setItem(LS.tabs, JSON.stringify(state.tabs.filter((t) => t.roomRole !== 'client')));
  } catch (_) {}
}
export function loadTabs() {
  let raw = null;
  try { raw = localStorage.getItem(LS.tabs); } catch (_) {}
  if (!raw) return false;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return false;
    const seen = new Set();
    for (const o of arr) {
      const t = { ...defaultTab(), ...o };
      if (!t.id || seen.has(t.id)) t.id = uid();
      seen.add(t.id); t.createdMs = o.createdMs ?? 0;
      state.tabs.push(t);
    }
    return true;
  } catch (_) { return false; }
}
export function savePlayStore() {
  try {
    localStorage.setItem(LS.play, JSON.stringify({ charts: state.playTabs, cover: !!state.playCoverUrl, bg: !!state.playBgUrl }));
  } catch (_) {}
}
export function loadPlayStore() {
  try {
    const raw = localStorage.getItem(LS.play);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (Array.isArray(o.charts)) state.playTabs = o.charts.map((c) => ({ ...defaultTab(), ...c }));
    return o;
  } catch (_) { return null; }
}
export function saveRecPrefs() {
  try { localStorage.setItem(LS.rec, JSON.stringify(state.recPrefs)); } catch (_) {}
}
export function loadRecPrefs() {
  try {
    const o = JSON.parse(localStorage.getItem(LS.rec) || 'null');
    if (o && typeof o === 'object') Object.assign(state.recPrefs, o);
  } catch (_) {}
  for (const k of Object.keys(REC_PREF_DEFAULTS)) if (state.recPrefs[k] === undefined) state.recPrefs[k] = REC_PREF_DEFAULTS[k];
  state.recPrefs.compatMode = clamp(state.recPrefs.compatMode | 0, 0, 2);
  state.recPrefs.quickOp = clamp(state.recPrefs.quickOp | 0, 0, 2);
  state.recPrefs.gridMode = clamp(state.recPrefs.gridMode | 0, 0, 3);
  state.recPrefs.realProcess = clamp(state.recPrefs.realProcess | 0, 0, 2);
  state.recPrefs.gameDelaySec = clamp(+state.recPrefs.gameDelaySec || 1, 0, 10);
}
export function loadScores() {
  try { const o = JSON.parse(localStorage.getItem(LS.scores) || '{}'); if (o && typeof o === 'object') state.scores = o; } catch (_) {}
}
export function setScore(id, score) {
  state.scores[id] = Math.max(state.scores[id] ?? -1, score);
  try { localStorage.setItem(LS.scores, JSON.stringify(state.scores)); } catch (_) {}
}
export function getScore(id) { return state.scores[id] ?? -1; }

// ---- 草稿：localStorage 优先（同步可读），超过配额自动落 IndexedDB（大谱面不再「保存失败」） ----
// 注意：localStorage 写失败时会把旧的 LS 草稿删掉，避免读回时旧内容冒充新草稿（loadDraftSmart 走 IDB）。
export function saveDraftRaw(id, draftObj) {
  let lsOk = false;
  try { localStorage.setItem(LS.draft(id), JSON.stringify(draftObj)); lsOk = true; } catch (_) { lsOk = false; }
  if (!lsOk) { try { localStorage.removeItem(LS.draft(id)); } catch (_) {} }
  // 同时写一份到 IndexedDB（异步）：大谱/多项目时 localStorage 放不下，读回时兜底
  try { idbPut(`draft:${id}`, draftObj).catch(() => {}); } catch (_) {}
  return lsOk;
}
/** 保存草稿并返回真实结果：localStorage 或 IndexedDB 任一成功即 true；两者都失败才是 false */
export async function saveDraftSmart(id, draftObj) {
  let lsOk = false;
  try { localStorage.setItem(LS.draft(id), JSON.stringify(draftObj)); lsOk = true; } catch (_) { lsOk = false; }
  if (!lsOk) { try { localStorage.removeItem(LS.draft(id)); } catch (_) {} }
  let idbOk = false;
  try { idbOk = await idbPut(`draft:${id}`, draftObj); } catch (_) { idbOk = false; }
  return !!(lsOk || idbOk);
}
export function loadDraftRaw(id) {
  try { const raw = localStorage.getItem(LS.draft(id)); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
}
/** 异步读草稿：localStorage → IndexedDB 兜底 */
export async function loadDraftSmart(id) {
  const local = loadDraftRaw(id);
  if (local) return local;
  try { const d = await idbGet(`draft:${id}`); if (d && typeof d === 'object') return d; } catch (_) {}
  return null;
}
export function deleteDraftRaw(id) {
  try { localStorage.removeItem(LS.draft(id)); } catch (_) {}
  try { idbDel(`draft:${id}`).catch(() => {}); } catch (_) {}
}
export function updateTabMod(t) { t.lastMod = Date.now(); }

export function parseSegsString(s) {
  if (!s) return [];
  const out = [];
  for (const part of String(s).split('|')) {
    const [a, b] = part.split(':');
    const t = parseFloat(a), v = parseFloat(b);
    if (Number.isFinite(t) && Number.isFinite(v) && v > 0) out.push({ startMs: Math.round(t), bpm: v });
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}

/** 与 Android MainActivity.metaOf 对齐 */
export function tabMeta(t) {
  const name = t.name || '未命名';
  const bpm = parseFloat(t.bpm) > 0 ? parseFloat(t.bpm) : 120;
  const speed = parseFloat(t.speed) > 0 ? parseFloat(t.speed) : 1;
  const linePos = Number.isFinite(parseInt(t.linePos, 10)) ? clamp(parseInt(t.linePos, 10), 0, 100) : 60;
  const delay = Number.isFinite(parseInt(t.delay, 10)) ? parseInt(t.delay, 10) : 0;
  const off = parseFloat(t.bpmOffset);
  const bpmOffsetMs = round3(Number.isFinite(off) ? off : 0);
  const hLines = Math.max(1, parseInt(t.hLines, 10) || 4);
  const vLines = Math.max(1, parseInt(t.vLines, 10) || 8);
  return {
    name, composer: t.composer || '', charter: t.charter || '', level: t.level || '',
    bpm, speed, linePosPct: linePos, delayMs: delay, hLines, vLines, bpmOffsetMs,
    bpmSegments: parseSegsString(t.bpmSegments), tabId: t.id,
  };
}

export function saveAiChat(history) {
  try { localStorage.setItem(LS.aiChat, JSON.stringify(history.slice(-200))); } catch (_) {}
}
export function loadAiChat() {
  try { const o = JSON.parse(localStorage.getItem(LS.aiChat) || '[]'); return Array.isArray(o) ? o : []; } catch (_) { return []; }
}

// ---- AI 接口：多接口列表 + 每接口人设（对齐 Android AiStore） ----
export const OFFICIAL_AI = { name: 'DeepSeek 官方', baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat', persona: '', official: true };
export function loadAiEndpoints() {
  let list = null;
  try { list = JSON.parse(localStorage.getItem(LS.aiEndpoints) || 'null'); } catch (_) {}
  if (!Array.isArray(list) || !list.length) {
    // 旧版单接口配置迁移
    let old = null; try { old = JSON.parse(localStorage.getItem(LS.aiCfg) || 'null'); } catch (_) {}
    list = [{ ...OFFICIAL_AI }];
    if (old && (old.baseUrl || old.apiKey)) list.push({ name: '自定义 1', baseUrl: old.baseUrl || '', apiKey: old.apiKey || '', model: old.model || 'gpt-4o-mini', persona: '' });
  }
  return list.map((e, i) => ({ name: e.name || (i === 0 ? OFFICIAL_AI.name : `自定义 ${i}`), baseUrl: e.baseUrl || '', apiKey: e.apiKey || '', model: e.model || 'gpt-4o-mini', persona: e.persona || '', official: !!e.official }));
}
export function loadAiActiveIndex() {
  const v = parseInt(localStorage.getItem(LS.aiEndpoints + '_active') || '0', 10);
  const list = loadAiEndpoints();
  return clamp(Number.isFinite(v) ? v : 0, 0, Math.max(0, list.length - 1));
}
export function saveAiEndpoints(list, active = 0) {
  try { localStorage.setItem(LS.aiEndpoints, JSON.stringify(list)); localStorage.setItem(LS.aiEndpoints + '_active', String(active)); } catch (_) {}
}
export function activeAiEndpoint() {
  const list = loadAiEndpoints(); const i = loadAiActiveIndex();
  return { ...list[i], index: i, endpoints: list };
}
/** 兼容旧接口：返回当前激活接口的 { baseUrl, apiKey, model, persona } */
export function loadAiCfg() {
  const ep = activeAiEndpoint();
  return { baseUrl: ep.baseUrl, apiKey: ep.apiKey, model: ep.model, persona: ep.persona, name: ep.name, index: ep.index, endpoints: ep.endpoints };
}
export function saveAiCfg(cfg) {
  if (cfg && Array.isArray(cfg.endpoints)) { saveAiEndpoints(cfg.endpoints, cfg.active || 0); return; }
  const list = loadAiEndpoints(); const i = loadAiActiveIndex();
  list[i] = { ...list[i], baseUrl: cfg.baseUrl || '', apiKey: cfg.apiKey || '', model: cfg.model || 'gpt-4o-mini', persona: cfg.persona ?? list[i].persona };
  saveAiEndpoints(list, i);
}

// ---- 资源包元数据（文件存 IndexedDB: respack:<id>:<文件名>） ----
export function loadResPackMeta() {
  try { const o = JSON.parse(localStorage.getItem(LS.respack) || 'null'); if (o && Array.isArray(o.list)) return o; } catch (_) {}
  return { list: [], active: '' };
}
export function saveResPackMeta(meta) {
  try { localStorage.setItem(LS.respack, JSON.stringify(meta)); } catch (_) {}
}

// ---- 隐私政策同意 / 崩溃日志 ----
export function isPrivacyAccepted() { try { return localStorage.getItem(LS.privacy) === '1'; } catch (_) { return false; } }
export function acceptPrivacy() { try { localStorage.setItem(LS.privacy, '1'); } catch (_) {} }
export function pushCrashLog(entry) {
  try { const arr = JSON.parse(localStorage.getItem(LS.crash) || '[]'); arr.push(entry); localStorage.setItem(LS.crash, JSON.stringify(arr.slice(-20))); } catch (_) {}
}
export function takeCrashLogs() {
  try { const arr = JSON.parse(localStorage.getItem(LS.crash) || '[]'); localStorage.removeItem(LS.crash); return Array.isArray(arr) ? arr : []; } catch (_) { return []; }
}
