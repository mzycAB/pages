// FRPHI 网页端 — 键盘焦点导航（对齐 Android KeyboardFocusOverlay.kt / KbNavUtil.kt）
//
// 白色直角虚线框 + 方向键按几何最近移动 + Enter 点击 + "/" 长按 + ","/"." 左右滑。
// 覆盖在页面最上层、不拦截触摸（pointer-events:none），每帧跟随目标位置（滚动/动画也能跟住）。
const SEL = 'button, .p-row, .drawer-item, .tab-chip, [data-kb-item]';

function visible(el) {
  if (!el || el.disabled) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false;
  if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
  // 被别的层盖住（如 modal 打开时后面的按钮）
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  if (top && !el.contains(top) && !top.contains(el)) return false;
  return true;
}

export function collectFocusItems(root) {
  if (!root) return [];
  const list = Array.from(root.querySelectorAll(SEL)).filter(visible);
  // 子项被父项包含时去掉子项（父子只框外层）
  return list.filter((el) => !list.some((p) => p !== el && p.contains(el)));
}

/** 方向：-1 上 / 1 下 / -2 左 / 2 右；返回新下标（到边界停在原地，不跳回另一端） */
export function nearestIndex(rects, cur, dir) {
  if (!rects.length) return -1;
  if (cur < 0 || cur >= rects.length) return dir > 0 ? 0 : rects.length - 1;
  const a = rects[cur];
  const cx = a.left + a.width / 2, cy = a.top + a.height / 2;
  let best = cur, bestScore = Infinity;
  for (let i = 0; i < rects.length; i++) {
    if (i === cur) continue;
    const b = rects[i];
    const dx = b.left + b.width / 2 - cx, dy = b.top + b.height / 2 - cy;
    const ok = dir === -2 ? dx < -4 : dir === 2 ? dx > 4 : dir === -1 ? dy < -4 : dy > 4;
    if (!ok) continue;
    const score = Math.abs(dir) === 2 ? Math.abs(dx) + Math.abs(dy) * 3 : Math.abs(dy) + Math.abs(dx) * 3;
    if (score < bestScore) { bestScore = score; best = i; }
  }
  return best;
}

/** 元素贴到可滚动祖先的上/下边缘时把它滚进可视区 */
export function ensureVisible(el) {
  let p = el.parentElement;
  while (p && p !== document.body) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1) {
      const er = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
      const pad = 10;
      if (er.bottom > pr.bottom - pad) p.scrollTop += er.bottom - pr.bottom + pad;
      else if (er.top < pr.top + pad) p.scrollTop -= pr.top - er.top + pad;
      return;
    }
    p = p.parentElement;
  }
}

export class FocusNav {
  constructor() { this.el = null; this.root = null; this.kind = ''; this.items = []; this.index = -1; this._raf = 0; }

  _box() {
    if (this.el) return this.el;
    const d = document.createElement('div');
    d.id = 'kbFocusBox';
    d.className = 'kb-focus-box hidden';
    document.body.appendChild(d);
    this.el = d;
    return d;
  }

  clear() {
    this.root = null; this.kind = ''; this.items = []; this.index = -1;
    if (this.el) this.el.classList.add('hidden');
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
  }

  /** 切换作用域（优先级变化 / 面板重绘）；同一作用域内只是刷新条目 */
  setScope(root, kind = '') {
    if (this.root === root && this.kind === kind) { this.refresh(); return false; }
    this.root = root; this.kind = kind; this.index = -1;
    this.refresh();
    return true;
  }

  refresh() {
    if (!this.root) { this.items = []; this.index = -1; if (this.el) this.el.classList.add('hidden'); return; }
    this.items = collectFocusItems(this.root);
    if (this.index >= this.items.length) this.index = this.items.length - 1;
    this._paint();
  }

  current() { return this.index >= 0 ? this.items[this.index] || null : null; }

  move(dir) {
    if (!this.root) return -1;
    if (!this.items.length) this.refresh();
    if (!this.items.length) return -1;
    const rects = this.items.map((e) => e.getBoundingClientRect());
    this.index = nearestIndex(rects, this.index, dir);
    const el = this.items[this.index];
    if (el) ensureVisible(el);
    this._paint();
    return this.index;
  }

  _paint() {
    const box = this._box();
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    const el = this.current();
    if (!el || !document.body.contains(el)) { box.classList.add('hidden'); return; }
    const step = () => {
      const cur = this.current();
      if (!cur || !document.body.contains(cur)) { box.classList.add('hidden'); this._raf = 0; return; }
      const r = cur.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) { box.classList.add('hidden'); }
      else {
        box.classList.remove('hidden');
        box.style.left = Math.round(r.left) + 'px'; box.style.top = Math.round(r.top) + 'px';
        box.style.width = Math.round(r.width) + 'px'; box.style.height = Math.round(r.height) + 'px';
      }
      this._raf = requestAnimationFrame(step);
    };
    step();
  }

  /** 对当前焦点项执行动作：'click' | 'long' | 'swipeLeft' | 'swipeLeft2' | 'swipeRight' | 'swipeRight2' */
  act(kind = 'click') {
    if (this.index < 0) { this.move(1); return false; }
    const el = this.current(); if (!el) return false;
    const tag = el.tagName;
    const native = tag === 'BUTTON' || tag === 'INPUT' || tag === 'A';
    if (kind === 'click') {
      if (el.dataset && el.dataset.kbAct) {
        // 自定义动作（如 AI 消息等特殊项）
        el.dispatchEvent(new CustomEvent('kb-act', { bubbles: true }));
      } else if (native) el.click();
      else simulatePointerClick(el);
      return true;
    }
    if (kind === 'long') {
      if (typeof el._kbLong === 'function') { el._kbLong(); return true; }
      return false;
    }
    if (kind.startsWith('swipe')) {
      const left = kind === 'swipeLeft' || kind === 'swipeLeft2';
      const second = kind === 'swipeLeft2' || kind === 'swipeRight2';
      if (typeof el._kbSwipe === 'function') { el._kbSwipe(left ? 'left' : 'right', second); return true; }
      return false;
    }
    return false;
  }
}

/** 用模拟触摸点击不支持 .click() 的自定义行（指针手势绑定） */
export function simulatePointerClick(el) {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const base = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, pointerId: 991, pointerType: 'mouse', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...base, buttons: 1 }));
  window.dispatchEvent(new PointerEvent('pointerup', { ...base, buttons: 0 }));
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
}
