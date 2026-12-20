// FRPHI 网页端 — PEZ / RPEJSON / 官谱 / PEC 导入导出（与 Android PezImporter / PezExporter 对齐）
import { parseRpe, parsePgr, parsePec, looksLikePec, buildChartJson, buildExtraJson, lineKind, BpmMap } from './chart.js';
import { sanitizeName, deepClone, transcodeBlobToWav, clamp } from './util.js';
import { ZipStream, zipStreamSupported } from './zipstream.js';

function cancelErr() { const e = new Error('cancelled'); e.cancelled = true; return e; }
const baseName = (n) => String(n).replace(/\\/g, '/').split('/').pop();

function findEntry(zip, want, exts) {
  if (!zip) return null;
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  return pickEntry(names, want, exts);
}
function pickEntry(names, want, exts) {
  const list = names.filter((n) => !String(n).endsWith('/'));
  if (want) {
    const w = String(want).replace(/\\/g, '/').split('/').pop().toLowerCase();
    const hit = list.find((n) => baseName(n).toLowerCase() === w);
    if (hit) return hit;
  }
  if (exts && exts.length) {
    const hit = list.find((n) => exts.includes((n.split('.').pop() || '').toLowerCase()));
    if (hit) return hit;
  }
  return null;
}
function parseInfoTxt(text) {
  const out = {};
  for (const line of String(text || '').replace(/\r/g, '').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}
const AUDIO_EXTS = ['mp3', 'ogg', 'wav', 'flac', 'aac', 'm4a', 'opus'];
const VIDEO_EXTS = ['mp4', 'webm', 'mkv', 'mov', 'm4v', '3gp', 'avi', 'ts'];
const IMG_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'avif'];

const MIME_BY_EXT = { mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', aac: 'audio/aac', m4a: 'audio/mp4', opus: 'audio/ogg', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', mp4: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', json: 'application/json', glsl: 'text/plain', frag: 'text/plain', txt: 'text/plain' };
function mimeOf(n) { return MIME_BY_EXT[(String(n).split('.').pop() || '').toLowerCase()] || ''; }
function tripleBeatsOf(a) { return Array.isArray(a) ? (+a[0] || 0) + (+a[1] || 0) / (+a[2] || 1) : 0; }
/** extra.json 的 videos（path/time/scale/alpha/dim）→ 内部模型 { fileName, startMs, scaleMode, alpha, dim } */
export function parseExtraVideos(extra) {
  const arr = Array.isArray(extra && extra.videos) ? extra.videos : [];
  if (!arr.length) return [];
  const items = [];
  if (typeof extra.bpm === 'number' && extra.bpm > 0) items.push({ startBeat: 0, bpm: extra.bpm });
  else if (Array.isArray(extra.bpm)) for (const o of extra.bpm) { if (o && +o.bpm > 0) items.push({ startBeat: tripleBeatsOf(o.time), bpm: +o.bpm }); }
  if (!items.length) items.push({ startBeat: 0, bpm: 120 });
  const bpmMap = new BpmMap(items);
  const out = [];
  for (const v of arr) {
    if (!v) continue;
    const path = String(v.path || v.fileName || v.name || ''); if (!path) continue;
    const fileName = path.replace(/\\/g, '/').split('/').pop();
    const beats = Array.isArray(v.time) ? tripleBeatsOf(v.time) : (+v.time || 0);
    const scale = String(v.scale || 'cropCenter');
    const scaleMode = scale === 'inside' ? 1 : scale === 'fit' ? 2 : 0;
    const anim = (x, d) => {
      if (typeof x === 'number' && Number.isFinite(x)) return x;
      if (Array.isArray(x) && x.length) { const e = x[x.length - 1]; const vv = +(e && (e.end ?? e.start ?? e.value)); if (Number.isFinite(vv)) return vv; }
      return d;
    };
    out.push({ fileName, path, startMs: Math.max(0, Math.round(bpmMap.msAtBeats(beats))), scaleMode, alpha: clamp(anim(v.alpha, 1), 0, 1), dim: clamp(anim(v.dim, 0), 0, 1) });
  }
  return out;
}
/**
 * 解析 .pez / zip / 单个谱面文件。返回 { info, obj, lines, notes, audioBlob, ... }
 * opt: { onProgress(p 0~1, label), isCancelled() } — 流式读 zip（ZipStream），逐条目解压、可取消。
 */
export async function importPez(file, opt = {}) {
  const prog = (p, label) => { try { opt.onProgress?.(clamp(p, 0, 1), label || ''); } catch (_) {} };
  const ck = () => { if (opt.isCancelled && opt.isCancelled()) throw cancelErr(); };
  const name = file.name || 'chart';
  const lower = name.toLowerCase();
  prog(0.01, '读取文件…'); ck();
  if (lower.endsWith('.json') || lower.endsWith('.txt') || lower.endsWith('.pec')) {
    const txt = await file.text(); ck();
    return importChartText(txt, name);
  }
  // ---- 打开 zip：优先流式 ZipStream（按需解压 + 可取消），不支持/失败再回退 JSZip ----
  let names = null, readText = null, readBlob = null, via = '';
  if (zipStreamSupported()) {
    try {
      const zs = await ZipStream.open(file);
      names = zs.names();
      readText = (n) => zs.text(n);
      readBlob = (n) => zs.blob(n, mimeOf(n));
      via = 'zipstream';
    } catch (e) {
      // 不是 zip 还是 ZIP64 → 后面交给 JSZip 判断
      if (e && /usize|越界|中央目录|条目/.test(String(e.message)) && !/ZIP64/.test(String(e.message))) { /* fallthrough */ }
    }
  }
  ck();
  if (!names) {
    if (!window.JSZip) throw new Error('缺少 ZIP 解析库');
    let zip;
    try { zip = await window.JSZip.loadAsync(file); }
    catch (_) {
      // 不是 zip：可能直接把谱面文本改了扩展名
      const txt = await file.text();
      return importChartText(txt, name);
    }
    names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    readText = (n) => zip.files[n].async('string');
    readBlob = async (n) => { const b = await zip.files[n].async('blob'); const m = mimeOf(n); return m && !b.type ? new Blob([b], { type: m }) : b; };
    via = 'jszip';
  }
  prog(0.08, '解析中央目录…'); ck();
  const infoName = pickEntry(names, 'info.txt', null);
  const info = infoName ? parseInfoTxt(await readText(infoName)) : {};
  const allNames = names.filter((n) => !String(n).endsWith('/'));
  const baseOf = baseName;
  // ---- 找谱面条目：info.Chart → chart.json → 任意 json → 任意 .pec ----
  let chartName = pickEntry(names, info.Chart, ['json']);
  if (!chartName) chartName = pickEntry(names, 'chart.json', ['json']);
  let chartText = null, obj = null, isPecEntry = false;
  if (chartName) {
    chartText = await readText(chartName);
    try { obj = JSON.parse(chartText); } catch (_) { obj = null; }
    if (!obj && looksLikePec(chartText)) isPecEntry = true;
  }
  ck();
  if (!obj && !isPecEntry) {
    // 找第一个看起来像谱面的 json，或第一个 .pec 文本
    let scanned = 0;
    for (const n of allNames) {
      if (++scanned % 8 === 0) { ck(); prog(0.08 + 0.1 * Math.min(1, scanned / Math.max(1, allNames.length)), '扫描谱面…'); }
      const low = n.toLowerCase();
      if (low.endsWith('.json')) {
        const t = await readText(n);
        try { const o = JSON.parse(t); if (o && (o.META || o.judgeLineList)) { chartName = n; chartText = t; obj = o; break; } } catch (_) {}
      }
    }
  }
  if (!obj && !isPecEntry) {
    const pecName = allNames.find((n) => n.toLowerCase().endsWith('.pec'));
    if (pecName) {
      const t = await readText(pecName);
      if (looksLikePec(t)) { chartName = pecName; chartText = t; isPecEntry = true; }
    }
  }
  if (!obj && !isPecEntry) throw new Error('压缩包里没有找到 chart.json / .pec 谱面');
  prog(0.22, '解析谱面…'); ck();

  const audioName = pickEntry(names, info.Song || info.Music, AUDIO_EXTS);
  const imageName = pickEntry(names, info.Picture || info.Image, IMG_EXTS);
  const extraName = pickEntry(names, 'extra.json', null);
  let extra = {};
  if (extraName) { try { extra = JSON.parse(await readText(extraName)); } catch (_) {} }
  const extraEffects = Array.isArray(extra.effects) ? JSON.stringify(extra.effects) : (extra.effects ? String(extra.effects) : '');
  const videos = parseExtraVideos(extra);
  // 附加素材：图片线贴图、视频、自定义 shader……zip 里除谱面/音频/背景/info/extra 之外的**所有**文件都收进来
  const extraAssets = {};
  const skip = new Set([imageName, audioName, chartName, infoName, extraName].filter(Boolean));
  const extras = allNames.filter((n) => {
    if (skip.has(n)) return false;
    const base = baseOf(n);
    return !!base && base.toLowerCase() !== 'chart.json';
  });
  for (let i = 0; i < extras.length; i++) {
    ck();
    const n = extras[i];
    prog(0.24 + 0.5 * (i / Math.max(1, extras.length)), '读取附加素材 ' + baseOf(n));
    try { extraAssets[baseOf(n)] = await readBlob(n); } catch (_) {}
  }
  ck();
  const metaSrc = obj ? (obj.META || {}) : {};
  const override = {
    name: info.Name || metaSrc.name || name.replace(/\.[^.]+$/, ''),
    composer: info.Composer || info.Artist || metaSrc.composer || '',
    charter: info.Charter || info.Designer || metaSrc.charter || '',
    level: info.Level || metaSrc.level || '',
  };
  let parsed;
  if (obj) {
    // 与 Phira infer_chart_format 同一判据：没有 META 但有 judgeLineList 就是官谱
    if (!obj.META && Array.isArray(obj.judgeLineList)) parsed = parsePgr(obj, { extraAssets, metaOverride: override });
    else if (obj.META) parsed = parseRpe(obj, { videos, extraEffects, extraAssets, metaOverride: override });
    else throw new Error('谱面缺少 META（不是 RPE 谱面）');
  } else {
    parsed = parsePec(chartText, { extraAssets, metaOverride: override });
  }
  prog(0.8, '读取音频…'); ck();
  const audioBlob = audioName ? await readBlob(audioName, 'audio') : null;
  ck(); prog(0.92, '读取背景图…');
  const imageBlob = imageName ? await readBlob(imageName, 'image') : null;
  ck(); prog(0.98, '整理项目…');
  return {
    ...parsed, info, obj, chartText, audioBlob, via,
    audioName: audioName ? baseOf(audioName) : '',
    imageBlob, imageName: imageName ? baseOf(imageName) : '',
  };
}

/** 单文件谱面文本导入：JSON（RPE / 官谱）或 PEC 文本 */
export function importChartText(text, name = 'chart.json') {
  let obj = null;
  try { obj = JSON.parse(text); } catch (_) { obj = null; }
  if (obj === null) {
    if (looksLikePec(text)) {
      const parsed = parsePec(text, { metaOverride: { name: name.replace(/\.[^.]+$/, '') } });
      return { ...parsed, info: {}, obj: null, chartText: text, audioBlob: null, audioName: '', imageBlob: null, imageName: '' };
    }
    throw new Error('谱面文本既不是合法 JSON，也不是可识别的 PEC 文本谱');
  }
  if (!obj || typeof obj !== 'object') throw new Error('谱面内容无法识别');
  // 官谱（PGR）：含 judgeLineList 但没有 META
  if (!obj.META && Array.isArray(obj.judgeLineList)) {
    const parsed = parsePgr(obj, { metaOverride: { name: name.replace(/\.[^.]+$/, '') } });
    return { ...parsed, info: {}, obj, chartText: text, audioBlob: null, audioName: '', imageBlob: null, imageName: '' };
  }
  if (!obj.META) throw new Error('不支持的谱面格式（缺少 META）');
  const parsed = parseRpe(obj, {});
  parsed.meta.name = parsed.meta.name || name.replace(/\.[^.]+$/, '');
  return { ...parsed, info: {}, obj, chartText: text, audioBlob: null, audioName: '', imageBlob: null, imageName: '' };
}

function sniffAudioExt(blob, name) {
  const e = (name || '').split('.').pop().toLowerCase();
  if (AUDIO_EXTS.includes(e)) return e;
  const t = (blob && blob.type || '').toLowerCase();
  if (t.includes('ogg')) return 'ogg';
  if (t.includes('wav')) return 'wav';
  if (t.includes('flac')) return 'flac';
  if (t.includes('mp4') || t.includes('m4a') || t.includes('aac')) return 'm4a';
  if (t.includes('opus')) return 'opus';
  return 'mp3';
}
function extOfImage(name, blob) {
  const e = (name || '').split('.').pop().toLowerCase();
  if (IMG_EXTS.includes(e)) return e;
  if (blob && blob.type) {
    const t = blob.type.split('/').pop().toLowerCase().replace('jpeg', 'jpg');
    if (IMG_EXTS.includes(t)) return t;
  }
  return 'png';
}

export function buildInfoTxt(meta, chartFileName, musicName, imageName) {
  const one = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ');
  return ['#', `Name: ${one(meta.name)}`, 'Path: 1', `Song: ${musicName}`, `Picture: ${imageName}`, `Chart: ${chartFileName}`,
    `Level: ${one(meta.level)}`, `Composer: ${one(meta.composer)}`, `Charter: ${one(meta.charter)}`, 'Illustration: ', ''].join('\n');
}

function videoFileName(v) {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return String(v.path || v.fileName || v.name || '').replace(/\\/g, '/').split('/').pop();
}
function shaderPathsOf(effectsText) {
  const out = [];
  if (!effectsText) return out;
  try {
    const arr = JSON.parse(effectsText);
    if (Array.isArray(arr)) for (const e of arr) { const s = e && e.shader; if (typeof s === 'string' && s.startsWith('/')) out.push(s.replace(/^\/+/, '')); }
  } catch (_) {}
  return out;
}

/** 打包 .pez（zip）。返回 Blob。opt: { onProgress(p, label), isCancelled() } */
export async function buildPezBlob(meta, lines, notes, opt = {}) {
  const prog = (p, label) => { try { opt.onProgress?.(clamp(p, 0, 1), label || ''); } catch (_) {} };
  const ck = () => { if (opt.isCancelled && opt.isCancelled()) throw cancelErr(); };
  if (!window.JSZip) throw new Error('缺少 ZIP 打包库');
  const zip = new window.JSZip();
  prog(0.03, '准备素材…'); ck();
  // 音频：视频文件（或非音频扩展名）先转成 WAV，避免把 mp4 命名成 music.mp3 打进包里
  let audioBlob = opt.audioBlob || null, audioName = opt.audioName || '';
  const ext0 = (audioName.split('.').pop() || '').toLowerCase();
  if (audioBlob && !AUDIO_EXTS.includes(ext0)) {
    prog(0.08, '转码音轨为 WAV…');
    try {
      const wav = await transcodeBlobToWav(audioBlob);
      if (wav) { audioBlob = wav; audioName = (audioName.replace(/\.[^.]+$/, '') || 'music') + '.wav'; }
    } catch (_) {}
  }
  ck(); prog(0.2, '生成谱面…');
  const audioFile = audioBlob ? `music.${sniffAudioExt(audioBlob, audioName)}` : '';
  const imgExt = opt.imageBlob ? extOfImage(opt.imageName, opt.imageBlob) : 'png';
  const imageFile = opt.imageBlob ? `bg.${imgExt}` : '';
  const chartJson = buildChartJson(meta, lines, notes, audioFile, imageFile, opt.noiseAreas || []);
  zip.file('chart.json', chartJson);
  zip.file('info.txt', buildInfoTxt(meta, 'chart.json', audioFile, imageFile));
  if (audioBlob) zip.file(audioFile, audioBlob);
  if (opt.imageBlob) zip.file(imageFile, opt.imageBlob);
  const added = new Set(['chart.json', 'info.txt', audioFile, imageFile]);
  // 附加素材（图片线贴图 / 视频 / shader / 其它随包文件）
  const assets = opt.extraAssets || {};
  for (const [name, blob] of Object.entries(assets)) {
    if (!blob) continue;
    const base = String(name).replace(/\\/g, '/').split('/').pop();
    if (!base || added.has(base)) continue;
    zip.file(base, blob); added.add(base);
  }
  // 图片线贴图（若提供了 blob）
  for (const l of lines) {
    if (lineKind(l) === 'Image' && l.texture && !added.has(l.texture)) {
      const tb = l.textureBlob || l._texBlob || assets[l.texture];
      if (tb) { zip.file(l.texture, tb); added.add(l.texture); }
    }
  }
  // 视频背景：按 extra.json 里的路径写回（只打包确实存在的）
  for (const v of (opt.videos || [])) {
    const fn = videoFileName(v); if (!fn || added.has(fn)) continue;
    const blob = assets[fn] || assets[fn.replace(/^\/+/, '')];
    if (blob) { zip.file(fn, blob); added.add(fn); }
  }
  // 异象自定义 shader（effects 里以 / 开头的路径）
  for (const sp of shaderPathsOf(opt.extraEffects || '')) {
    const base = sp.split('/').pop(); if (!base || added.has(base)) continue;
    const blob = assets[sp] || assets[base];
    if (blob) { zip.file(sp, blob); added.add(sp); }
  }
  const extraJson = buildExtraJson(meta, opt.videos || [], opt.extraEffects || '');
  const hasExtra = (opt.videos && opt.videos.length) || (opt.extraEffects && opt.extraEffects.trim());
  if (hasExtra) zip.file('extra.json', extraJson);
  ck(); prog(0.28, '压缩打包…');
  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 }, streamFiles: true },
    (m) => { prog(0.3 + 0.68 * ((m && m.percent) || 0) / 100, '压缩打包…'); },
  );
  ck(); prog(1, '完成');
  return blob;
}

/** 仅构建 chartText 字符串（AI / 联机 / 调试用） */
export function exportChartText(meta, lines, notes, opt = {}) {
  return buildChartJson(meta, lines, notes, opt.musicName || 'music.mp3', opt.imageName || 'bg.png', opt.noiseAreas || []);
}
