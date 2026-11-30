/* 同志、増やせ — ゲームロジック（UIなし。Node でも動く） */
(function (root) {
  'use strict';

  const RANKS = ['同志', '班長', '委員', '大臣', '偉大なる指導者'];
  const MAX_OFFLINE = 8 * 3600; // 秒
  const RATE = [1, 0.5, 0.3, 0.2, 0.1];      // 1体あたり毎秒、1つ下の段を生む量
  const COST_PREV = [10, 20, 30, 40, 50];     // 1つ下の段を何個使うか
  const COST_COM = [1, 5, 25, 150, 1000];     // 同志を何人使うか

  const INDUSTRIES = [
    { id: 'agri', name: '農業', unlockRank: 0, comFactor: 1, resName: 'キャベツ', resIcon: '🥬',
      tiers: [['農夫', '👨‍🌾'], ['畑', '🌱'], ['農村', '🏘️'], ['地方', '🗺️'], ['州', '🏛️']] },
    { id: 'steel', name: '鉄鋼', unlockRank: 1, comFactor: 20, resName: '鋼材', resIcon: '🔩',
      tiers: [['溶接工', '👷'], ['溶鉱炉', '🔥'], ['製鉄所', '🏭'], ['工業地帯', '🌆'], ['工業州', '🏙️']] },
    { id: 'arms', name: '兵器', unlockRank: 2, comFactor: 200, resName: '砲弾', resIcon: '💣',
      tiers: [['兵士', '🪖'], ['工廠', '🔧'], ['兵器工場', '🏗️'], ['軍管区', '🚩'], ['軍事州', '⭐']] },
    { id: 'space', name: '宇宙開発', unlockRank: 3, comFactor: 3000, resName: '燃料', resIcon: '🛢️',
      tiers: [['技師', '🧑‍🔬'], ['発射台', '🗼'], ['宇宙基地', '🛰️'], ['宇宙都市', '🌃'], ['月面州', '🌕']] },
  ];
  const IND = {};
  INDUSTRIES.forEach((d, i) => { d.idx = i; IND[d.id] = d; });

  // 昇進までの任務（各ランク3つ）
  const RANK_MISSIONS = [
    [{ t: 'units', ind: 'agri', tier: 0, n: 10 }, { t: 'res', ind: 'agri', n: 300 }, { t: 'units', ind: 'agri', tier: 1, n: 3 }],
    [{ t: 'units', ind: 'agri', tier: 2, n: 3 }, { t: 'tower', n: 4 }, { t: 'units', ind: 'steel', tier: 0, n: 10 }],
    [{ t: 'units', ind: 'agri', tier: 3, n: 2 }, { t: 'units', ind: 'steel', tier: 2, n: 3 }, { t: 'units', ind: 'arms', tier: 0, n: 10 }],
    [{ t: 'units', ind: 'agri', tier: 4, n: 1 }, { t: 'units', ind: 'arms', tier: 2, n: 3 }, { t: 'units', ind: 'space', tier: 0, n: 10 }],
  ];

  function newState(now) {
    const ind = {};
    INDUSTRIES.forEach(d => { ind[d.id] = { res: d.id === 'agri' ? 10 : 0, units: [0, 0, 0, 0, 0], bought: [0, 0, 0, 0, 0], research: 0 }; });
    const s = { v: 1, comrades: 5, tower: 0, rank: 0, stars: 0, medals: 0, speeches: 0, series: 0, earned: 0,
      plan: { n: 1, pts: 0, up: {} }, ind, missions: [], last: now || Date.now(), created: now || Date.now() };
    s.missions = makeMissions(s);
    return s;
  }
  // 古いセーブを今の形にそろえる
  function migrate(s) {
    if (!s.plan) s.plan = { n: 1, pts: 0, up: {} };
    if (!s.plan.up) s.plan.up = {};
    if (s.earned == null) s.earned = 0;
    return s;
  }

  // ---- 五カ年計画（強くてニューゲーム） ----
  const PLAN_UPS = [
    { id: 'harvest', icon: '🌾', name: '豊作指令', desc: lv => `全資源の生産 +${lv * 50}%`, max: 99 },
    { id: 'mobilize', icon: '👥', name: '国民総動員', desc: lv => `同志の増える速さ +${lv * 50}%`, max: 99 },
    { id: 'oratory', icon: '📣', name: '熱弁', desc: lv => `演説・手作業の量 ×${Math.pow(2, lv)}`, max: 20 },
    { id: 'ration', icon: '📦', name: '初期配給', desc: lv => `開始時の同志とキャベツ ×${Math.pow(10, lv)}`, max: 10 },
    { id: 'sleepless', icon: '🌙', name: '不眠不休', desc: lv => `放置の上限 ${8 + lv * 2}時間`, max: 8 },
  ];
  function upLv(s, id) { return (s.plan && s.plan.up[id]) || 0; }
  function upCost(s, id) { return upLv(s, id) + 1; }
  function buyUp(s, id) {
    const u = PLAN_UPS.find(x => x.id === id), c = upCost(s, id);
    if (!u || upLv(s, id) >= u.max || s.plan.pts < c) return false;
    s.plan.pts -= c; s.plan.up[id] = upLv(s, id) + 1; return true;
  }
  // 今やり直すともらえる計画ポイント
  function planGain(s) {
    return s.rank * 2 + s.stars * 3 + Math.max(0, Math.floor(Math.log10(1 + s.earned)) - 3);
  }
  // 新しい計画を始めた状態を返す
  function newPlan(s, now) {
    const gain = planGain(s);
    const n = newState(now);
    n.plan = { n: s.plan.n + 1, pts: s.plan.pts + gain, up: Object.assign({}, s.plan.up) };
    n.tower = s.tower;
    INDUSTRIES.forEach(d => { n.ind[d.id].research = s.ind[d.id].research; });
    const r = Math.pow(10, upLv(n, 'ration'));
    n.comrades *= r; n.ind.agri.res *= r;
    n.speeches = s.speeches;
    return n;
  }
  function maxOffline(s) { return (8 + 2 * upLv(s, 'sleepless')) * 3600; }

  // ---- 乱数（終わりなき任務用） ----
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function makeMissions(s) {
    if (s.rank < RANK_MISSIONS.length) return RANK_MISSIONS[s.rank].map(m => Object.assign({ done: false }, m));
    const r = rng(1000 + s.series * 7919);
    const k = s.series;
    const out = [];
    const types = ['units', 'units', 'res'];
    for (let i = 0; i < 3; i++) {
      const ind = INDUSTRIES[Math.floor(r() * 4)];
      if (types[i] === 'units') {
        const tier = Math.min(4, Math.floor(r() * 5));
        const cur = s.ind[ind.id].units[tier];
        out.push({ t: 'units', ind: ind.id, tier, n: niceRound(Math.max(5, cur * (3 + r() * 2) + 10)), done: false });
      } else {
        const cur = s.ind[ind.id].res, rate = rateOf(s, ind.id, -1);
        out.push({ t: 'res', ind: ind.id, n: niceRound(Math.max(1e6, cur * 20, rate * 3600 * (1 + r()))), done: false });
      }
    }
    return out;
  }
  function niceRound(x) { const p = Math.pow(10, Math.floor(Math.log10(x))); return Math.ceil(x / p) * p; }

  // ---- 倍率・レート ----
  function unlocked(s, id) { return s.rank >= IND[id].unlockRank; }
  function mult(s, id) { return Math.pow(2, s.ind[id].research) * (1 + 0.1 * s.medals) * (1 + 0.25 * s.rank) * (1 + 0.5 * upLv(s, 'harvest')); }
  function comradeRate(s) { return Math.pow(1.6, s.tower) * (1 + 0.1 * s.medals) * (1 + 0.5 * s.rank) * (1 + 0.5 * upLv(s, 'mobilize')); }
  // tier の生成物の毎秒増加量（tier=-1 は資源）
  function rateOf(s, id, tier) {
    const u = s.ind[id].units;
    return (u[tier + 1] || 0) * RATE[tier + 1] * (tier === -1 ? mult(s, id) : 1);
  }

  function step(s, dt) {
    s.comrades += comradeRate(s) * dt;
    INDUSTRIES.forEach(d => {
      if (!unlocked(s, d.id)) return;
      const m = mult(s, d.id), u = s.ind[d.id].units, st = s.ind[d.id];
      const add = u.map((n, k) => n * RATE[k] * (k === 0 ? m : 1) * dt); // add[k] → 1つ下の段へ（倍率は資源にだけ効く）
      st.res += add[0];
      if (d.id === 'agri') s.earned += add[0];
      for (let k = 1; k < 5; k++) u[k - 1] += add[k];
    });
  }
  // 実時間で dt 秒進める（細かく分割）
  function tick(s, dt) {
    if (dt <= 0) return;
    const n = Math.min(4000, Math.max(1, Math.ceil(dt / 0.5)));
    const h = dt / n;
    for (let i = 0; i < n; i++) step(s, h);
  }

  // 不在中の生産。戻り値：増えた量の一覧
  function offline(s, now) {
    let sec = (now - s.last) / 1000;
    s.last = now;
    if (!(sec > 5)) return null;
    const cap = maxOffline(s), capped = sec > cap;
    sec = Math.min(sec, cap);
    const before = snapshot(s);
    tick(s, sec);
    const after = snapshot(s);
    const gains = [];
    gains.push({ icon: '👥', name: '同志', n: after.comrades - before.comrades });
    INDUSTRIES.forEach(d => {
      if (!unlocked(s, d.id)) return;
      gains.push({ icon: d.resIcon, name: d.resName, n: after[d.id].res - before[d.id].res });
      d.tiers.forEach((t, k) => {
        const g = after[d.id].units[k] - before[d.id].units[k];
        if (g >= 1) gains.push({ icon: t[1], name: t[0], n: g });
      });
    });
    return { sec, capped, cap, gains };
  }
  function snapshot(s) {
    const o = { comrades: s.comrades };
    INDUSTRIES.forEach(d => { o[d.id] = { res: s.ind[d.id].res, units: s.ind[d.id].units.slice() }; });
    return o;
  }

  // ---- 購入 ----
  // qty 個買うときの合計コスト（値段はずっと同じ）
  function cost(s, id, tier, qty) {
    return { prev: COST_PREV[tier] * qty, com: COST_COM[tier] * IND[id].comFactor * qty };
  }
  function prevAmount(s, id, tier) { return tier === 0 ? s.ind[id].res : s.ind[id].units[tier - 1]; }
  function maxAffordable(s, id, tier) {
    return Math.max(0, Math.floor(Math.min(prevAmount(s, id, tier) / COST_PREV[tier],
      s.comrades / (COST_COM[tier] * IND[id].comFactor)) + 1e-9));
  }
  function buy(s, id, tier, qty) {
    if (!unlocked(s, id)) return 0;
    qty = Math.min(qty, maxAffordable(s, id, tier));
    if (qty <= 0) return 0;
    const c = cost(s, id, tier, qty), st = s.ind[id];
    if (tier === 0) st.res -= c.prev; else st.units[tier - 1] -= c.prev;
    s.comrades -= c.com;
    st.units[tier] += qty; st.bought[tier] += qty;
    return qty;
  }
  function towerCost(s) { return Math.ceil(50 * Math.pow(2.2, s.tower)); }
  function buyTower(s) {
    const c = towerCost(s);
    if (s.ind.agri.res < c) return false;
    s.ind.agri.res -= c; s.tower++; return true;
  }
  function researchCost(s, id) { return Math.ceil([500, 500, 500, 500][IND[id].idx] * Math.pow(8, s.ind[id].research)); }
  function buyResearch(s, id) {
    const c = researchCost(s, id), st = s.ind[id];
    if (!unlocked(s, id) || st.res < c) return false;
    st.res -= c; st.research++; return true;
  }

  // ---- 手動 ----
  function speech(s) {
    const g = Math.max(1, comradeRate(s) * 2) * Math.pow(2, upLv(s, 'oratory'));
    s.comrades += g; s.speeches++; return g;
  }
  function harvest(s, id) {
    const g = Math.max(1 + s.rank, rateOf(s, id, -1) * 0.5) * Math.pow(2, upLv(s, 'oratory'));
    s.ind[id].res += g; if (id === 'agri') s.earned += g; return g;
  }

  // ---- 任務 ----
  function progress(s, m) {
    let cur = 0;
    if (m.t === 'units') cur = s.ind[m.ind].units[m.tier];
    else if (m.t === 'res') cur = s.ind[m.ind].res;
    else if (m.t === 'tower') cur = s.tower;
    return [Math.min(cur, m.n), m.n];
  }
  function missionText(m) {
    if (m.t === 'units') { const t = IND[m.ind].tiers[m.tier]; return `${t[1]} ${t[0]}を${fmt(m.n)}持つ`; }
    if (m.t === 'res') { const d = IND[m.ind]; return `${d.resIcon} ${d.resName}を${fmt(m.n)}貯める`; }
    if (m.t === 'tower') return `📢 宣伝塔をLv${m.n}にする`;
    return '';
  }
  function canClaim(s, i) { const m = s.missions[i]; if (!m || m.done) return false; const p = progress(s, m); return p[0] >= p[1]; }
  // 戻り値: null | {promoted:bool, rank, star}
  function claim(s, i) {
    if (!canClaim(s, i)) return null;
    s.missions[i].done = true;
    if (s.rank >= RANK_MISSIONS.length) s.medals++;
    if (!s.missions.every(m => m.done)) return { promoted: false };
    let unlockedInd = null;
    if (s.rank < RANK_MISSIONS.length) {
      s.rank++;
      const d = INDUSTRIES.find(x => x.unlockRank === s.rank);
      if (d) { unlockedInd = d; s.ind[d.id].res = Math.max(s.ind[d.id].res, 10); }
    } else { s.stars++; s.series++; }
    s.missions = makeMissions(s);
    return { promoted: true, rank: s.rank, stars: s.stars, unlocked: unlockedInd };
  }
  function rankName(s) { return RANKS[Math.min(s.rank, RANKS.length - 1)] + (s.stars ? '★' + s.stars : ''); }

  // ---- 表示 ----
  const UNITS = [[1e16, '京'], [1e12, '兆'], [1e8, '億'], [1e4, '万']];
  function fmt(n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + fmt(-n);
    if (n >= 1e20) return n.toExponential(2).replace('e+', 'e');
    for (const [v, u] of UNITS) if (n >= v) { const x = n / v; return (x >= 100 ? Math.floor(x) : x >= 10 ? x.toFixed(1) : x.toFixed(2)) + u; }
    if (n < 10 && n % 1) return n.toFixed(1);
    return String(Math.floor(n));
  }

  const api = { PLAN_UPS, migrate, upLv, upCost, buyUp, planGain, newPlan, maxOffline, RANKS, INDUSTRIES, IND, MAX_OFFLINE, newState, tick, offline, unlocked, mult, comradeRate, rateOf,
    cost, maxAffordable, buy, towerCost, buyTower, researchCost, buyResearch, speech, harvest,
    progress, missionText, canClaim, claim, rankName, fmt, makeMissions };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.G = api;
})(this);
