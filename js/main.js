/* ============================================================
   mzycBetterMTR 官网交互脚本
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 0. 镜像站去索引 ---------- */
  /* GitHub Pages 项目页的 robots.txt 不在域名根目录（mzycab.github.io/robots.txt 不是本站的），
     按规范爬虫不读，那边没法靠 robots.txt 控制；改为非主站域名一律动态注入 noindex，
     搜索结果里只保留主站 mzyc.pages.dev。主站与本地调试不受影响。 */
  var isMainSite = window.location.hostname === 'mzyc.pages.dev';
  var isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (!isMainSite && !isLocal) {
    var noindex = document.createElement('meta');
    noindex.name = 'robots';
    noindex.content = 'noindex';
    document.head.appendChild(noindex);
  }

  /* ---------- 1. 顶栏状态 + 回到顶部 ---------- */
  var header = document.getElementById('siteHeader');
  var toTop = document.getElementById('toTop');

  function onScroll() {
    var y = window.scrollY || document.documentElement.scrollTop;
    if (header) header.classList.toggle('scrolled', y > 8);
    if (toTop) toTop.classList.toggle('show', y > 480);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- 2. 示例命令行：静态显示，不做打字机 ---------- */
  var typeText = document.getElementById('typeText');
  if (typeText) typeText.textContent = 'MBM help            // 打开预设选择界面';

  /* ---------- 3. 功能分类标签 ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('#featureTabs .tab'));
  var fcards = Array.prototype.slice.call(document.querySelectorAll('#featureGrid .fcard'));
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      var cat = tab.getAttribute('data-cat');
      fcards.forEach(function (card) {
        var show = (cat === 'all') || (card.getAttribute('data-cat') === cat);
        card.style.display = show ? '' : 'none';
      });
    });
  });

  /* ---------- 4. 指令搜索 ---------- */
  var searchInput = document.getElementById('cmdSearch');
  var groups = Array.prototype.slice.call(document.querySelectorAll('#cmdRoot .cmd-group'));
  var noResult = document.getElementById('noResult');
  var countEl = document.getElementById('cmdCount');

  function allCards() {
    return Array.prototype.slice.call(document.querySelectorAll('#cmdRoot .cmd'));
  }
  var total = allCards().length;
  if (countEl) countEl.textContent = '共 ' + total + ' 条用法';

  function filterCommands() {
    if (!searchInput) return;
    var q = searchInput.value.trim().toLowerCase();
    var visible = 0;

    groups.forEach(function (group) {
      var cards = Array.prototype.slice.call(group.querySelectorAll('.cmd'));
      var groupHit = 0;
      cards.forEach(function (card) {
        var hay = (card.textContent + ' ' + (card.getAttribute('data-kw') || '')).toLowerCase();
        var hit = !q || hay.indexOf(q) !== -1;
        card.classList.toggle('hidden', !hit);
        if (hit) groupHit++;
      });
      group.classList.toggle('hidden', groupHit === 0);
      visible += groupHit;
    });

    if (noResult) noResult.style.display = visible === 0 ? 'block' : 'none';
    if (countEl) {
      countEl.textContent = q
        ? '匹配 ' + visible + ' / ' + total + ' 条'
        : '共 ' + total + ' 条用法';
    }
  }
  if (searchInput) {
    searchInput.addEventListener('input', filterCommands);
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { searchInput.value = ''; filterCommands(); }
    });
  }

  /* ---------- 5. 复制指令 ---------- */
  var COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  var DONE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>';

  function copyText(text, btn) {
    function done() {
      if (!btn) return;
      btn.classList.add('done');
      btn.innerHTML = DONE_ICON;
      setTimeout(function () {
        btn.classList.remove('done');
        btn.innerHTML = COPY_ICON;
      }, 1300);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(text, done); });
    } else {
      fallback(text, done);
    }
  }
  function fallback(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    } catch (e) { /* 忽略 */ }
  }

  Array.prototype.slice.call(document.querySelectorAll('.copy-btn')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var card = btn.closest('.cmd');
      var use = card ? card.querySelector('.cmd-use') : null;
      var text = (use && use.getAttribute('data-copy')) || (use ? use.textContent : '');
      copyText(text.trim(), btn);
    });
  });

  /* ---------- 6. 导航高亮 ---------- */
  // 只处理同页锚点（子页面的导航指向 index.html#xxx，跨页不做高亮）
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('#mainNav a')).filter(function (a) {
    return (a.getAttribute('href') || '').charAt(0) === '#';
  });
  var sections = navLinks.map(function (a) {
    return document.querySelector(a.getAttribute('href'));
  }).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    var ioNav = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          var id = '#' + e.target.id;
          navLinks.forEach(function (a) {
            a.classList.toggle('active', a.getAttribute('href') === id);
          });
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { ioNav.observe(s); });
  }

  /* ---------- 7. 搜索关键词补充（中英别名） ---------- */
  var kwMap = {
    '/zhaji': '闸机 闸门 ticket barrier 进出站',
    '/zhajiloud': '闸机 音量 闸门 loud',
    '/lifthelp': '直梯 电梯 elevator lift 提示音 开关门',
    '/lifthelploud': '直梯 电梯 音量',
    '/lifthelpround': '直梯 电梯 范围',
    '/pbmmusic': '屏蔽门 站台门 幕门 psd apg 开门 关门',
    '/pbmloud': '屏蔽门 音量',
    '/pbmmusicloud': '屏蔽门 音量',
    '/pbmround': '屏蔽门 范围',
    '/pbmmusicround': '屏蔽门 范围',
    '/pbmclosewait': '关门 等待 秒数',
    '/pbmmidium': '到站播报 站台广播',
    '/pbmarrive': '进站报站 进站广播',
    '/pbmmidiumloud': '到站播报 音量',
    '/pbmarriveloud': '进站报站 音量',
    '/pbmmidiumround': '到站播报 范围',
    '/pbmarriveround': '进站报站 范围',
    '/pbmnarrate': '讲述人 报站 语音 tts 上海 香港',
    '/futispeed': '扶梯 速度 escalator',
    '/jietispeed': '扶梯 阶梯 速度',
    '/futimusic': '扶梯 音乐 音频 素材',
    '/futiloud': '扶梯 音量',
    '/futiround': '扶梯 范围 距离',
    '/futihelp': '扶梯 无障碍 视障 提示音',
    '/futihelploud': '扶梯 无障碍 音量',
    '/futihelpround': '扶梯 无障碍 范围',
    '/futihelpspeed': '扶梯 无障碍 速率 频率 hz',
    '/futihelpmusic': '扶梯 无障碍 素材 音频',
    '/mtrqx': '视角 倾斜 列车 画面 tilt',
    '/mtrxr': '渲染 引擎 兼容 遮挡 esc',
    '/jsr': '讲述人 报站 语音 tts 字幕',
    '/MBM': '总入口 预设 素材 图片 导入'
  };
  Array.prototype.slice.call(document.querySelectorAll('#cmdRoot .cmd')).forEach(function (card) {
    var use = card.querySelector('.cmd-use');
    if (!use) return;
    var base = (use.getAttribute('data-copy') || '').split(' ')[0];
    var extra = kwMap[base] || '';
    if (extra) card.setAttribute('data-kw', extra);
  });

  /* ---------- 8. Toast 提示（「暂未上架」等） ---------- */
  var toastWrap = null;
  function getToastWrap() {
    if (!toastWrap) {
      toastWrap = document.createElement('div');
      toastWrap.className = 'toast-wrap';
      document.body.appendChild(toastWrap);
    }
    return toastWrap;
  }
  var WARN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>';
  function mbmToast(msg) {
    var wrap = getToastWrap();
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = WARN_ICON + '<span></span>';
    el.querySelector('span').textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, 1800);
  }
  window.mbmToast = mbmToast;

  // 所有带 data-toast 的元素：点一下弹提示（不跳转）
  Array.prototype.slice.call(document.querySelectorAll('[data-toast]')).forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      mbmToast(el.getAttribute('data-toast') || '暂未上架');
    });
  });

  /* ---------- 9. 复制文本（QQ 群号等） ---------- */
  Array.prototype.slice.call(document.querySelectorAll('[data-copy-text]')).forEach(function (el) {
    el.addEventListener('click', function () {
      var t = el.getAttribute('data-copy-text') || '';
      if (!t) return;
      copyText(t, el.classList.contains('cm-copy') ? el : null);
    });
  });

})();
