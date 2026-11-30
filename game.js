/* 同志、増やせ — ゲームロジック（UIなし。Node でも動く） */
(function (root) {
  'use strict';

  const RANKS = ['同志', '班長', '委員', '大臣', '偉大なる指導者'];
  const TIERS = 10;
  // 1体あたり毎秒、1つ下の段を生む量
  const RATE = [1, 0.5, 0.3, 0.2, 0.15, 0.1, 0.08, 0.06, 0.04, 0.02];
  // 1つ下の段を何個使うか（上の段ほど急に高くなる）
  const COST_PREV = [10, 20, 30, 50, 80, 150, 400, 1500, 5000, 20000];
  // 同志を何人使うか
  const COST_COM = [1, 5, 25, 150, 1000, 5e3, 3e4, 2e5, 2e6, 3e7];

  const INDUSTRIES = [
    { id: 'agri', name: '農業', unlockRank: 0, comFactor: 1, resName: 'キャベツ', resIcon: '🥬',
      tiers: [['農夫', '👨‍🌾'], ['畑', '🌱'], ['集団農場', '🚜'], ['農村', '🏘️'], ['郡', '🏞️'],
        ['地方', '🗺️'], ['州', '🏛️'], ['自治共和国', '🏰'], ['連邦', '🌐'], ['キャベツ大陸', '🌍']] },
    { id: 'steel', name: '鉄鋼', unlockRank: 1, comFactor: 20, resName: '鋼材', resIcon: '🔩',
      tiers: [['溶接工', '👷'], ['溶鉱炉', '🔥'], ['圧延工場', '⚙️'], ['製鉄所', '🏭'], ['コンビナート', '🏗️'],
        ['工業都市', '🌆'], ['工業地帯', '🏙️'], ['工業州', '🌇'], ['鋼鉄共和国', '🛡️'], ['鋼鉄大陸', '🌋']] },
    { id: 'arms', name: '兵器', unlockRank: 2, comFactor: 200, resName: '砲弾', resIcon: '💣',
      tiers: [['兵士', '🪖'], ['工廠', '🔧'], ['弾薬庫', '📦'], ['兵器工場', '🏭'], ['戦車工場', '🛞'],
        ['軍港', '⚓'], ['軍管区', '🚩'], ['軍事州', '⭐'], ['要塞国家', '🏯'], ['鉄の大陸', '🗿']] },
    { id: 'space', name: '宇宙開発', unlockRank: 3, comFactor: 3000, resName: '燃料', resIcon: '🛢️',
      tiers: [['技師', '🧑‍🔬'], ['発射台', '🗼'], ['管制塔', '📡'], ['ロケット工場', '🚀'], ['宇宙基地', '🛰️'],
        ['軌道ステーション', '🛸'], ['宇宙都市', '🌃'], ['月面州', '🌕'], ['火星州', '🔴'], ['銀河連邦', '🌌']] },
  ];
  const IND = {};
  INDUSTRIES.forEach((d, i) => { d.idx = i; IND[d.id] = d; });
  const zeros = () => new Array(TIERS).fill(0);

  // 昇進までの任務（各ランク3つ）
  const RANK_MISSIONS = [
    [{ t: 'units', ind: 'agri', tier: 0, n: 10 }, { t: 'res', ind: 'agri', n: 300 }, { t: 'units', ind: 'agri', tier: 1, n: 3 }],
    [{ t: 'units', ind: 'agri', tier: 2, n: 3 }, { t: 'tower', n: 4 }, { t: 'units', ind: 'steel', tier: 0, n: 10 }],
    [{ t: 'units', ind: 'agri', tier: 3, n: 2 }, { t: 'units', ind: 'steel', tier: 2, n: 3 }, { t: 'units', ind: 'arms', tier: 0, n: 10 }],
    [{ t: 'units', ind: 'agri', tier: 4, n: 1 }, { t: 'units', ind: 'arms', tier: 2, n: 3 }, { t: 'units', ind: 'space', tier: 0, n: 10 }],
  ];

  function newState(now) {
    const ind = {};
    INDUSTRIES.forEach(d => { ind[d.id] = { res: d.id === 'agri' ? 10 : 0, units: zeros(), bought: zeros(), research: 0 }; });
    const s = { v: 2, comrades: 5, tower: 0, rank: 0, stars: 0, medals: 0, speeches: 0, series: 0,
      plan: { n: 1, pts: 0, up: {} }, ind, missions: [], last: now || Date.now(), created: now || Date.now() };
    s.missions = makeMissions(s);
    return s;
  }

  // 古いセーブを今の形にそろえる
  const OLD_MAP = { agri: [0, 1, 3, 5, 6], steel: [0, 1, 3, 6, 7], arms: [0, 1, 3, 6, 7], space: [0, 1, 4, 6, 7] };
  function migrate(s) {
    if (!s.plan) s.plan = { n: 1, pts: 0, up: {} };
    if (!s.plan.up) s.plan.up = {};
    // なくなった強化はポイントを返す
    ['ration', 'sleepless'].forEach(id => {
      const lv = s.plan.up[id] || 0;
      s.plan.pts += lv * (lv + 1) / 2; delete s.plan.up[id];
    });
    if (s.v === 1) {
      INDUSTRIES.forEach(d => {
        const st = s.ind[d.id], u = zeros(), b = zeros();
        OLD_MAP[d.id].forEach((to, from) => { u[to] = st.units[from] || 0; b[to] = (st.bought || [])[from] || 0; });
        st.units = u; st.bought = b;
      });
      s.missions = makeMissions(s);
      s.v = 2;
    }
    return s;
  }

  // ---- 五カ年計画（強くてニューゲーム） ----
  const PLAN_UPS = [
    { id: 'harvest', icon: '🌾', name: '豊作指令', desc: lv => `全資源の生産 +${lv * 50}%`, max: 999 },
    { id: 'mobilize', icon: '👥', name: '国民総動員', desc: lv => `同志の増える速さ +${lv * 50}%`, max: 999 },
    { id: 'thrift', icon: '✂️', name: '計画経済', desc: lv => `購入コスト −${Math.round((1 - thriftMult(lv)) * 100)}%（同志は除く）`, max: 30 },
    { id: 'luckP', icon: '🍀', name: '幸運の確率', desc: lv => `毎秒 ${luckP(lv)}% で幸運が起きる`, max: 45 },
    { id: 'luckM', icon: '💥', name: '幸運の倍率', desc: lv => `幸運のとき生産 ×${luckM(lv)}`, max: 999 },
    { id: 'oratory', icon: '📣', name: '熱弁', desc: lv => `演説・手作業の量 ×${Math.pow(2, lv)}`, max: 30 },
  ];
  function thriftMult(lv) { return Math.pow(0.9, lv); }
  function luckP(lv) { return lv * 2; }          // %
  function luckM(lv) { return 2 + lv; }           // 倍
  function upLv(s, id) { return (s.plan && s.plan.up[id]) || 0; }
  function upCost(s, id) { return Math.ceil(2 * Math.pow(1.5, upLv(s, id))); }
  function buyUp(s, id) {
    const u = PLAN_UPS.find(x => x.id === id), c = upCost(s, id);
    if (!u || upLv(s, id) >= u.max || s.plan.pts < c) return false;
    s.plan.pts -= c; s.plan.up[id] = upLv(s, id) + 1; return true;
  }
  // 今やり直すともらえる計画ポイント（資源の所持量で決まる）
  const PT_WEIGHT = [1, 10, 100, 1000];
  function planGain(s) {
    let sum = 0;
    INDUSTRIES.forEach((d, i) => { const e = Math.log10(1 + Math.max(0, s.ind[d.id].res) * PT_WEIGHT[i]) - 5; if (e > 0) sum += e * e; });
    return Math.floor(sum);
  }
  function newPlan(s, now) {
    const gain = planGain(s);
    const n = newState(now);
    n.plan = { n: s.plan.n + 1, pts: s.plan.pts + gain, up: Object.assign({}, s.plan.up) };
    n.tower = s.tower;
    INDUSTRIES.forEach(d => { n.ind[d.id].research = s.ind[d.id].research; });
    n.speeches = s.speeches;
    return n;
  }

  // ---- 乱数（終わりなき任務用） ----
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function makeMissions(s) {
    if (s.rank < RANK_MISSIONS.length) return RANK_MISSIONS[s.rank].map(m => Object.assign({ done: false }, m));
    const r = rng(1000 + s.series * 7919);
    const out = [];
    const types = ['units', 'units', 'res'];
    for (let i = 0; i < 3; i++) {
      const ind = INDUSTRIES[Math.floor(r() * 4)];
      if (types[i] === 'units') {
        const tier = Math.min(6, Math.floor(r() * 7));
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
  function comradeRate(s) { return Math.pow(1 + s.tower, 2) * (1 + 0.1 * s.medals) * (1 + 0.5 * s.rank) * (1 + 0.5 * upLv(s, 'mobilize')); }
  // tier の生成物の毎秒増加量（tier=-1 は資源）
  function rateOf(s, id, tier) {
    const u = s.ind[id].units;
    return (u[tier + 1] || 0) * RATE[tier + 1] * (tier === -1 ? mult(s, id) : 1);
  }
  // 幸運：毎秒の抽選
  function luckChance(s) { return luckP(upLv(s, 'luckP')) / 100; }
  function luckMult(s) { return luckM(upLv(s, 'luckM')); }

  // dt 秒ぶん生産（f は倍率）
  function step(s, dt, f) {
    s.comrades += comradeRate(s) * dt * f;
    INDUSTRIES.forEach(d => {
      if (!unlocked(s, d.id)) return;
      const m = mult(s, d.id), u = s.ind[d.id].units, st = s.ind[d.id];
      const add = u.map((n, k) => n * RATE[k] * (k === 0 ? m : 1) * dt * f); // add[k] → 1つ下の段へ
      st.res += add[0];
      for (let k = 1; k < TIERS; k++) u[k - 1] += add[k];
    });
  }
  // 1秒進める（幸運の抽選つき）。幸運なら倍率を返す
  function second(s, rand) {
    const lucky = (rand == null ? Math.random() : rand) < luckChance(s);
    const f = lucky ? luckMult(s) : 1;
    step(s, 1, f);
    return lucky ? f : 0;
  }
  // 長い時間をまとめて進める（幸運は平均で計算）
  function tick(s, dt) {
    if (dt <= 0) return;
    const ev = 1 + luckChance(s) * (luckMult(s) - 1);
    const n = Math.min(5000, Math.max(1, Math.ceil(dt)));
    const h = dt / n;
    for (let i = 0; i < n; i++) step(s, h, ev);
  }

  // 不在中の生産（上限なし）。戻り値：増えた量の一覧
  function offline(s, now) {
    const sec = (now - s.last) / 1000;
    s.last = now;
    if (!(sec > 5)) return null;
    const before = snapshot(s);
    tick(s, sec);
    const after = snapshot(s);
    const gains = [{ icon: '👥', name: '同志', n: after.comrades - before.comrades }];
    INDUSTRIES.forEach(d => {
      if (!unlocked(s, d.id)) return;
      gains.push({ icon: d.resIcon, name: d.resName, n: after[d.id].res - before[d.id].res });
      d.tiers.forEach((t, k) => {
        const g = after[d.id].units[k] - before[d.id].units[k];
        if (g >= 1) gains.push({ icon: t[1], name: t[0], n: g });
      });
    });
    return { sec, gains };
  }
  function snapshot(s) {
    const o = { comrades: s.comrades };
    INDUSTRIES.forEach(d => { o[d.id] = { res: s.ind[d.id].res, units: s.ind[d.id].units.slice() }; });
    return o;
  }

  // ---- 購入 ----
  function prevCost(s, tier) { return COST_PREV[tier] * thriftMult(upLv(s, 'thrift')); }
  function cost(s, id, tier, qty) {
    return { prev: prevCost(s, tier) * qty, com: COST_COM[tier] * IND[id].comFactor * qty };
  }
  function prevAmount(s, id, tier) { return tier === 0 ? s.ind[id].res : s.ind[id].units[tier - 1]; }
  function maxAffordable(s, id, tier) {
    return Math.max(0, Math.floor(Math.min(prevAmount(s, id, tier) / prevCost(s, tier),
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
  function towerCost(s) { return Math.ceil(50 * Math.pow(2.2, s.tower) * thriftMult(upLv(s, 'thrift'))); }
  function buyTower(s) {
    const c = towerCost(s);
    if (s.ind.agri.res < c) return false;
    s.ind.agri.res -= c; s.tower++; return true;
  }
  function researchCost(s, id) { return Math.ceil(500 * Math.pow(8, s.ind[id].research) * thriftMult(upLv(s, 'thrift'))); }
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
    s.ind[id].res += g; return g;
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

  const api = { RANKS, TIERS, INDUSTRIES, IND, PLAN_UPS, migrate, upLv, upCost, buyUp, planGain, newPlan,
    luckChance, luckMult, newState, second, tick, offline, unlocked, mult, comradeRate, rateOf,
    cost, maxAffordable, buy, towerCost, buyTower, researchCost, buyResearch, speech, harvest,
    progress, missionText, canClaim, claim, rankName, fmt, makeMissions };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.G = api;
})(this);
