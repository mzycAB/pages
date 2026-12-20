// FRPHI 网页端 — AI 引擎（多接口 / 流式 / JSON Lines 套用 / 离线节拍写谱 / 风格约束）
// 对齐 Android：AiDrawer / AiClient / AiChart / ChartStyle / AutoChart / AudioBeats 的核心语义
import { makeNote, makeLine, makeNoiseArea, passOfType, lineLabel, nextLineName, invalidateLine } from './chart.js';
import { clamp, trimNum } from './util.js';

// ---------------------------------------------------------------- 提示词
const FORMAT_DOC = `【输出格式（必须严格遵守）】
只输出 JSON Lines：每行一个 JSON 对象，不要 markdown 代码块、不要数组、不要解释文字、不要注释。
可用对象：
1) 音符：{"note":类型,"t":起始毫秒,"x":横向位置-1~1,"end":结束毫秒(可省略),"line":判定线id(可省略),"fake":0,"above":1}
   可加扩展属性（可省略）："speed":下落速度倍率0.05~50、"yOffset":纵向偏移-5000~5000、"alpha":0~1、"size":0.05~20、"visibleTime":提前可见秒数0~999999
2) 新建判定线：{"nl":新id,"pos":纵向百分比0~100,"speed":流速,"name":"名字"}
   可加："layer":图层号、"alpha":透明度0~1、"scaleX"/"scaleY":缩放、"tex":"贴图文件名"(图片线)、"text":"文字内容"(文字线)
3) 修改判定线：{"line":id,"pos":0~100,"speed":流速,"rot":角度,"x":-1~1,"y":-1~1,"alpha":0~1,"scaleX":缩放,"scaleY":缩放,"layer":图层号,"text":"新文字","tex":"新贴图文件名"}
4) 判定线关键帧：{"kf":判定线id,"t":毫秒,"x":-1~1,"y":-1~1,"r":角度,"sp":流速,"a":透明度0~1}
5) 修正单个音符：{"fix":音符下标,"t":新毫秒,"x":新位置,"end":新结束毫秒,"note":新键型1~4,"line":判定线id,"above":1,"fake":0}
6) 删除音符：{"del":下标} 或 {"del":[下标,...]}
7) 标记：{"fake":[下标,...]} 假音符；{"rev":[下标,...]} 反转音符
8) 删判定线关键帧：{"kfdel":判定线id,"t":毫秒}
9) 新建噪域：{"na":1,"l":左,"b":下,"r":右,"t":上,"appear":开始毫秒,"disappear":结束毫秒,"invert":0,"visible":1,"warning":0,"layer":"图层id"}
   （l/b/r/t 是 RPE 世界坐标：x∈±675、y∈±450）
10) 改/删噪域：{"area":下标,"l":..,"b":..,"r":..,"t":..,"appear":..,"disappear":..,"invert":..,"visible":..,"warning":..,"layer":".."} 或 {"area":下标,"delete":1}
音符时间必须落在 0~曲长 之间；x 必须在 -1~1；长条(Hold/Drag)要给 end 且 end>t。`;

const SYSTEM_DOC = `你是 Phigros/Phira 谱面编辑器 FRPHI 的制谱助手。FRPHI 的谱面模型：
- 音符类型：1 Tap(蓝) / 2 Hold(长条) / 3 Flick(红) / 4 Drag(黄)；时间毫秒；x∈-1~1；above 正反面；fake 假音符。
- 判定线：多条；位置 pos 0~100%；关键帧含 x/y/r(角度)/sp(流速)/a(透明度)/scaleX/scaleY。
- 噪域：RPE blockAreaList，世界坐标 x∈±675、y∈±450。
当用户要求写谱/改谱时，按下面的 JSON Lines 协议输出（可以夹带一句简短中文说明，但每一行 JSON 必须独占一行且可解析）。`;

export function buildSystemPrompt(ep, digest) {
  let sys = SYSTEM_DOC + '\n\n' + FORMAT_DOC;
  if (ep && ep.persona && ep.persona.trim()) sys += '\n\n【用户自定义人设】\n' + ep.persona.trim();
  if (digest) sys += '\n\n【当前谱面】\n' + digest;
  return sys;
}

export function chartDigest(ed) {
  if (!ed) return '';
  const lines = [];
  lines.push(`曲名「${ed.meta.name || '未命名'}」 BPM ${trimNum(ed.meta.bpm)} 偏移 ${trimNum(ed.meta.bpmOffsetMs || 0)}ms 横线 ${ed.meta.hLines} 竖线 ${ed.meta.vLines} 难度 ${ed.meta.level || '未设置'}`);
  lines.push(`音符 ${ed.notes.length} 个，判定线 ${ed.lines.length} 条，噪域 ${ed.noiseAreas.length} 块，曲长 ${Math.round(ed.durationMs() / 1000)}s`);
  const ls = ed.lines.slice(0, 12).map((l) => `${l.id}:${lineLabel(l)}@${l.posPct}%`).join(' ');
  lines.push('判定线列表（id:名字@位置）：' + (ls || '无'));
  // 对齐 Android editorContext：键型分布 / 时间范围 / 当前判定线与关键帧 / 选区与播放头
  try {
    const cnt = [0, 0, 0, 0, 0]; let fake = 0, minT = Infinity, maxT = -Infinity;
    for (const n of ed.notes) {
      const k = n.type >= 1 && n.type <= 4 ? n.type : 1; cnt[k]++;
      if (n.fake) fake++;
      if (n.startMs < minT) minT = n.startMs;
      if (n.endMs > maxT) maxT = n.endMs;
    }
    if (ed.notes.length) lines.push(`键型分布：蓝 ${cnt[1]} / 长条 ${cnt[2]} / 红 ${cnt[3]} / 黄 ${cnt[4]}；假音符 ${fake}；时间范围 ${Math.round(minT)}~${Math.round(maxT)}ms`);
    const al = ed.activeLine || ed.lines.find((l) => l.id === ed.activeLineId) || ed.lines[0];
    if (al) lines.push(`当前判定线 ${al.id}:${lineLabel(al)} 位置 ${al.posPct}% 透明度 ${Math.round((al.alpha ?? 1) * 100)}% 速度 ${trimNum(al.speed ?? 1)} 关键帧 ${(al.keyframes || []).length} 个`);
    const sel = ed.selected && typeof ed.selected.size === 'number' ? ed.selected.size : 0;
    const now = typeof ed.getNow === 'function' ? Math.round(ed.getNow()) : 0;
    lines.push(`播放头 ${now}ms；已选音符 ${sel} 个；缺省写入判定线 ${ed.activeLineId ?? 0}；可撤销步数 ${(ed.undoStack || []).length}`);
  } catch (_) {}
  return lines.join('\n');
}

// ---------------------------------------------------------------- 流式对话
export async function chatStream(ep, messages, onDelta, signal) {
  const url = ep.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const res = await fetch(url, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ep.apiKey },
    body: JSON.stringify({ model: ep.model || 'gpt-4o-mini', messages, temperature: 0.6, stream: true }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    const err = new Error('HTTP ' + res.status + (t ? ' ' + t.slice(0, 160) : ''));
    err.status = res.status; err.httpCode = res.status;
    throw err;
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.body || ct.includes('application/json') && !ct.includes('event-stream')) {
    const j = await res.json();
    const content = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
    if (content) onDelta(content);
    return content;
  }
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '', full = '';
  while (true) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      try {
        const j = JSON.parse(data);
        const d = j.choices && j.choices[0] && (j.choices[0].delta ? j.choices[0].delta.content : (j.choices[0].message && j.choices[0].message.content));
        if (d) { full += d; onDelta(d); }
      } catch (_) {}
    }
  }
  if (!full && buf.trim()) { try { const j = JSON.parse(buf); const d = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content; if (d) { full = d; onDelta(d); } } catch (_) {} }
  return full;
}

// ---------------------------------------------------------------- JSON Lines → 谱面操作
function splitJsonObjects(full) {
  const out = []; const text = String(full || '').replace(/```[a-zA-Z]*\n?/g, '');
  let i = 0, n = text.length;
  while (i < n) {
    if (text[i] !== '{') { i++; continue; }
    let depth = 0, inStr = false, esc = false, j = i, end = -1;
    for (; j < n; j++) {
      const c = text[j];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; }
      else if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) break;
    try { const o = JSON.parse(text.slice(i, end + 1)); if (o && typeof o === 'object') out.push(o); } catch (_) {}
    i = end + 1;
  }
  return out;
}

/** 把 AI 回复里的 JSON 行套用到编辑器；返回执行了哪些操作 */
export function applyAiJsonLines(text, ed) {
  if (!ed) return { applied: [], changed: 0 };
  const objs = splitJsonObjects(text);
  if (!objs.length) return { applied: [], changed: 0 };
  const dur = Math.max(1000, Math.round(ed.durationMs() || 60000));
  const applied = []; let changed = 0;
  const idMap = new Map();
  const resolveLine = (id) => {
    if (id === undefined || id === null) return ed.activeLineId;
    if (idMap.has(id)) return idMap.get(id);
    return ed.lineById(id) ? id : ed.activeLineId;
  };
  ed.beginTx();
  try {
    for (const o of objs) {
      if (o.note !== undefined) {
        const type = clamp(Math.round(+o.note || 1), 1, 4);
        const t = clamp(Math.round(+o.t || 0), 0, dur);
        let end = o.end !== undefined ? Math.round(+o.end) : (type === 2 ? t + 500 : t);
        end = Math.max(t, Math.min(dur, end));
        const lineId = resolveLine(o.line);
        const extra = { fake: +o.fake === 1 || o.fake === true, above: o.above === undefined ? true : (+o.above === 1 || o.above === true) };
        for (const k of ['speed', 'yOffset', 'alpha', 'size', 'visibleTime']) if (o[k] !== undefined && Number.isFinite(+o[k])) extra[k] = +o[k];
        if (extra.alpha !== undefined) extra.alpha = clamp(extra.alpha, 0, 1);
        ed.notes.push(makeNote(type, t, end, clamp(+o.x || 0, -1, 1), passOfType(type), lineId, extra.above, extra));
        changed++; applied.push(`+音符 ${type}@${t}ms`);
      } else if (o.nl !== undefined) {
        const id = ed.nextLineId++;
        idMap.set(+o.nl, id);
        const opts = { name: o.name || nextLineName(ed.lines, o.text ? 'Text' : o.tex ? 'Image' : 'Normal'), posPct: clamp(+(o.pos ?? 50), -200, 300), speed: clamp(+(o.speed ?? 1), 0, 100), zOrder: +(o.layer ?? 0) || 0 };
        if (o.alpha !== undefined) opts.alpha = clamp(+o.alpha, -1, 1);
        if (o.scaleX !== undefined) opts.scaleX = clamp(+o.scaleX, 0.01, 50);
        if (o.scaleY !== undefined) opts.scaleY = clamp(+o.scaleY, 0.01, 50);
        if (o.tex) opts.texture = String(o.tex);
        if (o.text) opts.lineText = String(o.text);
        const l = makeLine(id, opts);
        if (o.tex) l.texture = String(o.tex);
        ed.lines.push(l); changed++; applied.push(`+判定线 ${id}`);
      } else if (o.line !== undefined) {
        const l = ed.lineById(resolveLine(o.line)) || ed.lineById(+o.line); if (!l) continue;
        if (o.pos !== undefined) l.posPct = clamp(+o.pos, -200, 300);
        if (o.speed !== undefined) l.speed = clamp(+o.speed, 0, 100);
        if (o.rot !== undefined) l.rotate = +o.rot;
        if (o.x !== undefined) l.moveX = clamp(+o.x, -1, 1);
        if (o.y !== undefined) l.moveY = clamp(+o.y, -1, 1);
        if (o.alpha !== undefined) l.alpha = clamp(+o.alpha, -1, 1);
        if (o.scaleX !== undefined) l.scaleX = clamp(+o.scaleX, 0.01, 50);
        if (o.scaleY !== undefined) l.scaleY = clamp(+o.scaleY, 0.01, 50);
        if (o.layer !== undefined) l.zOrder = Math.round(+o.layer) || 0;
        if (o.text !== undefined) l.lineText = String(o.text);
        if (o.tex !== undefined) l.texture = String(o.tex);
        invalidateLine(l); changed++; applied.push(`改线 ${l.id}`);
      } else if (o.kf !== undefined) {
        const l = ed.lineById(resolveLine(o.kf)) || ed.lineById(+o.kf); if (!l) continue;
        const t = Math.round(+o.t || 0);
        const kfs = l.keyframes.filter((k) => k.timeMs !== t);
        const prev = l.keyframes.slice().sort((a, b) => a.timeMs - b.timeMs).filter((k) => k.timeMs <= t).pop();
        kfs.push({ timeMs: t, moveX: o.x !== undefined ? clamp(+o.x, -1, 1) : (prev ? prev.moveX : l.moveX), moveY: o.y !== undefined ? clamp(+o.y, -1, 1) : (prev ? prev.moveY : l.moveY), rotate: o.r !== undefined ? +o.r : (prev ? prev.rotate : l.rotate), speed: o.sp !== undefined ? clamp(+o.sp, 0, 100) : (prev ? prev.speed : l.speed), alpha: o.a !== undefined ? clamp(+o.a, 0, 1) : (prev ? prev.alpha : l.alpha), scaleX: prev ? prev.scaleX : l.scaleX, scaleY: prev ? prev.scaleY : l.scaleY });
        kfs.sort((a, b) => a.timeMs - b.timeMs); l.keyframes = kfs; invalidateLine(l); changed++; applied.push(`+关键帧 ${l.id}@${t}`);
      } else if (o.kfdel !== undefined) {
        const l = ed.lineById(resolveLine(o.kfdel)) || ed.lineById(+o.kfdel); if (!l) continue;
        const t = Math.round(+o.t || 0); const before = l.keyframes.length;
        l.keyframes = l.keyframes.filter((k) => k.timeMs !== t);
        if (l.keyframes.length !== before) { invalidateLine(l); changed++; applied.push(`-关键帧 ${l.id}@${t}`); }
      } else if (o.fix !== undefined) {
        const idx = Math.round(+o.fix); const n = ed.notes[idx]; if (!n) continue;
        if (o.t !== undefined) { const dt = Math.round(+o.t) - n.startMs; n.startMs += dt; n.endMs += dt; }
        if (o.end !== undefined) n.endMs = Math.max(n.startMs, Math.round(+o.end));
        if (o.x !== undefined) n.posX = clamp(+o.x, -1, 1);
        if (o.note !== undefined) { n.type = clamp(Math.round(+o.note), 1, 4); n.pass = passOfType(n.type); }
        if (o.line !== undefined) n.lineId = resolveLine(o.line);
        if (o.above !== undefined) n.above = +o.above === 1 || o.above === true;
        if (o.fake !== undefined) n.fake = +o.fake === 1 || o.fake === true;
        for (const k of ['speed', 'yOffset', 'alpha', 'size', 'visibleTime']) if (o[k] !== undefined && Number.isFinite(+o[k])) n[k] = +o[k];
        changed++; applied.push(`改音符 #${idx}`);
      } else if (o.del !== undefined) {
        const list = (Array.isArray(o.del) ? o.del : [o.del]).map((v) => Math.round(+v)).filter((v) => v >= 0 && v < ed.notes.length).sort((a, b) => b - a);
        for (const idx of list) { ed.notes.splice(idx, 1); changed++; }
        if (list.length) applied.push(`-${list.length} 音符`);
      } else if (o.fake !== undefined || o.rev !== undefined) {
        const list = (Array.isArray(o.fake || o.rev) ? (o.fake || o.rev) : [o.fake ?? o.rev]).map((v) => Math.round(+v));
        for (const idx of list) { const n = ed.notes[idx]; if (!n) continue; if (o.fake !== undefined) n.fake = true; else n.above = !n.above; changed++; }
        applied.push(o.fake !== undefined ? `假音符×${list.length}` : `反转×${list.length}`);
      } else if (o.na !== undefined) {
        const t = Math.round(+o.appear || 0), d = o.disappear !== undefined ? Math.round(+o.disappear) : Infinity;
        const numd = (v, d) => (Number.isFinite(+v) ? +v : d);
        const l = numd(o.l, -250), b = numd(o.b, -150), r = numd(o.r, 250), tp = numd(o.t, 150);
        const a = makeNoiseArea({ name: `噪域 ${ed.noiseAreas.length + 1}`, left: Math.min(l, r), right: Math.max(l, r), bottom: Math.min(b, tp), top: Math.max(b, tp), appearMs: t, disappearMs: d, invert: +o.invert === 1, intervals: [{ startMs: t, endMs: Number.isFinite(d) ? d : 9e15, readyFlash: 0.5 }], layerId: o.layer ? String(o.layer) : '', visible: o.visible === undefined ? true : +o.visible === 1, warning: +o.warning === 1, dirty: true });
        ed.noiseAreas.push(a); changed++; applied.push('+噪域');
      } else if (o.area !== undefined) {
        const idx = Math.round(+o.area); const a = ed.noiseAreas[idx]; if (!a) continue;
        if (+o.delete === 1) { ed.noiseAreas.splice(idx, 1); changed++; applied.push(`-噪域 ${idx}`); continue; }
        const rc = [a.left ?? -250, a.bottom ?? -150, a.right ?? 250, a.top ?? 150];
        const nl = o.l !== undefined ? +o.l : rc[0], nb = o.b !== undefined ? +o.b : rc[1], nr = o.r !== undefined ? +o.r : rc[2], nt = o.t !== undefined ? +o.t : rc[3];
        a.left = Math.min(nl, nr); a.right = Math.max(nl, nr); a.bottom = Math.min(nb, nt); a.top = Math.max(nb, nt);
        if (o.appear !== undefined) a.appearMs = Math.round(+o.appear);
        if (o.disappear !== undefined) a.disappearMs = Math.round(+o.disappear);
        if (o.invert !== undefined) a.invert = +o.invert === 1;
        if (o.visible !== undefined) a.visible = +o.visible === 1;
        if (o.warning !== undefined) a.warning = +o.warning === 1;
        if (o.layer !== undefined) a.layerId = String(o.layer);
        a.rectKeys = []; a.tracks = {}; a.dirty = true;
        changed++; applied.push(`改噪域 ${idx}`);
      }
    }
    if (changed) { ed.markNotesDirty(); ed.touch(); }
  } finally { ed.endTx(); }
  if (changed) { ed.cb.onLinesChanged?.(); ed.cb.onInfo?.(); ed.invalidate?.(); }
  return { applied, changed };
}

// ---------------------------------------------------------------- 风格解析（ChartStyle，对齐 Android ChartStyle.kt）
// 权重口径：蓝(tap)/黄(drag)/红(flick)/长条(hold) 默认 1；"多一点"→2.2，"少一点"→0.35；density >1 更密 / <1 更疏
const STYLE_TAP_WORDS = ['蓝键', '蓝色的键', 'tap', '单击', '单点', '点击'];
const STYLE_DRAG_WORDS = ['黄键', '黄色的键', 'drag', '滑键', '拖动'];
const STYLE_FLICK_WORDS = ['红键', '红色的键', 'flick', '甩', '划键'];
const STYLE_HOLD_WORDS = ['长条', '长按', 'hold', '面条'];
const STYLE_MORE_WORDS = ['多点', '多一些', '多些', '更多', '多一点', '多', '密', '增加', '加多', '点'];
const STYLE_LESS_WORDS = ['少点', '少一些', '少些', '更少', '少', '不要', '别', '减少', '太多了', '太多', '没那么多'];
const STYLE_DENSE_WORDS = ['更密', '密一点', '密点', '密集', '多点音符', '音符多点', '铺满', '塞满', '密', '加花', '更丰富', '多放', '密些'];
const STYLE_SPARSE_WORDS = ['更疏', '疏一点', '疏点', '稀疏', '空一点', '简单点', '音符少', '少放点', '留白', '稀一点', '稀些', '稀点', '简洁'];

export function styleParse(text) {
  const s = String(text || '').toLowerCase();
  let tap = 1, drag = 1, flick = 1, hold = 1, density = 1;
  const dirFor = (word, hit) => {
    // 只看命中位置前后 8 个字符，判断是「多」还是「少」
    const around = s.slice(Math.max(0, hit - 8), Math.min(s.length, hit + word.length + 8));
    let more = null, less = null;
    for (const w of STYLE_MORE_WORDS) if (around.includes(w) && (more === null || w.length > more.length)) more = w;
    for (const w of STYLE_LESS_WORDS) if (around.includes(w) && (less === null || w.length > less.length)) less = w;
    // 更长（更具体）的词优先：「少点」比「点」更具体
    if (less !== null && (more === null || less.length >= more.length)) return -1;
    if (more !== null) return 1;
    return 0;
  };
  const scan = (words) => {
    for (const w of words) {
      let i = s.indexOf(w);
      while (i >= 0) {
        const d = dirFor(w, i);
        if (d !== 0) return d; // 明确说了多/少就用它
        i = s.indexOf(w, i + w.length);
      }
    }
    // 只提到键型、没说多少 → 当成「要点这个键」（轻微倾斜）
    if (words.some((w) => s.includes(w))) return 1;
    return 0;
  };
  const bump = (base, d) => (d > 0 ? 2.2 : d < 0 ? 0.35 : base);
  const t = scan(STYLE_TAP_WORDS); if (t !== 0) tap = bump(tap, t);
  const d2 = scan(STYLE_DRAG_WORDS); if (d2 !== 0) drag = bump(drag, d2);
  const f = scan(STYLE_FLICK_WORDS); if (f !== 0) flick = bump(flick, f);
  const h = scan(STYLE_HOLD_WORDS); if (h !== 0) hold = bump(hold, h);
  const dense = STYLE_DENSE_WORDS.some((w) => s.includes(w));
  const sparse = STYLE_SPARSE_WORDS.some((w) => s.includes(w));
  if (dense && !sparse) density = 1.25;
  if (sparse && !dense) density = 0.8;
  if (tap > 1 && density === 1) density = 1.12; // 蓝键多点 → 顺便多铺一点
  const spec = {
    tap, drag, flick, hold, density,
    // 兼容旧字段（UI 描述 / 旧调用方）
    blue: tap > 1, yellow: drag > 1, red: flick > 1,
    denser: density > 1.02, sparser: density < 0.98,
    level: null,
  };
  const ml = s.match(/(\d+)\s*级/); if (ml) spec.level = clamp(+ml[1], 0, 20);
  spec.any = tap !== 1 || drag !== 1 || flick !== 1 || hold !== 1 || density !== 1;
  return spec;
}
export function styleDescribe(spec) {
  if (!spec) return '';
  const p = [];
  if (spec.tap !== undefined) {
    if (spec.tap !== 1) p.push(spec.tap > 1 ? '蓝键更多' : '蓝键更少');
    if (spec.drag !== 1) p.push(spec.drag > 1 ? '黄键更多' : '黄键更少');
    if (spec.flick !== 1) p.push(spec.flick > 1 ? '红键更多' : '红键更少');
    if (spec.hold !== undefined && typeof spec.hold === 'number' && spec.hold !== 1) p.push(spec.hold > 1 ? '长条更多' : '长条更少');
    if (spec.density !== undefined) { if (spec.density > 1.02) p.push('更密'); else if (spec.density < 0.98) p.push('更疏'); }
    return p.join('、') || '无特别要求';
  }
  if (spec.blue) p.push('蓝键为主'); if (spec.yellow) p.push('黄键'); if (spec.red) p.push('红键'); if (spec.hold) p.push('长条');
  if (spec.denser) p.push('更密'); if (spec.sparser) p.push('更稀');
  return p.join('、');
}
export function enforceStyle(notes, spec, durationMs, bpm, lineId) {
  if (!spec || !spec.any || !notes.length) return notes;
  const dur = Math.max(1, +durationMs || 1);
  const beatMs = 60000 / (+bpm > 1 ? +bpm : 120);
  // 兼容旧式调用（只有 blue/yellow/red/hold/denser/sparser 布尔）
  const tap = spec.tap !== undefined ? spec.tap : (spec.blue ? 2.2 : 1);
  const drag = spec.drag !== undefined ? spec.drag : (spec.yellow ? 2.2 : 1);
  const flick = spec.flick !== undefined ? spec.flick : (spec.red ? 2.2 : 1);
  const hold = spec.hold !== undefined && typeof spec.hold === 'number' ? spec.hold : (typeof spec.hold === 'boolean' && spec.hold ? 2.2 : 1);
  const density = spec.density !== undefined ? spec.density : (spec.denser ? 1.25 : spec.sparser ? 0.8 : 1);

  let out = notes.slice().sort((a, b) => a.startMs - b.startMs).map((n) => ({ ...n }));
  // ---- 1) 目标占比：蓝 .55 / 黄 .22 / 红 .15 / 长条 .08 按权重缩放
  const wTap = 0.55 * tap, wDrag = 0.22 * drag, wFlick = 0.15 * flick, wHold = 0.08 * hold;
  const sum = wTap + wDrag + wFlick + wHold || 1;
  const share = [wTap / sum, wDrag / sum, wFlick / sum, wHold / sum]; // 槽位 0..3 = 类型 1/4/3/2
  const typeOfSlot = [1, 4, 3, 2];
  const slotOf = (t) => (t === 1 ? 0 : t === 4 ? 1 : t === 3 ? 2 : 3);
  const count = [0, 0, 0, 0];
  for (const n of out) count[slotOf(n.type)]++;
  const weight = [tap, drag, flick, hold];
  const target = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    target[i] = Math.round(share[i] * out.length);
    // 玩家明确要「更多」的键型：至少保住现有数量（否则会被默认占比改少）
    if (weight[i] > 1) target[i] = Math.max(target[i], count[i]);
  }
  for (let i = 0; i < out.length; i++) {
    const slot = slotOf(out[i].type);
    if (count[slot] <= target[slot]) continue;
    let bestSlot = -1, bestGap = 0;
    for (let j = 0; j < 4; j++) { const gap = target[j] - count[j]; if (gap > bestGap) { bestGap = gap; bestSlot = j; } }
    if (bestSlot < 0) break;
    const n = out[i], nt = typeOfSlot[bestSlot];
    if (nt === 1) { if (n.type === 2 || n.type === 4 || n.type === 3) { n.type = 1; n.endMs = n.startMs; n.pass = passOfType(1); } }
    else if (nt === 2) { n.type = 2; n.pass = passOfType(2); n.endMs = clamp(n.startMs + 380, n.startMs + 120, Math.max(n.startMs + 120, dur)); }
    else { n.type = nt; n.endMs = n.startMs; n.pass = passOfType(nt); }
    count[slot]--; count[bestSlot]++;
  }
  // ---- 2) 密度：更密 → 半拍网格补音符；更疏 → 抽稀
  if (density > 1.02) out = addStyleNotes(out, tap, drag, flick, hold, dur, beatMs, lineId);
  else if (density < 0.98) out = thinStyleNotes(out, density);
  return out.sort((a, b) => a.startMs - b.startMs);
}
function addStyleNotes(notes, tap, drag, flick, hold, durationMs, beatMs, lineId) {
  if (!notes.length) return notes;
  const stepMs = Math.max(90, Math.floor(beatMs / 2));
  const tol = Math.max(45, Math.floor(beatMs / 6));
  const occupied = notes.map((n) => n.startMs).sort((a, b) => a - b);
  const busy = (t) => {
    let lo = 0, hi = occupied.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; const v = occupied[mid]; if (Math.abs(v - t) <= tol) return true; if (v < t) lo = mid + 1; else hi = mid - 1; }
    return false;
  };
  // 要补的键型：权重最大的那个（蓝键优先）
  const slotType = (tap >= drag && tap >= flick && tap >= hold) ? 1 : (drag >= flick && drag >= hold) ? 4 : (flick >= hold ? 3 : 2);
  const grid = [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75];
  const cap = Math.round(notes.length * 0.45);
  const added = [];
  let t = stepMs, gi = 0;
  while (t < durationMs && added.length < cap && cap > 0) {
    if (!busy(t)) {
      const x = grid[gi % grid.length]; gi++;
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

// ---------------------------------------------------------------- 离线节拍分析（AudioBeats 简化版）
export async function decodeAudioBlob(blob) {
  const arr = await blob.arrayBuffer();
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  try { ctx = OC ? new OC(1, 1, 44100) : (AC ? new AC() : null); } catch (_) { ctx = AC ? new AC() : null; }
  if (!ctx) throw new Error('无音频解码能力');
  const buf = await new Promise((res, rej) => { try { const p = ctx.decodeAudioData(arr.slice(0), res, rej); if (p && p.catch) p.catch(rej); } catch (e) { rej(e); } });
  return buf;
}
/** 解码后的 AudioBuffer → 节拍/重音点 + BPM */
export function analyzeBeatsBuffer(buf, onProgress) {
  const sr = buf.sampleRate, ch0 = buf.getChannelData(0), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
  const HOP_MS = 10, hop = Math.max(1, Math.floor(sr * HOP_MS / 1000));
  const maxSamples = Math.min(ch0.length, Math.floor(sr * 120));
  const frames = Math.floor(maxSamples / hop);
  const full = new Float32Array(frames), low = new Float32Array(frames);
  const lpA = 1 - Math.exp(-2 * Math.PI * 150 / sr); let lp = 0, lastF = 0, lastL = 0;
  for (let f = 0; f < frames; f++) {
    let ef = 0, el = 0; const s0 = f * hop;
    for (let i = 0; i < hop; i++) {
      const s = (ch0[s0 + i] || 0) + (ch1 ? (ch1[s0 + i] || 0) : 0); const m = ch1 ? s * 0.5 : s;
      lp += lpA * (m - lp);
      ef += m * m; el += lp * lp;
    }
    ef = Math.sqrt(ef / hop); el = Math.sqrt(el / hop);
    full[f] = Math.max(0, ef - lastF); low[f] = Math.max(0, el - lastL); lastF = ef; lastL = el;
    if (onProgress && (f & 1023) === 0) { try { onProgress(f / frames); } catch (_) {} }
  }
  // BPM：梳状自相关（60~200，0.5 一档）+ 先验
  let bestBpm = 120, bestScore = -1, secondScore = 0;
  for (let bpm = 60; bpm <= 200; bpm += 0.5) {
    const lag = (60 / bpm) * 1000 / HOP_MS; const l1 = Math.round(lag), l2 = Math.round(lag * 2), l4 = Math.round(lag * 4);
    let sc = 0, cnt = 0;
    for (let i = 0; i + l4 < frames; i++) { sc += full[i] * full[i + l1] + full[i + l1] * full[i + l2] * 0.8 + full[i] * full[i + l4] * 1.2; cnt++; }
    sc = cnt ? sc / cnt : 0;
    sc *= bpm < 80 ? 0.75 : bpm < 95 ? 0.92 : bpm <= 185 ? 1 : 0.9;
    if (sc > bestScore) { secondScore = bestScore; bestScore = sc; bestBpm = bpm; } else if (sc > secondScore) secondScore = sc;
  }
  let bpm = bestBpm; if (bpm < 85 && bpm * 2 <= 200) bpm *= 2;
  bpm = Math.round(bpm * 10) / 10;
  const periodF = (60 / bpm) * 1000 / HOP_MS; const pInt = Math.round(periodF);
  // 相位（偏移）：一个周期内梳状求和最大处
  let bestOff = 0, bestV = -1;
  for (let off = 0; off < pInt; off++) { let v = 0, c = 0; for (let i = off; i < frames; i += pInt) { v += full[i]; c++; } v = c ? v / c : 0; if (v > bestV) { bestV = v; bestOff = off; } }
  const meanOnset = full.reduce((a, b) => a + b, 0) / Math.max(1, frames);
  const meanLow = low.reduce((a, b) => a + b, 0) / Math.max(1, frames);
  const beats = [];
  const totalMs = Math.min(buf.duration * 1000, 120000);
  const addBeat = (ms, strength, lowV, highV) => {
    const f = clamp(Math.round(ms / HOP_MS), 0, frames - 1);
    let str = 0, lo = 0; for (let d = -2; d <= 2; d++) { const k = f + d; if (k >= 0 && k < frames) { str = Math.max(str, full[k]); lo = Math.max(lo, low[k]); } }
    beats.push({ ms: Math.round(ms), strength: str || strength, low: lo, high: highV || str });
  };
  // 整拍 + 重音半拍
  for (let k = 0; ; k++) {
    const ms = bestOff * HOP_MS + k * (60000 / bpm); if (ms > totalMs) break;
    const f = clamp(Math.round(ms / HOP_MS), 0, frames - 1);
    addBeat(ms, full[f], low[f], full[f]);
    const hms = ms + 30000 / bpm; if (hms <= totalMs) {
      const hf = clamp(Math.round(hms / HOP_MS), 0, frames - 1);
      const hs = full[hf];
      if (hs > meanOnset * 1.8 && hs > full[Math.max(0, f)] * 0.9) addBeat(hms, hs, low[hf], hs);
    }
  }
  // 置信度：最优与次优分数比
  const conf = secondScore > 0 ? clamp((bestScore - secondScore) / (bestScore + 1e-9), 0, 1) : 0.5;
  return { bpm, offsetMs: Math.round(bestOff * HOP_MS), confidence: conf, durationMs: Math.round(buf.duration * 1000), beats, meanOnset, meanLow };
}

// ---------------------------------------------------------------- 节奏型模板库（对齐 Android PatternLibrary.kt）
// 每个模板 8 步：{ x: -1~1, type: 1/2/3/4, holdMs }
const PAT = (() => {
  const S = (x, type = 1, holdMs = 0) => ({ x, type, holdMs });
  return {
    jack: { name: '纵连', steps: Array.from({ length: 8 }, () => S(0.5)) },
    interaction: { name: '交互', steps: [-0.6, 0.6, -0.6, 0.6, -0.6, 0.6, -0.6, 0.6].map((x) => S(x)) },
    stairUp: { name: '楼梯上行', steps: [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 0.25].map((x) => S(x)) },
    stairDown: { name: '楼梯下行', steps: [0.75, 0.5, 0.25, 0, -0.25, -0.5, -0.75, -0.25].map((x) => S(x)) },
    scatter: { name: '散点', steps: [0.75, -0.25, 0.25, -0.75, 0, 0.5, -0.5, 0.25].map((x) => S(x)) },
    dragRun: { name: '扫键', steps: [-0.4, -0.2, 0, 0.2, 0.4, 0.2, 0, -0.2].map((x) => S(x, 4)) },
    flickRun: { name: '红键段', steps: [S(0.6, 3), S(-0.6, 3), S(0.3, 1), S(-0.3, 3), S(0.6, 3), S(-0.3, 1), S(0.3, 3), S(-0.6, 1)] },
    holdRun: { name: '长条段', steps: [S(-0.5, 2, 380), S(-0.5, 1), S(0.5, 2, 380), S(0.5, 1), S(-0.25, 2, 300), S(-0.25, 1), S(0.25, 1), S(0.25, 1)] },
    jumpMix: { name: '跳跃', steps: [0.75, -0.75, 0.5, -0.5, 0, 0.6, -0.6, 0.25].map((x) => S(x)) },
  };
})();
/** 难度 → 模板序列（低难多纵连/长条，高难多楼梯/散点/红键） */
export function patternSequence(difficulty) {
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
/** 整份按模板重排（时间不变，只改位置/键型/长条时长）；每 8 个音符换模板并错开起点 */
export function patternRewrite(notes, difficulty, durationMs) {
  if (!notes || !notes.length) return notes || [];
  const seq = patternSequence(difficulty);
  const out = [];
  let i = 0, chunk = 0;
  while (i < notes.length) {
    const tpl = seq[chunk % seq.length];
    const shift = (chunk * 3) % tpl.steps.length;
    let k = 0;
    while (i < notes.length && k < tpl.steps.length) {
      out.push(applyPatternStep(notes[i], tpl.steps[(k + shift) % tpl.steps.length], durationMs));
      i++; k++;
    }
    chunk++;
  }
  return out;
}

// ---------------------------------------------------------------- 本地写谱后处理（对齐 Android AutoChart.kt）
function autoGapMs(difficulty, bpm) {
  const beatMs = 60000 / (+bpm > 1 ? +bpm : 120);
  const beats = difficulty >= 12 ? 0.45 : difficulty >= 6 ? 0.50 : 0.75;
  return Math.round(clamp(beatMs * beats, 60, 900));
}
/** 过密抽稀：以 minGap 为最小间隔，同一时刻多押最多留 2 个 */
function autoThin(notes, minGap) {
  if (notes.length < 8) return notes;
  const out = []; let lastT = null; let i = 0;
  while (i < notes.length) {
    const t = notes[i].startMs;
    const keep = lastT === null || t - lastT >= minGap;
    let kept = 0;
    while (i < notes.length && notes[i].startMs === t) { if (keep && kept < 2) { out.push(notes[i]); kept++; } i++; }
    if (keep) lastT = t;
  }
  return out.length ? out : notes;
}
/** 位置是否过于单调（只有 ≤3 个点 / 几乎左右交替 / 整首同向爬楼梯） */
export function looksMonotone(notes) {
  if (notes.length < 8) return false;
  const distinct = new Set(notes.map((n) => Math.round(n.posX * 20)));
  if (distinct.size <= 3) return true;
  let alt = 0;
  for (let i = 2; i < notes.length; i++) {
    const samePrev = Math.abs(notes[i].posX - notes[i - 1].posX) < 0.05;
    const samePrev2 = Math.abs(notes[i].posX - notes[i - 2].posX) < 0.05;
    if (!samePrev && samePrev2) alt++;
  }
  if (alt >= (notes.length - 2) * 0.75) return true;
  let stair = 0;
  for (let i = 2; i < notes.length; i++) {
    const d1 = notes[i - 1].posX - notes[i - 2].posX;
    const d2 = notes[i].posX - notes[i - 1].posX;
    if (Math.abs(d1 - d2) < 0.03 && Math.abs(d1) >= 0.15) stair++;
  }
  return stair >= (notes.length - 2) * 0.50;
}
/** 蓝键太多时按比例改成 Drag / Flick / Hold（难度越低长条越多） */
export function diversifyTypes(notes, difficulty, durationMs) {
  const n = notes.length; if (n < 16) return notes;
  const cnt = (t) => notes.filter((x) => x.type === t).length;
  let dragLeft = Math.max(0, Math.round(n * 0.33) - cnt(4));
  let flickLeft = Math.max(0, Math.round(n * 0.22) - cnt(3));
  let holdLeft = Math.max(0, Math.round(n * (difficulty <= 8 ? 0.12 : 0.04)) - cnt(2));
  return notes.map((note, i) => {
    if (note.type !== 1) return note;
    if (holdLeft > 0 && i % 19 === 7) { holdLeft--; return { ...note, type: 2, pass: 4, endMs: Math.min(durationMs, note.startMs + 420) }; }
    if (flickLeft > 0 && i % 5 === 2) { flickLeft--; return { ...note, type: 3, pass: 3 }; }
    if (dragLeft > 0 && i % 3 === 1) { dragLeft--; return { ...note, type: 4, pass: 2 }; }
    return note;
  });
}
/** AI 结果的后处理：抽稀到难度间距 + 键型多样化 + 单调位置按模板重排（Android AutoChart.enhance） */
export function enhanceChart(notes, difficulty, durationMs, bpm) {
  if (!notes || !notes.length) return notes || [];
  const d = clamp(Number.isFinite(difficulty) ? difficulty : 8, 0, 20);
  let out = notes.slice().sort((a, b) => a.startMs - b.startMs);
  out = autoThin(out, autoGapMs(d, bpm));
  const taps = out.filter((n) => n.type === 1).length;
  if (taps >= out.length * 0.80 || out.every((n) => n.type !== 3) || out.every((n) => n.type !== 4)) out = diversifyTypes(out, d, durationMs);
  if (looksMonotone(out)) out = patternRewrite(out, d, durationMs);
  return out;
}
/** 均匀抽/补到目标数量（不改变时间顺序） */
function autoPick(beats, target) {
  if (beats.length <= target) return beats;
  const step = Math.max(1, Math.ceil(beats.length / target));
  const out = [];
  for (let i = 0; i < beats.length && out.length < target; i += step) out.push(beats[i]);
  return out;
}

/**
 * 离线按节拍写谱（对齐 Android AutoChart.build + PatternLibrary.rewrite）：
 * 目标数量按难度与曲长算 → 节拍点先按最小间隔抽稀 → 取样 → 模板重排（楼梯/交互/纵连/散点/红键…）
 * → 能量持续久的改长条 → 高难度重拍双押 → 套用 ChartStyle 权重约束。
 */
export function autoChart(beats, level, lineId, durationMs, bpm, styleSpec) {
  if (!Array.isArray(beats) || !beats.length) return [];
  const dur = Math.max(1, +durationMs || 1);
  const d = clamp(Number.isFinite(level) ? level : 8, 0, 20);
  const beatMs = 60000 / (+bpm > 1 ? +bpm : 120);
  const target = Math.max(20, Math.round((0.7 + d * 0.13) * (dur / 1000)));
  const minGap = autoGapMs(d, bpm);
  const sorted = beats.filter((b) => b && Number.isFinite(b.ms) && b.ms >= 0 && b.ms <= dur).sort((a, b) => a.ms - b.ms);
  const src = sorted.length ? sorted : beats.slice().sort((a, b) => a.ms - b.ms);
  // 先把过密的点抽稀
  const spaced = []; let last = -1e9;
  for (const b of src) { if (b.ms - last >= minGap) { spaced.push(b); last = b.ms; } }
  const picked = autoPick(spaced.length ? spaced : src, target);
  if (!picked.length) return [];
  const base = picked.map((b) => makeNote(1, b.ms, b.ms, 0, 1, lineId, true, {}));
  let out = patternRewrite(base, d, dur);
  // 能量持续很久的重音 → 改成 Hold（保留模板给的位置）
  out = out.map((n, i) => {
    const b = picked[i] || {};
    const sus = +b.sustainMs || 0;
    if (d <= 15 && sus >= 300 && n.type === 1) {
      return { ...n, type: 2, pass: 4, endMs: Math.min(dur, n.startMs + clamp(sus, 300, 1200)) };
    }
    return n;
  });
  // 重拍双押（难度够了才加）
  const doubleEvery = d >= 12 ? 6 : d >= 8 ? 9 : 0;
  if (doubleEvery > 0) {
    const extra = [];
    for (let i = 0; i < out.length; i++) {
      if (i % doubleEvery !== 0) continue;
      const b = picked[i]; if (!b || (+b.strength || 0) < 0.72) continue;
      const n = out[i];
      const x2 = n.posX >= 0 ? -0.75 : 0.75;
      extra.push(makeNote(1, n.startMs, n.startMs, x2, 1, lineId, true, {}));
    }
    out = out.concat(extra);
  }
  out.sort((a, b) => a.startMs - b.startMs);
  // 用户口语要求（ChartStyle）强制套用
  if (styleSpec && styleSpec.any) out = enforceStyle(out, styleSpec, dur, bpm, lineId);
  return out;
}

// ---------------------------------------------------------------- 离线规则（未配置接口时）
export async function runOffline(text, ed, ctx = {}) {
  const s = String(text || '').toLowerCase();
  const raw = String(text || '');
  if (!ed) return homeOffline(raw, ctx);
  if (/导出|export/.test(s)) {
    if (!ed.notes.length) return '还没有放任何音符，导出不了。';
    if (ctx.exportFn) await ctx.exportFn(true);
    return `已导出：${(ed.meta.name || 'chart')}.zip（共 ${ed.notes.length} 个音符，浏览器已开始下载）。`;
  }
  if (/(清空|清除|删光|清掉).*(音符|谱面|全部)|^清空$/.test(raw)) {
    const n = ed.notes.length; ed.withUndo(() => { ed.notes = []; ed.markNotesDirty(); ed.selected.clear(); });
    ed.cb.onInfo?.(); ed.invalidate?.();
    return `已清空 ${n} 个音符（可用撤销回退）。`;
  }
  if (/(修复|对齐|校准|错位)/.test(raw)) {
    const n = ed.autoCalibrate(); ed.cb.onInfo?.(); ed.invalidate?.();
    return n > 0 ? `已把 ${n} 个偏离粗线一格的音符吸附回粗线（可撤销）。` : '没有需要校准的音符：所有音符都在格点上。';
  }
  if (/(动画|动起来|判定线.*动|加.*关键帧)/.test(raw)) {
    const l = ed.activeLine; const t0 = Math.max(0, Math.round(ed.getNow()));
    const span = Math.max(2000, Math.round((ed.durationMs() || 8000) / 2 / 1000) * 1000);
    ed.withUndo(() => {
      l.keyframes = l.keyframes.filter((k) => k.timeMs !== t0 && k.timeMs !== t0 + span);
      l.keyframes.push({ timeMs: t0, moveX: -0.25, moveY: 0, rotate: -35, speed: Math.max(0.5, l.speed), alpha: l.alpha, scaleX: 1, scaleY: 1 });
      l.keyframes.push({ timeMs: t0 + span, moveX: 0.25, moveY: 0, rotate: 35, speed: Math.max(0.5, l.speed), alpha: l.alpha, scaleX: 1, scaleY: 1 });
      l.keyframes.sort((a, b) => a.timeMs - b.timeMs); invalidateLine(l);
    });
    ed.cb.onLinesChanged?.(); ed.invalidate?.();
    return `已给「${lineLabel(l)}」在 ${(t0 / 1000).toFixed(2)}s ~ ${((t0 + span) / 1000).toFixed(2)}s 加上移动/旋转关键帧（可撤销）。`;
  }
  if (/(写谱|写一份|写个|生成|来一份|来首|自动写谱|做谱|改谱|加点|加音符|蓝键|黄键|红键|长条)/.test(raw)) {
    const spec = styleParse(raw);
    let level = spec.level !== null ? spec.level : 8;
    const mlv = raw.match(/(?:难度|等级|lv)\s*(\d+)/i); if (mlv) level = clamp(+mlv[1], 0, 20);
    let count = 0; const mc = raw.match(/(\d+)\s*(?:个|颗|枚|块)/); if (mc) count = clamp(+mc[1], 4, 800);
    const replace = /(写谱|写一份|写个|生成|来一份|重写|做谱)/.test(raw) && !/(加点|加音符|改谱|添加)/.test(raw);
    const dur = ed.durationMs() || 60000;
    // 有音频 → 用真实节拍分析写谱（对齐 Android 的本地节拍引擎）
    let notesToAdd = null, engine = 'beat';
    if (ctx.getMusicBlob) {
      try {
        const blob = await ctx.getMusicBlob();
        if (blob) {
          const buf = await decodeAudioBlob(blob);
          const an = analyzeBeatsBuffer(buf);
          let beats = an.beats;
          if (count > 0 && beats.length > count) { const step = beats.length / count; beats = Array.from({ length: count }, (_, i) => beats[Math.floor(i * step)]); }
          notesToAdd = autoChart(beats, level, ed.activeLineId, dur, ed.meta.bpm || an.bpm, spec);
          engine = `节拍引擎（BPM ${an.bpm}，置信度 ${Math.round(an.confidence * 100)}%）`;
        }
      } catch (_) { notesToAdd = null; }
    }
    if (!notesToAdd || !notesToAdd.length) {
      // 无音频兜底：按网格铺（按用户要求数量或默认 16 个）
      engine = '网格';
      const n = count > 0 ? count : 16;
      const cell = ed.cellMs(), off = +ed.meta.bpmOffsetMs || 0, v = Math.max(1, ed.meta.vLines || 8);
      let t0 = Math.round((Math.round((ed.getNow() - off) / cell) * cell + off));
      if (replace && ed.getNow() < cell * 2) t0 = Math.round(off);
      const maxNotes = Math.max(0, Math.floor((dur - t0) / cell) - 1);
      const total = Math.min(n, maxNotes > 0 ? maxNotes : n);
      notesToAdd = [];
      let seed = (total * 9301 + 49297) % 233280; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
      for (let i = 0; i < total; i++) {
        const t = t0 + Math.round(i * cell * (total > 64 ? Math.max(1, maxNotes * 0.8 / total) : 1));
        if (t > dur - 60) break;
        const type = spec.any ? (spec.drag > 1 && rnd() < 0.3 ? 4 : spec.flick > 1 && rnd() > 0.72 ? 3 : spec.hold > 1 && i % 8 === 3 ? 2 : spec.tap >= 1 ? 1 : (rnd() > 0.86 ? 4 : 1)) : (rnd() > 0.86 ? 4 : 1);
        const col = Math.floor(rnd() * (v + 1)); const posX = clamp(-1 + col * (2 / v), -1, 1);
        notesToAdd.push(type === 2 ? makeNote(2, t, Math.min(dur, t + Math.round(cell * 4)), posX, 4, ed.activeLineId, true, {}) : makeNote(type, t, t, posX, passOfType(type), ed.activeLineId, true, {}));
      }
      notesToAdd = enforceStyle(notesToAdd, spec, dur, ed.meta.bpm, ed.activeLineId);
    }
    ed.beginTx();
    if (replace) ed.notes = notesToAdd; else ed.notes = ed.notes.concat(notesToAdd);
    ed.markNotesDirty(); ed.touch(); ed.endTx();
    if (notesToAdd.length) ed.seekTo(Math.max(0, notesToAdd[0].startMs - 400));
    ed.cb.onInfo?.(); ed.invalidate?.();
    return `已${replace ? '写入' : '添加'} ${notesToAdd.length} 个音符（${engine}${spec.any ? '，' + styleDescribe(spec) : ''}），BPM ${trimNum(ed.meta.bpm)}。可撤销。`;
  }
  if (/bpm|速度|节拍/.test(raw)) {
    if (ctx.getMusicBlob) {
      try {
        const blob = await ctx.getMusicBlob();
        if (blob) { const buf = await decodeAudioBlob(blob); const an = analyzeBeatsBuffer(buf); return `本地检测结果：BPM ${an.bpm}（首个重拍 ${an.offsetMs}ms，置信度 ${Math.round(an.confidence * 100)}%）。可以说「应用 BPM」让主页 BPM 改成 ${an.bpm}。`; }
      } catch (_) {}
    }
    return `当前项目 BPM 为 ${trimNum(ed.meta.bpm)}（偏移 ${trimNum(ed.meta.bpmOffsetMs || 0)} ms，横线 ${ed.meta.hLines}，竖线 ${ed.meta.vLines}）。可以在主界面点「检测 BPM」，或在「其他 → 编辑」里直接改。`;
  }
  return '收到。离线规则支持：\n· 写一份 12 级谱，蓝键多点 / 写一份 64 个音符的谱\n· 修复错位音符 · 增加判定线动画 · 清空音符 · 导出谱面 · 问 BPM\n配置 AI 接口后可用自然语言改谱（JSON Lines 协议会直接套用到谱面）。';
}

// ---------------------------------------------------------------- 长期记忆 memory.md + 上下文超长压缩（对齐 AiStore.kt / AiHistoryCompressor）
const LS_MEM = 'frphi_ai_memory', LS_MEM_COUNT = 'frphi_ai_mem_count';
export const MEMORY_KEEP_RECENT = 10;
export function loadAiMemory() { try { return (localStorage.getItem(LS_MEM) || '').trim(); } catch (_) { return ''; } }
export function saveAiMemory(text) {
  try { const s = String(text || '').trim(); if (s) localStorage.setItem(LS_MEM, s); else localStorage.removeItem(LS_MEM); } catch (_) {}
}
export function clearAiMemory() { try { localStorage.removeItem(LS_MEM); localStorage.removeItem(LS_MEM_COUNT); } catch (_) {} }
export function memoryCompressedCount() {
  try { if (!loadAiMemory()) return 0; return Math.max(0, parseInt(localStorage.getItem(LS_MEM_COUNT) || '0', 10) || 0); } catch (_) { return 0; }
}
export function setMemoryCompressedCount(n) { try { localStorage.setItem(LS_MEM_COUNT, String(Math.max(0, Math.round(n) || 0))); } catch (_) {} }
export function isContextOverflow(e) {
  if (!e) return false;
  const code = e.status || e.httpCode || 0;
  if (code === 413) return true;
  const m = String(e.message || e).toLowerCase();
  return /context length|context_length|maximum context|context window|too many tokens|maximum number of tokens|prompt is too long|input is too long|reduce the length|request too large|exceeds the maximum|token limit|上下文长度|超过最大|token 上限/.test(m);
}
async function chatOnce(ep, messages, opt = {}) {
  const url = ep.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ep.apiKey },
    body: JSON.stringify({ model: ep.model || 'gpt-4o-mini', messages, temperature: opt.temperature ?? 0.3, max_tokens: opt.maxTokens || 1300, stream: false }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    const err = new Error('HTTP ' + res.status + (t ? ' ' + t.slice(0, 160) : ''));
    err.status = res.status; err.httpCode = res.status; throw err;
  }
  const j = await res.json();
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}
/** 把较早的对话分块合并进 memory.md（只在 API 真报上下文超长时调用）；返回是否成功 */
export async function compressHistory(ep, history, from, to, onStep) {
  const start = clamp(from, 0, history.length), end = clamp(to, start, history.length);
  if (end <= start || !ep || !ep.baseUrl || !ep.apiKey) return false;
  let mem = loadAiMemory(), i = start;
  try {
    while (i < end) {
      let next = i, chars = 0;
      while (next < end && next - i < 12 && (next === i || chars < 6000)) { chars += String(history[next][1] || '').length; next++; }
      const chunk = history.slice(i, next).map(([me, t]) => (me ? '用户：' : 'AI：') + String(t || '').trim()).filter((s) => s.length > 3).join('\n');
      const msgs = [
        { role: 'system', content: '你是 FRPHI 的记忆整理器。把【已有记忆】和【对话片段】合并成一份长期记忆：保留用户偏好、项目/谱面设定、已经做过的决定、尚未完成的事；删掉寒暄和重复内容。用 Markdown 小标题和短条目，不超过 1200 字。只输出记忆正文，不要解释。' },
        { role: 'user', content: '【已有记忆】\n' + (mem || '（空）') + '\n\n【对话片段】\n' + chunk + '\n\n请输出合并后的长期记忆。' },
      ];
      const out = (await chatOnce(ep, msgs, { maxTokens: 1300, temperature: 0.3 })).trim();
      if (!out) return false;
      mem = out; i = next; onStep && onStep(i - start, end - start);
    }
    saveAiMemory(mem); setMemoryCompressedCount(end);
    return true;
  } catch (_) { return false; }
}

// ---------------------------------------------------------------- 联网工具（对齐 AgentTools.kt：搜索 / 抓网页）
export function stripHtml(s) {
  return String(s || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}
export function parseDdgResults(html, max = 8) {
  const out = []; const re = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/g; let m;
  while ((m = re.exec(html)) && out.length < max) { const t = stripHtml(m[1]); if (t) out.push(t); }
  return out;
}
export function parseBingResults(html, max = 8) {
  const out = []; const re = /<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(html)) && out.length < max) { const t = stripHtml(m[1]); if (t) out.push(t); }
  return out;
}
async function httpGetText(url, timeoutMs = 15000) {
  try {
    const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), timeoutMs);
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'Accept': 'text/html,application/xhtml+xml,*/*' } });
    clearTimeout(to);
    if (r.status < 200 || r.status >= 300) return null;
    const t = await r.text();
    return t.length > 600000 ? t.slice(0, 600000) : t;
  } catch (_) { return null; }
}
export async function agentSearch(q) {
  const s = String(q || '').trim(); if (!s) return null;
  const enc = encodeURIComponent(s);
  const ddg = await httpGetText('https://html.duckduckgo.com/html/?q=' + enc);
  if (ddg) { const titles = parseDdgResults(ddg); if (titles.length) return `搜索「${s}」结果：\n` + titles.map((t) => '· ' + t).join('\n'); }
  const bing = await httpGetText('https://www.bing.com/search?q=' + enc);
  if (bing) {
    const titles = parseBingResults(bing);
    if (titles.length) return `搜索「${s}」结果：\n` + titles.map((t) => '· ' + t).join('\n');
    return `搜索「${s}」页面摘要：\n` + stripHtml(bing).slice(0, 2500);
  }
  return null;
}
export async function agentFetch(url) {
  const u = String(url || '').trim(); if (!/^https?:\/\//i.test(u)) return null;
  const html = await httpGetText(u);
  if (!html) return null;
  return `网页 ${u} 的正文摘要：\n` + stripHtml(html).slice(0, 3000);
}
export async function runAgentTool(cmd) {
  const c = cmd && cmd.cmd;
  if (c === 'search') return await agentSearch(cmd.q || '');
  if (c === 'fetch') return await agentFetch(cmd.url || '');
  return null;
}

/** 把回复里的命令 JSON（带 cmd 字段）摘出来，其余文本原样保留 */
export function splitAgentCommands(full) {
  const text = String(full || ''); const cmds = []; let out = '', i = 0, n = text.length;
  while (i < n) {
    if (text[i] !== '{') { out += text[i]; i++; continue; }
    let depth = 0, inStr = false, esc = false, j = i, end = -1;
    for (; j < n; j++) {
      const c = text[j];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; }
      else if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) { out += text.slice(i); break; }
    const objStr = text.slice(i, end + 1); let o = null;
    try { o = JSON.parse(objStr); } catch (_) { o = null; }
    if (o && typeof o === 'object' && o.cmd !== undefined) cmds.push(o); else out += objStr;
    i = end + 1;
  }
  return { text: out.replace(/\n{3,}/g, '\n\n').trim(), cmds };
}

const AGENT_KEYS_BOOL = ['smoothMove', 'autoEdgeScroll', 'doubleHint', 'sound', 'overlapFrame', 'markReverse', 'lineHi', 'placeLines', 'quickSwitch', 'hRotate', 'ghostPlace', 'ghostFrame', 'fullMode', 'pinchEnabled', 'reverse', 'hideBars', 'hideSideBars', 'noteInfo'];
const AGENT_KEYS_INT = { compatMode: [0, 2], gridMode: [0, 3], ghostShow: [0, 1], realProcess: [0, 2], quickOp: [0, 2] };
export function agentAsBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const s = String(v ?? '');
  if (/开|true|启用|1/.test(s)) return true;
  if (/关|false|停|0/.test(s)) return false;
  return null;
}
export async function executeAgentCommand(cmd, ctx = {}) {
  const name = cmd && cmd.cmd;
  if (!name) return null;
  if (name === 'search' || name === 'fetch') return null; // 工具命令由 runAiTurn 先处理
  if (name === 'setting') {
    const key = String(cmd.key || ''); if (!key || !ctx.setSetting) return null;
    if (AGENT_KEYS_BOOL.includes(key)) {
      const b = agentAsBool(cmd.value); if (b === null) return null;
      ctx.setSetting(key, b);
      return `已${b ? '开启' : '关闭'} ${key}（进编辑页生效）`;
    }
    if (AGENT_KEYS_INT[key]) {
      const v = Math.round(+cmd.value); if (!Number.isFinite(v)) return null;
      const [lo, hi] = AGENT_KEYS_INT[key]; const nv = clamp(v, lo, hi);
      ctx.setSetting(key, nv);
      return `已把 ${key} 设为 ${nv}（进编辑页生效）`;
    }
    return null;
  }
  if (name === 'meta') {
    if (!ctx.applyMeta) return null;
    const fields = {};
    for (const k of ['name', 'composer', 'charter', 'level', 'bpm', 'bpmOffset', 'speed', 'linePos', 'delay', 'hLines', 'vLines']) if (cmd[k] !== undefined) fields[k] = cmd[k];
    if (!Object.keys(fields).length) return null;
    const r = await ctx.applyMeta(fields);
    return r || null;
  }
  if (name === 'room') return ctx.roomOp ? (await ctx.roomOp(cmd.action)) || null : null;
  if (name === 'project') return ctx.projectOp ? (await ctx.projectOp(cmd)) || null : null;
  if (name === 'song') {
    if (!ctx.generateSong) return null;
    const secs = clamp(Math.round(+cmd.seconds || 30), 5, 180), bpm = clamp(+cmd.bpm || 120, 40, 240);
    return (await ctx.generateSong(secs, bpm)) || null;
  }
  if (name === 'bpm') {
    if (!ctx.getMusicBlob) return null;
    try {
      const blob = await ctx.getMusicBlob(); if (!blob) return '当前项目没有音乐。';
      const buf = await decodeAudioBlob(blob); const an = analyzeBeatsBuffer(buf);
      let msg = `本地检测结果：BPM ${an.bpm}（首个重拍 ${an.offsetMs}ms，置信度 ${Math.round(an.confidence * 100)}%）`;
      if (+cmd.apply === 1 && ctx.applyMeta) { const r = await ctx.applyMeta({ bpm: an.bpm, bpmOffset: an.offsetMs }); msg += '；' + (r || '已应用'); }
      return msg + '。';
    } catch (_) { return 'BPM 检测失败（音频可能无法解码）。'; }
  }
  if (name === 'export') {
    if (!ctx.exportFn) return null;
    if (ctx.checkNotes && !ctx.checkNotes()) return '还没有放任何音符，导出不了。';
    await ctx.exportFn(true);
    return '已导出谱面（浏览器已开始下载）。';
  }
  if (name === 'clear_chat') { if (ctx.clearChat) { await ctx.clearChat(); return '已清空聊天记录和本地记忆'; } return null; }
  if (name === 'undo') { return ctx.undoAgent ? ctx.undoAgent() : null; }
  return null;
}

/** 主界面（无编辑器）离线规则：生成歌曲等 */
async function homeOffline(raw, ctx) {
  const s = raw.toLowerCase();
  if (/(生成歌曲|生成.*歌|来一首歌|写一首歌|合成)/.test(raw)) {
    if (!ctx.generateSong) return '当前页面无法生成歌曲。';
    const m = raw.match(/(\d+)\s*秒/); const secs = m ? clamp(+m[1], 5, 180) : 30;
    const mb = raw.match(/(\d+(?:\.\d+)?)\s*bpm/i); const bpm = mb ? +mb[1] : 120;
    return await ctx.generateSong(secs, bpm);
  }
  if (/bpm|节拍|速度/.test(raw)) return '请回主界面点「检测 BPM」，或在编辑页 AI 里问 BPM。';
  return '主界面 AI 支持：配置接口后自由对话 / 让 AI 改项目信息；未配置接口时可说「生成歌曲 30 秒 120bpm」。进入编辑页后 AI 可以写谱、改谱、加关键帧、导出。';
}

const AGENT_DOC = `

【agent 命令】
需要操作 FRPHI 时，把命令做成单独一行 JSON（带 "cmd" 字段），系统会自动执行并把结果告诉你；不需要操作时直接回答即可（闲聊、写作、解释都行）。
{"cmd":"search","q":"搜索词"} / {"cmd":"fetch","url":"https://…"} —— 联网搜索 / 抓网页，系统会把结果回灌给你继续作答
{"cmd":"bpm","apply":1} —— 用本地节拍引擎分析当前项目音乐（apply=1 同时应用 BPM 与偏移）
{"cmd":"export"} —— 导出当前谱面 .pez
{"cmd":"setting","key":"smoothMove","value":true} —— 改编辑页开关（smoothMove/autoEdgeScroll/doubleHint/sound/overlapFrame/markReverse/lineHi/placeLines/quickSwitch/hRotate/ghostPlace/ghostFrame/fullMode/pinchEnabled/reverse/hideBars/hideSideBars/noteInfo；数字：compatMode 0~2、gridMode 0~3、ghostShow 0~1、realProcess 0~2、quickOp 0~2）
{"cmd":"meta","name":"曲名","composer":"曲师","charter":"谱师","level":"难度","bpm":140,"speed":1,"linePos":60,"delay":0,"bpmOffset":0,"hLines":4,"vLines":8} —— 改当前项目信息
{"cmd":"room","action":"open"} / {"cmd":"room","action":"close"} —— 打开联机面板 / 退出联机房间
{"cmd":"project","action":"new"} / "copy" / "delete_all" / "delete_except"(names:[…]) / "delete"(name 或 id) / "export" —— 项目管理
{"cmd":"song","seconds":30,"bpm":120} —— 合成一段简单旋律并设为当前项目音乐
{"cmd":"clear_chat"} —— 清空聊天记录与本地记忆；{"cmd":"undo"} —— 撤回上一条 AI 操作`;

// ---------------------------------------------------------------- 一轮对话总入口
export async function runAiTurn({ text, ed, history, getMusicBlob, onDelta, exportFn, generateSong, applyMeta, agentCtx = {}, onStatus }) {
  const ep = (await import('./store.js')).activeAiEndpoint();
  const configured = !!(ep && ep.baseUrl && ep.apiKey);
  const chatHistory = Array.isArray(history) ? history : [];
  const ctx = { ...agentCtx, ed, getMusicBlob, exportFn, applyMeta: applyMeta || agentCtx.applyMeta, generateSong: generateSong || agentCtx.generateSong };
  if (!configured) {
    // 离线规则（主界面支持 meta / song 指令）
    if (!ed && applyMeta) {
      const m = rawMetaCommand(text);
      if (m) { const r = await applyMeta(m); if (r) return { reply: r, offline: true, applied: [] }; }
    }
    const reply = await runOffline(text, ed, { getMusicBlob, exportFn, generateSong });
    return { reply, offline: true, applied: [] };
  }
  const digest = ed ? chartDigest(ed) : '';
  const buildMessages = (userFull) => {
    const mem = loadAiMemory();
    let sys = buildSystemPrompt(ep, digest) + AGENT_DOC;
    if (mem) sys += '\n\n【长期记忆（本地 memory.md）】\n' + mem;
    const msgs = [{ role: 'system', content: sys }];
    const start = mem ? clamp(memoryCompressedCount(), 0, chatHistory.length) : 0;
    for (const [mine, t] of chatHistory.slice(start)) msgs.push({ role: mine ? 'user' : 'assistant', content: String(t || '').slice(0, 8000) });
    msgs.push({ role: 'user', content: userFull });
    return msgs;
  };
  const request = async (userFull, delta) => {
    const doStream = async () => {
      const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 90000);
      try { return await chatStream(ep, buildMessages(userFull), delta, ctrl.signal); }
      finally { clearTimeout(to); }
    };
    try { return await doStream(); }
    catch (e) {
      // 只有 API 真报「上下文超长」时，才把较早的对话压进本地 memory.md，再重试一次
      const done = memoryCompressedCount();
      if (isContextOverflow(e) && chatHistory.length > done + MEMORY_KEEP_RECENT) {
        onStatus && onStatus('上下文超长，正在把较早的对话压缩进本地 memory.md…');
        const ok = await compressHistory(ep, chatHistory, done, chatHistory.length - MEMORY_KEEP_RECENT, (a, b) => onStatus && onStatus(`压缩记忆 ${a}/${b}…`));
        if (ok) return await doStream();
      }
      throw e;
    }
  };
  let full = '';
  try {
    full = await request(text, (d) => onDelta && onDelta(d));
  } catch (e) {
    const reply = `接口请求失败（${e && e.message ? e.message : e}）。已切换离线规则。\n\n` + await runOffline(text, ed, { getMusicBlob, exportFn, generateSong });
    return { reply, offline: true, applied: [] };
  }
  if (!full) return { reply: '（没有回复）', offline: false, applied: [] };

  // 1. 联网工具命令（search / fetch）：执行后把结果回灌给模型再答一次
  let finalText = full;
  let sp = splitAgentCommands(full);
  const toolCmds = sp.cmds.filter((c) => c.cmd === 'search' || c.cmd === 'fetch');
  if (toolCmds.length) {
    onStatus && onStatus('AI 正在联网检索…');
    const results = [];
    for (const c of toolCmds) {
      const r = await runAgentTool(c);
      results.push(r || (c.cmd === 'search' ? `搜索「${c.q || ''}」失败（网络不可达或跨域被拦截）` : `抓取 ${c.url || ''} 失败（网络不可达或跨域被拦截）`));
    }
    const follow = '【工具结果】\n' + results.join('\n\n') +
      '\n\n请基于上面的结果直接回答用户' + (sp.text.trim() ? `（你之前的回答：${sp.text.slice(0, 1200)}）` : `（用户原始请求：${text}）`) +
      '；如果用户要应用 BPM，就输出 {"cmd":"bpm","apply":1} 或 {"cmd":"meta","bpm":数值}。';
    try {
      onDelta && onDelta('\n\n');
      const full2 = await chatStream(ep, buildMessages(follow), (d) => onDelta && onDelta(d));
      if (full2 && full2.trim()) finalText = full2;
      sp = splitAgentCommands(finalText);
    } catch (_) {
      const plain = [sp.text, '（联网工具结果：\n' + results.join('\n') + '）'].filter(Boolean).join('\n\n');
      sp = { text: plain, cmds: sp.cmds.filter((c) => c.cmd !== 'search' && c.cmd !== 'fetch') };
    }
  }

  // 2. 本地 agent 命令（project / room / song / meta / setting / bpm / export / clear_chat / undo）
  const cmdResults = [];
  for (const c of sp.cmds) {
    try { const r = await executeAgentCommand(c, ctx); if (r) cmdResults.push(r); } catch (e) { cmdResults.push(`命令 ${c.cmd} 失败：${e && e.message ? e.message : e}`); }
  }

  // 3. 编辑页谱面 JSON Lines 套用
  let applied = [];
  if (ed && sp.text) { const r = applyAiJsonLines(sp.text, ed); applied = r.applied || []; }
  let reply = String(sp.text || '').trim();
  if (cmdResults.length) reply = (reply ? reply + '\n\n' : '') + cmdResults.join('\n');
  return { reply: reply || '（没有回复）', offline: false, applied, cmdResults };
}

function rawMetaCommand(text) {
  const out = {};
  const m = (re, key, fn) => { const r = String(text).match(re); if (r) out[key] = fn ? fn(r[1]) : r[1]; };
  m(/(?:曲名|歌名|名字)\s*(?:改成|设为|叫|改为|是)?\s*[「"']?([^」"'，。,]+)/, 'name', (v) => v.trim());
  m(/(?:曲师|作者)\s*(?:改成|设为|改为|是)?\s*[「"']?([^」"'，。,]+)/, 'composer', (v) => v.trim());
  m(/(?:谱师|制谱)\s*(?:改成|设为|改为|是)?\s*[「"']?([^」"'，。,]+)/, 'charter', (v) => v.trim());
  m(/(?:难度|等级)\s*(?:改成|设为|改为|是)?\s*([^\s，。,]+)/, 'level', (v) => v.trim());
  m(/bpm\s*(?:改成|设为|改为|调到|是|=)?\s*(\d+(?:\.\d+)?)/i, 'bpm', (v) => v);
  m(/(?:bpm\s*偏移|偏移)\s*(?:改成|设为|改为|是)?\s*(-?\d+(?:\.\d+)?)/i, 'bpmOffset', (v) => v);
  m(/(?:横线数?)\s*(?:改成|设为|改为|是)?\s*(\d+)/, 'hLines', (v) => v);
  m(/(?:竖线数?)\s*(?:改成|设为|改为|是)?\s*(\d+)/, 'vLines', (v) => v);
  return Object.keys(out).length ? out : null;
}
