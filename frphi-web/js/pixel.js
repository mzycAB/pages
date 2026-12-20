// FRPHI 网页端 — 资源包内置像素画板（对齐 Android PixelCanvasView.kt / ResPackActivity 画板）
// 画笔/橡皮/油漆桶/吸色、8 种形状、色环+RGB+透明度、多图层、撤销重做、矩形框选复制/剪切/粘贴/删除/缩放/拖动。
// 结果按 PNG 保存，由调用方写进资源包（ResPack 贴图覆盖）。
const TOOL_BRUSH = 0, TOOL_ERASER = 1, TOOL_BUCKET = 2, TOOL_PICKER = 3, TOOL_SELECT = 4;
const SHAPE_FREE = 0, SHAPE_LINE = 1, SHAPE_SQUARE = 2, SHAPE_RECT = 3, SHAPE_CIRCLE = 4, SHAPE_ELLIPSE = 5, SHAPE_TRI_EQ = 6, SHAPE_TRI = 7;
const MAX_UNDO_BIG = 8, MAX_UNDO_SMALL = 24;

export const PIXEL_TEX_LABELS = {
  click: '蓝键', hold: '长条', flick: '红键', drag: '黄键',
  click_mh: '蓝键双押', hold_mh: '长条双押', flick_mh: '红键双押', drag_mh: '黄键双押', hit_fx: '打击特效',
};
const MIME = 'image/png';

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function hsv2rgb(h, s, v) {
  h = ((h % 360) + 360) % 360; const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0; if (d) { if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4); }
  if (h < 0) h += 360;
  return [h, mx ? d / mx : 0, mx];
}
const hex2 = (n) => n.toString(16).padStart(2, '0');
function rgbHex(r, g, b) { return '#' + hex2(r) + hex2(g) + hex2(b); }

export class PixelBoard {
  /** opts: { file, label, width, height, dataUrl, blob, maxSide, onSave } */
  constructor(opts = {}) {
    this.opts = opts;
    this.file = opts.file || 'click';
    this.label = opts.label || PIXEL_TEX_LABELS[this.file] || this.file;
    this.W = Math.max(1, Math.round(opts.width || 64));
    this.H = Math.max(1, Math.round(opts.height || 64));
    this.layers = []; this.active = 0;
    this.undoStack = []; this.redoStack = [];
    this.maxUndo = this.W * this.H > 300000 ? MAX_UNDO_BIG : MAX_UNDO_SMALL;
    this.tool = TOOL_BRUSH; this.shape = SHAPE_FREE;
    this.brushSize = 8; this.alphaPercent = 100;
    this.h = 0; this.s = 1; this.v = 1; this.recent = [];
    this.sel = null; this.clip = null; this.floating = null;
    this.zoom = 1; this.vx = 0; this.vy = 0; this.showGrid = true;
    this.stroke = null; this.shapePreview = null; this.cursor = null;
    this.ptrs = new Map(); this.pinch = null; this.spaceDown = false; this._pan = null;
    this._buildDom();
    this._bind();
  }

  // ---------------------------------------------------------------- DOM
  _buildDom() {
    const ov = el('div', 'pb-overlay'); this.overlay = ov;
    const top = el('div', 'pb-top');
    this.titleEl = el('div', 'pb-title', `像素画板 · ${this.label}（${this.file}）`);
    this.dimEl = el('div', 'pb-dim', `${this.W}×${this.H}`);
    const mkBtn = (text, cls, fn) => { const b = el('button', 'pb-btn' + (cls ? ' ' + cls : ''), text); b.addEventListener('click', fn); return b; };
    this.undoBtn = mkBtn('撤销', '', () => this.undo());
    this.redoBtn = mkBtn('重做', '', () => this.redo());
    const fitBtn = mkBtn('重置视图', '', () => { this.fitView(); this.render(); });
    this.zoomEl = el('span', 'pb-zoom', '100%');
    const saveBtn = mkBtn('保存到资源包', 'primary', () => this._save());
    const cancelBtn = mkBtn('取消', '', () => this.close(null));
    top.append(this.titleEl, this.dimEl, this.undoBtn, this.redoBtn, fitBtn, this.zoomEl, el('div', 'pb-spacer'), saveBtn, cancelBtn);

    const main = el('div', 'pb-main');
    // 左栏：工具 / 形状 / 参数 / 选区
    const left = el('div', 'pb-left');
    left.appendChild(el('div', 'pb-sec', '工具'));
    const toolRow = el('div', 'pb-grid2');
    const tools = [['画笔', TOOL_BRUSH], ['橡皮', TOOL_ERASER], ['油漆桶', TOOL_BUCKET], ['吸色', TOOL_PICKER], ['框选', TOOL_SELECT]];
    this.toolBtns = new Map();
    for (const [name, id] of tools) {
      const b = el('button', 'pb-tool', name); b.dataset.tool = String(id);
      b.addEventListener('click', () => { this.tool = id; if (id === TOOL_SELECT) this.shape = SHAPE_FREE; this._syncUi(); });
      this.toolBtns.set(id, b); toolRow.appendChild(b);
    }
    left.appendChild(toolRow);
    left.appendChild(el('div', 'pb-sec', '形状'));
    const shapeRow = el('div', 'pb-grid2');
    const shapes = [['自由', SHAPE_FREE], ['直线', SHAPE_LINE], ['正方形', SHAPE_SQUARE], ['长方形', SHAPE_RECT], ['圆形', SHAPE_CIRCLE], ['椭圆形', SHAPE_ELLIPSE], ['正三角形', SHAPE_TRI_EQ], ['三角形', SHAPE_TRI]];
    this.shapeBtns = new Map();
    for (const [name, id] of shapes) {
      const b = el('button', 'pb-tool', name); b.dataset.shape = String(id);
      b.addEventListener('click', () => { this.shape = id; if (id !== SHAPE_FREE && this.tool !== TOOL_BRUSH && this.tool !== TOOL_ERASER) this.tool = TOOL_BRUSH; if (id === SHAPE_FREE && this.tool === TOOL_SELECT) { /* keep */ } this._syncUi(); });
      this.shapeBtns.set(id, b); shapeRow.appendChild(b);
    }
    left.appendChild(shapeRow);
    left.appendChild(el('div', 'pb-sec', '画笔大小'));
    this.sizeInput = el('input', 'pb-num'); this.sizeInput.type = 'number'; this.sizeInput.min = '1'; this.sizeInput.max = '128'; this.sizeInput.value = String(this.brushSize);
    this.sizeInput.addEventListener('change', () => { this.brushSize = clamp(Math.round(+this.sizeInput.value) || 8, 1, 128); this.sizeInput.value = String(this.brushSize); });
    left.appendChild(this.sizeInput);
    left.appendChild(el('div', 'pb-sec', '透明度 %'));
    this.alphaInput = el('input', 'pb-range'); this.alphaInput.type = 'range'; this.alphaInput.min = '0'; this.alphaInput.max = '100'; this.alphaInput.value = '100';
    this.alphaInput.addEventListener('input', () => { this.alphaPercent = +this.alphaInput.value; this._syncColorUi(); this.render(); });
    left.appendChild(this.alphaInput);
    left.appendChild(el('div', 'pb-sec', '选区'));
    const selRow = el('div', 'pb-grid2');
    const mkSel = (t, fn) => { const b = el('button', 'pb-tool', t); b.addEventListener('click', fn); selRow.appendChild(b); return b; };
    mkSel('复制', () => this.copySelection(false));
    mkSel('剪切', () => this.copySelection(true));
    mkSel('粘贴', () => this.pasteClipboard());
    mkSel('删除', () => this.deleteSelection());
    mkSel('取消选区', () => { this.sel = null; this.render(); });
    mkSel('放大 ×2', () => this.scaleSelection(2));
    mkSel('缩小 ÷2', () => this.scaleSelection(0.5));
    mkSel('选中全部', () => { this.sel = { x: 0, y: 0, w: this.W, h: this.H }; this.render(); });
    left.appendChild(selRow);

    // 中栏：画布
    const center = el('div', 'pb-center');
    this.canvas = el('canvas', 'pb-canvas'); center.appendChild(this.canvas);

    // 右栏：颜色 + 图层
    const right = el('div', 'pb-right');
    right.appendChild(el('div', 'pb-sec', '颜色'));
    const colorWrap = el('div', 'pb-color');
    this.svCanvas = el('canvas', 'pb-sv'); this.svCanvas.width = 150; this.svCanvas.height = 120; this.svCanvas.style.width = '150px'; this.svCanvas.style.height = '120px';
    this.hueCanvas = el('canvas', 'pb-hue'); this.hueCanvas.width = 18; this.hueCanvas.height = 120; this.hueCanvas.style.width = '18px'; this.hueCanvas.style.height = '120px';
    colorWrap.append(this.svCanvas, this.hueCanvas); right.appendChild(colorWrap);
    const rgbRow = el('div', 'pb-row');
    this.swatch = el('div', 'pb-swatch');
    const mkNumIn = (ph, max) => { const i = el('input', 'pb-num sm'); i.type = 'number'; i.min = '0'; i.max = String(max); i.placeholder = ph; return i; };
    this.rIn = mkNumIn('R', 255); this.gIn = mkNumIn('G', 255); this.bIn = mkNumIn('B', 255);
    rgbRow.append(this.swatch, this.rIn, this.gIn, this.bIn); right.appendChild(rgbRow);
    const hexRow = el('div', 'pb-row');
    this.hexIn = el('input', 'pb-hex'); this.hexIn.placeholder = '#FFFFFF';
    hexRow.append(this.hexIn); right.appendChild(hexRow);
    const applyRgb = () => {
      const r = clamp(Math.round(+this.rIn.value) || 0, 0, 255), g = clamp(Math.round(+this.gIn.value) || 0, 0, 255), b = clamp(Math.round(+this.bIn.value) || 0, 0, 255);
      const [h, s, v] = rgb2hsv(r, g, b); this.h = h; this.s = v ? s : this.s; this.v = v; this._syncColorUi(); this.render();
    };
    this.rIn.addEventListener('change', applyRgb); this.gIn.addEventListener('change', applyRgb); this.bIn.addEventListener('change', applyRgb);
    this.hexIn.addEventListener('change', () => { const m = /^#?([0-9a-f]{6})$/i.exec(this.hexIn.value.trim()); if (!m) { this._syncColorUi(); return; } const n = parseInt(m[1], 16); this.rIn.value = (n >> 16) & 255; this.gIn.value = (n >> 8) & 255; this.bIn.value = n & 255; applyRgb(); });
    right.appendChild(el('div', 'pb-sec', '最近颜色'));
    this.recentRow = el('div', 'pb-recent'); right.appendChild(this.recentRow);

    right.appendChild(el('div', 'pb-sec', '图层（底 → 顶）'));
    this.layerList = el('div', 'pb-layers'); right.appendChild(this.layerList);
    const lrow = el('div', 'pb-grid3');
    const mkL = (t, fn) => { const b = el('button', 'pb-tool', t); b.addEventListener('click', fn); lrow.appendChild(b); return b; };
    mkL('新建', () => this.addLayer());
    mkL('复制', () => this.duplicateLayer());
    mkL('删除', () => this.removeLayer());
    mkL('上移', () => this.moveLayer(1));
    mkL('下移', () => this.moveLayer(-1));
    right.appendChild(lrow);
    const opRow = el('div', 'pb-row');
    opRow.append(el('span', 'pb-lbl', '图层透明度'));
    this.layerOpacity = el('input', 'pb-range flex'); this.layerOpacity.type = 'range'; this.layerOpacity.min = '0'; this.layerOpacity.max = '100'; this.layerOpacity.value = '100';
    this.layerOpacity.addEventListener('input', () => { const l = this.layers[this.active]; if (l) { l.opacity = (+this.layerOpacity.value) / 100; this.render(); } });
    this.layerOpacity.addEventListener('change', () => { this._commitLayerOpacity(); });
    opRow.appendChild(this.layerOpacity); right.appendChild(opRow);

    main.append(left, center, right);
    ov.append(top, main);
    document.body.appendChild(ov);
    this._syncUi();
  }

  // ---------------------------------------------------------------- 初始化图层
  async init() {
    // 基础图：优先 dataUrl / blob（打包与内置贴图都是 data URL，file:// 下不会污染 canvas）
    let base = null;
    try {
      const url = this.opts.dataUrl || (this.opts.blob ? URL.createObjectURL(this.opts.blob) : '');
      if (url) {
        const img = new Image(); img.src = url;
        await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('load')); });
        if (this.opts.blob) setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          // 按图片实际尺寸建画布（但不超过 maxSide 保护）
          const maxSide = this.opts.maxSide || 0;
          this.W = img.naturalWidth; this.H = img.naturalHeight;
          if (maxSide && Math.max(this.W, this.H) > maxSide) { const k = maxSide / Math.max(this.W, this.H); this.W = Math.round(this.W * k); this.H = Math.round(this.H * k); }
          const c = document.createElement('canvas'); c.width = this.W; c.height = this.H;
          c.getContext('2d').drawImage(img, 0, 0, this.W, this.H); base = c;
        }
      }
    } catch (_) { base = null; }
    this.dimEl.textContent = `${this.W}×${this.H}`;
    this.maxUndo = this.W * this.H > 300000 ? MAX_UNDO_BIG : MAX_UNDO_SMALL;
    const layer = this._mkLayer('图层 1');
    if (base) layer.ctx.drawImage(base, 0, 0);
    this.layers = [layer]; this.active = 0;
    this._refreshLayers(); this._syncColorUi();
    this._resizeCanvas(); this.fitView(); this.render();
  }
  _mkLayer(name) {
    const c = document.createElement('canvas'); c.width = this.W; c.height = this.H;
    return { name, canvas: c, ctx: c.getContext('2d', { willReadFrequently: true }), visible: true, opacity: 1 };
  }
  get activeLayer() { return this.layers[clamp(this.active, 0, this.layers.length - 1)]; }

  // ---------------------------------------------------------------- 历史
  _snapshot() {
    return {
      active: this.active,
      layers: this.layers.map((l) => ({ name: l.name, visible: l.visible, opacity: l.opacity, img: l.ctx.getImageData(0, 0, this.W, this.H) })),
    };
  }
  _restore(s) {
    this.layers = s.layers.map((d) => { const l = this._mkLayer(d.name); l.visible = d.visible; l.opacity = d.opacity; l.ctx.putImageData(d.img, 0, 0); return l; });
    this.active = clamp(s.active, 0, this.layers.length - 1);
  }
  _pushUndo() {
    this.undoStack.push(this._snapshot());
    while (this.undoStack.length > this.maxUndo) this.undoStack.shift();
    this.redoStack.length = 0; this._syncUi();
  }
  undo() { if (!this.undoStack.length) return; this.redoStack.push(this._snapshot()); this._restore(this.undoStack.pop()); this.sel = null; this.floating = null; this._refreshLayers(); this.render(); }
  redo() { if (!this.redoStack.length) return; this.undoStack.push(this._snapshot()); this._restore(this.redoStack.pop()); this.sel = null; this.floating = null; this._refreshLayers(); this.render(); }

  // ---------------------------------------------------------------- 颜色
  _rgb() { return hsv2rgb(this.h, this.s, this.v); }
  _css(alphaPct = this.alphaPercent) { const [r, g, b] = this._rgb(); return `rgba(${r},${g},${b},${(clamp(alphaPct, 0, 100) / 100).toFixed(3)})`; }
  _syncColorUi() {
    const [r, g, b] = this._rgb();
    if (this.rIn) { this.rIn.value = String(r); this.gIn.value = String(g); this.bIn.value = String(b); }
    if (this.hexIn) this.hexIn.value = rgbHex(r, g, b).toUpperCase();
    if (this.swatch) this.swatch.style.background = this._css(this.alphaPercent);
    if (this.recentRow) {
      this.recentRow.innerHTML = '';
      for (const hex of this.recent) {
        const d = el('div', 'pb-recent-dot'); d.style.background = hex; d.title = hex;
        d.addEventListener('click', () => { const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return; const n = parseInt(m[1], 16); const [h, s, v] = rgb2hsv((n >> 16) & 255, (n >> 8) & 255, n & 255); this.h = h; this.s = v ? s : this.s; this.v = v; this._syncColorUi(); this.render(); });
        this.recentRow.appendChild(d);
      }
    }
    this._drawHue(); this._drawSv();
  }
  _drawHue() {
    const c = this.hueCanvas, x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, c.height);
    for (let i = 0; i <= 6; i++) { const [r, gg, b] = hsv2rgb(i * 60, 1, 1); g.addColorStop(i / 6, `rgb(${r},${gg},${b})`); }
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    const y = (this.h / 360) * c.height; x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(1, clamp(y - 2, 1, c.height - 4), c.width - 2, 4);
  }
  _drawSv() {
    const c = this.svCanvas, x = c.getContext('2d'); const w = c.width, h = c.height;
    const [r, g, b] = hsv2rgb(this.h, 1, 1);
    x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(0, 0, w, h);
    let gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    const cx = this.s * (w - 1), cy = (1 - this.v) * (h - 1);
    x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, 5, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = '#fff'; x.lineWidth = 1; x.beginPath(); x.arc(cx, cy, 6, 0, Math.PI * 2); x.stroke();
  }
  _pushRecent(hex) { this.recent = [hex, ...this.recent.filter((c) => c !== hex)].slice(0, 8); this._syncColorUi(); }

  // ---------------------------------------------------------------- 视图
  _resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.max(50, this.canvas.clientWidth), ch = Math.max(50, this.canvas.clientHeight);
    if (this.canvas.width !== Math.round(cw * dpr) || this.canvas.height !== Math.round(ch * dpr)) { this.canvas.width = Math.round(cw * dpr); this.canvas.height = Math.round(ch * dpr); }
    this._cssW = cw; this._cssH = ch; this._dpr = dpr;
  }
  fitView() {
    this._resizeCanvas();
    const cw = this._cssW, ch = this._cssH;
    const z = Math.min(cw / this.W, ch / this.H) * 0.9;
    this.zoom = clamp(z, 0.05, 64);
    this.vx = (cw - this.W * this.zoom) / 2; this.vy = (ch - this.H * this.zoom) / 2;
    this._syncZoomLabel();
  }
  _syncZoomLabel() { if (this.zoomEl) this.zoomEl.textContent = Math.round(this.zoom * 100) + '%'; }
  _b2s(bx, by) { return [this.vx + bx * this.zoom, this.vy + by * this.zoom]; }
  _s2b(sx, sy) { return [(sx - this.vx) / this.zoom, (sy - this.vy) / this.zoom]; }

  // ---------------------------------------------------------------- 渲染
  render() {
    this._resizeCanvas();
    const ctx = this.canvas.getContext('2d'), dpr = this._dpr, cw = this._cssW, ch = this._cssH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#14161E'; ctx.fillRect(0, 0, cw, ch);
    const [x0, y0] = this._b2s(0, 0), dw = this.W * this.zoom, dh = this.H * this.zoom;
    // 棋盘格（透明区域）
    if (!this._checker) { const pc = document.createElement('canvas'); pc.width = pc.height = 16; const px = pc.getContext('2d'); px.fillStyle = '#2A2E39'; px.fillRect(0, 0, 16, 16); px.fillStyle = '#3A4050'; px.fillRect(0, 0, 8, 8); px.fillRect(8, 8, 8, 8); this._checker = ctx.createPattern(pc, 'repeat'); }
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, dw, dh); ctx.clip();
    ctx.fillStyle = this._checker; ctx.fillRect(x0, y0, dw, dh);
    ctx.imageSmoothingEnabled = false;
    for (const l of this.layers) { if (!l.visible) continue; ctx.globalAlpha = l.opacity; ctx.drawImage(l.canvas, x0, y0, dw, dh); }
    ctx.globalAlpha = 1;
    if (this.floating) ctx.drawImage(this.floating.canvas, x0 + this.floating.x * this.zoom, y0 + this.floating.y * this.zoom, this.floating.w * this.zoom, this.floating.h * this.zoom);
    ctx.restore();
    // 像素网格
    if (this.showGrid && this.zoom >= 6) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i <= this.W; i++) { const x = Math.round(x0 + i * this.zoom) + 0.5; ctx.moveTo(x, y0); ctx.lineTo(x, y0 + dh); }
      for (let j = 0; j <= this.H; j++) { const y = Math.round(y0 + j * this.zoom) + 0.5; ctx.moveTo(x0, y); ctx.lineTo(x0 + dw, y); }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(x0 - 0.5, y0 - 0.5, dw + 1, dh + 1);
    // 选区虚线框
    if (this.sel) {
      const sx = x0 + this.sel.x * this.zoom, sy = y0 + this.sel.y * this.zoom, sw = this.sel.w * this.zoom, sh = this.sel.h * this.zoom;
      ctx.save(); ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#000'; ctx.strokeRect(sx, sy, sw, sh);
      ctx.lineDashOffset = 3; ctx.strokeStyle = '#00E5FF'; ctx.strokeRect(sx, sy, sw, sh); ctx.restore();
    }
    // 形状预览
    if (this.shapePreview) {
      const p = this.shapePreview; ctx.save(); ctx.lineWidth = Math.max(1, this.brushSize * this.zoom * 0.15);
      ctx.strokeStyle = this.tool === TOOL_ERASER ? 'rgba(255,82,82,0.9)' : 'rgba(255,255,255,0.85)';
      this._shapePath(ctx, x0, y0, p.x0, p.y0, p.x1, p.y1, true); ctx.restore();
    }
    // 画笔光标
    if (this.cursor && (this.tool === TOOL_BRUSH || this.tool === TOOL_ERASER) && this.shape === SHAPE_FREE) {
      const r = Math.max(1, this.brushSize / 2 * this.zoom);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(this.cursor.sx, this.cursor.sy, r, 0, Math.PI * 2); ctx.stroke();
    }
  }
  /** 形状路径：screen=true 时用视图变换（offX/offY=位图原点屏幕坐标，乘 zoom）；false 时直接按位图坐标落笔 */
  _shapePath(ctx, offX, offY, bx0, by0, bx1, by1, screen) {
    const z = screen ? this.zoom : 1;
    const X = (bx) => (screen ? offX + bx * z : bx), Y = (by) => (screen ? offY + by * z : by);
    const a = [X(bx0), Y(by0)], b = [X(bx1), Y(by1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const sdx = Math.sign(dx) || 1, sdy = Math.sign(dy) || 1;
    const adx = Math.abs(dx), ady = Math.abs(dy);
    ctx.beginPath();
    if (this.shape === SHAPE_LINE) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); return; }
    if (this.shape === SHAPE_SQUARE) { const side = Math.max(adx, ady); ctx.rect(Math.min(a[0], a[0] + sdx * side), Math.min(a[1], a[1] + sdy * side), side, side); }
    else if (this.shape === SHAPE_RECT) { ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), adx, ady); }
    else if (this.shape === SHAPE_CIRCLE) { const r = Math.max(adx, ady) / 2; ctx.arc(a[0] + sdx * r, a[1] + sdy * r, r, 0, Math.PI * 2); }
    else if (this.shape === SHAPE_ELLIPSE) { ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(0.5, adx / 2), Math.max(0.5, ady / 2), 0, 0, Math.PI * 2); }
    else if (this.shape === SHAPE_TRI_EQ) { const side = Math.max(adx, ady); const bx = Math.min(a[0], a[0] + sdx * side), by = Math.min(a[1], a[1] + sdy * side); ctx.moveTo(bx + side / 2, by); ctx.lineTo(bx + side, by + side); ctx.lineTo(bx, by + side); ctx.closePath(); }
    else if (this.shape === SHAPE_TRI) { const bx = Math.min(a[0], b[0]), by = Math.min(a[1], b[1]); ctx.moveTo(bx + adx / 2, by); ctx.lineTo(bx + adx, by + ady); ctx.lineTo(bx, by + ady); ctx.closePath(); }
    if (this.shape === SHAPE_CIRCLE || this.shape === SHAPE_ELLIPSE || this.shape === SHAPE_SQUARE || this.shape === SHAPE_RECT || this.shape === SHAPE_TRI_EQ || this.shape === SHAPE_TRI) {
      if (screen) ctx.stroke(); else { ctx.fill(); }
    }
  }

  // ---------------------------------------------------------------- 绘制动作
  _paintParams(ctx) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, this.brushSize);
    if (this.tool === TOOL_ERASER) { ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = 'rgba(0,0,0,1)'; ctx.fillStyle = 'rgba(0,0,0,1)'; }
    else { ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = this._css(this.alphaPercent); ctx.fillStyle = this._css(this.alphaPercent); }
  }
  _fillCircle(ctx, x, y) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, this.brushSize / 2), 0, Math.PI * 2); ctx.fill(); }
  _floodFill(bx, by) {
    const l = this.activeLayer, x0 = Math.floor(bx), y0 = Math.floor(by);
    if (x0 < 0 || y0 < 0 || x0 >= this.W || y0 >= this.H) return;
    const img = l.ctx.getImageData(0, 0, this.W, this.H), d = img.data, W = this.W, H = this.H;
    const i0 = (y0 * W + x0) * 4; const tr = d[i0], tg = d[i0 + 1], tb = d[i0 + 2], ta = d[i0 + 3];
    const [fr, fg, fb] = this._rgb(); const fa = Math.round(this.alphaPercent / 100 * 255);
    if (tr === fr && tg === fg && tb === fb && ta === fa) return;
    const match = (i) => d[i] === tr && d[i + 1] === tg && d[i + 2] === tb && d[i + 3] === ta;
    const stack = [[x0, y0]];
    while (stack.length) {
      const [x, y] = stack.pop(); let lx = x, rx = x;
      while (lx >= 0 && match((y * W + lx) * 4)) lx--; lx++;
      while (rx < W && match((y * W + rx) * 4)) rx++; rx--;
      if (lx > rx) continue;
      for (let xx = lx; xx <= rx; xx++) {
        const i = (y * W + xx) * 4; d[i] = fr; d[i + 1] = fg; d[i + 2] = fb; d[i + 3] = fa;
      }
      for (const yy of [y - 1, y + 1]) if (yy >= 0 && yy < H) for (let xx = lx; xx <= rx; xx++) if (match((yy * W + xx) * 4)) { stack.push([xx, yy]); break; }
    }
    l.ctx.putImageData(img, 0, 0);
  }
  _pickComposite(bx, by) {
    const x = Math.floor(bx), y = Math.floor(by); if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const l = this.layers[i]; if (!l.visible) continue;
      const d = l.ctx.getImageData(x, y, 1, 1).data; if (d[3] === 0) continue;
      const [h, s, v] = rgb2hsv(d[0], d[1], d[2]); this.h = h; this.s = v ? s : this.s; this.v = v; this.alphaPercent = Math.round(d[3] / 255 * 100);
      if (this.alphaInput) this.alphaInput.value = String(this.alphaPercent);
      this._syncColorUi(); return;
    }
  }

  // ---------------------------------------------------------------- 指针事件
  _pt(e) { const r = this.canvas.getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top }; }
  _onDown(e) {
    e.preventDefault();
    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const pid = e.pointerId ?? 1; const p = this._pt(e);
    this.ptrs.set(pid, p);
    if (this.ptrs.size === 1 && (this.spaceDown || e.button === 1)) {
      this._pan = { pid, sx: p.sx, sy: p.sy, vx: this.vx, vy: this.vy }; return;
    }
    if (this.ptrs.size === 2) { // 双指缩放/平移：取消当前笔画
      const [a, b] = Array.from(this.ptrs.values());
      this._cancelStroke();
      this.pinch = { d: Math.max(1, Math.hypot(a.sx - b.sx, a.sy - b.sy)), mx: (a.sx + b.sx) / 2, my: (a.sy + b.sy) / 2, zoom0: this.zoom, vx0: this.vx, vy0: this.vy };
      return;
    }
    if (this.pinch) return;
    const [bx, by] = this._s2b(p.sx, p.sy);
    if (this.tool === TOOL_PICKER) { this._pickComposite(bx, by); return; }
    if (this.tool === TOOL_BUCKET) { this._pushUndo(); this._floodFill(bx, by); this._pushRecent(rgbHex(...this._rgb())); this.render(); return; }
    if (this.tool === TOOL_SELECT) {
      const s = this.sel;
      if (s && bx >= s.x && by >= s.y && bx < s.x + s.w && by < s.y + s.h) {
        // 拖动选区内容
        this._pushUndo();
        const l = this.activeLayer; const img = l.ctx.getImageData(s.x, s.y, s.w, s.h);
        l.ctx.clearRect(s.x, s.y, s.w, s.h);
        const fc = document.createElement('canvas'); fc.width = s.w; fc.height = s.h; fc.getContext('2d').putImageData(img, 0, 0);
        this.floating = { canvas: fc, w: s.w, h: s.h, x: s.x, y: s.y, ox: Math.floor(bx), oy: Math.floor(by) };
        this._dragSel = { pid, ox: s.x, oy: s.y, bx0: Math.floor(bx), by0: Math.floor(by) };
        this.render(); return;
      }
      if (this.floating) this._commitFloating();
      this._selDrag = { pid, x0: clamp(Math.floor(bx), 0, this.W), y0: clamp(Math.floor(by), 0, this.H) };
      this.sel = { x: this._selDrag.x0, y: this._selDrag.y0, w: 0, h: 0 };
      return;
    }
    if (this.floating) this._commitFloating();
    // 画笔 / 橡皮
    this._pushUndo();
    const l = this.activeLayer;
    if (this.shape === SHAPE_FREE) {
      l.ctx.save(); this._paintParams(l.ctx);
      this.stroke = { pid, bx, by, l };
      this._fillCircle(l.ctx, bx, by); l.ctx.restore();
      this.render();
    } else {
      this.stroke = { pid, bx, by, l, shape: true };
      this.shapePreview = { x0: bx, y0: by, x1: bx, y1: by };
      this.render();
    }
  }
  _onMove(e) {
    const pid = e.pointerId ?? 1; const p = this._pt(e);
    if (this.ptrs.has(pid)) this.ptrs.set(pid, p);
    if (this._pan && this._pan.pid === pid) { this.vx = this._pan.vx + (p.sx - this._pan.sx); this.vy = this._pan.vy + (p.sy - this._pan.sy); this.render(); return; }
    if (this.pinch && this.ptrs.size >= 2) {
      const [a, b] = Array.from(this.ptrs.values()); const d = Math.max(1, Math.hypot(a.sx - b.sx, a.sy - b.sy));
      const mx = (a.sx + b.sx) / 2, my = (a.sy + b.sy) / 2;
      const nz = clamp(this.pinch.zoom0 * d / this.pinch.d, 0.05, 64);
      // 保持双指中点下的位图点不动
      const [bx, by] = [(this.pinch.mx - this.pinch.vx0) / this.pinch.zoom0, (this.pinch.my - this.pinch.vy0) / this.pinch.zoom0];
      this.zoom = nz; this.vx = mx - bx * nz; this.vy = my - by * nz; this._syncZoomLabel();
      // 选区内双指捏合 = 缩放选区（对齐 Android onPinchScaleSelection）
      if (this.tool === TOOL_SELECT && this.sel && !this.floating) {
        const f = nz / this.pinch.zoom0; if (Math.abs(f - 1) > 0.02) { const base = this.pinch.zoom0; this.pinch.zoom0 = nz; this.scaleSelection(f); }
      }
      this.render(); return;
    }
    const [bx, by] = this._s2b(p.sx, p.sy);
    this.cursor = { sx: p.sx, sy: p.sy, bx, by };
    if (this._selDrag && this._selDrag.pid === pid) {
      const x1 = clamp(Math.floor(bx), 0, this.W), y1 = clamp(Math.floor(by), 0, this.H);
      const x0 = this._selDrag.x0, y0 = this._selDrag.y0;
      this.sel = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.max(1, Math.abs(x1 - x0)), h: Math.max(1, Math.abs(y1 - y0)) };
      this.render(); return;
    }
    if (this._dragSel && this._dragSel.pid === pid && this.floating) {
      this.floating.x = clamp(this._dragSel.ox + Math.round(bx - this._dragSel.bx0), -this.floating.w, this.W);
      this.floating.y = clamp(this._dragSel.oy + Math.round(by - this._dragSel.by0), -this.floating.h, this.H);
      this.render(); return;
    }
    if (this.stroke && this.stroke.pid === pid) {
      const l = this.stroke.l;
      if (this.shape === SHAPE_FREE) {
        l.ctx.save(); this._paintParams(l.ctx); l.ctx.beginPath(); l.ctx.moveTo(this.stroke.bx, this.stroke.by); l.ctx.lineTo(bx, by); l.ctx.stroke(); l.ctx.restore();
        this.stroke.bx = bx; this.stroke.by = by; this.render();
      } else if (this.shapePreview) {
        this.shapePreview.x1 = bx; this.shapePreview.y1 = by; this.render();
      }
      return;
    }
    this.render();
  }
  _onUp(e) {
    const pid = e.pointerId ?? 1; this.ptrs.delete(pid);
    if (this._pan && this._pan.pid === pid) { this._pan = null; return; }
    if (this.pinch && this.ptrs.size < 2) { this.pinch = null; return; }
    if (this._selDrag && this._selDrag.pid === pid) {
      this._selDrag = null;
      if (this.sel) { this.sel.w = Math.max(1, this.sel.w); this.sel.h = Math.max(1, this.sel.h); }
      this.render(); return;
    }
    if (this._dragSel && this._dragSel.pid === pid) {
      this._dragSel = null;
      if (this.floating) { this.sel = { x: this.floating.x, y: this.floating.y, w: this.floating.w, h: this.floating.h }; this._commitFloating(); }
      this.render(); return;
    }
    if (this.stroke && this.stroke.pid === pid) {
      const l = this.stroke.l, st = this.stroke; this.stroke = null;
      if (st.shape && this.shapePreview) {
        const p = this.shapePreview; this.shapePreview = null;
        const savedShape = this.shape;
        l.ctx.save(); this._paintParams(l.ctx);
        // 形状提交：直线是描边，其余是填充
        this._shapePath(l.ctx, 0, 0, p.x0, p.y0, p.x1, p.y1, false);
        l.ctx.restore();
        this.shape = savedShape;
      }
      this._pushRecent(rgbHex(...this._rgb()));
      this.render();
    }
  }
  _cancelStroke() {
    if (this.stroke) { this.stroke = null; this.shapePreview = null; if (this.undoStack.length) { this._restore(this.undoStack.pop()); this._refreshLayers(); } }
  }

  // ---------------------------------------------------------------- 图层
  addLayer() {
    this._pushUndo();
    const l = this._mkLayer(`图层 ${this.layers.length + 1}`);
    this.layers.splice(this.active + 1, 0, l); this.active++; this._refreshLayers(); this.render();
  }
  duplicateLayer() {
    this._pushUndo();
    const s = this.activeLayer; const l = this._mkLayer(s.name + ' 副本');
    l.visible = s.visible; l.opacity = s.opacity; l.ctx.drawImage(s.canvas, 0, 0);
    this.layers.splice(this.active + 1, 0, l); this.active++; this._refreshLayers(); this.render();
  }
  removeLayer() {
    if (this.layers.length <= 1) return;
    this._pushUndo();
    this.layers.splice(this.active, 1); this.active = clamp(this.active - 1, 0, this.layers.length - 1);
    this._refreshLayers(); this.render();
  }
  moveLayer(dir) {
    const to = this.active + dir; if (to < 0 || to >= this.layers.length) return;
    this._pushUndo();
    const [l] = this.layers.splice(this.active, 1); this.layers.splice(to, 0, l); this.active = to;
    this._refreshLayers(); this.render();
  }
  _commitLayerOpacity() {
    const l = this.activeLayer; if (!l) return;
    // 把透明度改动记进历史（替换最近一笔快照前的状态较复杂；简单做法：以当前为准）
    this._syncUi();
  }
  _refreshLayers() {
    if (!this.layerList) return;
    this.layerList.innerHTML = '';
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const l = this.layers[i];
      const row = el('div', 'pb-layer' + (i === this.active ? ' active' : ''));
      const vis = el('button', 'pb-vis', l.visible ? '●' : '○');
      vis.title = '显示/隐藏';
      vis.addEventListener('click', (e) => { e.stopPropagation(); l.visible = !l.visible; this._refreshLayers(); this.render(); });
      const name = el('div', 'pb-layer-name', l.name);
      row.append(vis, name);
      row.addEventListener('click', () => { this.active = i; this._refreshLayers(); this.render(); });
      this.layerList.appendChild(row);
    }
    const l = this.activeLayer;
    if (l && this.layerOpacity) this.layerOpacity.value = String(Math.round((l.opacity ?? 1) * 100));
  }

  // ---------------------------------------------------------------- 选区操作
  copySelection(cut) {
    const s = this.sel; if (!s || s.w < 1 || s.h < 1) return false;
    const l = this.activeLayer; const img = l.ctx.getImageData(s.x, s.y, s.w, s.h);
    const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').putImageData(img, 0, 0);
    this.clip = { canvas: c, w: s.w, h: s.h };
    if (cut) { this._pushUndo(); l.ctx.clearRect(s.x, s.y, s.w, s.h); this.render(); }
    return true;
  }
  pasteClipboard() {
    if (!this.clip) return false;
    this._pushUndo();
    const x = this.sel ? this.sel.x : clamp(Math.round((this.W - this.clip.w) / 2), 0, Math.max(0, this.W - this.clip.w));
    const y = this.sel ? this.sel.y : clamp(Math.round((this.H - this.clip.h) / 2), 0, Math.max(0, this.H - this.clip.h));
    this.activeLayer.ctx.drawImage(this.clip.canvas, x, y);
    this.sel = { x, y, w: this.clip.w, h: this.clip.h };
    this.render(); return true;
  }
  deleteSelection() {
    const s = this.sel; if (!s) return false;
    this._pushUndo(); this.activeLayer.ctx.clearRect(s.x, s.y, s.w, s.h); this.render(); return true;
  }
  scaleSelection(f) {
    const s = this.sel; if (!s || s.w < 1 || s.h < 1) return false;
    const nw = clamp(Math.round(s.w * f), 1, this.W), nh = clamp(Math.round(s.h * f), 1, this.H);
    if (nw === s.w && nh === s.h) return false;
    const l = this.activeLayer; const img = l.ctx.getImageData(s.x, s.y, s.w, s.h);
    const tmp = document.createElement('canvas'); tmp.width = s.w; tmp.height = s.h; tmp.getContext('2d').putImageData(img, 0, 0);
    this._pushUndo();
    l.ctx.clearRect(s.x, s.y, s.w, s.h);
    l.ctx.imageSmoothingEnabled = false;
    l.ctx.drawImage(tmp, s.x, s.y, nw, nh);
    this.sel = { x: s.x, y: s.y, w: clamp(nw, 1, this.W - s.x), h: clamp(nh, 1, this.H - s.y) };
    this.render(); return true;
  }
  _commitFloating() {
    const f = this.floating; if (!f) return;
    this.activeLayer.ctx.drawImage(f.canvas, Math.round(f.x), Math.round(f.y));
    this.sel = { x: clamp(Math.round(f.x), 0, this.W - 1), y: clamp(Math.round(f.y), 0, this.H - 1), w: f.w, h: f.h };
    this.floating = null; this.render();
  }

  // ---------------------------------------------------------------- 事件绑定
  _bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { if (e.button !== 0 && e.pointerType === 'mouse' && e.button !== 1) return; this._onDown(e); });
    c.addEventListener('pointermove', (e) => this._onMove(e));
    c.addEventListener('pointerup', (e) => this._onUp(e));
    c.addEventListener('pointercancel', (e) => { this._cancelStroke(); this._onUp(e); });
    c.addEventListener('pointerleave', () => { this.cursor = null; this.render(); });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = this._pt(e); const [bx, by] = this._s2b(p.sx, p.sy);
      const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      this.zoom = clamp(this.zoom * f, 0.05, 64);
      this.vx = p.sx - bx * this.zoom; this.vy = p.sy - by * this.zoom;
      this._syncZoomLabel(); this.render();
    }, { passive: false });
    // SV / 色相条
    const svPick = (e) => {
      const r = this.svCanvas.getBoundingClientRect(); const s = clamp((e.clientX - r.left) / r.width, 0, 1), v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1);
      this.s = s; this.v = v; this._syncColorUi(); this.render();
    };
    let svDown = false;
    this.svCanvas.addEventListener('pointerdown', (e) => { svDown = true; svPick(e); this.svCanvas.setPointerCapture?.(e.pointerId); });
    this.svCanvas.addEventListener('pointermove', (e) => { if (svDown) svPick(e); });
    this.svCanvas.addEventListener('pointerup', () => { svDown = false; });
    const huePick = (e) => { const r = this.hueCanvas.getBoundingClientRect(); this.h = clamp((e.clientY - r.top) / r.height, 0, 1) * 360; this._syncColorUi(); this.render(); };
    let hueDown = false;
    this.hueCanvas.addEventListener('pointerdown', (e) => { hueDown = true; huePick(e); this.hueCanvas.setPointerCapture?.(e.pointerId); });
    this.hueCanvas.addEventListener('pointermove', (e) => { if (hueDown) huePick(e); });
    this.hueCanvas.addEventListener('pointerup', () => { hueDown = false; });
    // 键盘
    this._key = (e) => {
      if (!this.overlay.isConnected) return;
      const tag = e.target && e.target.tagName; const typing = tag === 'INPUT' || tag === 'TEXTAREA';
      if (typing) { if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); return; }
      const k = e.key;
      if (e.ctrlKey && (k === 'z' || k === 'Z')) { e.preventDefault(); this.undo(); return; }
      if (e.ctrlKey && (k === 'y' || k === 'Y')) { e.preventDefault(); this.redo(); return; }
      if (e.ctrlKey && (k === 'c' || k === 'C')) { e.preventDefault(); this.copySelection(false); return; }
      if (e.ctrlKey && (k === 'x' || k === 'X')) { e.preventDefault(); this.copySelection(true); return; }
      if (e.ctrlKey && (k === 'v' || k === 'V')) { e.preventDefault(); this.pasteClipboard(); return; }
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); this.deleteSelection(); return; }
      if (k === ' ') { e.preventDefault(); this.spaceDown = true; return; }
      if (k === 'Escape') { e.preventDefault(); if (this.floating) { this._commitFloating(); } else if (this.sel) { this.sel = null; this.render(); } else this.close(null); return; }
      if (k === 'Enter') { e.preventDefault(); if (this.floating) this._commitFloating(); return; }
      const hot = { b: TOOL_BRUSH, e: TOOL_ERASER, g: TOOL_BUCKET, i: TOOL_PICKER, m: TOOL_SELECT };
      if (hot[k.toLowerCase()] !== undefined) { this.tool = hot[k.toLowerCase()]; this._syncUi(); this.render(); }
    };
    this._keyUp = (e) => { if (e.key === ' ') this.spaceDown = false; };
    window.addEventListener('keydown', this._key); window.addEventListener('keyup', this._keyUp);
    this._onResize = () => { this._resizeCanvas(); this.fitView(); this.render(); };
    window.addEventListener('resize', this._onResize);
  }
  _syncUi() {
    if (this.toolBtns) for (const [id, b] of this.toolBtns) b.classList.toggle('on', id === this.tool);
    if (this.shapeBtns) for (const [id, b] of this.shapeBtns) b.classList.toggle('on', id === this.shape);
    if (this.undoBtn) { this.undoBtn.disabled = !this.undoStack.length; this.redoBtn.disabled = !this.redoStack.length; }
  }

  // ---------------------------------------------------------------- 保存 / 关闭
  flatten() {
    const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; const x = c.getContext('2d');
    for (const l of this.layers) { if (!l.visible) continue; x.globalAlpha = l.opacity; x.drawImage(l.canvas, 0, 0); }
    return c;
  }
  async exportBlob() {
    const c = this.flatten();
    return await new Promise((res) => { try { c.toBlob((b) => res(b), MIME); } catch (_) { res(null); } });
  }
  async _save() {
    const blob = await this.exportBlob();
    if (!blob) { this.close(null); return; }
    this.close({ blob, file: this.file, label: this.label, width: this.W, height: this.H, dataUrl: this.flatten().toDataURL(MIME) });
  }
  close(result) {
    try { window.removeEventListener('keydown', this._key); window.removeEventListener('keyup', this._keyUp); window.removeEventListener('resize', this._onResize); } catch (_) {}
    this.overlay.remove();
    if (this._resolve) { const r = this._resolve; this._resolve = null; r(result); }
  }
}

/**
 * 打开像素画板。返回 Promise<{blob,file,label,width,height,dataUrl} | null>
 * opts: { file, label, width, height, dataUrl, blob, maxSide }
 */
export function openPixelBoard(opts = {}) {
  const board = new PixelBoard(opts);
  const p = new Promise((res) => { board._resolve = res; });
  board.ready = board.init().then(() => board);
  if (typeof window !== 'undefined') window.__frphiPixelBoard = board;
  board.done = p;
  return board;
}
