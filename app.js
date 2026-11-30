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

  let tab = 'agri';
  let qty = '1';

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
    const dur = (w + tw) / 70 * 1000;
    const anim = el.animate([{ transform: `translate(${w}px,-50%)` }, { transform: `translate(${-tw}px,-50%)` }],
      { duration: dur, easing: 'linear' });
    anim.onfinish = () => { radioBusy = false; setTimeout(nextRadio, 600); };
  }

  // ---------- タブ ----------
  function claimable() { return S.missions.some((m, i) => G.canClaim(S, i)); }
  function renderTabs() {
    const nav = $('tabs');
    nav.innerHTML = '';
    const items = G.INDUSTRIES.map(d => ({ id: d.id, label: (G.unlocked(S, d.id) ? d.resIcon + ' ' : '🔒 ') + d.name, locked: !G.unlocked(S, d.id) }));
    items.push({ id: 'mission', label: '📜 任務' });
    items.push({ id: 'plan', label: '📅 計画' });
    items.forEach(it => {
      const b = document.createElement('button');
      b.textContent = it.label;
      if (it.id === tab) b.className = 'on';
      else if (it.locked) b.className = 'locked';
      if (it.id === 'mission') { const d = document.createElement('i'); d.className = 'dot'; d.id = 'mdot'; d.hidden = !claimable(); b.appendChild(d); }
      b.onclick = () => { tab = it.id; renderTabs(); renderMain(); };
      nav.appendChild(b);
    });
  }

  // ---------- 本体 ----------
  let refs = {};
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  function renderMain() {
    const m = $('main');
    m.innerHTML = ''; refs = {}; m.scrollTop = 0;
    $('buybar').classList.toggle('hidden', tab === 'mission' || tab === 'plan');
    if (tab === 'mission') return renderMissions(m);
    if (tab === 'plan') return renderPlan(m);
    const d = G.IND[tab];
    if (!G.unlocked(S, d.id)) {
      m.appendChild(el('div', 'locked-box', `<div class="big">🔒</div><p><b>${d.name}産業</b>は封鎖中です。</p><p>階級「${G.RANKS[d.unlockRank]}」に昇進すると開放されます。</p>`));
      return;
    }
    // 資源
    const card = el('div', 'rescard');
    const ic = el('button', 'resicon', d.resIcon);
    ic.onclick = e => { Sound.play('tap'); const g = G.harvest(S, d.id); floatText(e, '+' + fmt(g)); update(); };
    const info = el('div', 'resinfo');
    info.innerHTML = `<div class="resname">${d.resName}</div><div class="resamt" data-r="amt"></div><div class="resrate" data-r="rate"></div><div class="hint">アイコンをタップで手作業</div>`;
    card.append(ic, info); m.appendChild(card);
    refs.amt = info.querySelector('[data-r=amt]'); refs.rate = info.querySelector('[data-r=rate]');

    // 生産者
    refs.rows = [];
    m.appendChild(el('div', 'section-title', '▼ 生産の階層（上の段が下の段を生む）'));
    for (let k = 0; k < G.TIERS; k++) {
      const t = d.tiers[k];
      const row = el('div', 'row');
      row.innerHTML = `<div class="ic">${t[1]}</div><div class="info"><div class="nm">${t[0]}</div><div class="own"></div><div class="sub"></div></div>`;
      const b = el('button', 'buy');
      b.onclick = () => { const n = G.buy(S, d.id, k, wantQty(d.id, k)); if (n) { Sound.play('buy'); if (S.ind[d.id].bought[k] === n && k > 0) radio(`${t[0]}が初めて建設されました！${d.name}の未来は明るい！`); update(); } };
      row.appendChild(b); m.appendChild(row);
      refs.rows.push({ own: row.querySelector('.own'), sub: row.querySelector('.sub'), b, k });
    }

    // 強化
    m.appendChild(el('div', 'section-title', '▼ 国家計画'));
    const rr = el('div', 'row special');
    rr.innerHTML = `<div class="ic">🧪</div><div class="info"><div class="nm">${d.name}研究所</div><div class="sub"></div></div>`;
    const rb = el('button', 'buy');
    rb.onclick = () => { if (G.buyResearch(S, d.id)) { Sound.play('upgrade'); radio(`${d.name}研究所が画期的な発見！${d.resName}の生産が2倍になりました！`); update(); } };
    rr.appendChild(rb); m.appendChild(rr);
    refs.research = { sub: rr.querySelector('.sub'), b: rb };

    if (d.id === 'agri') {
      const tr = el('div', 'row special');
      tr.innerHTML = `<div class="ic">📢</div><div class="info"><div class="nm">宣伝塔</div><div class="sub"></div></div>`;
      const tb = el('button', 'buy');
      tb.onclick = () => { if (G.buyTower(S)) { Sound.play('buy'); if (S.tower % 5 === 0) radio(`宣伝塔がLv${S.tower}に！国民の${Math.floor(90 + Math.random() * 10)}%が自発的に同志になりました！`); update(); } };
      tr.appendChild(tb); m.appendChild(tr);
      refs.tower = { sub: tr.querySelector('.sub'), b: tb };
    }
    update();
  }

  function wantQty(id, k) {
    const max = G.maxAffordable(S, id, k);
    if (qty === 'max') return Math.max(1, max);
    return +qty;
  }

  function renderMissions(m) {
    const atTop = S.rank >= G.RANKS.length - 1;
    const head = el('div', 'mhead');
    head.innerHTML = atTop
      ? `<div class="from">終わりなき国家計画</div><div class="to">${G.rankName(S)} → ★${S.stars + 1}</div>`
      : `<div class="from">任務を3つ果たして昇進せよ</div><div class="to">${G.RANKS[S.rank]} → ${G.RANKS[S.rank + 1]}</div>`;
    m.appendChild(head);
    refs.missions = [];
    S.missions.forEach((ms, i) => {
      const c = el('div', 'mission' + (ms.done ? ' done' : ''));
      c.innerHTML = `<div class="mt">${G.missionText(ms)}</div><div class="bar"><i></i></div><div class="mrow"><div class="pt"></div></div>`;
      const b = el('button', 'claim', ms.done ? '完了' : '報告する');
      b.onclick = () => {
        const r = G.claim(S, i);
        if (!r) return;
        save();
        if (r.promoted) promoted(r); else { Sound.play('claim'); radio(`任務「${G.missionText(ms).replace(/^\S+ /, '')}」完了！指導部は満足しています。`); renderMain(); renderTabs(); }
      };
      c.querySelector('.mrow').appendChild(b);
      m.appendChild(c);
      refs.missions.push({ bar: c.querySelector('.bar i'), pt: c.querySelector('.pt'), b, i });
    });
    if (S.medals || atTop) m.appendChild(el('div', 'medals', `🎖️ 勲章 ${S.medals}個（全資源の生産 +${S.medals * 10}%）`));
    m.appendChild(el('div', 'medals', `階級ボーナス：資源 +${S.rank * 25}%／同志 +${S.rank * 50}%`));
    const reset = el('button', 'danger', 'データを消去して最初から');
    reset.onclick = () => { if (confirm('本当に最初からやり直しますか？（元に戻せません）')) { localStorage.removeItem(KEY); S = G.newState(Date.now()); tab = 'agri'; renderTabs(); renderMain(); } };
    m.appendChild(reset);
    update();
  }

  function renderPlan(m) {
    const head = el('div', 'mhead');
    head.innerHTML = `<div class="from">現在</div><div class="to">第${S.plan.n}次五カ年計画</div><div class="from" style="margin-top:6px">計画ポイント <b data-r="pts" style="font-size:20px;color:#fff"></b></div>`;
    m.appendChild(head);
    refs.pts = head.querySelector('[data-r=pts]');

    m.appendChild(el('div', 'section-title', '▼ 次の五カ年計画へ'));
    const box = el('div', 'mission');
    box.innerHTML = `<div class="mt">国家をまっさらにして、計画をやり直す</div>
      <div class="sub" style="font-size:13px;color:#8b0d1f;font-weight:700;margin-bottom:6px">期限まで 残り<span data-r="left"></span>（期限が来ると自動で次の計画へ）</div>
      <div class="sub" style="font-size:12px;color:#6b6152;line-height:1.6">
      引き継ぐ：🧪研究所Lv・📢宣伝塔Lv・計画ポイントと永久強化<br>
      なくなる：資源・生産者・同志・階級・勲章・任務<br>
      もらえるポイント：今持っている資源（キャベツ・鋼材・砲弾・燃料）が多いほど増える</div>
      <div class="mrow"><div class="pt" data-r="gain"></div></div>`;
    const go = el('button', 'claim', '次の計画へ');
    go.onclick = confirmPlan;
    box.querySelector('.mrow').appendChild(go); m.appendChild(box);
    refs.gain = box.querySelector('[data-r=gain]'); refs.go = go; refs.left = box.querySelector('[data-r=left]');

    m.appendChild(el('div', 'section-title', '▼ 永久強化（やり直しても消えない）'));
    refs.ups = [];
    G.PLAN_UPS.forEach(u => {
      const row = el('div', 'row special');
      row.innerHTML = `<div class="ic">${u.icon}</div><div class="info"><div class="nm"></div><div class="sub"></div></div>`;
      const b = el('button', 'buy');
      b.onclick = () => { if (G.buyUp(S, u.id)) { Sound.play('upgrade'); radio(`「${u.name}」が発令されました！全国民が歓喜の涙を流しています！`); save(); update(); } };
      row.appendChild(b); m.appendChild(row);
      refs.ups.push({ u, nm: row.querySelector('.nm'), sub: row.querySelector('.sub'), b });
    });
    update();
  }
  function confirmPlan() {
    const gain = G.planGain(S);
    $('modalCard').innerHTML = `<div class="big">📅</div><h2>第${S.plan.n + 1}次五カ年計画</h2>
      <p>今の国家をまっさらにして、計画ポイントを<b>${gain}</b>受け取ります。</p>
      <p style="font-size:12px;color:#6b6152">研究所と宣伝塔のLv、永久強化は引き継ぎます。</p>
      <button class="ok" id="planGo">計画を始める</button>
      <button class="danger" id="planNo" style="margin-top:12px">やめておく</button>`;
    $('modal').classList.remove('hidden');
    $('planNo').onclick = () => $('modal').classList.add('hidden');
    $('planGo').onclick = () => {
      S = G.newPlan(S, Date.now()); save(); Sound.play('plan');
      $('modal').classList.add('hidden');
      radio(`第${S.plan.n}次五カ年計画が始まりました！前の計画は予定を大幅に上回って達成されたことになりました！`);
      tab = 'plan'; renderTabs(); renderMain();
    };
  }

  // ---------- 数字の更新 ----------
  function update() {
    $('rank').textContent = G.rankName(S);
    $('rankLabel').textContent = `第${S.plan.n}次計画 残り${left(G.planEnd(S) - Date.now())}`;
    $('com').textContent = fmt(S.comrades);
    $('comRate').textContent = fmt(G.comradeRate(S));
    const dot = $('mdot'); if (dot) dot.hidden = !claimable();
    if (tab === 'plan') {
      if (!refs.ups) return;
      refs.pts.textContent = S.plan.pts;
      const g = G.planGain(S);
      refs.gain.textContent = `今やり直すと +${g} ポイント`;
      refs.left.textContent = left(G.planEnd(S) - Date.now());
      refs.ups.forEach(r => {
        const lv = G.upLv(S, r.u.id), max = lv >= r.u.max, c = G.upCost(S, r.u.id);
        r.nm.textContent = `${r.u.name}　Lv${lv}`;
        r.sub.textContent = max ? r.u.desc(lv) + '（最大）' : `${r.u.desc(lv)} → 次：${r.u.desc(lv + 1)}`;
        r.b.innerHTML = max ? '最大' : `発令する<small>📅${c}ポイント</small>`;
        r.b.disabled = max || S.plan.pts < c;
      });
      return;
    }
    if (tab === 'mission') {
      (refs.missions || []).forEach(r => {
        const ms = S.missions[r.i]; const [c, n] = G.progress(S, ms);
        r.bar.style.width = (ms.done ? 100 : Math.min(100, c / n * 100)) + '%';
        r.pt.textContent = ms.done ? '達成済み' : `${fmt(c)} / ${fmt(n)}`;
        r.b.disabled = ms.done || !G.canClaim(S, r.i);
      });
      return;
    }
    const d = G.IND[tab];
    if (!refs.rows) return;
    const st = S.ind[d.id];
    refs.amt.textContent = fmt(st.res);
    refs.rate.textContent = `${perSec(G.rateOf(S, d.id, -1))}（倍率×${fmt(G.mult(S, d.id))}）`;
    refs.rows.forEach(r => {
      const k = r.k, t = d.tiers[k];
      const lower = k === 0 ? d.resName : d.tiers[k - 1][0];
      r.own.textContent = fmt(st.units[k]);
      r.sub.textContent = `${lower} ${perSec(G.rateOf(S, d.id, k - 1))}`;
      const max = G.maxAffordable(S, d.id, k);
      const q = qty === 'max' ? Math.max(1, max) : +qty;
      const c = G.cost(S, d.id, k, q);
      const prevIcon = k === 0 ? d.resIcon : d.tiers[k - 1][1];
      r.b.innerHTML = `${k === 0 ? '雇う' : '建てる'} ×${fmt(q)}<small>${prevIcon}${fmt(c.prev)}${k ? ' ' + d.resIcon + fmt(c.res) : ''} 👥${fmt(c.com)}</small>`;
      r.b.disabled = max < q;
    });
    const rc = G.researchCost(S, d.id);
    refs.research.sub.textContent = `Lv${st.research}：${d.resName}の生産×2`;
    refs.research.b.innerHTML = `研究する<small>${d.resIcon}${fmt(rc)}</small>`;
    refs.research.b.disabled = st.res < rc;
    if (refs.tower) {
      const tc = G.towerCost(S);
      refs.tower.sub.textContent = `Lv${S.tower}：同志 毎秒 基本${fmt(Math.pow(1 + S.tower, 2))}人`;
      refs.tower.b.innerHTML = `建て増す<small>🥬${fmt(tc)}</small>`;
      refs.tower.b.disabled = S.ind.agri.res < tc;
    }
  }

  // 1秒に1未満なら「〇秒に1」と表示
  function perSec(r) {
    if (r <= 0) return '毎秒 +0';
    if (r < 1) return `${fmt(Math.round(1 / r))}秒に+1`;
    return `毎秒 +${fmt(Math.floor(r))}`;
  }
  function floatText(e, text) {
    const f = el('div', 'float', text);
    const x = e.clientX || window.innerWidth / 2, y = e.clientY || 200;
    f.style.left = (x - 20) + 'px'; f.style.top = (y - 30) + 'px';
    document.body.appendChild(f); setTimeout(() => f.remove(), 800);
  }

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
    renderTabs(); renderMain();
  }
  function hms(sec) { const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return (h ? h + '時間' : '') + m + '分'; }
  function left(ms) {
    const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
    return d ? `${d}日${h}時間` : h ? `${h}時間${m % 60}分` : `${m % 60}分`;
  }
  // 不在中の生産＋期限による自動の計画切り替え
  function catchUp(now) {
    const r = G.advance(S, now);
    const changed = r.plans.length > 0;
    S = r.s;
    if (changed) {
      Sound.play('plan');
      const total = r.plans.reduce((a, p) => a + p.gain, 0);
      const li = r.plans.map(p => `<li><span>第${p.from}次計画 終了</span><b>+${p.gain}pt</b></li>`).join('');
      modal(`<div class="big">📅</div><h2>計画の期限</h2><p>五カ年計画の期限が来たため、自動で<b>第${S.plan.n}次五カ年計画</b>が始まりました。</p><ul>${li}</ul><p>計画ポイント 合計 +${total}</p>`);
      radio(`第${S.plan.n}次五カ年計画が始まりました！前の計画はすべて予定どおり達成されたことになりました！`);
      save(); renderTabs(); renderMain();
    } else showOffline(r.rep);
    lastT = now; update();
  }
  function showOffline(rep) {
    if (!rep || rep.sec < 60) return;
    const li = rep.gains.filter(g => g.n >= 1).map(g => `<li><span>${g.icon} ${g.name}</span><b>+${fmt(g.n)}</b></li>`).join('');
    modal(`<div class="big">📻</div><h2>不在中の報告</h2><p>指導者が不在の${hms(rep.sec)}、同志たちは一睡もせず働きました。</p>` +
      `<ul>${li}</ul>`);
    radio(`偉大なる指導者のお戻りです！不在の${hms(rep.sec)}も生産は止まりませんでした！`);
  }

  // ---------- 操作 ----------
  $('speech').onclick = e => {
    Sound.play('speech'); const g = G.speech(S); floatText(e, '+' + fmt(g) + '人');
    if (S.speeches % 25 === 0) radio(`指導者の${S.speeches}回目の演説に感動し、同志が${fmt(g)}人増えました！`);
    update();
  };
  const mute = $('mute');
  mute.textContent = Sound.isOn() ? '🔊' : '🔇';
  mute.onclick = () => { mute.textContent = Sound.toggle() ? '🔊' : '🔇'; };
  document.querySelectorAll('#buybar button').forEach(b => b.onclick = () => {
    qty = b.dataset.q;
    document.querySelectorAll('#buybar button').forEach(x => x.classList.toggle('on', x === b));
    update();
  });

  // ---------- ループ ----------
  // 数値は1秒ごとにまとめて増える
  let lastT = Date.now();
  function loop() {
    const now = Date.now(), n = Math.floor((now - lastT) / 1000);
    if (n < 1) return;
    if (n > 5 || now >= G.planEnd(S)) { S.last = lastT; catchUp(now); return; }
    for (let i = 0; i < n; i++) { const lucky = G.second(S); if (lucky) luckyFlash(lucky); }
    lastT += n * 1000; S.last = lastT;
    update();
  }
  function luckyFlash(m) {
    const f = el('div', 'lucky', `🍀 幸運！ 生産×${m}`);
    document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
    else catchUp(Date.now());
  });
  window.addEventListener('pagehide', save);

  // 起動
  catchUp(Date.now());
  lastT = Date.now();
  renderTabs(); renderMain();
  setInterval(loop, 100);
  setInterval(save, 3000);
  setTimeout(nextRadio, 300);
  if (S.speeches === 0 && S.rank === 0) radio('ようこそ、新たなる同志よ。キャベツを増やし、同志を増やし、国家を増やせ！');

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
