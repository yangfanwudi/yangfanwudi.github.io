/* app.js — 入口：装载存档、订阅击杀事件、全局操作（changeStatus/deleteTask）
 * v2.0：done 路径拆分——setStatus（写档）立即执行，renderAll 延迟到浮层 250ms 处；
 * kill toast 用实际所得 XP（e.xp）；掉落/里程碑/护肝符/怒气事件 → Toast 与动效。
 */
(function () {
  'use strict';
  window.MB = window.MB || {}; // 全局命名空间守卫

  const App = {};
  MB.app = App;

  let lastKill = null;          // 最近一次 kill payload（fx 与庆典排队用）

  App.changeStatus = function (id, status) {
    if (status !== 'done') {
      // todo/doing 流转仍即时渲染
      const s = MB.state.state;
      const t0 = s.tasks.find(function (x) { return x.id === id; });
      const wasDone = !!(t0 && t0.status === 'done'); // done→todo 才是「撤销击败」（有退还）
      const backXp = t0 ? (t0.gainedXp != null ? t0.gainedXp : (MB.game.DIFF[t0.difficulty] ? MB.game.DIFF[t0.difficulty].xp : 10)) : 0;
      const card = document.querySelector('#board .card[data-id="' + cssEscape(id) + '"]');
      const t = MB.state.setStatus(id, status);
      if (t) {
        if (wasDone) {
          // 撤销跳字（B10）：灰色 −X XP 原地淡入淡出；REDUCE 时仅 toast
          MB.fx.undoFloat(card, backXp);
          if (MB.fx.reduced()) {
            MB.ui.toast('↩', '已撤销', '退还 ' + backXp + ' XP（已耗药剂不返还）');
          }
        }
        MB.ui.renderAll();
      }
      return;
    }
    // done：写档立即、渲染延迟（规格 3.3 / 动效 B）
    const s = MB.state.state;
    const t = s.tasks.find(function (x) { return x.id === id; });
    if (!t || t.status === 'done') return; // 连点第二次落在已 done 状态上：无效果不双计
    const card = document.querySelector('#board .card[data-id="' + cssEscape(id) + '"]');
    lastKill = null;
    const info = MB.state.setStatus(id, 'done'); // 内部同步 emit 'kill' → lastKill 已填充
    if (!info) return;
    MB.fx.killSequence(card, lastKill, function () {
      // 解锁金光（C3）：先登记（level.from→to 跨过 eq.lv 的装备 + 本次新成就），随本次渲染消费
      MB.ui.markUnlock({
        levelFrom: lastKill ? lastKill.level.from : null,
        levelTo: lastKill ? lastKill.level.to : null,
        achvIds: lastKill ? (lastKill.newAch || []).map(function (a) { return a.id; }) : []
      });
      MB.ui.renderAll();
      // 击杀回血微光（B9）与速报条 flash（3.4）
      MB.fx.healGlow();
      MB.ui.flashTotals();
    });
  };

  App.deleteTask = function (id) {
    MB.state.deleteTask(id);
    MB.ui.renderAll();
  };

  function cssEscape(v) {
    return (window.CSS && CSS.escape) ? CSS.escape(v) : String(v).replace(/["\\\]]/g, '\\$&');
  }

  /* 击杀事件 → Toast（数值三处一致：跳字 / kill toast / XP 都用实际所得 e.xp） */
  MB.state.on('kill', function (e) {
    lastKill = e;
    const d = MB.game.DIFF[e.task.difficulty] || MB.game.DIFF.normal;
    MB.ui.toast('<img class="t-img" src="' + d.icon + '" alt="" width="34" height="34">',
      '+' + e.xp + ' XP', '击败了「' + e.task.title + '」' + (e.isCrit ? ' · 💥 暴击' : ''), 'kill');
    // 音效：hit 随本日击杀数升调；暴击换 crit 音
    const todayKills = ((MB.state.state.history[MB.game.todayStr()] || {}).kills) || 0;
    try {
      if (e.isCrit) MB.sfx.crit(todayKills); else MB.sfx.hit(todayKills);
    } catch (err) { /* 无声可玩 */ }
    // 掉落 toast：图标=材料 emoji，标题「获得 稀有 · 夜露」，副题「背包可卖 20 金」，左边框按稀有度色
    if (e.drop) {
      const r = MB.game.RARITY[e.drop.rarity] || MB.game.RARITY.common;
      MB.ui.toast(e.drop.emoji, '获得 ' + r.name + ' · ' + e.drop.name,
        '背包可卖 ' + e.drop.sell + ' 金', 'drop', r.color);
    }
    (e.newAch || []).forEach(function (a) {
      MB.ui.toast(a.emoji, '成就解锁 · ' + a.name, a.desc, 'achv');
    });
    if (e.bossDefeated) {
      MB.ui.toast('🏰', 'Boss 已被击败！', '额外奖励 +200 XP · +' + MB.game.ECON.bossBonusGold + ' 🪙', 'boss');
      MB.fx.bossConfetti(document.getElementById('bossBanner'));
      try { MB.sfx.bossDefeat(); } catch (err) { /* 无声可玩 */ }
    }
    if (e.levelUp) {
      MB.ui.toast('🎉', '升级到 Lv ' + e.level.to,
        '获得称号「' + MB.game.titleFor(e.level.to) + '」', 'level');
      try { MB.sfx.levelup(); } catch (err) { /* 无声可玩 */ }
    }
  });

  /* 背包满折现（G2） */
  MB.state.on('bagFold', function (e) {
    MB.ui.toast('🎒', '背包已满，材料折现 ' + e.gold + ' 金', e.emoji + ' ' + e.name + ' 已折成金币', 'gold');
  });

  /* 连击里程碑：庆典与 Boss 击败同帧时排队——Boss 双侧彩带优先，庆典延迟 800ms 弹出 */
  MB.state.on('milestone', function (e) {
    const delay = (lastKill && lastKill.bossDefeated) ? 800 : 500;
    setTimeout(function () {
      MB.fx.showCelebration(e.days, e.gold);
    }, delay);
  });

  /* rollover 产生的排队事件（页面尚未订阅时入队，初始化后 drain） */
  function handleDeferred(ev) {
    if (!ev) return;
    if (ev.type === 'freeze') {
      MB.ui.toast('🧊', '护肝符生效，昨日连击被守护', '昨日漏做已冻结，连击延续', 'freeze');
      try { MB.sfx.freeze(); } catch (err) { /* 无声可玩 */ }
    } else if (ev.type === 'rageStrike') {
      MB.ui.toast('💀', 'Boss 嘲讽一击！-' + ev.damage + ' HP', '漏做日常积攒的怒气爆发了', 'rage');
      MB.fx.rageBurst();
      // 怒气段逐格熄灭（stagger 70ms）：本次烧掉 3 格
      MB.fx.rageExtinguish(ev.rageLeft, ev.rageLeft + 3);
      try { MB.sfx.rageStrike(); } catch (err) { /* 无声可玩 */ }
    }
  }

  window.addEventListener('DOMContentLoaded', function () {
    MB.state.load();
    MB.ui.bindOnce();
    MB.ui.renderAll();
    // rollover 期间的护肝符/嘲讽一击：toast + 动效（状态已在 load 内写档）
    MB.state.drainPending().forEach(handleDeferred);
    // 载入时补算成就（连击/等级/全能等），跨天打开时可能达成
    const got = MB.game.checkAchievements(MB.state.state, {});
    if (got.length) {
      MB.state.save();
      got.forEach(function (a) {
        MB.ui.toast(a.emoji, '成就解锁 · ' + a.name, a.desc, 'achv');
      });
      MB.ui.renderAll();
    }
  });
})();
