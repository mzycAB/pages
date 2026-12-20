// FRPHI 网页端 — 浏览器端回归（puppeteer-core + 本机 Edge headless，file:// 直接打开 index.html）
// 运行：node FRPHI_HTML/html/tests/browser.mjs
// 可选环境变量 PUPPETEER_CORE 指定 puppeteer-core 模块路径；找不到时打印 SKIP 并退出 0。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HTML_DIR = path.resolve(HERE, '..');
const INDEX_URL = pathToFileURL(path.join(HTML_DIR, 'index.html')).href;
const EDGE_CANDIDATES = [
  process.env.EDGE_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter(Boolean);
const EDGE = EDGE_CANDIDATES.find((p) => { try { return fs.existsSync(p); } catch (_) { return false; } });
const PUP_CANDIDATES = [
  process.env.PUPPETEER_CORE, 'C:/Users/user/AppData/Local/Temp/frphi_tools/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js', 'puppeteer-core',
].filter(Boolean);
let puppeteer = null;
for (const cand of PUP_CANDIDATES) {
  try {
    const spec = /^[a-zA-Z]:[\\/]/.test(cand) ? pathToFileURL(cand).href : cand;
    const m = await import(spec); puppeteer = m.default || m; break;
  } catch (_) {}
}
if (!puppeteer || !EDGE) { console.log('SKIP browser test: 需要 puppeteer-core 与本机 Edge/Chrome（设置 PUPPETEER_CORE / EDGE_PATH）'); process.exit(0); }

const log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: EDGE, headless: 'new',
  // 多标签页测试：禁用后台渲染/定时器节流，否则后台页 rAF 暂停（面板滑入动画、焦点框、开始倒计时都会卡住）
  args: ['--no-sandbox', '--window-size=1400,860', '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'],
  defaultViewport: { width: 1400, height: 860 },
});
const errors = [];
async function openPage(tag) {
  const p = await browser.newPage();
  p.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()); });
  p.on('pageerror', (e) => errors.push(tag + ' pageerror: ' + e.message));
  await p.goto(INDEX_URL, { waitUntil: 'load' });
  await sleep(700);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#modalRoot .modal-btn')].find((x) => x.textContent === '同意'); if (b) b.click(); });
  await sleep(350);
  return p;
}
const p1 = await openPage('p1');
const p2 = await openPage('p2');

// ---------- 1. 启动 / 隐私弹窗 ----------
const boot = await p1.evaluate(() => ({ frphi: !!window.frphi, tabs: window.frphi.state.tabs.length, view: window.frphi.state.view, privacy: localStorage.getItem('frphi_privacy') }));
log('boot:', JSON.stringify(boot));

// ---------- 2. 生成歌曲 → 进编辑页 → 改 5 个输入框 ----------
await p1.evaluate(async () => {
  await window.frphi.generateSong(20, 120);
  document.getElementById('editName').value = '测试曲'; document.getElementById('editName').dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('editBpm').value = '120'; document.getElementById('editBpm').dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('btnStart').click();
});
await p1.waitForFunction(() => window.frphi.state.view === 'record' && window.frphi.audio && window.frphi.audio.durationMs >= 20000, { timeout: 15000, polling: 100 });
await sleep(150);
const rec = await p1.evaluate(() => ({ view: window.frphi.state.view, name: window.frphi.editor.meta.name, bpm: window.frphi.editor.meta.bpm, lines: window.frphi.editor.lines.length, audio: window.frphi.audio.durationMs }));
log('record:', JSON.stringify(rec));
const metaTest = await p1.evaluate(() => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
  set('bpmMenuEdit', '140'); set('hLinesMenuEdit', '8'); set('vLinesMenuEdit', '12'); set('menuSpeedEdit', '1.5'); set('bpmOffsetMenuEdit', '25'); set('coopDelayEdit', '0.8');
  const e = window.frphi.editor;
  return { bpm: e.meta.bpm, h: e.meta.hLines, v: e.meta.vLines, speed: e.meta.speed, lineSpeed: e.activeLine.speed, off: e.meta.bpmOffsetMs, tabBpm: window.frphi.state.tabs[0].bpm, gameDelay: window.frphi.state.recPrefs.gameDelaySec };
});
log('setMetaField:', JSON.stringify(metaTest));
if (metaTest.gameDelay !== 0.8) errors.push('gameDelaySec not saved');
// 改回 140 但把横竖线恢复成 8/12 继续后面的测试
const placeRes = await (async () => {
  const box = await p1.evaluate(() => { const r = document.getElementById('recordCanvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await p1.mouse.click(box.x + box.w * 0.35, box.y + box.h * 0.5); await sleep(150);
  await p1.mouse.click(box.x + box.w * 0.6, box.y + box.h * 0.42); await sleep(200);
  return await p1.evaluate(() => ({ notes: window.frphi.editor.notes.length, types: window.frphi.editor.notes.map((n) => n.type), undo: window.frphi.editor.undoDepth() }));
})();
log('place:', JSON.stringify(placeRes));
if (placeRes.notes !== 2) errors.push('place notes failed');

// ---------- 3. 噪域创建 / 关闭（画布拖拽） ----------
await p1.evaluate(() => { window.frphi.editor.beginNoiseCreate(); });
const box = await p1.evaluate(() => { const r = document.getElementById('recordCanvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
await p1.mouse.move(box.x + box.w * 0.2, box.y + box.h * 0.25); await p1.mouse.down();
await p1.mouse.move(box.x + box.w * 0.35, box.y + box.h * 0.45, { steps: 5 }); await p1.mouse.up(); await sleep(200);
const noiseRes = await p1.evaluate(() => { const e = window.frphi.editor; const a = e.noiseAreas[0]; return { n: e.noiseAreas.length, active: e.noiseEditActive, rect: a ? [a.left, a.bottom, a.right, a.top].map((x) => Math.round(x)) : null, keys: a?.rectKeys?.length, panel: !document.getElementById('noiseEditPanel').classList.contains('hidden') }; });
await p1.evaluate(() => document.getElementById('btnNoiseClose')?.click());
const noiseClosed = await p1.evaluate(() => ({ active: window.frphi.editor.noiseEditActive, hidden: document.getElementById('noiseEditPanel').classList.contains('hidden') }));
log('noise:', JSON.stringify({ noiseRes, noiseClosed }));
if (noiseRes.n !== 1 || !noiseRes.active || noiseClosed.active || !noiseClosed.hidden) errors.push('noise create/close failed: ' + JSON.stringify({ noiseRes, noiseClosed }));

// ---------- 4. AI 离线写谱 ----------
await p1.evaluate(() => { window.frphi.recordUI.aiSend('写一份 12 级谱，蓝键多点'); });
await sleep(1500);
const aiRes = await p1.evaluate(() => ({ notes: window.frphi.editor.notes.length, types: window.frphi.editor.notes.reduce((m, n) => (m[n.type] = (m[n.type] || 0) + 1, m), {}) }));
log('ai offline:', JSON.stringify(aiRes));
if (aiRes.notes < 8) errors.push('ai offline chart failed');
await p1.evaluate(() => document.getElementById('aiScrim').click()); // 关掉 AI 抽屉，避免遮罩挡住后面的面板/弹窗
await sleep(150);

// ---------- 5. 流式 zip 导入/导出（进度 + 取消 + 往返） ----------
const rt = await p1.evaluate(async () => {
  const f = window.frphi, e = f.editor;
  const blob = await f.buildPezBlob({ ...e.meta }, e.lines, e.notes, { noiseAreas: e.noiseAreas, videos: e.videos, extraEffects: e.extraEffects, extraAssets: {} });
  const prog = [];
  const back = await f.importPez(new File([blob], 'out.zip', { type: 'application/zip' }), { onProgress: (p, label) => prog.push(Math.round(p * 100)) });
  let cancelled = false; let cancelErr = '';
  try { await f.importPez(new File([blob], 'out.zip', { type: 'application/zip' }), { isCancelled: () => { cancelled = true; return true; } }); } catch (ex) { cancelErr = String(ex.message); }
  // 资源包 zip（JSZip 导出 → 流式读）
  const pgr = { formatVersion: 3, offset: 0, judgeLineList: [{ bpm: 120, judgeLineMoveEvents: [], judgeLineRotateEvents: [], judgeLineDisappearEvents: [], speedEvents: [], notesAbove: [{ type: 1, time: 0, positionX: 0, holdTime: 0, speed: 1 }], notesBelow: [] }] };
  const p1r = await f.importPez(new File([JSON.stringify(pgr)], 'pgr.json', { type: 'application/json' }));
  const pec = '0\nbp 0 120\nn1 0 0 0 1 0\nn2 0 4 8 256 1 0';
  const p2r = await f.importPez(new File([pec], 'x.pec', { type: 'text/plain' }));
  return { size: blob.size, via: back.via, prog, cancelErr, notesBefore: e.notes.length, notesAfter: back.notes.length, noiseAfter: back.noiseAreas.length, pgr: { fmt: p1r.format, notes: p1r.notes.length, types: p1r.notes.map((n) => n.type) }, pec: { fmt: p2r.format, notes: p2r.notes.length, types: p2r.notes.map((n) => n.type) } };
});
log('import/export:', JSON.stringify(rt));
if (rt.via !== 'zipstream' || rt.cancelErr !== 'cancelled' || rt.notesAfter !== rt.notesBefore || rt.noiseAfter !== 1) errors.push('zipstream/roundtrip failed');
if (rt.pgr.fmt !== 'pgr' || rt.pec.fmt !== 'pec') errors.push('pgr/pec import failed');

// ---------- 6. 撤销 200 步 / 贴边滚动 / 图层合并 ----------
const core = await p1.evaluate(() => {
  const f = window.frphi, e = f.editor, ops = f.recordUI.panelOps;
  for (let i = 0; i < 230; i++) e.withUndo(() => { e.notes.push({ type: 1, startMs: i, endMs: i, posX: 0, lineId: e.activeLineId, above: true, size: 1 }); e.markNotesDirty(); e.touch(); });
  const undoDepth = e.undoDepth();
  e.autoEdgeScroll = true; const spTop = e._updateEdgeScroll(20); const spMid = e._updateEdgeScroll(450); e.autoEdgeScroll = false; const spOff = e._updateEdgeScroll(20); e.autoEdgeScroll = true;
  // 图层：两条线分两层 → 合并
  const baseId = e.nextLineId++;
  e.beginTx(); const nl = JSON.parse(JSON.stringify(e.lines[0])); nl.id = baseId; nl.name = 'line2'; nl.zOrder = (e.lines[0].zOrder || 0) + 1; nl._cache = null; e.lines.push(nl); e.touch(); e.endTx();
  const layerA = nl.zOrder, layerB = e.lines[0].zOrder || 0;
  const merged = ops.mergeLayer(layerA, layerB);
  const afterMerge = { lines: e.lines.map((l) => l.zOrder), order: ops.layerOrderList(), merged };
  return { undoDepth, spTop, spMid, spOff, afterMerge };
});
log('core:', JSON.stringify(core));
if (core.undoDepth !== 200) errors.push('undo depth != 200');
if (!(core.spTop > 0) || core.spMid !== 0 || core.spOff !== 0) errors.push('edge scroll speed wrong');
if (core.afterMerge.merged !== 1 || core.afterMerge.order.length !== 1) errors.push('layer merge failed');

// ---------- 7. 键盘焦点导航（quickOp=1 → 方向键/回车/ESC） ----------
await p1.bringToFront(); // 后台标签页 rAF 会被暂停（面板滑入动画/焦点框都靠 rAF），先把被测页切到前台
await p1.evaluate(() => { window.frphi.state.recPrefs.quickOp = 1; window.frphi.editor.openLinePanel(); window.frphi.recordUI.callbacks.onPanelState?.(); });
await p1.waitForFunction(() => { const r = document.querySelector('#linePanel .p-row'); if (!r) return false; const b = r.getBoundingClientRect(); return b.width > 0 && b.left > 0 && b.right <= innerWidth; }, { timeout: 4000 });
const nav = await p1.evaluate(async () => {
  const ui = window.frphi.recordUI;
  const scope = ui.navScope().scope;
  const fire = (key) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  fire('ArrowDown'); fire('ArrowDown');
  const box = document.getElementById('kbFocusBox');
  const res = { scope, idx: ui.focusNav.index, n: ui.focusNav.items.length, box: !box.classList.contains('hidden'), rect: box.style.width + 'x' + box.style.height };
  fire('Escape');
  await new Promise((r) => setTimeout(r, 80));
  res.closed = !window.frphi.editor.panelOpen && box.classList.contains('hidden');
  return res;
});
log('focus nav:', JSON.stringify(nav));
if (nav.scope !== 'line' || nav.n < 1 || !nav.box || !nav.closed) errors.push('focus nav failed: ' + JSON.stringify(nav));

// ---------- 8. 像素画板（内置贴图 data URL + 保存进资源包） ----------
const pix = await p1.evaluate(async () => {
  const f = window.frphi;
  const board = f.openPixelBoard({ file: 'click', label: '蓝键', dataUrl: window.__FRPHI_TEX__.click });
  await board.ready; await new Promise((r) => setTimeout(r, 100));
  const out = { w: board.W, h: board.H, layers: board.layers.length };
  const c = board.canvas, r = c.getBoundingClientRect();
  const pt = (bx, by) => { const [sx, sy] = board._b2s(bx, by); return { clientX: r.left + sx, clientY: r.top + sy }; };
  const fire = (type, bx, by) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, ...pt(bx, by) }));
  board.addLayer(); board.tool = 0; board.shape = 0; board.brushSize = 4; board.h = 0; board.s = 1; board.v = 1; board.alphaPercent = 100;
  fire('pointerdown', 10, 10); fire('pointermove', 20, 10); fire('pointerup', 20, 10);
  out.brush = Array.from(board.activeLayer.ctx.getImageData(15, 10, 1, 1).data);
  board.tool = 2; fire('pointerdown', 50, 50); fire('pointerup', 50, 50);
  out.bucket = Array.from(board.activeLayer.ctx.getImageData(50, 50, 1, 1).data);
  board.tool = 0; board.shape = 3; board.h = 120;
  fire('pointerdown', 2, 2); fire('pointermove', 8, 8); fire('pointerup', 8, 8); board.shape = 0;
  board.tool = 4; fire('pointerdown', 2, 2); fire('pointermove', 9, 9); fire('pointerup', 9, 9);
  out.sel = board.sel; out.copy = board.copySelection(false); board.sel = { x: 30, y: 30, w: 4, h: 4 }; out.paste = board.pasteClipboard();
  out.pasted = Array.from(board.activeLayer.ctx.getImageData(32, 32, 1, 1).data);
  out.scale = board.scaleSelection(2); out.del = board.deleteSelection();
  const blob = await board.exportBlob(); out.blobSize = blob ? blob.size : 0;
  out.undoOk = (() => { const n = board.undoStack.length; board.undo(); board.redo(); return board.undoStack.length === n; })();
  board.close(null);
  return out;
});
log('pixel board:', JSON.stringify(pix));
if (!(pix.w > 0 && pix.brush[3] === 255 && pix.bucket[3] === 255 && pix.copy && pix.paste && pix.scale && pix.del && pix.blobSize > 0 && pix.undoOk)) errors.push('pixel board failed');
// 像素画板 → 保存到资源包（走真实 UI：选贴图 → 画一笔 → 保存 → 启用资源包）
const pixFlow = await p1.evaluate(async () => {
  const f = window.frphi;
  f.openPixelBoardFlow();
  await new Promise((r) => setTimeout(r, 250));
  const btn = [...document.querySelectorAll('#modalRoot .modal-btn')].find((b) => b.textContent === '蓝键');
  if (!btn) return { err: 'no dialog button' };
  btn.click(); await new Promise((r) => setTimeout(r, 600));
  const board = window.__frphiPixelBoard; if (!board) return { err: 'no board' };
  const c = board.canvas, r = c.getBoundingClientRect(); const [sx, sy] = board._b2s(20, 20);
  const mk = (type, buttons) => new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons, clientX: r.left + sx, clientY: r.top + sy });
  board.tool = 0; board.shape = 0; board.h = 200; board.s = 1; board.v = 1;
  c.dispatchEvent(mk('pointerdown', 1)); c.dispatchEvent(mk('pointerup', 0));
  await new Promise((r2) => setTimeout(r2, 100));
  document.querySelector('.pb-btn.primary')?.click();
  await new Promise((r2) => setTimeout(r2, 700));
  const meta = JSON.parse(localStorage.getItem('frphi_respack') || 'null');
  return { result: window.frphi.lastPixelResult, respackActive: !!(meta && meta.active), list: meta ? meta.list.length : 0, overlayGone: !document.querySelector('.pb-overlay') };
});
log('pixel→respack:', JSON.stringify(pixFlow));
if (!pixFlow || pixFlow.err || !pixFlow.respackActive || pixFlow.result?.file !== 'click' || !pixFlow.overlayGone) errors.push('pixel→respack flow failed: ' + JSON.stringify(pixFlow));
await p1.evaluate(() => { window.frphi.applyResPackById(''); const meta = JSON.parse(localStorage.getItem('frphi_respack') || 'null'); if (meta) { meta.list = []; meta.active = ''; localStorage.setItem('frphi_respack', JSON.stringify(meta)); } });
await sleep(200);

// ---------- 9. WebGL GLSL effects ----------
const gl = await p1.evaluate(async () => {
  const mod = await import(new URL('js/glfx.js', location.href).href);
  const out = { supported: mod.glfxSupported() };
  if (!out.supported) return out;
  const src = document.createElement('canvas'); src.width = 160; src.height = 90;
  const x = src.getContext('2d'); x.fillStyle = '#ff8040'; x.fillRect(0, 0, 160, 90); x.fillStyle = '#2040ff'; x.fillRect(40, 20, 80, 50);
  const fx = new mod.GlFx(); out.ok = fx.ok; out.res = {};
  const probe = (px, py) => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const cx = c.getContext('2d'); cx.drawImage(fx.canvas, 0, 0); return Array.from(cx.getImageData(px, py, 1, 1).data); };
  const names = ['grayscale', 'chromatic', 'pixel', 'vignette', 'noise', 'fisheye', 'shockwave', 'glitch', 'radialBlur', 'circleBlur'];
  for (const n of names) {
    const vars = {};
    if (n === 'vignette') { vars.radius = 15; vars.extend = 0.25; vars.color = [0, 0, 0, 1]; }
    if (n === 'shockwave') { vars.progress = 0.2; vars.width = 0.1; vars.distortion = 0.8; vars.expand = 10; vars.centerX = 0.5; vars.centerY = 0.5; }
    if (n === 'glitch') { vars.power = 0.1; vars.rate = 1; vars.speed = 1; vars.blockCount = 12; }
    if (n === 'radialBlur') { vars.power = 0.05; vars.sampleCount = 6; vars.centerX = 0.5; vars.centerY = 0.5; }
    if (n === 'pixel') vars.size = 12; if (n === 'circleBlur') vars.size = 16; if (n === 'noise') { vars.seed = 3; vars.power = 0.1; }
    if (n === 'chromatic') vars.power = 0.08; if (n === 'fisheye') vars.power = -0.3; if (n === 'grayscale') vars.factor = 1;
    const ok = fx.apply(src, [{ name: n, time: 2.5, vars }]);
    out.res[n] = { ok, px: probe(80, 45), corner: probe(2, 2), failed: fx.failed.has(n) };
  }
  return out;
});
log('glfx:', JSON.stringify({ supported: gl.supported, ok: gl.ok, allOk: gl.res ? Object.values(gl.res).every((r) => r.ok && !r.failed) : null, gray: gl.res?.grayscale?.px, vigCorner: gl.res?.vignette?.corner }));
if (gl.supported && gl.ok) {
  if (!Object.values(gl.res).every((r) => r.ok && !r.failed)) errors.push('glfx preset failed');
  if (gl.res.grayscale.px[0] !== gl.res.grayscale.px[1] || gl.res.grayscale.px[1] !== gl.res.grayscale.px[2]) errors.push('glfx grayscale wrong');
}
// 编辑器内真实渲染路径（打歌 + effects 生效不报错）
await p1.evaluate(async () => {
  const f = window.frphi, e = f.editor;
  e.extraEffects = JSON.stringify([{ shader: '/grayscale.glsl', start: [0, 0, 1], end: [16, 0, 1], vars: { factor: { start: 1 } } }]);
  e._parseEffects();
  f.recordUI.enterPlay(false);
});
await sleep(500);
const fxRun = await p1.evaluate(() => ({ playing: window.frphi.editor.playMode, fx: window.frphi.editor.effects.length, gl: !!(window.frphi.editor._glfx && window.frphi.editor._glfx.ok) }));
await p1.evaluate(() => window.frphi.recordUI.exitPlay());
log('effects in record:', JSON.stringify(fxRun));
if (fxRun.fx !== 1 || !fxRun.playing) errors.push('effects runtime failed');

// ---------- 10. 联机 Coop /「你写我打」双页流程 ----------
const hostInfo = await p1.evaluate(async () => {
  const f = window.frphi;
  f.editor.withUndo(() => { f.editor.addNote({ type: 1, startMs: 400, endMs: 400, posX: 0, pass: 1, lineId: f.editor.activeLineId, above: true, size: 1 }); });
  const pw = f.hostRoom({ name: '房主', pwDigits: 4, chart: '' });
  await f.refreshRoomMedia();
  f.recordUI.callbacks.onChartChanged();
  return { pw, role: f.Coop.role, media: !!f.Coop.media?.music };
});
await sleep(350);
const joinRes = await p2.evaluate(async (pw) => {
  const f = window.frphi;
  const r = await f.joinRoom({ pw, name: '打手' });
  await new Promise((r2) => setTimeout(r2, 500));
  const tab = f.state.tabs.find((t) => t.roomRole === 'client');
  const d = tab ? JSON.parse(localStorage.getItem('frphi_draft_' + tab.id) || 'null') : null;
  return { ok: r.ok, music: !!tab?.music, id: f.Coop.myId, players: f.Coop.players.map((p) => p.name), tabName: tab?.name, notes: d ? d.notes.length : -1 };
}, hostInfo.pw);
log('coop join:', JSON.stringify({ host: hostInfo, join: joinRes }));
if (!hostInfo.pw || !joinRes.ok || !joinRes.music || joinRes.notes < 1) errors.push('coop join/media failed');
await p1.evaluate(() => window.frphi.coopOps.setFrame(0, 1)); await sleep(120);
await p2.evaluate(() => window.frphi.coopOps.setFrame(1, 2)); await sleep(220);
await p1.evaluate(() => window.frphi.coopOps.sendChat('准备好了吗')); await sleep(200);
await p1.evaluate(() => { const f = window.frphi; f.editor.withUndo(() => { f.editor.addNote({ type: 3, startMs: 900, endMs: 900, posX: 0.5, pass: 1, lineId: f.editor.activeLineId, above: true, size: 1 }); }); f.recordUI.callbacks.onChartChanged(); });
await sleep(500);
const coopMid = await p2.evaluate(() => { const f = window.frphi; const tab = f.state.tabs.find((t) => t.roomRole === 'client'); const d = JSON.parse(localStorage.getItem('frphi_draft_' + tab.id) || 'null'); return { colors: f.Coop.players.map((p) => p.color), chat: f.Coop.chatLog.map((c) => c.n + ':' + c.d), notes: d ? d.notes.length : -1 }; });
log('coop mid:', JSON.stringify(coopMid));
if (JSON.stringify(coopMid.colors) !== '[1,2]' || coopMid.notes !== joinRes.notes + 1 || !coopMid.chat.length) errors.push('coop frame/chat/chart failed');
await p1.evaluate(() => window.frphi.togglePlayerWindow(true));
const pwin = await p1.evaluate(() => { const w = document.getElementById('playerWindow'); return { open: !w.classList.contains('hidden'), rows: w.querySelectorAll('.pw-item').length, actions: [...w.querySelectorAll('#pwActions .pw-btn')].map((b) => b.textContent) }; });
log('player window:', JSON.stringify(pwin));
if (!pwin.open || pwin.rows !== 2 || !pwin.actions.includes('开始你写我打')) errors.push('player window failed');
await p1.evaluate(() => window.frphi.coopOps.requestStart(0.1)); await sleep(200);
const askPending = await p2.evaluate(() => window.frphi.Coop.pendingAsk);
await p2.evaluate(() => window.frphi.coopOps.confirmPlayer());
await sleep(600);
// 等两端都真正进入打歌（打开联机项目 + 等待房间音频解码，耗时会波动）
await Promise.all([
  p1.waitForFunction(() => window.frphi.state.view === 'record' && window.frphi.editor.playMode, { timeout: 9000, polling: 100 }),
  p2.waitForFunction(() => window.frphi.state.view === 'record' && window.frphi.editor.playMode, { timeout: 9000, polling: 100 }),
]);
await sleep(200);
const play = [await p1.evaluate(() => ({ view: window.frphi.state.view, play: window.frphi.editor.playMode, manual: window.frphi.editor.manualPlay })), await p2.evaluate(() => ({ view: window.frphi.state.view, play: window.frphi.editor.playMode, manual: window.frphi.editor.manualPlay, notes: window.frphi.editor.notes.length }))];
log('coop start:', JSON.stringify({ askPending, play }));
if (!askPending || !play[0].play || play[0].manual || !play[1].play || !play[1].manual) errors.push('you-write-i-play start failed: ' + JSON.stringify(play));
await p1.evaluate(() => window.frphi.coopOps.pauseGame()); await sleep(350);
const paused = [await p1.evaluate(() => window.frphi.audio.playing), await p2.evaluate(() => window.frphi.audio.playing)];
await p1.evaluate(() => window.frphi.coopOps.resumeGame()); await sleep(4200);
const resumed = [await p1.evaluate(() => window.frphi.audio.playing), await p2.evaluate(() => window.frphi.audio.playing)];
await p1.evaluate(() => window.frphi.coopOps.stopGame()); await sleep(300);
const stopped = [await p1.evaluate(() => window.frphi.editor.playMode), await p2.evaluate(() => window.frphi.editor.playMode)];
log('coop pause/resume/stop:', JSON.stringify({ paused, resumed, stopped }));
if (paused[0] || paused[1] || !resumed[0] || !resumed[1] || stopped[0] || stopped[1]) errors.push('coop pause/resume/stop failed');
await p1.evaluate(() => window.frphi.closeCoopRoom()); await sleep(350);
const afterClose = [await p1.evaluate(() => window.frphi.Coop.role), await p2.evaluate(() => ({ role: window.frphi.Coop.role, play: window.frphi.editor.playMode }))];
log('coop close:', JSON.stringify(afterClose));
if (afterClose[0] !== 0 || afterClose[1].role !== 0) errors.push('coop close failed');

// ---------- 11. 主界面 AI agent 命令（离线 meta/生成歌曲 + 项目命令） ----------
const agentRes = await p1.evaluate(async () => {
  const f = window.frphi;
  f.showHome();
  const n0 = f.state.tabs.length;
  const r1 = await f.homeAgentCtx().projectOp({ action: 'new', cmd: 'project' });
  const n1 = f.state.tabs.length;
  const r2 = await f.homeAgentCtx().applyMeta({ name: 'agent 改名', bpm: 150 });
  const cur = f.state.tabs[f.state.current];
  const r3 = f.homeAgentCtx().undoAgent();
  return { r1, n0, n1, r2, name: cur?.name, bpm: cur?.bpm, r3, n2: f.state.tabs.length };
});
log('home agent:', JSON.stringify(agentRes));
if (agentRes.n1 !== agentRes.n0 + 1 || agentRes.name !== 'agent 改名' || agentRes.bpm !== '150' || agentRes.n2 !== agentRes.n0) errors.push('home agent commands failed');

log('ERRORS:', JSON.stringify(errors));
await browser.close();
process.exit(errors.length ? 1 : 0);
