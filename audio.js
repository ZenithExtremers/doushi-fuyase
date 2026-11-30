/* 同志、増やせ — BGMと効果音（すべてその場で合成。音声ファイルなし） */
(function (root) {
  'use strict';
  const KEY = 'doushi-fuyase-sound';
  let on = localStorage.getItem(KEY) !== 'off';
  let ctx = null, master = null, bgmGain = null, seGain = null, noiseBuf = null;
  let started = false, nextT = 0, step = 0, timer = null;

  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
    bgmGain = ctx.createGain(); bgmGain.gain.value = 0.22; bgmGain.connect(master);
    seGain = ctx.createGain(); seGain.gain.value = 0.5; seGain.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  // ---- 楽器 ----
  function brass(t, midi, dur, vol, out) {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'sawtooth';
    o1.frequency.value = mtof(midi); o2.frequency.value = mtof(midi) * 1.004;
    f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2600, t + 0.05); f.frequency.exponentialRampToValueAtTime(1200, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.setValueAtTime(vol * 0.8, t + Math.max(0.04, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(out);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  }
  function tuba(t, midi, dur, vol) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = mtof(midi);
    f.type = 'lowpass'; f.frequency.value = 500;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(bgmGain); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, vol, freq, type, out) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type || 'bandpass'; f.frequency.value = freq || 2000; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out || bgmGain); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function kick(t, vol, out) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(out || bgmGain); o.start(t); o.stop(t + 0.22);
  }
  function blip(t, f1, f2, dur, vol, type) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(seGain); o.start(t); o.stop(t + dur + 0.02);
  }

  // ---- 行進曲（オリジナル・16小節ループ、2/4拍子） ----
  const BPM = 116, BEAT = 60 / BPM, SUB = 0.25; // 16分音符単位で進める
  const C4 = 60, N = { G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77, G5: 79, A5: 81 };
  const MEL = [
    ['G4', .75], ['G4', .25], ['C5', 1], ['C5', .75], ['D5', .25], ['E5', 1],
    ['E5', .75], ['F5', .25], ['G5', .5], ['E5', .5], ['C5', 1.5], [null, .5],
    ['A4', .75], ['A4', .25], ['D5', 1], ['D5', .75], ['E5', .25], ['F5', 1],
    ['E5', .5], ['D5', .5], ['C5', .5], ['B4', .5], ['D5', 1.5], [null, .5],
    ['G5', .75], ['F5', .25], ['E5', .5], ['C5', .5], ['F5', .75], ['E5', .25], ['D5', .5], ['B4', .5],
    ['E5', .75], ['D5', .25], ['C5', .5], ['A4', .5], ['G4', 1], ['G4', .5], ['B4', .5],
    ['C5', .75], ['C5', .25], ['E5', .5], ['G5', .5], ['A5', 1], ['G5', .5], ['F5', .5],
    ['E5', .5], ['G5', .5], ['D5', .5], ['B4', .5], ['C5', 1.5], [null, .5],
  ];
  // 小節ごとの和音（根音, 3度, 5度）
  const CH = { C: [0, 4, 7], Dm: [2, 5, 9], G: [7, 11, 14], Am: [9, 12, 16], F: [5, 9, 12] };
  const BARS = ['C', 'C', 'C', 'C', 'Dm', 'Dm', 'G', 'G', 'C', 'G', 'Am', 'G', 'C', 'F', 'G', 'C'];
  // 16分単位のメロディ表
  const melAt = {};
  (function () { let pos = 0; MEL.forEach(([n, len]) => { if (n) melAt[Math.round(pos / SUB)] = [N[n], len]; pos += len; }); })();
  const LOOP = BARS.length * 2 / SUB; // 16小節 × 2拍 ÷ 16分

  function schedule() {
    while (nextT < ctx.currentTime + 0.15) {
      const i = step % LOOP, t = nextT;
      const bar = Math.floor(i / 8), inBar = i % 8;
      const ch = CH[BARS[bar]];
      if (melAt[i]) brass(t, melAt[i][0], melAt[i][1] * BEAT * 0.95, 0.16, bgmGain);
      // ブンチャッ（ベース＋裏拍の和音）
      if (inBar === 0) tuba(t, 36 + ch[0], BEAT * 0.6, 0.35);
      if (inBar === 4) tuba(t, 36 + ch[2] - (ch[2] >= 12 ? 12 : 0), BEAT * 0.6, 0.3);
      if (inBar === 2 || inBar === 6) ch.forEach(c => brass(t, C4 + c, BEAT * 0.3, 0.035, bgmGain));
      // 小太鼓
      if ([0, 2, 3, 4, 6].includes(inBar)) noise(t, 0.08, inBar === 0 || inBar === 4 ? 0.22 : 0.1, 1800);
      if (bar % 4 === 3 && inBar >= 4) noise(t, 0.06, 0.12, 2000);
      // 大太鼓・シンバル
      if (inBar === 0) kick(t, 0.5);
      if (inBar === 0 && bar % 4 === 0) noise(t, 0.6, 0.06, 7000, 'highpass');
      nextT += SUB * BEAT; step++;
    }
  }
  function startBgm() {
    if (!ctx || started) return;
    started = true; nextT = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 50);
  }

  // ---- 効果音 ----
  const now = () => ctx.currentTime + 0.01;
  const SE = {
    buy() { const t = now(); blip(t, 660, 990, 0.08, 0.18); },
    tap() { const t = now(); blip(t, 400, 700, 0.06, 0.15, 'triangle'); },
    speech() { const t = now(); brass(t, 55, 0.12, 0.25, seGain); brass(t + 0.1, 60, 0.18, 0.25, seGain); },
    claim() { const t = now(); blip(t, 880, 880, 0.12, 0.15, 'triangle'); blip(t + 0.1, 1320, 1320, 0.25, 0.15, 'triangle'); },
    promote() {
      const t = now();
      for (let i = 0; i < 8; i++) noise(t + i * 0.05, 0.05, 0.15, 2000, 'bandpass', seGain);
      [[60, 0.4], [64, 0.55], [67, 0.7], [72, 0.85]].forEach(([m, d]) => brass(t + d, m, 0.18, 0.3, seGain));
      [60, 64, 67, 72].forEach(m => brass(t + 1.05, m, 0.9, 0.18, seGain));
      kick(t + 1.05, 0.6, seGain); noise(t + 1.05, 1.2, 0.12, 7000, 'highpass', seGain);
    },
    plan() {
      const t = now();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(70, t + 2.5);
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
      o.connect(g); g.connect(seGain); o.start(t); o.stop(t + 2.6);
      noise(t, 2, 0.15, 400, 'lowpass', seGain);
      [[55, 0.5], [60, 0.8], [64, 1.1], [67, 1.4]].forEach(([m, d]) => brass(t + d, m, 0.28, 0.28, seGain));
      [55, 60, 64, 67].forEach(m => brass(t + 1.75, m, 1.2, 0.16, seGain));
    },
    upgrade() { const t = now(); [72, 76, 79, 84].forEach((m, i) => blip(t + i * 0.07, mtof(m), mtof(m), 0.15, 0.12, 'triangle')); },
  };
  function play(name) { if (!ctx || !on) return; try { SE[name](); } catch (e) {} }

  // 最初のタップで音を出せるようにする（スマホの制限のため）
  function unlock() {
    init(); if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    startBgm();
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });

  function toggle() {
    on = !on; localStorage.setItem(KEY, on ? 'on' : 'off');
    init();
    if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05);
    return on;
  }

  root.Sound = { play, toggle, isOn: () => on };
})(this);
