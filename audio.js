/* 同志、増やせ — BGMと効果音（すべてその場で合成。音声ファイルなし） */
(function (root) {
  'use strict';
  const KEY = 'doushi-fuyase-sound';
  let on = localStorage.getItem(KEY) !== 'off';
  let ctx = null, master = null, bgmGain = null, seGain = null, noiseBuf = null;
  let started = false, nextT = 0, step = 0, timer = null;

  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function init(offline) {
    if (ctx && !offline) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !offline) return;
    ctx = offline || new AC();
    master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
    bgmGain = ctx.createGain(); bgmGain.gain.value = 0.22; bgmGain.connect(master);
    // 大聖堂のような残響
    const rev = ctx.createConvolver(), len = ctx.sampleRate * 3.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
    rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.45;
    bgmGain.connect(rev); rev.connect(wet); wet.connect(master);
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
    f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1600, t + 0.06); f.frequency.exponentialRampToValueAtTime(800, t + dur);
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

  // ---- 荘厳な国歌（オリジナル・16小節ループ、4/4拍子） ----
  const BPM = 58, BEAT = 60 / BPM, SUB = 0.5; // 8分音符単位（ゆっくり重く）
  // ハ短調（暗く重く）
  const N = { C5: 72, D5: 74, Eb5: 75, F5: 77, G5: 79, Ab5: 80, Bb5: 82, B5: 83, C6: 84, D6: 86 };
  const MEL = [
    ['C5', 2], ['Eb5', 1], ['G5', 1], ['Ab5', 2], ['G5', 2], ['F5', 1.5], ['Eb5', .5], ['D5', 1], ['Eb5', 1], ['C5', 4],
    ['Eb5', 2], ['G5', 1], ['C6', 1], ['Bb5', 2], ['Ab5', 2], ['G5', 1.5], ['F5', .5], ['Eb5', 1], ['D5', 1], ['G5', 4],
    ['Ab5', 2], ['Ab5', 1], ['Bb5', 1], ['C6', 2], ['G5', 2], ['Ab5', 1.5], ['G5', .5], ['F5', 1], ['Eb5', 1], ['D5', 4],
    ['Eb5', 2], ['G5', 1], ['C6', 1], ['D6', 2], ['B5', 2], ['C6', 1.5], ['Bb5', .5], ['Ab5', 1], ['G5', 1], ['C6', 4],
  ];
  // 小節ごとの和音（C=0 からの半音）
  const CH = { Cm: [0, 3, 7], Fm: [5, 8, 12], G: [7, 11, 14], Eb: [3, 7, 10], Ddim: [2, 5, 8] };
  const BARS = ['Cm', 'Fm', 'G', 'Cm', 'Cm', 'Eb', 'Ddim', 'G', 'Fm', 'Cm', 'Fm', 'G', 'Cm', 'G', 'Fm', 'Cm'];
  const melAt = {};
  (function () { let pos = 0; MEL.forEach(([n, len]) => { melAt[Math.round(pos / SUB)] = [N[n], len]; pos += len; }); })();
  const PER_BAR = 4 / SUB, LOOP = BARS.length * PER_BAR;

  // 合唱っぽい「アー」
  function choir(t, midi, dur, vol) {
    const g = ctx.createGain(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), sum = ctx.createGain();
    f1.type = 'bandpass'; f1.frequency.value = 700; f1.Q.value = 3;
    f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 4;
    [-6, 0, 7].forEach(det => {
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = mtof(midi); o.detune.value = det;
      lfo.frequency.value = 5 + Math.random(); lg.gain.value = 8; lfo.connect(lg); lg.connect(o.detune);
      o.connect(sum); o.start(t); o.stop(t + dur + 1.2); lfo.start(t); lfo.stop(t + dur + 1.2);
    });
    sum.connect(f1); sum.connect(f2); f1.connect(g); f2.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.5);
    g.gain.setValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.1);
    g.connect(bgmGain);
  }
  // 弦の低音
  function strings(t, midi, dur, vol) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = mtof(midi); o2.frequency.value = mtof(midi) * 1.003;
    f.type = 'lowpass'; f.frequency.value = 700;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.3);
    g.gain.setValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(bgmGain);
    o.start(t); o2.start(t); o.stop(t + dur + 0.7); o2.stop(t + dur + 0.7);
  }
  // 腹に響く超低音（サブベース）
  function subBass(t, midi, dur, vol) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sine'; o.frequency.value = mtof(midi);
    o2.type = 'triangle'; o2.frequency.value = mtof(midi) * 2;
    f.type = 'lowpass'; f.frequency.value = 180;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.15);
    g.gain.setValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.8);
    o.connect(g); o2.connect(f); f.connect(g); g.connect(bgmGain);
    o.start(t); o2.start(t); o.stop(t + dur + 0.9); o2.stop(t + dur + 0.9);
  }
  // 低い金管（トロンボーン・チューバの合奏）
  function lowBrass(t, midi, dur, vol) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = mtof(midi); o2.frequency.value = mtof(midi) * 0.998;
    f.type = 'lowpass'; f.Q.value = 1.5;
    f.frequency.setValueAtTime(200, t); f.frequency.linearRampToValueAtTime(900, t + 0.12); f.frequency.exponentialRampToValueAtTime(400, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.08);
    g.gain.setValueAtTime(vol * 0.85, t + Math.max(0.1, dur - 0.1)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(bgmGain);
    o.start(t); o2.start(t); o.stop(t + dur + 0.35); o2.stop(t + dur + 0.35);
  }
  // 大太鼓（ドン）
  function bigDrum(t, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.4);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g); g.connect(bgmGain); o.start(t); o.stop(t + 1.3);
    noise(t, 0.12, vol * 0.25, 150, 'lowpass');
  }
  // ティンパニ
  function timpani(t, midi, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(mtof(midi) * 1.5, t); o.frequency.exponentialRampToValueAtTime(mtof(midi), t + 0.08);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 2);
    o.connect(g); g.connect(bgmGain); o.start(t); o.stop(t + 2.1);
    noise(t, 0.08, vol * 0.3, 250, 'lowpass');
  }
  // シンバルのふくらみ
  function swell(t, dur, vol) {
    const s2 = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s2.buffer = noiseBuf; s2.loop = true; f.type = 'highpass'; f.frequency.value = 5000;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.5);
    s2.connect(f); f.connect(g); g.connect(bgmGain); s2.start(t); s2.stop(t + dur + 1.6);
  }

  function schedule() {
    while (nextT < ctx.currentTime + 0.2) {
      const i = step % LOOP, t = nextT;
      const bar = Math.floor(i / PER_BAR), inBar = i % PER_BAR;
      const ch = CH[BARS[bar]];
      const half = bar >= 8; // 後半はさらに厚く
      // 主旋律は1オクターブ下げ、さらに2オクターブ下で支える
      if (melAt[i]) {
        const [m, len] = melAt[i], d = len * BEAT * 0.97;
        brass(t, m - 12, d, 0.13, bgmGain);
        lowBrass(t, m - 24, d, half ? 0.16 : 0.11);
        if (half) choir(t, m - 12, d, 0.05);
      }
      if (inBar === 0) {
        const dur = 4 * BEAT, r = ch[0] % 12;
        ch.forEach(c => choir(t, 48 + c, dur * 0.95, 0.04));      // 男声の低い合唱
        subBass(t, 24 + r, dur * 0.95, 0.35);                     // 超低音
        strings(t, 36 + r, dur * 0.95, 0.14);
        lowBrass(t, 36 + r, BEAT * 1.8, 0.12);                    // 頭で低い金管がズン
        lowBrass(t, 43 + r - (r >= 5 ? 12 : 0), BEAT * 1.8, 0.08);
        timpani(t, 33 + (r >= 7 ? r - 12 : r), bar % 4 === 0 ? 0.7 : 0.5);
        bigDrum(t, bar % 2 === 0 ? 0.7 : 0.5);
        if (bar % 8 === 0) noise(t, 2.5, 0.02, 5000, 'highpass');
      }
      if (inBar === 4) { bigDrum(t, 0.45); timpani(t, 28 + (ch[2] % 12), 0.3); lowBrass(t, 36 + ch[0] % 12, BEAT * 1.8, 0.1); }
      // 8小節目と16小節目の終わりにティンパニのロールとシンバル
      if ((bar === 7 || bar === 15) && inBar >= 4) {
        for (let k = 0; k < 4; k++) timpani(t + k * SUB * BEAT / 4, 31, 0.15 + 0.06 * k);
        if (inBar === 4) swell(t, 2 * BEAT, 0.1);
      }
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

  // 試聴用：BGMを sec 秒ぶん録音して AudioBuffer を返す
  function renderBgm(sec) {
    const save = { ctx, master, bgmGain, seGain, noiseBuf, nextT, step, on };
    const off = new OfflineAudioContext(2, 44100 * sec, 44100);
    on = true; init(off); nextT = 0.05; step = 0;
    while (nextT < sec - 0.5) { const t = nextT; Object.defineProperty(ctx, 'currentTime', { value: t, configurable: true }); schedule(); }
    return off.startRendering().then(buf => { ({ ctx, master, bgmGain, seGain, noiseBuf, nextT, step, on } = save); return buf; });
  }

  root.Sound = { play, toggle, isOn: () => on, renderBgm };
})(this);
