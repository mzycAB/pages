// FRPHI 网页端 — 单元回归（Node 22 ESM，无第三方依赖）
// 运行：node FRPHI_HTML/html/tests/unit.mjs
import assert from 'node:assert';
import { parseRpe, parsePgr, parsePec, buildChartJson, noiseSample, noiseActive, noiseJammedAt, NoiseTimeIndex, BpmMap } from '../js/chart.js';
import {
  applyAiJsonLines, styleParse, styleDescribe, enforceStyle, analyzeBeatsBuffer, autoChart,
  patternRewrite, looksMonotone, diversifyTypes, enhanceChart, patternSequence,
  splitAgentCommands, executeAgentCommand, stripHtml, parseDdgResults, parseBingResults,
  isContextOverflow, compressHistory, loadAiMemory, saveAiMemory, clearAiMemory, memoryCompressedCount, MEMORY_KEEP_RECENT,
} from '../js/ai.js';
import { nearestIndex } from '../js/focusnav.js';
import { crc32, ZipStream } from '../js/zipstream.js';

// 最小 localStorage 桩（Node 下测 memory.md 持久化逻辑）
const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
};

// ---------- 1. RPE: multi-layer + noise + vLines inference ----------
const rpe = {
  META: { name: 'T', composer: 'C', charter: 'X', level: '12', offset: 100, RPEVersion: 150 },
  BPMList: [{ bpm: 120, startTime: [0, 0, 1] }],
  judgeLineList: [{
    Name: 'L1', Texture: 'line.png', father: -1, rotateWithFather: false, isCover: 0, zOrder: 1,
    eventLayers: [
      { moveXEvents: [{ startTime: [0, 0, 1], endTime: [4, 0, 1], start: 0, end: 675, easingType: 1 }], moveYEvents: [], rotateEvents: [], speedEvents: [], alphaEvents: [] },
      { moveXEvents: [{ startTime: [0, 0, 1], endTime: [4, 0, 1], start: 0, end: 0, easingType: 1 }], moveYEvents: [], rotateEvents: [], speedEvents: [], alphaEvents: [] },
    ],
    extended: {},
    notes: [
      { type: 1, above: 1, startTime: [0, 1, 16], endTime: [0, 1, 16], positionX: 675 * 0.75, yOffset: 0, alpha: 255, size: 1, speed: 1, isFake: 0 },
      { type: 2, above: 1, startTime: [1, 0, 1], endTime: [2, 0, 1], positionX: -675 * 0.75, yOffset: 0, alpha: 255, size: 1, speed: 1, isFake: 0 },
    ],
  }],
  blockAreaList: [
    { Name: 'N1', bottomLeft: { x: -300, y: -100 }, topRight: { x: 100, y: 200 }, appearTime: [0, 0, 1], disappearTime: [8, 0, 1], isInvert: false, layerId: 'A', activeIntervals: [{ startTime: [1, 0, 1], endTime: [2, 0, 1], readyFlash: true }], moveXEvents: [], moveYEvents: [], rotateEvents: [], scaleXEvents: [], scaleYEvents: [] },
    { Name: 'N2', bottomLeftPercentage: { x: 0.25, y: 0.75 }, topRightPercentage: { x: 0.75, y: 0.25 }, appearTime: 1.0, disappearTime: 3.0, enableTime: 1.5, disableTime: 2.5, isSubtract: false, moveEvents: [], rotateEvents: [], scaleEvents: [] },
  ],
};
const p = parseRpe(rpe);
assert.equal(p.lines.length, 1);
const kfEnd = p.lines[0].keyframes.find((k) => k.timeMs >= 2000);
assert.ok(kfEnd && Math.abs(kfEnd.moveX - 1) < 1e-6, 'multi-layer sum moveX=' + (kfEnd && kfEnd.moveX));
assert.equal(p.vLines, 8); assert.equal(p.hLines, 16);
assert.equal(p.noiseAreas.length, 2);
const n1 = p.noiseAreas[0];
assert.equal(n1.left, -300); assert.equal(n1.right, 100); assert.equal(n1.top, 200);
assert.equal(n1.appearMs, 100); assert.equal(n1.disappearMs, 4100);
assert.equal(n1.intervals.length, 1); assert.equal(n1.intervals[0].startMs, 600); assert.equal(n1.intervals[0].readyFlash, 0.5);
assert.ok(noiseActive(n1, 700)); assert.ok(!noiseActive(n1, 300));
const n2 = p.noiseAreas[1];
assert.equal(n2.left, -337.5); assert.equal(n2.right, 337.5); assert.equal(n2.top, 225); assert.equal(n2.bottom, -225);
assert.equal(n2.appearMs, 1000); assert.equal(n2.disappearMs, 3000); assert.equal(n2.intervals[0].startMs, 1500); assert.equal(n2.intervals[0].endMs, 2500);
const smp = noiseSample(n1, 700, 1600, 900);
assert.ok(smp && smp.active && smp.intensity === 1);
assert.ok(noiseJammedAt([n1], 800, 450, 700, 1600, 900));
assert.ok(!noiseJammedAt([n1], 800, 450, 300, 1600, 900));
n1.dirty = true; n1.rectKeys = [{ timeMs: 600, left: -100, bottom: -50, right: 100, top: 50 }, { timeMs: 1600, left: 0, bottom: 0, right: 200, top: 100 }];
const json = buildChartJson(p.meta, p.lines, p.notes, 'm.mp3', 'b.png', p.noiseAreas);
const out = JSON.parse(json);
assert.equal(out.blockAreaList.length, 2);
assert.ok(out.blockAreaList[0].moveXEvents.length >= 1 && out.blockAreaList[0].moveXEvents[0].anchor && out.blockAreaList[0].moveXEvents[0].anchor.x === 0.5);
assert.ok(out.blockAreaList[0]._frphi && out.blockAreaList[0]._frphi.rectKeys.length === 2);
assert.equal(out.blockAreaList[1].bottomLeftPercentage.x, 0.25);
assert.equal(out.META.RPEVersion, 220);

// ---------- 2. PGR ----------
const pgr = {
  formatVersion: 3, offset: 0.5,
  judgeLineList: [{
    bpm: 150,
    judgeLineMoveEvents: [{ startTime: 0, endTime: 32, start: 0.5, end: 0.5, start2: 0.25, end2: 0.75 }],
    judgeLineRotateEvents: [{ startTime: 0, endTime: 32, start: 0, end: 90 }],
    judgeLineDisappearEvents: [{ startTime: 0, endTime: 32, start: 1, end: 0.5 }],
    speedEvents: [{ startTime: 0, endTime: 1e9, value: 1 }],
    notesAbove: [
      { type: 1, time: 0, positionX: 4, holdTime: 0, speed: 1 },
      { type: 3, time: 16, positionX: -4, holdTime: 8, speed: 1 },
      { type: 4, time: 32, positionX: 0, holdTime: 0, speed: 1 },
    ],
    notesBelow: [{ type: 2, time: 48, positionX: 0, holdTime: 0, speed: 1 }],
  }],
};
const g = parsePgr(pgr);
assert.equal(g.lines.length, 1); assert.equal(g.notes.length, 4);
const unit = 60 / 32 / 150;
assert.equal(g.notes[0].startMs, 500);
assert.equal(g.notes[0].type, 1); assert.equal(g.notes[1].type, 2); assert.equal(g.notes[2].type, 3); assert.equal(g.notes[3].type, 4);
assert.equal(g.notes[1].startMs, Math.round((16 * unit + 0.5) * 1000));
assert.equal(g.notes[1].endMs, Math.round(((16 + 8) * unit + 0.5) * 1000));
assert.equal(g.notes[3].above, false);
assert.ok(Math.abs(g.notes[0].posX - 4 * 0.1125) < 1e-9);
assert.equal(g.lines[0].posPct, 75); assert.equal(g.bpm, 150);
const firstKf = g.lines[0].keyframes[0], lastKf = g.lines[0].keyframes[g.lines[0].keyframes.length - 1];
assert.ok(Math.abs(firstKf.alpha - 1) < 1e-6 && Math.abs(lastKf.alpha - 0.5) < 1e-6 && Math.abs(lastKf.rotate - 90) < 1e-6 && Math.abs(lastKf.speed - 4.5) < 1e-6);

// ---------- 3. PEC ----------
const pec = `1000
bp 0 120
n1 0 4 512 1 0
n2 0 8 16 -256 1 0 # 1.5 & 1.2
cp 0 0 1024 700
cm 0 16 32 0 1400
cv 0 0 5.85`;
const c = parsePec(pec);
assert.equal(c.notes.length, 2); assert.equal(c.notes[0].type, 1); assert.equal(c.notes[1].type, 2);
assert.ok(Math.abs(c.notes[1].speed - 1.5) < 1e-9 && Math.abs(c.notes[1].size - 1.2) < 1e-9);
assert.equal(c.notes[0].startMs, 2850); assert.equal(c.bpm, 120);
assert.equal(c.lines.length, 1); assert.ok(c.lines[0].keyframes.length >= 2);

// ---------- 4. AI JSON Lines apply ----------
const ed = {
  meta: { name: 'x', bpm: 120, hLines: 4, vLines: 8 },
  lines: [{ id: 0, posPct: 60, speed: 1, alpha: 1, keyframes: [], moveX: 0, moveY: 0, rotate: 0, scaleX: 1, scaleY: 1, zOrder: 0, name: 'line', texture: '', lineText: '', textEvents: [], colorEvents: [], fatherId: -1, ctrlY: [], ctrlPos: [], ctrlSize: [], ctrlAlpha: [], incline: [], cover: false }],
  notes: [], noiseAreas: [], activeLineId: 0, nextLineId: 1, durationMs: () => 60000,
  lineById(id) { return this.lines.find((l) => l.id === id); },
  beginTx() {}, touch() {}, endTx() {}, markNotesDirty() {}, invalidate() {}, cb: {},
};
const reply = '好的，帮你写一段：\n{"note":1,"t":1000,"x":0.5}\n{"note":2,"t":2000,"x":-0.25,"end":2600}\n{"kf":0,"t":0,"x":0,"y":0,"r":0,"sp":1,"a":1}\n{"kf":0,"t":4000,"x":0.5,"y":0,"r":30,"sp":1,"a":1}\n{"na":1,"l":-100,"b":-50,"r":100,"t":50,"appear":1000,"disappear":5000}\n{"fix":0,"x":-0.5}';
const r = applyAiJsonLines(reply, ed);
assert.equal(ed.notes.length, 2);
assert.equal(ed.notes[1].type, 2); assert.equal(ed.notes[1].endMs, 2600);
assert.equal(ed.lines[0].keyframes.length, 2); assert.equal(ed.noiseAreas.length, 1);
assert.equal(ed.notes[0].posX, -0.5);
assert.equal(r.changed, 6);
const sp = styleParse('写一份 12 级谱，蓝键多点，更密');
assert.equal(sp.level, 12); assert.ok(sp.blue && sp.denser);

// ---------- 5. beats / autochart ----------
const sr = 44100, secs = 8;
const buf = { sampleRate: sr, numberOfChannels: 1, length: sr * secs, duration: secs, getChannelData: () => { const a = new Float32Array(sr * secs); for (let b = 0; b < secs * 2; b++) { const s0 = Math.round(b * 0.5 * sr); for (let i = 0; i < 2000; i++) a[s0 + i] += Math.sin(2 * Math.PI * 100 * i / sr) * Math.exp(-i / 500) * (b % 2 === 0 ? 0.9 : 0.3); } return a; } };
const an = analyzeBeatsBuffer(buf);
assert.ok(Math.abs(an.bpm - 120) < 1.5, 'bpm=' + an.bpm);
const notes = autoChart(an.beats, 12, 0, secs * 1000, an.bpm, sp);
assert.ok(notes.length > 8);

// ---------- 6. AI agent 命令 / 记忆 / 联网工具解析 ----------
const spl = splitAgentCommands('好的\n{"cmd":"search","q":"x"}\n{"note":1,"t":0}');
assert.equal(spl.cmds.length, 1); assert.equal(spl.cmds[0].cmd, 'search');
assert.ok(spl.text.includes('{"note":1,"t":0}') && !spl.text.includes('search'));
const calls = [];
const ctx = {
  setSetting: (k, v) => calls.push(['set', k, v]),
  applyMeta: async (f) => { calls.push(['meta', f]); return '已修改：bpm'; },
  roomOp: async (a) => { calls.push(['room', a]); return '已打开联机面板'; },
  projectOp: async (cmd) => { calls.push(['project', cmd.action]); return 'ok'; },
  generateSong: async (secs2, bpm2) => { calls.push(['song', secs2, bpm2]); return '已生成'; },
  clearChat: async () => { calls.push(['clear']); },
  undoAgent: () => { calls.push(['undo']); return '已撤回：x'; },
};
assert.equal(await executeAgentCommand({ cmd: 'setting', key: 'smoothMove', value: true }, ctx), '已开启 smoothMove（进编辑页生效）');
assert.equal(await executeAgentCommand({ cmd: 'setting', key: 'gridMode', value: 9 }, ctx), '已把 gridMode 设为 3（进编辑页生效）');
assert.equal(await executeAgentCommand({ cmd: 'setting', key: 'nope', value: true }, ctx), null);
assert.equal(await executeAgentCommand({ cmd: 'meta', bpm: 140 }, ctx), '已修改：bpm');
assert.equal(await executeAgentCommand({ cmd: 'room', action: 'open' }, ctx), '已打开联机面板');
assert.equal(await executeAgentCommand({ cmd: 'project', action: 'new' }, ctx), 'ok');
assert.equal(await executeAgentCommand({ cmd: 'song', seconds: 20, bpm: 140 }, ctx), '已生成');
assert.equal(await executeAgentCommand({ cmd: 'clear_chat' }, ctx), '已清空聊天记录和本地记忆');
assert.equal(await executeAgentCommand({ cmd: 'undo' }, ctx), '已撤回：x');
assert.equal(await executeAgentCommand({ cmd: 'search', q: 'x' }, ctx), null);
assert.deepEqual(calls.map((c) => c[0]), ['set', 'set', 'meta', 'room', 'project', 'song', 'clear', 'undo']);
assert.deepEqual(calls[1], ['set', 'gridMode', 3]);
assert.equal(calls[4][1], 'new'); assert.deepEqual(calls[5], ['song', 20, 140]);
assert.equal(stripHtml('<b>a</b><script>x</script>&amp; b'), 'a & b');
assert.deepEqual(parseDdgResults('<a class="result__a" href="#">你好 &amp; 世界</a><a class="result__a" href="#">二</a>'), ['你好 & 世界', '二']);
assert.deepEqual(parseBingResults('<h2><a href="#">标题一</a></h2><h2><a>标题二</a></h2>'), ['标题一', '标题二']);
assert.ok(isContextOverflow(new Error('HTTP 400 This model\'s maximum context length is 8192 tokens')));
assert.ok(isContextOverflow(Object.assign(new Error('payload'), { status: 413 })));
assert.ok(!isContextOverflow(new Error('HTTP 401 unauthorized')));

// memory.md：保存/读取/清空 + 上下文超长压缩（mock fetch）
saveAiMemory('用户喜欢蓝键为主');
assert.equal(loadAiMemory(), '用户喜欢蓝键为主');
clearAiMemory();
assert.equal(loadAiMemory(), ''); assert.equal(memoryCompressedCount(), 0);
let fetchCalls = 0;
globalThis.fetch = async (url, init) => {
  fetchCalls++;
  const body = JSON.parse(init.body);
  assert.ok(/记忆整理器/.test(body.messages[0].content));
  return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '# 长期记忆\n- 用户偏好蓝键\n- 项目 BPM 140' } }] }) };
};
const hist = Array.from({ length: 16 }, (_, i) => [i % 2 === 0, '消息 ' + i]);
const ep = { baseUrl: 'https://mock/v1', apiKey: 'k', model: 'm' };
const okc = await compressHistory(ep, hist, 0, hist.length - MEMORY_KEEP_RECENT);
assert.equal(okc, true); assert.equal(fetchCalls, 1);
assert.ok(loadAiMemory().includes('长期记忆'));
assert.equal(memoryCompressedCount(), 6);
clearAiMemory();
assert.equal(loadAiMemory(), ''); assert.equal(memoryCompressedCount(), 0);

// ---------- 7. 键盘焦点导航 / 流式 zip CRC ----------
const rects = [
  { left: 0, top: 0, width: 100, height: 40 }, { left: 120, top: 0, width: 100, height: 40 }, { left: 0, top: 60, width: 100, height: 40 },
];
assert.equal(nearestIndex(rects, -1, 2), 0);
assert.equal(nearestIndex(rects, 0, 2), 1);
assert.equal(nearestIndex(rects, 1, 2), 1);       // 到边界停在原地
assert.equal(nearestIndex(rects, 0, 1), 2);
assert.equal(nearestIndex(rects, 2, -1), 0);
assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);


// ---------- 8. ChartStyle 对齐 Android（词向、权重、占比、密度、长条保住） ----------
{
  const spLess = styleParse('蓝键少一点，红键多一点');
  assert.ok(spLess.tap < 1 && spLess.flick > 1, 'tap=' + spLess.tap + ' flick=' + spLess.flick);
  assert.equal(spLess.any, true);
  assert.ok(/红键更多/.test(styleDescribe(spLess)) && /蓝键更少/.test(styleDescribe(spLess)));
  const spMore = styleParse('写一份 12 级谱，蓝键多点，更密');
  assert.equal(spMore.tap, 2.2); assert.equal(spMore.density, 1.25); assert.ok(spMore.any);
  const spHold = styleParse('长条多一点');
  assert.equal(spHold.hold, 2.2);
  assert.equal(styleParse('来一份普通的谱').any, false);

  // 占比：要求蓝键更多 → 蓝键占比明显上升；要求黄键更多 → 黄键占比上升
  const mk = (i, type) => ({ type, startMs: i * 200, endMs: type === 2 ? i * 200 + 300 : i * 200, posX: 0, pass: 1, lineId: 0, above: true, fake: false });
  const base = Array.from({ length: 100 }, (_, i) => mk(i, i % 2 ? 4 : 3)); // 全红黄
  const styled = enforceStyle(base, styleParse('蓝键更多'), 30000, 120, 0);
  const blueCnt = styled.filter((n) => n.type === 1).length;
  assert.ok(blueCnt >= 55, 'blueCnt=' + blueCnt);
  // 长条多一点：原谱 25% 长条不能被默认 8% 占比压少
  const withHold = Array.from({ length: 100 }, (_, i) => mk(i, i % 4 === 0 ? 2 : 1));
  const afterHold = enforceStyle(withHold, styleParse('长条多一点'), 30000, 120, 0);
  assert.ok(afterHold.filter((n) => n.type === 2).length >= 25, 'holds kept');
  // 更密 → 音符增加；稀一点 → 音符减少
  const denseOut = enforceStyle(base, styleParse('更密'), 30000, 120, 0);
  assert.ok(denseOut.length > base.length, 'dense ' + denseOut.length);
  const sparseBase = Array.from({ length: 120 }, (_, i) => mk(i, 1));
  const sparseOut = enforceStyle(sparseBase, styleParse('稀一点'), 30000, 120, 0);
  assert.ok(sparseOut.length < sparseBase.length, 'sparse ' + sparseOut.length);
}

// ---------- 9. PatternLibrary / AutoChart 对齐 Android ----------
{
  const mk = (i, type) => ({ type, startMs: i * 200, endMs: type === 2 ? i * 200 + 300 : i * 200, posX: 0, pass: 1, lineId: 0, above: true, fake: false });
  const seq = patternSequence(8);
  assert.ok(seq.length >= 6 && seq[0].steps.length === 8);
  const ns = Array.from({ length: 56 }, (_, i) => ({ type: 1, startMs: i * 250, endMs: i * 250, posX: 0, pass: 1, lineId: 0, above: true, fake: false }));
  assert.equal(looksMonotone(ns), true); // 全部同一位置
  const rw = patternRewrite(ns, 12, 100000);
  assert.equal(rw.length, ns.length);
  assert.ok(rw.every((n, i) => n.startMs === ns[i].startMs));
  assert.ok(new Set(rw.map((n) => Math.round(n.posX * 100))).size >= 3, 'rewrite spreads positions');
  assert.ok(rw.some((n) => n.type !== 1), 'rewrite changes types');
  const arc = ns.map((n, i) => ({ ...n, posX: -0.75 + (i % 7) * 0.25 }));
  assert.equal(looksMonotone(arc), true); // 同方向等步长爬楼梯
  const scattered = arc.map((n, i) => ({ ...n, posX: [0.75, -0.25, 0.25, -0.75, 0, 0.5, -0.5][i % 7] }));
  assert.equal(looksMonotone(scattered), false);
  const div = diversifyTypes(Array.from({ length: 40 }, (_, i) => mk(i, 1)), 6, 100000);
  assert.ok(div.some((n) => n.type === 4) && div.some((n) => n.type === 3) && div.some((n) => n.type === 2), 'diversify types');
  const enh = enhanceChart(Array.from({ length: 64 }, (_, i) => ({ ...mk(i, 1), startMs: i * 90 })), 12, 60000, 150);
  assert.ok(enh.length <= 64 && enh.length > 10);
  // autoChart: 目标数量 = round((0.7+d*0.13)*秒) 且越难越密
  const beats = Array.from({ length: 64 }, (_, i) => ({ ms: i * 250, strength: 0.5 + (i % 3) * 0.25, low: 1, high: 1, sustainMs: i % 4 === 2 ? 600 : 0 }));
  const easy = autoChart(beats, 4, 0, 16000, 120, null);
  const hard = autoChart(beats, 14, 0, 16000, 120, null);
  assert.ok(easy.length >= 10 && hard.length >= 24, 'easy=' + easy.length + ' hard=' + hard.length);
  assert.ok(hard.length > easy.length, 'hard=' + hard.length + ' easy=' + easy.length);
  assert.ok(hard.every((n) => n.startMs >= 0 && n.startMs <= 16000 && n.posX >= -1 && n.posX <= 1));
  assert.ok(hard.every((n) => [1, 2, 3, 4].includes(n.type)));
  assert.ok(hard.some((n) => n.type === 2), 'sustain beat becomes hold');
  assert.ok(autoChart([], 8, 0, 10000, 120, null).length === 0);
}

// ---------- 10. NoiseTimeIndex ----------
{
  const areas = [
    { appearMs: 100, disappearMs: 4100, left: 0, bottom: 0, right: 10, top: 10 },
    { appearMs: 1000, disappearMs: 3000, left: 0, bottom: 0, right: 10, top: 10 },
    { appearMs: 5000, disappearMs: 9000, left: 0, bottom: 0, right: 10, top: 10 },
    { appearMs: 2000, disappearMs: Infinity, left: 0, bottom: 0, right: 10, top: 10 },
  ];
  const idx = new NoiseTimeIndex();
  idx.build(areas);
  assert.equal(idx.lastBuildRebuilt, true);
  const q = (t) => idx.query(t).slice().sort((a, b) => a - b);
  assert.deepEqual(q(50), []);
  assert.deepEqual(q(700), [0]);
  assert.deepEqual(q(1500), [0, 1]);
  assert.deepEqual(q(2500), [0, 1, 3]);
  assert.deepEqual(q(3500), [0, 3]);
  assert.deepEqual(q(4500), [3]);
  assert.deepEqual(q(6000), [2, 3]);
  idx.build(areas); assert.equal(idx.lastBuildRebuilt, false); // 同一列表不重排
  areas.push({ appearMs: 0, disappearMs: 200, left: 0, bottom: 0, right: 10, top: 10 });
  idx.build(areas); assert.equal(idx.lastBuildRebuilt, true);
  assert.deepEqual(q(100), [0, 4]);
}

// ---------- 11. ZIP64 流式读取 ----------
{
  // 手工构造一个 ZIP64（stored，中央目录用 0xffffffff 占位 + 0x0001 extra）
  const name = new TextEncoder().encode('a.txt');
  const data = new TextEncoder().encode('hello zip64');
  const crc = crc32(data);
  const enc = new DataView(new ArrayBuffer(8));
  const u64 = (dv, val) => { dv.setUint32(0, val >>> 0, true); dv.setUint32(4, Math.floor(val / 4294967296), true); };
  const bytes = [];
  const push = (arr) => { for (const b of arr) bytes.push(b); };
  const be = (n, len) => { const a = []; for (let i = 0; i < len; i++) a.push((n >> (8 * i)) & 0xff); return a; };
  // local header
  push(be(0x04034b50, 4)); push(be(45, 2)); push(be(0, 2)); push(be(0, 2)); push(be(0, 2)); push(be(0, 2));
  push(be(crc, 4)); push(be(data.length, 4)); push(be(data.length, 4)); push(be(name.length, 2)); push(be(0, 2));
  push(name); push(data);
  const cdOff = bytes.length;
  // central directory
  push(be(0x02014b50, 4)); push(be(45, 2)); push(be(45, 2)); push(be(0, 2)); push(be(0, 2)); push(be(0, 2)); push(be(0, 2));
  push(be(crc, 4)); push(be(0xffffffff, 4)); push(be(0xffffffff, 4)); push(be(name.length, 2)); push(be(4 + 24, 2)); push(be(0, 2));
  push(be(0, 2)); push(be(0, 2)); push(be(0, 4)); push(be(0xffffffff, 4)); push(name);
  // ZIP64 extra: id=1, size=24, uncomp 8, comp 8, locOff 8
  push(be(0x0001, 2)); push(be(24, 2));
  push(be(data.length, 4)); push(be(0, 4)); push(be(data.length, 4)); push(be(0, 4)); push(be(0, 4)); push(be(0, 4));
  const cdSize = bytes.length - cdOff;
  const z64Off = bytes.length;
  // ZIP64 EOCD record
  push(be(0x06064b50, 4)); push(be(44, 4)); push(be(0, 4)); push(be(45, 2)); push(be(45, 2)); push(be(0, 4)); push(be(0, 4));
  push(be(1, 4)); push(be(0, 4)); push(be(1, 4)); push(be(0, 4)); // entries disk/total
  push(be(cdSize, 4)); push(be(0, 4)); push(be(cdOff, 4)); push(be(0, 4));
  // ZIP64 EOCD locator
  push(be(0x07064b50, 4)); push(be(0, 4)); push(be(z64Off, 4)); push(be(0, 4)); push(be(1, 4));
  // classic EOCD with placeholders
  push(be(0x06054b50, 4)); push(be(0, 2)); push(be(0, 2)); push(be(0xffff, 2)); push(be(0xffff, 2));
  push(be(0xffffffff, 4)); push(be(0xffffffff, 4)); push(be(0, 2));
  const buf = new Uint8Array(bytes);
  const zs = new ZipStream(buf.buffer);
  assert.deepEqual(zs.names(), ['a.txt']);
  assert.equal(await zs.text('a.txt'), 'hello zip64');
}


// ---------- 12. Coop WebSocket 中继：房间媒体分片传输（跨设备路径） ----------
{
  // Node 自带 BroadcastChannel，会与同进程两个实例串台；这里模拟浏览器无 BC、只有 WebSocket 中继
  const savedBC = globalThis.BroadcastChannel, savedWS = globalThis.WebSocket;
  globalThis.BroadcastChannel = undefined;
  const hubs = [];
  class FakeWS {
    constructor(url) { this.url = url; this.readyState = 1; this.sent = []; hubs.push(this); setTimeout(() => { try { this.onopen && this.onopen(); } catch (_) {} }, 0); }
    send(data) { const m = JSON.parse(data); this.sent.push(m); for (const h of hubs) { if (h !== this && h.readyState === 1) setTimeout(() => { try { h.onmessage && h.onmessage({ data: JSON.stringify(m) }); } catch (_) {} }, 0); } }
    close() { this.readyState = 3; }
  }
  globalThis.WebSocket = FakeWS;
  const hMod = await import('../js/coop.js?coop=host');
  const cMod = await import('../js/coop.js?coop=cli');
  try {
    const pw = hMod.hostRoom({ name: '房主', pwDigits: 4, relay: 'ws://fake' });
    assert.equal(pw.length, 4);
    const bytes = new Uint8Array(80000); for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
    hMod.setRoomMedia({ music: new Blob([bytes], { type: 'audio/wav' }), musicLabel: 'room.wav', image: new Blob([new Uint8Array([9, 8, 7])], { type: 'image/png' }), imageLabel: 'bg.png' });
    let got = null;
    cMod.Coop.cb.onMedia = (m) => { got = m; };
    const joined = await cMod.joinRoom({ pw, name: '打手', relay: 'ws://fake' });
    assert.equal(joined.ok, true);
    for (let i = 0; i < 80 && !got; i++) await new Promise((r) => setTimeout(r, 25));
    assert.ok(got && got.music && got.image, 'WS media received');
    const back = new Uint8Array(await got.music.arrayBuffer());
    assert.equal(back.length, bytes.length);
    assert.ok(back.every((v, i) => v === bytes[i]), 'WS music bytes match');
    assert.equal(got.musicLabel, 'room.wav'); assert.equal(got.imageLabel, 'bg.png');
    assert.equal(new Uint8Array(await got.image.arrayBuffer()).join(','), '9,8,7');
    // 分片消息条数：80000 字节 / 32KB = 3 片；[1,2,3] = 1 片
    const chunks = hubs.flatMap((h) => h.sent).filter((m) => m.t === 'mediachunk');
    assert.ok(chunks.filter((m) => m.kind === 'music').length === 3 && chunks.filter((m) => m.kind === 'image').length === 1, 'chunks=' + chunks.length);
    assert.ok(hubs.some((h) => h.sent.some((m) => m.t === 'mediainfo')));
    cMod.sendChat('收到素材'); await new Promise((r) => setTimeout(r, 60));
    assert.ok(hMod.Coop.chatLog.length === 1 && hMod.Coop.chatLog[0].d === '收到素材');
  } finally {
    try { hMod.leave(false); } catch (_) {}
    try { cMod.leave(false); } catch (_) {}
    globalThis.BroadcastChannel = savedBC; globalThis.WebSocket = savedWS;
  }
}

console.log('ALL UNIT TESTS PASSED');
