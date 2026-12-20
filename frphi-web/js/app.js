// FRPHI 网页端 — 应用入口：主界面 / 选曲页 / 校准页 / 抽屉 / 菜单
import {
  $, $$, el, clamp, fmtNum, trimNum, fmtHms, fmtDate, pad, sanitizeName, deepClone, toast, showDialog, confirmDialog,
  downloadBlob, rgbText, parseNum, DP, round3, uid, synthToneWav, isVideoFileName, transcodeBlobToWav, idbKeys,
} from './util.js';
import {
  state, defaultTab, saveTabs, loadTabs, savePlayStore, loadPlayStore, saveRecPrefs, loadRecPrefs, loadScores, setScore, getScore,
  saveDraftRaw, loadDraftRaw, loadDraftSmart, deleteDraftRaw, updateTabMod, parseSegsString, tabMeta, logEvent, loadAiChat, saveAiChat,
  loadAiCfg, saveAiCfg, loadAiEndpoints, saveAiEndpoints, loadAiActiveIndex, activeAiEndpoint, OFFICIAL_AI,
  loadResPackMeta, saveResPackMeta, isPrivacyAccepted, acceptPrivacy, pushCrashLog, takeCrashLogs,
} from './store.js';
import { AudioEngine } from './audio.js';
import { Editor } from './editor.js';
import { initRecordUI } from './record-ui.js';
import { importPez, buildPezBlob } from './pez.js';
import { clearAiMemory } from './ai.js';
import { openPixelBoard, PIXEL_TEX_LABELS } from './pixel.js';
import {
  Coop, hostRoom, joinRoom, discoverRoom, leave as coopLeave, sendChat, setFrame, confirmPlayer, requestStart,
  pauseGame, resumeGame, stopGame, kickPlayer, scheduleChart, setRoomMedia,
  COOP_COLOR_BLUE, COOP_COLOR_GREEN, COOP_ROLE_HOST, COOP_ROLE_CLIENT,
} from './coop.js';
import { idbGet, idbPut, idbDel, idbDelPrefix, escapeHtml } from './util.js';

const W = 1600, H = 900;
const dp = (v) => v * DP;
let audio = null, editor = null, recordUI = null;
let rightPanelToken = 0;
const thumbUrls = new Map();

// ================================================================ 舞台缩放
function fitStage() {
  const fit = Math.min(window.innerWidth / W, window.innerHeight / H);
  state.fit = fit;
  $('stage').style.setProperty('--fit', String(fit));
  if (editor) editor.resize(fit, window.devicePixelRatio || 1);
  resizeCalibCanvas(fit);
  // 逻辑画布重绘
  if (editor) editor.invalidate();
  layoutPlayCover();
}
function layoutPlayCover() {
  const col = document.querySelector('#playView .play-right'); const cover = $('playCover');
  if (!col || !cover) return;
  const colW = col.clientWidth, colH = col.clientHeight; if (colW <= 0 || colH <= 0) return;
  // 与 Android MainActivity.layoutPlayCover 一致：列宽吃满，9:16；超高则按高度反推
  const availW = Math.max(dp(40), colW - dp(12)), availH = Math.max(dp(60), colH - dp(40));
  let h = availH, w = h * 9 / 16;
  if (w > availW) { w = availW; h = w * 16 / 9; }
  cover.style.width = w + 'px'; cover.style.height = h + 'px';
}
function applyCompatSidebars() {
  const on = state.recPrefs.compatMode >= 1;
  for (const id of ['sideBarTouch', 'sideBarRightTouch', 'sideBarRightPlayTouch']) {
    const e = $(id); if (!e) continue;
    e.classList.toggle('compat', on);
  }
}
function showView(view) {
  state.view = view;
  for (const v of ['home', 'play', 'record', 'calib']) {
    const e = $(v + 'View'); if (e) e.classList.toggle('active', v === view);
  }
  document.body.dataset.view = view;
  if (typeof renderPlayerWindow === 'function') renderPlayerWindow();
}

// ================================================================ 文件选择
let pickResolve = null, pickAccept = '';
function pickFile(accept) {
  return new Promise((resolve) => {
    pickAccept = accept || '';
    const inp = $('filePicker');
    inp.value = '';
    inp.accept = pickAccept;
    pickResolve = resolve;
    inp.click();
  });
}
$('filePicker').addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0];
  const r = pickResolve; pickResolve = null;
  if (r) r(f || null);
});

// ================================================================ 主界面：标签 / 输入 / 素材
const HOME_FIELDS = {
  editName: 'name', editComposer: 'composer', editCharter: 'charter', editLevel: 'level', editBpm: 'bpm', editBpmOffset: 'bpmOffset',
  editSpeed: 'speed', editLinePos: 'linePos', editDelay: 'delay', editHLines: 'hLines', editVLines: 'vLines',
};
function syncCurrentFromInputs() {
  if (!state.tabs.length || state.current < 0 || state.current >= state.tabs.length) return;
  const t = state.tabs[state.current];
  for (const [id, key] of Object.entries(HOME_FIELDS)) { const e = $(id); if (e) t[key] = e.value.trim(); }
  t.music = t.music || null; t.image = t.image || null;
  const chip = $$('#tabBar .tab-chip')[state.current];
  if (chip) chip.textContent = t.name || '未命名';
}
function restoreTab(t) {
  $('editName').value = t.name || '';
  $('editComposer').value = t.composer || '';
  $('editCharter').value = t.charter || '';
  $('editLevel').value = t.level || '';
  $('editBpm').value = t.bpm || '120';
  $('editSpeed').value = t.speed || '1.0';
  $('editLinePos').value = t.linePos || '60';
  $('editDelay').value = t.delay || '0';
  $('editBpmOffset').value = t.bpmOffset || '0';
  $('editHLines').value = t.hLines || '4';
  $('editVLines').value = t.vLines || '8';
  $('txtMusic').textContent = '音频：' + (t.music ? (t.musicLabel || '已选择') : '未选择');
  $('txtImage').textContent = '背景：' + (t.image ? (t.imageLabel || '已选择') : '未选择');
  refreshHomeTime(t);
}
function clearInputs() {
  for (const [id, def] of [['editName', ''], ['editComposer', ''], ['editCharter', ''], ['editLevel', ''], ['editBpm', '120'], ['editSpeed', '1.0'], ['editLinePos', '60'], ['editDelay', '0'], ['editBpmOffset', '0'], ['editHLines', '4'], ['editVLines', '8']]) $(id).value = def;
  $('txtMusic').textContent = '音频：未选择'; $('txtImage').textContent = '背景：未选择';
  $('txtCreated').textContent = '创建时间：—'; $('txtLastMod').textContent = '修改时间：—';
}
function refreshHomeTime(t) {
  const ms = t && t.lastMod > 0 ? t.lastMod : 0;
  $('txtLastMod').textContent = ms > 0 ? '修改时间：' + fmtDate(ms) : '修改时间：—';
  $('txtCreated').textContent = t && t.createdMs > 0 ? '创建时间：' + fmtDate(t.createdMs) : '创建时间：—';
}
function renderTabs() {
  const bar = $('tabBar'); bar.innerHTML = '';
  state.tabs.forEach((t, i) => {
    const chip = el('button', 'tab-chip' + (i === state.current ? ' active' : ''), t.name || '未命名');
    chip.addEventListener('click', () => switchTab(i));
    bar.appendChild(chip);
  });
  const add = el('button', 'tab-add', '＋');
  add.addEventListener('click', () => {
    syncCurrentFromInputs();
    state.tabs.push(defaultTab()); state.current = state.tabs.length - 1;
    restoreTab(state.tabs[state.current]); saveTabs(); renderTabs();
  });
  bar.appendChild(add);
  const act = bar.querySelector('.tab-chip.active');
  if (act) { const left = act.offsetLeft - (bar.clientWidth - act.offsetWidth) / 2; bar.scrollTo({ left: Math.max(0, left), behavior: 'smooth' }); }
  renderPlayList();
}
function switchTab(i) {
  if (i < 0 || i >= state.tabs.length || i === state.current) return;
  syncCurrentFromInputs(); saveTabs();
  state.current = i; restoreTab(state.tabs[i]); renderTabs();
}
function deleteTab(i) {
  const removed = state.tabs[i]; if (!removed) return;
  syncCurrentFromInputs();
  const keepId = state.tabs[state.current]?.id;
  state.tabs.splice(i, 1);
  if (!state.tabs.length) { state.current = 0; clearInputs(); }
  else {
    let cur = state.current;
    if (i < cur) cur--; else if (i === cur) cur = Math.min(cur, state.tabs.length - 1);
    state.current = clamp(cur, 0, state.tabs.length - 1);
    restoreTab(state.tabs[state.current]);
  }
  saveTabs(); renderTabs(); purgeTabFiles(removed.id);
}
async function purgeTabFiles(id) {
  deleteDraftRaw(id);
  await idbDelPrefix(`media:${id}:`); await idbDelPrefix(`asset:${id}:`);
}
function duplicateTab(i) {
  const src = state.tabs[i]; if (!src) return;
  const t = { ...defaultTab(), ...deepClone(src), id: uid(), createdMs: Date.now(), lastMod: Date.now(), roomRole: null, roomSource: null };
  state.tabs.push(t);
  // 复制草稿 + 素材
  loadDraftSmart(src.id).then((d) => { if (d) saveDraftRaw(t.id, d); });
  (async () => {
    for (const kind of ['music', 'image']) { const b = await idbGet(`media:${src.id}:${kind}`); if (b) await idbPut(`media:${t.id}:${kind}`, b); }
  })();
  saveTabs(); renderTabs();
}

async function mediaBlob(tabId, kind) {
  const key = `media:${tabId}:${kind}`;
  if (state.mediaCache.has(key)) return state.mediaCache.get(key);
  const blob = await idbGet(key);
  if (blob) state.mediaCache.set(key, blob);
  return blob || null;
}
async function setProjectMusic(tab, blob, label) {
  await idbPut(`media:${tab.id}:music`, blob); state.mediaCache.set(`media:${tab.id}:music`, blob);
  tab.music = `idb:${tab.id}:music`; tab.musicLabel = label; tab.lastMod = Date.now();
  if (state.tabs[state.current] === tab) { $('txtMusic').textContent = '音频：' + label; refreshHomeTime(tab); }
}
async function setProjectImage(tab, blob, label) {
  await idbPut(`media:${tab.id}:image`, blob); state.mediaCache.set(`media:${tab.id}:image`, blob);
  tab.image = `idb:${tab.id}:image`; tab.imageLabel = label; tab.lastMod = Date.now();
  if (state.tabs[state.current] === tab) { $('txtImage').textContent = '背景：' + label; refreshHomeTime(tab); }
  thumbUrls.delete(tab.id);
  if (state.drawerOpen) renderDrawer();
  else if (state.rightOpen) renderDrawer();
  renderPlayList(); renderTabs();
}
function showHome() {
  showView('home'); applyCompatSidebars(); applySideBarVisibility();
  if (state.tabs.length) { restoreTab(state.tabs[clamp(state.current, 0, state.tabs.length - 1)]); renderTabs(); }
  else { clearInputs(); renderTabs(); }
  renderDrawer();
}
function resetHomeView() {
  showView('home'); applyCompatSidebars();
  if (state.tabs.length === 0) state.tabs.push(defaultTab());
  state.current = clamp(state.current, 0, state.tabs.length - 1);
  syncCurrentFromInputs(); saveTabs(); restoreTab(state.tabs[state.current]); renderTabs(); renderDrawer();
}

// ================================================================ 素材选择 / 导入
async function onPickMusic() {
  const file = await pickFile('audio/*,video/*,.mp3,.ogg,.wav,.flac,.m4a,.aac,.mp4,.webm,.mkv');
  if (!file) return;
  if (!state.tabs.length) { state.tabs.push(defaultTab()); state.current = 0; restoreTab(state.tabs[0]); renderTabs(); }
  syncCurrentFromInputs();
  const tab = state.tabs[state.current];
  let blob = file, label = file.name;
  if (isVideoFileName(file.name, file.type)) {
    // 视频 → 提取音轨（解码后重新编码为 WAV，对齐 Android 的「提取音轨」）
    const root = $('modalRoot'); root.innerHTML = ''; root.classList.remove('hidden');
    const card = el('div', 'modal-card'); card.appendChild(el('div', 'modal-title', '提取音轨')); card.appendChild(el('div', 'modal-body', `正在从「${file.name}」提取音轨…`)); root.appendChild(card);
    await new Promise((r) => setTimeout(r, 30));
    const wav = await transcodeBlobToWav(file);
    root.classList.add('hidden'); root.innerHTML = '';
    if (!wav) { await showDialog({ title: '提取音轨失败', message: '这个视频里没有可解码的音轨，换一个视频或直接选择音频文件。', buttons: ['确定'] }); return; }
    blob = wav; label = file.name.replace(/\.[^.]+$/, '') + '.wav（已提取音轨）';
  }
  await setProjectMusic(tab, blob, label);
  saveTabs(); renderTabs();
}
async function onPickImage() {
  const file = await pickFile('image/*');
  if (!file) return;
  if (!state.tabs.length) { state.tabs.push(defaultTab()); state.current = 0; restoreTab(state.tabs[0]); renderTabs(); }
  syncCurrentFromInputs();
  const tab = state.tabs[state.current];
  await setProjectImage(tab, file, file.name);
  saveTabs();
}
async function importFile(forPlayPage) {
  const file = await pickFile('.pez,.zip,.json,.txt,.pec,application/zip,application/json');
  if (!file) return;
  // 真进度 + 可取消（流式读 zip，逐条目解压）
  const root = $('modalRoot'); root.innerHTML = ''; root.classList.remove('hidden');
  const card = el('div', 'modal-card'); card.appendChild(el('div', 'modal-title', '导入谱面'));
  const body = el('div', 'modal-body', `准备导入「${file.name}」…`); card.appendChild(body);
  const bar = el('div', 'modal-progress'); const fill = el('i'); bar.appendChild(fill); card.appendChild(bar);
  const txt = el('div', 'modal-progress-text', '0%'); card.appendChild(txt);
  const actions = el('div', 'modal-actions'); const cancel = el('button', 'modal-btn plain', '取消'); actions.appendChild(cancel); card.appendChild(actions);
  root.appendChild(card);
  let cancelled = false;
  cancel.onclick = () => { cancelled = true; root.classList.add('hidden'); root.innerHTML = ''; };
  await new Promise((r) => setTimeout(r, 20));
  const paint = (p, label) => {
    if (cancelled) return;
    const pc = Math.round(clamp(p, 0, 1) * 100);
    fill.style.width = pc + '%'; txt.textContent = pc + '%' + (label ? ' · ' + label : '');
  };
  try {
    const parsed = await importPez(file, { isCancelled: () => cancelled, onProgress: paint });
    if (cancelled) return;
    root.classList.add('hidden'); root.innerHTML = '';
    await applyImported(parsed, forPlayPage);
  } catch (e) {
    if (cancelled || (e && (e.cancelled || e.message === 'cancelled'))) return;
    root.classList.add('hidden'); root.innerHTML = '';
    await showDialog({ title: '导入失败', message: String((e && e.message) || e), buttons: ['确定'] });
  }
}
async function applyImported(parsed, forPlayPage) {
  const t = defaultTab();
  t.name = parsed.meta.name || ''; t.composer = parsed.meta.composer || ''; t.charter = parsed.meta.charter || '';
  t.level = parsed.meta.level || ''; t.bpm = String(parsed.bpm || 120); t.bpmOffset = String(round3(parsed.bpmOffsetMs || 0));
  t.bpmSegments = (parsed.bpmSegments || []).length > 1 ? parsed.bpmSegments.map((s) => `${s.startMs}:${s.bpm}`).join('|') : '';
  t.linePos = '50'; t.delay = '0'; t.hLines = String(parsed.hLines || 4); t.vLines = String(parsed.vLines || 8);
  t.speed = String(round3((parsed.lines[0] && parsed.lines[0].speed) || 1));
  t.createdMs = Date.now(); t.lastMod = Date.now();
  if (parsed.audioBlob) {
    await idbPut(`media:${t.id}:music`, parsed.audioBlob); t.music = `idb:${t.id}:music`; t.musicLabel = parsed.audioName || '已导入音频';
  }
  if (parsed.imageBlob) {
    await idbPut(`media:${t.id}:image`, parsed.imageBlob); t.image = `idb:${t.id}:image`; t.imageLabel = parsed.imageName || '已导入图片';
  }
  const assetNames = [];
  for (const [name, blob] of Object.entries(parsed.extraAssets || {})) if (blob) { await idbPut(`asset:${t.id}:${name}`, blob); assetNames.push(name); }
  if (assetNames.length) await idbPut(`assetlist:${t.id}`, assetNames);
  saveDraftRaw(t.id, {
    v: 3, metaSnap: { bpm: parsed.bpm, bpmOffsetMs: parsed.bpmOffsetMs, hLines: parsed.hLines, vLines: parsed.vLines, speed: +t.speed || 1, bpmSegments: parsed.bpmSegments || [] },
    lines: parsed.lines.map((l) => { const c = deepClone(l); delete c._texBlob; c._cache = null; return c; }),
    notes: parsed.notes, clipEntries: [], noiseAreas: parsed.noiseAreas || [], videos: parsed.videos || [],
    extraEffects: parsed.extraEffects || '', declaredLayers: [],
  });
  logEvent('import', `导入「${t.name || '未命名'}」(${parsed.format || 'rpe'})：${parsed.notes.length} 音符 / ${parsed.lines.length} 线 / ${(parsed.noiseAreas || []).length} 噪域`);
  if (parsed.warnings && parsed.warnings.length) {
    setTimeout(() => { showDialog({ title: '导入提示', message: parsed.warnings.join('\n'), buttons: ['确定'] }); }, 60);
  }
  if (forPlayPage) {
    state.playTabs.push(t); savePlayStore(); renderPlayList();
    requestAnimationFrame(() => {
      const sc = $('playListScroll'); const idx = state.playTabs.length - 1;
      sc.scrollTop = idx * dp(100); updatePlaySelection();
    });
  } else {
    syncCurrentFromInputs();
    state.tabs.push(t); state.current = state.tabs.length - 1;
    saveTabs(); restoreTab(t); renderTabs(); showView('home');
  }
}

// ================================================================ BPM 检测（本地，无网络；对齐 Android BpmDetect）
async function detectBpmForTab() {
  syncCurrentFromInputs();
  const tab = state.tabs[state.current]; if (!tab) return;
  const blob = tab.music ? await mediaBlob(tab.id, 'music') : null;
  if (!blob) { await showDialog({ title: '检测 BPM', message: '还没有选择音乐。', buttons: ['确定'] }); return; }
  const root = $('modalRoot'); root.innerHTML = ''; root.classList.remove('hidden');
  const card = el('div', 'modal-card'); card.appendChild(el('div', 'modal-title', '检测 BPM'));
  const body = el('div', 'modal-body', '正在解码音频…'); card.appendChild(body);
  const bar = el('div', 'modal-progress'); const fill = el('i'); bar.appendChild(fill); card.appendChild(bar);
  const actions = el('div', 'modal-actions'); const cancel = el('button', 'modal-btn plain', '取消'); actions.appendChild(cancel); card.appendChild(actions);
  root.appendChild(card);
  let cancelled = false; cancel.onclick = () => { cancelled = true; root.classList.add('hidden'); root.innerHTML = ''; };
  await new Promise((r) => setTimeout(r, 30));
  let res = null;
  try {
    res = await analyzeBpm(blob, (p, txt) => {
      if (cancelled) throw new Error('cancelled');
      fill.style.width = Math.round(clamp(p, 0, 1) * 100) + '%'; if (txt) body.textContent = txt;
    });
  } catch (e) { if (String(e && e.message) === 'cancelled') return; res = null; }
  if (cancelled) return;
  root.classList.add('hidden'); root.innerHTML = '';
  if (!res) { await showDialog({ title: '检测 BPM', message: '音频分析失败（文件可能不是浏览器可解码的音频）。', buttons: ['确定'] }); return; }
  const conf = Math.round((res.confidence || 0) * 100);
  const pick = await showDialog({ title: '检测结果', message: `检测到 BPM：${trimNum(res.bpm)}\n首个重拍：${Math.round(res.offsetMs)} ms\n置信度：${conf}%\n\n要把结果应用到当前项目吗？`, buttons: ['取消', '应用 BPM', '连偏移一起应用'] });
  if (pick === '应用 BPM' || pick === '连偏移一起应用') {
    tab.bpm = String(trimNum(res.bpm)); tab.bpmSegments = '';
    if (pick === '连偏移一起应用') tab.bpmOffset = String(Math.round(res.offsetMs));
    saveTabs(); restoreTab(tab); renderTabs();
  }
}
async function analyzeBpm(blob, onProgress) {
  audio.ensure(); if (!audio.ctx) return null;
  const arr = await blob.arrayBuffer();
  const buf = await new Promise((res, rej) => { try { const p = audio.ctx.decodeAudioData(arr.slice(0), res, rej); if (p && p.catch) p.catch(rej); } catch (e) { rej(e); } });
  onProgress && onProgress(0.1, '正在分析音频…');
  const sr0 = buf.sampleRate, ch0 = buf.getChannelData(0), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
  const HOP_MS = 10, hop = Math.max(1, Math.floor(sr0 * HOP_MS / 1000));
  const maxSamples = Math.min(ch0.length, sr0 * 120);   // 最多分析前 120 秒（同 Android MAX_ANALYZE_MS）
  const frames = Math.floor(maxSamples / hop);
  const full = new Float32Array(frames), low = new Float32Array(frames);
  const lpA = 1 - Math.exp(-2 * Math.PI * 150 / sr0); let lp = 0, lastF = 0, lastL = 0;
  for (let f = 0; f < frames; f++) {
    let ef = 0, el = 0; const s0 = f * hop;
    for (let i = 0; i < hop; i++) {
      const raw = (ch0[s0 + i] || 0) + (ch1 ? (ch1[s0 + i] || 0) : 0); const m = ch1 ? raw * 0.5 : raw;
      lp += lpA * (m - lp); ef += m * m; el += lp * lp;
    }
    ef = Math.sqrt(ef / hop); el = Math.sqrt(el / hop);
    full[f] = Math.max(0, ef - lastF); low[f] = Math.max(0, el - lastL); lastF = ef; lastL = el;
  }
  onProgress && onProgress(0.35, '正在算节拍…');
  // 梳状自相关打分：60~200 BPM，0.5 一档；先验压半速/倍速；全频 + 低频双通道
  let bestBpm = 120, bestScore = -1, secondScore = 0;
  for (let bpm = 60; bpm <= 200; bpm += 0.5) {
    const lag = (60 / bpm) * 1000 / HOP_MS; const l1 = Math.round(lag), l2 = Math.round(lag * 2), l4 = Math.round(lag * 4);
    let sc = 0, cnt = 0;
    for (let i = 0; i + l4 < frames; i++) {
      sc += full[i] * full[i + l1] * 1.0 + full[i + l1] * full[i + l2] * 0.8 + full[i] * full[i + l4] * 1.2 + low[i] * low[i + l1] * 0.6;
      cnt++;
    }
    sc = cnt ? sc / cnt : 0;
    const prior = bpm < 80 ? 0.75 : bpm < 95 ? 0.92 : bpm <= 185 ? 1 : 0.9;
    sc *= prior;
    if (sc > bestScore) { secondScore = bestScore; bestScore = sc; bestBpm = bpm; } else if (sc > secondScore) secondScore = sc;
  }
  let finalBpm = bestBpm;
  if (finalBpm < 85 && finalBpm * 2 <= 200) finalBpm *= 2;
  finalBpm = Math.round(finalBpm * 10) / 10;
  onProgress && onProgress(0.8, '正在对齐首个重拍…');
  // 偏移：一个周期内梳状求和最大处（低频权重更高，重拍更稳）
  const pInt = Math.round((60 / finalBpm) * 1000 / HOP_MS);
  let bestOff = 0, bestV = -1;
  for (let off = 0; off < pInt; off++) {
    let v = 0, c = 0; for (let i = off; i < frames; i += pInt) { v += full[i] + low[i] * 0.8; c++; }
    v = c ? v / c : 0; if (v > bestV) { bestV = v; bestOff = off; }
  }
  const confidence = secondScore > 0 ? clamp((bestScore - secondScore) / (bestScore + 1e-9), 0, 1) : 0.5;
  onProgress && onProgress(1, '完成');
  return { bpm: finalBpm, offsetMs: bestOff * HOP_MS, confidence, durationMs: Math.round(buf.duration * 1000) };
}

// ================================================================ 主页抽屉（左 152dp + 右 304dp）
function dismissOneLevel() {
  if (state.rightOpen) { closeRightPanel(); return true; }
  if (state.framedTab && state.framedTab !== boundSourceId()) { state.framedTab = null; renderDrawer(); return true; }
  return false;
}
function boundSourceId() { return null; }
function openDrawer(open) {
  if (state.drawerOpen === open) return;
  if (!open) { if (state.rightOpen) closeRightPanel(); state.framedTab = null; }
  state.drawerOpen = open;
  const panel = $('drawerPanel'), scrim = $('drawerScrim'), bar = $('sideBar');
  if (open) {
    renderDrawer();
    scrim.classList.remove('hidden');
    panel.classList.remove('hidden');
    requestAnimationFrame(() => panel.classList.add('open'));
    bar.style.opacity = '0';
  } else {
    panel.classList.remove('open');
    scrim.classList.add('hidden');
    bar.style.opacity = state.recPrefs.hideSideBars ? '0' : '1';
    setTimeout(() => { if (!state.drawerOpen) panel.classList.add('hidden'); }, 180);
  }
}
function applySideBarVisibility() {
  const a = state.recPrefs.hideSideBars ? '0' : '1';
  for (const id of ['sideBar', 'sideBarRight', 'sideBarRightPlay']) { const e = $(id); if (e) e.style.opacity = a; }
}
async function thumbFor(t) {
  if (thumbUrls.has(t.id)) return thumbUrls.get(t.id);
  const blob = t.image ? await mediaBlob(t.id, 'image') : null;
  if (!blob) return null;
  const url = URL.createObjectURL(blob); thumbUrls.set(t.id, url); return url;
}
function renderDrawer() {
  const list = $('drawerList'); if (!list) return; list.innerHTML = '';
  // ＋（联机）
  {
    const item = el('div', 'drawer-item'); const box = el('button', 'drawer-plus', '+'); item.appendChild(box);
    bindClickLong(box, () => openRightPanel('client'), () => openRightPanel('respack'));
    list.appendChild(item);
  }
  // 日志
  {
    const item = el('div', 'drawer-item'); const box = el('button', 'drawer-logbox', '日志'); item.appendChild(box);
    bindClickLong(box, () => exportAllLogs(), () => openRightPanel('about'));
    list.appendChild(item);
  }
  if (!state.tabs.length) {
    list.appendChild(el('div', 'drawer-empty', '还没有项目'));
    addAiDrawerItem(list); return;
  }
  state.tabs.forEach((t, i) => {
    const item = el('div', 'drawer-item');
    item.dataset.index = String(i);
    if (i === state.current) item.classList.add('active');
    if (t.id === state.framedTab) item.classList.add('framed');
    if (t.roomRole === 'host') item.classList.add('host');
    item.appendChild(el('div', 'drawer-name', t.name || '未命名'));
    if (t.roomRole) {
      const sub = el('div', 'drawer-sub', t.roomRole === 'host' ? '联机 · 服务端副本' : t.roomRole === 'pseudo' ? '联机 · 传谱者（伪房主）' : '联机 · 已加入房间');
      sub.style.color = t.roomRole === 'host' ? '#7FB6FF' : t.roomRole === 'pseudo' ? '#C79BFF' : '#7CFF9B';
      item.appendChild(sub);
    }
    const th = el('div', 'drawer-thumb');
    const ph = t.name ? (t.name[0] || '?') : '?';
    th.innerHTML = `<div class="ph">${escapeHtml(ph)}</div>`;
    thumbFor(t).then((url) => { if (url) { th.style.backgroundImage = `url("${url}")`; th.innerHTML = ''; } });
    item.appendChild(th);
    attachDrawerItem(item, i);
    list.appendChild(item);
  });
  addAiDrawerItem(list);
}
function addAiDrawerItem(list) {
  const item = el('div', 'drawer-item ai');
  const box = el('button', 'drawer-ai', 'AI'); item.appendChild(box);
  bindClickLong(box, () => openRightPanel('aiChat'), () => openRightPanel('aiSettings'));
  list.appendChild(item);
}
/** 单击 + 长按 500ms（不移动） */
function bindClickLong(node, onClick, onLong) {
  let timer = null, longFired = false, sx = 0, sy = 0, down = false;
  if (typeof onLong === 'function') node._kbLong = onLong;
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault(); e.stopPropagation();
    down = true; longFired = false; sx = e.clientX; sy = e.clientY;
    clearTimeout(timer);
    timer = setTimeout(() => { if (down) { longFired = true; onLong?.(); } }, 500);
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
  });
  const mv = (e) => { if (down && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) clearTimeout(timer); };
  const cancel = () => { down = false; clearTimeout(timer); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); };
  const up = (e) => { if (!down) return; const fire = !longFired; cancel(); if (fire) onClick?.(); };
  node.addEventListener('click', (e) => { e.stopPropagation(); });
}
function attachDrawerItem(item, index) {
  let sx = 0, sy = 0, timer = null, armed = false, swiping = false, dragging = false, moved = false, longFired = false, dragTarget = index;
  const onDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    sx = e.clientX; sy = e.clientY; armed = false; swiping = false; dragging = false; moved = false; longFired = false; dragTarget = index;
    clearTimeout(timer);
    timer = setTimeout(() => {
      armed = true; longFired = true; item.style.transition = 'transform .09s'; item.style.transform = 'scale(1.06)'; item.style.zIndex = '5';
      // 键盘 "/" 或真实长按：长按后先框住；若已框住则打开联机；若拖动则排序
    }, 500);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };
  const onMove = (e) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
    if (!swiping && !dragging) {
      if (Math.abs(dx) > dp(8) && Math.abs(dx) > Math.abs(dy) * 0.9) { swiping = true; clearTimeout(timer); armed = false; longFired = false; item.style.transition = 'none'; }
      else if (armed && Math.abs(dy) > dp(8)) {
        dragging = true; item.style.transition = 'none';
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
      // 让位动画
      const h = (item.getBoundingClientRect().height / scale) + dp(4);
      $$('#drawerList .drawer-item').forEach((c, k) => {
        if (c === item) return;
        let ty = 0;
        if (k <= index && k > dragTarget) ty = h;
        if (k >= index && k < dragTarget) ty = -h;
        c.style.transition = 'transform .13s'; c.style.transform = ty ? `translateY(${ty}px)` : '';
      });
    }
  };
  const onUp = (e) => {
    clearTimeout(timer);
    window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
    const scale = state.fit || 1;
    item.style.transition = 'transform .12s';
    const dx = (e.clientX - sx) / scale, dy = (e.clientY - sy) / scale;
    if (dragging) {
      item.style.transform = ''; item.style.zIndex = '';
      $$('#drawerList .drawer-item').forEach((c) => { c.style.transition = 'transform .12s'; c.style.transform = ''; });
      if (dragTarget !== index) {
        const curId = state.tabs[state.current]?.id;
        const [it] = state.tabs.splice(index, 1); state.tabs.splice(clamp(dragTarget, 0, state.tabs.length), 0, it);
        state.current = Math.max(0, state.tabs.findIndex((t) => t.id === curId));
        saveTabs(); renderTabs(); renderDrawer();
      }
      return;
    }
    if (swiping) {
      item.style.transform = '';
      const need = (item.getBoundingClientRect().width / scale) * 0.6;
      if (dx <= -need) { confirmDeleteTab(index); return; }
      if (dx >= need) { showChartOps(index); return; }
      return;
    }
    // 单击 / 长按
    const t = state.tabs[index]; if (!t) return;
    if (t.roomRole) { openRecordForTab(t, { fromPlayPage: false }); openDrawer(false); return; }
    if (armed) {
      if (state.framedTab === t.id) { state.rightMode = 'host'; openRightPanel('host'); }
      else { state.framedTab = t.id; renderDrawer(); }
    } else if (state.framedTab === t.id) {
      openRightPanel('host');
    } else if (!dismissOneLevel()) {
      if (longFired) return; // 长按已触发（如拖拽未动）不切项目？
      switchTab(index); openDrawer(false);
    }
  };
  // 键盘 "/" 长按：框住 / 已框住则打开联机（与按住 500ms 等价）
  item._kbLong = () => {
    const t = state.tabs[index]; if (!t) return;
    if (t.roomRole) { openRecordForTab(t, { fromPlayPage: false }); openDrawer(false); return; }
    if (state.framedTab === t.id) { state.rightMode = 'host'; openRightPanel('host'); }
    else { state.framedTab = t.id; renderDrawer(); }
  };
  item.addEventListener('pointerdown', onDown);
}
async function confirmDeleteTab(index) {
  const t = state.tabs[index]; if (!t) return;
  const ok = await confirmDialog('删除项目', `删除「${t.name || '未命名'}」？`, '删除', '取消', true);
  if (ok) { deleteTab(index); if (state.drawerOpen) renderDrawer(); }
}
async function showChartOps(index) {
  const t = state.tabs[index]; if (!t) return;
  const pick = await showDialog({ title: t.name || '未命名', message: '选择操作', buttons: [{ label: '取消', cls: 'plain' }, { label: '复制', cls: 'primary' }, { label: '导出谱面', cls: 'primary' }] });
  if (pick === '复制') { duplicateTab(index); if (state.drawerOpen) renderDrawer(); }
  else if (pick === '导出谱面') await exportTabAt(index);
}
/** 真正导出一个项目的谱面（进度弹窗 + 取消 + 下载）；主页项目「导出谱面」与 AI project.export 共用 */
async function exportTabAt(index) {
  const t = state.tabs[index]; if (!t) return false;
  if (index === state.current) syncCurrentFromInputs();
  const draft = await loadDraftSmart(t.id);
  const meta = tabMeta(t);
  const extraAssets = {};
  try { for (const k of await idbKeys(`asset:${t.id}:`)) { const b = await idbGet(k); if (b) extraAssets[k.slice(`asset:${t.id}:`.length)] = b; } } catch (_) {}
  const ok = await exportWithProgress('导出谱面', `${sanitizeName(t.name || 'chart')}.zip`, async (opt) => buildPezBlob(meta, draft?.lines || [], draft?.notes || [], {
    audioBlob: t.music ? await mediaBlob(t.id, 'music') : null, audioName: t.musicLabel || '', imageBlob: t.image ? await mediaBlob(t.id, 'image') : null, imageName: t.imageLabel || '',
    noiseAreas: draft?.noiseAreas || [], videos: draft?.videos || [], extraEffects: draft?.extraEffects || '', extraAssets, ...opt,
  }));
  return !!ok;
}
/** 导出进度弹窗：真实进度（buildPezBlob onProgress）+ 取消 */
async function exportWithProgress(title, filename, buildFn) {
  const root = $('modalRoot'); root.innerHTML = ''; root.classList.remove('hidden');
  const card = el('div', 'modal-card'); card.appendChild(el('div', 'modal-title', title));
  const body = el('div', 'modal-body', '准备导出…'); card.appendChild(body);
  const bar = el('div', 'modal-progress'); const fill = el('i'); bar.appendChild(fill); card.appendChild(bar);
  const txt = el('div', 'modal-progress-text', '0%'); card.appendChild(txt);
  const actions = el('div', 'modal-actions'); const cancel = el('button', 'modal-btn plain', '取消'); actions.appendChild(cancel); card.appendChild(actions);
  root.appendChild(card);
  let cancelled = false;
  cancel.onclick = () => { cancelled = true; root.classList.add('hidden'); root.innerHTML = ''; };
  await new Promise((r) => setTimeout(r, 20));
  try {
    const blob = await buildFn({
      isCancelled: () => cancelled,
      onProgress: (p, label) => {
        if (cancelled) return;
        const pc = Math.round(clamp(p, 0, 1) * 100);
        fill.style.width = pc + '%'; txt.textContent = pc + '%'; if (label) body.textContent = label;
      },
    });
    if (cancelled) return false;
    root.classList.add('hidden'); root.innerHTML = '';
    downloadBlob(blob, filename);
    toast('已导出');
    return true;
  } catch (e) {
    if (cancelled || (e && (e.cancelled || e.message === 'cancelled'))) return false;
    root.classList.add('hidden'); root.innerHTML = '';
    await showDialog({ title: title + '失败', message: String((e && e.message) || e), buttons: ['确定'] });
    return false;
  }
}
function exportAllLogs() {
  let text = state.log.join('\n') || '（暂无日志）';
  const crashes = takeCrashLogs();
  if (crashes.length) {
    text += '\n\n==== 上次崩溃 ====\n' + crashes.map((c) => `[${new Date(c.t).toLocaleString()}] ${c.msg}\n${c.stack || ''}`).join('\n\n');
  }
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, 'frphi_log.txt');
}
// ================================================================ 隐私政策 / 崩溃日志
function maybeShowPrivacy() {
  if (isPrivacyAccepted()) return;
  const show = async () => {
    let t = (typeof window !== 'undefined' && window.__FRPHI_PRIVACY__) || '';
    if (!t) { try { const r = await fetch('assets/privacy_policy.txt'); if (r.ok) t = await r.text(); } catch (_) {} }
    if (!t) t = 'FRPHI 网页端全部数据保存在本机浏览器（localStorage / IndexedDB），不会上传到任何服务器，除非你主动配置并调用 AI 接口。';
    const pick = await showDialog({
      title: 'FRPHI 隐私政策',
      html: `<div style="max-height:46vh;overflow:auto;white-space:pre-wrap">${escapeHtml(t)}</div>`,
      buttons: [{ label: '不同意', cls: 'plain' }, { label: '同意', cls: 'primary' }],
    });
    if (pick === '同意') { acceptPrivacy(); return; }
    await showDialog({ title: 'FRPHI', message: '需要同意隐私政策后才能使用 FRPHI。', buttons: ['知道了'] });
    await show();
  };
  show();
}
function installCrashLog() {
  window.addEventListener('error', (e) => { try { pushCrashLog({ t: Date.now(), msg: (e && e.message) || 'error', stack: (e && e.error && e.error.stack) || `${e.filename || ''}:${e.lineno || ''}` }); } catch (_) {} });
  window.addEventListener('unhandledrejection', (e) => { try { const r = e && e.reason; pushCrashLog({ t: Date.now(), msg: 'unhandledrejection: ' + (r && r.message ? r.message : String(r)), stack: (r && r.stack) || '' }); } catch (_) {} });
}

// 左/右灰条：主界面与选曲页切换
function bindPlayBar(elm) {
  let sx = 0, sy = 0, down = false, follow = false, nonFollow = false, startProgress = 0;
  elm.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault(); e.stopPropagation(); down = true; sx = e.clientX; sy = e.clientY; follow = false; nonFollow = false;
    startProgress = state.view === 'play' ? 1 : 0;
    elm.setPointerCapture?.(e.pointerId);
  });
  elm.addEventListener('pointermove', (e) => {
    if (!down) return; e.stopPropagation();
    const dx = e.clientX - sx, dy = e.clientY - sy, scale = state.fit || 1;
    const onMain = startProgress < 0.5;
    const rightDir = onMain ? dy > 0 : dy < 0;
    const vertical = Math.abs(dy) > Math.abs(dx);
    if ((Math.abs(dx) > 8 || Math.abs(dy) > 8) && (!rightDir || !vertical)) nonFollow = true;
    if (rightDir && vertical && !nonFollow) follow = true;
  });
  const up = (e) => {
    if (!down) return; down = false; e.stopPropagation();
    const dx = (e.clientX - sx) / (state.fit || 1), dy = (e.clientY - sy) / (state.fit || 1);
    const onMain = startProgress < 0.5;
    if (!follow || nonFollow) { toggleHomePlay(); return; }
    const p = dy / H;
    const crossed = onMain ? p >= 0.6 : p <= -0.6; // 选曲页进度 <0.4 等价于向上滑超过 60%
    if (crossed) toggleHomePlay();
  };
  elm.addEventListener('pointerup', up); elm.addEventListener('pointercancel', () => { down = false; });
}
function toggleHomePlay() { switchHomePlay(state.view === 'home'); }
function switchHomePlay(toPlay) {
  if (toPlay) {
    syncCurrentFromInputs(); saveTabs(); renderPlayList();
    showView('play'); layoutPlayCover();
    try { $('playView').animate([{ transform: 'translateY(-100%)' }, { transform: 'translateY(0)' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' }); } catch (_) {}
  } else {
    showHome();
    try { $('homeView').animate([{ transform: 'translateY(-25%)' }, { transform: 'translateY(0)' }], { duration: 180, easing: 'ease-out' }); } catch (_) {}
  }
}

// ================================================================ 右侧抽屉内容
function openRightPanel(mode) {
  state.rightMode = mode; state.rightOpen = true; rightPanelToken++;
  renderRightPanel();
  const div = $('drawerDivider'), rp = $('rightPanel');
  div.classList.remove('hidden'); rp.classList.remove('hidden');
  requestAnimationFrame(() => rp.classList.add('open'));
  renderDrawer();
}
function closeRightPanel() {
  if (!state.rightOpen) return;
  state.rightOpen = false; const token = ++rightPanelToken;
  const rp = $('rightPanel'); rp.classList.remove('open');
  setTimeout(() => { if (token === rightPanelToken && !state.rightOpen) { $('drawerDivider').classList.add('hidden'); rp.classList.add('hidden'); } }, 170);
}
function renderRightPanel() {
  const body = $('rightPanelBody'); body.innerHTML = '';
  const mode = state.rightMode;
  if (mode === 'about') {
    body.appendChild(el('div', 'rp-title', '版权声明 · Credits'));
    const msg = el('div', 'rp-msg');
    msg.textContent = 'FRPHI 原创代码以 GNU GPL-3.0 开源。\n\n· 谱面解析 / 判定 / 渲染语义参考 Phira（GPL-3.0）与 Re:PhiEdit（MIT）等上游项目，均为独立实现。\n· BPM 检测算法思路参考 SoundTouch（LGPL-2.1）、aubio（GPL-3.0）与 librosa（ISC）。\n· 噪域数据语义参考 Re:PhiEdit Next（PolyForm Noncommercial 1.0.0），FRPHI 独立重写。\n· 谱面中的音乐、曲绘等素材版权归各自权利人所有。\n\n网页端为 Android 版的 1:1 移植：逻辑舞台 1600×900（16:9），所有手势由鼠标左键模拟触屏。';
    body.appendChild(msg);
    const row = el('div', 'rp-line');
    const b1 = el('button', 'rp-btn', 'GPL-3.0'); const b2 = el('button', 'rp-btn', '隐私政策'); const b3 = el('button', 'rp-btn', '关闭');
    b1.onclick = () => showGpl(); b2.onclick = () => showPrivacy(); b3.onclick = () => closeRightPanel();
    row.append(b1, b2, b3); body.appendChild(row);
  } else if (mode === 'respack') {
    renderResPackPanel(body);
  } else if (mode === 'aiChat') {
    renderHomeAi(body);
  } else if (mode === 'aiSettings') {
    renderAiSettingsPanel(body);
  } else if (mode === 'host' || mode === 'client') {
    renderCoopPanel(body, mode);
  } else {
    // 联机面板（仅界面；网页端不实现 P2P 房间）
    const isHost = mode === 'host';
    body.appendChild(el('div', 'rp-title', isHost ? '联机 · 服务端' : '联机 · 加入房间'));
    body.appendChild(el('div', 'rp-msg', '房间状态：未连接\n网页端保留联机面板与操作入口；房间发现与直连依赖 Android 端 FRPHI 的局域网服务。'));
    if (isHost) {
      const row = el('div', 'rp-line'); row.style.marginTop = '6px';
      row.append(el('span', 'rp-sub', '密码位数：'));
      for (const n of [2, 4, 6, 8]) { const b = el('button', 'rp-btn small', String(n)); b.onclick = () => toast('已设置密码位数 ' + n); row.append(b); }
      body.appendChild(row);
      const b = el('button', 'rp-btn blue', '开房'); b.style.marginTop = '8px'; b.onclick = () => toast('网页端未启用联机服务'); body.appendChild(b);
    } else {
      for (const ph of ['服务器 IP（如 192.168.1.5）', '端口', '房间密码']) { const inp = el('input', 'rp-box'); inp.placeholder = ph; inp.style.marginTop = '5px'; body.appendChild(inp); }
      const row = el('div', 'rp-line'); row.style.marginTop = '8px';
      const b1 = el('button', 'rp-btn blue', '加入房间'); const b2 = el('button', 'rp-btn', '找房间');
      b1.onclick = () => toast('网页端未启用联机服务'); b2.onclick = () => toast('网页端未启用联机服务');
      row.append(b1, b2); body.appendChild(row);
    }
    const row = el('div', 'rp-line'); row.style.marginTop = '8px';
    const c = el('button', 'rp-btn', '关闭'); c.onclick = () => closeRightPanel(); row.appendChild(c); body.appendChild(row);
  }
}

// ================================================================ 联机 Coop 面板 / 玩家窗口 / 你写我打
function coopName() { try { return localStorage.getItem('frphi_coop_name') || '网页端玩家'; } catch (_) { return '网页端玩家'; } }
function coopNameSave(v) { try { localStorage.setItem('frphi_coop_name', String(v || '网页端玩家').trim().slice(0, 24)); } catch (_) {} }
function coopChartText() {
  try {
    if (state.view === 'record' && state.rec && editor) return JSON.stringify({ m: editor.meta, d: editor.makeDraft() });
    const t = state.tabs[state.current]; if (!t) return '';
    return JSON.stringify({ m: tabMeta(t), d: loadDraftRaw(t.id) || null });
  } catch (_) { return ''; }
}
/** 收到远端谱面：编辑页打开着就热更新编辑器，否则写进临时「联机」项目 */
function applyCoopChart(text, src = '') {
  if (!text || (src && Coop.myCid && src === Coop.myCid)) return;
  let env; try { env = JSON.parse(text); } catch (_) { return; }
  if (!env || !env.d) return;
  if (state.view === 'record' && state.rec && recordUI && recordUI.applyCoopChart) { recordUI.applyCoopChart(env, src); return; }
  let tab = state.tabs.find((t) => t.roomRole === 'client');
  const fresh = !tab;
  if (!tab) { tab = { ...defaultTab(), roomRole: 'client', createdMs: Date.now() }; state.tabs.push(tab); }
  const m = env.m || {};
  tab.name = m.name || tab.name || '联机谱面'; tab.composer = m.composer || ''; tab.charter = m.charter || ''; tab.level = m.level || '';
  tab.bpm = String(m.bpm ?? 120); tab.bpmOffset = String(m.bpmOffsetMs ?? 0); tab.speed = String(m.speed ?? 1);
  tab.linePos = String(Math.round(m.linePosPct ?? 60)); tab.delay = String(m.delayMs ?? 0);
  tab.hLines = String(m.hLines ?? 4); tab.vLines = String(m.vLines ?? 8);
  tab.bpmSegments = (m.bpmSegments && m.bpmSegments.length > 1) ? m.bpmSegments.map((s) => `${s.startMs}:${s.bpm}`).join('|') : '';
  tab.lastMod = Date.now();
  saveDraftRaw(tab.id, env.d);
  saveTabs(); renderTabs(); if (fresh) logEvent('coop', '已创建联机临时项目');
  if (state.drawerOpen) renderDrawer();
}
/** 把当前项目的音频/背景图设为房间共享素材（客户端加入时收到） */
async function refreshRoomMedia() {
  if (Coop.role !== COOP_ROLE_HOST) return;
  try {
    const tab = (state.rec && state.rec.tab) ? state.rec.tab : state.tabs[state.current];
    if (!tab) return;
    const music = tab.music ? await mediaBlob(tab.id, 'music') : null;
    const image = tab.image ? await mediaBlob(tab.id, 'image') : null;
    setRoomMedia({ music, musicLabel: tab.musicLabel || '', image, imageLabel: tab.imageLabel || '' });
  } catch (_) {}
}
function closeCoopRoom() {
  if (!Coop.isInRoom()) return '当前没有联机房间';
  coopLeave(true);
  if (state.rec && editor && editor.playMode && recordUI) recordUI.coopStop();
  renderRightPanel(); renderPlayerWindow();
  return '已退出联机房间';
}
function renderCoopPanel(body, mode) {
  body.appendChild(el('div', 'rp-title', mode === 'host' ? '联机 · 服务端' : '联机 · 加入房间'));
  if (Coop.isInRoom()) {
    const isHost = Coop.role === COOP_ROLE_HOST;
    body.appendChild(el('div', 'rp-msg', (isHost ? `房间已开 · 密码：${Coop.password}（${Coop.password.length} 位）` : `已加入房间（id=${Coop.myId}）`) +
      `\n玩家 ${Coop.players.length} 人 · 同浏览器多开标签页即可联机；跨设备请填 WebSocket 中继地址。`));
    const list = el('div', 'rp-list'); body.appendChild(list);
    for (const p of Coop.orderedPlayers()) {
      const row = el('div', 'rp-item' + (p.id === Coop.myId ? ' active' : ''));
      row.appendChild(el('div', 'rp-item-name', p.name + (p.id === 0 ? ' · 房主' : '') + (p.color === 1 ? ' · 写谱(蓝)' : p.color === 2 ? ' · 打谱(绿)' : '') + (p.confirmed ? ' · 已确认' : '')));
      row.appendChild(el('div', 'rp-item-sub', `id=${p.id}${p.cid === Coop.myCid ? '（我）' : ''}`));
      list.appendChild(row);
    }
    const row = el('div', 'rp-line'); row.style.marginTop = '8px';
    const b1 = el('button', 'rp-btn blue', '进入编辑页');
    b1.onclick = () => {
      closeRightPanel();
      const tab = state.tabs.find((t) => t.roomRole === 'client') || state.tabs[state.current];
      if (tab) openRecordForTab(tab, { fromPlayPage: false });
    };
    const b2 = el('button', 'rp-btn', '退出房间'); b2.onclick = () => { closeCoopRoom(); };
    const b3 = el('button', 'rp-btn', '关闭'); b3.onclick = () => closeRightPanel();
    row.append(b1, b2, b3); body.appendChild(row);
    return;
  }
  if (mode === 'host') {
    body.appendChild(el('div', 'rp-msg', '开房后其他标签页/设备输入密码即可加入。进入编辑页后点「玩家列表」可框蓝方（写谱）/ 绿方（打谱）、开始「你写我打」。'));
    const nameI = el('input', 'rp-box'); nameI.placeholder = '房主昵称'; nameI.value = coopName(); nameI.style.marginTop = '5px'; body.appendChild(nameI);
    const relayI = el('input', 'rp-box'); relayI.placeholder = 'WebSocket 中继地址（可选，跨设备用 ws://…）'; relayI.style.marginTop = '5px'; body.appendChild(relayI);
    let digits = 4; const row = el('div', 'rp-line'); row.style.marginTop = '6px'; row.append(el('span', 'rp-sub', '密码位数：'));
    const dbtns = [];
    for (const n of [2, 4, 6, 8]) { const b = el('button', 'rp-btn small' + (n === 4 ? ' blue' : ''), String(n)); b.onclick = () => { digits = n; dbtns.forEach((x) => x.classList.toggle('blue', x === b)); }; dbtns.push(b); row.append(b); }
    body.appendChild(row);
    const go = el('button', 'rp-btn blue', '开房'); go.style.marginTop = '8px';
    go.onclick = () => {
      coopNameSave(nameI.value);
      const pw = hostRoom({ name: nameI.value.trim() || coopName(), pwDigits: digits, relay: relayI.value.trim(), chart: coopChartText() });
      if (!pw) { toast('开房失败：浏览器不支持联机通道'); return; }
      refreshRoomMedia();
      renderRightPanel(); toast('房间已开，密码 ' + pw);
    };
    body.appendChild(go);
    const c = el('button', 'rp-btn', '关闭'); c.style.marginTop = '6px'; c.onclick = () => closeRightPanel(); body.appendChild(c);
  } else {
    body.appendChild(el('div', 'rp-msg', '输入房主显示的密码加入房间；或点「找房间」自动发现同浏览器的房间并快速加入。'));
    const nameI = el('input', 'rp-box'); nameI.placeholder = '昵称'; nameI.value = coopName(); nameI.style.marginTop = '5px'; body.appendChild(nameI);
    const pwI = el('input', 'rp-box'); pwI.placeholder = '房间密码'; pwI.style.marginTop = '5px'; body.appendChild(pwI);
    const relayI = el('input', 'rp-box'); relayI.placeholder = 'WebSocket 中继地址（可选）'; relayI.style.marginTop = '5px'; body.appendChild(relayI);
    const row = el('div', 'rp-line'); row.style.marginTop = '8px';
    const b1 = el('button', 'rp-btn blue', '加入房间'); const b2 = el('button', 'rp-btn', '找房间'); const b3 = el('button', 'rp-btn', '关闭');
    const doJoin = async (pw) => {
      coopNameSave(nameI.value);
      const res = await joinRoom({ pw, name: nameI.value.trim() || coopName(), relay: relayI.value.trim() });
      if (!res.ok) { toast('加入失败：' + (res.msg || '未找到房间或密码错误')); renderRightPanel(); return; }
      renderRightPanel(); applyCoopChart(Coop.chartText, ''); toast('已加入房间');
    };
    b1.onclick = () => doJoin(pwI.value.trim());
    b2.onclick = async () => {
      toast('正在找房间…');
      const found = await discoverRoom(2400, relayI.value.trim());
      if (!found) { toast('附近没有找到房间'); return; }
      const res = await joinRoom({ pw: found.quickToken, name: nameI.value.trim() || coopName(), relay: relayI.value.trim() });
      if (!res.ok) { toast('加入失败：' + (res.msg || '')); return; }
      renderRightPanel(); applyCoopChart(Coop.chartText, ''); toast('已快速加入：' + (found.name || '房间'));
    };
    row.append(b1, b2, b3); body.appendChild(row); b3.onclick = () => closeRightPanel();
  }
}
// ---- 玩家列表窗口（recordView 内，Tab / 「玩家列表」按钮打开）
function renderPlayerWindow() {
  const win = $('playerWindow'); if (!win) return;
  const open = !!state.playerWinOpen && state.view === 'record';
  win.classList.toggle('hidden', !open);
  if (!open) return;
  const inRoom = Coop.isInRoom(); const me = Coop.me();
  $('pwTitle').textContent = inRoom ? (Coop.role === COOP_ROLE_HOST ? '玩家列表 · 房主' : '玩家列表 · 已加入') : '玩家列表 · 未联机';
  $('pwStatus').textContent = inRoom
    ? `我：id=${Coop.myId}${me && me.color === 1 ? '（写谱 蓝）' : me && me.color === 2 ? '（打谱 绿）' : '（未框住）'} · ${Coop.players.length}/9 人` + (Coop.gamePaused ? ' · 已暂停' : '')
    : '未联机：回主界面右侧抽屉开房 / 加入房间';
  const list = $('pwList'); list.innerHTML = '';
  if (inRoom) for (const p of Coop.orderedPlayers()) {
    const row = el('div', 'pw-item');
    const dot = el('div', 'pw-dot'); dot.style.background = p.color === 1 ? '#1E88E5' : p.color === 2 ? '#43A047' : '#666'; row.appendChild(dot);
    row.appendChild(el('div', 'pw-name', p.name + (p.id === 0 ? ' · 房主' : '') + (p.id === Coop.myId ? '（我）' : '') + (p.confirmed ? ' · 已确认' : '') + (p.id === Coop.myId ? ` · id=${p.id}` : '')));
    const mk = (t, cls, fn) => { const b = el('button', 'pw-btn' + (cls ? ' ' + cls : ''), t); b.addEventListener('click', (e) => { e.stopPropagation(); fn(); renderPlayerWindow(); }); return b; };
    row.appendChild(mk('蓝', p.color === 1 ? 'on-blue' : '', () => setFrame(p.id, 1)));
    row.appendChild(mk('绿', p.color === 2 ? 'on-green' : '', () => setFrame(p.id, 2)));
    if (Coop.role === COOP_ROLE_HOST && p.id !== 0) row.appendChild(mk('✕', 'danger', () => kickPlayer(p.id)));
    list.appendChild(row);
  }
  const log = $('pwChatLog'); log.innerHTML = '';
  for (const c of Coop.chatLog.slice(-30)) log.appendChild(el('div', '', `${c.n}：${c.d}`));
  log.scrollTop = log.scrollHeight;
  const act = $('pwActions'); act.innerHTML = '';
  if (inRoom) {
    const isHost = Coop.role === COOP_ROLE_HOST; const isBlue = !!(me && me.color === 1);
    const mkA = (t, cls, fn) => { const b = el('button', 'pw-btn' + (cls ? ' ' + cls : ''), t); b.addEventListener('click', () => { fn(); renderPlayerWindow(); }); act.appendChild(b); };
    if (isHost || isBlue) mkA(Coop.gameOn ? '重新开始你写我打' : '开始你写我打', 'on-blue', () => requestStart(state.recPrefs.gameDelaySec ?? 1));
    if (Coop.pendingAsk && !isHost) mkA('确认开始', 'on-blue', () => confirmPlayer());
    if (Coop.gameOn) {
      if (!Coop.gamePaused) mkA('暂停', '', () => pauseGame()); else mkA('继续', '', () => resumeGame());
      mkA('停止', 'danger', () => stopGame());
    }
  }
}
function togglePlayerWindow(open) {
  state.playerWinOpen = open === undefined ? !state.playerWinOpen : !!open;
  renderPlayerWindow();
  return state.playerWinOpen;
}
function bindPlayerWindow() {
  $('pwClose').addEventListener('click', () => togglePlayerWindow(false));
  const send = () => { const inp = $('pwChatInput'); const t = inp.value.trim(); if (!t) return; inp.value = ''; sendChat(t); renderPlayerWindow(); };
  $('pwChatSend').addEventListener('click', send);
  $('pwChatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
}
function bindCoopCallbacks() {
  Coop.cb.onPlayers = () => { if (state.rightOpen && (state.rightMode === 'host' || state.rightMode === 'client')) renderRightPanel(); renderPlayerWindow(); };
  Coop.cb.onStatus = (msg) => { logEvent('coop', String(msg || '')); if (state.rightOpen) renderRightPanel(); };
  Coop.cb.onChart = (text, remote, src) => { applyCoopChart(text, src || ''); };
  Coop.cb.onChat = () => renderPlayerWindow();
  Coop.cb.onMedia = async (m) => {
    const tab = state.tabs.find((t) => t.roomRole === 'client'); if (!tab) return;
    try {
      if (m.music) { await idbPut(`media:${tab.id}:music`, m.music); tab.music = `idb:${tab.id}:music`; tab.musicLabel = m.musicLabel || '房间音频'; }
      if (m.image) { await idbPut(`media:${tab.id}:image`, m.image); tab.image = `idb:${tab.id}:image`; tab.imageLabel = m.imageLabel || '房间背景'; }
      saveTabs();
      if (state.view === 'record' && state.rec && state.rec.tabId === tab.id && !(editor && editor.playMode) && !Coop.gameOn && !Coop.pendingAsk) openRecordForTab(tab, { fromPlayPage: false });
    } catch (_) {}
  };
  Coop.cb.onJoinErr = (msg) => { toast('加入失败：' + msg); if (state.rightOpen) renderRightPanel(); };
  Coop.cb.onAskStart = (delay) => {
    toast('房主请求开始「你写我打」');
    confirmDialog('你写我打', `房主请求开始「你写我打」（延迟 ${delay}s）。接受吗？`, '接受', '拒绝', false).then((ok) => { if (ok) confirmPlayer(); });
  };
  Coop.cb.onStart = (delay) => {
    const doStart = () => {
      if (!Coop.isInRoom()) return;
      if (recordUI) recordUI.coopStart(0);
      renderPlayerWindow();
    };
    const wait = Math.max(0, Math.round((+delay || 0) * 1000));
    setTimeout(() => {
      if (state.view === 'record' && state.rec) { doStart(); return; }
      const tab = state.tabs.find((t) => t.roomRole === 'client') || state.tabs[state.current];
      if (!tab) return;
      Promise.resolve(openRecordForTab(tab, { fromPlayPage: false })).then(doStart, doStart);
    }, wait);
  };
  Coop.cb.onStop = () => { if (recordUI) recordUI.coopStop(); renderPlayerWindow(); };
  Coop.cb.onPause = () => { if (recordUI) recordUI.coopPause(); renderPlayerWindow(); };
  Coop.cb.onResume = () => { if (recordUI) recordUI.coopResume(); renderPlayerWindow(); };
  Coop.cb.onClosed = (msg) => {
    if (recordUI && state.rec) recordUI.coopStop();
    renderPlayerWindow(); if (state.rightOpen) renderRightPanel();
    if (msg) toast(msg);
  };
}

// ================================================================ 资源包（导入 / 使用 / 导出 / 删除）
function parseInfoYml(text) {
  const out = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!line || line.startsWith('#') || /^[\s\t]/.test(line)) continue;
    const i = line.indexOf(':'); if (i <= 0) continue;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}
async function importResPackZip(file) {
  if (!window.JSZip) { toast('缺少 ZIP 解析库'); return false; }
  let zip; try { zip = await window.JSZip.loadAsync(file); } catch (_) { await showDialog({ title: '导入资源包失败', message: '不是有效的 zip 文件。', buttons: ['确定'] }); return false; }
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  const infoName = names.find((n) => n.replace(/\\/g, '/').split('/').pop().toLowerCase() === 'info.yml');
  if (!infoName) { await showDialog({ title: '导入资源包失败', message: '压缩包里缺少 info.yml（不是 Phira 资源包）。', buttons: ['确定'] }); return false; }
  const baseDir = infoName.replace(/\\/g, '/').split('/').slice(0, -1).join('/');
  const info = parseInfoYml(await zip.files[infoName].async('string'));
  const findFile = (fname) => names.find((n) => n.replace(/\\/g, '/') === (baseDir ? baseDir + '/' : '') + fname) || names.find((n) => n.replace(/\\/g, '/').split('/').pop().toLowerCase() === fname.toLowerCase());
  const want = ['click.png', 'hold.png', 'flick.png', 'drag.png', 'click_mh.png', 'hold_mh.png', 'flick_mh.png', 'drag_mh.png', 'hit_fx.png'];
  const images = {}; const missing = [];
  for (const f of want) {
    const n = findFile(f);
    if (n) images[f.replace('.png', '')] = await zip.files[n].async('blob');
    else if (!f.includes('_mh')) missing.push(f);
  }
  if (missing.length) { await showDialog({ title: '导入资源包失败', message: '资源包缺少必要贴图：' + missing.join('、'), buttons: ['确定'] }); return false; }
  const sounds = {};
  for (const s of ['click', 'drag', 'flick']) for (const ext of ['ogg', 'wav', 'mp3']) { const n = findFile(s + '.' + ext); if (n) { sounds[s] = await zip.files[n].async('blob'); break; } }
  const id = uid();
  for (const [k, b] of Object.entries(images)) await idbPut(`respack:${id}:${k}.png`, b);
  for (const [k, b] of Object.entries(sounds)) await idbPut(`respack:${id}:${k}.sound`, b);
  const hitFx = info.hitFx ? String(info.hitFx).match(/-?\d+/g) : null;
  const rp = {
    id, name: info.name || file.name.replace(/\.[^.]+$/, ''), author: info.author || '',
    hitFxCols: hitFx ? +hitFx[0] : 8, hitFxRows: hitFx ? +hitFx[1] : 7,
    hitFxDurationMs: Math.round((parseFloat(info.hitFxDuration) || 0.5) * 1000), hitFxScale: parseFloat(info.hitFxScale) || 1,
  };
  const meta = loadResPackMeta(); meta.list.push(rp); meta.active = id; saveResPackMeta(meta);
  await applyResPackById(id);
  toast('已导入并使用资源包：' + rp.name);
  return true;
}
async function applyResPackById(id) {
  const meta = loadResPackMeta(); meta.active = id || ''; saveResPackMeta(meta);
  if (!id) { await editor.applyResPack(null); return; }
  const rp = meta.list.find((x) => x.id === id); if (!rp) return;
  const images = {}, sounds = {};
  for (const k of await idbKeys(`respack:${id}:`)) {
    const b = await idbGet(k); if (!b) continue;
    const name = k.slice(`respack:${id}:`.length);
    if (name.endsWith('.png')) images[name.slice(0, -4)] = b; else if (name.endsWith('.sound')) sounds[name.slice(0, -6)] = b;
  }
  await editor.applyResPack({ name: rp.name, images, sounds, hitFxCols: rp.hitFxCols, hitFxRows: rp.hitFxRows, hitFxDurationMs: rp.hitFxDurationMs, hitFxScale: rp.hitFxScale });
}
async function respackOps(rp) {
  const pick = await showDialog({ title: rp.name, message: '资源包操作', buttons: ['取消', '导出资源包', '删除'] });
  if (pick === '导出资源包') {
    const zip = new window.JSZip();
    const info = `name: ${rp.name}\nauthor: ${rp.author || ''}\nhitFx: [${rp.hitFxCols}, ${rp.hitFxRows}]\nhitFxDuration: ${(rp.hitFxDurationMs || 500) / 1000}\nhitFxScale: ${rp.hitFxScale || 1}\n`;
    zip.file('info.yml', info);
    for (const k of await idbKeys(`respack:${rp.id}:`)) {
      const b = await idbGet(k); if (!b) continue;
      const name = k.slice(`respack:${rp.id}:`.length);
      zip.file(name.endsWith('.sound') ? name.slice(0, -6) + '.ogg' : name, b);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, sanitizeName(rp.name) + '.zip'); toast('已导出资源包');
  } else if (pick === '删除') {
    await idbDelPrefix(`respack:${rp.id}:`);
    const meta = loadResPackMeta(); meta.list = meta.list.filter((x) => x.id !== rp.id); if (meta.active === rp.id) meta.active = ''; saveResPackMeta(meta);
    if (!meta.active) await editor.applyResPack(null);
    renderRightPanel();
  }
}
function renderResPackPanel(body) {
  body.appendChild(el('div', 'rp-title', '资源包'));
  const meta = loadResPackMeta();
  body.appendChild(el('div', 'rp-msg', meta.list.length ? '点条目切换使用；长按条目可导出 / 删除。自定义资源包会替换编辑与打歌时的贴图、打击特效与音效。' : '当前使用内置贴图与音效。可导入 Phira 资源包 zip（info.yml + click/hold/flick/drag(+_mh).png + hit_fx.png + 音效）。'));
  const list = el('div', 'rp-list'); body.appendChild(list);
  const row0 = el('div', 'rp-item' + (!meta.active ? ' active' : ''));
  row0.appendChild(el('div', 'rp-item-name', '内置资源包'));
  row0.appendChild(el('div', 'rp-item-sub', meta.active ? '点击使用' : '使用中'));
  row0.onclick = async () => { await applyResPackById(''); renderRightPanel(); };
  list.appendChild(row0);
  for (const rp of meta.list) {
    const row = el('div', 'rp-item' + (meta.active === rp.id ? ' active' : ''));
    row.appendChild(el('div', 'rp-item-name', rp.name));
    row.appendChild(el('div', 'rp-item-sub', `${rp.author || '未知作者'} · ${meta.active === rp.id ? '使用中' : '点击使用'}`));
    row.onclick = async () => { await applyResPackById(rp.id); renderRightPanel(); };
    bindClickLong(row, () => {}, () => respackOps(rp));
    list.appendChild(row);
  }
  const row = el('div', 'rp-line'); row.style.marginTop = '8px';
  const b1 = el('button', 'rp-btn blue', '导入资源包'); const b2 = el('button', 'rp-btn', '像素画板'); const b3 = el('button', 'rp-btn', '关闭');
  b1.onclick = async () => { const f = await pickFile('.zip,.respack,application/zip'); if (f) { const ok = await importResPackZip(f); if (ok) renderRightPanel(); } };
  b2.onclick = () => openPixelBoardFlow();
  b3.onclick = () => closeRightPanel();
  row.append(b1, b2, b3); body.appendChild(row);
  body.appendChild(el('div', 'rp-sub', '像素画板：画笔 / 橡皮 / 油漆桶 / 吸色、形状、色环+RGB+透明度、多图层、撤销重做、框选复制/粘贴/缩放；保存后成为当前资源包的贴图覆盖。'));
}
/** 像素画板入口：选贴图 → 加载（资源包覆盖或内置 data URL）→ 编辑 → 保存进资源包 */
async function openPixelBoardFlow() {
  const keys = ['click', 'hold', 'flick', 'drag', 'click_mh', 'hold_mh', 'flick_mh', 'drag_mh', 'hit_fx'];
  const labels = keys.map((k) => PIXEL_TEX_LABELS[k]);
  const pick = await showDialog({ title: '像素画板', message: '选择要编辑的贴图（保存后写入当前资源包）', buttons: ['取消', ...labels] });
  if (!pick || pick === '取消') return;
  const file = keys[labels.indexOf(pick)]; if (!file) return;
  const meta = loadResPackMeta(); const activeId = meta.active || '';
  let blob = null; try { if (activeId) blob = await idbGet(`respack:${activeId}:${file}.png`); } catch (_) {}
  const builtin = (window.__FRPHI_TEX__ || {})[file] || '';
  const board = openPixelBoard({
    file, label: PIXEL_TEX_LABELS[file], blob: blob || undefined,
    dataUrl: blob ? undefined : builtin,
    maxSide: file === 'hit_fx' ? 0 : 0,
  });
  window.__frphiPixelBoard = board;
  const res = await board.done;
  if (!res) return;
  if (!window.frphi) window.frphi = {};
  window.frphi.lastPixelResult = { file: res.file, width: res.width, height: res.height, size: res.blob.size };
  // 写回资源包
  let m = loadResPackMeta();
  let rp = m.list.find((x) => x.id === (m.active || ''));
  if (!rp) {
    rp = { id: uid(), name: '像素画板资源包', author: '像素画板', hitFxCols: 8, hitFxRows: 7, hitFxDurationMs: 230, hitFxScale: 0.9 };
    m.list.push(rp);
  }
  await idbPut(`respack:${rp.id}:${res.file}.png`, res.blob);
  m.active = rp.id; saveResPackMeta(m);
  await applyResPackById(rp.id);
  renderRightPanel();
  toast('已保存到资源包：' + rp.name);
}

// ================================================================ AI 接口设置（多接口 + 人设）
function renderAiSettingsPanel(body) {
  body.appendChild(el('div', 'rp-title', 'AI 接口设置'));
  const list = loadAiEndpoints(); const active = loadAiActiveIndex();
  body.appendChild(el('div', 'rp-msg', '点条目选用接口；长按编辑（地址 / Key / 模型 / 人设）；未填 Key 时自动走本地节拍引擎离线写谱。'));
  const box = el('div', 'rp-list'); body.appendChild(box);
  list.forEach((ep, i) => {
    const row = el('div', 'rp-item' + (i === active ? ' active' : ''));
    row.appendChild(el('div', 'rp-item-name', ep.name + (i === active ? '（使用中）' : '')));
    row.appendChild(el('div', 'rp-item-sub', (ep.baseUrl || '未填地址') + ' · ' + (ep.model || '') + (ep.apiKey ? ' · 已填 Key' : ' · 未填 Key') + (ep.persona ? ' · 自定义人设' : '')));
    row.onclick = () => { saveAiEndpoints(list, i); renderRightPanel(); toast('已选用：' + ep.name); };
    bindClickLong(row, () => {}, () => openAiEndpointEditor(i));
    box.appendChild(row);
  });
  const row = el('div', 'rp-line'); row.style.marginTop = '8px';
  const add = el('button', 'rp-btn blue', '新建接口'); const close = el('button', 'rp-btn', '关闭');
  add.onclick = () => openAiEndpointEditor(-1);
  close.onclick = () => closeRightPanel();
  row.append(add, close); body.appendChild(row);
}
function openAiEndpointEditor(index) {
  const list = loadAiEndpoints(); const active = loadAiActiveIndex();
  const ep = index >= 0 ? list[index] : { name: `自定义 ${list.length}`, baseUrl: '', apiKey: '', model: 'gpt-4o-mini', persona: '' };
  const root = $('modalRoot'); root.innerHTML = ''; root.classList.remove('hidden');
  const card = el('div', 'modal-card'); card.appendChild(el('div', 'modal-title', index >= 0 ? '编辑接口' : '新建接口'));
  const mkInput = (label, val, ph, multi) => {
    card.appendChild(el('div', 'modal-body', label));
    const t = el(multi ? 'textarea' : 'input');
    t.style.cssText = 'width:100%;margin-top:4px;border:1px solid #D0D5DD;border-radius:8px;padding:8px;font-size:13px;user-select:text;-webkit-user-select:text';
    t.value = val || ''; t.placeholder = ph || ''; if (multi) t.rows = 4;
    card.appendChild(t); return t;
  };
  const nameI = mkInput('名称', ep.name, ''); const urlI = mkInput('接口地址（OpenAI 兼容，…/v1）', ep.baseUrl, 'https://api.deepseek.com/v1');
  const keyI = mkInput('API Key', ep.apiKey, 'sk-…'); const modelI = mkInput('模型', ep.model, 'deepseek-chat');
  const personaI = mkInput('人设（自定义系统提示词，可留空）', ep.persona, '', true);
  const actions = el('div', 'modal-actions');
  const del = el('button', 'modal-btn plain', index > 0 ? '删除' : '清空'); const cancel = el('button', 'modal-btn plain', '取消'); const ok = el('button', 'modal-btn primary', '保存');
  actions.append(del, cancel, ok); card.appendChild(actions); root.appendChild(card);
  const close = () => { root.classList.add('hidden'); root.innerHTML = ''; };
  cancel.onclick = close;
  ok.onclick = () => {
    const n = { ...ep, name: nameI.value.trim() || ep.name, baseUrl: urlI.value.trim().replace(/\/+$/, ''), apiKey: keyI.value.trim(), model: modelI.value.trim() || 'gpt-4o-mini', persona: personaI.value };
    if (index >= 0) list[index] = n; else list.push(n);
    saveAiEndpoints(list, index >= 0 ? active : list.length - 1);
    close(); renderRightPanel(); toast('已保存接口');
  };
  del.onclick = () => {
    if (index > 0) { list.splice(index, 1); saveAiEndpoints(list, clamp(active >= index ? active - 1 : active, 0, list.length - 1)); }
    else { list[0] = { ...OFFICIAL_AI }; saveAiEndpoints(list, 0); }
    close(); renderRightPanel();
  };
}

// ================================================================ AI 生成歌曲 / 主界面改项目信息（离线 agent 指令）
async function generateSong(secs, bpm) {
  const tab = state.tabs[state.current]; if (!tab) return '当前没有项目';
  syncCurrentFromInputs();
  const wav = synthToneWav(secs, bpm);
  await setProjectMusic(tab, wav, `AI 生成歌曲（${secs}秒）`);
  saveTabs(); renderTabs(); if (state.drawerOpen) renderDrawer();
  return `已生成 ${secs} 秒的简单旋律（BPM ${bpm}），并设为当前项目的音乐。`;
}
function applyMeta(obj) {
  const tab = state.tabs[state.current]; if (!tab) return null;
  syncCurrentFromInputs();
  const map = { name: 'editName', composer: 'editComposer', charter: 'editCharter', level: 'editLevel', bpm: 'editBpm', bpmOffset: 'editBpmOffset', speed: 'editSpeed', linePos: 'editLinePos', delay: 'editDelay', hLines: 'editHLines', vLines: 'editVLines' };
  const changed = [];
  for (const [k, id] of Object.entries(map)) if (obj[k] !== undefined && obj[k] !== null && $(id)) { $(id).value = String(obj[k]); changed.push(k); }
  if (!changed.length) return null;
  if (obj.bpm !== undefined) tab.bpmSegments = '';
  syncCurrentFromInputs(); saveTabs(); renderTabs(); restoreTab(tab);
  return `已修改：${changed.join('、')}`;
}

async function showGpl() {
  let txt = 'GNU GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007\n\nFRPHI 原创代码以 GPL-3.0 开源。完整许可证文本见 Android 项目 app/src/main/res/raw/gpl3.txt 或 https://www.gnu.org/licenses/gpl-3.0.txt';
  await showDialog({ title: 'GNU GPL-3.0', html: `<div style="white-space:pre-wrap">${escapeHtml(txt)}</div>`, buttons: ['关闭'], doc: true });
}
async function showPrivacy() {
  let t = (typeof window !== 'undefined' && window.__FRPHI_PRIVACY__) || '';
  if (!t) { try { const r = await fetch('assets/privacy_policy.txt'); if (r.ok) t = await r.text(); } catch (_) {} }
  if (t) { await showDialog({ title: 'FRPHI 隐私政策', html: `<div style="white-space:pre-wrap">${escapeHtml(t)}</div>`, buttons: ['关闭'], doc: true }); return; }
  await showDialog({ title: 'FRPHI 隐私政策', message: '网页端全部数据保存在本机浏览器（localStorage / IndexedDB），不会上传到任何服务器，除非你主动配置并调用 AI 接口。', buttons: ['关闭'] });
}

// ---- 主页 AI 代理（对齐 MainActivity agent：project / room / song / meta / setting / clear_chat / undo）----
const agentUndo = [];
function pushAgentUndo(label, fn) { agentUndo.push({ label, fn }); while (agentUndo.length > 10) agentUndo.shift(); }
function applyMetaAgent(fields) {
  const t = state.tabs[state.current]; if (!t) return null;
  const o = {};
  if (fields.name !== undefined) o.name = String(fields.name);
  if (fields.composer !== undefined) o.composer = String(fields.composer);
  if (fields.charter !== undefined) o.charter = String(fields.charter);
  if (fields.level !== undefined) o.level = String(fields.level);
  if (fields.bpm !== undefined) { const v = +fields.bpm; if (v > 20 && v < 1000) o.bpm = trimNum(v); }
  if (fields.speed !== undefined) { const v = +fields.speed; if (v > 0.05 && v < 100) o.speed = trimNum(v); }
  if (fields.linePos !== undefined) o.linePos = String(clamp(Math.round(+fields.linePos) || 60, 0, 100));
  if (fields.delay !== undefined) o.delay = String(clamp(Math.round(+fields.delay) || 0, -2000, 2000));
  if (fields.bpmOffset !== undefined) o.bpmOffset = String(round3(clamp(+fields.bpmOffset || 0, -60000, 60000)));
  if (fields.hLines !== undefined) o.hLines = String(clamp(Math.round(+fields.hLines) || 4, 1, 16));
  if (fields.vLines !== undefined) o.vLines = String(clamp(Math.round(+fields.vLines) || 8, 1, 32));
  if (!Object.keys(o).length) return null;
  const text = applyMeta(o);
  return text;
}
function removeTabKeepFiles(i) {
  const curId = state.tabs[state.current]?.id;
  const [removed] = state.tabs.splice(i, 1);
  if (!state.tabs.length) { state.current = 0; clearInputs(); }
  else {
    let cur = state.current; if (i < cur) cur--; else if (i === cur) cur = Math.min(cur, state.tabs.length - 1);
    state.current = clamp(cur, 0, state.tabs.length - 1); restoreTab(state.tabs[state.current]);
  }
  saveTabs(); renderTabs(); if (state.drawerOpen) renderDrawer();
  return removed;
}
async function runProjectCmd(cmd) {
  const act = cmd.action || '';
  if (act === 'new') {
    syncCurrentFromInputs();
    const t = defaultTab(); state.tabs.push(t); state.current = state.tabs.length - 1;
    restoreTab(t); saveTabs(); renderTabs(); if (state.drawerOpen) renderDrawer();
    pushAgentUndo('新建项目', () => { removeTabKeepFiles(state.tabs.findIndex((x) => x.id === t.id)); });
    return '已新建一个空项目';
  }
  if (act === 'copy') {
    const src = state.tabs[state.current]; if (!src) return '当前没有项目';
    syncCurrentFromInputs();
    const before = new Set(state.tabs.map((t) => t.id));
    duplicateTab(state.current);
    const created = state.tabs.find((t) => !before.has(t.id));
    if (created) pushAgentUndo(`复制项目「${created.name || '未命名'}」`, () => { removeTabKeepFiles(state.tabs.findIndex((x) => x.id === created.id)); });
    return `已复制项目「${src.name || '未命名'}」`;
  }
  if (act === 'delete_all') {
    if (!state.tabs.length) return '当前没有项目';
    const snap = state.tabs.slice(); const cur = state.current;
    for (const t of snap) { const d = await loadDraftSmart(t.id); if (d) snapDrafts.set(t.id, d); }
    syncCurrentFromInputs();
    state.tabs = []; state.current = 0; clearInputs(); saveTabs(); renderTabs(); if (state.drawerOpen) renderDrawer();
    pushAgentUndo(`清空所有项目（${snap.length} 个）`, () => {
      state.tabs = snap.slice(); state.current = clamp(cur, 0, Math.max(0, snap.length - 1)); saveTabs(); renderTabs();
      if (state.tabs.length) restoreTab(state.tabs[state.current]);
      if (state.drawerOpen) renderDrawer();
    });
    return `已清空所有项目（${snap.length} 个，可撤回）`;
  }
  if (act === 'delete_except' || act === 'keep') {
    let names = Array.isArray(cmd.names) ? cmd.names.map(String) : (cmd.name ? [String(cmd.name)] : [state.tabs[state.current]?.name || '']);
    if (!names.length) return '没有指定要保留的项目';
    const victims = state.tabs.map((t, i) => ({ t, i })).filter(({ t }) => !names.includes(t.name));
    if (!victims.length) return '没有需要删除的项目';
    syncCurrentFromInputs();
    const saved = [];
    for (const { t, i } of victims) saved.push({ t, i, draft: await loadDraftSmart(t.id) });
    for (const { t, i } of victims.sort((a, b) => b.i - a.i)) removeTabKeepFiles(i);
    pushAgentUndo(`删除 ${victims.length} 个项目`, () => {
      for (const s of saved.sort((a, b) => a.i - b.i)) { state.tabs.splice(clamp(s.i, 0, state.tabs.length), 0, s.t); if (s.draft) saveDraftRaw(s.t.id, s.draft); }
      saveTabs(); renderTabs(); if (state.tabs.length) restoreTab(state.tabs[clamp(state.current, 0, state.tabs.length - 1)]); if (state.drawerOpen) renderDrawer();
    });
    return `已删除 ${victims.length} 个项目（保留 ${names.join('、')}）`;
  }
  if (act === 'delete') {
    const byId = String(cmd.id || ''), byName = String(cmd.name || '');
    let idx = byId ? state.tabs.findIndex((t) => t.id === byId) : -1;
    if (idx < 0 && byName) idx = state.tabs.findIndex((t) => t.name === byName);
    if (idx < 0) return '没找到该项目';
    syncCurrentFromInputs();
    const target = state.tabs[idx]; const draft = await loadDraftSmart(target.id); const prevCur = state.current;
    removeTabKeepFiles(idx);
    pushAgentUndo(`删除项目「${target.name || '未命名'}」`, () => {
      state.tabs.splice(clamp(idx, 0, state.tabs.length), 0, target); if (draft) saveDraftRaw(target.id, draft);
      state.current = clamp(prevCur, 0, state.tabs.length - 1); saveTabs(); renderTabs(); restoreTab(state.tabs[state.current]); if (state.drawerOpen) renderDrawer();
    });
    return `已删除项目「${target.name || '未命名'}」（可撤回）`;
  }
  if (act === 'export') {
    const t = state.tabs[state.current]; if (!t) return '当前没有项目';
    const ok = await exportTabAt(state.current);
    return ok ? `已导出「${t.name || '未命名'}」谱面（浏览器已开始下载）` : '导出已取消';
  }
  return null;
}
const snapDrafts = new Map();
function homeAgentCtx() {
  return {
    applyMeta: async (fields) => applyMetaAgent(fields),
    setSetting: (k, v) => { state.recPrefs[k] = v; saveRecPrefs(); return true; },
    roomOp: async (action) => {
      if (action === 'open') { openRightPanel(state.tabs.length ? 'host' : 'client'); return '已打开联机面板'; }
      if (action === 'close') return typeof closeCoopRoom === 'function' ? closeCoopRoom() : '当前没有联机房间';
      return null;
    },
    projectOp: (cmd) => runProjectCmd(cmd),
    generateSong: (secs, bpm) => generateSong(secs, bpm),
    clearChat: async () => { const h = loadAiChat(); h.length = 0; saveAiChat(h); clearAiMemory(); if (state.rightOpen) renderRightPanel(); },
    undoAgent: () => { const top = agentUndo.pop(); if (!top) return '没有可撤回的 AI 操作'; top.fn(); return '已撤回：' + top.label; },
  };
}

// 主界面 AI 面板：复用 record-ui 的 AI 引擎（同一份聊天记录；支持流式对话 / 离线生成歌曲 / 改项目信息）
function renderHomeAi(body) {
  body.appendChild(el('div', 'rp-title', 'AI 助手'));
  const list = el('div', 'rp-chat-list'); body.appendChild(list);
  const history = loadAiChat();
  const repaint = () => {
    list.innerHTML = '';
    if (!history.length) list.appendChild(el('div', 'rp-msg bot', '我是 FRPHI 的 AI 助手。主页与编辑页共用同一份聊天记录。\n未配置接口时支持：「生成歌曲 30 秒 120bpm」「把 BPM 改成 140」「曲名改成 xxx」；配置接口后可直接对话，进编辑页后可写谱/改谱/加关键帧/导出。'));
    for (const [mine, text] of history) list.appendChild(el('div', 'rp-msg ' + (mine ? 'mine' : 'bot'), text));
    list.scrollTop = list.scrollHeight;
  };
  repaint();
  const input = el('input', 'rp-box'); input.placeholder = '给 AI 发消息…'; input.style.marginTop = '6px';
  const row = el('div', 'rp-line'); row.style.marginTop = '6px';
  const send = el('button', 'rp-btn blue', '发送'); const settings = el('button', 'rp-btn', '接口设置'); const clear = el('button', 'rp-btn', '清空'); const song = el('button', 'rp-btn', '生成歌曲');
  row.append(send, settings, clear, song); body.append(input, row);
  const doSend = async (preset) => {
    const text = String(preset !== undefined ? preset : input.value).trim(); if (!text) return; if (preset === undefined) input.value = '';
    history.push([true, text]); saveAiChat(history); repaint();
    let reply = '（AI 引擎未就绪）';
    if (recordUI) {
      try { reply = await recordUI.aiSendHome(text, { history: history.slice(0, -1), list, generateSong, applyMeta, agentCtx: homeAgentCtx() }); }
      catch (e) { reply = '处理失败：' + (e && e.message ? e.message : e); }
    }
    history.push([false, reply]); saveAiChat(history); repaint();
  };
  send.onclick = () => doSend(); input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSend(); } });
  settings.onclick = () => { state.rightMode = 'aiSettings'; renderRightPanel(); };
  clear.onclick = async () => { if (await confirmDialog('清空聊天记录', '清空全部 AI 聊天记录与本地记忆（memory.md）？', '清空', '取消', true)) { history.length = 0; saveAiChat(history); clearAiMemory(); repaint(); } };
  song.onclick = async () => {
    const s = await showDialog({ title: 'AI 生成歌曲', input: { label: '时长（秒，5~180）', value: '30' }, buttons: ['取消', '确定'] });
    if (s === null) return;
    const b = await showDialog({ title: 'AI 生成歌曲', input: { label: 'BPM（40~240）', value: '120' }, buttons: ['取消', '确定'] });
    if (b === null) return;
    await doSend(`生成歌曲 ${clamp(parseInt(s, 10) || 30, 5, 180)} 秒 ${clamp(parseFloat(b) || 120, 40, 240)}bpm`);
  };
}

// ================================================================ 选曲页
function renderPlayList() {
  const list = $('playList'); if (!list) return; list.innerHTML = '';
  const stride = dp(100);
  const plus = el('div', 'play-item plus'); plus.appendChild(el('span', 'plus-sign', '＋'));
  plus.addEventListener('click', () => importFile(true));
  list.appendChild(plus);
  state.playTabs.forEach((c, i) => {
    const score = getScore(c.id);
    const item = el('div', 'play-item');
    const left = el('div', 'pi-left'); left.appendChild(el('div', 'pi-name', c.name || '未命名'));
    if (c.level) left.appendChild(el('div', 'pi-level', c.level));
    const mid = el('div', 'pi-mid');
    const right = el('div', 'pi-right');
    if (score >= 0) {
      const [grade, color] = playGrade(score);
      const g = el('div', 'pi-grade', grade); g.style.color = color; right.appendChild(g);
      right.appendChild(el('div', 'pi-score', String(score).padStart(7, '0')));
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
  if (score >= 1000000) return ['φ', '#FFD54F'];
  if (score < 700000) return ['F', '#9AA0A6'];
  if (score < 820000) return ['C', '#FF8A65'];
  if (score < 880000) return ['B', '#81C784'];
  if (score < 920000) return ['A', '#64B5F6'];
  if (score < 960000) return ['S-', '#BA68C8'];
  return ['S', '#BA68C8'];
}
function attachPlayItem(item, index) {
  let timer = null, sx = 0, sy = 0, down = false, longFired = false;
  item.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault(); e.stopPropagation(); down = true; longFired = false; sx = e.clientX; sy = e.clientY;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!down) return; longFired = true;
      const c = state.playTabs[index]; if (!c) return;
      confirmDialog('删除曲子', `删除「${c.name || '未命名'}」？`, '删除', '取消', true).then((ok) => {
        if (!ok) return;
        state.playTabs.splice(index, 1); savePlayStore(); purgeTabFiles(c.id);
        state.selectedPlayIndex = -1; renderPlayList();
      });
    }, 500);
  });
  const move = (e) => { if (down && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) clearTimeout(timer); };
  const up = () => { if (!down) return; down = false; clearTimeout(timer); if (!longFired) selectPlayItem(index, true); };
  item.addEventListener('pointermove', move); item.addEventListener('pointerup', up); item.addEventListener('pointercancel', () => { down = false; clearTimeout(timer); });
}
function selectPlayItem(index, smooth) {
  const sc = $('playListScroll'); const stride = dp(100);
  const top = index * stride;
  if (smooth) sc.scrollTo({ top, behavior: 'smooth' }); else sc.scrollTop = top;
  state.selectedPlayIndex = index;
  updatePlaySelection();
}
function updatePlaySelection() {
  const sc = $('playListScroll'); const stride = dp(100);
  const items = $$('#playList .play-item').slice(1);
  const n = state.playTabs.length;
  let idx = n <= 0 ? -1 : clamp(Math.floor((sc.scrollTop + 3) / stride), 0, n - 1);
  state.selectedPlayIndex = idx;
  items.forEach((v, i) => v.classList.toggle('selected', i === idx));
}
async function startSelectedChart() {
  const c = state.playTabs[state.selectedPlayIndex];
  if (!c) { toast('先点「＋」导入一首曲子'); return; }
  syncCurrentFromInputs(); saveTabs();
  await openRecordForTab(c, { fromPlayPage: true, autoManualPlay: true });
}
function showPlayView() {
  showView('play'); applyCompatSidebars(); applySideBarVisibility(); renderPlayList(); layoutPlayCover();
  const sc = $('playListScroll'); if (sc && state.playTabs.length && sc.scrollTop === 0) { /* keep */ }
  updatePlaySelection();
}
function restorePlayImages() {
  (async () => {
    const cover = await idbGet('play:cover'); if (cover) { if (state.playCoverUrl) URL.revokeObjectURL(state.playCoverUrl); state.playCoverUrl = URL.createObjectURL(cover); $('playCover').style.backgroundImage = `url("${state.playCoverUrl}")`; }
    const bg = await idbGet('play:bg'); if (bg) { if (state.playBgUrl) URL.revokeObjectURL(state.playBgUrl); state.playBgUrl = URL.createObjectURL(bg); $('playBg').style.backgroundImage = `url("${state.playBgUrl}")`; }
  })();
}
/** 裁掉图片透明边（与 Android 选曲页换图一致） */
async function trimTransparentBlob(file) {
  try {
    const bmp = await new Promise((res, rej) => { const im = new Image(); const u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); }; im.src = u; });
    const w = bmp.naturalWidth, h = bmp.naturalHeight; if (!w || !h) return file;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
    let d; try { d = x.getImageData(0, 0, w, h).data; } catch (_) { return file; }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { if (d[(y * w + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 < x0 || y1 < y0) return file;
    if (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1) return file;
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1; const c2 = document.createElement('canvas'); c2.width = cw; c2.height = ch;
    c2.getContext('2d').drawImage(bmp, x0, y0, cw, ch, 0, 0, cw, ch);
    const blob = await new Promise((res) => c2.toBlob((b) => res(b), 'image/png'));
    return blob || file;
  } catch (_) { return file; }
}
async function pickPlayImage(kind) {
  const file0 = await pickFile('image/*'); if (!file0) return;
  const file = await trimTransparentBlob(file0);
  const key = kind === 'cover' ? 'play:cover' : 'play:bg';
  await idbPut(key, file);
  const url = URL.createObjectURL(file);
  if (kind === 'cover') { if (state.playCoverUrl) URL.revokeObjectURL(state.playCoverUrl); state.playCoverUrl = url; $('playCover').style.backgroundImage = `url("${url}")`; }
  else { if (state.playBgUrl) URL.revokeObjectURL(state.playBgUrl); state.playBgUrl = url; $('playBg').style.backgroundImage = `url("${url}")`; }
  savePlayStore();
}

async function resetPlayImage(kind) {
  const key = kind === 'cover' ? 'play:cover' : 'play:bg';
  await idbDel(key);
  if (kind === 'cover') { if (state.playCoverUrl) URL.revokeObjectURL(state.playCoverUrl); state.playCoverUrl = null; $('playCover').style.backgroundImage = ''; }
  else { if (state.playBgUrl) URL.revokeObjectURL(state.playBgUrl); state.playBgUrl = null; $('playBg').style.backgroundImage = ''; }
  savePlayStore(); toast(kind === 'cover' ? '已恢复默认封面' : '已恢复默认背景');
}
/** 选曲页双指长按 0.5s = 恢复默认封面/背景 */
function bindPlayTwoFingerReset() {
  const pv = $('playView'); const ptrs = new Map(); let timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; };
  pv.addEventListener('pointerdown', (e) => {
    if (state.view !== 'play') return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, target: e.target });
    if (ptrs.size >= 2 && !timer) {
      const first = Array.from(ptrs.values())[0];
      const kind = first.target && first.target.closest && first.target.closest('#playCover') ? 'cover' : 'bg';
      timer = setTimeout(() => { timer = null; resetPlayImage(kind); ptrs.clear(); }, 500);
    }
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) cancel(); };
  pv.addEventListener('pointerup', up); pv.addEventListener('pointercancel', up); pv.addEventListener('pointerleave', up);
}

// 主界面双指横滑 = 切换项目页签（对齐 Android RecordView multiTabX：任何位置双指横滑都切）
function bindHomeTwoFingerSwipe() {
  const hv = $('homeView'); const ptrs = new Map(); let startX = null, consumed = false;
  const avgX = () => { let s = 0; for (const p of ptrs.values()) s += p.x; return s / Math.max(1, ptrs.size); };
  hv.addEventListener('pointerdown', (e) => {
    if (state.view !== 'home') return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { startX = avgX(); consumed = false; }
    else if (ptrs.size > 2) { startX = avgX(); consumed = true; }
  });
  hv.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size !== 2 || startX === null || consumed) return;
    const dx = (avgX() - startX) / (state.fit || 1);
    const th = dp(70);
    if (Math.abs(dx) >= th && state.tabs.length > 1) {
      const dir = dx < 0 ? 1 : -1; // 双指左滑 → 下一个项目
      const next = clamp(state.current + dir, 0, state.tabs.length - 1);
      consumed = true;
      if (next !== state.current) { syncCurrentFromInputs(); switchTab(next); logEvent('ui', `双指横滑切换项目 → ${next}`); }
    }
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) { startX = null; consumed = false; } };
  hv.addEventListener('pointerup', up); hv.addEventListener('pointercancel', up); hv.addEventListener('pointerleave', up);
}
// ================================================================ 延迟校准（WebAudio 精确调度）
const cali = {
  active: false, started: false, finished: false, total: 10, deltas: [], usedDips: new Set(), nodes: [],
  startCtx: 0, firstDipPos: 1600, cycleMs: 2000, beatMs: 400, fallMs: 900, audioLagMs: 0, flashAt: 0, fx: [], raf: null, tapRaf: null,
};
function resizeCalibCanvas(fit) {
  const c = $('calibCanvas'); if (!c) return;
  const eff = clamp((fit || state.fit) * (window.devicePixelRatio || 1), 0.5, 3);
  const w = Math.max(320, Math.round(W * eff)), h = Math.max(180, Math.round(H * eff));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
}
function caliCleanup() {
  cali.active = false;
  if (cali.raf) cancelAnimationFrame(cali.raf); cali.raf = null;
  for (const n of cali.nodes) { try { n.stop(); } catch (_) {} try { n.disconnect(); } catch (_) {} }
  cali.nodes = []; cali.fx = [];
}
function caliPosMs() {
  if (!audio.ctx) return 0;
  // 取听到的位置：用当前 ctx 时间（精确到调度），输出延迟用 getOutputTimestamp 估计
  let ct = audio.ctx.currentTime;
  try { const ts = audio.ctx.getOutputTimestamp ? audio.ctx.getOutputTimestamp() : null; if (ts && ts.contextTime > 0 && ts.performanceTime > 0) { const est = ts.contextTime + (performance.now() - ts.performanceTime) / 1000; if (Math.abs(est - ct) < 0.3) ct = est; } } catch (_) {}
  return Math.max(0, (ct - cali.startCtx) * 1000);
}
function caliScheduleTone(when, durMs, freq, vol) {
  const ctx = audio.ctx;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = 'sine'; osc.frequency.value = freq;
  const dur = durMs / 1000;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(vol, when + 0.004);
  g.gain.setValueAtTime(vol, Math.max(when + 0.004, when + dur - 0.03));
  g.gain.linearRampToValueAtTime(0, when + dur);
  osc.connect(g); g.connect(ctx.destination);
  osc.start(when); osc.stop(when + dur + 0.02);
  cali.nodes.push(osc, g);
}
function caliScheduleAll() {
  const ctx = audio.ensure(); if (!ctx) return;
  const start = ctx.currentTime + 0.18;
  cali.startCtx = start; cali.nodes = [];
  for (let round = 0; round < 30; round++) {
    const base = start + round * 2;
    for (let k = 0; k < 4; k++) caliScheduleTone(base + k * 0.4, 45, 1200, 0.3);
    caliScheduleTone(base + 1.6, 130, 1800, 0.45);
  }
  cali.finished = false; cali.deltas = []; cali.usedDips.clear(); cali.audioLagMs = 0; cali.flashAt = 0; cali.fx = [];
  $('txtCalibDesc').textContent = '跟着节奏「嗒嗒嗒嗒—滴」，听到「滴」就点一下屏幕。前几下音符可能比声音早到线（耳机输出延迟），几次之后会自动对齐。';
  $('txtCalibProgress').textContent = `0 / ${cali.total}`;
  $('txtCalibResult').textContent = '';
  $('btnCalibApply').classList.add('hidden');
}
function startCalibration() {
  audio.ensure();
  caliCleanup(); cali.active = true; cali.started = true;
  caliScheduleAll();
  if (cali.tapRaf) cancelAnimationFrame(cali.tapRaf);
  cali.tapRaf = requestAnimationFrame(caliDraw);
}
function caliDraw() {
  if (!cali.active) return;
  const c = $('calibCanvas'), ctx = c.getContext('2d');
  const s = c.width / W; ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.fillStyle = '#0B0E15'; ctx.fillRect(0, 0, W, H);
  const jy = H * 0.72;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, jy); ctx.lineTo(W, jy); ctx.stroke();
  const real = performance.now();
  // hit fx
  if (cali.fx.length && editor.sheets.hitFx) {
    const sheet = editor.sheets.hitFx, fw = sheet.naturalWidth / 8, fh = sheet.naturalHeight / 7, total = 56;
    for (let k = cali.fx.length - 1; k >= 0; k--) {
      const f = cali.fx[k], age = real - f.at; if (age > 460) { cali.fx.splice(k, 1); continue; }
      const idx = clamp(Math.floor(age * total / 460), 0, 55), col = idx % 8, row = Math.floor(idx / 8), size = dp(150) * 0.9;
      ctx.drawImage(sheet, col * fw, row * fh, fw, fh, f.x - size / 2, f.y - size / 2, size, size);
    }
  }
  // 点击闪光
  const since = real - cali.flashAt;
  if (cali.flashAt && since < 260) {
    const a = 1 - since / 260; ctx.fillStyle = `rgba(0,229,255,${(a * 110 / 255).toFixed(3)})`; ctx.fillRect(0, jy - dp(10), W, dp(20));
  }
  if (cali.started) {
    const now = caliPosMs(); const pxPerMs = (H * 0.55) / cali.fallMs;
    const cycleIdx = Math.floor((now - cali.firstDipPos) / cali.cycleMs);
    const tap = editor.assets.click;
    for (let cc = cycleIdx - 1; cc <= cycleIdx + 1; cc++) {
      const dipAt = cali.firstDipPos + cc * cali.cycleMs;
      const hitAt = dipAt; const dt = hitAt - now;
      if (dt < -150 || dt > cali.fallMs + 60) continue;
      const y = jy - dt * pxPerMs; if (y < -dp(40) || y > jy + dp(30)) continue;
      const alpha = dt < 0 ? clamp(1 - (-dt) / 150, 0, 1) : 1;
      if (tap) { const tw = W * 0.1317, th = tw * tap.naturalHeight / tap.naturalWidth; ctx.globalAlpha = alpha; ctx.drawImage(tap, W / 2 - tw / 2, y - th / 2, tw, th); ctx.globalAlpha = 1; }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.333)'; ctx.beginPath(); ctx.arc(0, jy, dp(3), 0, Math.PI * 2); ctx.arc(W, jy, dp(3), 0, Math.PI * 2); ctx.fill();
  }
  cali.tapRaf = requestAnimationFrame(caliDraw);
}
function caliOnTap(x, y) {
  if (cali.finished || !cali.started) return;
  const real = performance.now(); cali.flashAt = real;
  cali.fx.push({ x, y, at: real }); if (cali.fx.length > 10) cali.fx.shift();
  audio.playSfx('cali_hit', null, 1);
  const pos = caliPosMs();
  const first = cali.firstDipPos, cyc = cali.cycleMs, early = 300, late = 600;
  const k = Math.round((pos - first) / cyc); const dipPos = first + k * cyc; const d = pos - dipPos;
  if (d < -early || d > late) return;
  if (cali.usedDips.has(dipPos)) return;
  if (cali.deltas.length >= cali.total) return;
  cali.usedDips.add(dipPos); cali.deltas.push(d);
  const sorted = cali.deltas.slice().sort((a, b) => a - b);
  const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  cali.audioLagMs = clamp(med, 0, 400);
  $('txtCalibProgress').textContent = `${cali.deltas.length} / ${cali.total}`;
  $('txtCalibResult').textContent = `最近一次：${d >= 0 ? '+' : ''}${Math.round(d)} ms`;
  if (cali.deltas.length >= cali.total) caliFinish();
}
function caliFinish() {
  cali.finished = true; cali.started = false;
  const sorted = cali.deltas.slice().sort((a, b) => a - b);
  const median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const v = clamp(Math.trunc(median), -500, 500);
  const lo = Math.min(...cali.deltas), hi = Math.max(...cali.deltas);
  $('txtCalibDesc').textContent = '校准完成';
  $('txtCalibResult').textContent = `建议延迟：${v} ms（${cali.total} 次中位数，范围 ${Math.round(lo)} ~ ${Math.round(hi)}）`;
  $('btnCalibApply').textContent = `应用 ${v} ms`; $('btnCalibApply').classList.remove('hidden');
  cali.answer = v;
}

// ================================================================ 记录页桥接
async function openRecordForTab(tab, opts) {
  await recordUI.openRecord(tab, opts || {});
}
function saveTabMetaFromEditor(meta) {
  const rec = state.rec; if (!rec) return;
  const t = rec.tab || state.tabs.find((x) => x.id === rec.tabId) || state.playTabs.find((x) => x.id === rec.tabId);
  if (!t) return;
  if (meta) {
    t.bpm = String(trimNum(meta.bpm || 120));
    t.bpmOffset = String(trimNum(meta.bpmOffsetMs || 0));
    t.hLines = String(meta.hLines || 4); t.vLines = String(meta.vLines || 8);
    t.speed = String(trimNum(meta.speed || 1)); t.level = meta.level ?? t.level;
    t.name = meta.name ?? t.name; t.composer = meta.composer ?? t.composer; t.charter = meta.charter ?? t.charter;
    t.delay = String(meta.delayMs ?? t.delay);
    t.bpmSegments = (meta.bpmSegments && meta.bpmSegments.length > 1) ? meta.bpmSegments.map((s) => `${s.startMs}:${s.bpm}`).join('|') : '';
  }
  t.lastMod = Date.now(); saveTabs(); savePlayStore();
}

// ================================================================ 初始化
async function boot() {
  loadRecPrefs(); loadScores();
  audio = new AudioEngine();
  // 先创建编辑器，回调在 recordUI 初始化后转发
  const callbacks = {};
  editor = new Editor($('recordCanvas'), audio, callbacks);
  await editor.loadAssets();
  recordUI = initRecordUI(editor, audio, {
    openRecordForTab, saveTabMetaFromEditor,
    showView, showHome, showPlayView,
    renderTabs, renderPlayList, restoreTab, refreshHome: () => { if (state.tabs[state.current]) restoreTab(state.tabs[state.current]); renderTabs(); }, applyCompatSidebars, applySideBarVisibility,
    getCurrentTab: () => state.tabs[state.current],
    exportCurrentProject: () => {},
    scheduleCoopChart: () => { scheduleChart(coopChartText); refreshRoomMedia(); },
    togglePlayerWindow: (open) => togglePlayerWindow(open),
  });
  Object.assign(callbacks, recordUI.callbacks);
  bindPlayerWindow();
  bindCoopCallbacks();

  // 缩放
  window.addEventListener('resize', fitStage);
  fitStage();
  installCrashLog();

  // 加载数据
  const had = loadTabs();
  if (!had) state.tabs.push(defaultTab());
  const playStore = loadPlayStore();
  cleanupOrphans();
  applyCompatSidebars(); applySideBarVisibility();
  $('sideBar').style.opacity = state.recPrefs.hideSideBars ? '0' : '1';
  $('sideBarRight').style.opacity = state.recPrefs.hideSideBars ? '0' : '1';
  $('sideBarRightPlay').style.opacity = state.recPrefs.hideSideBars ? '0' : '1';
  if (state.tabs.length) { state.current = clamp(state.current, 0, state.tabs.length - 1); restoreTab(state.tabs[state.current]); }
  else clearInputs();
  renderTabs(); renderDrawer(); showView('home');
  maybeShowPrivacy();
  try { const rm = loadResPackMeta(); if (rm.active) await applyResPackById(rm.active); } catch (_) {}
  restorePlayImages();
  restorePlayBgCoverFromStore(playStore);

  // ---- 主界面：按住空白上下拖 = 滚动（Android 触屏习惯；滚轮同样可用）
  bindDragScroll($('homeScroll'), (t) => t.closest('input,button,.drawer-panel,.right-panel,.side-bar-touch,.fab'));
  // ---- 主界面事件
  for (const [id, key] of Object.entries(HOME_FIELDS)) {
    const e = $(id);
    e.addEventListener('input', () => { syncCurrentFromInputs(); const chip = $$('#tabBar .tab-chip')[state.current]; if (chip) chip.textContent = state.tabs[state.current]?.name || '未命名'; });
  }
  $('btnPickMusic').addEventListener('click', onPickMusic);
  $('btnPickImage').addEventListener('click', onPickImage);
  $('btnImport').addEventListener('click', () => importFile(false));
  $('btnStart').addEventListener('click', () => { syncCurrentFromInputs(); if (!state.tabs.length) { toast('先点上面的 ＋ 新建一个项目'); return; } openRecordForTab(state.tabs[state.current], { fromPlayPage: false }); });
  $('btnDetectBpm').addEventListener('click', detectBpmForTab);
  $('btnCalibrate').addEventListener('click', () => { cali.answer = null; showView('calib'); resizeCalibCanvas(state.fit); startCalibration(); });

  // 抽屉与灰条
  $('sideBarTouch').addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return; e.preventDefault();
    const sy = e.clientY; let opened = false;
    const mv = (ev) => { if (!state.drawerOpen && Math.abs(ev.clientY - sy) > dp(6)) { openDrawer(true); opened = true; } };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (!state.drawerOpen) openDrawer(true); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  $('drawerScrim').addEventListener('click', () => { if (!dismissOneLevel()) openDrawer(false); });
  $('drawerPanel').addEventListener('click', (e) => { if (!e.target.closest('.drawer-item')) { if (!dismissOneLevel()) openDrawer(false); } });
  $('drawerScroll').addEventListener('wheel', (e) => { $('drawerScroll').scrollTop += e.deltaY; }, { passive: true });
  bindPlayBar($('sideBarRightTouch')); bindPlayBar($('sideBarRightPlayTouch'));

  // 选曲页
  let snapTimer = null;
  $('playListScroll').addEventListener('scroll', () => {
    updatePlaySelection();
    // 一次滑动只吸到一个项目（位移超过一半就切到下一个，不到一半弹回）
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      const sc = $('playListScroll'); const stride = dp(100); const maxTop = Math.max(0, sc.scrollHeight - sc.clientHeight);
      const idx = clamp(Math.round(sc.scrollTop / stride), 0, state.playTabs.length);
      const target = Math.min(maxTop, idx * stride);
      if (Math.abs(sc.scrollTop - target) > 3) sc.scrollTo({ top: target, behavior: 'smooth' });
    }, 140);
  }, { passive: true });
  $('playListScroll').addEventListener('wheel', (e) => { e.preventDefault(); $('playListScroll').scrollTop += e.deltaY; }, { passive: false });
  $('btnPlayStart').addEventListener('click', startSelectedChart);
  // 长按选曲页封面 / 背景换图
  bindLongPressEl($('playCover'), () => pickPlayImage('cover'));
  bindPlayTwoFingerReset();
  bindHomeTwoFingerSwipe();
  // 选曲页空白长按 = 换背景（与 Android 的 playBg 触摸等价：落入空白区域的按压向上冒泡）
  bindPlayBgLongPress();

  // 校准页
  $('calibView').addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return; e.preventDefault();
    const r = $('calibCanvas').getBoundingClientRect();
    caliOnTap((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H);
  });
  $('btnCalibApply').addEventListener('click', () => {
    const v = cali.answer ?? 0;
    cali.active = false; if (cali.tapRaf) cancelAnimationFrame(cali.tapRaf); caliCleanup();
    syncCurrentFromInputs();
    const tab = state.tabs[state.current]; if (tab) { tab.delay = String(v); saveTabs(); restoreTab(tab); }
    showView('home'); showHome();
  });
  $('btnCalibRetry').addEventListener('click', () => startCalibration());
  $('btnCalibBack').addEventListener('click', () => {
    cali.active = false; cali.started = false; if (cali.tapRaf) { cancelAnimationFrame(cali.tapRaf); cali.tapRaf = null; } caliCleanup();
    showView('home'); showHome();
  });

  // 只允许鼠标左键：屏蔽右键菜单与中键自动滚动（不参与任何操作）
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
  // 首次用户手势解锁音频
  const unlock = () => { audio.ensure(); };
  window.addEventListener('pointerdown', unlock, { capture: true, once: false });
  logEvent('boot', 'FRPHI Web 启动完成');
  window.frphi = {
    state, editor, audio, recordUI, openRecordForTab, showHome, switchHomePlay, cali, pickPlayImage, importPez, applyImported, buildPezBlob, generateSong, applyMeta, applyResPackById, resetPlayImage,
    openPixelBoard, openPixelBoardFlow, homeAgentCtx, runProjectCmd: (cmd) => homeAgentCtx().projectOp(cmd),
    coop: Coop, Coop, renderCoopPanel, renderPlayerWindow, togglePlayerWindow, applyCoopChart, hostRoom, joinRoom, closeCoopRoom, renderRightPanel, openRightPanel,
    coopOps: { setFrame, confirmPlayer, requestStart, pauseGame, resumeGame, stopGame, kickPlayer, sendChat, discoverRoom },
    refreshRoomMedia,
  };
}
function restorePlayBgCoverFromStore(playStore) {}
function bindPlayBgLongPress() {
  const pv = $('playView'); let timer = null, down = false, sx = 0, sy = 0, fired = false;
  pv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (state.view !== 'play') return;
    if (e.target.closest('.play-cover,.play-item,#btnPlayStart,.side-bar,.side-bar-touch')) return;
    // 只在空白背景区域：列表滚动容器 / 内容容器本身，或 playBg
    down = true; fired = false; sx = e.clientX; sy = e.clientY; clearTimeout(timer);
    timer = setTimeout(() => { if (down) { fired = true; pickPlayImage('bg'); } }, 500);
  });
  pv.addEventListener('pointermove', (e) => {
    if (down && (Math.abs(e.clientX - sx) > dp(10) / (state.fit || 1) || Math.abs(e.clientY - sy) > dp(10) / (state.fit || 1))) { clearTimeout(timer); }
  });
  const up = () => { down = false; clearTimeout(timer); };
  pv.addEventListener('pointerup', up); pv.addEventListener('pointercancel', up);
}
function bindLongPressEl(elm, onLong, guard) {
  let timer = null, sx = 0, sy = 0, down = false, fired = false;
  elm.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (guard && !guard()) return;
    down = true; fired = false; sx = e.clientX; sy = e.clientY; clearTimeout(timer);
    timer = setTimeout(() => { if (down) { fired = true; onLong(); } }, 500);
  });
  elm.addEventListener('pointermove', (e) => { if (down && (Math.abs(e.clientX - sx) > dp(10) / (state.fit || 1) || Math.abs(e.clientY - sy) > dp(10) / (state.fit || 1))) clearTimeout(timer); });
  const up = () => { down = false; clearTimeout(timer); };
  elm.addEventListener('pointerup', up); elm.addEventListener('pointercancel', up);
}
/** 鼠标按住拖动滚动容器（模拟手指滑动；不拦截输入框/按钮） */
function bindDragScroll(scroller, ignore) {
  let down = false, sy = 0, startTop = 0, moved = false, pid = null;
  scroller.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (ignore && ignore(e.target)) return;
    down = true; sy = e.clientY; startTop = scroller.scrollTop; moved = false; pid = e.pointerId;
  });
  scroller.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dy = e.clientY - sy;
    if (!moved && Math.abs(dy) > 4) { moved = true; try { scroller.setPointerCapture(pid); } catch (_) {} }
    if (moved) { e.preventDefault(); scroller.scrollTop = startTop - dy / (state.fit || 1); }
  });
  const up = () => { down = false; moved = false; };
  scroller.addEventListener('pointerup', up); scroller.addEventListener('pointercancel', up);
}
async function cleanupOrphans() {
  // 清理没有任何项目引用的草稿与素材（best effort）
  try {
    const ids = new Set([...state.tabs.map((t) => t.id), ...state.playTabs.map((t) => t.id)]);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('frphi_draft_') && !ids.has(key.slice('frphi_draft_'.length))) localStorage.removeItem(key);
    }
  } catch (_) {}
}

boot().catch((e) => {
  console.error(e);
  document.body.innerHTML = `<pre style="color:#fff;padding:24px;white-space:pre-wrap">FRPHI 启动失败：\n${e && (e.stack || e.message || e)}</pre>`;
});
