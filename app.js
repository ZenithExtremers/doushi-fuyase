/* 同志、増やせ — 画面 */
(function () {
  'use strict';
  const KEY = 'doushi-fuyase-v1';
  const $ = id => document.getElementById(id);
  const fmt = G.fmt;

  // ---------- 保存 ----------
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S || !S.ind || !(S.v >= 1)) S = G.newState(Date.now());
  G.migrate(S);
  function save() { S.last = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  let ind = 'agri';      // 表示中の産業
  let view = 'prod';     // prod / state / plan / info
  const MODES = ['1', '10', '100', 'max'];
  let mode = 0;

  // ---------- 国営ラジオ ----------
  const LINES = [
    '本日のキャベツ収穫量は昨日の127%を達成しました。昨日の数字は機密です。',
    '天気予報：明日は快晴です。偉大なる指導者がそう決定されました。',
    '隣国のキャベツは苦いことが判明しました。科学的根拠は不要です。',
    '同志諸君、休憩は資本主義の罠である。',
    '偉大なる指導者は生まれた瞬間に畑を耕されたと伝えられています。',
    '今月の国民幸福度は過去最高を更新しました。不幸な同志は窓口まで。',
    'キャベツを食べる者は国家を愛する者である。キャベツを残す者は記録される。',
    '本日のニュースは以上です。明日のニュースも以上です。',
    '新しい溶鉱炉は前の溶鉱炉より熱いと公式に認定されました。',
    'ロケット燃料が不足しているという噂は、噂の不足によるデマです。',
    '人口増加計画、目標を前倒しで達成。目標は昨日引き上げられました。',
    '同志の皆さん、眠っている間も生産は続きます。眠らなくても続きます。',
    'キャベツの葉が国旗と同じ緑色なのは偶然ではありません。',
    '本放送は国内唯一の放送局から、唯一の真実をお届けしています。',
    '指導者への拍手は自発的に、かつ最低10分間続けましょう。',
    '兵器工場の生産数は、数えた職員が数え切れなかったほどです。',
    '月面にキャベツ畑を作る計画は、月の同意を得ています。',
    '偉大なる指導者のキャベツ早食い記録は1秒です。2個目は0.5秒です。',
    '本日の配給：キャベツ。明日の配給：キャベツの可能性。',
    '外国のラジオは周波数ごと存在しないことが確認されました。',
    '今年の豊作は3年連続7回目です。',
    '同志よ、隣の同志を増やせ。隣の隣の同志も増やせ。',
  ];
  const radioQueue = [];
  let radioBusy = false;
  function radio(text) { radioQueue.push({ text, urgent: true }); if (!radioBusy) nextRadio(); }
  function nextRadio() {
    const el = $('radioText');
    const item = radioQueue.shift() || { text: LINES[Math.floor(Math.random() * LINES.length)], urgent: false };
    radioBusy = true;
    el.textContent = item.urgent ? '【速報】' + item.text : item.text;
    el.className = 'radio-text' + (item.urgent ? ' urgent' : '');
    const w = el.parentElement.clientWidth, tw = el.scrollWidth;
    const anim = el.animate([{ transform: `translate(${w}px,-50%)` }, { transform: `translate(${-tw}px,-50%)` }],
      { duration: (w + tw) / 70 * 1000, easing: 'linear' });
    anim.onfinish = () => { radioBusy = false; setTimeout(nextRadio, 600); };
  }

  // ---------- 小物 ----------
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function perSec(r) {
    if (r <= 0) return '0 / 秒';
    if (r < 1) return `${fmt(Math.round(1 / r))}秒に1`;
    return `${fmt(Math.floor(r))} / 秒`;
  }
  function left(ms) {
    const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
    return d ? `${d}日${h}時` : h ? `${h}時間${m % 60}分` : `${m % 60}分`;
  }
  function floatText(e, text) {
    const f = el('div', 'float', text);
    const x = e && e.clientX ? e.clientX : window.innerWidth / 2, y = e && e.clientY ? e.clientY : 200;
    f.style.left = (x - 20) + 'px'; f.style.top = (y - 30) + 'px';
    document.body.appendChild(f); setTimeout(() => f.remove(), 800);
  }
  function claimable() { return S.missions.some((m, i) => G.canClaim(S, i)); }
  function tiersOwned(id) { return S.ind[id].units.filter(n => n >= 1).length; }

  // ---------- 任務（上部の3枚） ----------
  let mRefs = [];
  function renderMissions() {
    const box = $('missions'); box.innerHTML = ''; mRefs = [];
    S.missions.forEach((ms, i) => {
      const icon = ms.t === 'units' ? G.IND[ms.ind].tiers[ms.tier][1] : ms.t === 'res' ? G.IND[ms.ind].resIcon : ms.t === 'research' ? '🧪' : '📢';
      const c = el('button', 'mc');
      c.innerHTML = `<div class="mt"><span>${icon}</span><div>${G.missionText(ms).replace(/^\S+ /, '')}</div></div><div class="mp"><i></i><b></b></div>`;
      c.onclick = () => claimMission(i);
      box.appendChild(c);
      mRefs.push({ c, bar: c.querySelector('.mp i'), txt: c.querySelector('.mp b'), i });
    });
  }
  function claimMission(i) {
    const ms = S.missions[i];
    const r = G.claim(S, i);
    if (!r) return;
    save();
    if (r.promoted) promoted(r);
    else { Sound.play('claim'); radio(`任務「${G.missionText(ms).replace(/^\S+ /, '')}」完了！指導部は満足しています。`); renderMissions(); update(); }
  }

  // ---------- 産業タイル ----------
  function renderTiles() {
    const t = $('tiles'); t.innerHTML = '';
    G.INDUSTRIES.forEach(d => {
      const lock = !G.unlocked(S, d.id);
      const b = el('button', 'tile' + (d.id === ind ? ' on' : '') + (lock ? ' lock' : ''), `${lock ? '🔒' : d.resIcon}<em>${lock ? '' : tiersOwned(d.id)}</em>`);
      if (lock) b.querySelector('em').remove();
      b.onclick = () => { ind = d.id; if (view !== 'state') view = 'prod'; setNav(); renderAll(); };
      t.appendChild(b);
    });
  }

  // ---------- 本体 ----------
  let refs = {};
  function renderMain() {
    const m = $('main'); m.innerHTML = ''; refs = {};
    $('modebar').classList.toggle('hidden', view !== 'prod');
    if (view === 'plan') return renderPlan(m);
    if (view === 'info') return renderInfo(m);
    const d = G.IND[ind];
    if (!G.unlocked(S, d.id)) {
      m.appendChild(el('div', 'lockbox', `<div class="big">🔒</div><p><b>${d.name}産業</b>は封鎖中です。</p><p>階級「${G.RANKS[d.unlockRank]}」に昇進すると開放されます。</p>`));
      return;
    }
    if (view === 'state') return renderState(m, d);
    // 生産の段（持っている段＋次の1段まで表示）
    const st = S.ind[d.id];
    let show = 0;
    for (let k = 0; k < G.TIERS; k++) if (st.units[k] >= 1) show = k + 1;
    show = Math.min(G.TIERS, Math.max(1, show + 1));
    refs.rows = [];
    for (let k = 0; k < show; k++) {
      const t = d.tiers[k];
      const row = el('div', 'gen');
      row.innerHTML = `<div class="gl"><div class="gi">${t[1]}</div><div class="cnt"></div></div>
        <div class="gr"><div class="bar"><i></i><b></b></div><button class="genbuy"></button></div>`;
      const b = row.querySelector('.genbuy');
      b.onclick = () => {
        const n = G.buy(S, d.id, k, wantQty(d.id, k));
        if (!n) return;
        Sound.play('buy');
        if (S.ind[d.id].bought[k] === n && k > 0) { radio(`${t[0]}が初めて建設されました！${d.name}の未来は明るい！`); renderMain(); renderTiles(); }
        update();
      };
      m.appendChild(row);
      refs.rows.push({ row, cnt: row.querySelector('.cnt'), fill: row.querySelector('.bar i'), rate: row.querySelector('.bar b'), b, k });
    }
    if (show < G.TIERS) m.appendChild(el('div', 'lockbox', `<p style="font-size:12px">次の段：${d.tiers[show][1]} ${d.tiers[show][0]}（${d.tiers[show - 1][0]}を持つと現れる）</p>`));
    update();
  }
  function wantQty(id, k) {
    const max = G.maxAffordable(S, id, k);
    return MODES[mode] === 'max' ? Math.max(1, max) : +MODES[mode];
  }

  // 国家計画（研究所・宣伝塔）
  function renderState(m, d) {
    m.appendChild(el('div', 'bighead', `<div class="s">国家計画</div><div class="l">${d.resIcon} ${d.name}</div>`));
    const c1 = el('div', 'card');
    c1.innerHTML = `<div class="urow"><div class="ui">🧪</div><div class="ut"><b>${d.name}研究所</b><p data-r="rs"></p></div><button class="ubtn" data-r="rb"></button></div>`;
    m.appendChild(c1);
    refs.research = { sub: c1.querySelector('[data-r=rs]'), b: c1.querySelector('[data-r=rb]') };
    refs.research.b.onclick = () => { if (G.buyResearch(S, d.id)) { Sound.play('upgrade'); radio(`${d.name}研究所が画期的な発見！${d.name}の全生産が${1 + S.ind[d.id].research}倍になりました！`); update(); } };
    const c2 = el('div', 'card');
    c2.innerHTML = `<div class="urow"><div class="ui">📢</div><div class="ut"><b>宣伝塔</b><p data-r="ts"></p></div><button class="ubtn" data-r="tb"></button></div><p>宣伝塔はキャベツで建てます。同志が毎秒増える量が上がります。</p>`;
    m.appendChild(c2);
    refs.tower = { sub: c2.querySelector('[data-r=ts]'), b: c2.querySelector('[data-r=tb]') };
    refs.tower.b.onclick = () => { if (G.buyTower(S)) { Sound.play('buy'); if (S.tower % 5 === 0) radio(`宣伝塔がLv${S.tower}に！国民の${Math.floor(90 + Math.random() * 10)}%が自発的に同志になりました！`); update(); } };
    update();
  }

  // 五カ年計画
  function renderPlan(m) {
    m.appendChild(el('div', 'bighead', `<div class="s">現在</div><div class="l">第${S.plan.n}次五カ年計画</div><div class="s">期限まで 残り<b data-r="left"></b>（期限が来ると自動で次の計画へ）</div>`));
    refs.left = m.querySelector('[data-r=left]');
    const box = el('div', 'card');
    box.innerHTML = `<h3>次の五カ年計画へ</h3>
      <p>引き継ぐ：🧪研究所Lv・📢宣伝塔Lv・📅計画ポイントと永久強化<br>なくなる：資源・生産者・同志・階級・勲章・任務<br>ポイントは今持っている資源が多いほど増えます。鋼材は2倍・砲弾は3倍・燃料は4倍に数えます。</p>
      <div class="urow" style="margin-top:8px"><div class="ut"><b data-r="gain"></b></div><button class="ubtn" data-r="go">次の計画へ</button></div>`;
    m.appendChild(box);
    refs.gain = box.querySelector('[data-r=gain]');
    box.querySelector('[data-r=go]').onclick = confirmPlan;
    m.appendChild(el('div', 'sect', '▼ 永久強化（やり直しても消えない）'));
    refs.ups = [];
    G.PLAN_UPS.forEach(u => {
      const c = el('div', 'card');
      c.innerHTML = `<div class="urow"><div class="ui">${u.icon}</div><div class="ut"><b></b><p></p></div><button class="ubtn"></button></div>`;
      const b = c.querySelector('.ubtn');
      b.onclick = () => { if (G.buyUp(S, u.id)) { Sound.play('upgrade'); radio(`「${u.name}」が発令されました！全国民が歓喜の涙を流しています！`); save(); update(); } };
      m.appendChild(c);
      refs.ups.push({ u, nm: c.querySelector('.ut b'), sub: c.querySelector('.ut p'), b });
    });
    update();
  }
  function confirmPlan() {
    const gain = G.planGain(S);
    $('modalCard').innerHTML = `<div class="big">📅</div><h2>第${S.plan.n + 1}次五カ年計画</h2>
      <p>今の国家をまっさらにして、計画ポイントを<b>${gain}</b>受け取ります。</p>
      <p style="font-size:12px;color:#bbb">研究所と宣伝塔のLv、永久強化は引き継ぎます。</p>
      <button class="ok" id="planGo">計画を始める</button>
      <button class="danger" id="planNo" style="margin-top:12px">やめておく</button>`;
    $('modal').classList.remove('hidden');
    $('planNo').onclick = () => $('modal').classList.add('hidden');
    $('planGo').onclick = () => {
      S = G.newPlan(S, Date.now()); save(); Sound.play('plan');
      $('modal').classList.add('hidden');
      radio(`第${S.plan.n}次五カ年計画が始まりました！前の計画は予定を大幅に上回って達成されたことになりました！`);
      ind = 'agri'; renderAll();
    };
  }

  // 記録
  function renderInfo(m) {
    const atTop = S.rank >= G.RANKS.length - 1;
    m.appendChild(el('div', 'bighead', `<div class="s">現在の階級</div><div class="l">${G.rankName(S)}</div><div class="s">${atTop ? '任務を3つ果たすごとに★' : '任務を3つ果たして ' + G.RANKS[S.rank + 1] + ' へ昇進'}</div>`));
    const c = el('div', 'card');
    c.innerHTML = `<h3>ボーナス</h3>
      <p>階級：資源 +${S.rank * 25}%／同志 +${S.rank * 50}%</p>
      <p>🎖️ 勲章 ${S.medals}個：全資源 +${S.medals * 10}%</p>
      <p>🍀 幸運：毎秒 ${Math.round(G.luckChance(S) * 100)}% で生産×${G.luckMult(S)}</p>
      <h3 style="margin-top:12px">産業の効果（持っている量の桁数で上がる）</h3>
      <p>🔩 鋼材：全資源の生産 +${Math.round((G.steelBonus(S) - 1) * 100)}%（1桁ごとに+1%）</p>
      <p>💣 砲弾：同志の増える速さ +${Math.round((G.armsBonus(S) - 1) * 100)}%（1桁ごとに+1%）</p>
      <p>🛢️ 燃料：幸運の確率 +${G.fuelLuck(S)}%（10桁ごとに+1%）</p>
      <p>📅 五カ年計画のポイントは 農業×1・鉄鋼×2・兵器×3・宇宙開発×4 の重みで数えます</p>
      <p>📣 演説した回数：${S.speeches}回</p>
      <h3 style="margin-top:12px">階級の順番</h3><p>${G.RANKS.join(' → ')}</p>`;
    m.appendChild(c);
    const reset = el('button', 'danger', 'データを消去して最初から');
    reset.onclick = () => { if (confirm('本当に最初からやり直しますか？（元に戻せません）')) { localStorage.removeItem(KEY); S = G.newState(Date.now()); ind = 'agri'; view = 'prod'; setNav(); renderAll(); } };
    m.appendChild(reset);
  }

  // ---------- 数字の更新 ----------
  function update() {
    $('rank').textContent = G.rankName(S);
    $('com').textContent = fmt(S.comrades);
    $('pts').textContent = fmt(S.plan.pts);
    $('medals').textContent = fmt(S.medals);
    $('planTime').textContent = `第${S.plan.n}次 残り${left(G.planEnd(S) - Date.now())}`;
    $('emDot').hidden = !claimable();
    const done = S.missions.filter(x => x.done).length;
    const seg = $('seg');
    if (seg.children.length !== 3) seg.innerHTML = '<i></i><i></i><i></i>';
    [...seg.children].forEach((x, i) => x.classList.toggle('on', i < done));
    $('segTxt').textContent = `${done}/3`;
    mRefs.forEach(r => {
      const ms = S.missions[r.i]; if (!ms) return;
      const [c, n] = G.progress(S, ms);
      r.bar.style.width = (ms.done ? 100 : Math.min(100, c / n * 100)) + '%';
      r.txt.textContent = ms.done ? '完了' : `${fmt(c)} / ${fmt(n)}`;
      r.c.classList.toggle('ready', !ms.done && G.canClaim(S, r.i));
      r.c.classList.toggle('done', ms.done);
    });
    const d = G.IND[ind], st = S.ind[d.id];
    $('resIcon').textContent = d.resIcon;
    $('resAmt').textContent = fmt(st.res);
    const eff = { steel: `全資源 +${Math.round((G.steelBonus(S) - 1) * 100)}%`, arms: `同志 +${Math.round((G.armsBonus(S) - 1) * 100)}%`, space: `幸運 +${G.fuelLuck(S)}%` }[d.id];
    $('rateInfo').textContent = `${d.resIcon} ${perSec(G.rateOf(S, d.id, -1))}　倍率×${fmt(G.mult(S, d.id))}　` + (eff ? `効果：${eff}` : `👥 ${perSec(G.comradeRate(S))}`);
    $('modeBtn').textContent = MODES[mode] === 'max' ? '最大' : '×' + MODES[mode];

    if (refs.rows) refs.rows.forEach(r => {
      const k = r.k, t = d.tiers[k];
      const lowerIcon = k === 0 ? d.resIcon : d.tiers[k - 1][1];
      r.cnt.textContent = fmt(st.units[k]);
      const rate = G.rateOf(S, d.id, k - 1);
      r.rate.textContent = `${lowerIcon} ${perSec(rate)}`;
      const carry = st.cr ? (k === 0 ? st.cr[G.TIERS] : st.cr[k - 1]) || 0 : 0;
      r.fill.style.width = rate <= 0 ? '0%' : rate >= 1 ? '100%' : Math.round(carry * 100) + '%';
      const max = G.maxAffordable(S, d.id, k);
      const q = MODES[mode] === 'max' ? Math.max(1, max) : +MODES[mode];
      const c = G.cost(S, d.id, k, q);
      r.b.innerHTML = `×${fmt(q)} ${t[0]}を${k === 0 ? '雇う' : '建てる'}<small>${lowerIcon}${fmt(c.prev)}${k ? ' ' + d.resIcon + fmt(c.res) : ''} 👥${fmt(c.com)}</small>`;
      r.b.disabled = max < q;
      r.row.classList.toggle('locked', st.units[k] < 1 && max < 1);
    });
    if (refs.research) {
      const rc = G.researchCost(S, d.id);
      refs.research.sub.textContent = `Lv${st.research}：${d.name}の全段の生産×${1 + st.research} → 次は×${2 + st.research}`;
      refs.research.b.innerHTML = `研究する<small>${d.resIcon}${fmt(rc)}</small>`;
      refs.research.b.disabled = st.res < rc;
    }
    if (refs.tower) {
      const tc = G.towerCost(S);
      refs.tower.sub.textContent = `Lv${S.tower}：同志 毎秒 基本${fmt(Math.pow(1 + S.tower, 2))}人 → 次は${fmt(Math.pow(2 + S.tower, 2))}人`;
      refs.tower.b.innerHTML = `建て増す<small>🥬${fmt(tc)}</small>`;
      refs.tower.b.disabled = S.ind.agri.res < tc;
    }
    if (refs.ups) {
      refs.left.textContent = left(G.planEnd(S) - Date.now());
      refs.gain.textContent = `今やり直すと 📅+${G.planGain(S)}`;
      refs.ups.forEach(r => {
        const lv = G.upLv(S, r.u.id), max = lv >= r.u.max, c = G.upCost(S, r.u.id);
        r.nm.textContent = `${r.u.name}　Lv${lv}`;
        r.sub.textContent = max ? r.u.desc(lv) + '（最大）' : `${r.u.desc(lv)} → 次：${r.u.desc(lv + 1)}`;
        r.b.innerHTML = max ? '最大' : `発令する<small>📅${c}</small>`;
        r.b.disabled = max || S.plan.pts < c;
      });
    }
  }

  function renderAll() { renderMissions(); renderTiles(); renderMain(); update(); }

  // ---------- モーダル ----------
  function modal(html) {
    $('modalCard').innerHTML = html + '<button class="ok" id="ok">了解しました、指導者</button>';
    $('modal').classList.remove('hidden');
    $('ok').onclick = () => $('modal').classList.add('hidden');
  }
  function promoted(r) {
    Sound.play('promote');
    const name = G.rankName(S);
    let extra = '';
    if (r.unlocked) extra = `<p><b>${r.unlocked.resIcon} ${r.unlocked.name}産業</b>が開放されました！</p>`;
    if (S.rank >= G.RANKS.length - 1 && !r.stars) extra += '<p>あなたは国家の頂点に立ちました。<br>ここからは任務ごとに🎖️勲章が授与されます。</p>';
    modal(`<div class="big">🎖️</div><h2>昇進！</h2><p>あなたは<b>「${name}」</b>になりました。</p>${extra}`);
    radio(S.rank >= G.RANKS.length - 1 && r.stars
      ? `偉大なる指導者が★${r.stars}を獲得！全国民が自発的に3日間踊り続けています！`
      : `同志「${name}」が誕生！全国民が自発的に祝賀パレードを開始しました！`);
    if (r.unlocked) radio(`${r.unlocked.name}産業が解禁されました。${r.unlocked.resName}を増やせ！`);
    renderAll();
  }
  function hms(sec) { const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return (h ? h + '時間' : '') + m + '分'; }
  function showOffline(rep) {
    if (!rep || rep.sec < 60) return;
    const li = rep.gains.filter(g => g.n >= 1).map(g => `<li><span>${g.icon} ${g.name}</span><b>+${fmt(g.n)}</b></li>`).join('');
    modal(`<div class="big">📻</div><h2>不在中の報告</h2><p>指導者が不在の${hms(rep.sec)}、同志たちは一睡もせず働きました。</p><ul>${li}</ul>`);
    radio(`偉大なる指導者のお戻りです！不在の${hms(rep.sec)}も生産は止まりませんでした！`);
  }
  // 不在中の生産＋期限による自動の計画切り替え
  function catchUp(now) {
    const r = G.advance(S, now);
    S = r.s;
    if (r.plans.length) {
      Sound.play('plan');
      const total = r.plans.reduce((a, p) => a + p.gain, 0);
      const li = r.plans.map(p => `<li><span>第${p.from}次計画 終了</span><b>+${p.gain}</b></li>`).join('');
      modal(`<div class="big">📅</div><h2>計画の期限</h2><p>五カ年計画の期限が来たため、自動で<b>第${S.plan.n}次五カ年計画</b>が始まりました。</p><ul>${li}</ul><p>計画ポイント 合計 📅+${total}</p>`);
      radio(`第${S.plan.n}次五カ年計画が始まりました！前の計画はすべて予定どおり達成されたことになりました！`);
      save(); ind = 'agri'; renderAll();
    } else showOffline(r.rep);
    lastT = now; update();
  }

  // ---------- 操作 ----------
  function doSpeech(e) {
    Sound.play('speech'); const g = G.speech(S); floatText(e, '+' + fmt(g) + '人');
    if (S.speeches % 25 === 0) radio(`指導者の${S.speeches}回目の演説に感動し、同志が${fmt(g)}人増えました！`);
    update();
  }
  $('speech').onclick = doSpeech;
  $('speechMini').onclick = doSpeech;
  $('resBig').onclick = e => {
    if (!G.unlocked(S, ind)) return;
    Sound.play('tap'); const g = G.harvest(S, ind); floatText(e, '+' + fmt(g)); update();
  };
  $('modeBtn').onclick = () => { mode = (mode + 1) % MODES.length; update(); };
  $('emblem').onclick = () => { const i = S.missions.findIndex((m, j) => G.canClaim(S, j)); if (i >= 0) claimMission(i); };
  function setNav() { document.querySelectorAll('.bottom [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view)); }
  document.querySelectorAll('.bottom [data-v]').forEach(b => b.onclick = () => { view = b.dataset.v; setNav(); renderMain(); update(); });
  const mute = $('mute');
  mute.textContent = Sound.isOn() ? '🔊' : '🔇';
  mute.onclick = () => { mute.textContent = Sound.toggle() ? '🔊' : '🔇'; };

  // ---------- ループ（数値は1秒ごと） ----------
  let lastT = Date.now();
  let shownTiers = '';
  function loop() {
    const now = Date.now(), n = Math.floor((now - lastT) / 1000);
    if (n < 1) return;
    if (n > 5 || now >= G.planEnd(S)) { S.last = lastT; catchUp(now); return; }
    for (let i = 0; i < n; i++) { const lucky = G.second(S); if (lucky) luckyFlash(lucky); }
    lastT += n * 1000; S.last = lastT;
    // 新しい段が出たら作り直す
    const sig = G.INDUSTRIES.map(d => tiersOwned(d.id)).join(',');
    if (sig !== shownTiers) { shownTiers = sig; renderTiles(); if (view === 'prod') renderMain(); }
    update();
  }
  function luckyFlash(m) {
    const f = el('div', 'lucky', `🍀 幸運！ 生産×${m}`);
    document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else catchUp(Date.now()); });
  window.addEventListener('pagehide', save);

  // 起動
  renderAll();
  catchUp(Date.now());
  lastT = Date.now();
  shownTiers = G.INDUSTRIES.map(d => tiersOwned(d.id)).join(',');
  setInterval(loop, 100);
  setInterval(save, 3000);
  setTimeout(nextRadio, 300);
  if (S.speeches === 0 && S.rank === 0) radio('ようこそ、新たなる同志よ。キャベツを増やし、同志を増やし、国家を増やせ！');

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
