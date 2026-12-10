/* game.js — 游戏化规则（纯函数与常量，无 DOM、无存储）
 * 内容：难度/类别/重复规则、等级与称号公式、装备、成就、日期工具
 * v2.0 新增：暴击/连击加成、掉落与材料池、勇者商店商品表、经济常量（G.ECON）
 * 借鉴声明：暴击/连击/掉落/怒气为思路借鉴（HabitRPG GPL-3.0，仅概念未抄代码，公式按等级重新设计）
 */
(function () {
  'use strict';
  window.MB = window.MB || {}; // 全局命名空间守卫（首个加载的脚本负责创建）
  const G = {};

  /* 难度 → 怪物形象与经验值（图标用降采样 WebP，显示尺寸 46px 框 @2x=92px） */
  G.DIFF = {
    easy:   { name: '简单', xp: 10, icon: 'assets/icons/monster-easy.webp',   cls: 'diff-easy' },
    normal: { name: '普通', xp: 20, icon: 'assets/icons/monster-normal.webp', cls: 'diff-normal' },
    hard:   { name: '困难', xp: 40, icon: 'assets/icons/monster-hard.webp',   cls: 'diff-hard' },
    epic:   { name: '史诗', xp: 80, icon: 'assets/icons/monster-epic.webp',   cls: 'diff-epic' }
  };

  /* 任务类别 → 四维属性 */
  G.CATS = {
    focus:  { name: '专注', emoji: '🎯' },
    body:   { name: '体魄', emoji: '💪' },
    study:  { name: '学识', emoji: '📚' },
    create: { name: '创造', emoji: '✨' }
  };
  G.CAT_KEYS = ['focus', 'body', 'study', 'create'];

  G.REPEAT = { once: '仅一次', daily: '每日循环' };

  /* ---------- 经济常量（G2/G3/G4 全部数值集中于此，调参只改这里） ---------- */
  G.ECON = {
    goldPerDifficulty: { easy: 2, normal: 4, hard: 8, epic: 16 }, // 基础金币/击杀
    bossBonusGold: 30,      // 击败本周 Boss 额外金币
    killHeal: 6,            // 每次击杀回血
    potionHeal: 25,         // 治疗药水回血
    rageStrikeDamage: 12,   // Boss 嘲讽一击伤害
    ragePerDayMax: 2,       // 单日怒气上限
    rageMax: 5,             // 怒气槽总格数
    bagCap: 60,             // 背包材料上限（超出折现）
    dropBaseRate: 0.30,     // 掉落基础率
    dropRateCap: 0.75,      // 掉落率硬上限（当前参数实际最高 ≈0.43 不可达，仅防未来调参失控）
    milestones: [           // 连击里程碑（Duolingo 四档节奏）
      { days: 7, gold: 30 },
      { days: 21, gold: 80 },
      { days: 30, gold: 150 },
      { days: 100, gold: 400 }
    ]
  };

  /* ---------- G1 暴击与连击（纯函数） ---------- */
  G.critChance  = function (lv) { return Math.min(0.30, 0.08 + lv * 0.008); }; // Lv1≈8.8%，Lv10≈16%，上限30%
  G.critMult    = function (lv) { return Math.min(2.5, 1.5 + lv * 0.05);   }; // Lv1=1.55，Lv10=2.0，上限2.5
  G.streakBonus = function (days) { return 1 + Math.min(30, Math.max(0, days)) / 100; }; // 1.00–1.30

  /* ---------- G2 材料池与掉落 ---------- */
  G.RARITY = {
    common: { name: '普通', color: '#9ca3af' },
    rare:   { name: '稀有', color: '#3b82f6' },
    epic:   { name: '史诗', color: '#8b5cf6' },
    legend: { name: '传说', color: '#f59e0b' }
  };
  G.MATERIALS = {
    common: [
      { emoji: '🌰', name: '橡果',     sell: 8 },
      { emoji: '🧶', name: '粗糙毛线', sell: 8 },
      { emoji: '🦴', name: '碎骨',     sell: 8 }
    ],
    rare: [
      { emoji: '💧', name: '夜露', sell: 20 },
      { emoji: '🦷', name: '狼牙', sell: 20 }
    ],
    epic: [
      { emoji: '🔮', name: '紫晶', sell: 50 },
      { emoji: '🔥', name: '余烬', sell: 50 }
    ],
    legend: [
      { emoji: '🐲', name: '龙鳞',     sell: 120 },
      { emoji: '👑', name: '王冠碎片', sell: 120 }
    ]
  };
  /* 掷一次掉落：返回材料对象或 null（稀有度 普通55/稀有27/史诗13/传说5） */
  G.rollDrop = function (streakDays, hasLuck, lowMorale) {
    const rate = Math.min(G.ECON.dropRateCap, G.ECON.dropBaseRate * G.streakBonus(streakDays) *
      (hasLuck ? 1.1 : 1) * (lowMorale ? 0.5 : 1));
    if (Math.random() >= rate) return null;
    const r = Math.random() * 100;
    let rarity;
    if (r < 55) rarity = 'common';
    else if (r < 82) rarity = 'rare';
    else if (r < 95) rarity = 'epic';
    else rarity = 'legend';
    const pool = G.MATERIALS[rarity];
    const m = pool[Math.floor(Math.random() * pool.length)];
    return {
      id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      rarity: rarity, emoji: m.emoji, name: m.name, sell: m.sell, gotAt: Date.now()
    };
  };

  /* ---------- G2 勇者商店商品表 ---------- */
  G.SHOP = [
    { id: 'talisman', emoji: '🧊', name: '护肝符',   price: 80,  cap: 2,
      desc: '漏做日常的当天自动消耗，连击不断', auto: true },
    { id: 'rage',     emoji: '⚡', name: '狂暴药剂', price: 50,  cap: 3,
      desc: '下一次击杀 XP ×2；每杀自动消耗 1 个', auto: true },
    { id: 'potion',   emoji: '🧪', name: '治疗药水', price: 40,  cap: 5,
      desc: '恢复 25 HP，并解除士气低落' },
    { id: 'luck',     emoji: '🍀', name: '幸运护符', price: 120, cap: 1, unique: true,
      desc: '永久掉落率 +10%（唯一）' }
  ];

  /* 等级公式：到达 n 级累计需 50*(n-1)*n 经验（L2=100, L3=300, L4=600 …） */
  G.levelFromXp = function (xp) {
    let lv = 1;
    while (xp >= 50 * lv * (lv + 1) && lv < 99) lv++;
    return lv;
  };
  G.xpFloor = function (lv) { return 50 * (lv - 1) * lv; }; // 当前级起点
  G.xpCeil = function (lv) { return 50 * lv * (lv + 1); };  // 下一级门槛
  /* 玩家 HP 上限按等级定义式（G3） */
  G.maxHpFor = function (lv) { return 50 + (lv - 1) * 5; };

  G.TITLES = [
    { min: 1, name: '见习勇者' },
    { min: 2, name: '青铜讨伐者' },
    { min: 4, name: '白银猎人' },
    { min: 6, name: '黄金骑士' },
    { min: 8, name: '秘银英雄' },
    { min: 10, name: '传说勇者' }
  ];
  G.titleFor = function (lv) {
    let t = G.TITLES[0].name;
    G.TITLES.forEach(function (x) { if (lv >= x.min) t = x.name; });
    return t;
  };

  /* 装备：达到等级自动解锁（可视化里程碑） */
  G.EQUIPMENT = [
    { lv: 1, emoji: '🗡️', name: '新手木剑' },
    { lv: 3, emoji: '🛡️', name: '铁木盾' },
    { lv: 5, emoji: '🥋', name: '秘银轻甲' },
    { lv: 7, emoji: '👟', name: '疾风之靴' },
    { lv: 9, emoji: '👑', name: '勇者王冠' }
  ];

  /* 成就徽章：cond(state, ctx)，ctx 为本次击杀上下文（epicKill 等） */
  G.ACHIEVEMENTS = [
    { id: 'first-kill', emoji: '⚔️', name: '首战告捷', desc: '首次击败一只怪物', cond: function (s) { return s.player.totalKills >= 1; } },
    { id: 'kills-50', emoji: '🎖️', name: '百战老兵', desc: '累计击败 50 只怪物', cond: function (s) { return s.player.totalKills >= 50; } },
    { id: 'kills-200', emoji: '🏅', name: '千锤百炼', desc: '累计击败 200 只怪物', cond: function (s) { return s.player.totalKills >= 200; } },
    { id: 'streak-3', emoji: '🔥', name: '三连击', desc: '连续 3 天有击杀', cond: function (s) { return G.effectiveStreak(s) >= 3; } },
    { id: 'streak-7', emoji: '🌟', name: '周而复始', desc: '连续 7 天有击杀', cond: function (s) { return G.effectiveStreak(s) >= 7; } },
    { id: 'streak-30', emoji: '💎', name: '钢铁意志', desc: '连续 30 天有击杀', cond: function (s) { return G.effectiveStreak(s) >= 30; } },
    { id: 'level-5', emoji: '🚀', name: '崭露头角', desc: '达到 5 级', cond: function (s) { return G.levelFromXp(s.player.xp) >= 5; } },
    { id: 'level-10', emoji: '🏆', name: '传奇之路', desc: '达到 10 级', cond: function (s) { return G.levelFromXp(s.player.xp) >= 10; } },
    { id: 'epic-kill', emoji: '🐉', name: '史诗猎手', desc: '击败一只史诗级怪物', cond: function (s, ctx) { return !!(ctx && ctx.epicKill); } },
    { id: 'boss-slayer', emoji: '🏰', name: '屠龙者', desc: '击败本周 Boss', cond: function (s) { return !!s.boss.defeatedAt && s.boss.weeklyKey === G.isoWeekKey(); } },
    { id: 'well-rounded', emoji: '🌈', name: '全能战士', desc: '四维属性均达到 20', cond: function (s) { return G.CAT_KEYS.every(function (k) { return (s.player.attrs[k] || 0) >= 20; }); } }
  ];

  /* 检查并解锁成就，返回本次新解锁列表（就地写入 state） */
  G.checkAchievements = function (s, ctx) {
    const got = [];
    G.ACHIEVEMENTS.forEach(function (a) {
      if (!s.achievements[a.id]) {
        let ok = false;
        try { ok = !!a.cond(s, ctx || {}); } catch (e) { ok = false; }
        if (ok) { s.achievements[a.id] = Date.now(); got.push(a); }
      }
    });
    return got;
  };

  /* 日期工具（本地时区） */
  const pad = function (n) { return String(n).padStart(2, '0'); };
  G.todayStr = function (d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };
  G.yesterdayStr = function () {
    const d = new Date(); d.setDate(d.getDate() - 1);
    return G.todayStr(d);
  };
  /* ISO 周键，如 2026-W45 */
  G.isoWeekKey = function (d) {
    d = d || new Date();
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = (t.getUTCDay() + 6) % 7;
    t.setUTCDate(t.getUTCDate() - day + 3);
    const firstThu = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
    const fday = (firstThu.getUTCDay() + 6) % 7;
    firstThu.setUTCDate(firstThu.getUTCDate() - fday + 3);
    const week = 1 + Math.round((t - firstThu) / (7 * 86400000));
    return t.getUTCFullYear() + '-W' + pad(week);
  };
  /* 有效连击：最后击杀日在今天或昨天才算数 */
  G.effectiveStreak = function (s) {
    const last = s.player.streak.lastKillDate;
    if (!last) return 0;
    if (last === G.todayStr() || last === G.yesterdayStr()) return s.player.streak.current || 0;
    return 0;
  };

  MB.game = G;
})();
