// FRPHI 网页端 — 局域网联机 Coop /「你写我打」（对齐 Android Coop.kt 的协议与语义）
//
// 浏览器不能直接监听 TCP/UDP，所以这里用 BroadcastChannel 作为「同浏览器/同设备局域网」传输
// （file:// 下多开标签页即可互相发现、开房、加入、聊天、同步谱面、开始「你写我打」）。
// 协议为一层很薄的消息总线：一行一条消息对象，t 字段 = 类型，语义与 Android Coop.kt 完全一致：
//   join / joinok / joinerr / players / chart / chat / frame / confirm / ask / start / stop / pause / resume / kick / bye
// 可选：opts.relay（WebSocket 中继地址）会把同一批消息同时转发到中继服务器，用于跨设备联机
// （中继只需把收到的每条 JSON 原样广播给其它连接）。
const CH_NAME = 'frphi_coop_v1';
export const COOP_ROLE_NONE = 0, COOP_ROLE_HOST = 1, COOP_ROLE_CLIENT = 2;
export const COOP_COLOR_NONE = 0, COOP_COLOR_BLUE = 1, COOP_COLOR_GREEN = 2;
export const COOP_MAX_CLIENTS = 8;
const MAX_CHART_CHARS = 8 * 1024 * 1024;
const PING_MS = 1000, TIMEOUT_MS = 6000;

function randCid() { return 'c' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
function genDigits(n) { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 10); return s; }
function randToken() { return 'q' + Math.random().toString(36).slice(2, 10); }
function devName() { return '网页端玩家'; }

export const Coop = {
  role: COOP_ROLE_NONE,
  password: '',
  quickToken: '',
  myCid: '',
  myId: 0,
  hostName: '',
  players: [],          // [{ id, name, cid, ip, color, confirmed }]
  chartText: '',
  metaJson: '',
  gameDelaySec: 1.0,
  gameOn: false,
  gamePaused: false,
  pendingAsk: false,
  pendingDelay: 1,
  chatLog: [],          // [{ n, d, at, mine }]
  logs: [],
  media: null,          // { music: Blob|null, musicLabel, image: Blob|null, imageLabel } 房主共享给客户端
  cb: {},               // { onPlayers, onChart, onChat, onStatus, onClosed, onAskStart, onStart, onStop, onPause, onResume, onJoinErr, onFound, onGameEnd, onMedia }
  _ch: null,
  _ws: null,
  _lastSeen: new Map(),
  _hostSeen: 0,
  _timer: null,
  _chartTimer: null,
  _discover: null,
  _joinWait: null,
  _mediaRx: null,       // WebSocket 中继分片接收状态（跨设备房间媒体）

  isInRoom() { return this.role !== COOP_ROLE_NONE; },
  me() { return this.players.find((p) => p.id === this.myId) || null; },
  blue() { return this.players.find((p) => p.color === COOP_COLOR_BLUE) || null; },
  greens() { return this.players.filter((p) => p.color === COOP_COLOR_GREEN); },
  orderedPlayers() { return this.players.slice().sort((a, b) => a.id - b.id); },
  log(msg) { this.logs.push(`[${new Date().toLocaleTimeString()}] ${msg}`); if (this.logs.length > 200) this.logs.splice(0, 100); },
  status(msg) { try { this.cb.onStatus?.(msg); } catch (_) {} },
};

function emit(t, obj) {
  const send = (m) => {
    try { if (Coop._ch) Coop._ch.postMessage(m); } catch (_) {}
    try { if (Coop._ws && Coop._ws.readyState === 1) Coop._ws.send(JSON.stringify(m)); } catch (_) {}
  };
  send({ ...obj, t, from: Coop.myCid, at: Date.now() });
}
function publicPlayers() { return Coop.players.map((p) => ({ id: p.id, name: p.name, ip: p.ip, color: p.color, confirmed: p.confirmed })); }
function emitBc(m) { try { if (Coop._ch) Coop._ch.postMessage(m); } catch (_) {} }
function emitWsRaw(m) { try { if (Coop._ws && Coop._ws.readyState === 1) Coop._ws.send(JSON.stringify(m)); } catch (_) {} }
// ---- WebSocket 中继下的房间媒体传输：Blob 不能走 JSON，按 32KB 分片 base64 传（同浏览器仍走 BroadcastChannel 零拷贝）
const MEDIA_CHUNK = 32 * 1024;
function bytesToB64(u8) { let s = ''; const step = 0x8000; for (let i = 0; i < u8.length; i += step) s += String.fromCharCode.apply(null, u8.subarray(i, i + step)); return btoa(s); }
function b64ToBytes(b64) { const s = atob(b64); const u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return u8; }
function sendMediaOverWs(to, media) {
  if (!Coop._ws || Coop._ws.readyState !== 1) return;
  const items = [];
  for (const kind of ['music', 'image']) {
    const b = media && media[kind];
    if (b && typeof b === 'object' && typeof b.arrayBuffer === 'function') items.push({ kind, label: kind === 'music' ? (media.musicLabel || '') : (media.imageLabel || ''), mime: b.type || '', size: b.size || 0 });
  }
  if (!items.length) return;
  emitWsRaw({ t: 'mediainfo', to, from: Coop.myCid, at: Date.now(), items });
  for (const it of items) {
    const b = media[it.kind];
    b.arrayBuffer().then((ab) => {
      const u8 = new Uint8Array(ab);
      const total = Math.ceil(u8.length / MEDIA_CHUNK);
      for (let seq = 0; seq < total; seq++) {
        const part = u8.subarray(seq * MEDIA_CHUNK, Math.min(u8.length, (seq + 1) * MEDIA_CHUNK));
        emitWsRaw({ t: 'mediachunk', to, from: Coop.myCid, at: Date.now(), kind: it.kind, seq, total, data: bytesToB64(part) });
      }
    }).catch(() => {});
  }
}
function handleMediaWs(m) {
  if (m.to && m.to !== Coop.myCid) return;
  if (m.t === 'mediainfo') {
    const rx = { items: Array.isArray(m.items) ? m.items : [], parts: {}, got: {}, total: {}, from: m.from || '' };
    Coop._hostSeen = Date.now();
    Coop._mediaRx = rx;
    Coop.status('房主正在传输房间素材…');
    return;
  }
  const rx = Coop._mediaRx; if (!rx || (rx.from && m.from && rx.from !== m.from)) return;
  const kind = String(m.kind || ''); if (!kind) return;
  const it = rx.items.find((x) => x.kind === kind); if (!it) return;
  const seq = m.seq | 0, total = m.total | 0;
  const buckets = rx.parts[kind] = rx.parts[kind] || {};
  if (!(seq in buckets) && seq >= 0 && seq < total) buckets[seq] = b64ToBytes(String(m.data || ''));
  rx.got[kind] = Object.keys(buckets).length; rx.total[kind] = total;
  if (total > 0 && rx.got[kind] >= total) {
    const ordered = []; for (let i = 0; i < total; i++) ordered.push(buckets[i] || new Uint8Array(0));
    const buf = new Blob(ordered, { type: it.mime || '' });
    rx.blobs = rx.blobs || {}; rx.blobs[kind] = buf; rx.labels = rx.labels || {}; rx.labels[kind] = it.label || '';
    delete rx.parts[kind]; delete rx.got[kind]; delete rx.total[kind];
    if (rx.items.every((x) => rx.blobs[x.kind])) {
      const done = { music: rx.blobs.music || null, musicLabel: rx.labels.music || '', image: rx.blobs.image || null, imageLabel: rx.labels.image || '' };
      Coop._mediaRx = null;
      try { Coop.cb.onMedia?.(done); } catch (_) {}
      Coop.status('已收到房间素材');
    }
  }
}

function openChannel() {
  if (Coop._ch) return Coop._ch;
  if (typeof BroadcastChannel === 'undefined') return null;
  const ch = new BroadcastChannel(CH_NAME);
  ch.onmessage = (ev) => onMessage(ev.data);
  Coop._ch = ch;
  return ch;
}
function openRelay(url) {
  if (!url || typeof WebSocket === 'undefined') return;
  try {
    const ws = new WebSocket(url);
    ws.onmessage = (ev) => { try { onMessage(JSON.parse(ev.data)); } catch (_) {} };
    ws.onopen = () => { Coop.log('中继已连接 ' + url); };
    ws.onclose = () => { Coop.log('中继已断开'); };
    Coop._ws = ws;
  } catch (_) { Coop._ws = null; }
}
function closeChannel() {
  try { if (Coop._ch) Coop._ch.close(); } catch (_) {}
  try { if (Coop._ws) Coop._ws.close(); } catch (_) {}
  Coop._ch = null; Coop._ws = null;
}
function startTimers() {
  stopTimers();
  Coop._timer = setInterval(() => {
    const now = Date.now();
    if (Coop.role === COOP_ROLE_HOST) {
      // 清理超时客户端 + 心跳广播（客户端靠它判断房主还在）
      let changed = false;
      for (const p of Coop.players.slice()) {
        if (p.id === 0) continue;
        if (now - (Coop._lastSeen.get(p.cid) || 0) > TIMEOUT_MS) { Coop.players = Coop.players.filter((x) => x !== p); changed = true; Coop.log('客户端超时断开：' + p.name); }
      }
      emit('ping', { host: Coop.hostName, role: 1 });
      if (changed) { emit('players', { p: publicPlayers() }); notifyPlayers(); }
      // 等确认：所有客户端都确认 → 自动开始
      if (Coop.pendingAsk) {
        const others = Coop.players.filter((p) => p.id !== 0);
        if (others.length && others.every((p) => p.confirmed)) { const d = Coop.pendingDelay; Coop.pendingAsk = false; startGame(d); }
      }
    } else if (Coop.role === COOP_ROLE_CLIENT) {
      emit('ping', {});
      if (Coop._hostSeen && now - Coop._hostSeen > TIMEOUT_MS + 2000) closeAndNotify('与房主的连接已断开');
    }
  }, PING_MS);
}
function stopTimers() { if (Coop._timer) { clearInterval(Coop._timer); Coop._timer = null; } if (Coop._chartTimer) { clearTimeout(Coop._chartTimer); Coop._chartTimer = null; } }
function notifyPlayers() { try { Coop.cb.onPlayers?.(Coop.players.slice()); } catch (_) {} }
function closeAndNotify(msg) {
  const cb = Coop.cb;
  leave(false);
  try { cb.onClosed?.(msg); } catch (_) {}
}

function onMessage(m) {
  if (!m || typeof m !== 'object') return;
  if (m.from && m.from === Coop.myCid && !m.to) return; // 自投忽略（BroadcastChannel 本来不回投）
  if (m.t === 'mediainfo' || m.t === 'mediachunk') { if (Coop.role === COOP_ROLE_CLIENT) handleMediaWs(m); return; }
  if (Coop.role === COOP_ROLE_HOST) hostHandle(m);
  else if (Coop.role === COOP_ROLE_CLIENT) clientHandle(m);
  else if (m.t === 'beacon' && Coop._discover && (!m.to || m.to === Coop.myCid)) {
    const d = Coop._discover; Coop._discover = null;
    try { d(m); } catch (_) {}
  }
}

// ---------------------------------------------------------------- 房主（服务端）
function hostHandle(m) {
  const t = m.t;
  if (t === 'join') {
    if (Coop.players.length > COOP_MAX_CLIENTS) { emit('joinerr', { to: m.from, msg: '房间已满' }); return; }
    const ok = m.pw === Coop.password || (Coop.quickToken && m.pw === Coop.quickToken);
    if (!ok) { emit('joinerr', { to: m.from, msg: '密码错误' }); Coop.log('拒绝加入：密码错误'); return; }
    if (Coop.players.some((p) => p.cid === m.from)) { /* 重连：直接回 joinok */ }
    const id = Math.max(0, ...Coop.players.map((p) => p.id)) + 1;
    let pl = Coop.players.find((p) => p.cid === m.from);
    if (!pl) { pl = { id, name: String(m.name || ('设备' + id)).slice(0, 24), cid: m.from, ip: '本机', color: COOP_COLOR_NONE, confirmed: false }; Coop.players.push(pl); }
    Coop._lastSeen.set(m.from, Date.now());
    emit('joinok', { to: m.from, id: pl.id, chart: Coop.chartText, meta: Coop.metaJson, players: publicPlayers() });
    // 房主的音频/背景图也发给客户端：
    // 同浏览器 BroadcastChannel 结构化克隆 Blob 零拷贝；跨设备走 WebSocket 中继时改为分片 base64（sendMediaOverWs）
    if (Coop.media && (Coop.media.music || Coop.media.image)) {
      const bcPayload = { t: 'media', to: m.from, from: Coop.myCid, at: Date.now(), music: Coop.media.music || null, musicLabel: Coop.media.musicLabel || '', image: Coop.media.image || null, imageLabel: Coop.media.imageLabel || '' };
      emitBc(bcPayload);
      sendMediaOverWs(m.from, Coop.media);
    }
    emit('players', { p: publicPlayers() });
    notifyPlayers();
    Coop.log('客户端加入：' + pl.name + '（id=' + pl.id + '）');
    Coop.status('有设备加入：' + pl.name);
  } else if (t === 'ping') {
    if (m.from) Coop._lastSeen.set(m.from, Date.now());
  } else if (t === 'leave') {
    const p = Coop.players.find((x) => x.cid === m.from);
    if (p) { Coop.players = Coop.players.filter((x) => x !== p); emit('players', { p: publicPlayers() }); notifyPlayers(); Coop.log('设备离开：' + p.name); }
  } else if (t === 'discover') {
    emit('beacon', { to: m.from, room: true, name: Coop.hostName, pwDigits: Coop.password.length, quickToken: Coop.quickToken, players: Coop.players.length });
  } else if (t === 'chart') {
    const d = String(m.d || '');
    if (d.length > MAX_CHART_CHARS) { Coop.log('对端发来的谱面过大，已忽略'); return; }
    Coop.chartText = d;
    emit('chart', { d, src: m.from || '' });
    try { Coop.cb.onChart?.(d, true, m.from || ''); } catch (_) {}
  } else if (t === 'chat') {
    const d = String(m.d || '').slice(0, 512), n = String(m.n || '设备');
    Coop.chatLog.push({ n, d, at: Date.now(), mine: !!m.from && m.from === Coop.myCid });
    try { Coop.cb.onChat?.(n, d); } catch (_) {}
    emit('chat', { n, d });
  } else if (t === 'frame') {
    applyFrame(m.i | 0, m.c | 0);
  } else if (t === 'confirm') {
    const p = Coop.players.find((x) => x.id === (m.i | 0)); if (p) { p.confirmed = true; emit('players', { p: publicPlayers() }); notifyPlayers(); }
  } else if (t === 'ask') {
    Coop.pendingAsk = true; Coop.pendingDelay = +m.delay || Coop.gameDelaySec;
    for (const p of Coop.players) if (p.id !== 0) p.confirmed = false;
    emit('ask', { delay: Coop.pendingDelay });
    notifyPlayers();
  } else if (t === 'start') {
    Coop.gameOn = true; Coop.gamePaused = false;
    emit('start', { delay: +m.delay || Coop.gameDelaySec });
    try { Coop.cb.onStart?.(+m.delay || Coop.gameDelaySec); } catch (_) {}
  } else if (t === 'stop') {
    Coop.gameOn = false; Coop.gamePaused = false; emit('stop', {});
    try { Coop.cb.onStop?.(); } catch (_) {}
  } else if (t === 'pause') {
    Coop.gamePaused = true; emit('pause', {});
    try { Coop.cb.onPause?.(); } catch (_) {}
  } else if (t === 'resume') {
    Coop.gamePaused = false; emit('resume', {});
    try { Coop.cb.onResume?.(); } catch (_) {}
  } else if (t === 'kick') {
    const i = m.i | 0;
    if (i === 0) { emit('bye', { msg: '房主关闭了房间' }); closeAndNotify('房间已关闭'); return; }
    const p = Coop.players.find((x) => x.id === i); if (!p) return;
    Coop.players = Coop.players.filter((x) => x !== p);
    emit('bye', { to: p.cid, msg: '你已被踢出房间' });
    emit('players', { p: publicPlayers() }); notifyPlayers();
    Coop.log('踢出玩家：' + p.name);
  }
}
function applyFrame(i, c) {
  const p = Coop.players.find((x) => x.id === i); if (!p) return;
  // 蓝方（写谱）只能有一个：框新蓝方时把旧蓝方取消；绿方（打谱）可以很多个
  if (c === COOP_COLOR_BLUE) for (const o of Coop.players) if (o !== p && o.color === COOP_COLOR_BLUE) o.color = COOP_COLOR_NONE;
  p.color = p.color === c ? COOP_COLOR_NONE : c;
  p.confirmed = false;
  emit('players', { p: publicPlayers() });
  notifyPlayers();
}

// ---------------------------------------------------------------- 客户端
function clientHandle(m) {
  if (m.to && m.to !== Coop.myCid) return;
  const t = m.t;
  if (t === 'joinok') {
    Coop._hostSeen = Date.now();
    Coop.myId = m.id | 0;
    Coop.players = Array.isArray(m.players) ? m.players.map((p) => ({ ...p })) : [];
    Coop.chartText = String(m.chart || '');
    Coop.metaJson = String(m.meta || '');
    if (Coop._joinWait) { const w = Coop._joinWait; Coop._joinWait = null; clearTimeout(w.to); w.resolve(true); }
    notifyPlayers();
    try { Coop.cb.onChart?.(Coop.chartText, false, ''); } catch (_) {}
    Coop.log('已加入房间，id=' + Coop.myId);
    Coop.status('已加入房间');
  } else if (t === 'joinerr') {
    const msg = String(m.msg || '加入失败');
    if (Coop._joinWait) { const w = Coop._joinWait; Coop._joinWait = null; clearTimeout(w.to); w.resolve(false); }
    leave(false);
    try { Coop.cb.onJoinErr?.(msg); } catch (_) {}
  } else if (t === 'media') {
    Coop._hostSeen = Date.now();
    const okBlob = (b) => (b && typeof b === 'object' && typeof b.size === 'number') || b === null;
    if (!okBlob(m.music) || !okBlob(m.image)) return; // WS JSON 里 Blob 会变成 {}，这类丢弃，等分片传输的 mediachunk
    try { Coop.cb.onMedia?.({ music: m.music || null, musicLabel: m.musicLabel || '', image: m.image || null, imageLabel: m.imageLabel || '' }); } catch (_) {}
  } else if (t === 'players') {
    Coop._hostSeen = Date.now();
    Coop.players = Array.isArray(m.p) ? m.p.map((p) => ({ ...p })) : [];
    notifyPlayers();
  } else if (t === 'chart') {
    Coop._hostSeen = Date.now();
    Coop.chartText = String(m.d || '');
    try { Coop.cb.onChart?.(Coop.chartText, true, m.src || ''); } catch (_) {}
  } else if (t === 'chat') {
    Coop._hostSeen = Date.now();
    const d = String(m.d || '').slice(0, 512), n = String(m.n || '设备');
    Coop.chatLog.push({ n, d, at: Date.now(), mine: false });
    try { Coop.cb.onChat?.(n, d); } catch (_) {}
  } else if (t === 'ask') {
    Coop.pendingAsk = true; Coop.pendingDelay = +m.delay || Coop.gameDelaySec;
    try { Coop.cb.onAskStart?.(Coop.pendingDelay); } catch (_) {}
  } else if (t === 'start') {
    Coop._hostSeen = Date.now(); Coop.gameOn = true; Coop.gamePaused = false; Coop.pendingAsk = false;
    try { Coop.cb.onStart?.(+m.delay || Coop.gameDelaySec); } catch (_) {}
  } else if (t === 'stop') { Coop.gameOn = false; Coop.gamePaused = false; Coop.pendingAsk = false; try { Coop.cb.onStop?.(); } catch (_) {} }
  else if (t === 'pause') { Coop.gamePaused = true; try { Coop.cb.onPause?.(); } catch (_) {} }
  else if (t === 'resume') { Coop.gamePaused = false; try { Coop.cb.onResume?.(); } catch (_) {} }
  else if (t === 'bye') {
    const msg = String(m.msg || '房间已关闭');
    closeAndNotify(msg);
  } else if (t === 'ping') { Coop._hostSeen = Date.now(); }
}

// ---------------------------------------------------------------- 对外操作
/** 开房：返回房间密码；失败返回 '' */
export function hostRoom({ name = '', pwDigits = 4, chart = '', meta = '', relay = '' } = {}) {
  leave(false);
  openChannel();
  if (!Coop._ch && !relay) return '';
  Coop.role = COOP_ROLE_HOST; Coop.myCid = randCid(); Coop.myId = 0;
  Coop.password = genDigits(Math.max(2, Math.min(8, pwDigits | 0 || 4)));
  Coop.quickToken = randToken();
  Coop.hostName = String(name || devName()).slice(0, 24);
  Coop.players = [{ id: 0, name: Coop.hostName, cid: Coop.myCid, ip: '本机', color: COOP_COLOR_NONE, confirmed: false }];
  Coop.chartText = String(chart || ''); Coop.metaJson = String(meta || '');
  Coop.chatLog = []; Coop.logs = []; Coop.gameOn = false; Coop.gamePaused = false; Coop.pendingAsk = false;
  Coop._lastSeen.set(Coop.myCid, Date.now());
  if (relay) openRelay(relay);
  startTimers();
  notifyPlayers();
  Coop.log('已开房，密码 ' + Coop.password.length + ' 位');
  Coop.status('房间已开');
  return Coop.password;
}

/** 加入房间：pw 可以是房间密码；relay 可选 WebSocket 中继（跨设备） */
export async function joinRoom({ pw = '', name = '', relay = '' } = {}) {
  leave(false);
  openChannel();
  if (!Coop._ch && !relay) return { ok: false, msg: '浏览器不支持联机通道' };
  Coop.role = COOP_ROLE_CLIENT; Coop.myCid = randCid(); Coop.myId = -1;
  Coop.players = []; Coop.chartText = ''; Coop.chatLog = [];
  if (relay) openRelay(relay);
  const done = new Promise((resolve) => {
    const to = setTimeout(() => { if (Coop._joinWait) { Coop._joinWait = null; resolve(false); if (Coop.role === COOP_ROLE_CLIENT) leave(false); try { Coop.cb.onJoinErr?.('未找到房间或密码错误（房主需要先在同一浏览器里开房）'); } catch (_) {} } }, 4000);
    Coop._joinWait = { resolve, to };
  });
  startTimers();
  emit('join', { pw: String(pw || ''), name: String(name || devName()).slice(0, 24) });
  Coop.log('正在加入房间…');
  const ok = await done;
  if (!ok) return { ok: false, msg: '未找到房间或密码错误' };
  return { ok: true, id: Coop.myId, players: Coop.players };
}

/** 找房间（局域网快速发现）：返回 { name, pwDigits, quickToken, players } 或 null */
export function discoverRoom(timeoutMs = 2000, relay = '') {
  openChannel(); if (relay) openRelay(relay);
  Coop.myCid = Coop.myCid || randCid();
  return new Promise((resolve) => {
    let done = false;
    const to = setTimeout(() => { if (!done) { done = true; Coop._discover = null; resolve(null); } }, timeoutMs);
    Coop._discover = (m) => { if (done) return; done = true; clearTimeout(to); Coop._discover = null; resolve({ name: m.name || '', pwDigits: m.pwDigits | 0, quickToken: m.quickToken || '', players: m.players | 0 }); };
    emit('discover', {});
  });
}

/** 快速加入：先找房间，再用一次性令牌直接进房 */
export async function quickJoin({ name = '', relay = '' } = {}) {
  const found = await discoverRoom(2000, relay);
  if (!found) return { ok: false, msg: '附近没有找到房间' };
  return await joinRoom({ pw: found.quickToken, name, relay });
}

/** 房主设置要共享给客户端的音频/背景图（Blob；同浏览器直接结构化克隆） */
export function setRoomMedia(media) {
  Coop.media = media ? { music: media.music || null, musicLabel: media.musicLabel || '', image: media.image || null, imageLabel: media.imageLabel || '' } : null;
}

export function leave(notify = true) {
  const wasRole = Coop.role;
  stopTimers();
  if (wasRole && notify) {
    if (wasRole === COOP_ROLE_CLIENT) emit('leave', {});
    else if (wasRole === COOP_ROLE_HOST) emit('bye', { msg: '房主关闭了房间' });
  }
  Coop.role = COOP_ROLE_NONE; Coop.myId = 0; Coop.players = []; Coop.chartText = ''; Coop.metaJson = ''; Coop.media = null;
  Coop.gameOn = false; Coop.gamePaused = false; Coop.pendingAsk = false; Coop._hostSeen = 0; Coop._lastSeen.clear();
  Coop._joinWait = null; Coop._discover = null; Coop._mediaRx = null;
  closeChannel();
  notifyPlayers();
}

export function sendChart(text) {
  if (!Coop.isInRoom()) return;
  const d = String(text || ''); if (d.length > MAX_CHART_CHARS) return;
  Coop.chartText = d;
  emit('chart', { d, src: Coop.myCid });
}
/** 防抖 150ms 同步草稿文本（对齐 Android：整份草稿同步，最后写入者胜） */
export function scheduleChart(getText) {
  if (!Coop.isInRoom() || typeof getText !== 'function') return;
  if (Coop._chartTimer) clearTimeout(Coop._chartTimer);
  Coop._chartTimer = setTimeout(() => {
    Coop._chartTimer = null;
    try { const t = getText(); if (typeof t === 'string' && t && t !== Coop.chartText) sendChart(t); } catch (_) {}
  }, 150);
}
export function sendChat(text) {
  const d = String(text || '').trim().slice(0, 512); if (!d || !Coop.isInRoom()) return;
  const n = Coop.hostName && Coop.role === COOP_ROLE_HOST ? Coop.hostName : (Coop.me()?.name || devName());
  Coop.chatLog.push({ n, d, at: Date.now(), mine: true });
  emit('chat', { n, d });
  try { Coop.cb.onChat?.(n, d); } catch (_) {}
}
export function setFrame(id, color) {
  if (!Coop.isInRoom()) return;
  if (Coop.role === COOP_ROLE_HOST) applyFrame(id | 0, color | 0);
  else emit('frame', { i: id | 0, c: color | 0 });
}
export function confirmPlayer(id = Coop.myId) {
  if (!Coop.isInRoom()) return;
  if (Coop.role === COOP_ROLE_HOST) { const p = Coop.players.find((x) => x.id === (id | 0)); if (p) { p.confirmed = true; emit('players', { p: publicPlayers() }); notifyPlayers(); } }
  else emit('confirm', { i: id | 0 });
}
export function askStart(delay = Coop.gameDelaySec) {
  if (Coop.role !== COOP_ROLE_HOST) return;
  Coop.pendingAsk = true; Coop.pendingDelay = +delay || Coop.gameDelaySec;
  for (const p of Coop.players) if (p.id !== 0) p.confirmed = false;
  emit('ask', { delay: Coop.pendingDelay });
  notifyPlayers();
  Coop.log('已发出开始请求（等待打方确认）');
  // 房间里只有房主自己 → 直接开始
  if (Coop.players.filter((p) => p.id !== 0).length === 0) { Coop.pendingAsk = false; startGame(Coop.pendingDelay); }
}
/** 蓝方（可能是房主也可能是客户端）请求开始：房主走 askStart，客户端发 ask 给房主转发 */
export function requestStart(delay = Coop.gameDelaySec) {
  if (!Coop.isInRoom()) return;
  if (Coop.role === COOP_ROLE_HOST) { askStart(delay); return; }
  Coop.pendingAsk = true; Coop.pendingDelay = +delay || Coop.gameDelaySec;
  emit('ask', { delay: Coop.pendingDelay });
}
export function startGame(delay = Coop.gameDelaySec) {
  if (Coop.role !== COOP_ROLE_HOST) return;
  Coop.gameOn = true; Coop.gamePaused = false; Coop.pendingAsk = false;
  emit('start', { delay: +delay || Coop.gameDelaySec });
  try { Coop.cb.onStart?.(+delay || Coop.gameDelaySec); } catch (_) {}
}
export function stopGame() {
  if (!Coop.isInRoom()) return;
  Coop.gameOn = false; Coop.gamePaused = false; emit('stop', {});
  try { Coop.cb.onStop?.(); } catch (_) {}
}
export function pauseGame() {
  if (!Coop.isInRoom()) return;
  Coop.gamePaused = true; emit('pause', {});
  try { Coop.cb.onPause?.(); } catch (_) {}
}
export function resumeGame() {
  if (!Coop.isInRoom()) return;
  Coop.gamePaused = false; emit('resume', {});
  try { Coop.cb.onResume?.(); } catch (_) {}
}
export function kickPlayer(id) {
  if (!Coop.isInRoom()) return;
  if (Coop.role === COOP_ROLE_HOST) hostHandle({ t: 'kick', i: id | 0 });
  else emit('kick', { i: id | 0 });
}
