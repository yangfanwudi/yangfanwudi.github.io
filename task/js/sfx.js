/* sfx.js — Web Audio 合成音效（零文件零 CDN；howler 的 sprite/rate/volume 思路，MIT，实现为原生 API）
 * 全局增益 0.5；state.settings.sound 控制；首次任何用户 click 时懒创建 AudioContext（浏览器手势解锁）。
 * 全部 try/catch 包裹——无声不能影响玩法。
 */
(function () {
  'use strict';
  window.MB = window.MB || {};
  const X = {};
  MB.sfx = X;

  let ctx = null;        // AudioContext，首次点击时创建
  let master = null;     // 全局增益 0.5
  let unlocked = false;

  function ensureCtx() {
    if (unlocked) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      unlocked = true;
      return true;
    } catch (e) { return false; }
  }

  function onFirstClick() {
    ensureCtx();
    document.removeEventListener('click', onFirstClick, true);
  }
  document.addEventListener('click', onFirstClick, true);

  function enabled() {
    try { return !!MB.state.state.settings.sound; } catch (e) { return false; }
  }

  /* 基础振荡器：type 波形，f0→f1 Hz，时长 ms，增益倍率 */
  function tone(type, f0, f1, ms, gainMult, when) {
    try {
      if (!ensureCtx() || !enabled()) return;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* 忽略 */ } }
      const t0 = (when || ctx.currentTime);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(1, f0), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + ms / 1000);
      g.gain.setValueAtTime((gainMult || 1) * 0.5, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + ms / 1000);
      osc.connect(g); g.connect(master);
      osc.start(t0);
      osc.stop(t0 + ms / 1000 + 0.02);
    } catch (e) { /* 无声可玩 */ }
  }

  /* 噪声 burst（Boss 击败） */
  function noise(ms, gainMult) {
    try {
      if (!ensureCtx() || !enabled()) return;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* 忽略 */ } }
      const t0 = ctx.currentTime;
      const n = Math.floor(ctx.sampleRate * ms / 1000);
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = (gainMult || 1) * 0.5;
      src.connect(g); g.connect(master);
      src.start(t0);
    } catch (e) { /* 无声可玩 */ }
  }

  /* 连击升调（howler rate 思路）：hit 音高 × (1 + min(本日击杀数,8) × 0.06) */
  function pitchFor(dayKills) {
    return 1 + Math.min(dayKills || 0, 8) * 0.06;
  }

  /* 7 种合成音 */
  X.hit = function (dayKills) {
    const p = pitchFor(dayKills);
    tone('square', 180 * p, 80 * p, 90, 1);
  };
  X.crit = function (dayKills) {
    const p = pitchFor(dayKills) * 0.8; // 同款低 20% 音高
    tone('square', 180 * p, 80 * p, 180, 1.5); // 增益 ×1.5
  };
  X.coin = function () {
    try {
      if (!ensureCtx() || !enabled()) return;
      const t = ctx.currentTime;
      tone('sine', 880, 880, 60, 1, t);
      tone('sine', 1320, 1320, 60, 1, t + 0.07); // 双连音各 60ms
    } catch (e) { /* 无声可玩 */ }
  };
  X.levelup = function () {
    try {
      if (!ensureCtx() || !enabled()) return;
      const t = ctx.currentTime;
      // C5-E5-G5 琶音各 120ms
      tone('sine', 523.25, 523.25, 120, 1, t);
      tone('sine', 659.25, 659.25, 120, 1, t + 0.12);
      tone('sine', 783.99, 783.99, 120, 1, t + 0.24);
    } catch (e) { /* 无声可玩 */ }
  };
  X.bossDefeat = function () {
    try {
      if (!ensureCtx() || !enabled()) return;
      noise(300, 1);
      tone('sine', 60, 60, 300, 1); // 60Hz 低音
    } catch (e) { /* 无声可玩 */ }
  };
  X.rageStrike = function () {
    tone('sawtooth', 120, 120, 200, 1); // 锯齿 120Hz 200ms
  };
  X.freeze = function () {
    try {
      if (!ensureCtx() || !enabled()) return;
      const t = ctx.currentTime;
      tone('sine', 1800, 1800, 80, 0.8, t);      // 两短音
      tone('sine', 2400, 2400, 80, 0.8, t + 0.1);
    } catch (e) { /* 无声可玩 */ }
  };
})();
