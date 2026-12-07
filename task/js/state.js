/* state.js — 数据模型、localStorage 持久化、每日/每周重置、任务与击杀操作
 * 存储键：monsterBoard.v1（不变）
 * 事件：on/emit（'kill' 由 app.js 订阅；'milestone'/'bagFold' 同步事件；
 *       跨天 rollover 产生的 'freeze'/'rageStrike' 走 pendingEvents 队列，由 app.js 初始化后 drain）
 * v2.0：normalize(s) 存档兼容、金币经济、玩家 HP、Boss 怒气、护肝符、连击里程碑
 */
(function () {
  'use strict';
  window.MB = window.MB || {}; // 全局命名空间守卫
  const S = {};
  const KEY = 'monsterBoard.v1';
  const BOSS_BONUS_XP = 200; // 击败本周 Boss 的额外奖励 XP

  /* 玩家当前等级 */
  const levelOf = function () { return MB.game.levelFromXp(S.state.player.xp); };

  function defaults() {
    return {
      version: 1,
      lastLoadDate: MB.game.todayStr(),
      player: {
        xp: 0,
        totalKills: 0,
        attrs: { focus: 0, body: 0, study: 0, create: 0 },
        streak: { current: 0, best: 0, lastKillDate: null, chainStart: null },
        hp: 50,
        maxHp: 50,
        lowMorale: false,
        milestoneCelebrated: []
      },
      tasks: [],
      boss: {
        title: '深渊领主',
        maxHp: 300,
        hp: 300,
        weeklyKey: MB.game.isoWeekKey(),
        defeatedAt: null,
        rage: 0
      },
      achievements: {},
      history: {}, // 'YYYY-MM-DD' → { kills, xp, frozen? }
      economy: {
        gold: 0,
        items: { talisman: 0, rage: 0, potion: 0, luck: 0 },
        drops: [] // { id, rarity, emoji, name, sell, gotAt }
      },
      settings: { sound: true }
    };
  }

  /* ---------- 存档 normalize（load 与 import 共用；旧档缺字段全部补默认值） ---------- */
  function normalize(s) {
    const g = MB.game;
    const d = defaults();
    if (!s || typeof s !== 'object') return defaults();
    const rawHadHp = !!(s.player && typeof s.player.hp === 'number' && !isNaN(s.player.hp));
    Object.keys(d).forEach(function (k) { if (s[k] === undefined) s[k] = d[k]; });
    // player 顶层
    Object.keys(d.player).forEach(function (k) { if (s.player[k] === undefined) s.player[k] = d.player[k]; });
    if (!s.player.attrs) s.player.attrs = { focus: 0, body: 0, study: 0, create: 0 };
    g.CAT_KEYS.forEach(function (k) { if (s.player.attrs[k] === undefined) s.player.attrs[k] = 0; });
    if (!s.player.streak) s.player.streak = { current: 0, best: 0, lastKillDate: null, chainStart: null };
    ['current', 'best'].forEach(function (k) {
      if (typeof s.player.streak[k] !== 'number' || isNaN(s.player.streak[k])) s.player.streak[k] = 0;
    });
    if (s.player.streak.lastKillDate === undefined) s.player.streak.lastKillDate = null;
    if (s.player.streak.chainStart === undefined) s.player.streak.chainStart = null;
    if (!Array.isArray(s.player.milestoneCelebrated)) s.player.milestoneCelebrated = [];
    if (typeof s.player.lowMorale !== 'boolean') s.player.lowMorale = false;
    // HP：maxHp 恒等于等级定义式（G3，自愈旧档）；旧档缺 hp 时按满血补
    const lv = g.levelFromXp(s.player.xp || 0);
    s.player.maxHp = g.maxHpFor(lv);
    if (!rawHadHp) s.player.hp = s.player.maxHp;
    s.player.hp = Math.max(0, Math.min(s.player.maxHp, s.player.hp));
    // boss.rage
    if (!s.boss) s.boss = d.boss;
    if (typeof s.boss.rage !== 'number' || isNaN(s.boss.rage)) s.boss.rage = 0;
    s.boss.rage = Math.max(0, Math.min(MB.game.ECON.rageMax, s.boss.rage));
    // economy
    if (!s.economy || typeof s.economy !== 'object') s.economy = d.economy;
    if (typeof s.economy.gold !== 'number' || isNaN(s.economy.gold)) s.economy.gold = 0;
    if (!s.economy.items || typeof s.economy.items !== 'object') s.economy.items = { talisman: 0, rage: 0, potion: 0, luck: 0 };
    ['talisman', 'rage', 'potion', 'luck'].forEach(function (k) {
      if (typeof s.economy.items[k] !== 'number' || isNaN(s.economy.items[k])) s.economy.items[k] = 0;
    });
    if (!Array.isArray(s.economy.drops)) s.economy.drops = [];
    // settings
    if (!s.settings || typeof s.settings !== 'object') s.settings = { sound: true };
    if (typeof s.settings.sound !== 'boolean') s.settings.sound = true;
    // 任务对象补新字段（旧任务缺字段可正常运行）
    (s.tasks || []).forEach(function (t) {
      if (t.gainedXp === undefined) t.gainedXp = null;
      if (t.gainedGold === undefined) t.gainedGold = null;
      if (t.dropId === undefined) t.dropId = null;
      if (t.crit === undefined) t.crit = false;
      if (t.lastDoneDate === undefined) {
        // 旧档已完成的任务用 doneAt 反推（保守：让「昨日完成」语义可被怒气统计正确识别）
        t.lastDoneDate = t.doneAt ? g.todayStr(new Date(t.doneAt)) : null;
      }
    });
    // history 天对象允许 frozen 字段，不做结构改写
    return s;
  }

  /* 简易发布订阅 */
  const listeners = {};
  S.on = function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); };
  S.emit = function (ev, data) { (listeners[ev] || []).forEach(function (fn) { try { fn(data); } catch (e) { console.error(e); } }); };

  /* rollover 期间页面尚未订阅事件：先入队，app.js 初始化后 drain */
  S.pendingEvents = [];
  S.drainPending = function () {
    const out = S.pendingEvents.slice();
    S.pendingEvents.length = 0;
    return out;
  };

  S.load = function () {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || s.version !== 1 || !s.player) s = defaults();
    S.state = normalize(s);
    rollover();
    return S.state;
  };

  /* ---------- Boss 嘲讽一击（rage ≥ 3，惩罚只落在玩家侧，Boss 不回血） ---------- */
  function rageStrike() {
    const s = S.state;
    const g = MB.game;
    s.boss.rage = Math.max(0, s.boss.rage - 3);
    s.player.hp = Math.max(0, s.player.hp - g.ECON.rageStrikeDamage);
    if (s.player.hp === 0) s.player.lowMorale = true;
    S.pendingEvents.push({ type: 'rageStrike', damage: g.ECON.rageStrikeDamage, rageLeft: s.boss.rage });
  }

  /* ---------- 护肝符结算（rollover 内定稿顺序：先护肝符、后怒气，两者独立） ---------- */
  function talismanCheck(yKey) {
    const s = S.state;
    const hy = s.history[yKey] || (s.history[yKey] = { kills: 0, xp: 0 });
    const hadKill = (hy.kills || 0) > 0;
    if (hadKill || hy.frozen === true) return;
    // 零连击（current === 0）时不消耗、不写 frozen、不发 toast——避免无谓烧符
    if (!(s.player.streak.current > 0)) return;
    if ((s.economy.items.talisman || 0) <= 0) return;
    s.economy.items.talisman -= 1;
    hy.frozen = true;
    S.pendingEvents.push({ type: 'freeze', day: yKey });
  }

  /* 每次打开页面时执行：跨天时重置每日任务 + 护肝符/怒气结算 + Boss 每周重置 */
  function rollover() {
    const s = S.state, g = MB.game;
    const today = g.todayStr();
    if (s.lastLoadDate !== today) {
      // 仅在真正跨天时重置每日循环任务，同一天内多次刷新不受影响
      s.tasks.forEach(function (t) {
        if (t.repeat === 'daily' && t.status === 'done') { t.status = 'todo'; t.doneAt = null; }
      });
      // 1) 护肝符：昨日无击杀且未冻结 且 存在在途连击 且 持有 > 0
      talismanCheck(g.yesterdayStr());
      // 2) 怒气：统计昨日漏做的每日循环任务（createdAt 早于昨日零点 且 昨日未完成）
      let missed = 0;
      const yZero = new Date(); yZero.setDate(yZero.getDate() - 1); yZero.setHours(0, 0, 0, 0);
      const yKey = g.yesterdayStr();
      s.tasks.forEach(function (t) {
        if (t.repeat === 'daily' && t.createdAt < yZero.getTime() && t.lastDoneDate !== yKey) missed += 1;
      });
      s.boss.rage = Math.min(g.ECON.rageMax, (s.boss.rage || 0) + Math.min(g.ECON.ragePerDayMax, missed));
    }
    const wk = g.isoWeekKey();
    if (s.boss.weeklyKey !== wk) {
      s.boss.weeklyKey = wk;
      s.boss.hp = s.boss.maxHp;
      s.boss.defeatedAt = null;
      s.boss.rage = 0; // 怒气随 Boss 每周重置一起清零
    }
    // 3) 怒气 ≥ 3 → 嘲讽一击（放在每周重置之后：新一周怒气已清零则不触发）
    if (s.boss.rage >= 3) rageStrike();
    s.lastLoadDate = today;
    recomputeStreak(); // 覆盖「隔天打开页面」路径：先重算连击（含庆典周期重建判定）
    S.save();
  }

  S.save = function () {
    try { localStorage.setItem(KEY, JSON.stringify(S.state)); }
    catch (e) { console.error('save failed', e); }
  };

  /* ---------- 任务操作 ---------- */
  S.addTask = function (data) {
    const t = {
      id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title: data.title,
      note: data.note || '',
      difficulty: data.difficulty,
      category: data.category,
      status: 'todo',
      repeat: data.repeat === 'daily' ? 'daily' : 'once',
      createdAt: Date.now(),
      doneAt: null,
      gainedXp: null,
      gainedGold: null,
      dropId: null,
      crit: false,
      lastDoneDate: null
    };
    S.state.tasks.unshift(t);
    S.save();
    return t;
  };

  S.updateTask = function (id, patch) {
    const t = S.state.tasks.find(function (x) { return x.id === id; });
    if (t) Object.assign(t, patch);
    S.save();
    return t;
  };

  S.deleteTask = function (id) {
    S.state.tasks = S.state.tasks.filter(function (x) { return x.id !== id; });
    S.save();
  };

  /* 状态流转：todo ↔ doing ↔ done。进入 done 记一次击杀；退出 done 回滚 */
  S.setStatus = function (id, status) {
    const t = S.state.tasks.find(function (x) { return x.id === id; });
    if (!t) return null;
    if (status === 'done' && t.status !== 'done') {
      t.status = 'done';
      t.doneAt = Date.now();
      recordKill(t);
    } else if (t.status === 'done' && status !== 'done') {
      revertKill(t);
      t.status = status;
      t.doneAt = null;
    } else {
      t.status = status;
    }
    S.save();
    return t;
  };

  /* ---------- 背包 ---------- */
  function addDrop(s, drop) {
    if (s.economy.drops.length >= MB.game.ECON.bagCap) {
      // 背包满：该件折成等值金币
      s.economy.gold += drop.sell;
      S.emit('bagFold', { name: drop.name, emoji: drop.emoji, gold: drop.sell });
      return;
    }
    s.economy.drops.push(drop);
  }

  /* ---------- 击杀结算（G1 统一结算管线，顺序定死） ---------- */
  function recordKill(t) {
    const s = S.state, g = MB.game;
    const baseXp = g.DIFF[t.difficulty] ? g.DIFF[t.difficulty].xp : 10;
    const baseGold = g.ECON.goldPerDifficulty[t.difficulty] || g.ECON.goldPerDifficulty.normal;
    const today = g.todayStr();
    const lvBefore = levelOf();

    // ① 掷暴击
    const isCrit = Math.random() < g.critChance(lvBefore);
    // ② XP：药剂乘在暴击之后、单次舍入之前，全公式只舍入一次
    const potionUsed = (s.economy.items.rage || 0) > 0;
    const gainedXp = Math.round(baseXp * (isCrit ? g.critMult(lvBefore) : 1) * (potionUsed ? 2 : 1));
    // ③ 消耗药剂：每杀至多 1 个、倍率固定 ×2 不叠加
    if (potionUsed) s.economy.items.rage -= 1;
    // ④ 金币：连击参数取截至昨日（写入今日 history 之前读取，本次击杀不计入自身加成）
    recomputeStreak(); // 与旧版 state.js:142 调用点一致：此刻今日 history 尚未写入
    const streakDays = s.player.streak.current || 0;
    const lowMorale = !!s.player.lowMorale;
    const hasLuck = (s.economy.items.luck || 0) > 0;
    const gainedGold = Math.round(baseGold * (isCrit ? g.critMult(lvBefore) : 1) *
      g.streakBonus(streakDays) * (lowMorale ? 0.5 : 1));
    // ⑤ 掉落：同样吃 streakBonus / 幸运 / lowMorale
    const drop = g.rollDrop(streakDays, hasLuck, lowMorale);

    // ⑥ 记账
    s.player.xp += gainedXp;
    s.player.totalKills += 1;
    s.player.attrs[t.category] = (s.player.attrs[t.category] || 0) + 1;
    const h = s.history[today] || (s.history[today] = { kills: 0, xp: 0 });
    h.kills += 1;
    h.xp += gainedXp;
    t.gainedXp = gainedXp;
    t.gainedGold = gainedGold;
    t.dropId = drop ? drop.id : null; // 撤销对账依据：背包满折现件 findIndex 找不到、自然跳过（规格 G1 边缘②）
    t.crit = isCrit;
    t.lastDoneDate = today;
    s.economy.gold += gainedGold;
    if (drop) addDrop(s, drop);

    // Boss 承受等量（实际所得）经验伤害（仅本周且未被击败时）
    const b = s.boss;
    let bossDefeated = false;
    if (b.weeklyKey === g.isoWeekKey() && !b.defeatedAt) {
      b.hp = Math.max(0, b.hp - gainedXp);
      if (b.hp === 0) {
        b.defeatedAt = Date.now();
        bossDefeated = true;
      }
    }
    if (bossDefeated) {
      s.player.xp += BOSS_BONUS_XP;
      h.xp += BOSS_BONUS_XP;
      s.economy.gold += g.ECON.bossBonusGold;
    }

    // 击杀回血 +6；士气低落被击杀解除（回不到 30% 也照常解除）
    s.player.hp = Math.min(s.player.maxHp, s.player.hp + g.ECON.killHeal);
    if (s.player.lowMorale) {
      s.player.lowMorale = false;
      s.player.hp = Math.min(s.player.maxHp, Math.max(s.player.hp, Math.ceil(s.player.maxHp * 0.3)));
    }

    // 升级（多级连升）：maxHp 按定义式重算，hp + 5×Δlv
    const lvAfter = levelOf();
    if (lvAfter > lvBefore) {
      s.player.maxHp = g.maxHpFor(lvAfter);
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + 5 * (lvAfter - lvBefore));
    }

    const newAch = g.checkAchievements(s, { epicKill: t.difficulty === 'epic', bossKill: bossDefeated });
    recomputeStreak();
    maybeCelebrate();

    // ⑦ 事件：payload 用实际所得（toast/跳字/记录三处一致）
    S.emit('kill', {
      task: t,
      xp: gainedXp,
      baseXp: baseXp,
      gainedGold: gainedGold,
      gold: gainedGold,
      isCrit: isCrit,
      potionUsed: potionUsed,
      drop: drop || null,
      level: { from: lvBefore, to: lvAfter },
      levelUp: lvAfter > lvBefore,
      bossDefeated: bossDefeated,
      newAch: newAch
    });
  }

  /* 撤销击败：按击杀时记录的 gainedXp/gainedGold/dropId 全额退还；已耗药剂不返还 */
  function revertKill(t) {
    const s = S.state, g = MB.game;
    const gainedXp = (t.gainedXp != null) ? t.gainedXp : (g.DIFF[t.difficulty] ? g.DIFF[t.difficulty].xp : 10);
    const gainedGold = (t.gainedGold != null) ? t.gainedGold : 0;
    const today = g.todayStr();

    s.player.xp = Math.max(0, s.player.xp - gainedXp);
    s.player.totalKills = Math.max(0, s.player.totalKills - 1);
    s.player.attrs[t.category] = Math.max(0, (s.player.attrs[t.category] || 0) - 1);

    const h = s.history[today];
    if (h) {
      h.kills = Math.max(0, h.kills - 1);
      h.xp = Math.max(0, h.xp - gainedXp);
    }
    s.economy.gold = Math.max(0, s.economy.gold - gainedGold);
    // 掉落：材料若已不在背包（被卖出/折现），只退 XP 与金币，不动材料
    if (t.dropId) {
      const idx = s.economy.drops.findIndex(function (d) { return d.id === t.dropId; });
      if (idx >= 0) s.economy.drops.splice(idx, 1);
    }

    // HP 回血 +6 反向扣除
    s.player.hp = Math.max(0, s.player.hp - g.ECON.killHeal);

    const b = s.boss;
    if (b.weeklyKey === g.isoWeekKey() && !b.defeatedAt) {
      b.hp = Math.min(b.maxHp, b.hp + gainedXp);
    }
    t.lastDoneDate = null;
    t.crit = false;
    t.gainedXp = null;
    t.gainedGold = null;
    t.dropId = null;
    recomputeStreak();
  }

  /* 从 history 重算连击（计入条件 = kills>0 || frozen===true）
   * lastKillDate = 链条最新一天（只在首次计数时赋值，不得逐次覆盖——存量 bug 修正）；
   * chainStart = 链条最早一天（接手旧 last 语义，G4 周期判定用） */
  function recomputeStreak() {
    const s = S.state, g = MB.game;
    const oldChainStart = s.player.streak.chainStart || null;
    const d = new Date();
    let cur = 0, newest = null, chainStart = null;
    // 今天还没有击杀（也没有冻结）时，从昨天起算（连击延续）
    const hToday = s.history[g.todayStr()];
    if (!(hToday && (hToday.kills > 0 || hToday.frozen === true))) d.setDate(d.getDate() - 1);
    for (let i = 0; i < 400; i++) {
      const h = s.history[g.todayStr(d)];
      if (h && (h.kills > 0 || h.frozen === true)) {
        cur += 1;
        if (newest === null) newest = g.todayStr(d); // 首个计入日 = 链条最新一天
        chainStart = g.todayStr(d);                  // 循环结束时的最后赋值 = 链条最早一天
        d.setDate(d.getDate() - 1);
      } else break;
    }
    s.player.streak.current = cur;
    s.player.streak.best = Math.max(s.player.streak.best || 0, cur);
    s.player.streak.lastKillDate = newest;
    s.player.streak.chainStart = cur > 0 ? chainStart : null;
    // G4 周期重建判定：① cur===0；② 新起点日晚于旧 chainStart（视为新周期，已庆祝状态作废）
    const celebrated = s.player.milestoneCelebrated || [];
    const newStart = s.player.streak.chainStart;
    let clearCycle = (cur === 0) ||
      (oldChainStart !== null && newStart !== null && newStart > oldChainStart);
    if (clearCycle && celebrated.length) {
      s.player.milestoneCelebrated = [];
    }
  }

  /* ---------- G4 连击里程碑（首次达到阈值且当前周期未庆祝 → 庆典 + 金币） ---------- */
  function maybeCelebrate() {
    const s = S.state, g = MB.game;
    const cur = g.effectiveStreak(s);
    const celebrated = s.player.milestoneCelebrated || [];
    const newly = g.ECON.milestones.filter(function (m) {
      return cur >= m.days && celebrated.indexOf(m.days) < 0;
    });
    if (!newly.length) return;
    newly.forEach(function (m) { celebrated.push(m.days); });
    const gold = newly.reduce(function (a, m) { return a + m.gold; }, 0);
    s.player.milestoneCelebrated = celebrated;
    s.economy.gold += gold;
    S.emit('milestone', { days: newly[0].days, gold: gold, all: newly.map(function (m) { return m.days; }) });
  }

  /* ---------- 商店 / 背包 ---------- */
  S.buy = function (itemId) {
    const s = S.state, g = MB.game;
    const item = g.SHOP.find(function (i) { return i.id === itemId; });
    if (!item) return { ok: false, reason: 'unknown' };
    const have = s.economy.items[itemId] || 0;
    if (item.unique && have > 0) return { ok: false, reason: 'owned' };
    if (have >= item.cap) return { ok: false, reason: 'cap' };
    if (s.economy.gold < item.price) return { ok: false, reason: 'poor' };
    s.economy.gold -= item.price;
    s.economy.items[itemId] = have + 1;
    S.save();
    return { ok: true, item: item, goldLeft: s.economy.gold };
  };

  S.sellDrop = function (dropId) {
    const s = S.state;
    const idx = s.economy.drops.findIndex(function (d) { return d.id === dropId; });
    if (idx < 0) return { ok: false, reason: 'missing' };
    const d = s.economy.drops[idx];
    s.economy.drops.splice(idx, 1);
    s.economy.gold += d.sell;
    S.save();
    return { ok: true, drop: d, goldLeft: s.economy.gold };
  };

  /* 治疗药水（唯一手动消耗品）：+25 HP 且解除士气低落；HP 满时禁用 */
  S.usePotion = function () {
    const s = S.state;
    if ((s.economy.items.potion || 0) <= 0) return { ok: false, reason: 'none' };
    if (s.player.hp >= s.player.maxHp) return { ok: false, reason: 'full' };
    s.economy.items.potion -= 1;
    s.player.hp = Math.min(s.player.maxHp, s.player.hp + MB.game.ECON.potionHeal);
    s.player.lowMorale = false;
    S.save();
    return { ok: true, hp: s.player.hp, maxHp: s.player.maxHp, left: s.economy.items.potion };
  };

  /* ---------- Boss ---------- */
  S.updateBoss = function (patch) {
    Object.assign(S.state.boss, patch);
    S.save();
  };

  /* ---------- 存档导入导出/重置 ---------- */
  S.export = function () { return JSON.stringify(S.state, null, 2); };

  S.import = function (json) {
    const s = JSON.parse(json); // 可能抛异常
    if (!s || s.version !== 1 || !s.player || !Array.isArray(s.tasks)) {
      throw new Error('不是有效的打怪升级存档文件');
    }
    S.state = normalize(s);
    S.save();
    rollover();
    return S.state;
  };

  S.reset = function () {
    localStorage.removeItem(KEY);
    S.state = defaults();
    S.save();
    return S.state;
  };

  MB.state = S;
})();
