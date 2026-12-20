// FRPHI 网页端 — 低延迟音频引擎（Web Audio）
// 设计要点：
//  1. 音乐播放走 AudioBufferSourceNode（解码后的内存缓冲），没有 <audio> 元素的 seek/缓冲抖动；
//  2. 画面时钟取 AudioContext.getOutputTimestamp() 反推“耳朵此刻听到的位置”，
//     而不是简单用 performance.now()，从根上消除输出缓冲延迟造成的音画不同步；
//  3. Autoplay 打击音效提前排进 AudioContext 时间线（样本级精确），不靠 rAF 到点才 play()；
//  4. 手动打歌/录制按键即时出声（source.start() 即刻调度），并记录事件时间戳以补偿主线程排队。
import { clamp } from './util.js';

const SFX_FILES = {
  click: 'assets/sounds/click.ogg',
  drag: 'assets/sounds/drag.ogg',
  flick: 'assets/sounds/flick.ogg',
  cali: 'assets/sounds/cali.ogg',
  cali_hit: 'assets/sounds/cali_hit.ogg',
};
export const SFX_OF_TYPE = { 1: 'click', 2: 'click', 3: 'flick', 4: 'drag' };

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.buffer = null;
    this.source = null;
    this.playing = false;
    this.rate = 1;
    this.offsetMs = 0;       // 锚点：source 开始播放时的音乐位置
    this.anchorCtx = 0;      // 对应的 AudioContext 时间
    this.anchorPerf = 0;     // 无音频缓冲（纯虚拟时钟）时的 performance 锚点
    this.durationMs = 0;
    this.sfxBuffers = {};
    this._sfxRaw = null;
    this._sfxLoading = null;
    this.volume = 1;
    this.master = null;
    this.customSfx = null;
    this._builtinSfx = null;
    this._duckTimer = null;
  }

  /** 必须在用户手势里调用（首次点击时解锁 AudioContext） */
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (_) { this.ctx = new AC(); }
    }
    if (this.ctx && !this.master) {
      try { this.master = this.ctx.createGain(); this.master.gain.value = 1; this.master.connect(this.ctx.destination); } catch (_) { this.master = null; }
    }
    if (this.ctx.state === 'suspended') { this.ctx.resume().catch(() => {}); }
    if (!this._sfxRaw && !this._sfxLoading) this._loadSfx();
    return this.ctx;
  }

  async _loadSfx() {
    this._sfxLoading = (async () => {
      const raw = {};
      // 优先使用内嵌 base64（js/sfx-data.js）：file:// 双击打开时 fetch 本地文件会被浏览器 CORS 拦截
      const emb = (typeof window !== 'undefined' && window.__FRPHI_SFX_B64__) || null;
      if (emb) {
        for (const [k, b64] of Object.entries(emb)) {
          try {
            const bin = atob(b64); const u8 = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
            raw[k] = u8.buffer;
          } catch (_) {}
        }
      }
      // 没内嵌（或缺失）时再走 fetch
      await Promise.all(Object.entries(SFX_FILES).map(async ([k, url]) => {
        if (raw[k]) return;
        try {
          const r = await fetch(url);
          if (r.ok) raw[k] = await r.arrayBuffer();
        } catch (_) {}
      }));
      this._sfxRaw = raw;
      await this._decodeSfx();
    })();
    return this._sfxLoading;
  }
  async _decodeSfx() {
    if (!this.ctx || !this._sfxRaw) return;
    if (!this._builtinSfx) {
      this._builtinSfx = {};
      for (const [k, buf] of Object.entries(this._sfxRaw)) {
        try {
          const copy = buf.slice(0);
          this._builtinSfx[k] = await new Promise((res, rej) => {
            const p = this.ctx.decodeAudioData(copy, res, rej);
            if (p && p.catch) p.catch(rej);
          });
        } catch (_) {}
      }
    }
    this.sfxBuffers = { ...this._builtinSfx };
    if (this.customSfx) {
      for (const [k, blob] of Object.entries(this.customSfx)) {
        try {
          if (!blob) continue;
          const ab = await blob.arrayBuffer();
          this.sfxBuffers[k] = await new Promise((res, rej) => {
            const p = this.ctx.decodeAudioData(ab.slice(0), res, rej);
            if (p && p.catch) p.catch(rej);
          });
        } catch (_) {}
      }
    }
  }
  /** 资源包自定义打击音效（sounds = { click: Blob, drag: Blob, flick: Blob }；null 恢复内置） */
  setCustomSfx(sounds) {
    this.customSfx = sounds || null;
    if (this.ctx) this._decodeSfx().catch(() => {});
  }

  /** 解码并载入音乐（ArrayBuffer / Blob）；返回时长 ms */
  async loadAudio(data) {
    this.ensure();
    const arr = data instanceof ArrayBuffer ? data.slice(0) : await data.arrayBuffer();
    this.stopSource();
    this.playing = false;
    this.offsetMs = 0; this.durationMs = 0; this.buffer = null;
    if (!this.ctx) { this.durationMs = 0; return 0; }
    const decoded = await new Promise((res, rej) => {
      let settled = false;
      const ok = (b) => { if (!settled) { settled = true; res(b); } };
      const bad = (e) => { if (!settled) { settled = true; rej(e); } };
      try {
        const p = this.ctx.decodeAudioData(arr, ok, bad);
        if (p && p.then) p.then(ok, bad);
      } catch (e) { bad(e); }
    }).catch(() => null);
    if (!decoded) { this.buffer = null; this.durationMs = 0; return 0; }
    this.buffer = decoded;
    this.durationMs = decoded.duration * 1000;
    return this.durationMs;
  }

  setBufferFromDecoded(decoded) {
    this.stopSource(); this.playing = false; this.offsetMs = 0;
    this.buffer = decoded; this.durationMs = decoded ? decoded.duration * 1000 : 0;
  }

  _startSource(offsetMs) {
    if (!this.buffer || !this.ctx) return;
    this.stopSource();
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = this.rate;
    src.connect(this.master || this.ctx.destination);
    const startAt = Math.max(this.offsetMs, 0) / 1000;
    const when = this.ctx.currentTime + 0.03;
    this.anchorCtx = when;
    try { src.start(when, Math.min(startAt, Math.max(0, this.buffer.duration - 0.0001))); } catch (_) { return; }
    src.onended = () => { if (this.source === src && this.playing) { /* 自然播完由 currentMs 判断 */ } };
    this.source = src;
  }
  stopSource() {
    if (this.source) {
      try { this.source.onended = null; this.source.stop(); } catch (_) {}
      try { this.source.disconnect(); } catch (_) {}
      this.source = null;
    }
  }

  play() {
    if (this.playing) return;
    this.ensure();
    if (this.durationMs > 0 && this.offsetMs >= this.durationMs - 5) this.offsetMs = 0;
    this.playing = true;
    if (this.buffer && this.ctx) {
      this._startSource(this.offsetMs);
      this.anchorPerf = performance.now();
    } else {
      this.anchorPerf = performance.now();
      this.anchorCtx = 0;
    }
  }
  pause() {
    if (!this.playing) return;
    const pos = this.currentMs();
    this.playing = false;
    this.stopSource();
    this.offsetMs = clamp(pos, 0, this.durationMs > 0 ? this.durationMs : pos);
  }
  seek(ms) {
    const dur = this.durationMs;
    const pos = clamp(ms, 0, dur > 0 ? Math.max(0, dur - 1) : Math.max(0, ms));
    if (this.playing && this.buffer && this.ctx) {
      this.offsetMs = pos;
      this._startSource(pos);
    } else {
      this.offsetMs = pos;
      if (this.playing) this.anchorPerf = performance.now();
    }
  }
  setRate(r) {
    r = clamp(Number(r) || 1, 0.01, 100);
    if (r === this.rate) return;
    if (this.playing) {
      const pos = this.currentMs();
      this.rate = r;
      this.offsetMs = clamp(pos, 0, this.durationMs > 0 ? this.durationMs : pos);
      if (this.buffer && this.ctx) this._startSource(this.offsetMs);
      else this.anchorPerf = performance.now();
    } else this.rate = r;
  }

  /** 当前“耳朵听到”的音乐位置（ms）。perf 可传事件时间戳以补偿排队延迟 */
  currentMs(perf = performance.now()) {
    let pos;
    if (!this.playing) return this.offsetMs;
    if (this.buffer && this.ctx) {
      let ct = this.ctx.currentTime;
      let usedTs = false;
      try {
        const ts = this.ctx.getOutputTimestamp ? this.ctx.getOutputTimestamp() : null;
        if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
          const est = ts.contextTime + (perf - ts.performanceTime) / 1000;
          if (Math.abs(est - ct) < 0.3) { ct = est; usedTs = true; }
        }
      } catch (_) {}
      if (!usedTs) {
        // 回退：减去引擎报告的输出延迟（baseLatency 是渲染启动延迟，outputLatency 是到扬声器的缓冲）
        try {
          const lat = Number(this.ctx.outputLatency) || 0;
          if (lat > 0 && lat < 0.25) ct -= lat;
        } catch (_) {}
      }
      pos = this.offsetMs + (ct - this.anchorCtx) * 1000 * this.rate;
      if (pos < this.offsetMs) pos = this.offsetMs;
    } else {
      pos = this.offsetMs + (perf - this.anchorPerf) * this.rate;
    }
    if (this.durationMs > 0) pos = clamp(pos, 0, this.durationMs);
    return pos;
  }
  isPlaying() { return this.playing; }
  isEnded(perf = performance.now()) {
    return this.playing && this.durationMs > 0 && this.currentMs(perf) >= this.durationMs - 1;
  }

  /** 把音乐时间换算成 AudioContext 时间（用于精确预排打击音效）。不在播放或没有缓冲返回 null */
  ctxTimeForMs(ms) {
    if (!this.buffer || !this.ctx || !this.playing) return null;
    const t = this.anchorCtx + (ms - this.offsetMs) / 1000 / this.rate;
    if (Math.abs(t - this.ctx.currentTime) > 5) return null;
    return t;
  }

  playSfx(name, whenCtx = null, gain = 0.85) {
    const ctx = this.ctx; if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const buf = this.sfxBuffers[name];
    if (!buf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain(); g.gain.value = gain;
      src.connect(g); g.connect(ctx.destination);
      if (whenCtx !== null && whenCtx !== undefined && whenCtx > ctx.currentTime + 0.003) src.start(whenCtx);
      else src.start();
    } catch (_) {}
  }
  playHit(type, whenCtx = null) {
    this.playSfx(SFX_OF_TYPE[type] || 'click', whenCtx);
  }
  /** 噪域断触：音乐短暂压低到 35% 再恢复 */
  duck(ms = 300) {
    if (!this.master || !this.ctx) return;
    try {
      const g = this.master.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.35, t + 0.02);
      g.setValueAtTime(0.35, t + ms / 1000); g.linearRampToValueAtTime(1, t + ms / 1000 + 0.12);
    } catch (_) {}
  }
  /** 噪域断触干扰音（电流「嗡」一声） */
  playJam() {
    const ctx = this.ctx; if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(220, t); osc.frequency.exponentialRampToValueAtTime(55, t + 0.22);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      osc.connect(g); g.connect(ctx.destination); osc.start(t); osc.stop(t + 0.28);
      // 白噪声沙沙声
      const len = Math.floor(ctx.sampleRate * 0.18), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource(); src.buffer = buf; const ng = ctx.createGain(); ng.gain.value = 0.09;
      src.connect(ng); ng.connect(ctx.destination); src.start(t);
    } catch (_) {}
  }
}
