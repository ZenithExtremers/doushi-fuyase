/* 同志、増やせ — ゲームロジック（UIなし。Node でも動く） */
(function (root) {
  'use strict';

  const RANKS = ['同志', '班長', '委員', '大臣', '偉大なる指導者'];
  const TIERS = 10;
  // 1体あたり毎秒、1つ下の段を生む量
  const RATE = [1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9]; // 1段上がるごとに生産10倍（畑は毎秒農夫10、集団農場は毎秒畑100）
  const PLAN_LEN = 5 * 86400 * 1000; // 1回の計画は最大5日
  // 1つ下の段を何個使うか（上の段ほど急に高くなる）
  const COST_PREV = [10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e9, 1e11, 2e12];
  // どの施設にも大元の資源（キャベツ・鋼材など）が要る
  const COST_RES = [0, 1e3, 1e6, 1e15, 1e20, 1e30, 1e40, 1e60, 1e80, 1e90];
  // 同志は産業ごとに一律（どの段でも同じ人数）

  const INDUSTRIES = [
    { id: 'agri', name: '農業', unlockRank: 0, comCost: 1, resName: 'キャベツ', resIcon: '🥬',
      tiers: [['農夫', '👨‍🌾'], ['畑', '🌱'], ['集団農場', '🚜'], ['農村', '🏘️'], ['郡', '🏞️'],
        ['地方', '🗺️'], ['州', '🏛️'], ['自治共和国', '🏰'], ['連邦', '🌐'], ['キャベツ大陸', '🌍']] },
    { id: 'steel', name: '鉄鋼', unlockRank: 1, comCost: 2, resName: '鋼材', resIcon: '🔩',
      tiers: [['溶接工', '👷'], ['溶鉱炉', '🔥'], ['圧延工場', '⚙️'], ['製鉄所', '🏭'], ['コンビナート', '🏗️'],
        ['工業都市', '🌆'], ['工業地帯', '🏙️'], ['工業州', '🌇'], ['鋼鉄共和国', '🛡️'], ['鋼鉄大陸', '🌋']] },
    { id: 'arms', name: '兵器', unlockRank: 2, comCost: 3, resName: '砲弾', resIcon: '💣',
      tiers: [['兵士', '🪖'], ['工廠', '🔧'], ['弾薬庫', '📦'], ['兵器工場', '🏭'], ['戦車工場', '🛞'],
        ['軍港', '⚓'], ['軍管区', '🚩'], ['軍事州', '⭐'], ['要塞国家', '🏯'], ['鉄の大陸', '🗿']] },
    { id: 'space', name: '宇宙開発', unlockRank: 3, comCost: 4, resName: '燃料', resIcon: '🛢️',
      tiers: [['技師', '🧑‍🔬'], ['発射台', '🗼'], ['管制塔', '📡'], ['ロケット工場', '🚀'], ['宇宙基地', '🛰️'],
        ['軌道ステーション', '🛸'], ['宇宙都市', '🌃'], ['月面州', '🌕'], ['火星州', '🔴'], ['銀河連邦', '🌌']] },
  ];
  const IND = {};
  INDUSTRIES.forEach((d, i) => { d.idx = i; IND[d.id] = d; });
  const zeros = () => new Array(TIERS).fill(0);

  // 昇進までの任務（各ランク3つ）
  const RANK_MISSIONS = [
    [{ t: 'units', ind: 'agri', tier: 1, n: 1e6 }, { t: 'tower', n: 10 }, { t: 'units', ind: 'agri', tier: 2, n: 100 }],
    [{ t: 'units', ind: 'agri', tier: 5, n: 1 }, { t: 'tower', n: 20 }, { t: 'units', ind: 'steel', tier: 2, n: 100 }],
    [{ t: 'units', ind: 'agri', tier: 6, n: 1 }, { t: 'units', ind: 'steel', tier: 3, n: 100 }, { t: 'units', ind: 'arms', tier: 0, n: 100 }],
    [{ t: 'research', ind: 'agri', n: 20 }, { t: 'units', ind: 'arms', tier: 2, n: 100 }, { t: 'units', ind: 'space', tier: 0, n: 100 }],
  ];

  function newState(now) {
    const ind = {};
    INDUSTRIES.forEach(d => { ind[d.id] = { res: d.id === 'agri' ? 10 : 0, units: zeros(), bought: zeros(), research: 0 }; });
    const s = { v: 2, comrades: 5, tower: 0, rank: 0, stars: 0, medals: 0, speeches: 0, series: 0,
      plan: { n: 1, pts: 0, up: {} }, planStart: now || Date.now(), ind, missions: [], last: now || Date.now(), created: now || Date.now() };
    s.missions = makeMissions(s);
    return s;
  }

  // 古いセーブを今の形にそろえる
  const OLD_MAP = { agri: [0, 1, 3, 5, 6], steel: [0, 1, 3, 6, 7], arms: [0, 1, 3, 6, 7], space: [0, 1, 4, 6, 7] };
  function migrate(s) {
    if (!s.plan) s.plan = { n: 1, pts: 0, up: {} };
    if (!s.plan.up) s.plan.up = {};
    if (!s.planStart) s.planStart = Date.now();
    s.comrades = Math.floor(s.comrades);
    INDUSTRIES.forEach(d => { const st = s.ind[d.id]; st.res = Math.floor(st.res); st.units = st.units.map(Math.floor); });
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
    { id: 'thrift', icon: '✂️', name: '計画経済', desc: lv => `購入コスト −${Math.round((1 - thriftMult(lv)) * 100)}%（同志は除く）`, max: 18 },
    { id: 'luckP', icon: '🍀', name: '幸運の確率', desc: lv => `毎秒 ${luckP(lv)}% で幸運が起きる`, max: 45 },
    { id: 'luckM', icon: '💥', name: '幸運の倍率', desc: lv => `幸運のとき生産 ×${luckM(lv)}`, max: 999 },
    { id: 'oratory', icon: '📣', name: '熱弁', desc: lv => `演説・手作業の量 ×${Math.pow(2, lv)}`, max: 30 },
  ];
  function thriftMult(lv) { return Math.max(0.1, 1 - 0.05 * lv); } // 1Lvごとに−5%
  function luckP(lv) { return lv * 2; }          // %
  function luckM(lv) { return 2 + lv; }           // 倍
  function upLv(s, id) { return (s.plan && s.plan.up[id]) || 0; }
  function upCost(s, id) { return Math.pow(2, upLv(s, id)); } // 1, 2, 4, 8, 16…
  function buyUp(s, id) {
    const u = PLAN_UPS.find(x => x.id === id), c = upCost(s, id);
    if (!u || upLv(s, id) >= u.max || s.plan.pts < c) return false;
    s.plan.pts -= c; s.plan.up[id] = upLv(s, id) + 1; return true;
  }
  // 今やり直すともらえる計画ポイント（資源の所持量で決まる）
  const PT_WEIGHT = [1, 10, 100, 1000];
  function planGain(s) {
    let sum = 0;
    INDUSTRIES.forEach((d, i) => { const e = Math.log10(1 + Math.max(0, s.ind[d.id].res) * PT_WEIGHT[i]) - 14; if (e > 0) sum += e * (i + 1); }); // 鉄鋼×2・兵器×3・宇宙開発×4
    return Math.floor(sum / 6);
  }
  function planEnd(s) { return s.planStart + PLAN_LEN; }
  // now まで進める。期限を過ぎたら自動で次の計画へ（何回でも）
  function advance(s, now) {
    const plans = [];
    let sec = 0;
    while (now >= planEnd(s)) {
      const end = planEnd(s);
      tick(s, Math.max(0, (end - s.last) / 1000)); sec += Math.max(0, (end - s.last) / 1000);
      s.last = end;
      const gain = planGain(s), from = s.plan.n;
      s = newPlan(s, end);
      plans.push({ from, to: s.plan.n, gain });
    }
    const rep = offline(s, now);
    return { s, plans, rep };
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
  // 他の産業の資源を持っているほど国全体が強くなる（1桁ごと）
  function digits(x) { return x >= 1 ? Math.floor(Math.log10(x)) : 0; }
  function steelBonus(s) { return 1 + 0.01 * digits(s.ind.steel.res); }  // 鋼材：全資源の生産 +1%/桁
  function armsBonus(s) { return 1 + 0.01 * digits(s.ind.arms.res); }    // 砲弾：同志 +1%/桁
  function fuelLuck(s) { return Math.floor(digits(s.ind.space.res) / 10); } // 燃料：幸運の確率 +1%/10桁
  function mult(s, id) { return steelBonus(s) * (1 + s.ind[id].research) * (1 + 0.1 * s.medals) * (1 + 0.25 * s.rank) * (1 + 0.5 * upLv(s, 'harvest')); }
  function comradeRate(s) { return armsBonus(s) * Math.pow(1 + s.tower, 2) * (1 + 0.1 * s.medals) * (1 + 0.5 * s.rank) * (1 + 0.5 * upLv(s, 'mobilize')); }
  // tier の生成物の毎秒増加量（tier=-1 は資源）
  function rateOf(s, id, tier) {
    const u = s.ind[id].units;
    return (u[tier + 1] || 0) * RATE[tier + 1] * (tier === -1 ? mult(s, id) : 1 + s.ind[id].research);
  }
  // 幸運：毎秒の抽選
  function luckChance(s) { return Math.min(95, luckP(upLv(s, 'luckP')) + fuelLuck(s)) / 100; }
  function luckMult(s) { return luckM(upLv(s, 'luckM')); }

  // dt 秒ぶん生産（f は倍率）。増えるのは整数だけ（端数は次に持ち越し）
  function addInt(obj, key, carryObj, ckey, x) {
    const v = x + (carryObj[ckey] || 0), w = Math.floor(v);
    carryObj[ckey] = v - w; obj[key] += w;
  }
  function step(s, dt, f) {
    if (!s.cr) s.cr = {};
    addInt(s, 'comrades', s.cr, 'com', comradeRate(s) * dt * f);
    INDUSTRIES.forEach(d => {
      if (!unlocked(s, d.id)) return;
      const m = mult(s, d.id), st = s.ind[d.id], u = st.units;
      if (!st.cr) st.cr = new Array(TIERS + 1).fill(0);
      const r = 1 + st.research; // 研究所は全段に効く（Lv×100%）
      const add = u.map((n, k) => n * RATE[k] * (k === 0 ? m : r) * dt * f); // add[k] → 1つ下の段へ
      addInt(st, 'res', st.cr, TIERS, add[0]);
      for (let k = 1; k < TIERS; k++) addInt(u, k - 1, st.cr, k - 1, add[k]);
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

  // ---- 購入（1体あたりの値段はすべて整数） ----
  function unitCost(s, id, tier) {
    const t = thriftMult(upLv(s, 'thrift'));
    return { prev: Math.max(1, Math.round(COST_PREV[tier] * t)), res: tier ? Math.max(1, Math.round(COST_RES[tier] * t)) : 0, com: IND[id].comCost };
  }
  function cost(s, id, tier, qty) {
    const c = unitCost(s, id, tier);
    return { prev: c.prev * qty, res: c.res * qty, com: c.com * qty };
  }
  function prevAmount(s, id, tier) { return tier === 0 ? s.ind[id].res : s.ind[id].units[tier - 1]; }
  function maxAffordable(s, id, tier) {
    const c = unitCost(s, id, tier), st = s.ind[id];
    let q = Math.min(Math.floor(prevAmount(s, id, tier) / c.prev), Math.floor(s.comrades / c.com));
    if (c.res) q = Math.min(q, Math.floor(st.res / c.res));
    return Math.max(0, q);
  }
  function buy(s, id, tier, qty) {
    if (!unlocked(s, id)) return 0;
    qty = Math.min(qty, maxAffordable(s, id, tier));
    if (qty <= 0) return 0;
    const c = cost(s, id, tier, qty), st = s.ind[id];
    if (tier === 0) st.res -= c.prev; else st.units[tier - 1] -= c.prev;
    st.res -= c.res;
    s.comrades -= c.com;
    st.units[tier] += qty; st.bought[tier] += qty;
    return qty;
  }
  function towerCost(s) { return Math.ceil(1000 * Math.pow(10, s.tower) * thriftMult(upLv(s, 'thrift'))); }
  function buyTower(s) {
    const c = towerCost(s);
    if (s.ind.agri.res < c) return false;
    s.ind.agri.res -= c; s.tower++; return true;
  }
  function researchCost(s, id) { return Math.ceil(1e6 * Math.pow(1e3, s.ind[id].research) * thriftMult(upLv(s, 'thrift'))); }
  function buyResearch(s, id) {
    const c = researchCost(s, id), st = s.ind[id];
    if (!unlocked(s, id) || st.res < c) return false;
    st.res -= c; st.research++; return true;
  }

  // ---- 手動 ----
  function speech(s) {
    const g = Math.floor(Math.max(1, comradeRate(s) * 2) * Math.pow(2, upLv(s, 'oratory')));
    s.comrades += g; s.speeches++; return g;
  }
  function harvest(s, id) {
    const g = Math.floor(Math.max(1 + s.rank, rateOf(s, id, -1) * 0.5) * Math.pow(2, upLv(s, 'oratory')));
    s.ind[id].res += g; return g;
  }

  // ---- 任務 ----
  function progress(s, m) {
    let cur = 0;
    if (m.t === 'units') cur = s.ind[m.ind].units[m.tier];
    else if (m.t === 'res') cur = s.ind[m.ind].res;
    else if (m.t === 'tower') cur = s.tower;
    else if (m.t === 'research') cur = s.ind[m.ind].research;
    return [Math.min(cur, m.n), m.n];
  }
  function missionText(m) {
    if (m.t === 'units') { const t = IND[m.ind].tiers[m.tier]; return `${t[1]} ${t[0]}を${fmt(m.n)}持つ`; }
    if (m.t === 'res') { const d = IND[m.ind]; return `${d.resIcon} ${d.resName}を${fmt(m.n)}貯める`; }
    if (m.t === 'tower') return `📢 宣伝塔をLv${m.n}にする`;
    if (m.t === 'research') return `🧪 ${IND[m.ind].name}研究所をLv${m.n}にする`;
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
  // 単位は本家ふう：100万まではカンマ、その先 M・B・T、AA〜ZZ、AAA〜ZZZ…（1つ進むごとに1000倍）
  function unitName(g) {
    if (g === 2) return 'M'; if (g === 3) return 'B'; if (g === 4) return 'T';
    const i = g - 5, letter = String.fromCharCode(65 + (i % 26));
    return letter.repeat(2 + Math.floor(i / 26));
  }
  function fmt(n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + fmt(-n);
    if (n < 1e6) return (n < 10 && n % 1) ? n.toFixed(1) : Math.floor(n).toLocaleString('en-US');
    let g = Math.floor(Math.log10(n) / 3);
    let x = n / Math.pow(1000, g);
    if (x >= 999.995) { g++; x /= 1000; }
    return x.toFixed(2) + ' ' + unitName(g);
  }

  const api = { RANKS, TIERS, INDUSTRIES, IND, PLAN_UPS, migrate, upLv, upCost, buyUp, planGain, newPlan,
    steelBonus, armsBonus, fuelLuck, luckChance, luckMult, PLAN_LEN, planEnd, advance, newState, second, tick, offline, unlocked, mult, comradeRate, rateOf,
    cost, unitCost, maxAffordable, buy, towerCost, buyTower, researchCost, buyResearch, speech, harvest,
    progress, missionText, canClaim, claim, rankName, fmt, makeMissions };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.G = api;
})(this);
