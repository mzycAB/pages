// FRPHI 网页端 — 编辑 / 录制 / 打歌核心（Canvas 2D 渲染 + 鼠标模拟触屏手势 + Web Audio 时钟）
import {
  $, el, clamp, lerp, fmt2, fmtNum, trimNum, intColor, rgba, deepClone, toast, fmtHms, DP, STAGE_W, STAGE_H,
} from './util.js';
import {
  NOTE_W_RATIO, CHART_ASPECT, PERFECT_MS, AUTO_HIT_WINDOW_MS, MANUAL_LEAD_MS,
  X_DIFF_MAX_RATIO, makeLine, makeNote, makeNoiseArea, lineKind, lineLabel, nextLineName, invalidateLine, lineCache,
  speedTrackOf, speedAt, poseOf, alphaAt, scaleAt, colorAt, textAt, textFxState, lineFrameOf,
  basePxPerMs, noteWidthPx, chartWidthPx, noteXFactor, ctrlSizeOf, ctrlAlphaOf, noteLocalY,
  noteDistPx, noteDistRpe, timeForDistPx, ctrlPosOf, ctrlYOf, HOLD_EASE,
  noiseAlive, noiseActive, noiseIntensity, noiseSample, noiseSampleContains, noiseJammedAt, noiseRectAt, parseNoiseAuto, BpmMap, beatsAt, ease, NoiseTimeIndex,
} from './chart.js';
import { GlFx } from './glfx.js';

const W = STAGE_W, H = STAGE_H;
const dp = (v) => v * DP;
const HIT_FX_COLS = 8, HIT_FX_ROWS = 7, HIT_FX_DUR = 230, HIT_FX_SCALE = 0.9;
const UNDO_SNAPSHOT_REFS = 1500000;

export function passType(p) { return p === 1 ? 1 : p === 2 ? 4 : p === 3 ? 3 : 2; }

export class Editor {
  constructor(canvas, audio, cb = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    this.audio = audio;
    this.cb = cb;

    this.meta = { name: '未命名', composer: '', charter: '', level: '', bpm: 120, speed: 1, linePosPct: 60, delayMs: 0, hLines: 4, vLines: 8, bpmOffsetMs: 0, bpmSegments: [], tabId: '' };
    this.lines = [];
    this.notes = [];
    this.activeLineId = 0;
    this.nextLineId = 1;
    this.selected = new Set();
    this.selectedLines = new Set();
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
    this.noiseViewZoom = 1; this.noiseViewPanX = 0; this.noiseViewPanY = 0;
    this.noiseCreatePending = false; this.noiseCreateDrag = null;
    this.noiseJams = new Set(); this.jamShakeUntil = 0;
    this._noiseDrag = null;
    this._noiseIndex = new NoiseTimeIndex();
    this.videoEls = new Map(); this.videoUrls = new Map();
    this.effects = [];
    this._glfx = null;
    this.resPack = null;
    this._activePid = null;
    this._pinch = null;
    this._fxSnap = null;
    this.quickOpMode = 0;
    // 拖音符/框选贴上下遮罩时的自动滚动（autoEdgeScroll）
    this.edgeScrollSpeed = 0;
    this._edgeLastT = 0;
    this._edgeSweepAt = 0;

    this.lineEditActive = false;
    this.selectedKfTime = -1;
    this.kfEditTime = -1;
    this.lineEditHand = 0;
    this.lineEditStartRot = 0; this.lineEditStartAng = 0; this.lineEditStartScale = 1; this.lineEditStartDist = 1;

    this.panelOpen = false;
    this.clipOpen = false;
    this.panelTab = 0;
    this.panelExpandedLayers = new Set();
    this.panelScroll = 0;

    this.noiseAreas = [];
    this.videos = [];
    this.extraEffects = '';
    this.declaredLayers = new Set();
    this.clipEntries = [];
    this.clipSeq = 0;

    // 手势状态（鼠标左键 = 一根手指）
    this.finger = null;
    this.fingers = new Map();
    this.boxActive = false; this.boxStartedAt = 0; this.boxX0 = 0; this.boxY0 = 0; this.boxX1 = 0; this.boxY1 = 0;
    this.selectingBox = false;
    this.lastBoxSweepAt = 0;

    // 时钟
    this.editSeekTargetMs = null;
    this.seekPreviewMs = null;
    this.scrubBaseMs = 0;
    this.scrubAcc = 0;
    this.previewMsCb = null;

    // 撤销
    this.undoStack = [];
    this.redoStack = [];
    this.tx = null;
    this._restoring = false;

    // 索引缓存
    this._idxDirty = true;
    this._idxMap = new Map();
    this._ovDirty = true;
    this._ov = [];

    // 打歌状态
    this.judged = new Set();
    this.sndScheduled = new Set();
    this.hitFx = [];
    this.holdFx = [];
    this.manualHold = new Set();
    this.combo = 0; this.maxCombo = 0; this.hitCount = 0; this.goodCount = 0; this.missCount = 0;
    this.playTotalNotes = 0; this.manualStartMs = 0; this.lastJudgeNow = 0;
    this.hudTitle = ''; this.hudLevel = '';
    this.lastPauseTapReal = 0;
    this._playEnded = false;

    // 资源
    this.assets = {};
    this.sheets = {};
    this.bgImage = null; this.bgBlur = null;
    this.tintCache = new Map();
    this.textureUrls = new Map();
    this.lineTexImages = new Map();
    this._lastMetaRefresh = 0;
    this._hitLead = 0.012;
    this._frames = 0; this._fps = 60; this._fpsT = performance.now();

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
    const names = ['click', 'click_mh', 'hold', 'hold_mh', 'flick', 'flick_mh', 'drag', 'drag_mh', 'hit_fx'];
    await Promise.all(names.map((n) => new Promise((res) => {
      const im = new Image();
      im.onload = () => { this.assets[n] = im; res(); };
      im.onerror = () => { this.assets[n] = null; res(); };
      im.src = `assets/notes/${n}.png`;
    })));
    this.hitFxCols = 8; this.hitFxRows = 7; this.hitFxDuration = 230; this.hitFxScale = 0.9;
    if (this.resPack) await this._applyResPackAssets(this.resPack);
    this._rebuildMhScale();
    const base = this.assets.hit_fx;
    if (base) {
      this.sheets.hitFx = base;
      this.sheets.hitFxPerfect = this._tintSheet(base, '#FFEC9F');
      this.sheets.hitFxGood = this._tintSheet(base, '#B4E1FF');
    }
    this._needFrame = true;
    this._kick();
  }
  _rebuildMhScale() {
    this.mhScale = {
      1: this.assets.click && this.assets.click_mh ? clamp(this.assets.click_mh.naturalWidth / this.assets.click.naturalWidth, 1, 2) : 1,
      2: this.assets.hold && this.assets.hold_mh ? clamp(this.assets.hold_mh.naturalWidth / this.assets.hold.naturalWidth, 1, 2) : 1,
      3: this.assets.flick && this.assets.flick_mh ? clamp(this.assets.flick_mh.naturalWidth / this.assets.flick.naturalWidth, 1, 2) : 1,
      4: this.assets.drag && this.assets.drag_mh ? clamp(this.assets.drag_mh.naturalWidth / this.assets.drag.naturalWidth, 1, 2) : 1,
    };
  }
  _loadImageBlob(blob) {
    return new Promise((res) => {
      const url = URL.createObjectURL(blob); const im = new Image();
      im.onload = () => { res(im); setTimeout(() => URL.revokeObjectURL(url), 5000); };
      im.onerror = () => { res(null); URL.revokeObjectURL(url); };
      im.src = url;
    });
  }
  /** 资源包：{ images:{click:Blob,...}, hitFxCols, hitFxRows, hitFxDurationMs, hitFxScale, sounds:{click:Blob,...}, name } */
  async _applyResPackAssets(rp) {
    const names = ['click', 'click_mh', 'hold', 'hold_mh', 'flick', 'flick_mh', 'drag', 'drag_mh', 'hit_fx'];
    for (const n of names) {
      const b = rp.images && rp.images[n];
      if (b) { const im = await this._loadImageBlob(b); if (im) this.assets[n] = im; }
    }
    this.hitFxCols = clamp(rp.hitFxCols || 8, 1, 64);
    this.hitFxRows = clamp(rp.hitFxRows || 7, 1, 64);
    this.hitFxDuration = clamp(rp.hitFxDurationMs || 230, 30, 5000);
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
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
      return c;
    } catch (_) { return img; }
  }
  getTintedSprite(img, color) {
    const key = color;
    if (!img || color < 0) return img;
    const cacheKey = (img === this.assets.click ? 'click' : img === this.assets.click_mh ? 'click_mh' : img === this.assets.hold ? 'hold' : img === this.assets.hold_mh ? 'hold_mh' : img === this.assets.flick ? 'flick' : img === this.assets.flick_mh ? 'flick_mh' : img === this.assets.drag ? 'drag' : 'drag_mh') + '_' + key;
    let c = this.tintCache.get(cacheKey);
    if (c) return c;
    try {
      c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      x.globalCompositeOperation = 'multiply'; x.fillStyle = '#' + (color >>> 0).toString(16).padStart(6, '0').slice(-6); x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(img, 0, 0);
      if (this.tintCache.size > 64) this.tintCache.clear();
      this.tintCache.set(cacheKey, c);
      return c;
    } catch (_) { return img; }
  }
  setBackgroundImage(blob) {
    if (!blob) { this.bgImage = null; this.bgBlur = null; this._needFrame = true; return; }
    const url = URL.createObjectURL(blob);
    const im = new Image();
    im.onload = () => {
      this.bgImage = im;
      // 预生成模糊背景（Phira 风格打歌背景）
      try {
        const c = document.createElement('canvas'); c.width = 320; c.height = 180;
        const x = c.getContext('2d'); x.filter = 'blur(12px)';
        const s = Math.max(320 / im.naturalWidth, 180 / im.naturalHeight);
        const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
        x.drawImage(im, (320 - dw) / 2, (180 - dh) / 2, dw, dh);
        this.bgBlur = c;
      } catch (_) { this.bgBlur = null; }
      this._needFrame = true;
      this._kick();
    };
    im.src = url;
  }
  setLineTexture(line, blob) {
    if (!blob) return;
    const key = line.texture || ('tex_' + line.id);
    line.texture = key;
    let url = this.textureUrls.get(key);
    if (!url) { url = URL.createObjectURL(blob); this.textureUrls.set(key, url); }
    this._loadLineTex(key, url);
    line._texBlob = blob;
    invalidateLine(line);
  }
  _loadLineTex(key, url) {
    if (this.lineTexImages.has(key)) return;
    const im = new Image();
    im.onload = () => { this.lineTexImages.set(key, im); this._needFrame = true; this._kick(); };
    im.src = url;
  }
  registerAssetTexture(name, blob) {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    this.textureUrls.set(name, url);
    this.assets['tex:' + name] = blob;
    this._loadLineTex(name, url);
  }

  // ================================================================ 响应式 Canvas
  resize(fit = 1, dpr = window.devicePixelRatio || 1) {
    const eff = clamp(fit * dpr, 0.5, 3);
    const bw = Math.max(320, Math.round(W * eff)), bh = Math.max(180, Math.round(H * eff));
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw; this.canvas.height = bh;
    }
    this._backingScale = bw / W;
    this._needFrame = true;
    this._kick();
  }
  invalidate() { this._needFrame = true; this._kick(); }

  // ================================================================ 工程装载
  loadProject(meta, draft, assets = {}) {
    this.meta = { ...this.meta, ...meta };
    this.hudTitle = this.meta.name; this.hudLevel = this.meta.level;
    this.lines = []; this.notes = []; this.nextLineId = 1; this.activeLineId = 0;
    this.selected.clear(); this.selectedLines.clear(); this.clipEntries = []; this.declaredLayers.clear();
    this.noiseAreas = []; this.videos = []; this.extraEffects = ''; this.effects = [];
    this.undoStack = []; this.redoStack = []; this.tx = null;
    this.lineEditActive = false; this.noiseEditActive = false; this.noiseEditIndex = -1; this.noiseCreatePending = false; this.noiseCreateDrag = null; this._noiseDrag = null;
    this.selectedKfTime = -1; this.kfEditTime = -1;
    this.pass = 1; this.playMode = false; this.manualPlay = false; this.editMode = true;
    this.timelineScale = 0.1; this.gridMode = 0; this.editSeekTargetMs = null; this.seekPreviewMs = null;
    this._idxDirty = true; this._ovDirty = true;
    this.noiseJams.clear(); this.jamShakeUntil = 0; this.fingers.clear(); this.finger = null;
    if (draft && draft.lines && draft.lines.length) {
      this.lines = draft.lines.map((l) => { const nl = makeLine(l.id, l); nl.fatherId = l.fatherId ?? -1; invalidateLine(nl); return nl; });
      this.notes = (draft.notes || []).map((n) => makeNote(n.type, n.startMs, n.endMs, n.posX, n.pass, n.lineId, n.above, n));
      this.nextLineId = Math.max(...this.lines.map((l) => l.id)) + 1;
      this.activeLineId = this.lines[0].id;
      this.clipEntries = draft.clipEntries || [];
      const bpm = +this.meta.bpm || 120;
      const segs = (this.meta.bpmSegments && this.meta.bpmSegments.length) ? this.meta.bpmSegments : [{ startMs: 0, bpm }];
      const bpmMap = new BpmMap(segs.map((sg) => ({ startBeat: beatsAt(sg.startMs, segs), bpm: sg.bpm })));
      this.noiseAreas = (draft.noiseAreas || []).map((a) => {
        if (!a) return null;
        if (a.raw && a.left === undefined) return parseNoiseAuto(a.raw, bpmMap, +this.meta.bpmOffsetMs || 0);
        return makeNoiseArea(a);
      }).filter(Boolean);
      this.videos = (draft.videos || []).map((v) => ({ fileName: v.fileName || String(v.path || '').replace(/\\/g, '/').split('/').pop() || '', path: v.path || v.fileName || '', startMs: +(v.startMs ?? 0) || 0, scaleMode: +(v.scaleMode ?? 0) || 0, alpha: clamp(+(v.alpha ?? 1), 0, 1), dim: clamp(+(v.dim ?? 0), 0, 1) })).filter((v) => v.fileName);
      this.extraEffects = draft.extraEffects || '';
      this.declaredLayers = new Set(draft.declaredLayers || []);
      this._metaSnap = draft.metaSnap || null;
    }
    if (!this.lines.length) {
      const l = makeLine(0, { posPct: clamp(Math.round(this.meta.linePosPct ?? 60), 0, 100), speed: clamp(+this.meta.speed || 1, 0, 100), name: 'line' });
      this.lines.push(l); this.activeLineId = l.id; this.nextLineId = 1;
    }
    // 重新解析图片线贴图
    for (const l of this.lines) {
      if (lineKind(l) === 'Image' && l.texture) {
        const blob = assets[l.texture] || this.assets['tex:' + l.texture];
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
    for (const [, item] of this.videoEls) { try { item.el.pause(); item.el.remove(); } catch (_) {} }
    this.videoEls.clear();
    for (const u of this.videoUrls.values()) { try { URL.revokeObjectURL(u); } catch (_) {} }
    this.videoUrls.clear();
    for (const v of this.videos) {
      const fn = v.fileName; if (!fn) continue;
      const blob = assets[fn] || (v.path && assets[v.path]) || this.assets['tex:' + fn] || this.assets['tex:' + v.path];
      if (!blob || typeof document === 'undefined') continue;
      try {
        const url = URL.createObjectURL(blob); const el = document.createElement('video');
        el.muted = true; el.playsInline = true; el.preload = 'auto'; el.src = url; el.loop = false;
        el.style.display = 'none'; document.body.appendChild(el);
        this._bindVideoEl(el);
        this.videoEls.set(fn, { el, url });
        this.videoUrls.set(fn, url);
      } catch (_) {}
    }
  }
  /** 视频帧就绪 / seek 完成 → 请求重绘（编辑页暂停时取帧播放） */
  _bindVideoEl(el) {
    const repaint = () => { this._needFrame = true; try { this._kick(); } catch (_) {} };
    try {
      el.addEventListener('loadeddata', repaint);
      el.addEventListener('seeked', repaint);
      el.addEventListener('canplay', repaint);
    } catch (_) {}
  }
  /** 视频素材还没就绪时补挂（例如导入时 assets 异步） */
  attachVideoAsset(fileName, blob) {
    if (!fileName || !blob) return;
    const fn = String(fileName).replace(/\\/g, '/').split('/').pop();
    const old = this.videoEls.get(fn);
    if (old) { try { old.el.pause(); old.el.remove(); URL.revokeObjectURL(old.url); } catch (_) {} }
    try {
      const url = URL.createObjectURL(blob); const el = document.createElement('video');
      el.muted = true; el.playsInline = true; el.preload = 'auto'; el.src = url; el.style.display = 'none';
      document.body.appendChild(el);
      this._bindVideoEl(el);
      this.videoEls.set(fn, { el, url }); this.videoUrls.set(fn, url);
    } catch (_) {}
  }
  _pauseVideos() { for (const [, item] of this.videoEls) { try { if (!item.el.paused) item.el.pause(); } catch (_) {} } }
  _drawVideos(ctx, now, play) {
    if (!this.videos.length || !this.videoEls.size) return;
    const playingNow = !!(play && this.audio.playing);
    for (const v of this.videos) {
      const item = this.videoEls.get(v.fileName); if (!item) continue;
      const el = item.el; const startMs = Math.max(0, +(v.startMs || 0));
      if (now < startMs) {
        if (!el.paused) { try { el.pause(); } catch (_) {} }
        if (el.currentTime) { try { el.currentTime = 0; } catch (_) {} }
        continue;
      }
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : Infinity;
      const desired = Math.min((now - startMs) / 1000, dur);
      const cur = el.currentTime || 0;
      const drift = desired - cur;
      if (playingNow) {
        // 播放：跟音频时钟对齐 —— 小偏差用 playbackRate 追（不打断解码），大偏差才硬 seek
        if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
        if (Math.abs(drift) > 0.45) { try { el.currentTime = desired; } catch (_) {} try { el.playbackRate = 1; } catch (_) {} }
        else {
          const rate = clamp(1 + drift * 1.2, 0.85, 1.15);
          if (Math.abs(rate - (el.playbackRate || 1)) > 0.005) { try { el.playbackRate = rate; } catch (_) {} }
        }
      } else {
        // 编辑/暂停：视频静帧 = 当前谱面时间对应帧（对齐 Android VideoFrameLoader 按需取帧）
        if (!el.paused) { try { el.pause(); } catch (_) {} }
        if (Math.abs(drift) > 0.03) { try { el.currentTime = desired; } catch (_) {} }
        if (Math.abs((el.playbackRate || 1) - 1) > 0.001) { try { el.playbackRate = 1; } catch (_) {} }
      }
      const vw = el.videoWidth || 0, vh = el.videoHeight || 0;
      if (!vw || !vh || el.readyState < 2) continue;
      const mode = +(v.scaleMode ?? 0);
      let dw, dh, dx, dy;
      if (mode === 2) { dw = W; dh = H; dx = 0; dy = 0; }
      else if (mode === 1) { const sc = Math.min(W / vw, H / vh); dw = vw * sc; dh = vh * sc; dx = (W - dw) / 2; dy = (H - dh) / 2; }
      else { const sc = Math.max(W / vw, H / vh); dw = vw * sc; dh = vh * sc; dx = (W - dw) / 2; dy = (H - dh) / 2; }
      const alpha = clamp(+(v.alpha ?? 1), 0, 1);
      ctx.save(); ctx.globalAlpha = alpha;
      try { ctx.drawImage(el, dx, dy, dw, dh); } catch (_) {}
      ctx.restore();
      const dim = clamp(+(v.dim ?? 0), 0, 1);
      if (dim > 0) { ctx.save(); ctx.globalAlpha = dim; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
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
      const segs = (this.meta.bpmSegments && this.meta.bpmSegments.length) ? this.meta.bpmSegments : [{ startMs: 0, bpm }];
      const toMs = (node) => {
        let beats = 0;
        if (typeof node === 'number') beats = node;
        else if (Array.isArray(node) && node.length >= 3) beats = (+node[0] || 0) + (+node[1] || 0) / (+node[2] || 1);
        else if (Array.isArray(node) && node.length) beats = +node[0] || 0;
        return Math.max(0, Math.round(beatsAt(0, segs) + 0)); // placeholder replaced below
      };
      const beatsToMs = (beats) => {
        const list = segs.length ? segs : [{ startMs: 0, bpm }];
        if (beats <= 0) return 0;
        let cur = list[0];
        for (const s of list) { if (s.startMs <= 0) continue; const sb = beatsAt(s.startMs, list); if (beats >= sb) cur = s; else break; }
        const base = beatsAt(cur.startMs, list);
        return Math.round(cur.startMs + (beats - base) * 60000 / cur.bpm);
      };
      const timeMs = (node) => {
        let beats = 0;
        if (typeof node === 'number') beats = node;
        else if (Array.isArray(node) && node.length >= 3) beats = (+node[0] || 0) + (+node[1] || 0) / (+node[2] || 1);
        else if (Array.isArray(node) && node.length) beats = +node[0] || 0;
        return beatsToMs(beats);
      };
      for (const o of arr) {
        if (!o || typeof o !== 'object') continue;
        const shader = String(o.shader || '').trim(); if (!shader) continue;
        const startMs = timeMs(o.start), endMs = timeMs(o.end);
        if (endMs <= startMs) continue;
        const vars = {};
        const valOf = (x) => (Array.isArray(x) ? x.map(Number) : +x);
        if (o.vars && typeof o.vars === 'object') for (const [k, v] of Object.entries(o.vars)) {
          if (typeof v === 'number') vars[k] = { v };
          else if (Array.isArray(v) && v.length && typeof v[0] === 'number') vars[k] = { v: v.map(Number) }; // 向量常量（如 vignette 的 color:[r,g,b,a]）
          else if (Array.isArray(v) && v.length) vars[k] = { keys: v.map((kv) => ({ t: timeMs(kv.start), v: valOf(kv.end ?? kv.start ?? 0) })).sort((a, b) => a.t - b.t) };
        }
        this.effects.push({ shader, startMs, endMs, vars, global: !!o.global });
      }
    } catch (_) { this.effects = []; }
  }
  _fxVal(fx, name, now, def) {
    const it = fx.vars && fx.vars[name]; if (!it) return def;
    if (it.v !== undefined) return it.v;
    const ks = it.keys || []; if (!ks.length) return def;
    if (now <= ks[0].t) return ks[0].v;
    if (now >= ks[ks.length - 1].t) return ks[ks.length - 1].v;
    let lo = 0; for (let i = 0; i < ks.length; i++) { if (ks[i].t <= now) lo = i; else break; }
    const a = ks[lo], b = ks[Math.min(lo + 1, ks.length - 1)];
    const p = clamp((now - a.t) / Math.max(1, b.t - a.t), 0, 1);
    if (Array.isArray(a.v) || Array.isArray(b.v)) {
      const A = Array.isArray(a.v) ? a.v : [], B = Array.isArray(b.v) ? b.v : []; const n = Math.max(A.length, B.length);
      return Array.from({ length: n }, (_, i) => { const x = A[i] ?? B[i] ?? 0, y = B[i] ?? A[i] ?? 0; return x + (y - x) * p; });
    }
    return a.v + (b.v - a.v) * p;
  }
  _fxVar(fx, name, now, def) { const v = this._fxVal(fx, name, now, def); return typeof v === 'number' && Number.isFinite(v) ? v : def; }
  _fxVec(fx, name, now, def) { const v = this._fxVal(fx, name, now, def); return Array.isArray(v) ? v : def; }
  _applyEffects(ctx, now, s) {
    const active = this.effects.filter((fx) => now >= fx.startMs && now < fx.endMs);
    if (!active.length) return;
    const cw = this.canvas.width, ch = this.canvas.height;
    // ---- WebGL GLSL 精确渲染（Phira 10 预设 + 自定义 .glsl 随包文件同名匹配），失败回退 Canvas2D 近似 ----
    const fxNameOf = (fx) => fx.shader.replace(/^.*\//, '').replace(/\.(glsl|frag|fs)$/i, '').toLowerCase().replace(/[_\s-]/g, '');
    if (this._glfx === null) { try { this._glfx = new GlFx(); } catch (_) { this._glfx = false; } }
    if (this._glfx && this._glfx.ok) {
      const ALIAS = { radialblur: 'radialBlur', circleblur: 'circleBlur' };
      const KNOWN = ['grayscale', 'chromatic', 'pixel', 'vignette', 'noise', 'fisheye', 'shockwave', 'glitch', 'radialBlur', 'circleBlur'];
      const passes = [];
      for (const fx of active) {
        const name = ALIAS[fxNameOf(fx)] || fxNameOf(fx);
        if (!KNOWN.includes(name)) continue;
        const f = (k, d) => this._fxVar(fx, k, now, d);
        const vars = {};
        if (name === 'grayscale') vars.factor = f('factor', 1);
        else if (name === 'chromatic') vars.power = f('power', 0.01);
        else if (name === 'pixel') vars.size = f('size', 10);
        else if (name === 'vignette') { vars.radius = f('radius', 15); vars.extend = f('extend', 0.25); vars.color = this._fxVec(fx, 'color', now, [0, 0, 0, 1]); }
        else if (name === 'noise') { vars.seed = f('seed', 81); vars.power = f('power', 0.03); }
        else if (name === 'fisheye') vars.power = f('power', -0.1);
        else if (name === 'shockwave') { vars.progress = f('progress', 0.2); vars.centerX = f('centerX', 0.5); vars.centerY = f('centerY', 0.5); vars.width = f('width', 0.1); vars.distortion = f('distortion', 0.8); vars.expand = f('expand', 10); }
        else if (name === 'glitch') { vars.power = f('power', 0.03); vars.rate = f('rate', 0.6); vars.speed = f('speed', 5); vars.blockCount = f('blockCount', 30.5); }
        else if (name === 'radialBlur') { vars.centerX = f('centerX', 0.5); vars.centerY = f('centerY', 0.5); vars.power = f('power', 0.01); vars.sampleCount = f('sampleCount', 6); }
        else if (name === 'circleBlur') vars.size = f('size', 10);
        passes.push({ name, time: now / 1000, vars });
      }
      if (passes.length && this._glfx.apply(this.canvas, passes)) {
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(this._glfx.canvas, 0, 0, cw, ch);
        ctx.restore();
        return;
      }
    }
    if (!this._fxSnap) this._fxSnap = document.createElement('canvas');
    const snap = this._fxSnap; if (snap.width !== cw || snap.height !== ch) { snap.width = cw; snap.height = ch; }
    const sx = snap.getContext('2d'); sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, cw, ch); sx.drawImage(this.canvas, 0, 0);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const fx of active) {
      const p = clamp((now - fx.startMs) / (fx.endMs - fx.startMs), 0, 1);
      const name = fx.shader.replace(/^.*\//, '').replace(/\.(glsl|frag|fs)$/i, '').toLowerCase();
      const k = clamp(this._fxVar(fx, 'intensity', now, 1), 0, 2);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (name === 'grayscale') {
        ctx.filter = `grayscale(${clamp(k, 0, 1)})`; ctx.drawImage(snap, 0, 0); ctx.filter = 'none';
      } else if (name === 'vignette') {
        ctx.drawImage(snap, 0, 0);
        const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.25, cw / 2, ch / 2, Math.max(cw, ch) * 0.62);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${clamp(0.85 * k, 0, 1)})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
      } else if (name === 'noise') {
        ctx.drawImage(snap, 0, 0);
        ctx.globalAlpha = clamp(0.18 * k, 0, 0.6);
        for (let i = 0; i < 900; i++) { const x = Math.random() * cw, y = Math.random() * ch, r = 1 + Math.random() * 3; ctx.fillStyle = Math.random() < 0.5 ? '#fff' : '#000'; ctx.fillRect(x, y, r, r); }
        ctx.globalAlpha = 1;
      } else if (name === 'pixel') {
        const cells = Math.max(8, Math.round(80 - 50 * clamp(k, 0, 1)));
        const tw = cells, th = Math.max(1, Math.round(cells * ch / cw));
        const tmp = this._fxTmp || (this._fxTmp = document.createElement('canvas'));
        tmp.width = tw; tmp.height = th; const tx = tmp.getContext('2d'); tx.imageSmoothingEnabled = false; tx.drawImage(snap, 0, 0, tw, th);
        ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0, cw, ch); ctx.imageSmoothingEnabled = true;
      } else if (name === 'chromatic') {
        const off = Math.round(4 + 10 * clamp(k, 0, 1));
        const tmp = this._fxTmp || (this._fxTmp = document.createElement('canvas'));
        tmp.width = cw; tmp.height = ch; const tx = tmp.getContext('2d');
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
        const chan = (color, dx) => { tx.globalCompositeOperation = 'source-over'; tx.drawImage(snap, 0, 0); tx.globalCompositeOperation = 'multiply'; tx.fillStyle = color; tx.fillRect(0, 0, cw, ch); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(tmp, dx, 0); };
        chan('#ff0000', -off); chan('#00ff00', 0); chan('#0000ff', off);
        ctx.globalCompositeOperation = 'source-over';
      } else if (name === 'glitch') {
        ctx.drawImage(snap, 0, 0);
        const slices = 14, amp = (0.04 + 0.12 * clamp(k, 0, 1));
        for (let i = 0; i < slices; i++) {
          const y = Math.random() * ch, h = (0.01 + Math.random() * 0.05) * ch;
          const dx = (Math.random() - 0.5) * amp * cw;
          ctx.drawImage(snap, 0, y, cw, h, dx, y, cw, h);
        }
      } else if (name === 'radialblur' || name === 'radial_blur') {
        const amt = clamp(k, 0, 1);
        for (let i = 0; i < 6; i++) { const sc = 1 + amt * 0.06 * (i / 5); ctx.globalAlpha = i === 0 ? 1 : 0.28; ctx.drawImage(snap, (cw - cw * sc) / 2, (ch - ch * sc) / 2, cw * sc, ch * sc); }
        ctx.globalAlpha = 1;
      } else if (name === 'circleblur' || name === 'circle_blur') {
        ctx.filter = `blur(${Math.round(2 + 8 * clamp(k, 0, 1))}px)`; ctx.drawImage(snap, 0, 0); ctx.filter = 'none';
      } else if (name === 'shockwave' || name === 'fisheye') {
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
    if (key === 'hLines') this.meta.hLines = clamp(Math.round(value), 1, 96);
    else if (key === 'vLines') this.meta.vLines = clamp(Math.round(value), 1, 64);
    else if (key === 'bpm') { this.meta.bpm = clamp(value, 20, 1000); this.meta.bpmSegments = []; }
    else if (key === 'bpmOffsetMs') this.meta.bpmOffsetMs = clamp(value, -60000, 60000);
    else if (key === 'speed') {
      const v = clamp(value, 0.01, 100); this.meta.speed = v;
      const l = this.activeLine; if (l) { l.speed = v; invalidateLine(l); }
    } else { this.tx = null; return false; }
    this.touch(); this.endTx();
    this._needFrame = true;
    this.cb.onMetaChanged?.(this.meta); this.cb.onLinesChanged?.(); this.cb.onInfo?.();
    return true;
  }
  makeDraft() {
    return {
      v: 3,
      metaSnap: {
        bpm: +this.meta.bpm || 120, bpmOffsetMs: +this.meta.bpmOffsetMs || 0, hLines: this.meta.hLines || 4, vLines: this.meta.vLines || 8,
        speed: +this.meta.speed || 1, bpmSegments: deepClone(this.meta.bpmSegments || []),
      },
      lines: this.lines.map((l) => { const c = deepClone(l); delete c._cache; delete c._texBlob; c._cache = null; return c; }),
      notes: this.notes.map((n) => ({ ...n })),
      clipEntries: deepClone(this.clipEntries),
      noiseAreas: deepClone(this.noiseAreas),
      videos: deepClone(this.videos),
      extraEffects: this.extraEffects,
      declaredLayers: Array.from(this.declaredLayers),
    };
  }

  // ================================================================ 查询
  get activeLine() {
    return this.lines.find((l) => l.id === this.activeLineId) || this.lines[0];
  }
  lineOf(n) { return this.lines.find((l) => l.id === n.lineId) || this.lines[0]; }
  lineById(id) { return this.lines.find((l) => l.id === id); }
  activeLineIndex() { return Math.max(0, this.lines.findIndex((l) => l.id === this.activeLineId)); }
  pxPerMsBase() { return basePxPerMs(this.timelineScale, H); }
  pxPerMsAt(line, now) { return this.pxPerMsBase() * speedAt(line, now); }
  cellMs() { return Math.max(1, 60000 / (Number(this.meta.bpm) || 120) / Math.max(1, this.meta.hLines || 4)); }
  quantMs(ms) {
    const c = this.cellMs(), off = +this.meta.bpmOffsetMs || 0;
    return Math.round((Math.round((ms - off) / c) * c + off));
  }
  quantizeX(sx) {
    const p = clamp(sx / W, 0, 1), cell = 1 / Math.max(1, this.meta.vLines || 8);
    const q = clamp(Math.round(p / cell), 0, this.meta.vLines || 8) * cell;
    return q * 2 - 1;
  }
  rawPosX(sx) { return clamp(sx / W * 2 - 1, -1, 1); }
  posXFromLocal(xl) {
    const halfW = W / 2;
    if (this.smoothMove) return clamp(xl / halfW, -1, 1);
    const cell = W / Math.max(1, this.meta.vLines || 8);
    const q = Math.round((xl + halfW) / cell) * cell - halfW;
    return clamp(q / halfW, -1, 1);
  }
  getIndex(lineId) {
    if (this._idxDirty) {
      this._idxMap = new Map();
      for (let i = 0; i < this.notes.length; i++) {
        const n = this.notes[i];
        let a = this._idxMap.get(n.lineId); if (!a) { a = []; this._idxMap.set(n.lineId, a); }
        a.push(i);
      }
      this._holdBackMap = new Map();
      for (const [lid, a] of this._idxMap) {
        a.sort((x, y) => this.notes[x].startMs - this.notes[y].startMs);
        let hb = 0;
        for (const i of a) { const nn = this.notes[i]; if (nn.type === 2) { const d = nn.endMs - nn.startMs; if (d > hb) hb = d; } }
        this._holdBackMap.set(lid, hb);
      }
      this._idxDirty = false;
    }
    return this._idxMap.get(lineId) || EMPTY;
  }
  markNotesDirty() { this._idxDirty = true; this._ovDirty = true; this._needFrame = true; }
  getOverlap() {
    if (!this._ovDirty) return this._ov;
    const ov = new Array(this.notes.length).fill(false);
    if (this.notes.length <= 20000) {
      const last = new Map();
      for (let i = 0; i < this.notes.length; i++) {
        const n = this.notes[i];
        const key = n.lineId + '|' + n.startMs + '|' + clamp(Math.trunc((n.posX + 1) * 1000), 0, 2000);
        const prev = last.get(key);
        if (prev !== undefined) ov[prev] = true;
        last.set(key, i);
      }
    }
    this._ov = ov; this._ovDirty = false;
    return ov;
  }
  lowerBound(order, t) {
    let lo = 0, hi = order.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.notes[order[m]].startMs < t) lo = m + 1; else hi = m; }
    return lo;
  }
  upperBound(order, t) {
    let lo = 0, hi = order.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.notes[order[m]].startMs <= t) lo = m + 1; else hi = m; }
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
    const ty = (H * (line.posPct / 100) - H / 2) + p[1] * H / 2;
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
    out[0] = cx; out[1] = cy; out[2] = rot;
    return out;
  }
  scaleOf(line, now, out = [1, 1]) {
    if (this.lineEditActive && line.id === this.activeLineId && this.kfEditTime >= 0) {
      const kf = lineCache(line).kfs.find((k) => k.timeMs === this.kfEditTime);
      if (kf) { out[0] = kf.scaleX; out[1] = kf.scaleY; return out; }
    }
    return scaleAt(line, now, out);
  }
  effectiveBufferKf(line, t) {
    if (this.lineEditActive && line.id === this.activeLineId && this.kfEditTime >= 0) {
      const kf = lineCache(line).kfs.find((k) => k.timeMs === this.kfEditTime);
      if (kf) return kf;
    }
    const kfs = lineCache(line).kfs; let hit = null;
    for (const k of kfs) if (k.timeMs <= t) hit = k; else break;
    return hit;
  }
  localY(line, n, noteMs, now) { return noteLocalY(line, n, noteMs, now, this.timelineScale, H); }
  distPx(line, n, noteMs, now) { return noteDistPx(line, n, noteMs, now, this.timelineScale, H); }
  noteScreenPos(n, now, lcX, lcY, rot, out = [0, 0]) {
    const l = this.lineOf(n);
    const a = -rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const xl = n.posX * W / 2 * noteXFactor(l, n, now);
    const yl = this.localY(l, n, n.startMs, now);
    out[0] = lcX + xl * c - yl * s; out[1] = lcY + xl * s + yl * c;
    return out;
  }
  distToLine(line, x, y, now) {
    const f = this.frameOf(line, now);
    const a = -f[2] * Math.PI / 180;
    return Math.abs((x - f[0]) * Math.sin(a) - (y - f[1]) * Math.cos(a));
  }
  nearestLine(x, y, now) {
    let best = this.lines[0], bd = Infinity;
    for (const l of this.lines) { const d = this.distToLine(l, x, y, now); if (d < bd) { bd = d; best = l; } }
    return best;
  }
  extraLineAt(x, y, now) {
    for (const l of this.lines) {
      if (lineKind(l) === 'Normal') continue;
      const f = this.frameOf(l, now), sc = this.scaleOf(l, now, [1, 1]);
      if (lineKind(l) === 'Image') {
        const im = this.lineTexImages.get(l.texture); const iw = (im ? im.naturalWidth : 300) * sc[0] * (W / 1350), ih = (im ? im.naturalHeight : 160) * sc[1] * (W / 1350);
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
  durationMs() { return this.audio.durationMs || 0; }

  // ================================================================ 撤销 / 重做
  snapshot() {
    const lines = this.lines.map((l) => { const c = deepClone(l); delete c._texBlob; c._cache = null; return c; });
    let refs = 0; for (const l of lines) refs += l.keyframes.length;
    return {
      lines, notes: this.notes.map((n) => ({ ...n })), clipEntries: deepClone(this.clipEntries),
      noiseAreas: deepClone(this.noiseAreas), videos: deepClone(this.videos), extraEffects: this.extraEffects,
      declaredLayers: Array.from(this.declaredLayers), activeLineId: this.activeLineId, nextLineId: this.nextLineId,
      meta: { bpm: +this.meta.bpm || 120, bpmOffsetMs: +this.meta.bpmOffsetMs || 0, hLines: this.meta.hLines || 4, vLines: this.meta.vLines || 8, speed: +this.meta.speed || 1, bpmSegments: deepClone(this.meta.bpmSegments || []) },
      _refs: refs,
    };
  }
  beginTx() { if (!this.tx) this.tx = { snap: this.snapshot(), dirty: false }; }
  touch() { if (this.tx) this.tx.dirty = true; this._needFrame = true; }
  endTx() {
    if (this.tx) {
      const t = this.tx; this.tx = null;
      if (t.dirty && !this._restoring) {
        this.undoStack.push(t.snap);
        // 与 Android UNDO_LIMIT 一致：恒 200 步；内存靠引用预算（UNDO_SNAPSHOT_REFS）再压
        const limit = 200;
        while (this.undoStack.length > limit) this.undoStack.shift();
        // 引用预算（大谱面关键帧很多时再压一压）
        let refs = 0; for (const s of this.undoStack) refs += s._refs || 0;
        while (this.undoStack.length > 1 && refs > UNDO_SNAPSHOT_REFS) { const s = this.undoStack.shift(); refs -= s._refs || 0; }
        this.redoStack = [];
      }
    }
    this._notifyStats();
  }
  withUndo(fn) { this.beginTx(); try { const r = fn(); if (r !== false) this.touch(); return r; } finally { this.endTx(); } }
  restoreSnap(s) {
    this._restoring = true;
    try {
      this.lines = s.lines.map((l) => { const nl = makeLine(l.id, l); nl._cache = null; return nl; });
      this.notes = s.notes.map((n) => ({ ...n }));
      this.clipEntries = deepClone(s.clipEntries || []);
      this.noiseAreas = deepClone(s.noiseAreas || []);
      this.videos = deepClone(s.videos || []);
      this.extraEffects = s.extraEffects || '';
      this.declaredLayers = new Set(s.declaredLayers || []);
      this.activeLineId = this.lineById(s.activeLineId) ? s.activeLineId : (this.lines[0]?.id ?? 0);
      this.nextLineId = s.nextLineId || (Math.max(0, ...this.lines.map((l) => l.id)) + 1);
      if (s.meta) {
        this.meta.bpm = s.meta.bpm; this.meta.bpmOffsetMs = s.meta.bpmOffsetMs; this.meta.hLines = s.meta.hLines; this.meta.vLines = s.meta.vLines; this.meta.speed = s.meta.speed; this.meta.bpmSegments = deepClone(s.meta.bpmSegments || []);
      }
      this.selected.clear(); this.selectedLines.clear();
      if (this.lineEditActive && !this.lineById(this.activeLineId)) this.lineEditActive = false;
      this._idxDirty = true; this._ovDirty = true;
      this._needFrame = true;
    } finally { this._restoring = false; }
    this._notifyMeta(); this._notifyStats(); this.cb.onLinesChanged?.();
  }
  undo() {
    if (this.tx) { this.tx = null; }
    const s = this.undoStack.pop(); if (!s) return false;
    this.redoStack.push(this.snapshot());
    while (this.redoStack.length > 200) this.redoStack.shift();
    this.restoreSnap(s); return true;
  }
  redo() {
    const s = this.redoStack.pop(); if (!s) return false;
    this.undoStack.push(this.snapshot());
    while (this.undoStack.length > 200) this.undoStack.shift();
    this.restoreSnap(s); return true;
  }
  undoDepth() { return this.undoStack.length; }
  redoDepth() { return this.redoStack.length; }
  _notifyMeta() {
    this.cb.onMetaRestored?.(this.meta);
    this.cb.onInfo?.();
  }
  _notifyStats() { this.cb.onInfo?.(); this._needFrame = true; }

  // ================================================================ 基础编辑操作
  addNote(n) {
    this.beginTx();
    this.notes.push(n); this.markNotesDirty(); this.touch();
    this.cb.onChartChanged?.();
    return this.notes.length - 1;
  }
  setNoteRaw(i, n) { if (i < 0 || i >= this.notes.length) return; this.notes[i] = n; this.markNotesDirty(); this.touch(); this.cb.onChartChanged?.(); }
  removeNotes(indices) {
    if (!indices || !indices.size) return;
    this.beginTx();
    const arr = Array.from(indices).filter((i) => i >= 0 && i < this.notes.length).sort((a, b) => b - a);
    if (!arr.length) return;
    for (const i of arr) this.notes.splice(i, 1);
    this.markNotesDirty(); this.touch(); this.selected.clear(); this.manualHold.clear();
    this.cb.onChartChanged?.();
  }
  deleteSelected() { this.removeNotes(new Set(this.selected)); }
  setActiveLine(id) {
    if (!this.lineById(id) || id === this.activeLineId) return;
    this.activeLineId = id; this.selectedKfTime = -1; this.kfEditTime = -1;
    this.cb.onLinesChanged?.(); this.cb.onLinePose?.(); this._needFrame = true;
  }
  invalidateAllLines() { for (const l of this.lines) invalidateLine(l); this._ovDirty = true; }

  _lineHasNonLinearSpeed(line) {
    const tr = speedTrackOf(line);
    for (let i = 0; i < tr.times.length; i++) if (tr.s0[i] < 0 || tr.s1[i] < 0) return true;
    return false;
  }
  _minPositiveSpeed(line) {
    let m = Infinity; const base = line.speed;
    if (Number.isFinite(base) && base > 1e-4) m = Math.min(m, base);
    for (const k of lineCache(line).kfs) if (k.speed > 1e-4 && k.speed < m) m = k.speed;
    return m === Infinity ? 0 : m;
  }

  // ================================================================ 播放 / 打歌
  startPlaySession(startAtMs, manual = false) {
    this.playMode = true; this.manualPlay = manual;
    this.resetJudged();
    this.combo = 0; this.maxCombo = 0; this.missCount = 0; this.hitCount = 0; this.goodCount = 0;
    this.playTotalNotes = this.notes.filter((n) => !n.fake).length;
    this.lastJudgeNow = startAtMs;
    this.hitFx = []; this.holdFx = []; this.manualHold.clear(); this.noiseJams.clear(); this.jamShakeUntil = 0;
    this.manualStartMs = Math.round(startAtMs);
    this.fingers.clear(); this.finger = null; this._pinch = null; this._twoFingerScrub = null;
    this.closeLinePanel(); this.closeClipPanel();
    this.lineEditActive = false; this.noiseEditActive = false;
    this._playEnded = false;
    this.cb.onInfo?.();
    this._needFrame = true;
  }
  stopPlaySession() {
    this.playMode = false; this.manualPlay = false;
    this.hitFx = []; this.holdFx = []; this.manualHold.clear(); this.noiseJams.clear();
    this.fingers.clear(); this.finger = null; this._pinch = null; this._twoFingerScrub = null; this._pauseVideos();
    this.lineEditActive = false;
    this.cb.onInfo?.(); this._needFrame = true;
  }
  resetJudged() { this.judged = new Set(); this.sndScheduled = new Set(); }
  judgeHit(i, now, opts = {}) {
    if (this.judged.has(i)) return;
    const n = this.notes[i]; if (!n) return;
    this.judged.add(i);
    if (!opts.silentCount) {
      this.hitCount++; this.combo++;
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
      if (!this.sndScheduled.has(i)) { this.sndScheduled.add(i); this.audio.playHit(n.type); }
    }
    if (n.type === 2) this.holdFx.push({ idx: i, untilMs: n.endMs, tier: goodFx ? 1 : 0 });
    this._needFrame = true;
  }
  spawnHitFx(x, y, tier = 0) {
    this.hitFx.push({ x, y, at: performance.now(), tier });
    if (this.hitFx.length > 16) this.hitFx.shift();
  }
  _judgeOverlayAlpha(ms) {
    // 结算透明度仅供 HUD 使用
    return 1;
  }
  tick(now, perf) {
    if (!this.playMode || this.editMode) return;
    if (this.manualPlay) { this._manualTick(now, perf); return; }
    this._updateFingerJams(now);
    // 回拖进度条：重置
    if (now + 300 < this.lastJudgeNow) {
      this.resetJudged(); this.combo = 0; this.maxCombo = 0; this.missCount = 0; this.goodCount = 0;
      this.hitCount = 0; this.manualStartMs = now;
    }
    // 从头进入：把开始点之前已经在判定窗口之外的音符直接静默跳过（seedPassedNotes）
    const order = this._sortedOrder || (this._sortedOrder = this.notes.map((_, i) => i).sort((a, b) => this.notes[a].startMs - this.notes[b].startMs));
    const lo = this.lowerBound(order, now - AUTO_HIT_WINDOW_MS - 8);
    for (let k = lo; k < order.length; k++) {
      const i = order[k], n = this.notes[i];
      if (n.startMs > now) break;
      if (this.judged.has(i)) continue;
      if (n.fake) { if (now >= (n.type === 2 ? n.endMs : n.startMs)) this.judged.add(i); continue; }
      const age = now - n.startMs;
      if (age < 0) break;
      if (age > AUTO_HIT_WINDOW_MS) { this.judged.add(i); continue; }
      this.judgeHit(i, now, { noSound: false });
    }
    // 打击音效：按 AudioContext 时间线预排（比 rAF 到点更准、更早）
    if (this.soundEnabled && this.audio.playing) {
      const horizon = Math.min(0.12, 0.12);
      const hiLo = this.lowerBound(order, now - 20);
      for (let k = hiLo; k < order.length; k++) {
        const i = order[k], n = this.notes[i];
        if (n.startMs > now + horizon * 1000 + 40) break;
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
  _fingerValid(id) { const f = this.fingers.get(id); return !!(f && f.down); }
  _manualXHalf() { return Math.max(W * X_DIFF_MAX_RATIO, noteWidthPx(W, H) * 0.5); }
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
    const order = this._initOrder(); const out = [];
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
      if (score < bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) return;
    this.judgeHit(best, now);
    if (this.notes[best].type === 2) this.manualHold.add(best);
    this._needFrame = true;
  }
  _manualMove(now) {
    const need = dp(22);
    let any = false;
    for (const f of this.fingers.values()) if (f.down && !this._fingerJammed(f.id) && f.travelX >= need && now - f.moveAt <= 140) { any = true; break; }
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
        this.judgeHit(i, now); f.travelX = 0; break;
      }
    }
  }
  _manualTick(now, perf) {
    this._updateFingerJams(now);
    const win = AUTO_HIT_WINDOW_MS;
    const order = this._initOrder();
    // 漏判
    const fromMs = now - win - 2000, until = now - win;
    let lo = this.lowerBound(order, fromMs);
    for (let k = lo; k < order.length; k++) {
      const i = order[k], n = this.notes[i];
      if (n.startMs > until) break;
      if (n.startMs < this.manualStartMs) continue;
      if (!n.fake && !this.judged.has(i)) { this.judged.add(i); this.combo = 0; this.missCount++; }
    }
    // 长条持续性
    for (const i of Array.from(this.manualHold)) {
      const n = this.notes[i]; if (!n) { this.manualHold.delete(i); continue; }
      if (now >= n.endMs) { this.manualHold.delete(i); continue; }
      const px = this._noteLineX(i, now);
      let holding = false;
      if (!this._noteBlockedByNoise(n, now)) {
        for (const f of this.fingers.values()) if (f.down && !this._fingerJammed(f.id) && Math.abs(f.x - px) <= this._manualXHalf()) { holding = true; break; }
      }
      if (!holding) { this.combo = 0; this.manualHold.delete(i); this.holdFx = this.holdFx.filter((h) => h.idx !== i); }
    }
    // 黄键：碰
    const cand = this._manualCandidates(now, win);
    for (const i of cand) {
      const n = this.notes[i];
      if (n.type !== 4) continue;
      if (n.startMs - now > MANUAL_LEAD_MS) continue;
      if (this._noteBlockedByNoise(n, now)) continue;
      const px = this._noteLineX(i, now);
      let hitId = null;
      for (const f of this.fingers.values()) if (f.down && !this._fingerJammed(f.id) && Math.abs(f.x - px) <= this._manualXHalf()) { hitId = f; break; }
      if (hitId) this.judgeHit(i, now);
    }
    // 假音符 / 已过去太久的音符不留在屏幕上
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
    if (cut) { this.removeNotes(new Set(sel)); }
    this.cb.onClipChanged?.();
    return notes.length;
  }
  pasteClipboard(index = this.clipEntries.length - 1) {
    const e = this.clipEntries[index]; if (!e || !e.notes.length) return 0;
    this.beginTx();
    const now = Math.round(this.getNow());
    const min = Math.min(...e.notes.map((n) => n.startMs));
    let added = 0;
    for (const sn of e.notes) {
      const dur = Math.max(0, sn.endMs - sn.startMs);
      const start = Math.max(0, now + (sn.startMs - min));
      const n = { ...sn, startMs: start, endMs: start + dur, lineId: this.lineById(sn.lineId) ? sn.lineId : this.activeLineId };
      this.notes.push(n); added++;
    }
    this.markNotesDirty(); this.touch(); this.endTx();
    return added;
  }
  removeClipEntry(index) { if (index >= 0 && index < this.clipEntries.length) { this.clipEntries.splice(index, 1); this.cb.onClipChanged?.(); } }
  clearClipboard() { this.clipEntries = []; this.cb.onClipChanged?.(); }

  countCalibratable() { let n = 0; for (const note of this.notes) if (this._calibratedTime(note, note.startMs) !== note.startMs) n++; return n; }
  _calibratedTime(note, t) {
    const c = this.cellMs(), off = +this.meta.bpmOffsetMs || 0, hl = Math.max(1, this.meta.hLines || 4);
    const idx = Math.round((t - off) / c);
    // 离粗线一格（idx 相对粗线同余 ±1）→ 吸到最近的粗线
    const rem = ((idx % hl) + hl) % hl;
    if (rem === 0) return t;
    const base = Math.round(idx / hl) * hl;
    const near = (rem <= hl / 2) ? base : base + hl;
    const diff = near - idx;
    const back = (Math.abs(diff) === 1) ? ((idx - base === 1 || idx - near === -1) && (rem === 1) ? -1 : 1) : 0;
    // 规则：只有刚好偏离一格才校准（向上/向下一格都可以）
    if (Math.abs(diff) === 1) return Math.round(near * c + off);
    return t;
  }
  autoCalibrate() {
    let changed = 0;
    this.beginTx();
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i]; const t = this._calibratedTime(n, n.startMs);
      if (t !== n.startMs) { const dur = n.endMs - n.startMs; this.notes[i] = { ...n, startMs: t, endMs: t + dur }; changed++; }
    }
    if (changed) { this.markNotesDirty(); this.touch(); }
    this.endTx(); return changed;
  }
  selectedNotes() { return Array.from(this.selected).filter((i) => i < this.notes.length).sort((a, b) => a - b).map((i) => this.notes[i]); }
  applyNoteInfo(edit) {
    if (!this.selected.size) return 0;
    let changed = 0; this.beginTx();
    for (const i of Array.from(this.selected)) {
      const old = this.notes[i]; if (!old) continue;
      const n = edit({ ...old });
      if (!n) continue;
      if (JSON.stringify(n) === JSON.stringify(old)) continue;
      this.notes[i] = n; changed++;
    }
    if (changed) { this.markNotesDirty(); this.touch(); }
    this.endTx(); return changed;
  }
  deleteSelectionByPanel() { const n = this.selected.size; if (!n) return 0; this.beginTx(); this.deleteSelected(); this.touch(); this.endTx(); return n; }
  mirrorSelection() { return this.applyNoteInfo((n) => ({ ...n, posX: clamp(-n.posX, -1, 1) })); }
  selectionAnchor(now) {
    if (!this.selected.size) return null;
    let sx = 0, sy = 0, cnt = 0;
    for (const i of this.selected) {
      const n = this.notes[i]; if (!n) continue;
      const l = this.lineOf(n), f = this.frameOf(l, now);
      const p = this.noteScreenPos(n, now, f[0], f[1], f[2]);
      sx += p[0]; sy += p[1]; cnt++;
    }
    return cnt ? [sx / cnt, sy / cnt] : null;
  }

  // ================================================================ 判定线 / 关键帧操作
  addLineAtScreenY(sy) {
    this.beginTx();
    const src = this.activeLine;
    const l = makeLine(this.nextLineId++, {
      posPct: clamp(Math.round(sy / H * 100), 0, 100), speed: src.speed, alpha: 1, zOrder: src.zOrder, name: nextLineName(this.lines, 'Normal'),
    });
    this.lines.push(l); this.activeLineId = l.id; this.selectedLines.clear(); this.selectedKfTime = -1;
    this.touch(); this.endTx(); this.cb.onLinesChanged?.(); this.cb.onLinePose?.();
    return l;
  }
  addLineSmart() {
    const used = this.lines.map((l) => l.posPct).sort((a, b) => a - b);
    let bestGap = -1, bestPct = 50, prev = 0;
    for (const p of [...used, 100]) { const gap = p - prev; if (gap > bestGap) { bestGap = gap; bestPct = (prev + p) / 2; } prev = p; }
    return this.addLineAtScreenY(H * bestPct / 100);
  }
  addTextLine(text) {
    this.beginTx();
    const l = makeLine(this.nextLineId++, { posPct: 50, speed: 1, alpha: 1, name: nextLineName(this.lines, 'Text'), lineText: String(text ?? ''), zOrder: this.activeLine.zOrder || 0 });
    this.lines.push(l); this.activeLineId = l.id; this.selectedLines.clear(); this.touch(); this.endTx();
    this.cb.onLinesChanged?.(); this.cb.onLinePose?.(); return l;
  }
  addImageLine(name, blob) {
    return new Promise((resolve) => {
      const im = new Image(); const url = URL.createObjectURL(blob);
      im.onload = () => {
        this.beginTx();
        const s = clamp(1350 / im.naturalWidth, 0.02, 20);
        const l = makeLine(this.nextLineId++, { posPct: 50, speed: 1, alpha: 1, name: nextLineName(this.lines, 'Image'), texture: name, scaleX: s, scaleY: s, zOrder: this.activeLine.zOrder || 0 });
        l._texBlob = blob;
        this.lines.push(l); this.activeLineId = l.id; this.selectedLines.clear();
        this.registerAssetTexture(name, blob);
        this.touch(); this.endTx(); this.cb.onLinesChanged?.(); this.cb.onLinePose?.(); resolve(l);
      };
      im.onerror = () => resolve(null);
      im.src = url;
    });
  }
  setLineZOrder(id, value) {
    const l = this.lineById(id); if (!l || !Number.isFinite(value)) return false;
    if (l.zOrder === value) return true;
    this.withUndo(() => { l.zOrder = value; });
    this.cb.onLinesChanged?.(); return true;
  }
  /** 当前要编辑的关键帧：优先“选中的帧”，否则是此刻正在生效的那一帧；没有关键帧返回 null */
  editKfOf(l = this.activeLine, now = this.getNow()) {
    if (!l) return null;
    const kfs = lineCache(l).kfs;
    if (!kfs.length) return null;
    if (this.kfEditTime >= 0) { const k = kfs.find((q) => q.timeMs === this.kfEditTime); if (k) return k; }
    let hit = kfs[0];
    for (const k of kfs) { if (k.timeMs <= now + 1e-6) hit = k; else break; }
    return hit;
  }
  activeTextLine() { const l = this.activeLine; return l && lineKind(l) === 'Text' ? l : null; }
  setActiveLineProp(prop, value) {
    const l = this.activeLine; if (!l || !Number.isFinite(value)) return;
    this.beginTx();
    const kf = this.editKfOf(l, this.getNow());
    if (kf) {
      // 有关键帧：改“选中的帧 / 此刻生效的那一帧”，与 Android 的逐关键帧缩放语义一致
      if (prop === 'rotate') kf.rotate = value;
      else if (prop === 'moveX') kf.moveX = clamp(value, -1, 1);
      else if (prop === 'moveY') kf.moveY = clamp(value, -1, 1);
      else if (prop === 'alpha') kf.alpha = clamp(value, 0, 1);
      else if (prop === 'speed') kf.speed = clamp(value, 0, 100);
      else if (prop === 'scale') { kf.scaleX = clamp(value, 0.05, 20); kf.scaleY = clamp(value, 0.05, 20); }
      invalidateLine(l);
    } else {
      if (prop === 'rotate') l.rotate = value;
      else if (prop === 'moveX') l.moveX = clamp(value, -1, 1);
      else if (prop === 'moveY') l.moveY = clamp(value, -1, 1);
      else if (prop === 'alpha') l.alpha = clamp(value, 0, 1);
      else if (prop === 'speed') { l.speed = clamp(value, 0, 100); this.meta.speed = l.speed; }
      else if (prop === 'scale') { l.scaleX = clamp(value, 0.05, 20); l.scaleY = clamp(value, 0.05, 20); }
      invalidateLine(l);
    }
    this.touch(); this.endTx(); this.cb.onLinePose?.();
  }
  writeLineScale(l, s, now = this.getNow()) {
    const kf = this.editKfOf(l, now);
    if (kf) { kf.scaleX = s; kf.scaleY = s; invalidateLine(l); return; }
    l.scaleX = s; l.scaleY = s; invalidateLine(l);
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
    l.keyframes.sort((a, b) => a.timeMs - b.timeMs); invalidateLine(l); this.touch(); this.endTx();
    this.selectedKfTime = t; this.kfEditTime = t; this.cb.onLinePose?.(); this.spawnHitFx(W / 2, H / 2, 0);
  }
  focusLineForEdit(id) {
    const l = this.lineById(id); if (!l) return;
    this.setActiveLine(id);
    if (this.playMode) return;
    this.selectedLines.add(id);
    if (!this.editMode) this.cb.onRequestPause?.();
    this.editMode = true;
    this.lineEditActive = true; this.lineEditHand = 0; this.kfEditTime = -1; this.selectedKfTime = -1;
    // 跳到最近的关键帧
    const kfs = lineCache(l).kfs;
    if (kfs.length) {
      const now = this.getNow(); let best = kfs[0], bd = Math.abs(best.timeMs - now);
      for (const k of kfs) { const d = Math.abs(k.timeMs - now); if (d < bd) { bd = d; best = k; } }
      const maxMs = this.durationMs() > 0 ? this.durationMs() : best.timeMs;
      this.seekTo(Math.max(0, Math.min(maxMs, best.timeMs)));
    }
    this.cb.onLineEdit?.(true); this.cb.onLinesChanged?.(); this.cb.onLinePose?.(); this.invalidate();
  }
  closeLineEdit() {
    if (!this.lineEditActive) return;
    this.lineEditActive = false; this.lineEditHand = 0; this.selectedKfTime = -1; this.kfEditTime = -1;
    this.cb.onLineEdit?.(false); this.cb.onLinePose?.(); this.invalidate();
  }
  seekTo(ms) {
    const dur = this.durationMs();
    const maxP = dur > 0 ? Math.max(0, dur - 1) : 600000;
    const c = clamp(Math.round(ms), 0, maxP);
    this.editSeekTargetMs = null; this.seekPreviewMs = null;
    this.audio.seek(c);
    this.cb.onSeeked?.(c);
    this._needFrame = true;
    this.cb.onInfo?.();
  }

  // ================================================================ 鼠标 / 指针事件（左键 = 单指触屏）
  _attach() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      this.audio.ensure();
      const p = this._pt(e);
      try { c.setPointerCapture?.(e.pointerId); } catch (_) {}
      this._onPointerDown(p.x, p.y, e);
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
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
  _eventNow(e) { return this.audio.currentMs(this._eventPerf(e)); }
  _addWinListeners() {
    window.addEventListener('pointermove', this._pointerMoveBound);
    window.addEventListener('pointerup', this._pointerUpBound);
    window.addEventListener('pointercancel', this._pointerUpBound);
  }
  _onPointerDown(x, y, e) {
    const pid = e.pointerId ?? 1;
    const perf = this._eventPerf(e);
    const now = this.seekPreviewMs !== null ? this.seekPreviewMs : (this.editSeekTargetMs !== null ? this.editSeekTargetMs : this.audio.currentMs(perf));
    if (this.panelOpen || this.clipOpen) { this.closeLinePanel(); this.closeClipPanel(); return; }
    // ---- 打歌中（AUTOPLAY / PLAY，支持多指）----
    if (this.playMode && !this.editMode) {
      if (this.inPauseButton(x, y)) {
        const real = performance.now();
        if (real - this.lastPauseTapReal <= 1000) { this.lastPauseTapReal = 0; this.cb.onPauseTap?.(); }
        else this.lastPauseTapReal = real;
        return;
      }
      const f = { id: pid, down: true, x, y, travelX: 0, moveAt: 0, lastX: x };
      this.fingers.set(pid, f);
      this._updateFingerJams(now);
      if (this.manualPlay) this._manualDown(pid, x, y, now);
      this._addWinListeners();
      return;
    }
    // ---- 编辑模式（单主指针；第二指：近似同时按下 = 双指缩放，否则 = 搓时间轴）----
    if (this.editMode) {
      if (this.finger && this.finger.active) {
        const near = performance.now() - this.finger.downReal <= 200;
        if (near && this.pinchEnabled && !this.lineEditActive && !this.noiseEditActive && !this.noiseCreatePending) {
          this._pinch = { id2: pid, dist: Math.max(1, Math.hypot(x - this.finger.curX, y - this.finger.curY)), scale0: this.timelineScale };
          // 取消两指原本正在做的放置/搓动，松手别误放音符
          this.finger.active = false; this.finger.mode = 0;
        } else if (!this.lineEditActive && !this.noiseEditActive && !this.noiseCreatePending) {
          // 先后按下的第二指 = 搓时间轴（Android 原有语义）
          this._twoFingerScrub = { id2: pid, prevY: y, baseMs: this.getNow() };
          this.finger.active = false; this.finger.mode = 0; this.finger.gestureCancel = true;
        }
        return;
      }
      this.beginTx();
      this._activePid = pid;
      this.finger = { downReal: performance.now(), downX: x, downY: y, curX: x, curY: y, prevY: y, active: true, mode: 0, targetNote: -1, groupOrigin: null, moved: false, willDelete: false, lineDown: false, lineNear: false, downLineId: this.activeLineId, lineId: this.activeLineId, blockedKind: null, above: true, scrubAcc: 0, edge: 0 };
      // 噪域创建 / 四角拖动走的是 window 级 pointermove / pointerup，必须先挂监听再提前 return，
      // 否则画布 setPointerCapture 后 move/up 收不到，手势永远停在 down（创建不出噪域）。
      this._addWinListeners();
      if (this.noiseCreatePending) { this._noiseCreateDown(x, y, now); this._needFrame = true; this.invalidate(); return; }
      if (this.noiseEditActive) { this._noiseEditDown(x, y, now); this._needFrame = true; this.invalidate(); return; }
      if (this.lineEditActive) this._lineEditDown(x, y, now);
      else this._editDown(x, y, now);
      this.invalidate();
      return;
    }
    // ---- 全量模式（录制中，单指针）----
    if (this.fullMode) {
      this.beginTx();
      this._activePid = pid;
      this.finger = { downReal: performance.now(), downX: x, downY: y, curX: x, curY: y, active: true, mode: 6, moved: false, chainCell: -1, lineId: this.activeLineId, above: true };
      this.fingers.set(pid, this.finger);
      this._placeFeedback(x, y, this.pass);
      this._addWinListeners(); this.invalidate();
      return;
    }
    // ---- 普通录制（播放中，支持多指同时录入）----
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
      const f = this.finger; if (f) {
        const d = Math.hypot(p.x - f.curX, p.y - f.curY);
        const sc = clamp(this._pinch.scale0 * d / Math.max(1, this._pinch.dist), 0.01, 100);
        this.timelineScale = sc; this.cb.onScale?.(sc); this._needFrame = true;
      }
      return;
    }
    if (this._twoFingerScrub && pid === this._twoFingerScrub.id2 && this.editMode) {
      const s = this._twoFingerScrub;
      const dy = p.y - s.prevY; s.prevY = p.y;
      const line = this.activeLine;
      const sp = Math.max(0.5, Math.abs(speedAt(line, this.getNow())));
      const pxPerMs = Math.max(0.004, this.pxPerMsBase() * sp);
      const cur = this.editSeekTargetMs !== null ? this.editSeekTargetMs : s.baseMs;
      const dur = this.durationMs(); const maxP = dur > 0 ? Math.max(0, dur - 1) : 600000;
      this.editSeekTargetMs = clamp(cur + dy / pxPerMs, 0, maxP);
      this._needFrame = true;
      return;
    }
    if (this.editMode && pid !== this._activePid) return;
    if (this.fullMode && !this.editMode && pid !== this._activePid) return;
    const perf = this._eventPerf(e);
    const now = this.editSeekTargetMs !== null ? this.editSeekTargetMs : (this.playMode && !this.editMode ? this.audio.currentMs(perf) : this.getNow(perf));
    this._onMove(p.x, p.y, e, now);
  }
  _onPointerUp(e) {
    const pid = e.pointerId ?? 1;
    const p = this._pt(e);
    if (this._pinch && pid === this._pinch.id2) {
      // 双指缩放松手：两指手势整体结束（对齐 Android pinchActive=false / fingers.clear）
      this._pinch = null; this.finger = null; this._activePid = null; this.fingers.clear(); this.endTx(); this._needFrame = true; this.invalidate(); return;
    }
    if (this._twoFingerScrub && pid === this._twoFingerScrub.id2) {
      // 搓时间轴松手：落定并取消第一指手势
      this._twoFingerScrub = null;
      if (this.editMode && this.editSeekTargetMs !== null) { const t = this.editSeekTargetMs; this.editSeekTargetMs = null; this.seekTo(t); }
      const f = this.finger; if (f) { f.active = false; f.mode = 0; }
      return;
    }
    if (this.editMode && pid !== this._activePid) return;
    const perf = this._eventPerf(e);
    const now = this.editSeekTargetMs !== null ? this.editSeekTargetMs : (this.playMode && !this.editMode ? this.audio.currentMs(perf) : this.getNow(perf));
    this._onUp(p.x, p.y, e, now);
    if (this.editMode || this.playMode || this.fullMode || !this.fingers.size) {
      window.removeEventListener('pointermove', this._pointerMoveBound);
      window.removeEventListener('pointerup', this._pointerUpBound);
      window.removeEventListener('pointercancel', this._pointerUpBound);
    }
  }
  _onMove(x, y, e, now) {
    const pid = e.pointerId ?? 1;
    if (this.playMode && !this.editMode) {
      const f = this.fingers.get(pid);
      if (f && f.down) {
        const move = Math.abs(x - f.x);
        f.travelX += move; if (move > dp(1)) f.moveAt = now;
        f.x = x; f.y = y;
        this._updateFingerJams(now);
        if (this.manualPlay) this._manualMove(now);
      }
      this._needFrame = true; return;
    }
    if (this.editMode) {
      const f = this.finger; if (!f || !f.active) return;
      f.curX = x; f.curY = y;
      if (this.noiseCreatePending) { this._noiseCreateMove(x, y); this._needFrame = true; return; }
      if (this.noiseEditActive) { this._noiseEditMove(x, y, now); this._needFrame = true; return; }
      if (this.lineEditActive) { this._lineEditMove(x, y, now); this._needFrame = true; return; }
      this._editMove(x, y, now); this._needFrame = true; return;
    }
    if (this.fullMode) {
      const f = this.finger; if (!f) return;
      f.curX = x; f.curY = y;
      const held = performance.now() - f.downReal;
      const dx = x - f.downX, dy = y - f.downY;
      if (f.mode === 6) { if (held >= 300 && Math.abs(dx) > dp(26) && Math.abs(dy) <= Math.abs(dx)) { f.mode = 8; this._fillDragChain(f, now); } }
      else if (f.mode === 8) this._fillDragChain(f, now);
      this._needFrame = true; return;
    }
    // 普通录制：更新触点即可（长按填充在 tick 中）
    const f = this.fingers.get(pid); if (f) { f.curX = x; f.curY = y; }
    this._needFrame = true;
  }
  _onUp(x, y, e, now) {
    const pid = e.pointerId ?? 1;
    if (this.playMode && !this.editMode) {
      this.fingers.delete(pid); this.noiseJams.delete(pid);
      this._needFrame = true; return;
    }
    if (this.editMode) {
      const f = this.finger;
      if (!f || !f.active) {
        // 第一指在手势被双指缩放/搓时间轴接管后抬起：不要清掉仍在进行的双指状态
        this.finger = null; this._activePid = null; this.endTx(); return;
      }
      f.curX = x; f.curY = y;
      if (this.noiseCreatePending || this.noiseCreateDrag) { this._noiseCreateUp(x, y, now); this.finger = null; this._activePid = null; this._pinch = null; this.endTx(); this.invalidate(); return; }
      if (this.noiseEditActive) { this._noiseEditUp(now); this.finger = null; this._activePid = null; this._pinch = null; this.endTx(); this.invalidate(); return; }
      if (this.lineEditActive) this._lineEditUp(now);
      else this._editUp(now);
      this.finger = null; this._activePid = null; this._pinch = null; this.endTx(); this.invalidate(); return;
    }
    if (this.fullMode) {
      const f = this.finger;
      if (f) this._finishFullMode(f, now);
      this.finger = null; this._activePid = null; this.fingers.clear(); this.endTx(); this.invalidate(); return;
    }
    // 普通录制：完成手势（按 pointerId 定位手指，支持多指同时录入）
    const f = this.fingers.get(pid);
    if (!f || !f.active) { this.fingers.delete(pid); if (!this.fingers.size) this.endTx(); return; }
    f.active = false; f.curX = x; f.curY = y;
    const dur = (performance.now() - f.downReal);
    const upMs = this.quantMs(now);
    if (this.pass === 4) {
      const s0 = this.quantMs(f.downPlay), minLen = Math.round(this.cellMs() * 2);
      const e0 = dur >= 240 ? Math.max(upMs, s0 + minLen) : s0 + minLen;
      this.addNote(makeNote(2, s0, e0, this.quantizeX(f.downX), 4, f.lineId, f.above, { fake: this.ghostPlace }));
    } else if (dur >= 240) {
      const slot = this.cellMs(); const curSlot = Math.round(upMs / slot);
      let sIdx = f.lastFillSlot + 1, guard = 0;
      while (sIdx <= curSlot && guard < 64) {
        const t = Math.round(sIdx * slot);
        if (t <= upMs) { this.addNote(makeNote(passType(this.pass), t, t, this.quantizeX(f.curX), this.pass, f.lineId, f.above, { fake: this.ghostPlace })); f.lastFillSlot = sIdx; }
        sIdx++; guard++;
      }
    }
    this.fingers.delete(pid);
    if (this.finger === f) this.finger = null;
    if (!this.fingers.size) { this.endTx(); this.invalidate(); }
  }
  _placeFeedback(x, y, p) {
    if (!this.audio.playing) return;
    this.spawnHitFx(x, y, 0);
    this.audio.playHit(passType(p === 4 ? 2 : p));
  }

  // ---------------------------------------------------------------- 编辑模式手势
  findNoteAt(x, y, now) {
    const ov = this.getOverlap(); const baseHit = dp(26), noteW = noteWidthPx(W, H);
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
        if (d2 <= limit * limit && d2 < bestD2) { bestD2 = d2; best = i; }
      }
    }
    return best;
  }
  findFrameNoteAt(x, y, now, onlySelected) {
    let best = -1, bestD = Infinity;
    const halfW = (W / Math.max(1, this.meta.vLines || 8)) * 0.72 * Math.max(1, this.compatMode >= 2 ? 2.4 : this.compatMode === 1 ? 1.6 : 1);
    const halfH = dp(18) * Math.max(1, this.compatMode >= 2 ? 2.4 : this.compatMode === 1 ? 1.6 : 1);
    for (const l of this.lines) {
      if (!this.quickSwitch && l.id !== this.activeLineId) continue;
      const f = this.frameOf(l, now), a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const idx = onlySelected ? Array.from(this.selected) : this.getIndex(l.id);
      for (const i of idx) {
        const n = this.notes[i]; if (!n || n.lineId !== l.id) continue;
        const xl = n.posX * W / 2 * noteXFactor(l, n, now), yl = this.localY(l, n, n.startMs, now);
        const px = f[0] + xl * c - yl * s, py = f[1] + xl * s + yl * c;
        if (x < px - halfW || x > px + halfW || y < py - halfH || y > py + halfH) continue;
        const d = (x - px) ** 2 + (y - py) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return best;
  }
  _editDown(x, y, now) {
    const f = this.finger;
    const nearL = this.nearestLine(x, y, now);
    f.lineId = this.activeLineId; f.downLineId = nearL.id;
    const distLine = this.distToLine(nearL, x, y, now);
    const hitMul = this.compatMode >= 1 ? 1.6 : 1;
    const lineHalf = dp(3) + (this.compatMode >= 2 ? dp(6) : this.compatMode === 1 ? dp(3) : 0);
    f.lineDown = distLine < lineHalf;
    f.lineNear = distLine < dp(30) * hitMul;
    let hit = this.findNoteAt(x, y, now);
    if (hit < 0 && this.compatMode >= 1) {
      const fh = this.findFrameNoteAt(x, y, now, this.compatMode === 1);
      if (fh >= 0) hit = fh;
      else if (this.compatMode === 1 && this.findFrameNoteAt(x, y, now, false) >= 0) { f.mode = 0; return; }
    }
    const extra = hit < 0 ? this.extraLineAt(x, y, now) : null;
    if (extra) { f.downLineId = extra.id; f.lineDown = true; f.lineNear = true; this.setActiveLine(extra.id); f.lineId = extra.id; this.selected.clear(); f.mode = 6; return; }
    if (hit < 0 && this.quickSwitch && f.lineNear) { this.setActiveLine(nearL.id); f.lineId = nearL.id; f.mode = 5; return; }
    if (hit >= 0 && this.notes[hit].lineId !== this.activeLineId) { this.setActiveLine(this.notes[hit].lineId); f.lineId = this.activeLineId; }
    if (hit >= 0) {
      if (this.selected.has(hit)) f.willDelete = true;
      else { this.selected.clear(); this.selected.add(hit); }
      f.mode = 2; f.targetNote = hit;
      f.groupOrigin = new Map(Array.from(this.selected).filter((i) => this.notes[i]).map((i) => [i, { ...this.notes[i] }]));
      return;
    }
    if (this.selected.size) { this.selected.clear(); f.mode = 0; return; }
    const target = this.activeLine;
    f.mode = 1;
    if (target && lineKind(target) !== 'Normal') f.blockedKind = lineKind(target);
    else this._placeFeedback(x, y, this.pass);
  }
  _editMove(x, y, now) {
    const f = this.finger;
    this._updateEdgeScroll(y);
    if (f.mode === 2) {
      if (Math.abs(y - f.downY) > dp(6) || Math.abs(x - f.downX) > dp(6)) f.moved = true;
      if (!f.moved) return;
      if (this.selected.size > 1 && !f.groupDrag) { f.groupDrag = true; f.groupOrigin = new Map(Array.from(this.selected).filter((i) => this.notes[i]).map((i) => [i, { ...this.notes[i] }])); }
      if (f.groupDrag) {
        const o = f.groupOrigin; if (!o) return;
        const line = this.activeLine; const spPx = Math.max(0.004, this.pxPerMsBase() * Math.max(0.5, Math.abs(speedAt(line, now))));
        const edgeShift = f.edgeExtra || 0;
        let dT, dX;
        if (this.smoothMove) { dT = Math.trunc((f.downY - y) / spPx) + edgeShift; dX = (x - f.downX) / W * 2; }
        else {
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
        const idx0 = f.targetNote; if (idx0 < 0 || idx0 >= this.notes.length) return;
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
        f.mode = 3; f.prevY = f.downY; f.scrubAcc = 0; f.scrubRem = 0;
        this.scrubBaseMs = this.audio.currentMs();
        this.editSeekTargetMs = this.scrubBaseMs;
      }
    } else if (f.mode === 3) {
      const line = this.activeLine;
      let sp = Math.max(0.5, Math.abs(speedAt(line, now)));
      const pxPerMs = Math.max(0.004, this.pxPerMsBase() * sp); // 与画面同标尺（ScrubMath）
      const dy = y - f.prevY; f.prevY = y;
      f.scrubAcc += dy / pxPerMs;
      const whole = Math.round(f.scrubAcc);
      if (whole !== 0) {
        f.scrubAcc -= whole;
        const dur = this.durationMs();
        const cur = this.editSeekTargetMs !== null ? this.editSeekTargetMs : this.scrubBaseMs;
        const maxP = dur > 0 ? Math.max(0, dur - 1) : 600000;
        this.editSeekTargetMs = clamp(cur + whole, 0, maxP);
      }
    } else if (f.mode === 4) {
      this.boxX1 = x; this.boxY1 = y; this.selectingBox = true;
      this._boxSweep(false, now);
    }
  }
  _editUp(now) {
    const f = this.finger; if (!f) return;
    if (f.mode === 3) {
      // flush：把最终时间写回播放器
      if (this.editSeekTargetMs !== null) { const t = this.editSeekTargetMs; this.editSeekTargetMs = null; this.seekTo(t); }
    } else if (f.mode === 4) {
      this._boxSweep(false, this.getNow()); this.boxActive = false; this.selectingBox = false;
    } else if (f.mode === 2) {
      if (!f.moved) {
        if (this.noteInfoMode) {
          const anchor = this.selectionAnchor(now);
          if (anchor) this.cb.onNoteInfo?.(anchor[0], anchor[1]);
        } else if (f.willDelete) this.deleteSelected();
      }
    } else if (f.mode === 1) {
      if (f.blockedKind) { this.cb.onPlaceBlocked?.(f.blockedKind); return; }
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
      const xlAt = (xx, yy) => { const dx = xx - lcX, dy = yy - lcY; return dx * C - dy * S; };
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
      const t = this.editSeekTargetMs; this.editSeekTargetMs = null; this.seekTo(t);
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
    const maxP = dur > 0 ? Math.max(0, dur - 1) : 600000;
    const cur = this.editSeekTargetMs !== null ? this.editSeekTargetMs : (this.seekPreviewMs !== null ? this.seekPreviewMs : this.audio.currentMs());
    this.editSeekTargetMs = clamp(cur + dt, 0, maxP);
    this._needFrame = true;
  }
  /** 每帧（_loop）调用：贴边时滚动并让被拖的音符 / 框选跟着走 */
  _edgeScrollTick(perf) {
    const f = this.finger;
    if (!this.editMode || !this.edgeScrollSpeed || !f || !f.active) { this._edgeLastT = perf; return; }
    if (f.mode !== 2 && f.mode !== 4) { this._edgeLastT = perf; return; }
    const realDt = clamp(perf - (this._edgeLastT || perf), 0, 66);
    this._edgeLastT = perf;
    const dt = this.edgeScrollSpeed * 18 * realDt / 16.667 * 0.5; // 18ms/帧@60fps 的一半 → 每秒约 324ms（可感知且不飞）
    if (!dt) return;
    this._addEditSeek(dt);
    f.edgeExtra = (f.edgeExtra || 0) + dt;
    if (f.mode === 2) {
      if (f.groupDrag) { /* 整组拖动在 _editMove 里用 edgeExtra 偏移，下一次 move 生效 */ }
      else {
        const idx = f.targetNote; const n = idx >= 0 ? this.notes[idx] : null;
        if (n) {
          const dur = Math.max(0, n.endMs - n.startMs);
          const ns = Math.max(0, Math.round(n.startMs + dt));
          this.setNoteRaw(idx, { ...n, startMs: ns, endMs: ns + dur });
        }
      }
    } else if (f.mode === 4 && perf - this._edgeSweepAt >= 40) {
      this._edgeSweepAt = perf;
      this.boxX1 = f.curX; this.boxY1 = f.curY;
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
        if (f.lineDown) { this.focusLineForEdit(f.downLineId); f.lineDown = false; f.mode = 0; }
        else {
          this.boxActive = true; this.boxStartedAt = nowReal; this.boxX0 = f.downX; this.boxY0 = f.downY; this.boxX1 = f.downX; this.boxY1 = f.downY;
          this.selected.clear(); this.selectingBox = false; f.mode = 4;
        }
      }
    }
    // 普通录制：第二/三次长按按横线间隔连续填充
    if (!this.editMode && !this.fullMode && !this.playMode || (!this.editMode && !this.fullMode && this.playMode && !this.manualPlay)) {
      if (this.pass !== 4) for (const g of this.fingers.values()) {
        if (!g || !g.active || (performance.now() - g.downReal) < 240) continue;
        const slot = this.cellMs(), off = +this.meta.bpmOffsetMs || 0;
        const curSlot = Math.round((this.getNow() - off) / slot);
        let s = g.lastFillSlot + 1, guard = 0;
        while (s <= curSlot && guard < 64) {
          const t = Math.round(s * slot + off);
          this.addNote(makeNote(passType(this.pass), t, t, this.quantizeX(g.curX), this.pass, g.lineId, g.above, { fake: this.ghostPlace }));
          g.lastFillSlot = s;
          s++; guard++;
        }
      }
    }
    // 长按框选膨胀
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
      f.chainCell = start; f.lastFillSlot = baseQ; lastT = baseQ;
    }
    const cur = cellOf(f.curX); if (cur === f.chainCell) return;
    const dir = cur > f.chainCell ? 1 : -1; let c = f.chainCell + dir;
    let guard = 0;
    while (guard++ < 128) {
      let q = this.quantMs(now);
      if (q < lastT + step) q = lastT + step;
      this.addNote(makeNote(4, q, q, -1 + c * cellW, 2, f.lineId, true, { fake: this.ghostPlace }));
      lastT = q; if (c === cur) break; c += dir;
    }
    f.chainCell = cur; f.lastFillSlot = lastT;
  }
  _finishFullMode(f, now) {
    const held = performance.now() - f.downReal;
    const dx = f.curX - f.downX, dy = f.curY - f.downY, dist = Math.hypot(dx, dy);
    const q = this.quantMs(f.downPlay);
    if (f.mode === 8) { /* 链已铺 */ }
    else if (held >= 300) this.addNote(makeNote(2, q, q + Math.max(150, held), this.quantizeX(f.downX), 4, f.lineId, true, { fake: this.ghostPlace }));
    else if (dist >= dp(30) && held < 320) this.addNote(makeNote(3, q, q, this.quantizeX(f.curX), 3, f.lineId, true, { fake: this.ghostPlace }));
    else this.addNote(makeNote(1, q, q, this.quantizeX(f.downX), 1, f.lineId, true, { fake: this.ghostPlace }));
  }

  // ---------------------------------------------------------------- 判定线编辑手势
  inPauseButton(x, y) { return x >= dp(4) && x <= dp(44) && y >= dp(16) && y <= dp(56); }
  _lineEditDown(x, y, now) {
    const f = this.finger; const l = this.activeLine; const c = this.frameOf(l, now);
    f.mode = 0; f.lineEditHand = 0;
    if (Math.abs(x - c[0]) < dp(36) && Math.abs(y - c[1]) < dp(36)) { this.lineEditHand = 1; return; }
    const arA = Math.hypot(x - (c[0] - dp(40)), y - (c[1] - dp(40))), arB = Math.hypot(x - (c[0] + dp(40)), y - (c[1] + dp(40)));
    if (arA < dp(34) || arB < dp(34)) { this.lineEditHand = 2; this.lineEditStartRot = Math.atan2(y - c[1], x - c[0]) * 180 / Math.PI; this.lineEditStartAng = this.editTargetPose()[2]; return; }
    const sc = [Math.hypot(x - c[0], y - (c[1] - dp(96))), Math.hypot(x - c[0], y - (c[1] + dp(96))), Math.hypot(x - (c[0] - dp(96)), y - c[1]), Math.hypot(x - (c[0] + dp(96)), y - c[1])];
    if (Math.min(...sc) < dp(26)) { this.lineEditHand = 3; const s = this.scaleOf(l, now, [1, 1]); this.lineEditStartScale = s[0]; this.lineEditStartDist = Math.max(dp(1), Math.hypot(x - c[0], y - c[1])); return; }
    const d1 = Math.hypot(x - (c[0] - dp(40)), y - (c[1] + dp(40))), d2 = Math.hypot(x - (c[0] + dp(40)), y - (c[1] - dp(40)));
    if (d1 < dp(26) || d2 < dp(26)) { this.addKeyframe(); return; }
    if (x < dp(40)) {
      const kfs = lineCache(l).kfs, hitR = dp(26) * (this.compatMode >= 1 ? 1.6 : 1);
      const pxMs = this.pxPerMsAt(l, now);
      for (const k of kfs) {
        const ky = c[1] - (k.timeMs - now) * pxMs;
        if (ky < dp(30) || ky > H - dp(130)) continue;
        if (Math.abs(y - ky) < hitR) {
          if (this.selectedKfTime === k.timeMs) {
            this.withUndo(() => { l.keyframes = l.keyframes.filter((q) => q.timeMs !== k.timeMs); invalidateLine(l); });
            this.selectedKfTime = -1; this.kfEditTime = -1; this.cb.onLinePose?.();
          } else { this.selectedKfTime = k.timeMs; this.kfEditTime = k.timeMs; this.seekTo(k.timeMs); this.cb.onLinePose?.(); }
          return;
        }
      }
      f.mode = 3; f.prevY = y; f.scrubAcc = 0; f.scrubRem = 0; this.scrubBaseMs = this.audio.currentMs(); this.editSeekTargetMs = this.scrubBaseMs; return;
    }
    if (this.distToLine(l, x, y, now) < dp(30) * (this.compatMode >= 1 ? 1.6 : 1)) { this.addKeyframe(); return; }
    this.closeLineEdit();
  }
  _lineEditMove(x, y, now) {
    const f = this.finger; const l = this.activeLine;
    if (f.mode === 3) {
      const pxPerMs = Math.max(0.004, this.pxPerMsBase() * Math.max(0.5, Math.abs(speedAt(l, now))));
      const dy = y - f.prevY; f.prevY = y; f.scrubAcc += dy / pxPerMs;
      const whole = Math.round(f.scrubAcc);
      if (whole !== 0) { f.scrubAcc -= whole; const dur = this.durationMs(); const cur = this.editSeekTargetMs ?? this.scrubBaseMs; this.editSeekTargetMs = clamp(cur + whole, 0, dur > 0 ? Math.max(0, dur - 1) : 600000); }
      return;
    }
    if (this.lineEditHand === 1) {
      const nx = clamp((x - W / 2) / (W / 2), -1, 1);
      const ny = clamp((y - H * (l.posPct / 100)) / (H / 2), -1, 1);
      this.beginTx();
      const kf = this.editKfOf(l, now);
      if (kf) { kf.moveX = nx; kf.moveY = ny; invalidateLine(l); }
      else { l.moveX = nx; l.moveY = ny; }
      this.touch(); this.cb.onLinePose?.();
    } else if (this.lineEditHand === 2) {
      const c = this.frameOf(l, now);
      const ang = Math.atan2(y - c[1], x - c[0]) * 180 / Math.PI;
      const nr = this.lineEditStartAng - (ang - this.lineEditStartRot);
      this.beginTx();
      const kf = this.editKfOf(l, now);
      if (kf) { kf.rotate = nr; invalidateLine(l); }
      else l.rotate = nr;
      this.touch(); this.cb.onLinePose?.();
    } else if (this.lineEditHand === 3) {
      const c = this.frameOf(l, now);
      const dist = Math.max(dp(1), Math.hypot(x - c[0], y - c[1]));
      const s = clamp(this.lineEditStartScale * (dist / this.lineEditStartDist), 0.05, 20);
      this.beginTx(); this.writeLineScale(l, s, now); this.touch(); this.cb.onLinePose?.();
    }
  }
  _lineEditUp(now) {
    const f = this.finger;
    if (f && f.mode === 3 && this.editSeekTargetMs !== null) { const t = this.editSeekTargetMs; this.editSeekTargetMs = null; this.seekTo(t); }
    this.lineEditHand = 0;
    // 把当前帧/线姿态回写面板
    this.cb.onLinePose?.();
  }

  // ================================================================ 侧边面板 / 剪贴板
  openLinePanel() {
    if (this.clipOpen) this.closeClipPanel();
    if (!this.lineEditActive) this.selectedLines.clear();
    this.panelOpen = true; this.panelScroll = 0;
    this.cb.onPanelState?.(); this._needFrame = true;
  }
  closeLinePanel(keepSel = false) {
    if (!keepSel) this.selectedLines.clear();
    if (!this.panelOpen) return;
    this.panelOpen = false; this.cb.onPanelState?.(); this._needFrame = true;
  }
  openClipPanel() {
    if (this.panelOpen) this.closeLinePanel();
    this.clipOpen = true; this.cb.onPanelState?.(); this._needFrame = true;
  }
  closeClipPanel() {
    if (!this.clipOpen) return;
    this.clipOpen = false; this.cb.onPanelState?.(); this._needFrame = true;
  }
  isSidePanelOpen() { return this.panelOpen || this.clipOpen; }

  // ================================================================ 噪域（解析 / 采样 / 编辑 / 断触）
  noiseHitIndex(px, py, now) {
    // 时间索引粗筛（NoiseTimeIndex）→ 候选按原列表逆序（后画的在上）逐个命中测试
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
    const a = this.noiseAreas[index]; if (!a) return;
    if (this.lineEditActive) this.closeLineEdit();
    this.noiseCreatePending = false; this.noiseCreateDrag = null;
    this.noiseEditActive = true; this.noiseEditIndex = index; this.noiseCorner = 0;
    this.cb.onNoiseEdit?.(true); this.cb.onNoiseButtons?.(); this.cb.onNoiseInfo?.(a, this.noiseCorner);
    this.invalidate();
  }
  stopNoiseEdit() {
    if (!this.noiseEditActive && !this.noiseCreatePending) return;
    this.noiseEditActive = false; this.noiseEditIndex = -1; this.noiseCreatePending = false; this.noiseCreateDrag = null; this._noiseDrag = null;
    this.cb.onNoiseEdit?.(false); this.cb.onNoiseButtons?.(); this._needFrame = true;
  }
  currentNoiseCornerXY() {
    const a = this.noiseAreas[this.noiseEditIndex]; if (!a) return [0, 0];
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
    if (!k) { const r = rc || noiseRectAt(a, t); k = { timeMs: t, left: r[0], bottom: r[1], right: r[2], top: r[3] }; a.rectKeys.push(k); a.rectKeys.sort((x, y) => x.timeMs - y.timeMs); }
    return k;
  }
  addNoiseKeyframe() {
    const a = this.noiseAreas[this.noiseEditIndex]; if (!a) return;
    this.beginTx(); this._ensureNoiseRectKeys(a);
    const t = Math.round(this.getNow()); const rc = noiseRectAt(a, t);
    a.rectKeys = a.rectKeys.filter((k) => k.timeMs !== t).concat([{ timeMs: t, left: rc[0], bottom: rc[1], right: rc[2], top: rc[3] }]).sort((x, y) => x.timeMs - y.timeMs);
    a.dirty = true; a.tracks = {}; this.touch(); this.endTx(); this.cb.onNoiseInfo?.(a, this.noiseCorner); this.invalidate();
  }
  setNoiseCornerX(v) {
    const a = this.noiseAreas[this.noiseEditIndex]; if (!a || !Number.isFinite(v)) return;
    this.beginTx(); this._ensureNoiseRectKeys(a);
    const t = Math.round(this.getNow());
    const k = this._noiseKeyAt(a, t);
    if (this.noiseCorner === 0 || this.noiseCorner === 2) k.left = Math.min(v, k.right - 1); else k.right = Math.max(v, k.left + 1);
    a.dirty = true; this.touch(); this.endTx(); this.cb.onNoiseInfo?.(a, this.noiseCorner); this.invalidate();
  }
  setNoiseCornerY(v) {
    const a = this.noiseAreas[this.noiseEditIndex]; if (!a || !Number.isFinite(v)) return;
    this.beginTx(); this._ensureNoiseRectKeys(a);
    const t = Math.round(this.getNow());
    const k = this._noiseKeyAt(a, t);
    if (this.noiseCorner < 2) k.top = Math.max(v, k.bottom + 1); else k.bottom = Math.min(v, k.top - 1);
    a.dirty = true; this.touch(); this.endTx(); this.cb.onNoiseInfo?.(a, this.noiseCorner); this.invalidate();
  }
  toggleNoiseVisible() { const a = this.noiseAreas[this.noiseEditIndex]; if (!a) return; a.visible = a.visible === false; a.dirty = true; this.touch(); this.cb.onNoiseInfo?.(a, this.noiseCorner); this.invalidate(); }
  toggleNoiseWarning() { const a = this.noiseAreas[this.noiseEditIndex]; if (!a) return; a.warning = !a.warning; a.dirty = true; this.touch(); this.cb.onNoiseInfo?.(a, this.noiseCorner); this.invalidate(); }
  selectNoiseCorner(c) { this.noiseCorner = c; this.cb.onNoiseButtons?.(); this.cb.onNoiseInfo?.(this.noiseAreas[this.noiseEditIndex], c); this._needFrame = true; }
  copyNoiseArea(index) {
    const src = this.noiseAreas[index]; if (!src) return -1;
    const c = makeNoiseArea({ ...deepClone(src), name: (src.name || '噪域') + ' 副本', dirty: true, raw: null });
    this.withUndo(() => { this.noiseAreas.splice(index + 1, 0, c); });
    this.cb.onLinesChanged?.(); this.invalidate(); return index + 1;
  }
  removeNoiseArea(index) {
    if (!this.noiseAreas[index]) return;
    this.withUndo(() => { this.noiseAreas.splice(index, 1); if (this.noiseEditIndex === index) { this.stopNoiseEdit(); } else if (this.noiseEditIndex > index) this.noiseEditIndex--; });
    this.cb.onLinesChanged?.(); this.invalidate();
  }
  renameNoiseArea(index, name) {
    const a = this.noiseAreas[index]; if (!a) return;
    this.withUndo(() => { a.name = String(name || ''); a.dirty = true; }); this.cb.onLinesChanged?.(); this.invalidate();
  }
  /** 在画布上拖出一个新噪域（长按页脚「＋ 新建噪域」后进入） */
  beginNoiseCreate() {
    if (this.lineEditActive) this.closeLineEdit();
    this.stopNoiseEdit();
    this.noiseCreatePending = true; this.noiseCreateDrag = null;
    this.cb.onNoiseEdit?.(false); this.cb.onInfo?.();
    this.invalidate();
  }
  _screenToWorld(x, y) {
    const cw = chartWidthPx(W, H), chH = cw * 9 / 16;
    return [(x - W / 2) / (cw / 1350), (H / 2 - y) / (chH / 900)];
  }
  _noiseCreateDown(x, y, now) { this.noiseCreateDrag = { x0: x, y0: y, x1: x, y1: y }; }
  _noiseCreateMove(x, y) { if (this.noiseCreateDrag) { this.noiseCreateDrag.x1 = x; this.noiseCreateDrag.y1 = y; this._needFrame = true; } }
  _noiseCreateUp(x, y, now) {
    const d = this.noiseCreateDrag; this.noiseCreateDrag = null; this.noiseCreatePending = false;
    if (!d) return;
    const x0 = Math.min(d.x0, x), x1 = Math.max(d.x0, x), y0 = Math.min(d.y0, y), y1 = Math.max(d.y0, y);
    if (x1 - x0 < dp(10) || y1 - y0 < dp(10)) { this.invalidate(); return; }
    const [wl, wt] = this._screenToWorld(x0, y0), [wr, wb] = this._screenToWorld(x1, y1);
    const t = Math.round(now);
    const a = makeNoiseArea({
      name: `噪域 ${this.noiseAreas.length + 1}`, left: wl, bottom: wb, right: wr, top: wt,
      appearMs: t, disappearMs: Infinity, intervals: [{ startMs: t, endMs: 9e15, readyFlash: 0.5 }],
      rectKeys: [{ timeMs: t, left: wl, bottom: wb, right: wr, top: wt }], visible: true, warning: false, dirty: true, raw: null,
    });
    this.withUndo(() => { this.noiseAreas.push(a); });
    this.cb.onLinesChanged?.();
    this.focusNoiseForEdit(this.noiseAreas.length - 1);
  }
  /** 噪域编辑模式下的画布手势：拖四角 / 拖整块 / 点空白退出 */
  _noiseEditDown(x, y, now) {
    const a = this.noiseAreas[this.noiseEditIndex]; if (!a) { this.stopNoiseEdit(); return; }
    const sm = noiseSample(a, now, W, H);
    const cornerMap = [0, 1, 3, 2]; // UI 顺序 左上/右上/左下/右下 → sample 角序 TL/TR/BR/BL
    let hitCorner = -1, best = dp(46);
    if (sm) for (let c = 0; c < 4; c++) { const idx = cornerMap[c]; const d = Math.hypot(x - sm.xs[idx], y - sm.ys[idx]); if (d < best) { best = d; hitCorner = c; } }
    if (hitCorner >= 0) {
      this.noiseCorner = hitCorner;
      const [wx, wy] = this._screenToWorld(x, y);
      this._noiseDrag = { mode: 'corner', corner: hitCorner, ox: wx - (hitCorner === 0 || hitCorner === 2 ? (sm.l) : sm.r), oy: wy - (hitCorner < 2 ? sm.t : sm.b), startX: x, startY: y };
      this.beginTx();
      this.cb.onNoiseButtons?.(); this.cb.onNoiseInfo?.(a, hitCorner);
      return;
    }
    if (sm && noiseSampleContains(sm, x, y)) {
      const [wx, wy] = this._screenToWorld(x, y);
      this._noiseDrag = { mode: 'move', corner: 0, start: [wx, wy], rect: noiseRectAt(a, now) };
      this.beginTx();
      return;
    }
    this.stopNoiseEdit();
  }
  _noiseEditMove(x, y, now) {
    const a = this.noiseAreas[this.noiseEditIndex]; const d = this._noiseDrag; if (!a || !d) return;
    const [wx, wy] = this._screenToWorld(x, y);
    this._ensureNoiseRectKeys(a);
    const t = Math.round(now); const k = this._noiseKeyAt(a, t);
    if (d.mode === 'corner') {
      const c = d.corner;
      if (c === 0 || c === 2) k.left = Math.min(wx, k.right - 2); else k.right = Math.max(wx, k.left + 2);
      if (c < 2) k.top = Math.max(wy, k.bottom + 2); else k.bottom = Math.min(wy, k.top - 2);
      this.noiseCorner = c;
    } else {
      const dx = wx - d.start[0], dy = wy - d.start[1];
      k.left = d.rect[0] + dx; k.right = d.rect[2] + dx; k.bottom = d.rect[1] + dy; k.top = d.rect[3] + dy;
    }
    a.dirty = true; this.touch(); this.cb.onNoiseInfo?.(a, this.noiseCorner); this._needFrame = true;
  }
  _noiseEditUp() {
    if (this._noiseDrag) { this._noiseDrag = null; this.endTx(); }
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
    if (!this.noiseAreas.length) { if (this.noiseJams.size) this.noiseJams.clear(); return; }
    let added = false;
    for (const [id, f] of this.fingers) {
      if (!f || !f.down) { this.noiseJams.delete(id); continue; }
      if (this.noiseJams.has(id)) continue;
      const a = noiseJammedAt(this.noiseAreas, f.x, f.y, now, W, H);
      if (a) { this.noiseJams.add(id); added = true; }
    }
    if (added) this._onNoiseJam(now);
  }
  _onNoiseJam(now) {
    try { this.audio.playJam?.(); this.audio.duck?.(320); } catch (_) {}
    this.jamShakeUntil = performance.now() + 280;
    this._needFrame = true;
  }
  /** 手指是否被噪域掐住（手动打歌用） */
  _fingerJammed(id) { return this.noiseJams.has(id); }

  // ================================================================ 渲染主循环
  _kick() {
    if (this._raf != null) return;
    this._raf = requestAnimationFrame(this._boundLoop);
  }
  _loop(t) {
    this._raf = null;
    const perf = performance.now();
    const playing = this.audio.playing;
    // 结束检测
    if (this.playMode && !this.editMode && this.audio.isEnded(perf)) {
      if (!this._playEnded) { this._playEnded = true; this.cb.onPlayEnd?.(); }
    }
    this._tickLongPress(perf);
    this._edgeScrollTick(perf);
    if (this._needFrame || playing || this.playMode || this.finger || this.boxActive || this.hitFx.length || this.audio.playing) {
      this._needFrame = false;
      this.render(perf);
    }
    // 打歌/播放/手指按着/特效未消散/框选膨胀 → 继续请求下一帧
    const needMore = playing || this.playMode || this.finger || this.boxActive || this.edgeScrollSpeed !== 0 || this.hitFx.length > 0 || this.holdFx.length > 0 || this.manualHold.size > 0 || performance.now() < this.jamShakeUntil;
    if (needMore) this._kick();
  }
  render(perf = performance.now()) {
    const ctx = this.ctx;
    const s = this._backingScale || 1;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#14161E'; ctx.fillRect(0, 0, W, H);
    // 噪域断触震屏
    const shakeLeft = this.jamShakeUntil - performance.now();
    if (shakeLeft > 0) { const amp = dp(5) * (shakeLeft / 280); ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp); }
    if (!this.lines.length) return;
    const now = this.getNow(perf);
    const realMs = perf;

    // 打歌：先判定再画（同一帧消失）
    if (this.playMode && !this.editMode) this.tick(now, perf);

    // 背景
    const useBlur = this.playMode && !this.editMode;
    const bg = useBlur && this.bgBlur ? this.bgBlur : this.bgImage;
    if (bg) {
      const iw = bg.naturalWidth || bg.width, ih = bg.naturalHeight || bg.height;
      const sc = Math.max(W / iw, H / ih), dw = iw * sc, dh = ih * sc;
      ctx.drawImage(bg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
    }

    // 视频背景（全屏，从各自的开始时间播放）
    this._drawVideos(ctx, now, useBlur);

    // 噪域编辑视图变换（简化：不缩放；保持与普通一致）
    const active = this.activeLine;
    const pxPerMs = this.pxPerMsAt(active, now);
    const cellW = W / Math.max(1, this.meta.vLines || 8);
    const noteW = noteWidthPx(W, H);
    const cMs = this.cellMs();
    const frame = this.frameOf(active, now);
    const judgeY = frame[1];
    const showH = this.gridMode === 0 || this.gridMode === 2, showV = this.gridMode === 1 || this.gridMode === 2;

    // 制作线：横线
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
        if (this.hGridRotate) { ctx.translate(frame[0], judgeY); ctx.rotate(-frame[2] * Math.PI / 180); }
        const drawHLine = (yy, gi, labelX) => {
          const rem = ((gi % hl) + hl) % hl;
          const isBeat = rem === 0;
          if (isBeat) {
            const beatNo = Math.floor(gi / hl);
            if (beatNo >= 0 && showBeatLabels) {
              ctx.font = `${dp(12)}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
              ctx.lineWidth = dp(3); ctx.strokeStyle = 'rgba(0,0,0,0.867)'; ctx.strokeText(String(beatNo), labelX, yy);
              ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText(String(beatNo), labelX, yy);
            }
            ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = dp(3);
          } else { ctx.strokeStyle = 'rgba(255,255,255,0.102)'; ctx.lineWidth = dp(1.5); }
          ctx.beginPath(); ctx.moveTo(this.hGridRotate ? -W * 1.6 : 0, yy); ctx.lineTo(this.hGridRotate ? W * 1.6 : W, yy); ctx.stroke();
        };
        if (this.hGridRotate) {
          const half = W * 1.6;
          let gi = Math.floor(gi0 / step) * step;
          let yy = (now - off - gi * cMs) * pxPerMs;
          while (yy < H * 1.28) { drawHLine(yy, gi, -half + dp(5)); gi -= step; yy += stepPx; }
          gi = Math.floor(gi0 / step) * step + step; yy = (now - off - gi * cMs) * pxPerMs;
          while (yy > -H * 1.28) { drawHLine(yy, gi, -half + dp(5)); gi += step; yy -= stepPx; }
        } else {
          let gi = Math.floor(gi0 / step) * step;
          let yy = judgeY + (now - off - gi * cMs) * pxPerMs;
          while (yy < H + 10) { drawHLine(yy, gi, dp(5)); gi -= step; yy += stepPx; }
          gi = Math.floor(gi0 / step) * step + step; yy = judgeY + (now - off - gi * cMs) * pxPerMs;
          while (yy > -10) { drawHLine(yy, gi, dp(5)); gi += step; yy -= stepPx; }
        }
        ctx.restore();
      }
    }

    // 噪域：打歌层（简化：仅画原始区域，含激活的用红色）
    if (this.playMode && this.noiseAreas.length) this._drawNoise(ctx, now, true);

    // 上下遮罩带子
    const topH = this.hideBars ? 0 : (this._maskTopH || 0), botH = this.hideBars ? 0 : (this._maskBotH || 0);
    this._drawMaskBands(ctx, topH, botH);

    // 音符淡化其它线
    const multi = this.lines.length > 1;
    const dhAll = (this.playMode || this.editDoubleHint) && this.notes.length <= 5000 ? this._computeDoubleHints(now) : null;
    const dimOthers = this.editMode && !this.playMode && (!this.highlightAllLines || this.panelOpen);

    for (let li = 0; li < this.lines.length; li++) {
      const l = this.lines[li];
      const lf = this.frameOf(l, now), lcX = lf[0], lcY = lf[1], rot = lf[2];
      const sc = this.scaleOf(l, now, [1, 1]);
      const isActive = l.id === this.activeLineId;
      const dimmed = dimOthers && !isActive;
      const editingThis = this.lineEditActive && isActive;
      const cAt = colorAt(l, now);
      let lineColor = '#ffffff';
      if (editingThis) lineColor = '#FFEB3B';
      else if (cAt !== null) lineColor = '#' + (0x1000000 | cAt).toString(16).slice(1);
      else if (!this.editMode || isActive) lineColor = '#ffffff';
      else if (dimmed) lineColor = 'rgba(255,255,255,0.267)';
      else lineColor = 'rgba(255,255,255,0.6)';
      const lineScaled = Math.abs(sc[1] - 1) > 1e-4;
      const worldStroke = lineScaled ? 0.0076 : 0.01;
      const strokeW = worldStroke * (lineScaled ? Math.abs(sc[1]) : 1) * (H / 2);
      const lineA = alphaAt(l, now);
      const lineHiddenByNeg = this.playMode && lineA < 0;
      const coverLine = l.cover && !lineHiddenByNeg;
      if (coverLine) this._drawNotesOfLine(ctx, l, now, noteW, lcX, lcY, rot, dhAll, dimmed);
      const aMul = clamp(lineA, 0, 1) * (dimmed && cAt !== null ? 0.27 : 1);
      const lineAlpha = clamp(aMul, 0, 1);
      ctx.save();
      ctx.translate(lcX, lcY); ctx.rotate(-rot * Math.PI / 180);
      if (lineA > 0.004 && lineAlpha > 0.001) {
        ctx.globalAlpha = lineAlpha;
        const kind = lineKind(l);
        if (kind === 'Image') {
          const im = this.lineTexImages.get(l.texture);
          const k = W / 1350;
          if (im) {
            const iw = im.naturalWidth * sc[0] * k, ih = im.naturalHeight * sc[1] * k;
            ctx.globalAlpha = lineAlpha * (dimmed ? 0.3 : 1);
            ctx.drawImage(im, -iw / 2, -ih / 2, iw, ih);
          } else {
            ctx.globalAlpha = lineAlpha; ctx.strokeStyle = 'rgba(255,152,0,0.533)'; ctx.lineWidth = dp(2); ctx.strokeRect(-dp(160), -dp(90), dp(320), dp(180));
          }
        } else if (kind === 'Text') {
          const k = W / 1350;
          const size = Math.max(dp(6), 50 * sc[1] * k);
          const txt = textAt(l, now);
          if (txt) {
            ctx.font = `${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = cAt !== null ? '#' + (0x1000000 | cAt).toString(16).slice(1) : '#ffffff';
            ctx.globalAlpha = lineAlpha * (dimmed ? 0.3 : 1);
            const sx = Math.abs(sc[1]) > 1e-5 ? clamp(sc[0] / sc[1], 0.05, 20) : 1;
            const st = textFxState(l.textEnterFx, l.textExitFx, l.textEnterMs, l.textExitMs, now, 0, this.durationMs() || 60000, txt.length, this.durationMs() || 60000);
            if (st[0] > 0 && st[1] > 0) {
              ctx.save(); ctx.scale(sx, 1); ctx.globalAlpha = lineAlpha * (dimmed ? 0.3 : 1) * st[1];
              ctx.fillText(txt.substring(0, st[0]), 0, 0); ctx.restore();
            }
          }
        } else {
          const halfLen = this._halfLen(lcX, lcY, rot) + strokeW;
          ctx.strokeStyle = lineColor; ctx.lineWidth = strokeW; ctx.lineCap = 'butt';
          ctx.beginPath(); ctx.moveTo(-halfLen, 0); ctx.lineTo(halfLen, 0); ctx.stroke();
        }
      }
      // 竖线刻度 + 竖向放置线
      if (this.gridMode !== 3 && lineKind(l) === 'Normal') {
        const tickA = !this.editMode ? 26 : isActive ? 50 : dimmed ? 16 : 26;
        ctx.globalAlpha = 1; ctx.strokeStyle = `rgba(255,255,255,${(tickA / 255).toFixed(3)})`;
        ctx.lineWidth = dp(2);
        ctx.beginPath();
        for (let k = 1; k < (this.meta.vLines || 8); k++) { const xx = cellW * k - W / 2; ctx.moveTo(xx, -dp(16)); ctx.lineTo(xx, dp(16)); }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.392)'; ctx.lineWidth = dp(2);
        ctx.beginPath(); ctx.moveTo(0, -dp(12)); ctx.lineTo(0, dp(12)); ctx.stroke();
        if (showV && this.editMode && (this.placeLinesAll || isActive)) {
          ctx.strokeStyle = 'rgba(255,255,255,0.125)'; ctx.lineWidth = dp(1.5);
          const cover = H * 1.2; ctx.beginPath();
          for (let k = 1; k < (this.meta.vLines || 8); k++) { const xx = cellW * k - W / 2; ctx.moveTo(xx, -cover); ctx.lineTo(xx, cover); }
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      // 多条线时标号
      if (multi && this.editMode) {
        ctx.font = `${dp(11)}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = isActive ? '#00E5FF' : dimmed ? 'rgba(255,255,255,0.251)' : 'rgba(255,255,255,0.502)';
        ctx.fillText('L' + li, lcX + dp(6), lcY - dp(10));
      }
      if (!lineHiddenByNeg && !coverLine) this._drawNotesOfLine(ctx, l, now, noteW, lcX, lcY, rot, dhAll, dimmed);
    }
    ctx.globalAlpha = 1;

    // 判定线编辑 UI
    if (this.lineEditActive) this._drawLineEditUi(ctx, now);

    // 编辑辅助：长按膨胀 / 框选 / 第四次长条预览
    if (this.editMode) {
      if (this.boxActive) {
        const p = clamp((realMs - this.boxStartedAt) / 300, 0, 1);
        const size = dp(150) * p;
        ctx.strokeStyle = 'rgba(255,255,255,0.867)'; ctx.lineWidth = dp(2.5);
        this._roundRect(ctx, this.boxX0 - size / 2, this.boxY0 - size / 2, size, size, dp(14) * p); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${(50 * (1 - p / 2) / 255).toFixed(3)})`; this._roundRect(ctx, this.boxX0 - size / 2, this.boxY0 - size / 2, size, size, dp(14) * p); ctx.fill();
      } else if (this.selectingBox) {
        const rx0 = Math.min(this.boxX0, this.boxX1), ry0 = Math.min(this.boxY0, this.boxY1), rx1 = Math.max(this.boxX0, this.boxX1), ry1 = Math.max(this.boxY0, this.boxY1);
        ctx.fillStyle = 'rgba(255,255,255,0.251)'; ctx.fillRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = dp(2.5); ctx.strokeRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
      }
      const f = this.finger;
      if (this.pass === 4 && f && f.active && f.mode === 1 && !this.lineEditActive) {
        const halfW = noteW * 0.6, ph = noteW * 0.5, y1 = f.downY, y2 = f.curY;
        if (Math.abs(y2 - y1) < dp(6)) {
          ctx.strokeStyle = 'rgba(255,255,255,0.667)'; ctx.lineWidth = dp(2); this._roundRect(ctx, f.downX - halfW, y1 - dp(10), halfW * 2, dp(20), dp(4)); ctx.stroke();
        } else {
          const hold = this.assets.hold;
          ctx.globalAlpha = 110 / 255; if (hold) ctx.drawImage(hold, f.downX - ph, Math.min(y1, y2), ph * 2, Math.abs(y2 - y1)); ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(255,255,255,0.667)';
          ctx.fillRect(f.downX - halfW, y1 - dp(2), halfW * 2, dp(4)); ctx.fillRect(f.downX - halfW, y2 - dp(2), halfW * 2, dp(4));
        }
      }
    }

    // 打击特效
    this._drawHitFx(ctx, realMs);

    // 手动模式手指光圈
    if (!this.editMode && this.manualPlay) {
      for (const f of this.fingers.values()) {
        if (!f.down) continue;
        const pulse = 0.5 + 0.5 * Math.sin(realMs / 110);
        ctx.fillStyle = 'rgba(0,229,255,0.188)'; ctx.beginPath(); ctx.arc(f.x, f.y, dp(34) + dp(6) * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,229,255,0.8)'; ctx.lineWidth = dp(2.5); ctx.beginPath(); ctx.arc(f.x, f.y, dp(22), 0, Math.PI * 2); ctx.stroke();
      }
    }

    // 噪域（编辑模式）
    if (!this.playMode && (this.noiseOverlay || this.noiseEditActive || this.noiseEditIndex >= 0) && this.noiseAreas.length) this._drawNoise(ctx, now, false);

    // HUD（打歌）
    if (this.playMode && !this.editMode) this._drawHud(ctx, now);

    ctx.globalAlpha = 1;
    // 异象 effects（打歌时渲染 Phira 预设；编辑界面不渲染）
    if (this.playMode && !this.editMode && this.effects.length) this._applyEffects(ctx, now, s);
  }


  _roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  _halfLen(lcX, lcY, rot) {
    const a = -rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const d = (x, y) => Math.abs((x - lcX) * c + (y - lcY) * s);
    return Math.max(1, d(0, 0), d(W, 0), d(0, H), d(W, H));
  }
  _drawMaskBands(ctx, topH, botH) {
    if (topH <= 1 && botH <= 1) return;
    const tail = dp(14), edge = 'rgba(0,0,0,0.784)', inner = 'rgba(0,0,0,0.6)';
    if (topH > 1) {
      const end = topH + tail, inn = clamp(topH / end, 0.05, 0.95);
      const g = ctx.createLinearGradient(0, 0, 0, end); g.addColorStop(0, edge); g.addColorStop(inn * 0.55, inner); g.addColorStop(inn, inner); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, end);
    }
    if (botH > 1) {
      const end = botH + tail, inn = clamp(botH / end, 0.05, 0.95);
      const g = ctx.createLinearGradient(0, H - end, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1 - inn, inner); g.addColorStop(1 - inn * 0.55, inner); g.addColorStop(1, edge);
      ctx.fillStyle = g; ctx.fillRect(0, H - end, W, end);
    }
  }
  _maskDimMul(sy) {
    const topH = this.hideBars ? 0 : (this._maskTopH || 0), botH = this.hideBars ? 0 : (this._maskBotH || 0);
    if (topH > 1 && sy < topH) return 0.5 + 0.5 * clamp(sy / topH, 0, 1);
    if (botH > 1) { const y0 = H - botH; if (sy > y0) return 1 - 0.5 * clamp((sy - y0) / botH, 0, 1); }
    return 1;
  }
  _computeDoubleHints(now) {
    const n = this.notes.length; const mark = new Array(n).fill(false);
    const order = this._initOrder(); const span = Math.round(H / Math.max(0.001, this.pxPerMsBase()) / Math.max(0.1, speedAt(this.activeLine, now))) + 1000;
    const from = now - span, to = now + span, win = Math.round(this.cellMs() * 0.5);
    const live = [];
    for (let k = this.lowerBound(order, from); k < order.length; k++) {
      const i = order[k], note = this.notes[i]; if (note.startMs > to) break;
      if (!note.fake && (!this.playMode || !this.judged.has(i))) live.push(i);
    }
    let j = 1;
    for (let a = 0; a < live.length; a++) {
      if (j <= a) j = a + 1; const ta = this.notes[live[a]].startMs;
      while (j < live.length && this.notes[live[j]].startMs - ta <= win) { mark[live[a]] = true; mark[live[j]] = true; j++; }
    }
    return mark;
  }
  _visibleRange(l, now) {
    const minSpd = this._minPositiveSpeed(l);
    const tr = speedTrackOf(l);
    let neg = false; for (let i = 0; i < tr.times.length; i++) if (tr.s0[i] < 0 || tr.s1[i] < 0) neg = true;
    if (minSpd <= 1e-4 || neg) return [0, this.getIndex(l.id).length];
    const base = this.pxPerMsBase();
    const span = Math.ceil(H * 2.4 / (base * minSpd)) + 2500;
    const idx = this.getIndex(l.id);
    const holdBack = (this._holdBackMap && this._holdBackMap.get(l.id)) || 0;
    // 只在音符较多时二分；小列表线性也无所谓
    const from = Math.max(0, this.lowerBound(idx, now - span - holdBack) - 1);
    const to = Math.min(idx.length, this.upperBound(idx, now + span) + 1);
    return [from, to];
  }
  _drawNotesOfLine(ctx, l, now, cellW, lcX, lcY, rot, dh, dimmed) {
    const idx = this.getIndex(l.id); if (!idx.length) return;
    const [from, to] = this._visibleRange(l, now);
    const ov = this.getOverlap(); const sel = this.editMode ? this.selected : null;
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
      if (needBlue || needGreen || isSel || (tilt && this.overlapFrame && !this.playMode)) {
        const pos = this.noteScreenPos(n, now, lcX, lcY, rot);
        const fh = this._noteFrameHalf(n, l, now, cellW, !!(dh && dh[i]));
        const fRot = -rot + (n.above ? 0 : 180) + (tilt ? 45 : 0);
        // outer/inner
        const hs = (p, h, rr, color, lw) => { ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(rr * Math.PI / 180); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.strokeRect(-h[0], -h[1], h[0] * 2, h[1] * 2); ctx.restore(); };
        if (needBlue || needGreen) {
          const fs = dp(2.5);
          hs(pos, [fh[0] + fs, fh[1] + fs], fRot, needBlue ? '#00B0FF' : '#00E676', dp(3));
          hs(pos, fh, fRot, needBlue && needGreen ? '#00B0FF' : needBlue ? '#00B0FF' : '#00E676', dp(3));
        }
        if (isSel) hs(pos, fh, fRot, '#FF5252', dp(2.5));
        if (tilt && this.overlapFrame && !this.playMode && !isSel) hs(pos, fh, fRot, '#FF9800', dp(2.5));
      }
    }
  }
  _noteFrameHalf(n, l, now, cellW, isDouble) {
    const cw = cellW * (n.size ?? 1) * ctrlSizeOf(l, n, now);
    const mh = isDouble || this.playMode ? (this.mhScale[n.type] || 1) : 1;
    const nw = cw * mh;
    let hh = nw * 0.12;
    if (n.type === 1) hh = nw * 100 / 998; else if (n.type === 3) hh = nw * 172 / 998; else if (n.type === 4) hh = nw * 50 / 948;
    else { const y0 = this.localY(l, n, n.startMs, now), y1 = this.localY(l, n, n.endMs, now); hh = Math.max(Math.abs(y0 - y1) / 2, dp(4.5)); return [Math.max(1, nw / 2) + dp(4), hh + dp(4)]; }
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
    if ((n.visibleTime ?? 999999) < n.startMs / 1000) {
      const full = n.startMs - ((n.visibleTime ?? 0) * 1000);
      if (full > 0) aMul *= clamp(now / full, 0, 1);
    }
    const finalA = clamp(alphaMul * aMul, 0, 1);
    if (finalA <= 0.001) return;
    const x = n.posX * W / 2 * xFac;
    // 横向剔除 + 遮罩降亮度
    const hw = cw2 * 1.6, ra = -rotDeg * Math.PI / 180, c = Math.cos(ra), s = Math.sin(ra);
    const sx0 = lcX + (x - hw) * c - yStart * s, sx1 = lcX + (x + hw) * c - yStart * s;
    const pad = W * 0.25;
    if (Math.max(sx0, sx1) < -pad || Math.min(sx0, sx1) > W + pad) return;
    const sy = lcY + x * s + yStart * c;
    const dimMul = this._maskDimMul(sy);
    const drawA = clamp(finalA * dimMul, 0, 1);

    ctx.save(); ctx.translate(lcX, lcY); ctx.rotate(-rotDeg * Math.PI / 180); ctx.globalAlpha = drawA;
    let img = null, nw = cw2, nh = 1, xd = x, yd = yStart;
    if (n.type === 1) {
      img = (isDouble ? this.assets.click_mh : null) || this.assets.click;
      if (isDouble) nw = cw2 * (this.mhScale[1] || 1);
      nh = nw * (img ? img.naturalHeight / img.naturalWidth : 100 / 998);
      if (!n.above) { ctx.translate(x, yStart); ctx.rotate(Math.PI); ctx.translate(-x, -yStart); }
      if (tilt) { ctx.translate(x, yStart); ctx.rotate(Math.PI / 4); ctx.translate(-x, -yStart); }
      if (n.tint >= 0) img = this.getTintedSprite(img, n.tint);
      if (img) ctx.drawImage(img, x - nw / 2, yStart - nh / 2, nw, nh);
    } else if (n.type === 3) {
      img = (isDouble ? this.assets.flick_mh : null) || this.assets.flick;
      if (isDouble) nw = cw2 * (this.mhScale[3] || 1);
      nh = nw * (img ? img.naturalHeight / img.naturalWidth : 172 / 998);
      if (!n.above) { ctx.translate(x, yStart); ctx.rotate(Math.PI); ctx.translate(-x, -yStart); }
      if (tilt) { ctx.translate(x, yStart); ctx.rotate(Math.PI / 4); ctx.translate(-x, -yStart); }
      if (n.tint >= 0) img = this.getTintedSprite(img, n.tint);
      if (img) ctx.drawImage(img, x - nw / 2, yStart - nh / 2, nw, nh);
    } else if (n.type === 4) {
      img = (isDouble ? this.assets.drag_mh : null) || this.assets.drag;
      if (isDouble) nw = cw2 * (this.mhScale[4] || 1);
      nh = nw * (img ? img.naturalHeight / img.naturalWidth : 50 / 948);
      if (!n.above) { ctx.translate(x, yStart); ctx.rotate(Math.PI); ctx.translate(-x, -yStart); }
      if (tilt) { ctx.translate(x, yStart); ctx.rotate(Math.PI / 4); ctx.translate(-x, -yStart); }
      if (n.tint >= 0) img = this.getTintedSprite(img, n.tint);
      if (img) ctx.drawImage(img, x - nw / 2, yStart - nh / 2, nw, nh);
    } else {
      img = (isDouble ? this.assets.hold_mh : null) || this.assets.hold;
      let top = Math.min(yStart, yEnd), bot = Math.max(yStart, yEnd);
      if (bot - top < dp(9)) { const mid = (top + bot) / 2; top = mid - dp(4.5); bot = mid + dp(4.5); }
      if (this.playMode) { if (n.above) bot = Math.min(bot, 0); else top = Math.max(top, 0); }
      const bw = cw2 * (isDouble ? (this.mhScale[2] || 1) : 1);
      if (bot > top + 0.5) {
        if (!n.above) { ctx.translate(x, (top + bot) / 2); ctx.rotate(Math.PI); ctx.translate(-x, -(top + bot) / 2); }
        if (tilt) { ctx.translate(x, (top + bot) / 2); ctx.rotate(Math.PI / 4); ctx.translate(-x, -(top + bot) / 2); }
        if (n.tint >= 0) img = this.getTintedSprite(img, n.tint);
        if (img) ctx.drawImage(img, x - bw / 2, top, bw, bot - top);
      }
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  _drawHitFx(ctx, realMs) {
    if (!this.hitFx.length) return;
    const sheet = this.sheets.hitFx; if (!sheet) return;
    const COLS = this.hitFxCols || HIT_FX_COLS, ROWS = this.hitFxRows || HIT_FX_ROWS, DUR = this.hitFxDuration || HIT_FX_DUR;
    const fw = sheet.naturalWidth / COLS, fh = sheet.naturalHeight / ROWS, total = COLS * ROWS;
    const size = dp(150) * (this.hitFxScale || HIT_FX_SCALE);
    for (let k = this.hitFx.length - 1; k >= 0; k--) {
      const fx = this.hitFx[k], age = realMs - fx.at;
      if (age > DUR) { this.hitFx.splice(k, 1); continue; }
      if (age < 0) continue;
      const idx = clamp(Math.floor(age * total / DUR), 0, total - 1);
      const col = idx % COLS, row = Math.floor(idx / COLS);
      const im = fx.tier === 0 ? (this.sheets.hitFxPerfect || sheet) : (this.sheets.hitFxGood || sheet);
      ctx.globalAlpha = 1;
      ctx.drawImage(im, col * fw, row * fh, fw, fh, fx.x - size / 2, fx.y - size / 2, size, size);
    }
    // 长条持续特效
    if (this.playMode && this.holdFx.length) {
      const now = this.getNow();
      for (let k = this.holdFx.length - 1; k >= 0; k--) {
        const h = this.holdFx[k]; const n = this.notes[h.idx];
        if (!n || now > h.untilMs) { this.holdFx.splice(k, 1); continue; }
        if (!this.manualHold.has(h.idx) && this.manualPlay) continue;
        const l = this.lineOf(n), f = this.frameOf(l, now);
        const a = -f[2] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        const xl = n.posX * W / 2 * noteXFactor(l, n, now);
        const px = f[0] + xl * c, py = f[1] + xl * s;
        const pulse = 0.82 + 0.18 * Math.sin(now / 160);
        const size = dp(150) * (this.hitFxScale || HIT_FX_SCALE) * pulse, idx = Math.floor(total / 2), col = idx % COLS, row = Math.floor(idx / COLS);
        const im = h.tier === 0 ? (this.sheets.hitFxPerfect || sheet) : (this.sheets.hitFxGood || sheet);
        ctx.globalAlpha = 215 / 255;
        ctx.drawImage(im, col * fw, row * fh, fw, fh, px - size / 2, py - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    }
  }
  _drawNoise(ctx, now, play) {
    if (!this.noiseAreas.length) return;
    let count = 0;
    // 时间索引：只遍历「此刻可能在画面上」的噪域（对齐 Android NoiseTimeIndex），不再每帧全量扫
    const idx = this._noiseIndex;
    idx.build(this.noiseAreas);
    const cand = idx.query(now);
    for (let ci = 0; ci < cand.length; ci++) {
      const i = cand[ci];
      const a = this.noiseAreas[i];
      if (!a || a.visible === false) continue;
      if (!noiseAlive(a, now)) { if (play) continue; }
      const sm = noiseSample(a, now, W, H); if (!sm) continue;
      const xs = sm.xs, ys = sm.ys;
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      if (maxX < 0 || minX > W || maxY < 0 || minY > H) continue;
      if (++count > 240) break;
      const intensity = play ? sm.intensity : (noiseActive(a, now) ? 1 : 0);
      const active = play && sm.active;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(xs[0], ys[0]); for (let k = 1; k < 4; k++) ctx.lineTo(xs[k], ys[k]); ctx.closePath();
      if (active) {
        ctx.fillStyle = `rgba(255,40,40,${(0.16 + 0.12 * intensity).toFixed(3)})`; ctx.fill();
        // 红色像素块（限制数量，避免大区域拖慢）
        ctx.save(); ctx.clip();
        const bw = Math.max(6, (maxX - minX) / 22), bh = Math.max(6, (maxY - minY) / 12);
        for (let gx = minX; gx < maxX; gx += bw) for (let gy = minY; gy < maxY; gy += bh) {
          const h = Math.abs(Math.sin((gx * 12.9898 + gy * 78.233 + i * 31.7) * 0.7));
          if (h > 0.62) { ctx.fillStyle = h > 0.86 ? 'rgba(255,60,60,0.55)' : 'rgba(40,0,0,0.45)'; ctx.fillRect(gx, gy, bw - 1, bh - 1); }
        }
        ctx.restore();
        ctx.shadowColor = 'rgba(255,40,40,0.9)'; ctx.shadowBlur = dp(14);
        ctx.strokeStyle = `rgba(255,70,70,${(0.65 + 0.3 * intensity).toFixed(3)})`;
      } else {
        ctx.fillStyle = a.warning ? 'rgba(255,179,64,0.08)' : `rgba(120,160,255,${(0.05 + 0.25 * intensity).toFixed(3)})`; ctx.fill();
        ctx.strokeStyle = a.warning ? 'rgba(255,179,64,0.7)' : (intensity > 0 ? `rgba(255,150,150,${(0.4 + 0.5 * intensity).toFixed(3)})` : 'rgba(150,190,255,0.55)');
      }
      ctx.lineWidth = play ? dp(2) : dp(1.5); ctx.setLineDash(play ? [] : [dp(6), dp(4)]);
      ctx.stroke(); ctx.setLineDash([]); ctx.restore();
      if (!play && i === this.noiseEditIndex) {
        ctx.save();
        ctx.strokeStyle = '#FFEB3B'; ctx.lineWidth = dp(2.5);
        ctx.beginPath(); ctx.moveTo(xs[0], ys[0]); for (let k = 1; k < 4; k++) ctx.lineTo(xs[k], ys[k]); ctx.closePath(); ctx.stroke();
        for (let k = 0; k < 4; k++) { ctx.fillStyle = '#FFEB3B'; ctx.fillRect(xs[k] - dp(5), ys[k] - dp(5), dp(10), dp(10)); }
        ctx.restore();
      }
    }
    // 新建噪域拖拽预览
    if (!play && this.noiseCreateDrag) {
      const d = this.noiseCreateDrag;
      ctx.save(); ctx.fillStyle = 'rgba(255,60,60,0.15)'; ctx.strokeStyle = 'rgba(255,80,80,0.9)'; ctx.lineWidth = dp(2); ctx.setLineDash([dp(6), dp(4)]);
      ctx.fillRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
      ctx.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
      ctx.restore();
    }
  }
  _drawLineEditUi(ctx, now) {
    const l = this.activeLine, c = this.frameOf(l, now), kfs = lineCache(l).kfs, pxMs = this.pxPerMsAt(l, now);
    // 左侧关键帧条
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(dp(40), 0); ctx.lineTo(dp(40), H); ctx.stroke();
    for (const k of kfs) {
      const ky = c[1] - (k.timeMs - now) * pxMs;
      if (ky < dp(30) || ky > H - dp(130)) continue;
      const sel = this.selectedKfTime === k.timeMs;
      const d = dp(5);
      ctx.beginPath(); ctx.moveTo(dp(26), ky - d); ctx.lineTo(dp(26) + d, ky); ctx.lineTo(dp(26), ky + d); ctx.lineTo(dp(26) - d, ky); ctx.closePath();
      ctx.fillStyle = sel ? '#FF5252' : '#ffffff'; ctx.fill();
      if (sel) { ctx.strokeStyle = '#FF5252'; ctx.lineWidth = dp(2); ctx.strokeRect(dp(14), ky - dp(11), dp(24), dp(22)); }
    }
    // 中心框 / 旋转箭头 / 缩放箭头 / 关键帧方块
    ctx.save(); ctx.translate(c[0], c[1]);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = dp(2.5);
    ctx.strokeRect(-dp(18), -dp(18), dp(36), dp(36));
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(-dp(16), -dp(16), dp(4), dp(4)); ctx.fillRect(dp(12), dp(12), dp(4), dp(4));
    // 旋转箭头：左上 / 右下
    for (const [ax, ay, rot] of [[-dp(40), -dp(40), 0], [dp(40), dp(40), Math.PI]]) {
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(rot); ctx.beginPath(); ctx.arc(0, 0, dp(13), -Math.PI * 0.75, Math.PI * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(dp(13), dp(2)); ctx.lineTo(dp(13), -dp(6)); ctx.lineTo(dp(6), -dp(2)); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    // 缩放箭头：上下左右
    for (const [ax, ay] of [[0, -dp(96)], [0, dp(96)], [-dp(96), 0], [dp(96), 0]]) {
      ctx.beginPath(); ctx.moveTo(ax - dp(6), ay - dp(6)); ctx.lineTo(ax + dp(6), ay - dp(6)); ctx.lineTo(ax, ay + dp(6)); ctx.closePath(); ctx.fill();
    }
    // 关键帧小方块：左下 / 右上
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-dp(40) - dp(6), dp(40) - dp(6), dp(12), dp(12)); ctx.fillRect(dp(40) - dp(6), -dp(40) - dp(6), dp(12), dp(12));
    ctx.restore();
    // 提示文字（当前帧时间）
    ctx.font = `${dp(12)}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(`判定线编辑 · ${lineLabel(l)} · ${(this.selectedKfTime >= 0 ? '帧 ' + (this.selectedKfTime / 1000).toFixed(2) + 's' : '拖动白框移动 / 箭头旋转缩放 / 点线打帧')}`, dp(52), dp(86));
  }
  _drawHud(ctx, now) {
    const w = W, h = H;
    // 左上角暂停键（双条 = 播放中，三角 = 暂停）
    const bx = dp(16), by = dp(26), bw = dp(5), bh = dp(20), gap = dp(6);
    ctx.fillStyle = 'rgba(255,255,255,0.902)';
    if (this.audio.playing) {
      ctx.fillRect(bx, by, bw, bh); ctx.fillRect(bx + bw + gap, by, bw, bh);
    } else {
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + dp(15), by + bh / 2); ctx.closePath(); ctx.fill();
    }
    // 顶部进度条
    const dur = this.durationMs();
    if (dur > 0) {
      const p = clamp(now / dur, 0, 1), barH = dp(5), barY = dp(10);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(0, barY, w * p, barH);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(w * p - dp(1), barY - dp(1.5), dp(2), barH + dp(3));
    }
    // 分数 / COMBO
    let total = this.playTotalNotes || this.notes.filter((n) => !n.fake).length;
    if (this.manualPlay) { total = this.notes.filter((n) => !n.fake && n.startMs >= this.manualStartMs).length; }
    const score = total <= 0 ? 0 : Math.round(1000000 * this.hitCount / total);
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff'; ctx.font = `${dp(32)}px ${FONT}`;
    ctx.fillText(String(score).padStart(7, '0'), w - dp(8), dp(40));
    ctx.fillStyle = 'rgba(255,255,255,0.667)'; ctx.font = `${dp(14)}px ${FONT}`;
    ctx.fillText('SCORE', w - dp(8), dp(60));
    if (this.combo >= 3) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.font = `${dp(32)}px ${FONT}`;
      ctx.fillText(String(this.combo), w / 2, dp(40));
      ctx.fillStyle = 'rgba(255,255,255,0.667)'; ctx.font = `${dp(14)}px ${FONT}`;
      ctx.fillText('COMBO', w / 2, dp(60));
    }
    // 左下曲名 / 右下难度（Phira game.rs 量级）
    ctx.font = `${dp(20)}px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const baseY = h - h * 0.028, margin = w * 0.015;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const lv = this.hudLevel || '';
    ctx.fillText('', margin, baseY);
    // 曲名截断
    const maxW = w * 0.4 - (lv ? 60 : 0);
    let title = this.hudTitle || '未命名';
    if (ctx.measureText(title).width > maxW) {
      while (title.length > 1 && ctx.measureText(title + '…').width > maxW) title = title.slice(0, -1);
      title += '…';
    }
    ctx.fillText(title, margin, baseY);
    if (lv) { ctx.textAlign = 'right'; ctx.fillText(lv, w - margin, baseY); }
    ctx.textBaseline = 'alphabetic';
  }
}

const FONT = 'Roboto, "Noto Sans SC", "Microsoft YaHei", sans-serif';
const EMPTY = [];
