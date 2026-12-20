// FRPHI 网页端 — 流式 ZIP 读取器（对齐 Android ZipReader.kt）
//
// 只读中央目录，按需解压单个条目（DecompressionStream('deflate-raw')），
// 不再像 JSZip.loadAsync 那样一次把所有条目都解压出来：
//  - 大谱面（几千音符 + 几十 MB 音频）不再整包展开占内存；
//  - 每个条目解压前都可检查取消 / 上报进度，导入过程可取消。
// 浏览器不支持 DecompressionStream 时由调用方回退 JSZip。
const SIG_EOCD = 0x06054b50, SIG_CEN = 0x02014b50, SIG_LOC = 0x04034b50;
const SIG_ZIP64_EOCD = 0x06064b50, SIG_ZIP64_LOC = 0x07064b50;
const UTF8 = new TextDecoder('utf-8');
function u64(dv, off) { return dv.getUint32(off, true) + dv.getUint32(off + 4, true) * 4294967296; }

export function zipStreamSupported() {
  return typeof DecompressionStream === 'function' && typeof Response === 'function';
}

export class ZipStream {
  /** @param {ArrayBuffer} buf */
  constructor(buf) {
    this.buf = buf;
    this.entries = new Map(); // name -> { name, method, crc, compSize, uncompSize, dataStart }
    this._parse();
  }

  static async open(blobOrBuffer) {
    const buf = blobOrBuffer instanceof ArrayBuffer ? blobOrBuffer : await blobOrBuffer.arrayBuffer();
    return new ZipStream(buf);
  }

  _parse() {
    const dv = new DataView(this.buf);
    const len = this.buf.byteLength;
    // 1. 从尾部找 EOCD（注释最长 65535）
    let eocd = -1;
    const min = Math.max(0, len - 22 - 0xffff);
    for (let i = len - 22; i >= min; i--) {
      if (dv.getUint32(i, true) === SIG_EOCD) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('不是有效的 zip：找不到中央目录');
    let total = dv.getUint16(eocd + 10, true);
    let cdSize = dv.getUint32(eocd + 12, true);
    let cdOff = dv.getUint32(eocd + 16, true);
    // ZIP64（全 1 占位符）：读 ZIP64 EOCD Locator → ZIP64 EOCD Record（对齐 Android ZipReader 的 ZIP64 处理）
    const need64 = total === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff;
    if (need64) {
      const loc = eocd - 20;
      if (loc < 0 || dv.getUint32(loc, true) !== SIG_ZIP64_LOC) throw new Error('ZIP64 缺少 EOCD Locator');
      const rec = u64(dv, loc + 8);
      if (rec < 0 || rec + 56 > len || dv.getUint32(rec, true) !== SIG_ZIP64_EOCD) throw new Error('ZIP64 EOCD 无效');
      total = u64(dv, rec + 32);
      cdSize = u64(dv, rec + 40);
      cdOff = u64(dv, rec + 48);
    }
    if (!Number.isFinite(cdSize) || !Number.isFinite(cdOff) || cdOff + cdSize > len) throw new Error('zip 中央目录越界');
    // 2. 遍历中央目录
    let p = cdOff;
    for (let i = 0; i < total; i++) {
      if (p + 46 > len || dv.getUint32(p, true) !== SIG_CEN) break;
      const flag = dv.getUint16(p + 8, true);
      const method = dv.getUint16(p + 10, true);
      const crc = dv.getUint32(p + 16, true);
      let compSize = dv.getUint32(p + 20, true);
      let uncompSize = dv.getUint32(p + 24, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const cmtLen = dv.getUint16(p + 32, true);
      const diskStart = dv.getUint16(p + 34, true);
      let locOff = dv.getUint32(p + 42, true);
      // ZIP64 扩展字段（0x0001）：按顺序只写仍然为占位符的字段（8 字节各一个）
      if (uncompSize === 0xffffffff || compSize === 0xffffffff || locOff === 0xffffffff || diskStart === 0xffff) {
        let ep = p + 46 + nameLen; const ee = ep + extraLen;
        while (ep + 4 <= ee) {
          const hid = dv.getUint16(ep, true), hsz = dv.getUint16(ep + 2, true);
          if (hid === 0x0001) {
            let q = ep + 4;
            if (uncompSize === 0xffffffff && q + 8 <= ep + 4 + hsz) { uncompSize = u64(dv, q); q += 8; }
            if (compSize === 0xffffffff && q + 8 <= ep + 4 + hsz) { compSize = u64(dv, q); q += 8; }
            if (locOff === 0xffffffff && q + 8 <= ep + 4 + hsz) { locOff = u64(dv, q); q += 8; }
            break;
          }
          ep += 4 + hsz;
        }
      }
      const nameBytes = new Uint8Array(this.buf, p + 46, nameLen);
      let name = UTF8.decode(nameBytes);
      // 目录条目（以 / 结尾）与非法名字跳过
      p += 46 + nameLen + extraLen + cmtLen;
      if (!name || name.endsWith('/')) continue;
      if (locOff + 30 > len || dv.getUint32(locOff, true) !== SIG_LOC) continue;
      const lNameLen = dv.getUint16(locOff + 26, true);
      const lExtraLen = dv.getUint16(locOff + 28, true);
      const dataStart = locOff + 30 + lNameLen + lExtraLen;
      if (dataStart + compSize > len) continue;
      this.entries.set(name, { name, flag, method, crc, compSize, uncompSize, dataStart });
    }
    if (!this.entries.size) throw new Error('zip 内没有可读条目');
  }

  names() { return Array.from(this.entries.keys()); }
  has(name) { return this.entries.has(name); }
  info(name) { return this.entries.get(name) || null; }

  /** 取原始条目字节（不校验 CRC；JSZip 校验也只在需要时）。返回 Uint8Array */
  async bytes(name) {
    const e = this.entries.get(name);
    if (!e) throw new Error('zip 内没有条目：' + name);
    const raw = new Uint8Array(this.buf, e.dataStart, e.compSize);
    if (e.method === 0) return raw;
    if (e.method !== 8) throw new Error('不支持的 zip 压缩方式：' + e.method);
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const out = await new Response(stream).arrayBuffer();
    return new Uint8Array(out);
  }

  async text(name) { return UTF8.decode(await this.bytes(name)); }

  async blob(name, type = '') {
    return new Blob([await this.bytes(name)], { type });
  }
}

// ---- 小型 CRC32（测试 / 校验用） ----
let CRC_TABLE = null;
export function crc32(u8) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[i] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
