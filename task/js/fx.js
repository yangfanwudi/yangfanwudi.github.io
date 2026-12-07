/* fx.js — 动效层：战斗浮字层、粒子、数字滚动、图表入场、庆典 overlay 与战报卡
 * 全部原生 CSS / WAAPI / IntersectionObserver / canvas 实现，无库无 CDN。
 * reduced-motion：跳过粒子/抖动/位移，跳字原地淡入，图表直出终态，庆典静态（监听 change 动态更新）。
 */
(function () {
  'use strict';
  window.MB = window.MB || {};
  const F = {};
  MB.fx = F;

  /* ---------- reduced-motion 状态（动态更新） ---------- */
  let REDUCE = false;
  try {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    REDUCE = mql.matches;
    const onChange = function (e) { REDUCE = e.matches; };
    if (mql.addEventListener) mql.addEventListener('change', onChange);
    else if (mql.addListener) mql.addListener(onChange);
  } catch (e) { /* 保持 false */ }
  F.reduced = function () { return REDUCE; };

  const $ = function (sel) { return document.querySelector(sel); };

  /* ---------- 浮字层 fx-stage（子节点 > 120 时从最旧开始清） ---------- */
  function stage() {
    const el = $('#fxStage');
    if (!el) return null;
    while (el.children.length > 120) el.removeChild(el.firstChild);
    return el;
  }

  function fxNode(cls, styles) {
    const host = stage();
    if (!host) return null;
    const n = document.createElement('div');
    n.className = cls;
    if (styles) Object.keys(styles).forEach(function (k) { n.style[k] = styles[k]; });
    host.appendChild(n);
    return n;
  }

  function removeLater(n, ms) { setTimeout(function () { if (n && n.parentNode) n.parentNode.removeChild(n); }, ms); }

  /* ---------- B 击败五拍：斩击 → 抖动 → 跳字 → 卡片退场 →（t=250ms renderAll） ---------- */
  F.killSequence = function (card, payload, cb) {
    let icon = card ? card.querySelector('.card-monster') : null;
    if (REDUCE || !icon || typeof icon.getBoundingClientRect !== 'function') {
      if (REDUCE && payload) { // REDUCE：跳字原地淡入 150ms（无位移）
        const r2 = icon ? icon.getBoundingClientRect() : null;
        if (r2) floatText(r2.left + r2.width / 2, r2.top, payload, 0);
      }
      if (cb) cb();
      return;
    }
    const r = icon.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;

    // 克隆怪物 icon 到浮字层（抖动在克隆体上做，真实卡片随后退场）
    const clone = fxNode('fx-clone');
    if (clone) {
      clone.style.left = r.left + 'px';
      clone.style.top = r.top + 'px';
      clone.style.width = r.width + 'px';
      clone.style.height = r.height + 'px';
      const img = document.createElement('img');
      img.src = icon.src;
      img.alt = '';
      clone.appendChild(img);
      // B2 受击抖动：translateX [0,-3,3,-2,0] × scale [1,.94,.94,1,1]，180ms
      try {
        clone.animate([
          { transform: 'translateX(0) scale(1)' },
          { transform: 'translateX(-3px) scale(.94)' },
          { transform: 'translateX(3px) scale(.94)' },
          { transform: 'translateX(-2px) scale(1)' },
          { transform: 'translateX(0) scale(1)' }
        ], { duration: 180, easing: 'cubic-bezier(0.2, 0, 0.38, 0.9)' });
      } catch (e) { /* 动效可降级 */ }
      // B1 斩击白线：45° 白渐变线 scaleX 0→1，180ms linear，随 B2 结束淡出
      const slash = fxNode('fx-slash');
      if (slash) {
        slash.style.left = (r.left - 6) + 'px';
        slash.style.top = (cy - 9) + 'px';
        slash.style.width = (r.width + 12) + 'px';
        try {
          const a = slash.animate([
            { transform: 'scaleX(0) rotate(-45deg)', opacity: 1 },
            { transform: 'scaleX(1) rotate(-45deg)', opacity: 1, offset: 0.6 },
            { transform: 'scaleX(1) rotate(-45deg)', opacity: 0 }
          ], { duration: 180, easing: 'linear' });
          a.onfinish = function () { if (slash.parentNode) slash.parentNode.removeChild(slash); };
        } catch (e) { if (slash.parentNode) slash.parentNode.removeChild(slash); }
      }
      removeLater(clone, 300);
    }

    // B3 跳字：90ms 起步
    setTimeout(function () { floatText(cx, cy, payload, 0); }, 90);

    // B5 暴击金粒子（仅暴击，REDUCE 跳过）
    if (payload && payload.isCrit) critParticles(cx, cy);

    // B4 卡片退场：t=100 起 opacity 1→0（150ms）
    setTimeout(function () {
      try {
        if (card && card.animate) {
          card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'cubic-bezier(0.2, 0, 0.38, 0.9)', fill: 'forwards' });
        }
      } catch (e) { /* 可降级 */ }
    }, 100);

    // t=250ms 重排
    setTimeout(function () { if (cb) cb(); }, 250);
  };

  /* 跳字（B3）：普通 14px 白字 / 暴击 22px 金色 700ms */
  function floatText(x, y, payload, dy) {
    if (!payload) return;
    const crit = !!payload.isCrit;
    const n = fxNode('fx-float' + (crit ? ' crit' : ''));
    if (!n) return;
    n.textContent = crit ? ('💥 暴击！＋' + payload.xp + ' XP') : ('＋' + payload.xp + ' XP');
    n.style.left = x + 'px';
    n.style.top = y + 'px';
    if (REDUCE) {
      n.classList.add('reduce-fade');
      removeLater(n, 900);
      return;
    }
    if (crit) {
      n.style.fontSize = '22px';
      try {
        n.animate([
          { transform: 'translate(-50%,-10px) scale(.6)', opacity: 0 },
          { transform: 'translate(-50%,-18px) scale(1)', opacity: 1, offset: 0.25 },
          { transform: 'translate(-50%,-30px) scale(1)', opacity: 1, offset: 0.6 },
          { transform: 'translate(-50%,-64px) scale(1)', opacity: 0 }
        ], { duration: 700, easing: 'cubic-bezier(0.4, 0.14, 0.3, 1)' });
      } catch (e) { /* 可降级 */ }
      removeLater(n, 760);
    } else {
      n.style.fontSize = '14px';
      try {
        n.animate([
          { transform: 'translate(-50%,-8px)', opacity: 1 },
          { transform: 'translate(-50%,-20px)', opacity: 1, offset: 0.6 },
          { transform: 'translate(-50%,-52px)', opacity: 0 }
        ], { duration: 600, easing: 'cubic-bezier(0.4, 0.14, 0.3, 1)' });
      } catch (e) { /* 可降级 */ }
      removeLater(n, 660);
    }
  }

  /* 暴击金粒子（B5）：16 粒，抛物线两段 + rotate，600–900ms 随机 */
  function critParticles(x, y) {
    if (REDUCE) return;
    const colors = ['#f59e0b', '#fbbf24', '#fde68a', '#ffffff'];
    for (let i = 0; i < 16; i++) {
      const p = fxNode('fx-particle');
      if (!p) return;
      const size = 6 + Math.floor(Math.random() * 5); // 6–10px
      const round = Math.random() < 0.5;
      p.style.width = size + 'px';
      p.style.height = size + 'px';
      p.style.borderRadius = round ? '50%' : '2px';
      p.style.background = colors[i % colors.length];
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      const up = 20 + Math.random() * 20;      // 上抛 20–40px
      const down = 30 + Math.random() * 30;    // 落 30–60px
      const dx = (Math.random() - 0.5) * 60;
      const dur = 600 + Math.random() * 300;
      try {
        p.animate([
          { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
          { transform: 'translate(calc(-50% + ' + dx * 0.4 + 'px), calc(-50% - ' + up + 'px)) rotate(' + (45 + Math.random() * 90) + 'deg)', opacity: 1, offset: 0.4 },
          { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + down + 'px)) rotate(' + (90 + Math.random() * 180) + 'deg)', opacity: 0 }
        ], { duration: dur, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' });
      } catch (e) { /* 可降级 */ }
      removeLater(p, dur + 60);
    }
  }

  /* Boss 击败双侧彩带（B6）：2×20 粒自横幅左右下角 + 金边 flash 两次；REDUCE 跳过 */
  F.bossConfetti = function (banner) {
    const flash = function () {
      if (!banner) return;
      banner.classList.add('gold-flash');
      setTimeout(function () { banner.classList.remove('gold-flash'); }, 760);
    };
    if (REDUCE) { flash(); return; }
    if (!banner) return;
    const rect = banner.getBoundingClientRect();
    const colors = ['#ef4444', '#f97316', '#f59e0b', '#fbbf24'];
    const spawn = function (side) {
      const originX = side === 'l' ? rect.left + 14 : rect.right - 14;
      const originY = rect.bottom - 10;
      const angleBase = side === 'l' ? -60 : -120; // 角度 ≈60°/120°（向上内收）
      for (let i = 0; i < 20; i++) {
        const isText = i % 5 === 0; // 20% 文本粒子
        let n;
        if (isText) {
          n = fxNode('fx-confetti-text');
          if (!n) return;
          n.textContent = Math.random() < 0.5 ? '✨' : '🎉';
        } else {
          n = fxNode('fx-particle');
          if (!n) return;
          const size = 6 + Math.floor(Math.random() * 6);
          n.style.width = size + 'px';
          n.style.height = Math.round(size * 0.6) + 'px';
          n.style.background = colors[i % colors.length];
          n.style.borderRadius = '2px';
        }
        n.style.left = originX + 'px';
        n.style.top = originY + 'px';
        const ang = (angleBase + (Math.random() - 0.5) * 40) * Math.PI / 180;
        const dist = 80 + Math.random() * 120;
        const dx = Math.cos(ang) * dist;
        const dy = Math.sin(ang) * dist;
        const dur = 700 + Math.random() * 300;
        try {
          n.animate([
            { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
            { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy * 0.7 + 'px)) rotate(' + (180 + Math.random() * 360) + 'deg)', opacity: 1, offset: 0.5 },
            { transform: 'translate(calc(-50% + ' + dx * 1.2 + 'px), calc(-50% + ' + (dy * 0.7 + 80) + 'px)) rotate(' + (360 + Math.random() * 360) + 'deg)', opacity: 0 }
          ], { duration: dur, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' });
        } catch (e) { /* 可降级 */ }
        removeLater(n, dur + 60);
      }
    };
    spawn('l');
    spawn('r');
    flash();
  };

  /* B8 Boss 怒气爆发：横幅 shake + 顶栏 HP 微条闪红一次；怒气段逐格熄灭 stagger 70ms */
  F.rageExtinguish = function (rageLeft, rageBefore) {
    if (REDUCE) return;
    const bar = $('#rageBar');
    if (!bar) return;
    const segs = Array.prototype.slice.call(bar.querySelectorAll('i'));
    const from = Math.max(0, rageLeft), to = Math.max(0, Math.min(segs.length, rageBefore));
    for (let i = from; i < to; i++) {
      (function (idx, delay) {
        setTimeout(function () {
          const seg = segs[idx];
          if (!seg) return;
          seg.classList.add('on'); // 先点亮再逐格熄灭，读得出「这一击烧掉 3 格」
          seg.classList.add('off-anim');
          setTimeout(function () { seg.classList.remove('on'); }, 60);
          setTimeout(function () { seg.classList.remove('off-anim'); }, 360);
        }, delay);
      })(i, (i - from) * 70);
    }
  };

  F.rageBurst = function () {
    if (REDUCE) return;
    const banner = $('#bossBanner');
    const hpMini = $('#hpMini');
    if (banner) {
      try {
        banner.animate([
          { transform: 'translateX(0)' }, { transform: 'translateX(-6px)' },
          { transform: 'translateX(6px)' }, { transform: 'translateX(-6px)' },
          { transform: 'translateX(0)' }
        ], { duration: 240, easing: 'cubic-bezier(0.2, 0, 0.38, 0.9)' });
      } catch (e) { /* 可降级 */ }
    }
    if (hpMini) {
      hpMini.classList.add('hit-red');
      setTimeout(function () { hpMini.classList.remove('hit-red'); }, 320);
    }
  };

  /* B9 击杀回血：HP 微条一次绿色微光 */
  F.healGlow = function () {
    if (REDUCE) return;
    const hpMini = $('#hpMini');
    if (!hpMini) return;
    hpMini.classList.add('heal-glow');
    setTimeout(function () { hpMini.classList.remove('heal-glow'); }, 420);
  };

  /* B10 撤销跳字：灰色 −X XP 原地淡入淡出 300ms（无位移）；REDUCE 不画 */
  F.undoFloat = function (card, xp) {
    if (REDUCE) return;
    let x = window.innerWidth / 2, y = window.innerHeight / 2;
    const icon = card ? card.querySelector('.card-monster') : null;
    if (icon) {
      const r = icon.getBoundingClientRect();
      x = r.left + r.width / 2; y = r.top;
    }
    const n = fxNode('fx-float undo');
    if (!n) return;
    n.textContent = '−' + xp + ' XP';
    n.style.left = x + 'px';
    n.style.top = y + 'px';
    n.style.fontSize = '14px';
    try {
      n.animate([
        { opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }
      ], { duration: 300, easing: 'linear' });
    } catch (e) { /* 可降级 */ }
    removeLater(n, 340);
  };

  /* C2 数字滚动：240ms WAAPI 补间 textContent（REDUCE 直接终值） */
  F.rollNumber = function (el, from, to, ms) {
    if (!el) return;
    if (REDUCE || from === to) { el.textContent = String(to); return; }
    const dur = ms || 240;
    const t0 = performance.now();
    const step = function (now) {
      const k = Math.min(1, (now - t0) / dur);
      const v = Math.round(from + (to - from) * k);
      el.textContent = String(v);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  /* ---------- 图表入场（3.5：全局一次性 IntersectionObserver） ---------- */
  let chartAnimated = false;
  let chartObserver = null;

  F.chartAnimated = function () { return chartAnimated; };

  function setupChartObserver() {
    if (REDUCE || chartAnimated) return;
    if (chartObserver) return; // 已挂上，等触发
    const cards = document.querySelectorAll('.stats .stat-card');
    if (!cards.length) return;
    chartObserver = new IntersectionObserver(function (entries) {
      let hit = false;
      entries.forEach(function (en) { if (en.isIntersecting) hit = true; });
      if (!hit) return;
      chartObserver.disconnect();
      chartObserver = null;
      // 立即置全局标志：此后 renderAll() 重建 SVG 一律直接渲染终态，不再重播（规格 3.5）
      chartAnimated = true;
      const go = function () {
        ['#barChart', '#radar'].forEach(function (sel) {
          const el = $(sel);
          if (el) el.classList.add('chart-go');
        });
      };
      // 两个容器都已渲染，直接进入动画态
      requestAnimationFrame(go);
    }, { threshold: 0.15 });
    cards.forEach(function (c) { chartObserver.observe(c); });
  }

  /* renderBarChart/renderRadar 调用：true → 直接终态；false → 预置动画初态并挂观察器 */
  F.chartPre = function () {
    if (REDUCE) { chartAnimated = true; return false; }
    if (chartAnimated) return false;
    setTimeout(setupChartObserver, 0);
    // 兜底：观察器 1500ms 内未触发（统计卡始终未进视口）→ 直出终态，图表不可见比不入场更糟
    setTimeout(function () {
      if (chartAnimated) return;
      chartAnimated = true;
      if (chartObserver) { chartObserver.disconnect(); chartObserver = null; }
      try { if (MB.ui) MB.ui.renderAll(); } catch (e) { /* 可降级 */ }
    }, 1500);
    return true;
  };

  /* 解锁金光（C3） */
  F.unlockFlash = function (el) {
    if (!el) return;
    el.classList.remove('unlock-flash');
    void el.offsetWidth; // 重启动画
    el.classList.add('unlock-flash');
  };

  /* ---------- 庆典 overlay（G4） ---------- */
  let celebOpen = false;

  F.showCelebration = function (days, gold) {
    const overlay = $('#celebrationOverlay');
    if (!overlay) return;
    const dEl = $('#celebDays');
    const sub = $('#celebSub');
    const claim = $('#celebClaim');
    const share = $('#celebShare');
    if (dEl) dEl.textContent = String(days);
    if (sub) {
      sub.textContent = days === 7
        ? '7 天连续者完成目标的概率是 3.6 倍——今天也守住了。'
        : '坚持本身就是史诗。';
    }
    if (claim) claim.textContent = '领取 ' + gold + ' 🪙';
    if (share) {
      // canvas 绘制失败时隐藏下载按钮，不阻塞庆典
      share.hidden = !F.drawBattleReport(days);
    }
    overlay.hidden = false;
    celebOpen = true;
    if (!REDUCE) {
      try {
        const inner = overlay.querySelector('.celebrate-inner');
        if (inner) inner.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 400, easing: 'cubic-bezier(0.2, 0, 0.38, 0.9)' });
        const hero = overlay.querySelector('.celebrate-hero');
        if (hero) hero.animate([{ transform: 'scale(.8)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
          { duration: 700, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
        // C4 标题文字 stagger 弹入（标题/副题/按钮 3 段 ×80ms）
        ['.celebrate-title', '.celebrate-sub', '.celebrate-actions'].forEach(function (sel, i) {
          const el = overlay.querySelector(sel);
          if (el) el.animate(
            [{ opacity: 0, transform: 'translateY(8px) scale(.92)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }],
            { duration: 240, delay: 80 * (i + 1), easing: 'cubic-bezier(.34, 1.56, .64, 1)', fill: 'backwards' });
        });
      } catch (e) { /* 可降级 */ }
    }
    setTimeout(function () { if (claim) claim.focus(); }, 60);
  };

  F.closeCelebration = function () {
    const overlay = $('#celebrationOverlay');
    if (overlay) overlay.hidden = true;
    celebOpen = false;
  };
  F.celebrationOpen = function () { return celebOpen; };

  /* ---------- 战报卡（900×1200 canvas，纯绘制，无外部图片依赖） ---------- */
  F.drawBattleReport = function (days) {
    try {
      const g = MB.game, s = MB.state.state;
      const W = 900, H = 1200;
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      // 背景竖向渐变
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#171528');
      bg.addColorStop(1, '#1e1b31');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      // 顶部 30% 透明度庆祝金光带
      const glow = ctx.createLinearGradient(0, 0, 0, 260);
      glow.addColorStop(0, 'rgba(245, 158, 11, .3)');
      glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 260);
      ctx.textAlign = 'center';
      // 主标题「⚔ 连续讨伐 N 天」64px 金色
      ctx.font = '64px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('⚔ 连续讨伐 ' + days + ' 天', W / 2, 240);
      const lv = g.levelFromXp(s.player.xp);
      ctx.font = '700 34px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#c7c9e8';
      ctx.fillText(g.titleFor(lv) + ' · Lv ' + lv, W / 2, 350);
      // 三行统计（tabular 数字）
      const rows = [
        ['总击杀', s.player.totalKills + ' 只'],
        ['总经验', s.player.xp + ' XP'],
        ['金币', s.economy.gold + ' 🪙']
      ];
      ctx.textAlign = 'left';
      let y = 440;
      rows.forEach(function (row) {
        ctx.font = '600 28px system-ui, sans-serif';
        ctx.fillStyle = '#c7c9e8';
        ctx.fillText(row[0], 140, y);
        ctx.font = '700 32px system-ui, sans-serif';
        ctx.fillStyle = '#f5f3ff';
        ctx.textAlign = 'right';
        ctx.fillText(row[1], W - 140, y);
        ctx.textAlign = 'left';
        y += 64;
      });
      // 四维横条（宽度 = 值/20 上限）
      y += 30;
      ctx.font = '600 26px system-ui, sans-serif';
      ctx.fillStyle = '#c7c9e8';
      ctx.fillText('四维属性', 140, y);
      y += 36;
      const catKeys = g.CAT_KEYS;
      catKeys.forEach(function (k) {
        const val = s.player.attrs[k] || 0;
        const emoji = g.CATS[k].emoji;
        ctx.font = '600 26px system-ui, sans-serif';
        ctx.fillStyle = '#f5f3ff';
        ctx.fillText(emoji + ' ' + g.CATS[k].name, 140, y + 22);
        // 底条
        ctx.fillStyle = 'rgba(255,255,255,.12)';
        ctx.fillRect(280, y + 4, 480, 16);
        const w = Math.min(1, val / 20) * 480;
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(280, y + 4, Math.max(w, 4), 16);
        y += 44;
      });
      // 生成日期
      ctx.font = '500 22px system-ui, sans-serif';
      ctx.fillStyle = '#c7c9e8';
      ctx.textAlign = 'center';
      ctx.fillText('生成于 ' + g.todayStr(), W / 2, H - 120);
      // 页脚
      ctx.font = '400 12px system-ui, sans-serif';
      ctx.fillStyle = '#c7c9e8';
      ctx.fillText('hub.vocabfan.online/task', W / 2, H - 60);
      return canvas;
    } catch (e) {
      return null; // 失败时隐藏下载按钮，不阻塞庆典
    }
  };

  F.downloadBattleReport = function (days) {
    const canvas = F.drawBattleReport(days);
    if (!canvas) return false;
    try {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'battle-report-streak' + days + '.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch (e) {
      return false;
    }
  };
})();
