/* ui.js — 渲染与交互：头部玩家卡（HP 微条/金 chip/声音开关）、Boss 横幅「深渊竞技场」（骨架常驻 +
 * 只更新节点，血条双层动画不被重建抹掉）、三栏看板（拖拽）、统计图表（尺寸/对比度/一次性入场）、
 * 商店 modal、庆典 overlay、模态框、Toast
 * 依赖：MB.game（规则）、MB.state（数据）、MB.fx（动效）、MB.sfx（音效）。
 *  - bindOnce()：绑定在常驻节点，init 时调用一次
 *  - renderXxx()：每次重绘动态节点后调用 bindCardDnd()（卡片每次重建）
 */
(function () {
  'use strict';
  window.MB = window.MB || {}; // 全局命名空间守卫
  const U = {};
  MB.ui = U;

  const $ = function (sel) { return document.querySelector(sel); };
  const $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  U.renderAll = function () {
    renderHeader();
    renderBoss();
    renderBoard();
    renderStats();
  };

  /* ---------- 头部玩家卡 ---------- */
  let prevGold = null;   // 金 chip 脉冲/滚动用
  let prevLvPop = null;  // 升级 lv-pop 用
  let soundInited = false;

  function hpColorClass(pct) {
    if (pct <= 25) return 'hp-low-c';
    if (pct <= 50) return 'hp-mid-c';
    return 'hp-ok-c';
  }

  function renderHeader() {
    const s = MB.state.state, g = MB.game;
    const lv = g.levelFromXp(s.player.xp);
    const floor = g.xpFloor(lv), ceil = g.xpCeil(lv);
    const pct = Math.min(100, Math.round((s.player.xp - floor) / Math.max(1, ceil - floor) * 100));
    $('#lvBadge').textContent = 'Lv ' + lv;
    $('#playerTitle').textContent = g.titleFor(lv);
    // 连击文本：🔥 连续 N 天 · 最佳 M 天（+ 持有护肝符时追加 · 🧊×k）
    const talisman = (s.economy.items.talisman || 0);
    $('#streakTag').textContent = '🔥 连续 ' + g.effectiveStreak(s) + ' 天 · 最佳 ' + (s.player.streak.best || 0) + ' 天' +
      (talisman > 0 ? ' · 🧊×' + talisman : '');
    $('#xpFill').style.width = pct + '%';
    $('#xpText').textContent = s.player.xp + ' / ' + ceil + ' XP';

    // HP 微条：宽度/颜色/aria 同步；≤25% 脉动
    const hpPct = Math.max(0, Math.min(100, Math.round(s.player.hp / Math.max(1, s.player.maxHp) * 100)));
    const hpFill = $('#hpFill');
    if (hpFill) {
      hpFill.style.width = hpPct + '%';
      hpFill.className = 'hp-mini-fill ' + hpColorClass(hpPct) + (hpPct <= 25 ? ' pulsing' : '');
      const mini = $('#hpMini');
      if (mini) {
        mini.setAttribute('aria-label', '玩家 HP ' + s.player.hp + ' / ' + s.player.maxHp + ' · ' + hpPct + '%' +
          (s.player.lowMorale ? ' · 😵 士气低落' : ''));
      }
    }
    const lowTag = $('#lowMoraleTag');
    if (lowTag) lowTag.hidden = !s.player.lowMorale;

    // 金 chip：余额变化时 chip-pulse + 数字滚动
    const gold = s.economy.gold || 0;
    const goldEl = $('#goldVal');
    const chip = $('#goldChip');
    if (goldEl) {
      if (prevGold === null) { goldEl.textContent = String(gold); }
      else if (prevGold !== gold) {
        MB.fx.rollNumber(goldEl, prevGold, gold, 240);
        if (chip) {
          chip.classList.remove('chip-pulse');
          void chip.offsetWidth;
          chip.classList.add('chip-pulse');
          setTimeout(function () { chip.classList.remove('chip-pulse'); }, 260);
        }
      }
    }
    prevGold = gold;

    // 升级 lv-pop（A4 + 金圈扩散一次）
    const badge = $('#lvBadge');
    if (badge && prevLvPop !== null && lv > prevLvPop) {
      badge.classList.remove('lv-pop');
      void badge.offsetWidth;
      badge.classList.add('lv-pop');
      setTimeout(function () { badge.classList.remove('lv-pop'); }, 760);
    }
    prevLvPop = lv;

    // 声音开关初值
    if (!soundInited) {
      soundInited = true;
      const btn = $('#soundBtn');
      if (btn) {
        btn.textContent = s.settings.sound ? '🔊' : '🔇';
        btn.setAttribute('aria-pressed', s.settings.sound ? 'true' : 'false');
      }
    }
  }

  /* ---------- Boss 横幅「深渊竞技场」（骨架常驻，仅更新节点） ---------- */
  let bossBuilt = false;
  let bossBuiltKey = null;
  let bossCharged = false;

  function buildBossSkeleton() {
    const el = $('#bossBanner');
    el.innerHTML =
      '<img class="stage-bg" src="assets/img/arena-stage.webp" alt="" aria-hidden="true">' +
      '<img class="boss-img idle" id="bossImg" src="assets/icons/boss.png" alt="本周 Boss 头像" width="96" height="96">' +
      '<div class="boss-info">' +
        '<div class="boss-top"><h2 id="bossName">👑 本周 Boss</h2>' +
        '<span class="boss-week" id="bossWeek"></span></div>' +
        '<div class="boss-desc" id="bossDesc"></div>' +
        '<div class="ragebar" id="rageBar" role="img" aria-label="Boss 怒气 0/5">' +
          '<i></i><i></i><i></i><i></i><i></i>' +
        '</div>' +
        '<div class="hpbar">' +
          '<div class="hpbar-ghost" id="hpGhost"></div>' +
          '<div class="hpbar-fill" id="hpFillBar"></div>' +
          '<span class="hpbar-text" id="hpText"></span>' +
        '</div>' +
      '</div>' +
      '<div class="boss-actions"><button class="btn ghost" id="bossEditBtn">编辑 Boss</button></div>';
    $('#bossEditBtn').addEventListener('click', openBossModal);
  }

  function renderBoss() {
    const s = MB.state.state, g = MB.game;
    const b = s.boss;
    const aliveWeek = b.weeklyKey === g.isoWeekKey();
    const defeated = !!b.defeatedAt && aliveWeek;
    const dmg = Math.max(0, Math.min(b.maxHp, b.maxHp - b.hp));
    const pct = Math.max(0, Math.min(100, Math.round(b.hp / Math.max(1, b.maxHp) * 100)));
    const el = $('#bossBanner');

    // 仅当 weeklyKey 变化或首次渲染才允许 innerHTML 重建（规格 3.2 硬性要求）
    if (!bossBuilt || b.weeklyKey !== bossBuiltKey) {
      buildBossSkeleton();
      bossBuilt = true;
      bossBuiltKey = b.weeklyKey;
    }
    el.classList.toggle('boss-defeated', defeated);

    // 常驻节点只更新文本/宽度/类
    $('#bossName').textContent = '👑 本周 Boss：' + b.title;
    $('#bossWeek').textContent = b.weeklyKey;
    $('#bossDesc').textContent = defeated
      ? '🏅 已被勇者击败！下周将刷新新的 Boss。'
      : '每击败一只任务怪物，就对 Boss 造成等量经验值的伤害。已造成 ' + dmg + ' 伤害。' +
        '💀 怒气 ' + (b.rage || 0) + '/5 · 漏做日常会积攒怒气，≥3 触发嘲讽一击';

    const img = $('#bossImg');
    img.classList.toggle('idle', !defeated);
    img.classList.toggle('defeated', defeated);

    // 怒气槽：5 段，rage≥2 缓慢脉动
    const rageBar = $('#rageBar');
    const rage = Math.max(0, Math.min(5, b.rage || 0));
    Array.prototype.forEach.call(rageBar.querySelectorAll('i'), function (seg, i) {
      seg.classList.toggle('on', i < rage);
    });
    rageBar.classList.toggle('pulse', rage >= 2 && !defeated);
    rageBar.setAttribute('aria-label', 'Boss 怒气 ' + rage + '/5');

    // HP 双层条：fill 240ms 先落，ghost 延迟 120ms 用 700ms 追上（CSS transition）
    const fill = $('#hpFillBar'), ghost = $('#hpGhost'), text = $('#hpText');
    const shownPct = defeated ? 0 : pct;
    fill.className = 'hpbar-fill' + (pct <= 25 && !defeated ? ' hp-low' : '');
    text.textContent = defeated ? '已被击败 🎉' : (b.hp + ' / ' + b.maxHp + ' HP');
    if (!bossCharged) {
      bossCharged = true;
      if (MB.fx.reduced()) {
        fill.style.width = shownPct + '%';
        ghost.style.width = shownPct + '%';
      } else {
        // A2 首帧充能：width 0→当前值，700ms delay 150ms（ghost 同参），文字直接终值
        const ease = 'cubic-bezier(0.2, 0, 0.38, 0.9)';
        fill.style.transition = 'width 700ms ' + ease + ' 150ms';
        ghost.style.transition = 'width 700ms ' + ease + ' 150ms';
        fill.style.width = '0%';
        ghost.style.width = '0%';
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            fill.style.width = shownPct + '%';
            ghost.style.width = shownPct + '%';
            setTimeout(function () {
              fill.style.transition = '';
              ghost.style.transition = '';
            }, 1100);
          });
        });
      }
    } else {
      fill.style.width = shownPct + '%';
      ghost.style.width = shownPct + '%';
    }
  }

  /* ---------- 三栏看板 ---------- */
  const COLS = [
    { status: 'todo', title: '🐺 待讨怪物', empty: '今日领地很平静…点击下方按钮召唤任务。', addBtn: true },
    { status: 'doing', title: '⚔️ 战斗中', empty: '没有战斗中的怪物。去「待讨怪物」里开战吧！' },
    { status: 'done', title: '✨ 已击败', empty: '今天还没有战果，击败一只试试！' }
  ];

  let boardEntered = false; // 首屏瀑布只播一次

  function renderBoard() {
    const s = MB.state.state;
    const board = $('#board');
    const enter = !boardEntered && !MB.fx.reduced();
    board.innerHTML = COLS.map(function (col, colIdx) {
      const list = s.tasks.filter(function (t) { return t.status === col.status; })
        .sort(function (a, b) { return (b.doneAt || b.createdAt) - (a.doneAt || a.createdAt); });
      const cards = list.map(function (t, i) { return cardHtml(t, enter, colIdx, i); }).join('');
      const emptyHtml = list.length ? '' :
        '<div class="empty"><img src="assets/icons/empty-state.png" alt="" width="92" height="92" loading="lazy"><p>' + col.empty + '</p></div>';
      return '<section class="col' + (enter ? ' enter' : '') + '"' +
        (enter ? ' style="animation-delay:' + (60 * colIdx) + 'ms"' : '') +
        ' data-status="' + col.status + '">' +
        '<header class="col-head"><h2>' + col.title + '</h2><span class="col-count">' + list.length + '</span></header>' +
        '<div class="cards">' + cards + emptyHtml + '</div>' +
        (col.addBtn ? '<button class="btn add-btn" id="addTaskBtn">＋ 讨伐新任务</button>' : '') +
        '</section>';
    }).join('');
    boardEntered = true;
    bindCardDnd();
  }

  function cardHtml(t, enter, colIdx, i) {
    const g = MB.game;
    const d = g.DIFF[t.difficulty] || g.DIFF.normal;
    const c = g.CATS[t.category] || g.CATS.focus;
    let actions = '';
    if (t.status === 'todo') {
      actions = '<button class="btn small primary" data-act="doing" title="进入战斗">▶ 开战</button>';
    } else if (t.status === 'doing') {
      actions = '<button class="btn small danger" data-act="done" title="击败并获得经验">⚔ 击败</button>' +
        '<button class="btn small ghost" data-act="todo" title="退回待讨">↩</button>';
    } else {
      actions = '<button class="btn small ghost" data-act="todo" title="撤销击败并退还经验">↩ 撤销</button>';
    }
    const doneTime = (t.status === 'done' && t.doneAt)
      ? '<span class="tag done-at">' + new Date(t.doneAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + ' 击败</span>'
      : '';
    // 本次为暴击时追加 💥 暴击 tag（依据 t.crit，药剂 ×2 击杀不误标）
    const critTag = (t.status === 'done' && t.crit) ? '<span class="tag crit">💥 暴击</span>' : '';
    const delay = enter ? ' style="animation-delay:' + (60 * colIdx + 40 * Math.min(i, 6)) + 'ms"' : '';
    return '<article class="card diff-' + U.esc(t.difficulty) + (enter ? ' enter' : '') + '"' + delay +
      ' draggable="true" data-id="' + U.esc(t.id) + '">' +
      '<img class="card-monster" src="' + d.icon + '" alt="" width="46" height="46" loading="lazy">' +
      '<div class="card-body">' +
        '<div class="card-title">' + U.esc(t.title) + '</div>' +
        (t.note ? '<div class="card-note">' + U.esc(t.note) + '</div>' : '') +
        '<div class="card-tags">' +
          '<span class="tag ' + d.cls + '">' + d.name + ' +' + d.xp + 'XP</span>' +
          '<span class="tag cat">' + c.emoji + ' ' + c.name + '</span>' +
          (t.repeat === 'daily' ? '<span class="tag daily">🔁 每日</span>' : '') +
          doneTime + critTag +
        '</div>' +
      '</div>' +
      '<div class="card-actions">' + actions +
        '<button class="btn small ghost icon" data-act="edit" title="编辑">✎</button>' +
        '<button class="btn small ghost icon" data-act="del" title="删除">🗑</button>' +
      '</div>' +
    '</article>';
  }

  /* 卡片每次重建，需重新绑定 dragstart */
  function bindCardDnd() {
    $$('#board .card').forEach(function (card) {
      card.addEventListener('dragstart', function (e) {
        e.dataTransfer.setData('text/plain', card.dataset.id);
        e.dataTransfer.effectAllowed = 'move';
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', function () { card.classList.remove('dragging'); });
    });
  }

  /* ---------- 统计区 ---------- */
  function renderStats() {
    const pu = pendingUnlock;
    pendingUnlock = null; // 一次性消费：renderEquip 与 renderAchv 共用
    renderTotals();
    renderBarChart();
    renderRadar();
    renderEquip(pu);
    renderQuick();
    renderAchv(pu);
  }

  /* 战绩速览小卡（扩到 6 格：+金币余额 +背包件数） */
  function renderQuick() {
    const g = MB.game, s = MB.state.state;
    const today = s.history[g.todayStr()] || { kills: 0, xp: 0 };
    const wk = g.isoWeekKey();
    const weekDamage = s.boss.weeklyKey === wk
      ? Math.max(0, Math.min(s.boss.maxHp, s.boss.maxHp - s.boss.hp)) : 0;
    const lv = g.levelFromXp(s.player.xp);
    const items = [
      { emoji: '📆', label: '今日战果', value: today.kills + ' 杀 · ' + today.xp + ' XP' },
      { emoji: '🔥', label: '最高连击', value: (s.player.streak.best || 0) + ' 天' },
      { emoji: '🏰', label: '本周 Boss 伤害', value: weekDamage + ' / ' + s.boss.maxHp },
      { emoji: '⭐', label: '当前等级', value: 'Lv ' + lv + ' · ' + g.titleFor(lv) },
      { emoji: '🪙', label: '金币余额', value: (s.economy.gold || 0) + ' 🪙' },
      { emoji: '🎒', label: '背包', value: (s.economy.drops || []).length + ' 件' }
    ];
    $('#quickStats').innerHTML = items.map(function (it) {
      return '<div class="quick-item"><div class="quick-label">' + it.emoji + ' ' + it.label +
        '</div><div class="quick-value">' + U.esc(it.value) + '</div></div>';
    }).join('');
  }

  /* 战况速报条：一排 pill chips */
  function renderTotals() {
    const s = MB.state.state, g = MB.game;
    const unlocked = g.ACHIEVEMENTS.filter(function (a) { return s.achievements[a.id]; }).length;
    const pills = [
      ['⚔️ 总击杀', s.player.totalKills],
      ['⭐ 总经验', s.player.xp],
      ['🪙 金币', s.economy.gold || 0],
      ['🔥 连续', g.effectiveStreak(s) + ' 天'],
      ['🏅 成就', unlocked + '/' + g.ACHIEVEMENTS.length]
    ];
    $('#totalsRow').innerHTML = pills.map(function (p) {
      return '<span class="pill">' + p[0] + ' <b class="tnum">' + p[1] + '</b></span>';
    }).join('');
  }

  U.flashTotals = function () {
    const el = $('#totalsRow');
    if (!el || MB.fx.reduced()) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    setTimeout(function () { el.classList.remove('flash'); }, 460);
  };

  /* 近7日击杀柱状图（手写 SVG，无依赖）；文字对比度 #6b7280（AA） */
  function renderBarChart() {
    const g = MB.game, s = MB.state.state;
    const pre = MB.fx.chartPre(); // true = 首次入场前，预置 scaleY(0) 初态
    const labels = ['日', '一', '二', '三', '四', '五', '六'];
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      days.push(d);
    }
    const data = days.map(function (d) {
      const key = g.todayStr(d);
      const h = s.history[key] || { kills: 0, xp: 0 };
      return { label: labels[d.getDay()], kills: h.kills, xp: h.xp, today: key === g.todayStr() };
    });
    const max = Math.max(4, Math.max.apply(null, data.map(function (x) { return x.kills; })));
    const W = 320, H = 150, padL = 14, padR = 14, bw = 26, baseY = H - 22;
    const gap = (W - padL - padR - bw * 7) / 6;
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="近7日击杀柱状图">';
    svg += '<line x1="' + padL + '" y1="' + baseY + '" x2="' + (W - padR) + '" y2="' + baseY + '" stroke="#e5e7eb" stroke-width="1"/>';
    data.forEach(function (x, i) {
      const bh = Math.round(x.kills / max * (baseY - 24));
      const x0 = padL + i * (bw + gap);
      svg += '<rect class="bar' + (pre ? ' bar-pre' : '') + '"' +
        (pre ? ' style="animation-delay:' + (i * 60) + 'ms"' : '') +
        ' x="' + x0 + '" y="' + (baseY - Math.max(bh, 2)) + '" width="' + bw + '" height="' + Math.max(bh, 2) + '" rx="4" fill="' + (x.today ? '#4f46e5' : '#a5b4fc') + '">' +
        '<title>' + x.label + '：' + x.kills + ' 杀 · ' + x.xp + ' XP</title></rect>';
      if (x.kills > 0) {
        svg += '<text x="' + (x0 + bw / 2) + '" y="' + (baseY - bh - 6) + '" font-size="10" text-anchor="middle" fill="#4f46e5">' + x.kills + '</text>';
      }
      svg += '<text x="' + (x0 + bw / 2) + '" y="' + (H - 6) + '" font-size="10" text-anchor="middle" fill="' + (x.today ? '#4f46e5' : '#6b7280') + '">' + (x.today ? '今' : x.label) + '</text>';
    });
    svg += '</svg>';
    $('#barChart').innerHTML = svg;
    $('#chartTotal').textContent = '近7日合计 ' + data.reduce(function (a, b) { return a + b.kills; }, 0) +
      ' 杀 · ' + data.reduce(function (a, b) { return a + b.xp; }, 0) + ' XP';
  }

  /* 四维属性雷达图（菱形，手写 SVG） */
  function renderRadar() {
    const g = MB.game, s = MB.state.state;
    const pre = MB.fx.chartPre();
    const keys = g.CAT_KEYS;
    const vals = keys.map(function (k) { return s.player.attrs[k] || 0; });
    const maxA = Math.max(20, Math.max.apply(null, vals));
    const cx = 85, cy = 82, R = 54;
    const pt = function (i, r) {
      const ang = -Math.PI / 2 + i * Math.PI / 2;
      return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
    };
    let svg = '<svg viewBox="0 0 170 170" role="img" aria-label="四维属性雷达图">';
    [0.25, 0.5, 0.75, 1].forEach(function (f) {
      const ps = keys.map(function (_, i) { return pt(i, R * f); })
        .map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      svg += '<polygon points="' + ps + '" fill="none" stroke="#e5e7eb" stroke-width="1"/>';
    });
    keys.forEach(function (_, i) {
      const p = pt(i, R);
      svg += '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '" stroke="#e5e7eb" stroke-width="1"/>';
    });
    const vp = keys.map(function (_, i) {
      const p = pt(i, R * vals[i] / maxA);
      return p[0].toFixed(1) + ',' + p[1].toFixed(1);
    }).join(' ');
    svg += '<polygon class="radar' + (pre ? ' radar-pre' : '') + '" points="' + vp + '" fill="rgb(79,70,229)" fill-opacity=".22" stroke="#4f46e5" stroke-width="2" stroke-linejoin="round"/>';
    keys.forEach(function (k, i) {
      const p = pt(i, R + 16);
      svg += '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 4).toFixed(1) + '" font-size="11" text-anchor="middle" fill="#4b5563">' +
        g.CATS[k].emoji + ' ' + vals[i] + '</text>';
    });
    svg += '</svg>';
    $('#radar').innerHTML = svg;
  }

  /* 装备栏：kill 事件跨过 eq.lv 的卡解锁瞬间金光（C3） */
  let pendingUnlock = null; // { levelFrom, levelTo, achvIds }
  U.markUnlock = function (payload) {
    pendingUnlock = payload;
  };

  function renderEquip(pu) {
    const g = MB.game, s = MB.state.state;
    const lv = g.levelFromXp(s.player.xp);
    $('#equipGrid').innerHTML = g.EQUIPMENT.map(function (eq) {
      const unlocked = lv >= eq.lv;
      const fresh = pu && pu.levelFrom != null && eq.lv > pu.levelFrom && eq.lv <= (pu.levelTo || pu.levelFrom);
      return '<div class="equip ' + (unlocked ? 'unlocked' : 'locked') + (fresh ? ' fresh' : '') + '" data-eq-lv="' + eq.lv + '">' +
        '<div class="equip-emoji">' + (unlocked ? eq.emoji : '🔒') + '</div>' +
        '<div class="equip-name">' + eq.name + '</div>' +
        '<div class="equip-lv">' + (unlocked ? '已装备' : 'Lv ' + eq.lv + ' 解锁') + '</div>' +
      '</div>';
    }).join('');
    if (pu) {
      g.EQUIPMENT.forEach(function (eq) {
        if (pu.levelFrom != null && eq.lv > pu.levelFrom && eq.lv <= (pu.levelTo || pu.levelFrom)) {
          MB.fx.unlockFlash($('#equipGrid .equip[data-eq-lv="' + eq.lv + '"]'));
        }
      });
    }
  }

  function renderAchv(pu) {
    const g = MB.game, s = MB.state.state;
    $('#achvGrid').innerHTML = g.ACHIEVEMENTS.map(function (a) {
      const ts = s.achievements[a.id];
      const fresh = pu && pu.achvIds && pu.achvIds.indexOf(a.id) >= 0;
      return '<div class="achv ' + (ts ? 'unlocked' : 'locked') + (fresh ? ' fresh' : '') + '" data-achv="' + a.id + '" title="' + U.esc(a.desc) + '">' +
        '<div class="achv-emoji">' + (ts ? a.emoji : '🔒') + '</div>' +
        '<div class="achv-name">' + a.name + '</div>' +
        '<div class="achv-desc">' + U.esc(a.desc) + '</div>' +
      '</div>';
    }).join('');
    if (pu && pu.achvIds) {
      pu.achvIds.forEach(function (id) {
        MB.fx.unlockFlash($('#achvGrid .achv[data-achv="' + id + '"]'));
      });
    }
  }

  /* ---------- 商店 modal ---------- */
  function shopItemHtml(item) {
    const s = MB.state.state;
    const have = s.economy.items[item.id] || 0;
    const owned = !!item.unique && have > 0;
    const poor = s.economy.gold < item.price;
    const capped = !owned && have >= item.cap;
    let btn;
    if (owned) {
      btn = '<button class="btn primary buy-btn" aria-disabled="true" data-buy="' + item.id + '" title="已装备">已装备</button>';
    } else if (capped) {
      btn = '<button class="btn primary buy-btn" aria-disabled="true" data-buy="' + item.id + '" title="已达持有上限">购买</button>';
    } else if (poor) {
      btn = '<button class="btn primary buy-btn" aria-disabled="true" data-buy="' + item.id + '" title="金币不足">购买</button>';
    } else {
      btn = '<button class="btn primary buy-btn" data-buy="' + item.id + '" title="购买 ' + item.name + '">购买</button>';
    }
    return '<div class="shop-item' + (owned ? ' owned' : '') + '">' +
      '<div class="shop-emoji">' + item.emoji + '</div>' +
      '<div class="shop-name">' + item.name + '</div>' +
      '<div class="shop-desc">' + item.desc + '</div>' +
      '<div class="shop-meta"><span class="shop-price">🪙 ' + item.price + '</span>' +
      '<span class="shop-have">持有 ×' + have + '</span></div>' +
      btn +
    '</div>';
  }

  function renderShop() {
    const s = MB.state.state, g = MB.game;
    $('#shopGold').textContent = '🪙 ' + (s.economy.gold || 0);
    $('#shopGrid').innerHTML = g.SHOP.map(shopItemHtml).join('');

    // 背包：🧪 消耗品 + 🎒 材料
    const items = s.economy.items || {};
    const consumables = [
      { id: 'talisman', emoji: '🧊', name: '护肝符', desc: '漏做日常的当天自动消耗，连击不断', auto: true },
      { id: 'rage', emoji: '⚡', name: '狂暴药剂', desc: '下一次击杀 XP ×2，每杀自动消耗 1 个', auto: true },
      { id: 'potion', emoji: '🧪', name: '治疗药水', desc: '恢复 25 HP，并解除士气低落' }
    ].filter(function (c) { return (items[c.id] || 0) > 0; });

    const hpFull = s.player.hp >= s.player.maxHp;
    const consumHtml = consumables.map(function (c) {
      const useBtn = c.id === 'potion'
        ? '<button class="btn primary use-btn" data-use="potion"' + (hpFull ? ' aria-disabled="true" title="HP 已满"' : ' title="使用 治疗药水"') + '>使用</button>'
        : '<span class="auto-note">自动生效</span>';
      return '<div class="bag-item"><span class="bag-emoji">' + c.emoji + '</span>' +
        '<div class="bag-body"><div class="bag-name">' + c.name + ' <span class="tnum">×' + items[c.id] + '</span></div>' +
        '<div class="bag-desc">' + c.desc + '</div></div>' + useBtn + '</div>';
    }).join('');

    const drops = s.economy.drops || [];
    const matsHtml = drops.map(function (d) {
      const r = g.RARITY[d.rarity] || g.RARITY.common;
      return '<div class="bag-item mat" style="border-color:' + r.color + '">' +
        '<span class="bag-emoji">' + d.emoji + '</span>' +
        '<div class="bag-body"><div class="bag-name">' + d.name + '</div>' +
        '<div class="bag-desc">' + r.name + ' · 可卖 ' + d.sell + ' 金</div></div>' +
        '<button class="btn primary sell-btn" data-sell="' + U.esc(d.id) + '" title="卖出 ' + d.name + '">卖 ' + d.sell + ' 金</button>' +
      '</div>';
    }).join('');

    const bagHtml = (consumHtml || matsHtml) ? (consumHtml + matsHtml)
      : '<div class="bag-empty">背包空空如也，去击败怪物吧</div>';
    $('#bagGrid').innerHTML = bagHtml;
    $('#bagCount').textContent = drops.length ? '（' + drops.length + ' 件材料）' : '';
  }

  U.openShop = function () {
    renderShop();
    lastFocused = document.activeElement;
    $('#shopModal').hidden = false;
    setTimeout(function () {
      const first = $('#shopModal button:not([aria-disabled="true"])');
      if (first) first.focus();
    }, 60);
  };

  U.closeShop = function () { $('#shopModal').hidden = true; };

  /* ---------- 模态框 ---------- */
  let lastFocused = null; // 打开前焦点，关闭时归还

  /* 简易 focus trap：Tab 循环限制在弹层内，防止焦点逃逸到被遮罩的页面 */
  function trapFocus(modal, e) {
    const focusables = modal.querySelectorAll(
      'button, [href], input:not([type="hidden"]), textarea, select, [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function openTaskModal(id) {
    const form = $('#taskForm');
    form.reset();
    $('#taskId').value = id || '';
    if (id) {
      const t = MB.state.state.tasks.find(function (x) { return x.id === id; });
      if (!t) return;
      $('#taskTitle').value = t.title;
      $('#taskNote').value = t.note || '';
      form.querySelector('input[name="difficulty"][value="' + t.difficulty + '"]').checked = true;
      form.querySelector('input[name="category"][value="' + t.category + '"]').checked = true;
      form.querySelector('input[name="repeat"][value="' + t.repeat + '"]').checked = true;
      $('#taskModalTitle').textContent = '编辑任务';
    } else {
      $('#taskModalTitle').textContent = '讨伐新任务';
      form.querySelector('input[name="difficulty"][value="normal"]').checked = true;
      form.querySelector('input[name="category"][value="focus"]').checked = true;
      form.querySelector('input[name="repeat"][value="once"]').checked = true;
    }
    lastFocused = document.activeElement;
    $('#taskModal').hidden = false;
    setTimeout(function () { $('#taskTitle').focus(); }, 60);
  }

  function openBossModal() {
    const b = MB.state.state.boss;
    lastFocused = document.activeElement;
    $('#bossTitle').value = b.title;
    $('#bossHp').value = b.maxHp;
    $('#bossModal').hidden = false;
    setTimeout(function () { $('#bossTitle').focus(); }, 60);
  }

  U.closeModals = function () {
    $('#taskModal').hidden = true;
    $('#bossModal').hidden = true;
    U.closeShop();
    MB.fx.closeCelebration();
    if (lastFocused && lastFocused.parentNode) { lastFocused.focus(); lastFocused = null; }
  };

  /* ---------- Toast（保留 4 类时长；新增 drop/gold/rage/freeze） ---------- */
  U.toast = function (icon, title, desc, type, borderColor) {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    if (borderColor) el.style.borderLeftColor = borderColor;
    el.innerHTML = '<div class="toast-icon">' + icon + '</div>' +
      '<div class="toast-text"><div class="toast-title">' + U.esc(title) + '</div>' +
      (desc ? '<div class="toast-desc">' + U.esc(desc) + '</div>' : '') + '</div>';
    box.appendChild(el);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(function () { el.classList.add('out'); }, 3300);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3850);
  };

  /* ---------- 一次性事件绑定 ---------- */
  U.bindOnce = function () {
    // 看板：点击（事件委托）+ 拖放
    const board = $('#board');
    board.addEventListener('click', onBoardClick);
    board.addEventListener('dragover', function (e) {
      const col = e.target.closest('.col');
      if (col) { e.preventDefault(); col.classList.add('drag-over'); }
    });
    board.addEventListener('dragleave', function (e) {
      const col = e.target.closest('.col');
      if (col && !col.contains(e.relatedTarget)) col.classList.remove('drag-over');
    });
    board.addEventListener('drop', function (e) {
      const col = e.target.closest('.col');
      if (!col) return;
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = e.dataTransfer.getData('text/plain');
      if (id) MB.app.changeStatus(id, col.dataset.status);
    });

    // 任务表单
    $('#taskForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const f = e.target;
      const title = $('#taskTitle').value.trim();
      if (!title) { $('#taskTitle').focus(); return; }
      const data = {
        title: title,
        note: $('#taskNote').value.trim(),
        difficulty: f.querySelector('input[name="difficulty"]:checked').value,
        category: f.querySelector('input[name="category"]:checked').value,
        repeat: f.querySelector('input[name="repeat"]:checked').value
      };
      const id = $('#taskId').value;
      if (id) { MB.state.updateTask(id, data); } else { MB.state.addTask(data); }
      U.closeModals();
      MB.ui.renderAll();
    });

    // Boss 表单
    $('#bossForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const title = $('#bossTitle').value.trim() || '无名怪物';
      const maxHp = Math.min(2000, Math.max(30, parseInt($('#bossHp').value, 10) || 300));
      const b = MB.state.state.boss;
      const damage = Math.max(0, b.maxHp - b.hp); // 保留本周已造成伤害
      MB.state.updateBoss({ title: title, maxHp: maxHp, hp: Math.max(0, maxHp - damage) });
      U.closeModals();
      MB.ui.renderAll();
    });

    // 关闭模态框：背景点击 / 取消按钮 / Esc
    $$('.modal-backdrop').forEach(function (m) {
      m.addEventListener('click', function (e) { if (e.target === m) U.closeModals(); });
    });
    // 庆典 overlay：点遮罩 = 视为已领取（奖励已在触发时写档）
    const celeb = $('#celebrationOverlay');
    celeb.addEventListener('click', function (e) {
      if (e.target === celeb) { MB.fx.closeCelebration(); restoreFocus(); }
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { U.closeModals(); return; }
      // 金 chip → 商店
      if (e.target.closest('#goldChip')) { U.openShop(); return; }
      // 商店：购买 / 卖出 / 使用
      const buy = e.target.closest('[data-buy]');
      if (buy) {
        const res = MB.state.buy(buy.dataset.buy);
        if (res.ok) {
          MB.ui.renderAll();
          renderShop();
          U.toast(res.item.emoji, '购买成功', res.item.name + ' ×1 · -' + res.item.price + ' 🪙', 'gold');
        }
        // 不 ok（金币不足/达上限）静默：按钮本应已置灰
        return;
      }
      const sell = e.target.closest('[data-sell]');
      if (sell) {
        const res = MB.state.sellDrop(sell.dataset.sell);
        if (res.ok) {
          MB.ui.renderAll();
          renderShop();
          U.toast(res.drop.emoji, '卖出 ' + res.drop.name, '+' + res.drop.sell + ' 🪙', 'gold');
        }
        return;
      }
      const use = e.target.closest('[data-use="potion"]');
      if (use) {
        const res = MB.state.usePotion();
        if (res.ok) {
          MB.ui.renderAll();
          renderShop();
          U.toast('🧪', '恢复 25 HP', '剩余 ×' + res.left, 'gold');
        }
        return;
      }
      // 庆典按钮
      if (e.target.closest('#celebClaim')) {
        const days = $('#celebDays') ? parseInt($('#celebDays').textContent, 10) || 0 : 0;
        MB.fx.closeCelebration();
        restoreFocus();
        U.toast('🪙', '奖励已到账', '连续讨伐 ' + days + ' 天的里程碑奖励已存入钱包', 'gold');
        return;
      }
      if (e.target.closest('#celebShare')) {
        const days = $('#celebDays') ? parseInt($('#celebDays').textContent, 10) || 0 : 0;
        const ok = MB.fx.downloadBattleReport(days);
        if (!ok) {
          const share = $('#celebShare');
          if (share) share.hidden = true;
          U.toast('⚠️', '战报卡生成失败', '浏览器不支持，庆典奖励不受影响');
        }
        return;
      }
      // 声音开关
      if (e.target.closest('#soundBtn')) {
        const s = MB.state.state;
        s.settings.sound = !s.settings.sound;
        MB.state.save();
        const btn = $('#soundBtn');
        btn.textContent = s.settings.sound ? '🔊' : '🔇';
        btn.setAttribute('aria-pressed', s.settings.sound ? 'true' : 'false');
        return;
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') U.closeModals();
      if (e.key === 'Tab') {
        if (!$('#taskModal').hidden) trapFocus($('#taskModal'), e);
        else if (!$('#bossModal').hidden) trapFocus($('#bossModal'), e);
        else if (!$('#shopModal').hidden) trapFocus($('#shopModal'), e);
        else if (!$('#celebrationOverlay').hidden) trapFocus($('#celebrationOverlay'), e);
      }
    });

    // 页脚：导出 / 导入 / 重置
    $('#exportBtn').addEventListener('click', function () {
      const blob = new Blob([MB.state.export()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'monster-board-backup-' + MB.game.todayStr() + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
    });
    $('#importBtn').addEventListener('click', function () { $('#importFile').click(); });
    $('#importFile').addEventListener('change', function (e) {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          MB.state.import(String(reader.result));
          MB.ui.renderAll();
          U.toast('📥', '导入成功', '存档已恢复');
        } catch (err) {
          alert('导入失败：' + err.message);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    $('#resetBtn').addEventListener('click', function () {
      if (confirm('确定重置全部存档？所有任务、经验与成就将清空。')) {
        if (confirm('再次确认：真的要清空吗？此操作不可恢复。')) {
          MB.state.reset();
          MB.ui.renderAll();
          U.toast('🧹', '存档已重置', '新的冒险开始了');
        }
      }
    });
  };

  function restoreFocus() {
    if (lastFocused && lastFocused.parentNode) { lastFocused.focus(); lastFocused = null; }
  }

  function onBoardClick(e) {
    if (e.target.closest('#addTaskBtn')) { openTaskModal(); return; }
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const card = btn.closest('.card');
    const id = card && card.dataset.id;
    if (!id) return;
    const act = btn.dataset.act;
    if (act === 'edit') { openTaskModal(id); return; }
    if (act === 'del') {
      if (confirm('确定删除该任务？删除后无法恢复。')) MB.app.deleteTask(id);
      return;
    }
    MB.app.changeStatus(id, act);
  }
})();
