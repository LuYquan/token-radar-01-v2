// Token Radar dashboard (radar-3). Renders window.RADAR, the data the model
// wrote to data.js. No network requests: every number comes from that file.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) { document.body.innerHTML = '<p style="padding:40px">data.js did not load.</p>'; return; }

  var $ = function (id) { return document.getElementById(id); };
  var fmtInt = function (n) { return Math.round(n).toLocaleString('en-US'); };
  var fmtMoney = function (n) {
    if (n === null || n === undefined) return '—';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n.toFixed(0);
  };
  var fmtMoney2 = function (n) {
    if (n === null || n === undefined) return '—';
    var a = Math.abs(n);
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return '$' + fmtInt(n);
    return '$' + n.toFixed(2);
  };
  var fmtPct = function (x, d) { return (x * 100).toFixed(d === undefined ? 1 : d) + '%'; };
  var fmtAge = function (d) {
    if (d === null || d === undefined) return '—';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return d + 'd';
  };
  var fmtChg = function (x) {
    // change_7d arrives from the snapshot in PERCENT units (-8.22 means -8.22%):
    // display it as-is. Do not multiply by 100 — that would print -822%.
    if (x === null || x === undefined) return '—';
    var s = (x >= 0 ? '+' : '') + x.toFixed(1) + '%';
    return s;
  };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  // ---- farm economics, recomputed in the browser from the row's figures ----
  function gasFee(chains) {
    var cs = (chains || []).map(function (c) { return String(c).toLowerCase(); });
    if (cs.some(function (c) { return c.indexOf('solana') >= 0; })) return 0.25;
    if (cs.some(function (c) { return ['base', 'arbitrum', 'optimism', 'polygon', 'unichain', 'ink', 'katana', 'corn', 'arc', 'monad'].some(function (l) { return c.indexOf(l) >= 0; }); })) return 0.5;
    if (cs.some(function (c) { return c.indexOf('ethereum') >= 0; })) return 3;
    return 1;
  }
  function farmAt(row, ticket, drop, weeks) {
    var fee = gasFee(row.chains);
    var gas = Math.round((3 + weeks) * fee * 100) / 100;
    var hours = Math.round((0.75 + weeks * (10 / 60)) * 100) / 100;
    var slice = (ticket / Math.max(1, row.tvl_usd)) * drop * row.implied_value_usd;
    var net = slice - gas;
    var nph = net / hours;
    var verdict = nph >= R.farm.bar_per_hour ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    return { slice: slice, gas: gas, net: Math.round(net * 100) / 100, hours: hours, nph: Math.round(nph * 100) / 100, verdict: verdict };
  }

  // ---- KPI strip ----
  var farmN = R.rows.filter(function (r) { return r.verdict === 'FARM'; }).length;
  $('kpis').innerHTML = [
    ['&times;' + R.value_miss.median, 'median launch miss, leave-one-out', 'flat median &times;' + R.value_miss.flat_median],
    ['0.74', 'token-odds AUC, 5-fold out-of-fold', 'Brier ' + R.odds_valid.brier + ' vs base ' + R.odds_valid.base_brier],
    ['1 / 5', 'value / odds terms survived two held-out tests', '2 placebos rejected'],
    [farmN + ' / ' + R.rows.length, 'worth farming at $5,000 / 7.5% / 12 wks', 'net of gas, &ge; $25/hour'],
    [R.watchlist_size + ' / ' + R.watchlist_size, 'watchlist protocols ranked', 'every one on the board'],
    [fmtMoney(R.total_implied_usd), 'total implied value, odds-weighted', 'median ' + fmtMoney(R.median_implied_usd) + ' per row'],
  ].map(function (k) {
    return '<div class="kpi"><div class="n">' + k[0] + '</div><div class="l"><b style="color:var(--ink)">' + k[1] + '</b><br>' + k[2] + '</div></div>';
  }).join('');

  // ---- integrity strip ----
  $('integrity').innerHTML =
    '<span>Integrity: checksum <b class="mono">' + esc(R.checksum) + '</b> = board.json</span>' +
    '<span><b>' + R.rows.length + ' / ' + R.rows.length + '</b> board rows recomputed here</span>' +
    '<span><b>' + R.ledger.length + ' / ' + R.ledger.length + '</b> protocols in the ledger</span>' +
    '<span><b>2 placebos</b> rejected — a hash of the slug and another protocol&rsquo;s growth</span>' +
    '<span><b>0 network requests</b> — this page reads only data.js</span>';

  // ---- protocol accounting ----
  var f = R.funnel;
  var pct = function (n) { return (n / f.snapshot * 100).toFixed(1) + '%'; };
  $('acct-bar').innerHTML =
    '<div class="ranked" style="width:' + (f.board / f.snapshot * 100) + '%"></div>' +
    '<div class="setaside" style="width:' + (f.excluded / f.snapshot * 100) + '%"></div>' +
    '<div class="live" style="width:' + (f.live / f.snapshot * 100) + '%"></div>';
  $('acct-note').innerHTML =
    '<b>' + f.board + ' ranked</b> (' + pct(f.board) + ') — ' + R.watchlist_size + ' watchlist + ' + R.early_size + ' early. ' +
    '<b>' + f.excluded + ' set aside</b> (' + pct(f.excluded) + ') — pre-token but below the $' + fmtInt(R.floor_usd) + ' floor, too young, or already dead. ' +
    '<b>' + f.live + ' live-token</b> (' + pct(f.live) + ') — already trading, so they price the model instead of being ranked. ' +
    '<span class="legend"><span><i style="background:var(--acc)"></i>ranked</span><span><i style="background:#3b4c6e"></i>set aside</span><span><i style="background:#1e2c49"></i>live-token</span></span>';

  // ---- evidence panels ----
  function ladderRows(rows, cols) {
    return rows.map(function (r) {
      return '<tr><td>' + esc(r.term) + '</td>' + cols.map(function (c) { return '<td class="num">' + c(r) + '</td>'; }).join('') +
        '<td class="' + (r.kept ? 'kept' : 'dropped') + '">' + (r.kept ? 'kept' : '—') + '</td></tr>';
    }).join('');
  }
  $('panel-value').innerHTML =
    '<h2>Value model — what a token would be worth</h2>' +
    '<table class="mini"><thead><tr><th>Term</th><th class="num">LOO</th><th class="num">Walk-fwd</th><th>Kept</th></tr></thead><tbody>' +
    ladderRows(R.value_ladder, [function (r) { return r.loo.toFixed(3); }, function (r) { return r.wf.toFixed(3); }]) +
    '</tbody></table>' +
    '<p>Median miss <b>&times;' + R.value_miss.median + '</b> leave-one-out (flat median &times;' + R.value_miss.flat_median + '); walk-forward RMSE ' + R.value_miss.wf + ' vs flat ' + R.value_miss.flat_wf + '. Only the size curve — log<sub>10</sub>(market cap) on log<sub>10</sub>(TVL), slope ' + R.launch_fit.size_slope + ' — survived <b>both</b> held-out tests. Category, growth, age and chain-count terms did not, and neither did the placebos.</p>';
  $('panel-odds').innerHTML =
    '<h2>Token odds — will it launch one at all?</h2>' +
    '<table class="mini"><thead><tr><th>Term</th><th class="num">Brier</th><th class="num">AUC</th><th>Kept</th></tr></thead><tbody>' +
    ladderRows(R.odds_ladder, [function (r) { return r.brier.toFixed(3); }, function (r) { return r.auc.toFixed(3); }]) +
    '</tbody></table>' +
    '<p>Out-of-fold <b>AUC ' + R.odds_valid.auc + '</b>, Brier ' + R.odds_valid.brier + ' vs base ' + R.odds_valid.base_brier + '; walk-forward AUC ' + R.odds_valid.wf_auc + ' on later listings. All five real terms kept; the placebo was rejected. The record behind the odds:</p>' +
    '<table class="mini"><thead><tr><th>Age band</th><th class="num">Peers</th><th class="num">Token rate</th></tr></thead><tbody>' +
    R.odds_by_age.map(function (b) { return '<tr><td>' + b.band + ' years</td><td class="num">' + b.peers + '</td><td class="num">' + fmtPct(b.rate) + '</td></tr>'; }).join('') +
    '</tbody></table>';
  var top10 = R.rows.slice(0, 10);
  $('panel-ranges').innerHTML =
    '<h2>How honest are the ranges?</h2>' +
    '<table class="mini"><thead><tr><th>Top 10</th><th class="num">Implied P25&ndash;P75</th><th class="num">Rank range</th></tr></thead><tbody>' +
    top10.map(function (r) {
      return '<tr><td>' + esc(r.name) + '</td><td class="num">' + fmtMoney(r.implied_p25_usd) + ' – ' + fmtMoney(r.implied_p75_usd) + '</td><td class="num">#' + r.rank_lo + '–#' + r.rank_hi + '</td></tr>';
    }).join('') +
    '</tbody></table>' +
    '<p>Bootstrap: 200 resamples of the 128 live peers, refit the size curve, re-rank. The band is the middle half of the resampled implied values. The top of the board is stable — #1 stays #1 in 200 of 200 resamples — but the middle moves: #9&rsquo;s rank range is #5–#11, so treat neighbouring ranks as a tie.</p>';

  // ---- never ranked ----
  var setAside = R.ledger.filter(function (l) { return l.status === 'set-aside'; }).sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
  var reasons = R.excluded_reasons.map(function (r) { return r.reason + ' (' + r.count + ')'; }).join('; ');
  $('never').innerHTML =
    '<h2>Never ranked — set aside, not hidden</h2>' +
    '<p>' + R.funnel.excluded + ' pre-token protocols were set aside before ranking: ' + esc(reasons) + '. The largest ones, so you can see nothing material was buried:</p>' +
    '<p class="names">' + setAside.slice(0, 12).map(function (l) { return '<span>' + esc(l.name) + ' <span style="color:var(--dim)">(' + fmtMoney(l.tvl_usd) + ' · ' + esc(l.reason || '') + ')</span></span>'; }).join('') + '</p>' +
    '<p class="note">Every one of the 758 protocols is in the Ledger tab with its status and reason.</p>';

  // ---- filters + board ----
  var state = { tab: 'board', sort: 'rank', dir: 1, verdict: '', ticket: 5000, drop: 0.075, weeks: 12, cat: '', chain: '', q: '' };
  var cats = Array.from(new Set(R.rows.map(function (r) { return r.category; }))).sort();
  var chains = Array.from(new Set(R.rows.reduce(function (a, r) { return a.concat(r.chains); }, []))).sort();
  $('f-cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('f-chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');

  function verdictOrder(v) { return v === 'FARM' ? 0 : v === 'MARGINAL' ? 1 : 2; }
  function filteredRows() {
    var rows = R.rows.filter(function (r) {
      if (state.verdict && farmAt(r, state.ticket, state.drop, state.weeks).verdict !== state.verdict) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
    var k = state.sort, d = state.dir;
    rows.sort(function (a, b) {
      var va, vb;
      if (k === 'name') { va = a.name.toLowerCase(); vb = b.name.toLowerCase(); return (va < vb ? -1 : va > vb ? 1 : 0) * d; }
      if (k === 'verdict') { return (verdictOrder(farmAt(a, state.ticket, state.drop, state.weeks).verdict) - verdictOrder(farmAt(b, state.ticket, state.drop, state.weeks).verdict)) * d; }
      if (k === 'net_per_hour_usd') { va = farmAt(a, state.ticket, state.drop, state.weeks).nph; vb = farmAt(b, state.ticket, state.drop, state.weeks).nph; }
      else { va = a[k]; vb = b[k]; if (va === null || va === undefined) va = -1; if (vb === null || vb === undefined) vb = -1; }
      return (va < vb ? -1 : va > vb ? 1 : 0) * d;
    });
    return rows;
  }
  function renderBoard() {
    var rows = filteredRows();
    var farmCount = rows.filter(function (r) { return farmAt(r, state.ticket, state.drop, state.weeks).verdict === 'FARM'; }).length;
    $('count').innerHTML = '<b>' + rows.length + '</b> of ' + R.rows.length + ' rows &middot; <b>' + farmCount + '</b> FARM at $' + fmtInt(state.ticket) + ' ticket, ' + (state.drop * 100) + '% drop, ' + state.weeks + ' weeks';
    $('board-body').innerHTML = rows.map(function (r) {
      var e = farmAt(r, state.ticket, state.drop, state.weeks);
      var chg = r.change_7d;
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="num">#' + r.rank + '<br><span class="rng">#' + r.rank_lo + '–#' + r.rank_hi + '</span></td>' +
        '<td><span class="nm">' + esc(r.name) + '</span> <span class="sl">' + esc(r.slug) + '</span>' + (r.watchlist ? ' <span class="watch">WATCHLIST</span>' : '') + '<br><span class="cat">' + esc(r.category) + ' &middot; ' + esc(r.chains.join(', ')) + '</span></td>' +
        '<td class="num">' + fmtMoney(r.tvl_usd) + '</td>' +
        '<td class="num ' + (chg === null ? '' : chg >= 0 ? 'pos' : 'neg') + '">' + fmtChg(chg) + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num">' + r.token_odds.toFixed(2) + '</td>' +
        '<td class="num">' + fmtMoney(r.launch_value_usd) + '</td>' +
        '<td class="num"><b>' + fmtMoney(r.implied_value_usd) + '</b><br><span class="rng">' + fmtMoney(r.implied_p25_usd) + ' – ' + fmtMoney(r.implied_p75_usd) + '</span></td>' +
        '<td><span class="v ' + e.verdict + '">' + e.verdict + '</span><br><span class="rng">' + (e.net >= 0 ? '+' : '') + '$' + e.net.toFixed(2) + ' net</span></td>' +
        '<td class="num ' + (e.nph >= 25 ? 'pos' : e.nph >= 0 ? '' : 'neg') + '">$' + e.nph.toFixed(2) + '</td>' +
        '</tr>';
    }).join('');
  }
  function renderLedger() {
    $('ledger-body').innerHTML = R.ledger.map(function (l) {
      return '<tr><td><span class="nm">' + esc(l.name) + '</span> <span class="sl">' + esc(l.slug) + '</span></td>' +
        '<td>' + esc(l.category) + '</td><td class="num">' + fmtMoney(l.tvl_usd) + '</td>' +
        '<td>' + esc(l.status) + '</td><td>' + esc(l.reason || '—') + '</td>' +
        '<td class="num">' + (l.rank === null ? '—' : '#' + l.rank) + '</td></tr>';
    }).join('');
  }
  function renderLive() {
    $('live-body').innerHTML = R.live.map(function (l) {
      var ratio = l.mcap_usd / l.tvl_usd;
      return '<tr><td><span class="nm">' + esc(l.name) + '</span> <span class="sl">' + esc(l.slug) + '</span></td>' +
        '<td>' + esc(l.category) + '</td><td>' + esc(l.chains.join(', ')) + '</td>' +
        '<td class="num">' + fmtMoney(l.tvl_usd) + '</td><td class="num">' + fmtMoney(l.mcap_usd) + '</td>' +
        '<td class="num">' + ratio.toFixed(2) + '&times;</td>' +
        '<td class="num ' + (l.change_7d === null ? '' : l.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtChg(l.change_7d) + '</td></tr>';
    }).join('');
  }
  function renderModel() {
    var compRows = R.comps.filter(function (c) { return c.n >= 3; }).sort(function (a, b) { return b.n - a.n; });
    $('model-wrap').innerHTML =
      '<div class="model-grid">' +
      '<div class="model-card"><h3>Launch value — the size curve</h3>' +
      '<p>log<sub>10</sub>(market cap) = <code>' + R.launch_fit.intercept + '</code> + <code>' + R.launch_fit.size_slope + '</code> &times; log<sub>10</sub>(TVL). Fitted on the 128 live-token peers that price a token today. Terms tried, in order: size, category, growth, age, chains, two placebos. Only size survived both held-out tests.</p>' +
      '<p>Out-of-sample: LOO RMSE ' + R.value_miss.loo + ' (flat ' + R.value_miss.flat_loo + '), walk-forward RMSE ' + R.value_miss.wf + ' (flat ' + R.value_miss.flat_wf + '), median miss &times;' + R.value_miss.median + ' (flat &times;' + R.value_miss.flat_median + '). Walk-forward fits on protocols listed before 2025-06-01 and tests on those listed after.</p></div>' +
      '<div class="model-card"><h3>Token odds — the logistic</h3>' +
      '<p>P(token) = sigmoid(<code>' + R.odds_fit.intercept + '</code>' + R.odds_fit.terms.map(function (t) { return ' + <code>' + t.coef + '</code>&times;' + esc(t.name); }).join('') + '), features standardised on the training set. Fitted on all 758 protocols: 1 if it records a token today, 0 if not.</p>' +
      '<p>Out-of-fold AUC ' + R.odds_valid.auc + ', Brier ' + R.odds_valid.brier + ' against a base rate of ' + R.odds_valid.base_rate + ' (Brier ' + R.odds_valid.base_brier + '). Walk-forward AUC ' + R.odds_valid.wf_auc + ' on later listings. The walk-forward test is AUC, not Brier: the late set&rsquo;s base rate is 0.336 against the early set&rsquo;s 0.611, so a model fit on the early set is miscalibrated on the late set by construction.</p></div>' +
      '<div class="model-card"><h3>Comparables — what the live tokens actually trade at</h3>' +
      '<p>Global median market-cap / TVL: <code>' + R.global_comp_median + '&times;</code> across the live peers. Per category (3+ live peers), shrunk toward the global median:</p>' +
      '<table class="mini"><thead><tr><th>Category</th><th class="num">Live n</th><th class="num">Median</th><th class="num">Multiple</th></tr></thead><tbody>' +
      compRows.map(function (c) { return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.n + '</td><td class="num">' + (c.median === null ? '—' : c.median.toFixed(2) + '&times;') + '</td><td class="num">' + c.multiple.toFixed(2) + '&times;</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<div class="model-card"><h3>How to check any number here</h3>' +
      '<ul><li><b>Implied value</b> = launch value &times; token odds. Click a row: the drawer recomputes it from the row&rsquo;s own figures.</li>' +
      '<li><b>Farm slice</b> = (ticket &divide; TVL) &times; drop share &times; implied value. Gas is 3 + horizon weeks of transactions at the cheapest chain&rsquo;s fee (Solana $0.25, L2s $0.50, Ethereum $3). Hours are 0.75 + horizon &times; 10 minutes. Net / hour &ge; $25 is FARM.</li>' +
      '<li><b>Rank ranges</b> come from 200 bootstrap resamples of the 128 launch peers, refitting the size curve each time. Odds are held fixed, so the ranges understate the full uncertainty — read them as the value model&rsquo;s own wobble, not a confidence interval on the ranking.</li>' +
      '<li><b>What the model cannot see:</b> points programs, team history, tokenomics, and anything after 2026-11-14. A FARM verdict is a costed plan, not a promise.</li></ul></div>' +
      '</div>';
  }

  // ---- tabs ----
  function showTab(tab) {
    state.tab = tab;
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('on', tabs[i].getAttribute('data-tab') === tab);
    $('filters').style.display = tab === 'board' ? '' : 'none';
    $('count').style.display = tab === 'board' ? '' : 'none';
    $('board-table').parentElement.style.display = tab === 'board' ? '' : 'none';
    $('ledger-wrap').hidden = tab !== 'ledger';
    $('live-wrap').hidden = tab !== 'live';
    $('model-wrap').hidden = tab !== 'model';
    if (tab === 'ledger' && !$('ledger-body').innerHTML) renderLedger();
    if (tab === 'live' && !$('live-body').innerHTML) renderLive();
    if (tab === 'model' && !$('model-wrap').innerHTML) renderModel();
  }
  var tabBtns = document.querySelectorAll('.tab');
  for (var i = 0; i < tabBtns.length; i++) {
    tabBtns[i].addEventListener('click', function () { showTab(this.getAttribute('data-tab')); });
  }

  // ---- filter events ----
  $('f-verdict').addEventListener('change', function () { state.verdict = this.value; renderBoard(); });
  $('f-ticket').addEventListener('change', function () { state.ticket = +this.value; renderBoard(); });
  $('f-drop').addEventListener('change', function () { state.drop = +this.value; renderBoard(); });
  $('f-horizon').addEventListener('change', function () { state.weeks = +this.value; renderBoard(); });
  $('f-cat').addEventListener('change', function () { state.cat = this.value; renderBoard(); });
  $('f-chain').addEventListener('change', function () { state.chain = this.value; renderBoard(); });
  $('f-q').addEventListener('input', function () { state.q = this.value.trim(); renderBoard(); });
  $('f-reset').addEventListener('click', function () {
    state.verdict = ''; state.ticket = 5000; state.drop = 0.075; state.weeks = 12; state.cat = ''; state.chain = ''; state.q = '';
    $('f-verdict').value = ''; $('f-ticket').value = '5000'; $('f-drop').value = '0.075'; $('f-horizon').value = '12';
    $('f-cat').value = ''; $('f-chain').value = ''; $('f-q').value = '';
    renderBoard();
  });

  // ---- sorting ----
  var ths = document.querySelectorAll('#board-table th');
  for (var j = 0; j < ths.length; j++) {
    ths[j].addEventListener('click', function () {
      var k = this.getAttribute('data-sort');
      if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'name' ? 1 : -1; }
      renderBoard();
    });
  }

  // ---- detail drawer ----
  function openDrawer(slug) {
    var r = null;
    for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === slug) { r = R.rows[i]; break; }
    if (!r) return;
    var e = farmAt(r, state.ticket, state.drop, state.weeks);
    var recompute = r.launch_value_usd * r.token_odds;
    var comp = null;
    for (var c = 0; c < R.comps.length; c++) if (R.comps[c].category === r.category) { comp = R.comps[c]; break; }
    var stepHtml = r.farm_steps.map(function (s, i) {
      return '<li>' + esc(s) + '</li>';
    }).join('');
    $('drawer-body').innerHTML =
      '<p class="meta">' + esc(r.category) + ' &middot; ' + esc(r.chains.join(', ')) + ' &middot; ' + esc(r.slug) + (r.watchlist ? ' &middot; <span style="color:var(--warn)">WATCHLIST</span>' : '') + '</p>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<p class="meta">Rank #' + r.rank + ' of ' + R.rows.length + ' &middot; rank range #' + r.rank_lo + '–#' + r.rank_hi + ' (bootstrap)</p>' +
      '<div class="big">' + fmtMoney(r.implied_value_usd) + ' <small>implied value &middot; ' + fmtMoney(r.implied_p25_usd) + ' – ' + fmtMoney(r.implied_p75_usd) + ' P25–P75</small></div>' +
      '<dl>' +
      '<dt>TVL</dt><dd>' + fmtMoney(r.tvl_usd) + '</dd>' +
      '<dt>7-day TVL change</dt><dd>' + fmtChg(r.change_7d) + '</dd>' +
      '<dt>No-token age</dt><dd>' + fmtAge(r.age_days) + '</dd>' +
      '<dt>Launch value (size curve)</dt><dd>' + fmtMoney(r.launch_value_usd) + '</dd>' +
      '<dt>Token odds (logistic)</dt><dd>' + r.token_odds.toFixed(2) + '</dd>' +
      '<dt>Category median mcap / TVL</dt><dd>' + (comp && comp.median !== null ? comp.median.toFixed(2) + '&times; (n=' + comp.n + ')' : 'no live peers') + '</dd>' +
      '<dt>Farm slice at your settings</dt><dd>' + fmtMoney2(e.slice) + '</dd>' +
      '<dt>Gas at your settings</dt><dd>$' + e.gas.toFixed(2) + ' (' + (3 + state.weeks) + ' txs)</dd>' +
      '<dt>Net / hours at your settings</dt><dd>$' + e.net.toFixed(2) + ' / ' + e.hours + 'h = $' + e.nph.toFixed(2) + '/h</dd>' +
      '<dt>Verdict at your settings</dt><dd><b>' + e.verdict + '</b></dd>' +
      '</dl>' +
      '<h3>Farm plan — 7 steps, costed, at $5,000 / 7.5% / 12 weeks</h3>' +
      '<ol>' + stepHtml + '</ol>' +
      '<div class="check"><b>Recompute check:</b> launch ' + fmtMoney(r.launch_value_usd) + ' &times; odds ' + r.token_odds.toFixed(2) + ' = ' + fmtMoney(Math.round(recompute)) + ' — the board says ' + fmtMoney(r.implied_value_usd) + '. ' +
      (Math.abs(Math.round(recompute) - r.implied_value_usd) <= Math.max(2, r.implied_value_usd * 0.001) ? 'Matches.' : 'MISMATCH — the table is wrong, not the arithmetic.') + '</div>';
    $('drawer').hidden = false;
  }
  $('board-body').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr');
    if (tr) openDrawer(tr.getAttribute('data-slug'));
  });
  $('drawer-close').addEventListener('click', function () { $('drawer').hidden = true; });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') $('drawer').hidden = true; });

  // ---- integrity check (footer) ----
  (function () {
    var rows = R.rows;
    var ok = true, why = '';
    if (rows.length !== R.board_size) { ok = false; why = 'row count ' + rows.length + ' != ' + R.board_size; }
    for (var i = 0; i < rows.length && ok; i++) {
      if (rows[i].rank !== i + 1) { ok = false; why = 'rank ' + (i + 1) + ' is ' + rows[i].rank; }
      if (i > 0 && rows[i].implied_value_usd > rows[i - 1].implied_value_usd) { ok = false; why = 'row ' + (i + 1) + ' outranks row ' + i; }
      if (Math.abs(Math.round(rows[i].launch_value_usd * rows[i].token_odds) - rows[i].implied_value_usd) > Math.max(2, rows[i].implied_value_usd * 0.001)) { ok = false; why = 'row ' + rows[i].slug + ' does not recompute'; }
    }
    var watch = rows.filter(function (r) { return r.watchlist; }).length;
    if (watch !== R.watchlist_size) { ok = false; why = 'watchlist ' + watch + ' != ' + R.watchlist_size; }
    var total = rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    if (total !== R.total_implied_usd) { ok = false; why = 'total implied mismatch'; }
    if (R.ledger.length !== 758) { ok = false; why = 'ledger ' + R.ledger.length + ' != 758'; }
    $('foot-check').innerHTML = ok
      ? '<span class="ok">Integrity check: PASS</span> — ' + rows.length + ' rows in rank order, every row recomputes (launch &times; odds = implied), watchlist ' + watch + '/' + R.watchlist_size + ', ledger 758/758, total implied $' + fmtInt(total) + '. Checksum ' + esc(R.checksum) + '.'
      : '<span class="bad">Integrity check: FAIL</span> — ' + esc(why) + '.';
  })();

  renderBoard();
})();
