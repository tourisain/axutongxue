/* 失效反馈
 * - 点击顶部「失效反馈」按钮开启反馈模式：首页所有资源链接显示红色下划线
 * - 反馈模式下点击链接不再跳转，而是把「资源名称 + 真实目标地址」上报到 api/feedback.php
 * - 客户端限速：60 秒滑动窗口内最多 3 次；服务端同样限速（3 次/分钟），双重保障
 * - 已上报过的链接下划线转灰并阻止重复提交；Esc 退出反馈模式
 */
(function (global) {
  'use strict';

  var API = 'api/feedback.php?action=report';
  var LIMIT = 3;              // 滑动窗口内最多上报次数
  var WINDOW = 60000;         // 滑动窗口（毫秒）
  var BTN_ID = 'brokenReportBtn';
  var BODY_CLS = 'axu-broken-mode';
  var DONE_CLS = 'axu-broken-done';

  var on = false;             // 反馈模式开关
  var hits = [];              // 成功上报的时间戳（滑动窗口）
  var pending = false;        // 单飞：避免连点并发提交
  var toastEl = null;
  var toastTimer = 0;

  function btn() { return document.getElementById(BTN_ID); }

  // —— 轻提示 ——
  function toast(msg, ok) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'axu-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.toggle('axu-toast--err', !ok);
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2800);
  }

  // 把 /go.html?url=<encoded> 代理链接还原为真实目标地址
  function resolveUrl(href) {
    if (!href) return '';
    var marker = '/go.html?url=';
    var i = href.indexOf(marker);
    if (i !== -1) {
      try {
        var dec = decodeURIComponent(href.slice(i + marker.length));
        return /^https?:\/\//i.test(dec) ? dec : '';
      } catch (e) { return ''; }
    }
    return /^https?:\/\//i.test(href) ? href : '';
  }

  // 资源名称：优先链接文字，其次 title，最后回退到所在条目的文字
  function labelOf(a) {
    var t = (a.textContent || '').replace(/\s+/g, ' ').trim();
    if (!t) t = (a.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
    if (!t && a.closest) {
      var li = a.closest('li');
      if (li) t = (li.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return t.slice(0, 120);
  }

  function withinLimit() {
    var now = Date.now();
    var keep = [];
    for (var i = 0; i < hits.length; i++) {
      if (now - hits[i] < WINDOW) keep.push(hits[i]);
    }
    hits = keep;
    return hits.length < LIMIT;
  }

  function report(a) {
    if (a.classList.contains(DONE_CLS)) { toast('该资源已反馈过，无需重复提交', false); return; }
    if (pending) return;
    if (!withinLimit()) { toast('上报过于频繁：1 分钟内最多反馈 3 次，请稍后再试', false); return; }

    var payload = { name: labelOf(a), url: resolveUrl(a.getAttribute('href')) };
    if (!payload.name && !payload.url) { toast('无法识别该资源，请换一个链接试试', false); return; }

    pending = true;
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.text().then(function (text) {
        var d = null;
        try { d = JSON.parse(String(text).replace(/^\uFEFF/, '').trim()); } catch (e) {}
        if (r.status === 429) { toast('上报过于频繁：1 分钟内最多反馈 3 次，请稍后再试', false); return; }
        if (!r.ok || !d || d.ok !== true) { toast('反馈提交失败（HTTP ' + r.status + '），请稍后重试', false); return; }
        hits.push(Date.now());
        a.classList.add(DONE_CLS);
        toast('已收到反馈，感谢！我们会尽快核查', true);
      });
    }).catch(function () {
      toast('网络异常，反馈未提交，请稍后重试', false);
    }).then(function () { pending = false; });
  }

  // 捕获阶段拦截：阻止跳转与原有 onclick（如 displayContent 弹窗）
  function onClickCapture(e) {
    if (!on) return;
    var a = e.target && e.target.closest ? e.target.closest('#mainmenu a[href]') : null;
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    report(a);
  }

  function setOn(v) {
    on = !!v;
    document.body.classList.toggle(BODY_CLS, on);
    var b = btn();
    if (b) {
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (on) {
      document.addEventListener('click', onClickCapture, true);
      toast('失效反馈已开启：点击失效的资源链接即可上报（Esc 退出）', true);
    } else {
      document.removeEventListener('click', onClickCapture, true);
      toast('已退出失效反馈模式', true);
    }
  }

  function toggle() { setOn(!on); }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && on) setOn(false);
  });

  global.AxuBroken = { toggle: toggle };
})(typeof window !== 'undefined' ? window : globalThis);
