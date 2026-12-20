// FRPHI 网页端 — 编辑 / 打歌页 UI 控制（DOM 顶栏底栏、其他菜单、侧边抽屉、AI、音符信息、导出、结算）
import {
  $, $$, el, clamp, fmtNum, trimNum, fmt2, fmtHms, fmtDate, pad, deepClone, toast, showDialog, confirmDialog,
  downloadBlob, sanitizeName, rgbText, parseRgb, parseNum, DP, round3, escapeHtml,
} from './util.js';
import {
  state, saveDraftRaw, saveDraftSmart, loadDraftRaw, loadDraftSmart, updateTabMod, setScore, getScore, saveRecPrefs, logEvent,
  loadAiChat, saveAiChat, loadAiCfg, tabMeta, REC_PREF_DEFAULTS,
} from './store.js';
import { idbGet, idbKeys, idbPut, idbDel } from './util.js';
import {
  makeLine, makeNote, makeNoiseArea, lineKind, lineLabel, nextLineName, invalidateLine, lineCache, speedAt, alphaAt, scaleAt, poseOf,
  passOfType, noteDistPx, basePxPerMs, noteWidthPx, noiseSample, noiseRectAt, noiseAlive,
} from './chart.js';
import { buildPezBlob } from './pez.js';
import { runAiTurn, clearAiMemory } from './ai.js';
import { FocusNav } from './focusnav.js';
import { Coop } from './coop.js';

const W = 1600, H = 900;
const dp = (v) => v * DP;
const MENU_ON = '#FFEB3B', MENU_OFF = '#FFFFFF';
const ON_OFF = (on) => on ? MENU_ON : MENU_OFF;

export function initRecordUI(editor, audio, api) {
  const R = {
    menuOpen: false, draggingSeek: false, saveFlashUntil: 0, saveFlashText: '',
    barsBeforePlay: null, gridBeforePlay: null, scaleBeforePlay: null, roundManualPlay: false,
    endingOpen: false, pauseOpen: false, countdownTimer: null, countingDown: false,
    noteInfoDelta: false, noteInfoSound: '', aiOpen: false, aiBusy: false, playerOpen: false,
    aiHistory: loadAiChat(), panelAnimT: 0, sidebarOpenAt: 0, linePanelTab: 0,
  };
  const nav = new FocusNav();
  R.nav = nav;
  let ticker = null;

  // ================================================================ 顶/底栏与遮罩联动
  function updateBars() {
    const sideOpen = editor.isSidePanelOpen();
    const hidden = editor.hideBars || sideOpen;
    $('topBar').classList.toggle('hidden', hidden);
    $('bottomBar').classList.toggle('hidden', hidden);
    $('btnShowBars').classList.toggle('hidden', !(editor.hideBars && !editor.playMode && !sideOpen));
    // 遮罩带高度（每帧现取）
    if (!hidden) {
      const topH = $('topBar').offsetHeight, botH = H - $('bottomBar').offsetTop;
      editor._maskTopH = topH > 0 ? topH : 0; editor._maskBotH = botH > 0 ? botH : 0;
    } else { editor._maskTopH = 0; editor._maskBotH = 0; }
    // 左右灰条
    const showLeft = !editor.lineEditActive && !editor.noiseEditActive && !(editor.playMode && editor.hideBars) && !editor.hideSideBars && !editor.clipOpen;
    const showRight = !(editor.playMode && editor.hideBars) && !editor.hideSideBars && !editor.panelOpen;
    $('edgeBarLeft').style.display = showLeft ? 'block' : 'none';
    $('edgeBarRight').style.display = showRight ? 'block' : 'none';
    const hb = $('btnHideBars'); if (hb) { hb.textContent = editor.hideBars ? '开' : '关'; hb.style.color = ON_OFF(editor.hideBars); }
    editor.invalidate();
  }
  function setHideBars(hide, persist) {
    editor.hideBars = hide;
    if (persist) { state.recPrefs.hideBars = hide; saveRecPrefs(); }
    updateBars();
  }
  function applyHudMeta() { editor.hudTitle = editor.meta.name || '未命名'; editor.hudLevel = editor.meta.level || ''; }
  function refreshInfo() {
    applyHudMeta();
    const info = $('txtInfo');
    if (editor.playMode) { info.classList.add('hidden'); return; }
    info.classList.remove('hidden');
    $('recTitle').textContent = editor.meta.name || '未命名';
    if (R.saveFlashUntil && performance.now() < R.saveFlashUntil) { info.textContent = R.saveFlashText; return; }
    const segs = editor.meta.bpmSegments || [];
    const segTxt = segs.length > 1 ? `（${segs.length} 段）` : '';
    if (editor.editMode) {
      const ln = editor.lines.length > 1 ? ` · 线${editor.activeLineIndex() + 1}/${editor.lines.length}` : '';
      info.textContent = '编辑模式' + ln + (segTxt ? ' · BPM' + segTxt : '');
      return;
    }
    const st = [0, 0, 0, 0, 0];
    for (const n of editor.notes) { st[0]++; if (n.pass >= 1 && n.pass <= 3) st[n.pass]++; if (n.fake) st[4]++; }
    info.textContent = `BPM ${trimNum(editor.meta.bpm)}${segTxt} · 横线 ${editor.meta.hLines} · 竖线 ${editor.meta.vLines} · 总 ${st[0]}（1:${st[1]} 2:${st[2]} 3:${st[3]}${st[4] > 0 ? ' 假:' + st[4] : ''}）`;
  }
  function refreshSeekUi() {
    const dur = audio.durationMs || 0;
    const sb = $('seekBar'); const max = Math.max(1, Math.floor(dur));
    if (+sb.max !== max) sb.max = String(max);
    if (!R.draggingSeek) {
      const cur = clamp(Math.round(editor.getNow()), 0, max);
      sb.value = String(cur);
      const p = dur > 0 ? clamp(cur / dur * 100, 0, 100) : 0;
      sb.style.setProperty('--fill', p + '%');
      $('txtTime').textContent = `${fmtHms(cur)}-${fmtHms(dur)}`;
    }
  }
  function fmtNum2(v) { return fmtNum(v); }

  // ================================================================ 阶段按钮
  function refreshPassButtons() {
    const btns = [$('btnPass1'), $('btnPass2'), $('btnPass3'), $('btnPass4')];
    if (editor.noiseEditActive) {
      const labels = ['左上角', '右上角', '左下角', '右下角'];
      btns.forEach((b, i) => { b.textContent = labels[i]; b.classList.toggle('on', i === editor.noiseCorner); });
    } else {
      const labels = ['第一次', '第二次', '第三次', '第四次'];
      btns.forEach((b, i) => { b.textContent = labels[i]; b.classList.toggle('on', i + 1 === editor.pass); });
    }
  }
  function switchPass(p) {
    if (editor.playMode) exitPlay();
    editor.pass = p; refreshPassButtons(); refreshInfo(); editor.invalidate();
  }

  // ================================================================ 播放 / 打歌
  function setScale(v, updateInput) {
    const x = clamp(v, 0.01, 100); editor.timelineScale = x;
    if (updateInput) $('scaleEdit').value = fmtNum(x);
    editor.invalidate();
  }
  function updatePlayButtonLabels() {
    if (editor.playMode && editor.manualPlay) { $('btnPlayManual').textContent = 'STOP'; $('btnRestart').textContent = 'AUTOPLAY'; }
    else if (editor.playMode) { $('btnRestart').textContent = 'STOP'; $('btnPlayManual').textContent = 'PLAY'; }
    else { $('btnRestart').textContent = 'AUTOPLAY'; $('btnPlayManual').textContent = 'PLAY'; }
  }
  function enterPlay(manual) {
    if (!audio.buffer || audio.durationMs <= 0) { toast('音频未就绪'); return; }
    closeOtherMenu();
    closeAiPanel();
    R.roundManualPlay = !!manual;
    let startAt = Math.round(editor.getNow());
    if (editor.durationMs() > 0 && startAt >= editor.durationMs() - 500) startAt = 0;
    editor.editMode = false; editor.manualPlay = !!manual;
    R.barsBeforePlay = editor.hideBars; setHideBars(true, false);
    R.gridBeforePlay = editor.gridMode; editor.gridMode = 3;
    R.scaleBeforePlay = editor.timelineScale; setScale(0.6, true);
    if (editor.lineEditActive) editor.closeLineEdit();
    editor.closeLinePanel(); editor.closeClipPanel(); editor.stopNoiseEdit();
    audio.seek(startAt); audio.setRate(R.curSpeed || 1); audio.play();
    editor.startPlaySession(startAt, !!manual);
    $('btnPause').textContent = '暂停'; updatePlayButtonLabels(); updateBars(); refreshInfo(); refreshSeekUi();
    logEvent('autoplay', `start at=${startAt}ms notes=${editor.notes.length} scale=0.6`);
  }
  function exitPlay() {
    editor.stopPlaySession(); editor.manualPlay = false;
    audio.pause();
    editor.editMode = true;
    if (R.gridBeforePlay !== null) { editor.gridMode = R.gridBeforePlay; R.gridBeforePlay = null; }
    if (R.scaleBeforePlay !== null) { setScale(R.scaleBeforePlay, true); R.scaleBeforePlay = null; }
    if (R.barsBeforePlay !== null) { setHideBars(R.barsBeforePlay, false); R.barsBeforePlay = null; }
    R.roundManualPlay = false;
    $('btnPause').textContent = '继续'; updatePlayButtonLabels(); updateBars(); refreshInfo(); refreshMenuButtons();
    R.pauseOpen = false; $('pauseMenu').classList.add('hidden');
    clearCountdown();
  }
  function clearCountdown() { R.countingDown = false; if (R.countdownTimer) { clearTimeout(R.countdownTimer); R.countdownTimer = null; } $('countdownOverlay').classList.add('hidden'); }

  // ---- 暂停菜单
  function showPauseMenu() {
    if (R.pauseOpen || R.endingOpen) return;
    R.pauseOpen = true; audio.pause(); $('pauseMenu').classList.remove('hidden'); $('btnPause').textContent = '继续'; editor.invalidate();
  }
  function hidePauseMenu() { R.pauseOpen = false; $('pauseMenu').classList.add('hidden'); }
  function resumeAfterPause() {
    hidePauseMenu();
    if (!editor.playMode) return;
    let target = Math.max(0, Math.round(editor.getNow()) - 3000);
    if (editor.durationMs() > 0) target = clamp(target, 0, Math.max(0, editor.durationMs() - 5));
    audio.seek(target);
    editor.startPlaySession(target, editor.manualPlay);
    let n = 3; const ov = $('countdownOverlay');
    ov.classList.remove('hidden'); ov.textContent = String(n); R.countingDown = true;
    const step = () => {
      n--;
      if (n <= 0) {
        ov.classList.add('hidden'); R.countingDown = false; R.countdownTimer = null;
        audio.play(); editor.editMode = false; editor.lastJudgeNow = target;
        $('btnPause').textContent = '暂停'; editor.invalidate();
      } else { ov.textContent = String(n); R.countdownTimer = setTimeout(step, 900); }
    };
    R.countdownTimer = setTimeout(step, 900);
  }
  function restartPlay() {
    hidePauseMenu(); clearCountdown();
    const manual = editor.manualPlay || R.roundManualPlay;
    audio.seek(0); audio.setRate(R.curSpeed || 1);
    editor.startPlaySession(0, manual);
    audio.play();
    $('btnPause').textContent = '暂停'; updatePlayButtonLabels(); editor._needFrame = true; editor._kick();
  }

  // ---- 结算
  function finishAndShowEnding() {
    const wasManual = editor.manualPlay || R.roundManualPlay;
    R.endingWasManual = wasManual;
    let total = editor.playTotalNotes || editor.notes.filter((n) => !n.fake).length;
    if (wasManual) total = editor.notes.filter((n) => !n.fake && n.startMs >= (editor.manualStartMs || 0)).length;
    const hit = editor.hitCount, good = editor.goodCount, maxCombo = editor.maxCombo, miss = editor.missCount;
    if (editor.playMode) exitPlay();
    if (R.endingOpen) return;
    const score = total <= 0 ? 0 : clamp(Math.round(1000000 * hit / total), 0, 1000000);
    const key = editor.meta.tabId || 'default';
    const best = getScore(key); const isNew = score > best;
    if (isNew) setScore(key, score);
    const perfect = Math.max(0, hit - good);
    const acc = total > 0 ? (perfect + good * 0.65) / total : 0;
    const fullCombo = total > 0 && maxCombo >= total;
    let grade, color;
    if (score >= 1000000) { grade = 'φ'; color = '#FFD54F'; }
    else if (score < 700000) { grade = 'F'; color = '#9AA0A6'; }
    else if (score < 820000) { grade = 'C'; color = '#FF8A65'; }
    else if (score < 880000) { grade = 'B'; color = '#81C784'; }
    else if (score < 920000) { grade = 'A'; color = '#64B5F6'; }
    else if (score < 960000) { grade = 'S-'; color = '#BA68C8'; }
    else if (fullCombo) { grade = 'V'; color = '#4DD0E1'; }
    else { grade = 'S'; color = '#BA68C8'; }
    // 填充结算
    const ov = $('endingOverlay');
    $('endingTitle').textContent = editor.meta.name || '未命名'; $('endingLevel').textContent = editor.meta.level || '';
    const stats = $('endingStats');
    stats.innerHTML = '';
    const top = el('div', 'es-top');
    const g = el('div', 'es-grade', grade); g.style.color = color; top.appendChild(g);
    top.appendChild(el('div', 'es-score', String(score).padStart(7, '0'))); stats.appendChild(top);
    const bestLine = el('div', 'es-best');
    bestLine.innerHTML = isNew ? `<span class="new">新纪录  +${String(score - Math.max(0, best)).padStart(7, '0')}</span>` : `最高  ${String(Math.max(0, best)).padStart(7, '0')}`;
    stats.appendChild(bestLine);
    stats.appendChild(el('div', 'es-acc', `准度 ${(acc * 100).toFixed(2)}%    |    命中 ${hit} / ${total}`));
    const grid = el('div', 'es-grid');
    for (const [k, v] of [['PERFECT', perfect], ['GOOD', good], ['BAD', 0], ['MISS', miss]]) { grid.appendChild(el('div', 'k', k)); grid.appendChild(el('div', 'v', String(v))); }
    stats.appendChild(grid);
    stats.appendChild(el('div', 'es-fc', `最高连击  ${maxCombo} / ${total}`));
    const track = el('div'); track.style.cssText = 'height:8px;background:rgba(255,255,255,.333);border-radius:4px;overflow:hidden;max-width:62%;margin-top:4px';
    const fill = el('div'); fill.style.cssText = `height:100%;width:${total > 0 ? clamp(maxCombo / total * 100, 0, 100) : 0}%;background:#fff;border-radius:4px`; track.appendChild(fill); stats.appendChild(track);
    // 背景 / 封面
    try {
      if (editor.bgBlur) ov.style.backgroundImage = `url("${editor.bgBlur.toDataURL('image/jpeg', 0.8)}")`;
      else if (editor.bgImage) ov.style.backgroundImage = `url("${editor.bgImage.src}")`;
      else ov.style.backgroundImage = '';
    } catch (_) { ov.style.backgroundImage = ''; }
    ov.style.backgroundSize = 'cover'; ov.style.backgroundPosition = 'center';
    if (editor.bgImage) ov.style.backgroundColor = '#181C26';
    const cover = $('endingCover');
    if (state.playCoverUrl) { cover.style.backgroundImage = `url("${state.playCoverUrl}")`; } else { cover.style.backgroundImage = ''; cover.style.background = '#C8CDD6'; }
    ov.classList.remove('hidden'); R.endingOpen = true;
    // 分数滚动 / 等级弹入动画（对齐 Android EndingOverlay 的 ValueAnimator）
    const scoreEl = stats.querySelector('.es-score');
    if (scoreEl) {
      const t0 = performance.now(), dur = 650;
      const step = (t) => {
        if (!R.endingOpen) return;
        const p = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 3);
        scoreEl.textContent = String(Math.round(score * e)).padStart(7, '0');
        if (p < 1) requestAnimationFrame(step);
      };
      scoreEl.textContent = '0000000'; requestAnimationFrame(step);
    }
    if (g) { g.style.transition = 'none'; g.style.transform = 'scale(0.35)'; g.style.opacity = '0'; requestAnimationFrame(() => { g.style.transition = 'transform .32s cubic-bezier(.2,1.4,.4,1), opacity .25s'; g.style.transform = 'scale(1)'; g.style.opacity = '1'; }); }
    // 其余结算行逐行淡入上滑（错开 60ms；对齐 Android EndingOverlay 的入场动画）
    const animRows = Array.from(stats.children).filter((c) => c !== top);
    for (const r of animRows) { r.style.opacity = '0'; r.style.transform = 'translateY(10px)'; }
    requestAnimationFrame(() => {
      if (!R.endingOpen) return;
      animRows.forEach((r, i) => {
        r.style.transition = `opacity .28s ease ${120 + i * 60}ms, transform .28s ease ${120 + i * 60}ms`;
        r.style.opacity = '1'; r.style.transform = 'translateY(0)';
      });
    });
  }
  function closeEnding() { $('endingOverlay').classList.add('hidden'); R.endingOpen = false; }

  // ================================================================ 菜单（其他）
  function fillMenuInputs() {
    $('scaleEdit').value = fmtNum(editor.timelineScale);
    $('speedEdit').value = fmtNum(R.curSpeed || 1);
    $('hLinesMenuEdit').value = String(editor.meta.hLines || 4);
    $('vLinesMenuEdit').value = String(editor.meta.vLines || 8);
    $('bpmMenuEdit').value = fmtNum(editor.meta.bpm || 120);
    $('bpmOffsetMenuEdit').value = fmtNum(editor.meta.bpmOffsetMs || 0);
    $('menuSpeedEdit').value = fmtNum(editor.activeLine ? editor.activeLine.speed : 1);
    $('coopDelayEdit').value = fmtNum(state.recPrefs.gameDelaySec ?? 1);
    $('renderFpsEdit').value = String(Math.round(deviceFps()));
  }
  function deviceFps() {
    // 浏览器没有可靠刷新率 API：用 rAF 估算，默认 60
    return R.fpsEstimate || 60;
  }
  function refreshMenuButtons() {
    const set = (id, text, color) => { const e = $(id); if (e) { e.textContent = text; e.style.color = color; } };
    set('btnHideBars', editor.hideBars ? '开' : '关', ON_OFF(editor.hideBars));
    set('btnCompat', editor.compatMode === 1 ? '框架' : editor.compatMode === 2 ? '全部' : '关闭', editor.compatMode === 0 ? MENU_OFF : MENU_ON);
    const q = state.recPrefs.quickOp || 0;
    set('btnQuickOp', q === 1 ? '开启' : q === 2 ? '快速' : '关闭', q === 2 ? '#FFEB3B' : q === 1 ? MENU_ON : MENU_OFF);
    set('btnHideSideBars', editor.hideSideBars ? '开' : '关', ON_OFF(editor.hideSideBars));
    set('btnSmooth', editor.smoothMove ? '开' : '关', ON_OFF(editor.smoothMove));
    set('btnPinchZoom', editor.pinchEnabled ? '开' : '关', ON_OFF(editor.pinchEnabled));
    set('btnSound', editor.soundEnabled ? '开' : '关', ON_OFF(editor.soundEnabled));
    set('btnFullMode', editor.fullMode ? '开启' : '关闭', ON_OFF(editor.fullMode));
    set('btnAutoScroll', editor.autoEdgeScroll ? '开' : '关', ON_OFF(editor.autoEdgeScroll));
    set('btnNoteInfo', editor.noteInfoMode ? '开启' : '关闭', ON_OFF(editor.noteInfoMode));
    set('btnQuick', editor.quickSwitch ? '开' : '关', ON_OFF(editor.quickSwitch));
    set('btnLineHi', editor.highlightAllLines ? '开' : '关', ON_OFF(editor.highlightAllLines));
    set('btnPlaceLines', editor.placeLinesAll ? '全部' : '单个', ON_OFF(editor.placeLinesAll));
    set('btnGrid', editor.gridMode === 1 ? '竖线' : editor.gridMode === 2 ? '全部' : editor.gridMode === 3 ? '隐藏' : '横线', editor.gridMode === 3 ? 'rgba(255,255,255,.6)' : MENU_OFF);
    set('btnHRotate', editor.hGridRotate ? '开' : '关', ON_OFF(editor.hGridRotate));
    set('btnDoubleHint', editor.editDoubleHint ? '开' : '关', ON_OFF(editor.editDoubleHint));
    set('btnReverse', editor.reverseEnabled ? '开' : '关', ON_OFF(editor.reverseEnabled));
    set('btnShowReverse', editor.markReverse ? '开' : '关', ON_OFF(editor.markReverse));
    set('btnGhostPlace', editor.ghostPlace ? '开' : '关', ON_OFF(editor.ghostPlace));
    set('btnGhostShow', editor.ghostShow === 1 ? '淡化' : '显示', editor.ghostShow === 1 ? MENU_ON : MENU_OFF);
    set('btnGhostFrame', editor.ghostFrame ? '开' : '关', ON_OFF(editor.ghostFrame));
    set('btnOverlapFrame', editor.overlapFrame ? '开' : '关', ON_OFF(editor.overlapFrame));
    set('btnRealProcess', editor.realProcess === 1 ? '淡化' : editor.realProcess === 2 ? '隐藏' : '显示', ON_OFF(editor.realProcess !== 0));
  }
  function openOtherMenu(show) {
    const scrim = $('menuScrim'), panel = $('menuPanel');
    if (show) {
      fillMenuInputs(); refreshMenuButtons();
      const h = !$('bottomBar').classList.contains('hidden') ? $('bottomBar').offsetTop : Math.round(H * 0.82);
      panel.style.height = Math.max(dp(220), h) + 'px';
      panel.classList.remove('hidden', 'closing');
      panel.classList.remove('opening'); void panel.offsetWidth; panel.classList.add('opening');
      scrim.classList.remove('hidden'); R.menuOpen = true;
      panel.style.animation = '';
    } else {
      if (!R.menuOpen) return;
      scrim.classList.add('hidden'); R.menuOpen = false;
      panel.classList.remove('opening'); panel.classList.add('closing');
      setTimeout(() => { if (!R.menuOpen) { panel.classList.add('hidden'); panel.classList.remove('closing'); } }, 200);
    }
  }
  const closeOtherMenu = () => openOtherMenu(false);
  function toggleOtherMenu() { openOtherMenu(!R.menuOpen); }

  // ================================================================ 侧边判定线抽屉（混合 / 判定线 / 文字 / 图片 / 视频 / 噪域）
  function panelEntries() {
    const tab = editor.panelTab;
    const out = [];
    const lines = (l) => editor.lines.indexOf(l);
    if (tab === 4) {
      editor.videos.forEach((v, i) => out.push({ kind: 'video', videoIndex: i }));
      return out;
    }
    if (tab === 5) {
      for (let i = 0; i < editor.noiseAreas.length; i++) out.push({ kind: 'noise', noiseIndex: i, layer: editor.noiseAreas[i].layerId || '' });
      return out;
    }
    const kind = tab === 2 ? 'Text' : tab === 3 ? 'Image' : null;
    const tabLines = editor.lines.filter((l) => (tab === 0 || tab === 1) ? (tab === 0 ? true : lineKind(l) === 'Normal') : lineKind(l) === kind);
    const layers = Array.from(new Set([...editor.lines.map((l) => l.zOrder || 0), ...editor.declaredLayers])).sort((a, b) => b - a);
    if (layers.length <= 1) {
      for (const l of tabLines) out.push({ kind: 'line', lineIndex: lines(l), layer: l.zOrder || 0 });
      if (tab === 0) for (let i = 0; i < editor.noiseAreas.length; i++) out.push({ kind: 'noise', noiseIndex: i, layer: editor.noiseAreas[i].layerId || '' });
      return out;
    }
    for (const layer of layers) {
      const members = tabLines.filter((l) => (l.zOrder || 0) === layer);
      const noiseMembers = tab === 0 ? editor.noiseAreas.map((a, i) => ({ a, i })).filter(({ a }) => (a.layerId || '') === String(layer) || (a.layerId || '') === '') : [];
      const expanded = editor.panelExpandedLayers.has(layer);
      if (expanded) {
        out.push({ kind: 'folder', layer, memberCount: members.length, expanded });
        for (const l of members) out.push({ kind: 'line', lineIndex: lines(l), layer, indent: true });
        if (tab === 0) for (const { i } of noiseMembers) out.push({ kind: 'noise', noiseIndex: i, layer: String(layer), indent: true });
      } else {
        out.push({ kind: 'folder', layer, memberCount: members.length + (tab === 0 ? noiseMembers.length : 0), expanded: false, collapsed: true });
      }
    }
    return out;
  }
  function layerTypeSuffix(layer) {
    let n = false, im = false, tx = false, nz = false;
    for (const l of editor.lines) if ((l.zOrder || 0) === layer) { const k = lineKind(l); if (k === 'Image') im = true; else if (k === 'Text') tx = true; else n = true; }
    for (const a of editor.noiseAreas) if ((a.layerId || '') === String(layer)) nz = true;
    let s = ''; if (n) s += '-判定线'; if (im) s += '-图片'; if (tx) s += '-文字'; if (nz) s += '-噪域'; return s;
  }
  function videoSub(v) {
    const sm = ['裁剪', '完整', '拉伸'][v.scaleMode | 0] || '裁剪';
    return `${((v.startMs || 0) / 1000).toFixed(2)}s · ${sm} · 透明${fmt2(v.alpha ?? 1)} · 昏暗${fmt2(v.dim ?? 0)}`;
  }
  let panelEntriesCache = [];
  function renderSidePanel() {
    const panel = $('linePanel');
    panel.classList.toggle('hidden', !editor.panelOpen);
    if (editor.panelOpen) requestAnimationFrame(() => panel.classList.add('open')); else panel.classList.remove('open');
    if (!editor.panelOpen) return;
    const tab = editor.panelTab;
    let title = '';
    const cntLines = (k) => editor.lines.filter((l) => k === null ? true : lineKind(l) === k).length;
    if (tab === 0) title = `混合 ${editor.lines.length + editor.noiseAreas.length + editor.videos.length} 个`;
    else if (tab === 1) title = `判定线 ${cntLines('Normal')} 条`;
    else if (tab === 2) title = `文字 ${cntLines('Text')} 个`;
    else if (tab === 3) title = `图片 ${cntLines('Image')} 张`;
    else if (tab === 4) title = `视频 ${editor.videos.length} 段`;
    else title = `噪域 ${editor.noiseAreas.length} 块`;
    $('panelTitle').textContent = title;
    const dots = $('panelDots'); dots.innerHTML = '';
    for (let i = 0; i < 6; i++) { const d = el('i', i === tab ? 'on' : ''); dots.appendChild(d); }
    const labels = ['＋ 新建图层', '＋ 新建判定线', '＋ 新建文字', '＋ 新建图片', '＋ 新建视频', '＋ 新建噪域'];
    $('panelAddBtn').textContent = labels[tab];
    const list = $('panelList'); list.innerHTML = '';
    const entries = panelEntries(); panelEntriesCache = entries;
    entries.forEach((e, entryIdx) => {
      if (e.kind === 'folder') {
        const row = el('div', 'p-row folder');
        const box = el('div', 'f-box');
        box.appendChild(el('div', 'f-name', `图层${e.layer}${layerTypeSuffix(e.layer)}`));
        box.appendChild(el('div', 'f-sub', e.expanded ? '点击收起' : `${e.memberCount} 项 · 点击展开`));
        row.appendChild(box); row.dataset.entryIdx = String(entryIdx);
        const layerIds = editor.lines.filter((l) => (l.zOrder || 0) === e.layer).map((l) => l.id);
        const framedAll = layerIds.length && layerIds.every((id) => editor.selectedLines.has(id));
        if (framedAll) row.style.boxShadow = `inset 0 0 0 ${dp(2)}px #FF5252`;
        row.addEventListener('click', () => {
          if (editor.panelExpandedLayers.has(e.layer)) editor.panelExpandedLayers.delete(e.layer); else editor.panelExpandedLayers.add(e.layer);
          renderSidePanel();
        });
        attachRowSwipe(row, { type: 'folder', layer: e.layer, entryIdx }, entries);
        list.appendChild(row);
      } else if (e.kind === 'line') {
        const l = editor.lines[e.lineIndex]; if (!l) return;
        const active = l.id === editor.activeLineId;
        const row = el('div', 'p-row' + (active ? ' active' : ''));
        row.dataset.entryIdx = String(entryIdx);
        if (e.indent) row.style.paddingLeft = dp(16) + 'px';
        row.appendChild(el('div', 'p-name', lineLabel(l)));
        const nc = editor.getIndex(l.id).length;
        const now = editor.getNow();
        row.appendChild(el('div', 'p-sub', `${l.posPct}% · 流速×${fmt2(speedAt(l, now))} · 帧${lineCache(l).kfs.length} · 音${nc}`));
        if (editor.selectedLines.has(l.id)) row.style.boxShadow = `inset 0 0 0 ${dp(2)}px #FF5252`;
        row.addEventListener('click', () => { editor.setActiveLine(l.id); renderSidePanel(); });
        attachRowSwipe(row, { type: 'line', lineId: l.id, entryIdx }, entries);
        list.appendChild(row);
      } else if (e.kind === 'noise') {
        const a = editor.noiseAreas[e.noiseIndex]; if (!a) return;
        const row = el('div', 'p-row' + (editor.noiseEditActive && editor.noiseEditIndex === e.noiseIndex ? ' active' : ''));
        row.dataset.entryIdx = String(entryIdx);
        if (e.indent) row.style.paddingLeft = dp(16) + 'px';
        row.appendChild(el('div', 'p-name', a.name || `噪域 ${e.noiseIndex + 1}`));
        row.appendChild(el('div', 'p-sub', `${a.layerId ? a.layerId + ' · ' : ''}${a.warning ? '警示区' : '真噪域'}${a.visible === false ? ' · 隐藏' : ''}${(a.intervals && a.intervals.length) ? ' · 激活' + a.intervals.length + '段' : ''}${a.rectKeys && a.rectKeys.length ? ' · 关键帧' + a.rectKeys.length : ''}`));
        row.addEventListener('click', () => { if (editor.playMode) exitPlay(); if (!editor.editMode) { audio.pause(); editor.editMode = true; } editor.focusNoiseForEdit(e.noiseIndex); renderSidePanel(); });
        attachRowSwipe(row, { type: 'noise', noiseIndex: e.noiseIndex, entryIdx }, entries);
        list.appendChild(row);
      } else if (e.kind === 'video') {
        const v = editor.videos[e.videoIndex]; if (!v) return;
        const row = el('div', 'p-row');
        row.dataset.entryIdx = String(entryIdx);
        row.appendChild(el('div', 'p-name', v.fileName || '视频'));
        row.appendChild(el('div', 'p-sub', videoSub(v)));
        row.addEventListener('click', () => { R.selVideoIndex = e.videoIndex; renderSidePanel(); });
        attachRowSwipe(row, { type: 'video', videoIndex: e.videoIndex, entryIdx }, entries);
        list.appendChild(row);
      }
    });
  }
  /** 面板行：点击 / 长按（框选/编辑）/ 左滑复制 / 右滑删除 / 长按后上下拖 = 排序或换层 */
  function attachRowSwipe(row, info, entries) {
    let sx = 0, sy = 0, down = false, longTimer = null, longFired = false, mode = '', moved = false, dragTarget = null;
    const clear = () => clearTimeout(longTimer);
    row.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault(); e.stopPropagation(); down = true; sx = e.clientX; sy = e.clientY; longFired = false; mode = ''; moved = false; dragTarget = null;
      row.style.transition = 'none';
      clear();
      longTimer = setTimeout(() => {
        if (!down) return; longFired = true; row.style.transition = 'transform .09s'; row.style.transform = 'scale(1.06)';
        if (info.type === 'line') {
          const l = editor.lineById(info.lineId);
          if (l) { if (editor.selectedLines.has(l.id)) editor.selectedLines.delete(l.id); editor.focusLineForEdit(l.id); }
        } else if (info.type === 'folder') {
          const ids = editor.lines.filter((l) => (l.zOrder || 0) === info.layer).map((l) => l.id);
          const all = ids.length && ids.every((id) => editor.selectedLines.has(id));
          if (all) ids.forEach((id) => editor.selectedLines.delete(id)); else ids.forEach((id) => editor.selectedLines.add(id));
        }
        renderSidePanel();
      }, 500);
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    });
    const onMove = (e) => {
      const scale = state.fit || 1; const dx = (e.clientX - sx) / scale, dy = (e.clientY - sy) / scale;
      if (!moved && (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6))) moved = true;
      if (!mode && moved) {
        if (Math.abs(dx) > dp(8) && Math.abs(dx) > Math.abs(dy) * 0.9) { mode = dx < 0 ? 'left' : 'right'; clear(); longFired = false; row.style.transition = 'none'; }
        else if (longFired && Math.abs(dy) > dp(8)) { mode = 'reorder'; row.style.zIndex = '6'; row.style.transition = 'none'; }
        else clear();
      }
      if (mode === 'left' || mode === 'right') {
        row.style.transform = `translateX(${dx}px)`;
        const w = row.getBoundingClientRect().width / scale;
        let hint = row.querySelector('.swipe-hint');
        if (Math.abs(dx) >= w * 0.6) {
          if (!hint) { hint = el('div', 'swipe-hint'); row.appendChild(hint); }
          hint.className = 'swipe-hint ' + (mode === 'right' ? 'del' : 'copy');
          hint.textContent = mode === 'right' ? (info.type === 'folder' ? '松手删除图层' : info.type === 'video' ? '松手删除视频' : info.type === 'noise' ? '松手删除噪域' : '松手删除') : (info.type === 'folder' ? '松手复制图层' : info.type === 'video' ? '松手复制视频' : info.type === 'noise' ? '松手复制噪域' : '松手复制');
        } else if (hint) hint.remove();
      } else if (mode === 'reorder') {
        row.style.transform = `translateY(${dy}px) scale(1.04)`;
        const elAt = document.elementFromPoint(e.clientX, e.clientY);
        const tr = elAt && elAt.closest ? elAt.closest('#panelList .p-row') : null;
        $$('#panelList .p-row').forEach((r) => { if (r !== row) r.style.outline = ''; });
        dragTarget = null;
        if (tr && tr !== row) {
          tr.style.outline = `${dp(2)}px solid #00E5FF`;
          const ti = +tr.dataset.entryIdx; if (Number.isFinite(ti)) dragTarget = entries[ti] || null;
        }
      }
    };
    const onUp = async (e) => {
      clear(); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
      if (!down) return; down = false;
      const scale = state.fit || 1; const dx = (e.clientX - sx) / scale, dy = (e.clientY - sy) / scale;
      const w = row.getBoundingClientRect().width / scale;
      row.style.transition = 'transform .12s'; row.style.transform = ''; row.style.zIndex = '';
      row.querySelector('.swipe-hint')?.remove();
      $$('#panelList .p-row').forEach((r) => { r.style.outline = ''; });
      if (mode === 'reorder') {
        if (dragTarget) reorderEntry(info, dragTarget);
        renderSidePanel(); return;
      }
      if (mode === 'right' && dx >= w * 0.6) {
        await doDelete();
      } else if (mode === 'left' && dx <= -w * 0.6) {
        doCopy(false);
      }
      renderSidePanel();
    };
    /** 右滑删除（本行对应的对象）；键盘 ">" 也走这里 */
    const doDelete = async () => {
      if (info.type === 'line') {
        editor.beginTx();
        editor.notes = editor.notes.filter((n) => n.lineId !== info.lineId);
        editor.lines = editor.lines.filter((l) => l.id !== info.lineId);
        if (!editor.lines.length) editor.lines.push(makeLine(editor.nextLineId++, { name: 'line', posPct: 60 }));
        if (editor.activeLineId === info.lineId) editor.activeLineId = editor.lines[0].id;
        editor.invalidateAllLines(); editor.markNotesDirty(); editor.touch(); editor.endTx();
        if (editor.lineEditActive) editor.closeLineEdit();
        editor.selectedLines.delete(info.lineId); refreshLineInputs(); refreshInfo();
      } else if (info.type === 'folder') {
        // 删除整个图层（至少保留一条判定线）
        const ids = editor.lines.filter((l) => (l.zOrder || 0) === info.layer).map((l) => l.id);
        if (!ids.length) {
          editor.withUndo(() => { editor.declaredLayers.delete(info.layer); editor.panelExpandedLayers.delete(info.layer); });
        } else if (editor.lines.length > ids.length) {
          editor.beginTx();
          editor.notes = editor.notes.filter((n) => !ids.includes(n.lineId));
          editor.lines = editor.lines.filter((l) => !ids.includes(l.id));
          editor.declaredLayers.delete(info.layer); editor.panelExpandedLayers.delete(info.layer);
          if (!editor.lineById(editor.activeLineId)) editor.activeLineId = editor.lines[0].id;
          editor.invalidateAllLines(); editor.markNotesDirty(); editor.touch(); editor.endTx();
          refreshInfo(); refreshLineInputs();
        }
      } else if (info.type === 'noise') {
        editor.removeNoiseArea(info.noiseIndex); refreshInfo();
      } else if (info.type === 'video') {
        editor.beginTx();
        const [v] = editor.videos.splice(info.videoIndex, 1);
        editor.touch(); editor.endTx();
        if (v) { const fn = v.fileName; if (!editor.videos.some((x) => x.fileName === fn)) { try { await idbDel(`asset:${state.rec?.tabId}:${fn}`); } catch (_) {} } editor._loadVideos({}); }
        refreshInfo();
      }
    };
    /** 左滑复制；second=true（键盘 "/" + "<"）= 带音符（判定线/图层） */
    const doCopy = (second) => {
      if (info.type === 'line') copyLineById(info.lineId, !!second);
      else if (info.type === 'folder') copyLayer(info.layer, !!second);
      else if (info.type === 'noise') editor.copyNoiseArea(info.noiseIndex);
      else if (info.type === 'video') copyVideo(info.videoIndex);
    };
    row._kbLong = () => {
      if (info.type === 'line') {
        const l = editor.lineById(info.lineId);
        if (l) { if (editor.selectedLines.has(l.id)) editor.selectedLines.delete(l.id); else editor.selectedLines.add(l.id); editor.focusLineForEdit(l.id); }
      } else if (info.type === 'folder') {
        const ids = editor.lines.filter((l) => (l.zOrder || 0) === info.layer).map((l) => l.id);
        if (ids.length) {
          const all = ids.every((id) => editor.selectedLines.has(id));
          if (all) ids.forEach((id) => editor.selectedLines.delete(id)); else ids.forEach((id) => editor.selectedLines.add(id));
        }
      } else if (info.type === 'noise') {
        editor.focusNoiseForEdit(info.noiseIndex);
      } else if (info.type === 'video') {
        editVideoProps(info.videoIndex);
      }
      renderSidePanel();
    };
    row._kbSwipe = (dir, second) => {
      if (dir === 'right') doDelete().then(() => renderSidePanel());
      else { doCopy(second); renderSidePanel(); }
    };
  }
  function layerOrderList() {
    return Array.from(new Set([...editor.lines.map((l) => (l.zOrder || 0)), ...editor.declaredLayers])).sort((a, b) => b - a);
  }
  /** 合并图层：fromLayer 的全部判定线/噪域并入 toLayer，空源层声明删除（对齐 RecordView.mergeLayer） */
  function mergeLayer(fromLayer, toLayer) {
    if (fromLayer === toLayer) return 0;
    const members = editor.lines.filter((l) => (l.zOrder || 0) === fromLayer);
    editor.beginTx();
    for (const l of members) { l.zOrder = toLayer; editor.selectedLines.delete(l.id); }
    for (const a of editor.noiseAreas) if ((a.layerId || '') === String(fromLayer)) a.layerId = String(toLayer);
    editor.declaredLayers.delete(fromLayer);
    editor.panelExpandedLayers.delete(fromLayer);
    editor.invalidateAllLines(); editor.touch(); editor.endTx();
    return members.length;
  }
  /** 改变图层顺序（未框住的图层上下拖）：按新顺序从大到小重排全部 zOrder，声明层/展开状态跟着搬家 */
  function repositionLayer(dragLayer, targetLayer) {
    if (dragLayer === targetLayer) return 0;
    const order = layerOrderList();
    const fromIdx = order.indexOf(dragLayer); if (fromIdx < 0) return 0;
    order.splice(fromIdx, 1);
    const toIdx = order.indexOf(targetLayer);
    order.splice(toIdx < 0 ? order.length : toIdx, 0, dragLayer);
    const remap = new Map(); for (let i = 0; i < order.length; i++) remap.set(order[i], order.length - i);
    editor.beginTx();
    for (const l of editor.lines) { const nz = remap.get(l.zOrder || 0); if (nz != null) l.zOrder = nz; }
    if (editor.declaredLayers.size) editor.declaredLayers = new Set(Array.from(editor.declaredLayers).map((v) => remap.get(v) ?? v));
    if (editor.panelExpandedLayers.size) editor.panelExpandedLayers = new Set(Array.from(editor.panelExpandedLayers).map((v) => remap.get(v) ?? v));
    editor.invalidateAllLines(); editor.touch(); editor.endTx();
    return order.length;
  }
  function reorderEntry(src, dst) {
    if (!src || !dst || src === dst) return;
    if (src.type === 'folder') {
      // 拖动被框住的图层夹 = 合并到目标图层；未框住 = 调整图层顺序（对齐 Android 面板拖放语义）
      const ids = editor.lines.filter((l) => (l.zOrder || 0) === src.layer).map((l) => l.id);
      const framed = ids.length > 0 && ids.every((id) => editor.selectedLines.has(id));
      if (dst.kind === 'folder' && dst.layer !== src.layer) {
        if (framed) mergeLayer(src.layer, dst.layer); else repositionLayer(src.layer, dst.layer);
      } else if (dst.kind === 'line') {
        const dl = editor.lines[dst.lineIndex];
        const tl = dl ? (dl.zOrder || 0) : null;
        if (tl !== null && tl !== src.layer) { if (framed) mergeLayer(src.layer, tl); else repositionLayer(src.layer, tl); }
      }
      refreshInfo(); refreshLineInputs(); return;
    }
    if (src.type === 'line') {
      const l = editor.lineById(src.lineId); if (!l) return;
      let targetLayer = null, anchor = null;
      if (dst.kind === 'folder') targetLayer = dst.layer;
      else if (dst.kind === 'line') { anchor = editor.lines[dst.lineIndex] || null; if (anchor) targetLayer = anchor.zOrder || 0; }
      else return; // 线与噪域是两套图层体系
      if (targetLayer === null) return;
      // 框住的多条线一起搬
      const moving = (editor.selectedLines.has(l.id) && editor.selectedLines.size > 1)
        ? editor.lines.filter((x) => editor.selectedLines.has(x.id)) : [l];
      editor.beginTx();
      for (const x of moving) { x.zOrder = targetLayer; invalidateLine(x); }
      if (anchor && !moving.includes(anchor)) {
        const idxs = moving.map((x) => editor.lines.indexOf(x)).sort((a, b) => b - a);
        for (const i of idxs) editor.lines.splice(i, 1);
        const at = editor.lines.indexOf(anchor);
        editor.lines.splice(at + 1, 0, ...moving);
      } else if (dst.kind === 'folder') {
        // 放到该图层第一条前面
        const first = editor.lines.find((x) => !moving.includes(x) && (x.zOrder || 0) === targetLayer);
        if (first) {
          const idxs = moving.map((x) => editor.lines.indexOf(x)).sort((a, b) => b - a);
          for (const i of idxs) editor.lines.splice(i, 1);
          const at = editor.lines.indexOf(first);
          editor.lines.splice(at < 0 ? 0 : at, 0, ...moving);
        }
      }
      editor.invalidateAllLines(); editor.touch(); editor.endTx();
    } else if (src.type === 'noise') {
      const a = editor.noiseAreas[src.noiseIndex]; if (!a) return;
      editor.beginTx();
      if (dst.kind === 'noise') { const to = editor.noiseAreas[dst.noiseIndex]; if (to) a.layerId = to.layerId || ''; }
      else if (dst.kind === 'folder') a.layerId = String(dst.layer);
      else { editor.tx = null; return; }
      a.dirty = true; editor.touch(); editor.endTx();
    } else if (src.type === 'video') {
      if (dst.kind === 'video') {
        editor.beginTx(); const [v] = editor.videos.splice(src.videoIndex, 1); editor.videos.splice(dst.videoIndex, 0, v); editor.touch(); editor.endTx();
      }
    }
    refreshInfo(); refreshLineInputs();
  }
  function bindLongPressRow(row, ms, onLong) {
    let timer = null, down = false, sx = 0, sy = 0;
    row.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return; e.preventDefault(); e.stopPropagation();
      down = true; sx = e.clientX; sy = e.clientY; clearTimeout(timer); timer = setTimeout(() => { if (down) onLong(); }, ms);
    });
    row.addEventListener('pointermove', (e) => { if (down && (Math.abs(e.clientX - sx) > 6 || Math.abs(e.clientY - sy) > 6)) clearTimeout(timer); });
    const up = () => { down = false; clearTimeout(timer); };
    row.addEventListener('pointerup', up); row.addEventListener('pointercancel', up);
  }
  async function chooseCopyLine(id) {
    const pick = await showDialog({ title: '复制判定线', message: '要连同这条线上的音符一起复制吗？', buttons: ['取消', '不带音符', '带音符'] });
    if (pick === '不带音符') copyLineById(id, false);
    else if (pick === '带音符') copyLineById(id, true);
  }
  function copyLineById(id, withNotes) {
    const src = editor.lineById(id); if (!src) return null;
    editor.beginTx();
    const nl = deepClone(src); nl.id = editor.nextLineId++; nl.name = nextLineName(editor.lines, lineKind(src)); nl.keyframes = deepClone(src.keyframes); nl._cache = null; nl._texBlob = src._texBlob;
    editor.lines.push(nl);
    if (withNotes) for (const n of editor.notes.filter((n) => n.lineId === id)) editor.notes.push({ ...n, lineId: nl.id });
    editor.invalidateAllLines(); editor.markNotesDirty(); editor.touch(); editor.endTx();
    editor.activeLineId = nl.id; renderSidePanel(); refreshInfo(); refreshLineInputs();
    return nl;
  }
  function copyLayer(layer, withNotes) {
    editor.beginTx();
    const newLayer = (Math.max(-1, ...editor.lines.map((l) => l.zOrder || 0), ...editor.declaredLayers) || -1) + 1;
    const srcLines = editor.lines.filter((l) => (l.zOrder || 0) === layer);
    const map = new Map();
    for (const src of srcLines) {
      const nl = deepClone(src); nl.id = editor.nextLineId++; nl.name = nextLineName(editor.lines, lineKind(src)); nl.zOrder = newLayer; nl._cache = null; nl._texBlob = src._texBlob;
      map.set(src.id, nl.id); editor.lines.push(nl);
    }
    if (withNotes) for (const n of editor.notes) if (map.has(n.lineId)) editor.notes.push({ ...n, lineId: map.get(n.lineId) });
    editor.invalidateAllLines(); editor.markNotesDirty(); editor.touch(); editor.endTx();
    renderSidePanel(); refreshInfo(); refreshLineInputs();
  }
  function addLayer() {
    const all = [...editor.lines.map((l) => l.zOrder || 0), ...editor.declaredLayers];
    const nl = (all.length ? Math.max(...all) : -1) + 1;
    editor.withUndo(() => { editor.declaredLayers.add(nl); editor.panelExpandedLayers.add(nl); });
    renderSidePanel();
  }
  function copyVideo(index) {
    const v = editor.videos[index]; if (!v) return;
    const nv = { ...v }; editor.withUndo(() => { editor.videos.splice(index + 1, 0, nv); });
    renderSidePanel(); refreshInfo();
  }
  async function addVideoFlow() {
    const f = await pickFile('video/*,.mp4,.webm,.mkv,.mov,.m4v');
    if (!f) return;
    const tid = state.rec && state.rec.tabId; if (!tid) return;
    const base = (f.name || 'video.mp4').replace(/\s+/g, '_');
    await idbPut(`asset:${tid}:${base}`, f);
    const cur = (await idbGet(`assetlist:${tid}`)) || []; if (!cur.includes(base)) { cur.push(base); await idbPut(`assetlist:${tid}`, cur); }
    editor.withUndo(() => { editor.videos.push({ fileName: base, path: base, startMs: 0, scaleMode: 0, alpha: 1, dim: 0 }); });
    editor.attachVideoAsset(base, f);
    renderSidePanel(); refreshInfo(); toast('已新建视频背景');
  }
  async function editVideoProps(index) {
    const v = editor.videos[index]; if (!v) return;
    const mk = async (label, value, extra) => showDialog({ title: label, input: { label: '', value: String(value), placeholder: extra || '' }, buttons: ['取消', '确定'] });
    const s = await mk('开始时间（秒）', ((v.startMs || 0) / 1000).toFixed(2)); if (s === null) return;
    const startMs = Math.max(0, Math.round((parseFloat(s) || 0) * 1000));
    const scalePick = await showDialog({ title: '缩放方式', message: '当前：' + ['裁剪居中', '完整显示', '拉伸铺满'][v.scaleMode | 0], buttons: ['取消', '裁剪居中', '完整显示', '拉伸铺满'] });
    if (scalePick === null) return;
    const scaleMode = scalePick === '完整显示' ? 1 : scalePick === '拉伸铺满' ? 2 : 0;
    const a = await mk('透明度（0~1）', v.alpha ?? 1); if (a === null) return;
    const d = await mk('昏暗度（0~1）', v.dim ?? 0); if (d === null) return;
    editor.withUndo(() => { v.startMs = startMs; v.scaleMode = scaleMode; v.alpha = clamp(parseFloat(a) || 0, 0, 1); v.dim = clamp(parseFloat(d) || 0, 0, 1); });
    renderSidePanel(); refreshInfo();
  }
  function panelAddAction() {
    const tab = editor.panelTab;
    if (tab === 0) { addLayer(); }
    else if (tab === 1) { editor.addLineSmart(); renderSidePanel(); }
    else if (tab === 2) {
      showDialog({ title: '新建文字线', input: { label: '文字内容', value: 'FRPHI', placeholder: '输入文字' }, buttons: ['取消', '确定'] }).then((v) => {
        if (v === null) return; editor.addTextLine(String(v)); renderSidePanel();
      });
    } else if (tab === 3) {
      pickFile('image/*').then(async (f) => {
        if (!f) return;
        const name = (f.name || 'line.png').replace(/\s+/g, '_');
        await editor.addImageLine(name, f);
        const tid = state.rec && state.rec.tabId;
        if (tid) {
          await idbPut(`asset:${tid}:${name}`, f);
          const cur = (await idbGet(`assetlist:${tid}`)) || [];
          if (!cur.includes(name)) { cur.push(name); await idbPut(`assetlist:${tid}`, cur); }
        }
        renderSidePanel();
      });
    } else if (tab === 4) { addVideoFlow(); }
    else if (tab === 5) { editor.beginNoiseCreate(); toast('在画布上拖出一个矩形来新建噪域'); }
  }
  function switchPanelTab(dir) {
    const next = editor.panelTab + dir; if (next < 0 || next > 5) return;
    editor.panelTab = next; editor.panelScroll = 0; renderSidePanel();
  }

  // ================================================================ 剪贴板面板（导入 / 导出 .frclip / 删除 / 排序）
  function frclipEncode(notes) {
    const fmt = (v) => { const r = Math.round(v * 10000) / 10000; return Number.isInteger(r) ? String(r) : String(r); };
    const out = ['#FRCLIP 1'];
    for (const n of notes) {
      let s = `N ${n.type} ${Math.round(n.startMs)} ${Math.round(n.endMs)} ${fmt(n.posX)} ${n.above ? 1 : 0} ${n.fake ? 1 : 0} ${n.pass ?? passOfType(n.type)}`;
      if ((n.speed ?? 1) !== 1 || (n.yOffset ?? 0) !== 0 || (n.alpha ?? 1) !== 1 || (n.size ?? 1) !== 1 || (n.visibleTime ?? 999999) !== 999999) {
        s += ` ${fmt(n.speed ?? 1)} ${fmt(n.yOffset ?? 0)} ${fmt(n.alpha ?? 1)} ${fmt(n.size ?? 1)} ${fmt(n.visibleTime ?? 999999)}`;
      }
      out.push(s);
    }
    return out.join('\n') + '\n';
  }
  function frclipDecode(text) {
    const out = [];
    for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
      const line = raw.trim(); if (!line || line.startsWith('#')) continue;
      if (!line.startsWith('N ')) continue;
      const p = line.slice(2).split(/\s+/).filter(Boolean); if (p.length < 7) continue;
      const type = parseInt(p[0], 10); const st = parseFloat(p[1]), en = parseFloat(p[2]), x = parseFloat(p[3]);
      if (!Number.isFinite(type) || !Number.isFinite(st) || !Number.isFinite(en) || !Number.isFinite(x)) continue;
      const extra = {};
      const spd = parseFloat(p[7]); if (Number.isFinite(spd)) extra.speed = spd;
      const yo = parseFloat(p[8]); if (Number.isFinite(yo)) extra.yOffset = yo;
      const al = parseFloat(p[9]); if (Number.isFinite(al)) extra.alpha = al;
      const sz = parseFloat(p[10]); if (Number.isFinite(sz)) extra.size = sz;
      const vt = parseFloat(p[11]); if (Number.isFinite(vt)) extra.visibleTime = vt;
      out.push(makeNote(clamp(type, 1, 4), Math.max(0, st), Math.max(st, en), clamp(x, -1, 1), parseInt(p[6], 10) || passOfType(type), 0, (parseInt(p[4], 10) || 1) !== 0, { fake: (parseInt(p[5], 10) || 0) !== 0, ...extra }));
    }
    return out;
  }
  function renderClipPanel() {
    const panel = $('clipPanel'); panel.classList.toggle('hidden', !editor.clipOpen);
    if (editor.clipOpen) requestAnimationFrame(() => panel.classList.add('open')); else panel.classList.remove('open');
    if (!editor.clipOpen) return;
    $('clipTitle').textContent = `剪贴板 ${editor.clipEntries.length} 条`;
    const list = $('clipList'); list.innerHTML = '';
    const mk = (text, sub, cls, onClick) => {
      const row = el('div', 'c-row ' + (cls || ''));
      row.appendChild(el('div', 'c-name', text));
      if (sub) row.appendChild(el('div', 'c-sub', sub));
      row.addEventListener('click', (e) => { e.stopPropagation(); onClick?.(); });
      list.appendChild(row); return row;
    };
    mk('清空剪贴板', '', 'blue', () => { editor.clearClipboard(); renderClipPanel(); });
    mk('导入 .frclip', '', 'blue', async () => {
      const f = await pickFile('.frclip,.txt,.json'); if (!f) return;
      try {
        const txt = await f.text();
        let arr = null;
        if (/^#FRCLIP/m.test(txt) || /^N\s/m.test(txt)) arr = frclipDecode(txt);
        if (!arr) {
          const obj = JSON.parse(txt);
          const list2 = Array.isArray(obj) ? obj : Array.isArray(obj.notes) ? [obj] : null;
          if (list2) arr = list2.map((n) => makeNote(n.type || 1, n.startMs || 0, n.endMs ?? n.startMs ?? 0, n.posX || 0, n.pass || passOfType(n.type || 1), n.lineId ?? 0, n.above !== false, n));
        }
        if (!arr || !arr.length) throw new Error('格式不正确');
        editor.clipEntries.push({ notes: arr, cut: false, id: ++editor.clipSeq });
        editor.clipEntries = editor.clipEntries.slice(-30);
        renderClipPanel(); toast(`已导入 ${arr.length} 个音符到剪贴板`);
      } catch (e) { toast('导入失败'); }
    });
    const entries = editor.clipEntries;
    for (let k = entries.length - 1; k >= 0; k--) {
      const e = entries[k];
      const first = e.notes.reduce((m, n) => Math.min(m, n.startMs), Infinity);
      const sub = `${e.notes.length} 个音符 · 起点 ${fmt2((Number.isFinite(first) ? first : 0) / 1000)}s · 点击粘贴 · 左滑删除 · 右滑导出`;
      const row = mk(`粘贴（${e.cut ? '剪切' : '复制'} ${e.notes.length} 个）`, sub, '', null);
      // 行内手势：左滑删除 / 右滑导出
      let sx = 0, sy = 0, down = false, mode = '', moved = false;
      row.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 && ev.pointerType === 'mouse') return;
        ev.stopPropagation(); down = true; sx = ev.clientX; sy = ev.clientY; mode = ''; moved = false; row.style.transition = 'none';
        const mv = (e2) => {
          if (!down) return;
          const sc = state.fit || 1, dx = (e2.clientX - sx) / sc, dy = (e2.clientY - sy) / sc;
          if (!moved && (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6))) moved = true;
          if (!mode && moved && Math.abs(dx) > Math.abs(dy)) mode = dx < 0 ? 'left' : 'right';
          if (mode) row.style.transform = `translateX(${dx}px)`;
        };
        const up = async (e2) => {
          if (!down) return; down = false;
          window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
          const sc = state.fit || 1, dx = (e2.clientX - sx) / sc;
          const w = row.getBoundingClientRect().width / sc || dp(200);
          row.style.transition = 'transform .12s'; row.style.transform = '';
          if (mode === 'left' && dx <= -w * 0.6) {
            editor.clipEntries.splice(k, 1); renderClipPanel(); refreshInfo();
          } else if (mode === 'right' && dx >= w * 0.6) {
            const txt = frclipEncode(e.notes);
            downloadBlob(new Blob([txt], { type: 'text/plain;charset=utf-8' }), `clip_${e.notes.length}.frclip`);
            toast('已导出 .frclip');
          } else if (!moved) {
            editor.pasteClipboard(k); refreshInfo(); renderClipPanel();
          }
        };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      });
    }
    if (!list.dataset.bound) {
      list.dataset.bound = '1';
      list.addEventListener('wheel', (ev) => { list.scrollTop += ev.deltaY; }, { passive: true });
    }
  }
  function pickFile(accept) {
    return new Promise((resolve) => {
      const inp = $('filePicker'); inp.value = ''; inp.accept = accept || '';
      const h = () => { inp.removeEventListener('change', h); resolve(inp.files && inp.files[0] ? inp.files[0] : null); };
      inp.addEventListener('change', h); inp.click();
    });
  }

  // ================================================================ 右上角输入面板（判定线 / 文字动画）
  function refreshLineInputs() {
    const l = editor.activeLine; if (!l) return;
    const t = editor.selectedKfTime >= 0 ? editor.selectedKfTime : -1;
    const nowT = editor.getNow();
    const kf = editor.editKfOf(l, nowT);
    $('editAngle').value = fmtNum(kf ? kf.rotate : l.rotate); $('editLX').value = fmtNum(kf ? kf.moveX : l.moveX); $('editLY').value = fmtNum(kf ? kf.moveY : l.moveY);
    $('editLineSpeed').value = fmtNum(kf ? speedAt(l, nowT) : l.speed); $('editAlpha').value = fmtNum((kf ? alphaAt(l, nowT) : l.alpha) * 100);
    const sc = editor.scaleOf(l, nowT, [1, 1]); $('editLineScale').value = fmtNum(kf ? sc[0] : l.scaleX);
    if (document.activeElement !== $('editLayer')) $('editLayer').value = String(l.zOrder || 0);
    $('txtSpeedLabel').textContent = t >= 0 ? `帧 ${(t / 1000).toFixed(2)}s` : '流速';
    $('btnLineText').classList.toggle('hidden', lineKind(l) !== 'Text');
    if (editor.lineEditActive && !$('textAnimPanel').classList.contains('hidden')) refreshTextAnimInputs();
  }
  function refreshTextAnimInputs() {
    const l = editor.activeTextLine?.(); if (!l) return;
    $('btnEnterFx').textContent = l.textEnterFx === 2 ? '打字' : l.textEnterFx === 1 ? '渐显' : '无';
    $('btnExitFx').textContent = l.textExitFx === 2 ? '打字' : l.textExitFx === 1 ? '渐隐' : '无';
    if (document.activeElement !== $('editEnterMs')) $('editEnterMs').value = fmtNum(l.textEnterMs / 1000);
    if (document.activeElement !== $('editExitMs')) $('editExitMs').value = fmtNum(l.textExitMs / 1000);
  }
  function writeTextFx() {
    const l = editor.activeTextLine?.(); if (!l) return;
    const inMs = Math.max(0, Math.round((parseFloat($('editEnterMs').value) || 0.3) * 1000));
    const outMs = Math.max(0, Math.round((parseFloat($('editExitMs').value) || 0.3) * 1000));
    const inFx = $('btnEnterFx').textContent === '打字' ? 2 : $('btnEnterFx').textContent === '渐显' ? 1 : 0;
    const outFx = $('btnExitFx').textContent === '打字' ? 2 : $('btnExitFx').textContent === '渐隐' ? 1 : 0;
    editor.beginTx(); l.textEnterFx = inFx; l.textExitFx = outFx; l.textEnterMs = inMs; l.textExitMs = outMs; invalidateLine(l); editor.touch(); editor.endTx();
  }
  function showTextAnim(show) {
    $('textAnimPanel').classList.toggle('hidden', !show); $('textAnimDivider').classList.toggle('hidden', !show);
    if (show) refreshTextAnimInputs();
  }

  // ================================================================ 音符信息面板
  function sameText(sel, getter, fmt) {
    if (!sel.length) return '';
    const a = fmt(getter(sel[0]));
    return sel.every((n) => fmt(getter(n)) === a) ? a : '';
  }
  function showNoteInfoPanel(x, y) {
    const sel = editor.selectedNotes(); if (!sel.length) return;
    const panel = $('noteInfoPanel'); panel.classList.remove('hidden'); panel.classList.add('has-apply');
    populateNoteInfo(sel);
    const pw = panel.offsetWidth || dp(360), ph = Math.min(panel.offsetHeight || dp(520), H - dp(20));
    panel.style.left = clamp(x + dp(18), dp(8), W - pw - dp(8)) + 'px';
    panel.style.top = clamp(y - ph * 0.4, dp(8), H - ph - dp(8)) + 'px';
  }
  function closeNoteInfoPanel() { $('noteInfoPanel').classList.add('hidden'); }
  function populateNoteInfo(sel) {
    if (!sel.length) { closeNoteInfoPanel(); return; }
    const first = sel[0], n = sel.length;
    $('niHead').textContent = n > 1 ? `已选 ${n} 个音符（整组改）` : '单个音符';
    const setChips = (group, activeVal) => {
      $$(`.ni-chips[data-group="${group}"] button`).forEach((b) => b.classList.toggle('on', activeVal !== null && String(activeVal) === b.dataset.v));
    };
    setChips('type', sel.every((x) => x.type === first.type) ? first.type : null);
    setChips('above', sel.every((x) => x.above === first.above) ? (first.above ? 1 : 0) : null);
    setChips('fake', sel.every((x) => x.fake === first.fake) ? (first.fake ? 1 : 0) : null);
    setChips('delta', R.noteInfoDelta ? 1 : 0);
    const setInput = (id, value) => { const e = $(id); e.value = value; e.placeholder = value === '' ? '混合' : ''; };
    setInput('niStart', sameText(sel, (x) => x.startMs, (v) => String(Math.round(v))));
    setInput('niEnd', sameText(sel, (x) => x.endMs, (v) => String(Math.round(v))));
    setInput('niX', sameText(sel, (x) => x.posX * 675, (v) => fmtNum(v)));
    setInput('niSpeed', sameText(sel, (x) => x.speed ?? 1, (v) => fmtNum(v)));
    setInput('niSize', sameText(sel, (x) => x.size ?? 1, (v) => fmtNum(v)));
    setInput('niAlpha', sameText(sel, (x) => (x.alpha ?? 1) * 255, (v) => fmtNum(v)));
    setInput('niYoff', sameText(sel, (x) => x.yOffset ?? 0, (v) => fmtNum(v)));
    setInput('niVis', sameText(sel, (x) => x.visibleTime ?? 999999, (v) => fmtNum(v)));
    setInput('niJudgeArea', sameText(sel, (x) => x.judgeArea ?? 1, (v) => fmtNum(v)));
    setInput('niTint', sameText(sel, (x) => x.tint, (v) => rgbText(v)));
    setInput('niTintHit', sameText(sel, (x) => x.tintHit, (v) => rgbText(v)));
    $('niSound').textContent = R.noteInfoSound === '' ? '默认音效' : R.noteInfoSound;
    $('niApply').textContent = `应用到 ${n} 个音符`;
  }
  function applyNoteInfoPanel() {
    const num = (id) => { const s = $(id).value.trim(); if (s === '') return null; const v = parseFloat(s); return Number.isFinite(v) ? v : null; };
    const startV = num('niStart'), endV = num('niEnd'), xV = num('niX'), spV = num('niSpeed'), sizeV = num('niSize');
    const alphaV = num('niAlpha'), yoffV = num('niYoff'), visV = num('niVis'), jaV = num('niJudgeArea');
    const tintS = $('niTint').value.trim(), tintHitS = $('niTintHit').value.trim();
    const tintV = tintS === '' ? null : parseRgb(tintS), tintHitV = tintHitS === '' ? null : parseRgb(tintHitS);
    const delta = R.noteInfoDelta;
    const changed = editor.applyNoteInfo((n) => {
      if (startV !== null) { if (delta) { const dt = Math.round(startV), ns = Math.max(0, n.startMs + dt), dur = Math.max(0, n.endMs - n.startMs); n.startMs = ns; n.endMs = ns + dur; } else { n.startMs = Math.max(0, Math.round(startV)); } }
      if (endV !== null) { if (delta) n.endMs = Math.max(n.startMs, n.endMs + Math.round(endV)); else n.endMs = Math.max(n.startMs, Math.round(endV)); }
      if (xV !== null) n.posX = clamp((delta ? n.posX * 675 + xV : xV) / 675, -1, 1);
      if (spV !== null) n.speed = Math.max(0.01, delta ? (n.speed ?? 1) + spV : spV);
      if (sizeV !== null) n.size = Math.max(0.01, delta ? (n.size ?? 1) + sizeV : sizeV);
      if (alphaV !== null) n.alpha = clamp((delta ? (n.alpha ?? 1) * 255 + alphaV : alphaV) / 255, 0, 1);
      if (yoffV !== null) n.yOffset = delta ? (n.yOffset ?? 0) + yoffV : yoffV;
      if (visV !== null) n.visibleTime = delta ? Math.max(0, (n.visibleTime ?? 999999) + visV) : Math.max(0, visV);
      if (jaV !== null) n.judgeArea = Math.max(0, delta ? (n.judgeArea ?? 1) + jaV : jaV);
      if (tintV !== null) n.tint = tintV;
      if (tintHitV !== null) n.tintHit = tintHitV;
      if (R.noteInfoSound !== null) { if (R.noteInfoSound === '' && !delta) n.hitsound = ''; else if (R.noteInfoSound !== '') n.hitsound = R.noteInfoSound; }
      return n;
    });
    if (!changed) { toast('没有改动'); return; }
    refreshInfo();
    const sel = editor.selectedNotes(); if (sel.length) populateNoteInfo(sel); else closeNoteInfoPanel();
  }

  // ================================================================ AI 助手（多接口 / 流式 / JSON Lines 套用）
  function renderAiMessages() {
    const box = $('aiMessages'); box.innerHTML = '';
    if (!R.aiHistory.length) box.appendChild(el('div', 'ai-msg bot', '我是 FRPHI 的 AI 助手。\n可以试试：「写一份 12 级谱，蓝键多点」「修复错位音符」「增加判定线动画」「清空音符」「导出谱面」。\n未配置接口时用本地节拍引擎写谱（跟音频重音走）；长按主页 AI 可配置接口 / 人设，配置后支持流式对话并直接套用 AI 返回的 JSON Lines 改谱指令。'));
    for (const [mine, text] of R.aiHistory) box.appendChild(el('div', 'ai-msg ' + (mine ? 'mine' : 'bot'), text));
    box.scrollTop = box.scrollHeight;
  }
  function openAiPanel() {
    R.aiOpen = true; const disk = loadAiChat(); if (disk.length !== R.aiHistory.length) R.aiHistory = disk;
    $('aiScrim').classList.remove('hidden'); $('aiPanel').classList.remove('hidden'); renderAiMessages();
    editor.invalidate();
  }
  function closeAiPanel() { R.aiOpen = false; $('aiScrim').classList.add('hidden'); $('aiPanel').classList.add('hidden'); }
  const musicBlobOfRec = async () => { const tid = state.rec && state.rec.tabId; if (!tid) return null; return await idbGet(`media:${tid}:music`); };
  function recSetSetting(key, value) { state.recPrefs[key] = value; saveRecPrefs(); refreshMenuButtons(); editor.invalidate(); return true; }
  async function recApplyMeta(fields) {
    const changed = [];
    for (const [k, v] of Object.entries(fields || {})) {
      if (k === 'name' || k === 'composer' || k === 'charter' || k === 'level') { editor.meta[k] = String(v); changed.push(k); }
      else if (k === 'bpm') { if (editor.setMetaField('bpm', +v)) changed.push('bpm'); }
      else if (k === 'speed') { if (editor.setMetaField('speed', +v)) changed.push('speed'); }
      else if (k === 'bpmOffset') { if (editor.setMetaField('bpmOffsetMs', +v)) changed.push('bpmOffset'); }
      else if (k === 'hLines') { if (editor.setMetaField('hLines', +v)) changed.push('hLines'); }
      else if (k === 'vLines') { if (editor.setMetaField('vLines', +v)) changed.push('vLines'); }
      else if (k === 'linePos') { editor.meta.linePosPct = clamp(+v, 0, 100); changed.push('linePos'); }
      else if (k === 'delay') { editor.meta.delayMs = clamp(+v, -2000, 2000); changed.push('delay'); }
    }
    if (!changed.length) return null;
    refreshInfo(); refreshLineInputs(); editor.cb.onMetaRestored?.(editor.meta); editor.invalidate();
    return `已修改：${changed.join('、')}`;
  }
  async function recClearChat() {
    R.aiHistory.length = 0; saveAiChat(R.aiHistory); clearAiMemory(); renderAiMessages();
  }
  async function sendAi(raw) {
    const text = String(raw || '').trim(); if (!text || R.aiBusy) return;
    const box = $('aiMessages');
    box.appendChild(el('div', 'ai-msg mine', text)); box.scrollTop = box.scrollHeight;
    R.aiHistory.push([true, text]); saveAiChat(R.aiHistory);
    const bubble = el('div', 'ai-msg bot busy', '正在回复…'); box.appendChild(bubble); box.scrollTop = box.scrollHeight;
    R.aiBusy = true; $('btnAiSend').disabled = true;
    let shown = ''; let reply = '';
    try {
      const res = await runAiTurn({
        text, ed: editor, history: R.aiHistory.slice(0, -1),
        getMusicBlob: musicBlobOfRec,
        onDelta: (d) => { shown += d; bubble.textContent = shown; box.scrollTop = box.scrollHeight; },
        exportFn: (silent) => exportPez(!!silent),
        applyMeta: recApplyMeta,
        agentCtx: {
          setSetting: recSetSetting,
          checkNotes: () => editor.notes.length > 0,
          roomOp: async (action) => (api.coopRoomOp ? await api.coopRoomOp(action) : null),
          clearChat: recClearChat,
          undoAgent: () => { if (editor.undo()) { refreshInfo(); return '已撤回上一步编辑（与编辑页共用撤销栈）'; } return '没有可撤销的操作'; },
        },
        onStatus: (st) => { if (st) { bubble.textContent = st; box.scrollTop = box.scrollHeight; } },
      });
      reply = res.reply || shown || '（没有回复）';
      if (res.applied && res.applied.length) reply += `\n\n已套用 ${res.applied.length} 项改动：${res.applied.slice(0, 6).join('、')}${res.applied.length > 6 ? '…' : ''}（可撤销）`;
    } catch (e) { reply = '处理失败：' + (e && e.message ? e.message : e); }
    bubble.classList.remove('busy'); bubble.textContent = reply;
    R.aiBusy = false; $('btnAiSend').disabled = false;
    R.aiHistory.push([false, reply]); saveAiChat(R.aiHistory);
    box.scrollTop = box.scrollHeight;
    refreshInfo(); renderSidePanel(); refreshLineInputs();
  }
  /** 主页 AI 抽屉复用同一引擎（同一份聊天记录；无编辑器时支持离线「生成歌曲」与接口对话） */
  async function aiSendHome(text, ctx = {}) {
    const box = ctx.list || null;
    let bubble = null, shown = '';
    if (box) { bubble = el('div', 'rp-msg bot', '正在回复…'); box.appendChild(bubble); box.scrollTop = box.scrollHeight; }
    const res = await runAiTurn({
      text, ed: null, history: ctx.history || [],
      onDelta: (d) => { shown += d; if (bubble) { bubble.textContent = shown; box.scrollTop = box.scrollHeight; } },
      generateSong: ctx.generateSong, applyMeta: ctx.applyMeta, agentCtx: ctx.agentCtx || {},
      onStatus: (st) => { if (st && bubble) { bubble.textContent = st; box.scrollTop = box.scrollHeight; } },
    });
    const reply = res.reply || shown || '（没有回复）';
    if (bubble) bubble.textContent = reply;
    return reply;
  }

  // ================================================================ 导出
  async function exportPez(silent = false) {
    if (!editor.notes.length) { toast('还没有放任何音符'); return; }
    const rec = state.rec; const tabId = rec.tabId;
    const audioBlob = await idbGet(`media:${tabId}:music`);
    const imageBlob = await idbGet(`media:${tabId}:image`);
    const noise = editor.noiseAreas;
    const extraAssets = {};
    for (const k of await idbKeys(`asset:${tabId}:`)) { const b = await idbGet(k); if (b) extraAssets[k.slice(`asset:${tabId}:`.length)] = b; }
    const files = async (opt = {}) => buildPezBlob(editor.meta, editor.lines, editor.notes, {
      audioBlob, audioName: rec.tab?.musicLabel || '', imageBlob, imageName: rec.tab?.imageLabel || '',
      noiseAreas: noise, videos: editor.videos, extraEffects: editor.extraEffects, extraAssets, ...opt,
    });
    const fname = `${sanitizeName(editor.meta.name || 'chart')}.zip`;
    if (silent) {
      const blob = await files();
      downloadBlob(blob, fname);
      return;
    }
    // 真进度弹窗（buildPezBlob onProgress）+ 可取消
    const root = $('modalRoot'); root.innerHTML = ''; root.classList.remove('hidden');
    const card = el('div', 'modal-card'); card.appendChild(el('div', 'modal-title', '导出谱面'));
    const body = el('div', 'modal-body', '准备导出…'); card.appendChild(body);
    const bar = el('div', 'modal-progress'); const fill = el('i'); bar.appendChild(fill); card.appendChild(bar);
    const txt = el('div', 'modal-progress-text', '0%'); card.appendChild(txt);
    const actions = el('div', 'modal-actions');
    const cancel = el('button', 'modal-btn plain', '取消'); const ok = el('button', 'modal-btn primary', '确认'); ok.disabled = true; ok.style.opacity = '.5';
    actions.append(cancel, ok); card.appendChild(actions); root.appendChild(card);
    let cancelled = false, finished = false, closed = false, blob = null;
    const paint = (p, label) => {
      if (cancelled) return;
      const pc = Math.min(100, Math.round(p));
      fill.style.width = pc + '%'; txt.textContent = finished && !blob ? '导出失败' : pc + '%'; if (label) body.textContent = label;
    };
    cancel.onclick = () => { cancelled = true; closed = true; root.classList.add('hidden'); root.innerHTML = ''; };
    ok.onclick = () => { if (!blob) return; downloadBlob(blob, fname); closed = true; root.classList.add('hidden'); root.innerHTML = ''; toast('已导出'); };
    try {
      blob = await files({ isCancelled: () => cancelled, onProgress: (p, label) => paint(p * 100, label) });
      finished = true; if (cancelled) return;
      paint(100);
      if (!closed) { ok.disabled = false; ok.style.opacity = '1'; body.textContent = '导出完成'; }
    } catch (e) {
      finished = true;
      if (cancelled || (e && (e.cancelled || e.message === 'cancelled'))) return;
      txt.textContent = '导出失败'; body.textContent = String((e && e.message) || e); if (!closed) { cancel.textContent = '关闭'; }
    }
  }

  // ================================================================ 打开记录页 / 保存 / 退出
  async function openRecord(tab, opts) {
    if (!tab) return;
    audio.pause();
    const meta = { ...tabMeta(tab) };
    state.rec = { tab, tabId: tab.id, fromPlayPage: !!opts.fromPlayPage, autoManualPlay: !!opts.autoManualPlay, curSpeed: 1 };
    // 重置 UI 状态
    R.menuOpen = false; R.endingOpen = false; R.pauseOpen = false; R.countingDown = false; R.aiOpen = false;
    R.barsBeforePlay = null; R.gridBeforePlay = null; R.scaleBeforePlay = null; R.roundManualPlay = false;
    $('modalRoot').classList.add('hidden'); $('modalRoot').innerHTML = '';
    $('menuScrim').classList.add('hidden'); $('menuPanel').classList.add('hidden'); $('menuPanel').classList.remove('opening', 'closing');
    $('endingOverlay').classList.add('hidden'); $('pauseMenu').classList.add('hidden'); $('countdownOverlay').classList.add('hidden');
    $('aiScrim').classList.add('hidden'); $('aiPanel').classList.add('hidden'); $('noteInfoPanel').classList.add('hidden');
    $('linePanel').classList.add('hidden'); $('linePanel').classList.remove('open'); $('clipPanel').classList.add('hidden'); $('clipPanel').classList.remove('open');
    $('linePanelGroup').classList.add('hidden'); $('lineEditPanel').classList.remove('hidden'); $('textAnimPanel').classList.add('hidden'); $('textAnimDivider').classList.add('hidden');
    $('noiseEditPanel').classList.add('hidden');
    // 资源：贴图 + 草稿
    const assets = {};
    const keys = await idbKeys(`asset:${tab.id}:`);
    for (const k of keys) { const blob = await idbGet(k); if (blob) assets[k.slice(`asset:${tab.id}:`.length)] = blob; }
    R.recAssets = assets;
    const draft = await loadDraftSmart(tab.id);
    const P = state.recPrefs;
    editor.compatMode = P.compatMode || 0;
    editor.soundEnabled = !!P.sound;
    editor.pinchEnabled = !!P.pinchEnabled;
    editor.reverseEnabled = !!P.reverse;
    editor.hideSideBars = !!P.hideSideBars;
    editor.hideBars = !!P.hideBars;
    editor.quickOpMode = P.quickOp || 0;
    editor.smoothMove = !!P.smoothMove; editor.autoEdgeScroll = P.autoEdgeScroll !== false; editor.editDoubleHint = !!P.doubleHint;
    editor.overlapFrame = !!P.overlapFrame; editor.markReverse = !!P.markReverse; editor.highlightAllLines = !!P.lineHi;
    editor.placeLinesAll = !!P.placeLines; editor.quickSwitch = !!P.quickSwitch; editor.hGridRotate = !!P.hRotate;
    editor.gridMode = P.gridMode || 0; editor.ghostPlace = !!P.ghostPlace; editor.ghostShow = P.ghostShow ? 1 : 0;
    editor.ghostFrame = !!P.ghostFrame; editor.realProcess = P.realProcess || 0; editor.fullMode = !!P.fullMode; editor.noteInfoMode = !!P.noteInfo;
    editor.noiseOverlay = true; editor.noiseJamEnabled = true;
    editor.loadProject(meta, draft, assets);
    editor.pass = 1; editor.editMode = true; editor.playMode = false; editor.manualPlay = false; editor.timelineScale = 0.1;
    editor.panelTab = 0; editor.panelExpandedLayers.clear();
    // 音频 / 图片
    audio.stopSource(); audio.playing = false; audio.offsetMs = 0; audio.durationMs = 0; audio.buffer = null; audio.rate = 1;
    editor.bgImage = null; editor.bgBlur = null;
    const musicBlob = tab.music ? await idbGet(`media:${tab.id}:music`) : null;
    if (musicBlob) {
      try { const d = await audio.loadAudio(musicBlob); if (d <= 0) logEvent('audio', '音频解码失败'); }
      catch (e) { toast('音频播放失败'); logEvent('audio', '音频解码失败: ' + e); }
    }
    const imgBlob = tab.image ? await idbGet(`media:${tab.id}:image`) : null;
    if (imgBlob) editor.setBackgroundImage(imgBlob);
    R.curSpeed = 1;
    // UI
    $('recTitle').textContent = meta.name || '未命名';
    $('scaleEdit').value = '0.1'; $('speedEdit').value = '1'; $('menuSpeedEdit').value = fmtNum(editor.activeLine.speed);
    refreshLineInputs(); refreshPassButtons(); refreshMenuButtons(); renderClipPanel(); renderSidePanel(); renderAiMessages(); updatePlayButtonLabels();
    $('btnPause').textContent = '继续';
    api.showView('record');
    fitStageNow();
    updateBars(); refreshInfo(); refreshSeekUi();
    if (!ticker) ticker = setInterval(recTicker, 100);
    if (!editor._loopHooked) { editor._loopHooked = true; }
    editor.invalidate(); editor._kick();
    if (opts.autoManualPlay && audio.buffer) setTimeout(() => enterPlay(true), 60);
    logEvent('boot', `打开编辑页「${meta.name || '未命名'}」tab=${tab.id}`);
  }
  function fitStageNow() {
    const fit = state.fit; editor.resize(fit, window.devicePixelRatio || 1);
    if (!R.playingStart) { editor._needFrame = true; editor._kick(); }
  }
  async function saveDraft() {
    const rec = state.rec; if (!rec) return false;
    const d = editor.makeDraft(); // 先同步取快照，随后退出编辑页也不影响
    if (rec.tab) { rec.tab.lastMod = Date.now(); }
    api.saveTabMetaFromEditor(editor.meta);
    try { return await saveDraftSmart(rec.tabId, d); } catch (_) { return false; }
  }
  function exitRecord(to) {
    audio.pause();
    if (editor.playMode) exitPlay();
    if (ticker) { clearInterval(ticker); ticker = null; }
    clearCountdown(); closeAiPanel(); closeOtherMenu(); closeNoteInfoPanel(); clearTimeout(R.aiTimer);
    api.saveTabMetaFromEditor(editor.meta);
    state.rec = null;
    if (to === 'play') { api.showView('play'); api.showPlayView(); api.renderPlayList(); }
    else { api.showView('home'); api.showHome(); }
  }
  function recTicker() {
    if (state.view !== 'record') return;
    refreshSeekUi();
    if (!editor.playMode) {
      // 暂停/编辑中保持按钮同步（继续/暂停由外部状态决定）
    }
  }
  async function onBackClick() {
    const rec = state.rec; if (!rec) return;
    if (rec.fromPlayPage) {
      audio.pause(); if (editor.playMode) editor.stopPlaySession();
      if (ticker) { clearInterval(ticker); ticker = null; }
      state.rec = null; api.showView('play'); api.showPlayView(); return;
    }
    const pick = await showDialog({ title: '保存这次改动？', message: '', buttons: [{ label: '取消', cls: 'plain' }, { label: '不保存', cls: 'plain' }, { label: '保存', cls: 'primary' }] });
    if (pick === '保存') { const ok = await saveDraft(); exitRecord('home'); toast(ok ? '已保存到项目草稿' : '保存失败：存储空间不足'); }
    else if (pick === '不保存') { exitRecord('home'); }
  }
  async function onSaveClick() {
    const ok = await saveDraft();
    R.saveFlashText = ok ? '保存成功' : '保存失败'; R.saveFlashUntil = performance.now() + 1000;
    refreshInfo();
  }

  // ================================================================ 回调集合
  const callbacks = {
    onInfo: () => refreshInfo(),
    onMetaRestored: (meta) => {
      api.saveTabMetaFromEditor(meta);
      // 同步菜单输入框
      $('bpmMenuEdit').value = fmtNum(meta.bpm); $('bpmOffsetMenuEdit').value = fmtNum(meta.bpmOffsetMs || 0);
      $('hLinesMenuEdit').value = String(meta.hLines); $('vLinesMenuEdit').value = String(meta.vLines); $('menuSpeedEdit').value = fmtNum(meta.speed || 1);
      refreshLineInputs(); refreshInfo();
    },
    onMetaChanged: () => { api.saveTabMetaFromEditor(editor.meta); refreshInfo(); api.scheduleCoopChart?.(); },
    onLinesChanged: () => { renderSidePanel(); refreshLineInputs(); refreshInfo(); api.scheduleCoopChart?.(); },
    onLinePose: () => { refreshLineInputs(); },
    onLineEdit: (show) => {
      $('linePanelGroup').classList.toggle('hidden', !show);
      if (!show) { showTextAnim(false); editor.selectedKfTime = -1; }
      else { showTextAnim(false); refreshLineInputs(); }
      updateBars();
    },
    onNoiseEdit: (show) => {
      $('noiseEditPanel').classList.toggle('hidden', !show);
      if (show) {
        $('linePanelGroup').classList.add('hidden');
        const a = editor.noiseAreas[editor.noiseEditIndex]; if (a) callbacks.onNoiseInfo(a, editor.noiseCorner);
        editor.seekTo(editor.getNow());
      } else { $('noiseX').blur(); $('noiseY').blur(); }
      refreshPassButtons(); updateBars(); renderSidePanel();
    },
    onScale: (v) => { if (document.activeElement !== $('scaleEdit')) $('scaleEdit').value = fmtNum(v); },
    onNoiseInfo: (a, corner) => {
      if (!a) return;
      const xy = editor.currentNoiseCornerXY();
      if (document.activeElement !== $('noiseX')) $('noiseX').value = fmtNum(xy[0]);
      if (document.activeElement !== $('noiseY')) $('noiseY').value = fmtNum(xy[1]);
      $('btnNoiseVisible').textContent = a.visible === false ? '隐藏' : '显示';
      $('btnNoiseVisible').style.color = a.visible === false ? MENU_OFF : MENU_ON;
      $('btnNoiseWarning').textContent = a.warning ? '警示区' : '真噪域';
      $('btnNoiseWarning').style.color = a.warning ? '#FFB340' : MENU_ON;
      refreshPassButtons();
    },
    onNoiseButtons: () => refreshPassButtons(),
    onPanelState: () => { updateBars(); renderSidePanel(); renderClipPanel(); },
    onClipChanged: () => renderClipPanel(),
    onRequestPause: () => { audio.pause(); editor.editMode = true; $('btnPause').textContent = '继续'; refreshInfo(); },
    onPauseTap: () => showPauseMenu(),
    onPlayEnd: () => finishAndShowEnding(),
    onNoteInfo: (x, y) => showNoteInfoPanel(x, y),
    onPlaceBlocked: (kind) => toast(`${kind === 'Text' ? '文字线' : '图片线'}不能放置音符（可拖动搓时间轴）`),
    onSeeked: (ms) => { refreshSeekUi(); $('seekBar').value = String(Math.round(clamp(ms, 0, Math.max(1, audio.durationMs || 1)))); },
    onChartChanged: () => { refreshInfo(); api.scheduleCoopChart?.(); },
  };

  // ================================================================ DOM 事件绑定
  // 顶栏
  $('btnBack').addEventListener('click', onBackClick);
  $('btnSave').addEventListener('click', onSaveClick);
  $('btnPlayer').addEventListener('click', () => {
    if (api.togglePlayerWindow) { api.togglePlayerWindow(); return; }
    toast(Coop.isInRoom() ? '联机窗口不可用' : '未联机（回主界面右侧抽屉开房/加入）');
  });
  $('btnExport').addEventListener('click', () => exportPez(false));
  $('btnAi').addEventListener('click', () => { openOtherMenu(false); if (R.aiOpen) closeAiPanel(); else openAiPanel(); });
  $('btnOther').addEventListener('click', toggleOtherMenu);
  $('btnOther2').addEventListener('click', toggleOtherMenu);
  $('menuScrim').addEventListener('click', closeOtherMenu);
  $('btnShowBars').addEventListener('click', () => setHideBars(false, true));

  // 底栏
  for (let i = 1; i <= 4; i++) {
    const b = $('btnPass' + i);
    b.addEventListener('click', () => {
      if (editor.noiseEditActive) editor.selectNoiseCorner(i - 1); else switchPass(i);
      refreshPassButtons();
    });
    // 噪域编辑：长按放大到该角（此处仅切换角并居中播放头，保持可预期）
    let lp = null;
    b.addEventListener('pointerdown', () => { if (!editor.noiseEditActive) return; lp = setTimeout(() => { editor.selectNoiseCorner(i - 1); editor.invalidate(); }, 500); });
    const cancel = () => { clearTimeout(lp); };
    b.addEventListener('pointerup', cancel); b.addEventListener('pointercancel', cancel); b.addEventListener('pointerleave', cancel);
  }
  $('btnPlayManual').addEventListener('click', () => {
    if (editor.playMode && editor.manualPlay) exitPlay();
    else { if (editor.playMode) exitPlay(); enterPlay(true); }
  });
  $('btnRestart').addEventListener('click', () => {
    if (editor.playMode && !editor.manualPlay) exitPlay();
    else { if (editor.playMode) exitPlay(); enterPlay(false); }
  });
  $('btnPause').addEventListener('click', () => {
    if (!audio.buffer) return;
    if (audio.playing) {
      audio.pause(); $('btnPause').textContent = '继续'; editor.editMode = true; editor.invalidate(); refreshInfo();
    } else {
      if (R.countingDown) return;
      // 暂停时继续：直接播放（相当于 Android btnPause 的继续）
      audio.play(); editor.editMode = false; $('btnPause').textContent = '暂停'; audio.setRate(R.curSpeed || 1); editor.invalidate(); refreshInfo();
    }
  });
  $('btnCopy').addEventListener('click', () => { editor.copySelection(false); refreshInfo(); });
  // 长按复制 = 剪切
  bindPress($('btnCopy'), () => { editor.copySelection(true); refreshInfo(); });
  $('btnPaste').addEventListener('click', () => { editor.pasteClipboard(); refreshInfo(); });
  bindPress($('btnPaste'), () => editor.openClipPanel());
  $('btnUndo').addEventListener('click', () => {
    if (editor.playMode) { toast('打歌中不能撤销，先按 STOP'); return; }
    if (editor.undo()) { refreshInfo(); toast(`已撤销（还可撤销 ${editor.undoDepth()} 步）`); } else toast('没有可撤销的操作');
  });
  bindPress($('btnUndo'), () => {
    if (editor.playMode) { toast('打歌中不能重做，先按 STOP'); return; }
    if (editor.redo()) { refreshInfo(); toast(`已重做（还可重做 ${editor.redoDepth()} 步）`); } else toast('没有可重做的操作');
  });
  $('btnRedo').addEventListener('click', () => {
    if (editor.playMode) { toast('打歌中不能重做，先按 STOP'); return; }
    if (editor.redo()) { refreshInfo(); toast(`已重做（还可重做 ${editor.redoDepth()} 步）`); } else toast('没有可重做的操作');
  });
  function bindPress(node, onLong) {
    let t = null, fired = false, sx = 0, sy = 0;
    if (typeof onLong === 'function') node._kbLong = onLong;
    node.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      fired = false; sx = e.clientX; sy = e.clientY; clearTimeout(t);
      t = setTimeout(() => { fired = true; onLong?.(); }, 500);
    });
    node.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) clearTimeout(t); });
    node.addEventListener('pointerup', () => clearTimeout(t)); node.addEventListener('pointercancel', () => clearTimeout(t));
    node.addEventListener('click', (e) => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
  }
  // btnOther 长按：切换噪域显示 / 断触
  bindPress($('btnOther'), () => {
    if (!editor.noiseOverlay) { editor.noiseOverlay = true; editor.noiseJamEnabled = true; toast('噪域：显示 + 断触'); }
    else if (editor.noiseJamEnabled) { editor.noiseJamEnabled = false; toast('噪域：只显示不断触'); }
    else { editor.noiseOverlay = false; toast('噪域：隐藏'); }
    editor.invalidate();
  });

  // 进度条
  const seekBar = $('seekBar');
  const seekStart = () => { if (R.draggingSeek) return; R.draggingSeek = true; if (audio.playing) { audio.pause(); $('btnPause').textContent = '继续'; } };
  seekBar.addEventListener('pointerdown', seekStart);
  seekBar.addEventListener('input', () => {
    if (!R.draggingSeek) seekStart();
    const v = +seekBar.value; editor.seekPreviewMs = v; editor.editSeekTargetMs = null;
    seekBar.style.setProperty('--fill', (audio.durationMs > 0 ? clamp(v / audio.durationMs * 100, 0, 100) : 0) + '%');
    $('txtTime').textContent = `${fmtHms(v)}-${fmtHms(audio.durationMs || 0)}`;
    editor.invalidate();
  });
  const seekEnd = () => {
    if (!R.draggingSeek) return; R.draggingSeek = false;
    const v = +seekBar.value; editor.seekPreviewMs = null; editor.seekTo(v); refreshSeekUi();
  };
  seekBar.addEventListener('change', seekEnd);
  seekBar.addEventListener('pointerup', () => { if (R.draggingSeek) setTimeout(seekEnd, 0); });

  // 「其他」菜单输入
  const numChange = (id, fn) => {
    const e = $(id);
    const run = () => { const v = parseFloat(e.value); if (Number.isFinite(v)) fn(v); };
    e.addEventListener('change', run);
    e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); run(); e.blur(); } });
  };
  numChange('scaleEdit', (v) => { setScale(v, true); });
  numChange('speedEdit', (v) => {
    if (v < 0.01 || v > 100) { $('speedEdit').value = fmtNum(R.curSpeed); return; }
    R.curSpeed = v; $('speedEdit').value = fmtNum(v); audio.setRate(v);
  });
  numChange('hLinesMenuEdit', (v) => { editor.setMetaField('hLines', v); $('hLinesMenuEdit').value = String(editor.meta.hLines); });
  numChange('vLinesMenuEdit', (v) => { editor.setMetaField('vLines', v); $('vLinesMenuEdit').value = String(editor.meta.vLines); });
  numChange('bpmMenuEdit', (v) => { editor.setMetaField('bpm', v); $('bpmMenuEdit').value = fmtNum(editor.meta.bpm); });
  numChange('bpmOffsetMenuEdit', (v) => { editor.setMetaField('bpmOffsetMs', v); $('bpmOffsetMenuEdit').value = fmtNum(editor.meta.bpmOffsetMs); });
  numChange('menuSpeedEdit', (v) => { editor.setMetaField('speed', v); $('menuSpeedEdit').value = fmtNum(editor.activeLine.speed); });
  numChange('coopDelayEdit', (v) => { const d = clamp(v, 0, 10); state.recPrefs.gameDelaySec = d; $('coopDelayEdit').value = fmtNum(d); saveRecPrefs(); });
  numChange('renderFpsEdit', (v) => { $('renderFpsEdit').value = String(clamp(Math.round(v) || 60, 1, 999)); });

  const menuToggle = (id, fn) => $(id).addEventListener('click', () => { fn(); saveRecPrefs(); refreshMenuButtons(); editor.invalidate(); });
  menuToggle('btnHideBars', () => setHideBars(!editor.hideBars, true));
  menuToggle('btnCompat', () => { editor.compatMode = (editor.compatMode + 1) % 3; state.recPrefs.compatMode = editor.compatMode; api.applyCompatSidebars?.(); });
  menuToggle('btnQuickOp', () => { state.recPrefs.quickOp = ((state.recPrefs.quickOp || 0) + 1) % 3; editor.quickOpMode = state.recPrefs.quickOp; toast(['快捷操作：关闭', '快捷操作：开启', '快捷操作：快速'][editor.quickOpMode]); });
  menuToggle('btnHideSideBars', () => { editor.hideSideBars = !editor.hideSideBars; state.recPrefs.hideSideBars = editor.hideSideBars; api.applySideBarVisibility?.(); });
  menuToggle('btnSmooth', () => { editor.smoothMove = !editor.smoothMove; state.recPrefs.smoothMove = editor.smoothMove; });
  menuToggle('btnPinchZoom', () => { editor.pinchEnabled = !editor.pinchEnabled; state.recPrefs.pinchEnabled = editor.pinchEnabled; });
  menuToggle('btnSound', () => { editor.soundEnabled = !editor.soundEnabled; state.recPrefs.sound = editor.soundEnabled; });
  menuToggle('btnFullMode', () => { editor.fullMode = !editor.fullMode; state.recPrefs.fullMode = editor.fullMode; });
  menuToggle('btnAutoScroll', () => { editor.autoEdgeScroll = !editor.autoEdgeScroll; state.recPrefs.autoEdgeScroll = editor.autoEdgeScroll; });
  menuToggle('btnNoteInfo', () => { editor.noteInfoMode = !editor.noteInfoMode; state.recPrefs.noteInfo = editor.noteInfoMode; if (!editor.noteInfoMode) closeNoteInfoPanel(); });
  menuToggle('btnQuick', () => { editor.quickSwitch = !editor.quickSwitch; state.recPrefs.quickSwitch = editor.quickSwitch; });
  menuToggle('btnLineHi', () => { editor.highlightAllLines = !editor.highlightAllLines; state.recPrefs.lineHi = editor.highlightAllLines; });
  menuToggle('btnPlaceLines', () => { editor.placeLinesAll = !editor.placeLinesAll; state.recPrefs.placeLines = editor.placeLinesAll; });
  menuToggle('btnGrid', () => { editor.gridMode = (editor.gridMode + 1) % 4; state.recPrefs.gridMode = editor.gridMode; });
  menuToggle('btnHRotate', () => { editor.hGridRotate = !editor.hGridRotate; state.recPrefs.hRotate = editor.hGridRotate; });
  menuToggle('btnDoubleHint', () => { editor.editDoubleHint = !editor.editDoubleHint; state.recPrefs.doubleHint = editor.editDoubleHint; });
  menuToggle('btnReverse', () => { editor.reverseEnabled = !editor.reverseEnabled; state.recPrefs.reverse = editor.reverseEnabled; });
  menuToggle('btnShowReverse', () => { editor.markReverse = !editor.markReverse; state.recPrefs.markReverse = editor.markReverse; });
  menuToggle('btnGhostPlace', () => { editor.ghostPlace = !editor.ghostPlace; state.recPrefs.ghostPlace = editor.ghostPlace; });
  menuToggle('btnGhostShow', () => { editor.ghostShow = (editor.ghostShow + 1) % 2; state.recPrefs.ghostShow = editor.ghostShow; });
  menuToggle('btnGhostFrame', () => { editor.ghostFrame = !editor.ghostFrame; state.recPrefs.ghostFrame = editor.ghostFrame; });
  menuToggle('btnOverlapFrame', () => { editor.overlapFrame = !editor.overlapFrame; state.recPrefs.overlapFrame = editor.overlapFrame; });
  menuToggle('btnRealProcess', () => { editor.realProcess = (editor.realProcess + 1) % 3; state.recPrefs.realProcess = editor.realProcess; });
  $('btnCalib').addEventListener('click', async () => {
    if (!editor.notes.length) { toast('还没有放任何音符'); return; }
    const n = editor.countCalibratable(); if (!n) { toast('没有需要校准的音符'); return; }
    const ok = await confirmDialog('自动校准', `把 ${n} 个落在「离粗线一格」上的音符吸附到粗线？\n\n（长条只挪头部、长度不变；可以撤销）`, '校准', '取消');
    if (ok) { const c = editor.autoCalibrate(); refreshInfo(); toast(`已校准 ${c} 个音符（可撤销）`); }
  });
  $$('.ai-run').forEach((b) => b.addEventListener('click', () => {
    if (editor.playMode) exitPlay();
    openOtherMenu(false); openAiPanel();
    const mode = +b.dataset.mode;
    sendAi(mode === 0 ? '写谱' : mode === 1 ? '修复错位音符' : '增加判定线动画');
  }));

  // 判定线 / 自动移动面板输入
  const bindProp = (id, fn) => {
    const e = $(id);
    const run = () => { const v = parseFloat(e.value); if (Number.isFinite(v)) fn(v); };
    e.addEventListener('change', run);
    e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); run(); e.blur(); } });
  };
  bindProp('editAngle', (v) => editor.setActiveLineProp('rotate', v));
  bindProp('editAlpha', (v) => editor.setActiveLineProp('alpha', v > 100 ? v / 255 : v / 100));
  bindProp('editLX', (v) => editor.setActiveLineProp('moveX', v));
  bindProp('editLY', (v) => editor.setActiveLineProp('moveY', v));
  bindProp('editLineSpeed', (v) => { if (v >= 0 && v <= 100) editor.setActiveLineProp('speed', v); });
  bindProp('editLineScale', (v) => { if (v > 0) editor.setActiveLineProp('scale', v); });
  bindProp('editLayer', (v) => { editor.setLineZOrder(editor.activeLineId, Math.round(v)); refreshLineInputs(); });
  bindProp('noiseX', (v) => editor.setNoiseCornerX(v));
  bindProp('noiseY', (v) => editor.setNoiseCornerY(v));
  $('btnLineText').addEventListener('click', () => {
    const l = editor.activeLine; if (!l || lineKind(l) !== 'Text') return;
    showDialog({ title: '文字内容', input: { label: '文字', value: l.lineText || '', placeholder: '输入文字' }, buttons: ['取消', '确定'] }).then((v) => {
      if (v === null) return; editor.beginTx(); l.lineText = String(v); invalidateLine(l); editor.touch(); editor.endTx(); refreshLineInputs(); editor.invalidate();
    });
  });
  $('btnNoiseKey').addEventListener('click', () => { editor.addNoiseKeyframe(); toast('已在当前时间打关键帧'); });
  $('btnNoiseClose').addEventListener('click', () => { editor.stopNoiseEdit(); });
  $('btnNoiseVisible').addEventListener('click', () => editor.toggleNoiseVisible());
  $('btnNoiseWarning').addEventListener('click', () => editor.toggleNoiseWarning());
  // 文字动画
  $('btnEnterFx').addEventListener('click', () => { const t = $('btnEnterFx').textContent; $('btnEnterFx').textContent = t === '无' ? '渐显' : t === '渐显' ? '打字' : '无'; writeTextFx(); });
  $('btnExitFx').addEventListener('click', () => { const t = $('btnExitFx').textContent; $('btnExitFx').textContent = t === '无' ? '渐隐' : t === '渐隐' ? '打字' : '无'; writeTextFx(); });
  $('editEnterMs').addEventListener('change', writeTextFx); $('editExitMs').addEventListener('change', writeTextFx);
  $('btnApplyAllText').addEventListener('click', () => {
    const l = editor.activeTextLine?.(); if (!l) return;
    const inFx = $('btnEnterFx').textContent === '打字' ? 2 : $('btnEnterFx').textContent === '渐显' ? 1 : 0;
    const outFx = $('btnExitFx').textContent === '打字' ? 2 : $('btnExitFx').textContent === '渐隐' ? 1 : 0;
    const inMs = Math.max(0, Math.round((parseFloat($('editEnterMs').value) || 0.3) * 1000));
    const outMs = Math.max(0, Math.round((parseFloat($('editExitMs').value) || 0.3) * 1000));
    editor.beginTx();
    for (const ln of editor.lines) if (lineKind(ln) === 'Text') { ln.textEnterFx = inFx; ln.textExitFx = outFx; ln.textEnterMs = inMs; ln.textExitMs = outMs; invalidateLine(ln); }
    editor.touch(); editor.endTx();
  });
  // 拖第一层窗口下滑 → 展开文字动画面板
  {
    const lp = $('lineEditPanel'); let sy = 0, down = false, sx = 0;
    lp.addEventListener('pointerdown', (e) => { if (e.target.closest('input,button')) return; down = true; sy = e.clientY; sx = e.clientX; });
    lp.addEventListener('pointerup', (e) => {
      if (!down) return; down = false; const dy = (e.clientY - sy) / (state.fit || 1), dx = Math.abs(e.clientX - sx) / (state.fit || 1);
      if (!editor.activeTextLine?.()) return;
      if (dy > dp(36) && dx < dp(60)) showTextAnim(true); else if (dy < -dp(36) && dx < dp(60)) showTextAnim(false);
    });
  }

  // 左右灰条：点/按住打开侧边抽屉
  $('edgeBarRight').addEventListener('pointerdown', (e) => { if (e.button !== 0 && e.pointerType === 'mouse') return; e.preventDefault(); editor.openLinePanel(); renderSidePanel(); });
  $('edgeBarLeft').addEventListener('pointerdown', (e) => { if (e.button !== 0 && e.pointerType === 'mouse') return; e.preventDefault(); editor.openClipPanel(); renderClipPanel(); });
  // 侧栏页签横滑切换
  {
    const h = $('panelHeader'); let sx = 0, down = false;
    h.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault(); down = true; sx = e.clientX;
      try { h.setPointerCapture(e.pointerId); } catch (_) {}
    });
    const up = (e) => {
      if (!down) return; down = false;
      const dx = (e.clientX - sx) / (state.fit || 1);
      const w = $('linePanel').offsetWidth || dp(214);
      if (Math.abs(dx) >= w * 0.6) switchPanelTab(dx < 0 ? 1 : -1);
    };
    h.addEventListener('pointerup', up); h.addEventListener('pointercancel', () => { down = false; });
  }
  $('panelAddBtn').addEventListener('click', panelAddAction);
  bindPress($('panelAddBtn'), () => { if (editor.panelTab <= 3) { addLayer(); toast('已新建空图层'); } else { panelAddAction(); } });
  // 滚轮
  $('panelList').addEventListener('wheel', (e) => { e.preventDefault(); $('panelList').scrollTop += e.deltaY; }, { passive: false });

  // AI 抽屉
  $('aiScrim').addEventListener('click', closeAiPanel);
  $('btnAiSend').addEventListener('click', () => { const v = $('aiInput').value; $('aiInput').value = ''; sendAi(v); });
  $('aiInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = $('aiInput').value; $('aiInput').value = ''; sendAi(v); } });
  $('btnAiClear').addEventListener('click', async () => {
    if (await confirmDialog('清空聊天记录', '清空全部 AI 聊天记录与本地记忆（memory.md）？', '清空', '取消', true)) { R.aiHistory.length = 0; saveAiChat(R.aiHistory); clearAiMemory(); renderAiMessages(); }
  });
  $('btnAiUndo').addEventListener('click', () => { if (editor.undo()) { refreshInfo(); toast(`已撤销（还可撤销 ${editor.undoDepth()} 步）`); } else toast('没有可撤销的操作'); });
  bindPress($('btnAiUndo'), () => { if (editor.redo()) { refreshInfo(); toast('已重做'); } });

  // 暂停菜单
  $('pauseContinue').addEventListener('click', resumeAfterPause);
  $('pauseRestart').addEventListener('click', restartPlay);
  $('pauseExit').addEventListener('click', () => { hidePauseMenu(); finishAndShowEnding(); });
  // 结算
  $('endingRetry').addEventListener('click', () => {
    closeEnding();
    const wasManual = R.endingWasManual || R.roundManualPlay || editor.manualPlay;
    if (!editor.playMode) enterPlay(wasManual);
    setTimeout(restartPlay, 30);
  });
  $('endingProceed').addEventListener('click', () => {
    closeEnding();
    const rec = state.rec;
    if (rec && rec.fromPlayPage) { exitRecord('play'); }
    else if (editor.playMode) exitPlay();
  });
  // 音符信息
  $$('.ni-chips').forEach((grp) => {
    const group = grp.dataset.group;
    grp.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const v = +b.dataset.v;
      if (group === 'type') {
        const oneCell = Math.round(60000 / (editor.meta.bpm || 120) / Math.max(1, editor.meta.hLines || 4));
        editor.applyNoteInfo((n) => {
          if (n.type === v) return n;
          if (v === 2) return { ...n, type: 2, endMs: n.endMs > n.startMs ? Math.max(n.endMs, n.startMs + oneCell) : n.startMs + oneCell * 2, pass: 4 };
          return { ...n, type: v, pass: passOfType(v), endMs: n.startMs };
        });
        refreshInfo();
      } else if (group === 'above') { editor.applyNoteInfo((n) => ({ ...n, above: v === 1 })); }
      else if (group === 'fake') { editor.applyNoteInfo((n) => ({ ...n, fake: v === 1 })); }
      else if (group === 'delta') { R.noteInfoDelta = v === 1; }
      const sel = editor.selectedNotes(); if (sel.length) populateNoteInfo(sel); else closeNoteInfoPanel();
    });
  });
  $('niSound').addEventListener('click', () => {
    R.noteInfoSound = R.noteInfoSound === '' ? 'tap.mp3' : R.noteInfoSound === 'tap.mp3' ? 'drag.mp3' : R.noteInfoSound === 'drag.mp3' ? 'flick.mp3' : '';
    $('niSound').textContent = R.noteInfoSound === '' ? '默认音效' : R.noteInfoSound;
    editor.applyNoteInfo((n) => ({ ...n, hitsound: R.noteInfoSound }));
    refreshInfo();
  });
  $('niApply').addEventListener('click', applyNoteInfoPanel);
  $('niDelete').addEventListener('click', () => { const n = editor.deleteSelectionByPanel(); closeNoteInfoPanel(); if (n > 0) toast(`删除 ${n} 个音符`); refreshInfo(); });
  $('niMirror').addEventListener('click', () => { const n = editor.mirrorSelection(); if (n > 0) toast(`镜像 ${n} 个音符`); else toast('位置没变'); const sel = editor.selectedNotes(); if (sel.length) populateNoteInfo(sel); });
  $('niClose').addEventListener('click', closeNoteInfoPanel);

  // ================================================================ 外接键盘快捷操作（对齐 Android quickOp 三态 + KeyboardFocusOverlay 焦点导航）
  let slashHeld = false, slashUsed = false, quickWinKey = '';
  function kbTyping() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); }
  /** 当前键盘焦点作用域：判定线 / 剪贴板面板 > 「其他」菜单 > 音符信息面板 > AI 抽屉 > 玩家列表 */
  function navScope() {
    if (state.view !== 'record' || !state.rec) return { scope: '', root: null };
    if (editor.panelOpen) return { scope: 'line', root: $('linePanel') };
    if (editor.clipOpen) return { scope: 'clip', root: $('clipPanel') };
    if (R.menuOpen) return { scope: 'menu', root: $('menuPanel') };
    if (!$('noteInfoPanel').classList.contains('hidden')) return { scope: 'note', root: $('noteInfoPanel') };
    if (R.aiOpen) return { scope: 'ai', root: $('aiPanel') };
    if (winIsOpen('player')) return { scope: 'player', root: $('playerWindow') };
    return { scope: '', root: null };
  }
  function winIsOpen(kind) {
    if (kind === 'clip') return editor.clipOpen;
    if (kind === 'line') return editor.panelOpen;
    if (kind === 'other') return R.menuOpen;
    if (kind === 'player') { const pw = $('playerWindow'); return !!(pw && !pw.classList.contains('hidden')); }
    return false;
  }
  function openWin(kind) {
    if (kind === 'clip') { if (!editor.clipOpen) editor.openClipPanel(); return true; }
    if (kind === 'line') { if (!editor.panelOpen) { editor.openLinePanel(); renderSidePanel(); } return true; }
    if (kind === 'other') { if (!R.menuOpen) toggleOtherMenu(); return true; }
    if (kind === 'player') { if (api.togglePlayerWindow) { api.togglePlayerWindow(true); R.playerOpen = true; return true; } return false; }
    return false;
  }
  function closeWin(kind) {
    if (kind === 'clip') { if (editor.clipOpen) editor.closeClipPanel(); return; }
    if (kind === 'line') { if (editor.panelOpen) editor.closeLinePanel(true); return; }
    if (kind === 'other') { if (R.menuOpen) closeOtherMenu(); return; }
    if (kind === 'player') { api.togglePlayerWindow?.(false); R.playerOpen = false; }
  }
  function toggleWin(kind) { if (winIsOpen(kind)) closeWin(kind); else openWin(kind); }
  function winKindOf(e) {
    if (e.code === 'Tab') return 'player';
    if (e.code === 'ShiftLeft') return 'clip';
    if (e.code === 'AltLeft') return 'line';
    if (e.code === 'AltRight') return 'other';
    return '';
  }
  function kbLayeredBack() {
    nav.clear();
    if (R.menuOpen) { closeOtherMenu(); return true; }
    if (winIsOpen('player')) { api.togglePlayerWindow?.(false); R.playerOpen = false; return true; }
    if (R.aiOpen) { closeAiPanel(); return true; }
    if (editor.panelOpen) { editor.closeLinePanel(true); return true; }
    if (editor.clipOpen) { editor.closeClipPanel(); return true; }
    if (editor.noiseCreatePending || editor.noiseEditActive) { editor.stopNoiseEdit(); return true; }
    if (editor.lineEditActive) { editor.closeLineEdit(); return true; }
    if (!$('noteInfoPanel').classList.contains('hidden')) { closeNoteInfoPanel(); return true; }
    if (R.pauseOpen) { hidePauseMenu(); return true; }
    return false;
  }
  window.addEventListener('keydown', (e) => {
    if (state.view !== 'record' || !state.rec) return;
    const mode = state.recPrefs.quickOp | 0;
    if (!mode) return;
    if (kbTyping()) { if (e.key === 'Escape') { try { document.activeElement.blur(); } catch (_) {} } return; }
    const k = e.key;
    if (R.endingOpen) {
      if (k === 'Escape') { e.preventDefault(); closeEnding(); const wasManual = R.endingWasManual || editor.manualPlay; if (!editor.playMode) enterPlay(wasManual); setTimeout(restartPlay, 30); }
      else if (k === 'Enter') { e.preventDefault(); closeEnding(); const rec = state.rec; if (rec && rec.fromPlayPage) exitRecord('play'); else if (editor.playMode) exitPlay(); }
      return;
    }
    if (k === 'Escape') { if (kbLayeredBack()) e.preventDefault(); return; }

    // ---- 统一键盘焦点框（白色直角虚线框）：作用域内方向键移动 / 回车点击 / "/" 长按 / "," "." 左右滑 ----
    const sc = navScope();
    nav.setScope(sc.root, sc.scope);
    if (sc.scope) {
      const dir = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : k === 'ArrowLeft' ? -2 : k === 'ArrowRight' ? 2 : 0;
      if (dir) { e.preventDefault(); nav.move(dir); return; }
      if (k === 'Enter') {
        e.preventDefault();
        if (!e.repeat) { const cur = nav.current(); if (cur && (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA')) cur.blur(); else nav.act('click'); }
        return;
      }
      if (k === '/') { e.preventDefault(); if (!e.repeat) { slashHeld = true; slashUsed = false; } return; }
      if (k === ',' || k === '<') { e.preventDefault(); if (!e.repeat) { if (slashHeld) slashUsed = true; nav.act(slashHeld ? 'swipeLeft2' : 'swipeLeft'); } return; }
      if (k === '.' || k === '>') { e.preventDefault(); if (!e.repeat) { if (slashHeld) slashUsed = true; nav.act(slashHeld ? 'swipeRight2' : 'swipeRight'); } return; }
    }

    // ---- 窗口键：Tab 玩家列表 / 左 Shift 剪贴板 / 左 Alt 判定线面板 / 右 Alt 其他菜单（模式 2 按住开、松开关）----
    const wk = winKindOf(e);
    if (wk) {
      if (e.code !== 'ShiftLeft') e.preventDefault();
      if (!e.repeat) {
        if (mode === 2) { if (quickWinKey !== wk) { quickWinKey = wk; openWin(wk); } }
        else toggleWin(wk);
      }
      return;
    }

    if (k === ' ') { e.preventDefault(); if (!e.repeat) $('btnPause').click(); return; }
    if (k === 'w' || k === 'W') { e.preventDefault(); setScale(editor.timelineScale + 0.1, true); return; }
    if (k === 's' || k === 'S') { e.preventDefault(); setScale(editor.timelineScale - 0.1, true); return; }
    if (k === 'q' || k === 'Q') { e.preventDefault(); const d = editor.durationMs(); const cur = editor.editSeekTargetMs ?? editor.getNow(); editor.seekTo(clamp(Math.round(cur + editor.cellMs()), 0, d > 0 ? d - 1 : 600000)); return; }
    if (k === 'a' || k === 'A' || k === 'e' || k === 'E') { e.preventDefault(); const d = editor.durationMs(); const cur = editor.editSeekTargetMs ?? editor.getNow(); editor.seekTo(clamp(Math.round(cur - editor.cellMs()), 0, d > 0 ? d - 1 : 600000)); return; }
    if (!sc.scope && (k === 'ArrowUp')) { e.preventDefault(); setScale(editor.timelineScale + 0.1, true); return; }
    if (!sc.scope && (k === 'ArrowDown')) { e.preventDefault(); setScale(editor.timelineScale - 0.1, true); return; }
    if (!sc.scope && k === 'ArrowLeft') { e.preventDefault(); const d = editor.durationMs(); editor.seekTo(clamp(Math.round(editor.getNow() - 1000), 0, d > 0 ? d - 1 : 600000)); return; }
    if (!sc.scope && k === 'ArrowRight') { e.preventDefault(); const d = editor.durationMs(); editor.seekTo(clamp(Math.round(editor.getNow() + 1000), 0, d > 0 ? d - 1 : 600000)); return; }
    if (e.code === 'ShiftRight') { e.preventDefault(); if (!e.repeat) $('btnRestart').click(); return; }
    if (k === '1' || k === '2' || k === '3' || k === '4') { e.preventDefault(); if (!e.repeat) $('btnPass' + k).click(); return; }
    if (k === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) $('btnPlayManual').click(); return; }
    if (e.ctrlKey && !e.repeat && (k === 'c' || k === 'C')) { e.preventDefault(); editor.copySelection(false); refreshInfo(); return; }
    if (e.ctrlKey && !e.repeat && (k === 'x' || k === 'X')) { e.preventDefault(); editor.copySelection(true); refreshInfo(); return; }
    if (e.ctrlKey && !e.repeat && (k === 'v' || k === 'V')) { e.preventDefault(); editor.pasteClipboard(); refreshInfo(); return; }
    if (e.ctrlKey && !e.repeat && (k === 'z' || k === 'Z')) { e.preventDefault(); $('btnUndo').click(); return; }
    if (k === 'z' || k === 'Z') { e.preventDefault(); $('btnUndo').click(); return; }
    if (k === 'y' || k === 'Y') { e.preventDefault(); $('btnRedo').click(); return; }
  });
  window.addEventListener('keyup', (e) => {
    if (state.view !== 'record' || !state.rec) return;
    const mode = state.recPrefs.quickOp | 0;
    if (!mode) return;
    if (e.key === '/') {
      const held = slashHeld; slashHeld = false;
      if (held && !slashUsed && nav.root) nav.act('long');
      slashUsed = false; return;
    }
    const wk = winKindOf(e);
    if (wk && mode === 2 && quickWinKey === wk) { quickWinKey = ''; closeWin(wk); }
  });

  // 刷新率估算（用于菜单帧率框）
  (function fpsLoop() {
    let last = performance.now(), frames = 0;
    const step = (t) => { frames++; if (t - last >= 1000) { R.fpsEstimate = Math.round(frames * 1000 / (t - last)); frames = 0; last = t; } requestAnimationFrame(step); };
    requestAnimationFrame(step);
  })();

  // ================================================================ 联机「你写我打」：热更新谱面 / 开始 / 停止 / 暂停
  function applyCoopChart(env, src = '') {
    if (!env || !env.d) return;
    if (src && Coop.myCid && src === Coop.myCid) return; // 自己发的谱面不重复覆盖
    editor.loadProject({ ...editor.meta, ...(env.m || {}) }, env.d, R.recAssets || {});
    refreshInfo(); refreshLineInputs(); renderSidePanel(); renderClipPanel(); updateBars(); refreshMenuButtons();
    $('btnPause').textContent = editor.playMode ? '暂停' : '继续';
  }
  function coopStart(delay = 0) {
    const run = () => {
      if (!Coop.isInRoom()) return;
      closeOtherMenu(); closeAiPanel(); closeNoteInfoPanel();
      const me = Coop.me();
      const manual = !!(me && me.color === 2); // 绿方 = 打方（自己打）；蓝方 = 写方看谱面流动（Autoplay）
      if (R.endingOpen) closeEnding();
      if (editor.playMode) exitPlay();
      // 音频还在解码（刚打开项目/刚收到房间音频）时等一会儿再开始
      if ((!audio.buffer || !(audio.durationMs > 0)) && (R.coopWaitAudio || 0) < 20) {
        R.coopWaitAudio = (R.coopWaitAudio || 0) + 1;
        R.coopStartTimer = setTimeout(run, 150);
        return;
      }
      R.coopWaitAudio = 0;
      enterPlay(manual);
    };
    if (R.coopStartTimer) clearTimeout(R.coopStartTimer);
    R.coopWaitAudio = 0;
    const ms = Math.max(0, Math.round((+delay || 0) * 1000));
    if (ms <= 0) run(); else R.coopStartTimer = setTimeout(run, ms);
  }
  function coopStop() {
    if (R.coopStartTimer) { clearTimeout(R.coopStartTimer); R.coopStartTimer = null; }
    if (R.endingOpen) closeEnding();
    if (editor.playMode) exitPlay();
  }
  function coopPause() { if (editor.playMode && !R.pauseOpen) showPauseMenu(); }
  function coopResume() { if (editor.playMode && R.pauseOpen) resumeAfterPause(); }

  return {
    callbacks, openRecord, aiSendHome, aiSend: sendAi, exportPez, sendAi, enterPlay, exitPlay, saveDraft, refreshInfo,
    focusNav: nav, navScope,
    panelOps: { mergeLayer, repositionLayer, reorderEntry, layerOrderList },
    applyCoopChart, coopStart, coopStop, coopPause, coopResume,
  };
}
