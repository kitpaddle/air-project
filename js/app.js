/*
 * UI: renders the mock ATC screen from the engine state at time T.
 */
(function () {
  'use strict';
  const AIR = window.AIR;
  const E = AIR.engine;
  const ctx = AIR.context;
  const SEV = E.SEV;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad3 = (n) => (n == null || n === '' ? '' : String(n).padStart(3, '0'));
  const ICON = { info: 'i', caution: '▲', warning: '◆' };
  const LEVEL_NAME = { info: 'INFO', caution: 'CAUTION', warning: 'WARNING' };

  /* ---------- options ---------- */

  const STORE = 'air-project:options';
  const DEFAULTS = { mode: 'word', latency: 1, rows: 4, newest: 'bottom', pin: true, fade: true, marks: false, voice: false, speed: 1 };
  const opts = Object.assign({}, DEFAULTS, readStore());
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function saveStore() {
    try { localStorage.setItem(STORE, JSON.stringify(opts)); } catch (e) { /* storage unavailable */ }
  }

  /* ---------- state ---------- */

  const scenarios = AIR.scenarios.map((s) => E.prepare(s, ctx));
  let sc = scenarios[0];
  let T = 0;
  let playing = false;
  let lastNow = null;
  let expanded = false;
  let scrollToNewest = false;
  let hoverEv = null;
  let acks = {};
  let scrubbing = false;
  let states = {};
  const cache = {};

  const el = {
    body: $('#t-body'), badge: $('#t-badge'), expand: $('#t-expand'), activity: $('#t-activity'),
    traffic: $('#traffic-rows'), transfer: $('#transfer-rows'), scrub: $('#scrub'), ticks: $('#ticks'),
    elapsed: $('#elapsed'), clock: $('#screen-clock'), play: $('#btn-play'), tip: $('#tip'), speed: $('#speed'),
  };

  const isAlert = (s) => SEV[s.level] >= 2;
  const isOpenAlert = (s) => !!s && s.visible && !s.resolved && isAlert(s);
  const bySev = (a, b) => (a.acked - b.acked) || (SEV[b.level] - SEV[a.level]);
  const duration = () => E.duration(sc, opts);

  function setHtml(node, key, html) {
    if (cache[key] !== html) {
      node.innerHTML = html;
      cache[key] = html;
    }
  }

  // Keyed update so lines keep their DOM node (and CSS transitions) between frames
  function reconcile(container, nodes) {
    const old = new Map();
    Array.from(container.children).forEach((c) => old.set(c.dataset.key, c));
    let ref = container.firstChild;
    nodes.forEach((n) => {
      let node = old.get(n.key);
      if (node) old.delete(n.key);
      else {
        node = document.createElement('div');
        node.dataset.key = n.key;
        if (n.ev) node.dataset.ev = n.ev;
      }
      if (node.className !== n.cls) node.className = n.cls;
      if (node._html !== n.html) {
        node.innerHTML = n.html;
        node._html = n.html;
      }
      if (node === ref) ref = ref.nextSibling;
      else container.insertBefore(node, ref);
    });
    old.forEach((node) => node.remove());
  }

  /* ---------- scenario ---------- */

  // "#wrong-level" or "#wrong-level@20" (open paused at 20 s)
  function parseHash() {
    const [id, at] = decodeURIComponent(location.hash.slice(1)).split('@');
    return { id, at: parseFloat(at) };
  }

  function loadScenario(id, at) {
    sc = scenarios.find((s) => s.id === id) || scenarios[0];
    $('#scenario').value = sc.id;
    T = isFinite(at) ? Math.max(0, Math.min(at, duration())) : 0;
    acks = {};
    playing = false;
    hoverEv = null;
    stopAudio();
    updatePlay();
    $('#sc-title').textContent = sc.title;
    $('#sc-desc').textContent = sc.description || '';
    $('#sc-look').innerHTML = (sc.lookFor || []).map((x) => `<li>${esc(x)}</li>`).join('');
    renderTicks();
    render();
  }

  function renderTicks() {
    const d = duration();
    el.scrub.max = String(Math.round(d * 10));
    const pct = (x) => ((x / d) * 100).toFixed(2) + '%';
    const out = sc.events.map(
      (ev) => `<i class="tk ${ev.type.toLowerCase()}" style="left:${pct(ev.t)};width:${pct(ev.dur)}"></i>`
    );
    Object.values(sc.issues).forEach((is) => {
      if (SEV[is.level] < 2) return;
      const tm = E.issueTimes(sc, is, opts);
      out.push(`<i class="tk-iss lvl-${is.level}" style="left:${pct(tm.appear)}"></i>`);
      if (is.escalate && tm.escalate < tm.resolve) {
        out.push(`<i class="tk-iss lvl-${is.escalate.level || 'warning'}" style="left:${pct(tm.escalate)}"></i>`);
      }
    });
    el.ticks.innerHTML = out.join('');
  }

  /* ---------- transcript ---------- */

  function needsPin(ev) {
    return ev.issues.some((is) => {
      const s = states[is.id];
      return isOpenAlert(s) && !s.acked;
    });
  }

  function spanClass(tk) {
    const c = [tk.kind];
    const s = tk.issue && states[tk.issue];
    if (s && s.visible) c.push('iss', s.resolved ? 'res' : s.acked ? 'ack' : 'lvl-' + s.level);
    return c.join(' ');
  }

  function tokensHtml(tokens) {
    let out = '';
    let open = null;
    tokens.forEach((tk) => {
      if (tk.span !== open) {
        if (open) out += '</span>';
        if (tk.space) out += ' ';
        if (tk.span) {
          const s = tk.issue && states[tk.issue];
          const attr = s && s.visible ? ` data-issue="${esc(tk.issue)}"` : '';
          out += `<span class="${spanClass(tk)}"${attr}>`;
        }
        open = tk.span;
      } else if (tk.space) out += ' ';
      const w = esc(tk.text);
      out += tk.lc ? `<span class="lc" data-tip="Low-confidence word">${w}</span>` : w;
    });
    if (open) out += '</span>';
    return out;
  }

  function pill(s) {
    const level = s.resolved ? s.issue.level : s.level;
    const short = s.resolved ? s.issue.short : s.short;
    let cls = 'pill ';
    if (s.resolved) cls += 'res';
    else if (s.acked) cls += 'ack';
    else cls += 'lvl-' + level + (level === 'warning' ? ' esc' : '');
    const icon = s.resolved ? '✓' : ICON[level];
    return `<button type="button" class="${cls}" data-issue="${esc(s.id)}"><b>${icon}</b>${esc(short)}</button>`;
  }

  function statusHtml(ev, done, shown) {
    const own = ev.issues.map((is) => states[is.id]).filter((s) => s.visible);

    const ownOpen = own.filter((s) => !s.resolved && isAlert(s)).sort(bySev);
    if (ownOpen.length) {
      return pill(ownOpen[0]) + (ownOpen.length > 1 ? `<span class="more">+${ownOpen.length - 1}</span>` : '');
    }

    // issues that live on another line but concern this one (via words already shown, or via its readback)
    const viaWords = ev.tokens.slice(0, shown).map((t) => t.issue).filter((id) => id && ev.linked.includes(id));
    const linkedIds = viaWords.concat(...ev.readbacks.map((id) => sc.byId[id].issues.map((x) => x.id)));
    const linked = linkedIds.map((id) => states[id]).filter((s) => s && s.visible && SEV[s.issue.level] >= 2);
    const linkedOpen = linked.filter((s) => !s.resolved).sort(bySev);
    if (linkedOpen.length) {
      const s = linkedOpen[0];
      return `<span class="ldot ${s.acked ? 'ack' : 'lvl-' + s.level}" data-issue="${esc(s.id)}">●</span>`;
    }

    const info = own.filter((s) => !s.resolved && s.level === 'info');
    if (info.length) return pill(info[0]);

    const ownDone = own.filter((s) => s.resolved && SEV[s.issue.level] >= 2);
    if (ownDone.length) return pill(ownDone[ownDone.length - 1]);

    if (linked.length) return `<span class="ldot res" data-issue="${esc(linked[0].id)}">✓</span>`;

    if (ev.rb && done) {
      const answered = ev.readbacks.some((id) => T >= E.completeTime(sc.byId[id], opts) + 0.35);
      return answered
        ? '<span class="rbok" data-tip="Readback matches the clearance">✓</span>'
        : '<span class="rbwait" data-tip="Awaiting readback">○</span>';
    }
    return '';
  }

  function lineNode(it) {
    const ev = it.ev;
    const done = T >= E.completeTime(ev, opts);
    const shown = E.visibleCount(ev, T, opts);
    let text = '';
    if (ev.blocked) text = done ? '<span class="blocked">blocked transmission</span>' : '';
    else text = tokensHtml(ev.tokens.slice(0, shown));
    if (!done) {
      text += opts.mode === 'tx' || ev.blocked
        ? '<span class="dots"><i></i><i></i><i></i></span>'
        : '<span class="caret"></span>';
    }
    const cls = ['tline', 't-' + ev.type.toLowerCase()];
    if (!done) cls.push('live');
    if (it.pinned) cls.push('pinned');
    if (opts.fade && !expanded && it.rank && !needsPin(ev)) cls.push('age' + Math.min(it.rank, 3));
    if (hoverEv === ev.id) cls.push('hover');
    else if (hoverEv && ev.rel.includes(hoverEv)) cls.push('rel');
    const html =
      `<span class="ttype ${ev.type.toLowerCase()}">${ev.type}</span>` +
      `<span class="ttime">${ev.clock}</span>` +
      `<span class="ttext">${text}</span>` +
      `<span class="tstat">${statusHtml(ev, done, shown)}</span>`;
    return { key: 'e:' + ev.id, ev: ev.id, cls: cls.join(' '), html };
  }

  function renderTranscript() {
    const started = sc.events.filter((ev) => T >= ev.t);
    const items = [];
    if (expanded) {
      started.forEach((ev) => items.push({ ev, rank: 0 }));
    } else {
      const n = opts.rows;
      const recent = started.slice(-n);
      const older = started.slice(0, started.length - recent.length);
      const pinned = opts.pin ? older.filter(needsPin) : [];
      for (let i = recent.length; i < n; i++) items.push({ key: 'f' + i, filler: true });
      pinned.forEach((ev) => items.push({ ev, pinned: true }));
      if (pinned.length) items.push({ key: 'sep', sep: true });
      recent.forEach((ev, i) => items.push({ ev, rank: recent.length - 1 - i }));
    }
    if (opts.newest === 'top') items.reverse();

    const nodes = items.map((it) => {
      if (it.filler) return { key: it.key, cls: 'tline filler', html: '' };
      if (it.sep) return { key: 'sep', cls: 'tsep', html: '' };
      return lineNode(it);
    });

    const b = el.body;
    const atNewest = opts.newest === 'top' ? b.scrollTop < 8 : b.scrollHeight - b.scrollTop - b.clientHeight < 8;
    const bodyCls = 'tbody' + (expanded ? ' expanded' : '') + (opts.marks ? ' marks' : '');
    if (b.className !== bodyCls) b.className = bodyCls;
    reconcile(b, nodes);
    if (expanded && (atNewest || scrollToNewest)) b.scrollTop = opts.newest === 'top' ? 0 : b.scrollHeight;
    scrollToNewest = false;

    // header: open-item counter and live activity
    const open = Object.values(states).filter((s) => isOpenAlert(s) && !s.acked);
    const warn = open.some((s) => s.level === 'warning');
    const badgeKey = open.length + (warn ? 'w' : 'c');
    if (cache.badge !== badgeKey) {
      cache.badge = badgeKey;
      el.badge.hidden = !open.length;
      el.badge.className = 'badge lvl-' + (warn ? 'warning' : 'caution');
      el.badge.textContent = `${warn ? ICON.warning : ICON.caution} ${open.length} OPEN`;
    }
    const live = Array.from(new Set(sc.events.filter((ev) => T >= ev.t && T < ev.t + ev.dur).map((ev) => ev.type)));
    setHtml(el.activity, 'activity', live.map((t) => `<span class="act ${t.toLowerCase()}"><i></i>${t}</span>`).join(''));
    el.expand.classList.toggle('on', expanded);
  }

  /* ---------- lists ---------- */

  function renderLists() {
    const traffic = E.trafficAt(sc, ctx, T, opts);
    // flights whose callsign has just been transcribed
    const speaking = new Set();
    sc.events.forEach((ev) => {
      if (T < ev.t || T >= E.completeTime(ev, opts) + 1.5) return;
      ev.tokens.slice(0, E.visibleCount(ev, T, opts)).forEach((tk) => {
        const s = tk.kind === 'cs' && ev.spans[tk.span];
        if (s && s.cs) speaking.add(s.cs);
      });
    });
    const marks = {};
    Object.values(states).forEach((s) => {
      if (!isOpenAlert(s)) return;
      const rank = s.acked ? 1 : SEV[s.level];
      s.issue.cs.forEach((c) => {
        if (!marks[c] || rank > marks[c].rank) marks[c] = { rank, cls: s.acked ? 'ack' : 'lvl-' + s.level };
      });
    });
    const similar = {};
    (ctx.similar || []).forEach((g) => g.forEach((c) => { similar[c] = g.filter((x) => x !== c); }));
    const fresh = (f, k) => (f.changed[k] != null && T - f.changed[k] < 4 ? ' chg' : '');

    const rows = traffic.map((f) => {
      const mk = marks[f.cs];
      const stars = ctx.stars[f.ades];
      const starBad = f.star && stars && !stars.includes(f.star);
      const sim = similar[f.cs]
        ? `<span class="sim" data-tip="Similar callsign on frequency: ${esc(similar[f.cs].join(', '))}">≈</span>`
        : '';
      const starTip = starBad ? ` data-tip="${esc(f.star)} is not a published arrival for ${esc(f.ades)}"` : '';
      return (
        `<tr class="${speaking.has(f.cs) ? 'spk' : ''}">` +
        `<td class="mk ${mk ? mk.cls : ''}"></td>` +
        `<td class="cs">${esc(f.cs)}${sim}</td>` +
        `<td>${esc(f.type)}</td><td>${esc(f.ades)}</td>` +
        `<td class="num${fresh(f, 'cfl')}">${pad3(f.cfl)}</td>` +
        `<td class="num${fresh(f, 'xfl')}">${pad3(f.xfl)}</td>` +
        `<td class="${starBad ? 'bad' : ''}${fresh(f, 'star')}"${starTip}>${esc(f.star || '')}</td></tr>`
      );
    }).join('');
    setHtml(el.traffic, 'traffic', rows);

    const trows = traffic.map((f) => {
      const nx = ctx.sectors[f.next] || {};
      return (
        `<tr class="${f.transferred ? 'done' : ''}${speaking.has(f.cs) ? ' spk' : ''}">` +
        `<td class="cs">${esc(f.cs)}</td><td>${esc(f.next)}</td>` +
        `<td class="num">${esc(nx.freq || '')}</td>` +
        `<td class="num${fresh(f, 'xfl')}">${pad3(f.xfl)}</td>` +
        `<td class="st">${f.transferred ? '✓' : ''}</td></tr>`
      );
    }).join('');
    setHtml(el.transfer, 'transfer', trows);
  }

  /* ---------- tooltip ---------- */

  let tip = null;
  const mouse = { x: 0, y: 0 };

  function tipHtml() {
    if (tip.text) return esc(tip.text);
    const s = states[tip.issue];
    const is = s.issue;
    const lv = s.resolved ? 'res' : s.acked ? 'ack' : 'lvl-' + s.level;
    const label = s.resolved ? 'CORRECTED' : s.acked ? 'SEEN' : LEVEL_NAME[s.level];
    let h = `<div class="tt"><span class="lv ${lv}">${label}</span>${esc(is.title)}</div><p>${esc(is.detail)}</p>`;
    if (s.escalated && is.escalate.detail) h += `<p>${esc(is.escalate.detail)}</p>`;
    let meta = '';
    if (s.resolved) {
      const r = sc.byId[is.resolvedBy];
      meta = `Resolved by ${r.type} ${r.clock}`;
    } else if (isAlert(s)) {
      meta = s.acked ? 'Acknowledged. Click the label again to undo.' : 'Click the status label to acknowledge.';
    }
    if (meta) h += `<div class="meta">${esc(meta)}</div>`;
    return h;
  }

  function placeTip() {
    const r = el.tip.getBoundingClientRect();
    let x = mouse.x + 14;
    let y = mouse.y + 18;
    if (x + r.width > window.innerWidth - 8) x = mouse.x - r.width - 14;
    if (y + r.height > window.innerHeight - 8) y = mouse.y - r.height - 12;
    el.tip.style.left = Math.max(8, x) + 'px';
    el.tip.style.top = Math.max(8, y) + 'px';
  }

  function refreshTip() {
    if (tip && tip.issue && !(states[tip.issue] && states[tip.issue].visible)) tip = null;
    if (!tip) {
      if (!el.tip.hidden) el.tip.hidden = true;
      return;
    }
    setHtml(el.tip, 'tip', tipHtml());
    el.tip.hidden = false;
    placeTip();
  }

  document.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (tip) placeTip();
  });
  document.addEventListener('mouseover', (e) => {
    const a = e.target.closest('[data-issue], [data-tip]');
    tip = a ? (a.dataset.issue ? { issue: a.dataset.issue } : { text: a.dataset.tip }) : null;
    refreshTip();
  });

  /* ---------- audio (optional) ---------- */

  let voices = [];
  let actx = null;
  let garble = [];

  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    voices = speechSynthesis
      .getVoices()
      .filter((v) => /^en([-_]|$)/i.test(v.lang))
      .sort((a, b) => (b.lang === 'en-GB') - (a.lang === 'en-GB'));
  }

  function voiceFor(ev) {
    if (!voices.length) return null;
    if (ev.type === 'TX') return voices[0];
    const key = ev.callsigns[0] || ev.type;
    let h = 0;
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const pool = voices.length > 1 ? voices.slice(1) : voices;
    return pool[h % pool.length];
  }

  function playGarble(sec) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const g = actx.createGain();
      g.gain.value = 0.03;
      g.connect(actx.destination);
      [710, 1043].forEach((f) => {
        const o = actx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.connect(g);
        o.start();
        o.stop(actx.currentTime + sec);
        garble.push(o);
      });
    } catch (e) { /* no audio */ }
  }

  function speak(ev) {
    if (ev.blocked) return playGarble(ev.dur / opts.speed);
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(E.toSpeech(ev.text));
    const v = voiceFor(ev);
    if (v) u.voice = v;
    u.lang = v ? v.lang : 'en-GB';
    u.rate = Math.min(2, 1.1 * opts.speed);
    u.pitch = ev.type === 'RX' ? 0.85 : ev.type === 'PH' ? 1.15 : 1;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  function stopAudio() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    garble.forEach((o) => { try { o.stop(); } catch (e) { /* already stopped */ } });
    garble = [];
  }

  /* ---------- transport ---------- */

  function updatePlay() {
    el.play.textContent = playing ? '❚❚' : '▶︎';
  }

  function togglePlay() {
    if (!playing && T >= duration() - 0.05) {
      T = 0;
      acks = {};
    }
    playing = !playing;
    if (!playing) stopAudio();
    updatePlay();
  }

  function pause() {
    playing = false;
    stopAudio();
    updatePlay();
  }

  function step(dir) {
    pause();
    const targets = E.stepTargets(sc, opts);
    if (dir > 0) {
      const next = targets.find((x) => x > T + 0.01);
      T = next != null ? next : duration();
    } else {
      const prev = targets.filter((x) => x < T - 0.01).pop();
      T = prev != null ? prev : 0;
    }
  }

  function restart() {
    pause();
    T = 0;
    acks = {};
  }

  function fmtElapsed(s) {
    s = Math.max(0, Math.floor(s));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  /* ---------- options UI ---------- */

  function syncOptions() {
    document.querySelectorAll('.seg[data-opt]').forEach((seg) => {
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', String(opts[seg.dataset.opt]) === b.dataset.v));
    });
    document.querySelectorAll('input[type=checkbox][data-opt]').forEach((cb) => { cb.checked = !!opts[cb.dataset.opt]; });
    el.speed.value = String(opts.speed);
  }

  function optionsChanged() {
    saveStore();
    syncOptions();
    renderTicks();
    T = Math.min(T, duration());
    render();
  }

  /* ---------- main loop ---------- */

  function render() {
    states = {};
    Object.values(sc.issues).forEach((is) => { states[is.id] = E.issueState(sc, is, T, opts, acks); });
    renderTranscript();
    renderLists();
    const d = duration();
    if (!scrubbing) el.scrub.value = String(Math.round(T * 10));
    setHtml(el.elapsed, 'elapsed', `${fmtElapsed(T)} / ${fmtElapsed(d)}`);
    setHtml(el.clock, 'clock', `${E.fmtClock(sc.startSec + T)} UTC`);
    refreshTip();
  }

  function frame(now) {
    if (lastNow == null) lastNow = now;
    const dt = Math.min(0.25, (now - lastNow) / 1000);
    lastNow = now;
    if (playing) {
      const d = duration();
      const prev = T;
      T = Math.min(d, T + dt * opts.speed);
      if (opts.voice) sc.events.forEach((ev) => { if (ev.t >= prev && ev.t < T) speak(ev); });
      if (T >= d) pause();
    }
    render();
    requestAnimationFrame(frame);
  }

  /* ---------- wiring ---------- */

  function init() {
    $('#screen-title').textContent = `${ctx.unit} · ${ctx.sector} · ${ctx.freq}`;
    $('#t-freq').textContent = ctx.freq;
    $('#weather-rows').innerHTML = ctx.weather
      .map((w) => `<tr><td class="cs">${esc(w.ad)}</td><td class="num qnh">${esc(w.qnh)}</td><td>${esc(w.wind)}</td><td>${esc(w.rwy)}</td></tr>`)
      .join('');
    $('#metar').textContent = ctx.weather[0].metar;

    const sel = $('#scenario');
    sel.innerHTML = scenarios.map((s, i) => `<option value="${esc(s.id)}">${i + 1}. ${esc(s.title)}</option>`).join('');
    sel.addEventListener('change', () => { location.hash = sel.value; });
    window.addEventListener('hashchange', () => {
      const h = parseHash();
      loadScenario(h.id, h.at);
    });

    $('#btn-play').addEventListener('click', togglePlay);
    $('#btn-restart').addEventListener('click', restart);
    $('#btn-fwd').addEventListener('click', () => step(1));
    $('#btn-back').addEventListener('click', () => step(-1));
    el.speed.addEventListener('change', () => { opts.speed = Number(el.speed.value); optionsChanged(); });

    el.scrub.addEventListener('pointerdown', () => { scrubbing = true; stopAudio(); });
    window.addEventListener('pointerup', () => { scrubbing = false; });
    el.scrub.addEventListener('input', () => { T = Number(el.scrub.value) / 10; stopAudio(); });

    const toggleExpand = () => { expanded = !expanded; scrollToNewest = true; };
    el.expand.addEventListener('click', toggleExpand);
    el.badge.addEventListener('click', toggleExpand);

    el.body.addEventListener('mouseover', (e) => {
      const line = e.target.closest('.tline[data-ev]');
      hoverEv = line ? line.dataset.ev : null;
    });
    el.body.addEventListener('mouseleave', () => { hoverEv = null; });
    el.body.addEventListener('pointerdown', (e) => {
      const p = e.target.closest('.tstat .pill[data-issue]');
      if (!p) return;
      const s = states[p.dataset.issue];
      if (!s || s.resolved || !isAlert(s)) return;
      e.preventDefault();
      if (s.acked) delete acks[s.id];
      else acks[s.id] = T;
      render();
    });

    document.querySelectorAll('.seg[data-opt]').forEach((seg) => {
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-v]');
        if (!b) return;
        const k = seg.dataset.opt;
        opts[k] = typeof DEFAULTS[k] === 'number' ? Number(b.dataset.v) : b.dataset.v;
        optionsChanged();
      });
    });
    document.querySelectorAll('input[type=checkbox][data-opt]').forEach((cb) => {
      cb.addEventListener('change', () => {
        opts[cb.dataset.opt] = cb.checked;
        if (cb.dataset.opt === 'voice' && !cb.checked) stopAudio();
        optionsChanged();
      });
    });

    // keep Space for play/pause instead of re-clicking the last button
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) b.blur();
    });
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t.matches('select, textarea') || (t.matches('input') && t.type !== 'checkbox')) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'r' || e.key === 'R') restart();
      else if (e.key === 'e' || e.key === 'E') toggleExpand();
    });

    if ('speechSynthesis' in window) {
      loadVoices();
      speechSynthesis.addEventListener('voiceschanged', loadVoices);
    }

    syncOptions();
    const h = parseHash();
    loadScenario(h.id, h.at);
    requestAnimationFrame(frame);
  }

  init();
})();
