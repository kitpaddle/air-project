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

  /* ---------- settings ---------- */

  // Display behaviour is fixed: words stream in 1.5 s behind the speech,
  // R/T panel 4 rows, phone panel 3 rows, 10 rows when HIST is open, newest line at the bottom.
  const DISPLAY = { mode: 'word', latency: 1.5, rows: 4, phoneRows: 3, histRows: 10 };
  const STORE = 'air-project:prefs';
  const saved = readStore();
  const opts = Object.assign({}, DISPLAY, {
    voice: saved.voice === true,
    speed: [0.5, 1, 2].includes(saved.speed) ? saved.speed : 1,
    notesOpen: saved.notesOpen === true,
  });
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function saveStore() {
    const prefs = { voice: opts.voice, speed: opts.speed, notesOpen: opts.notesOpen };
    try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch (e) { /* storage unavailable */ }
  }

  /* ---------- state ---------- */

  const scenarios = AIR.scenarios.map((s) => E.prepare(s, ctx));
  let sc = scenarios[0];
  let T = 0;
  let playing = false;
  let lastNow = null;
  let hoverEv = null;
  let scrubbing = false;
  let states = {};
  const cache = {};

  const el = {
    traffic: $('#traffic-rows'), scrub: $('#scrub'), ticks: $('#ticks'),
    elapsed: $('#elapsed'), clock: $('#screen-clock'), play: $('#btn-play'), tip: $('#tip'), speed: $('#speed'),
    voice: $('#btn-voice'),
  };

  // Two transcript windows with the same behaviour: radio (R/T) and phone.
  const PANELS = [
    { key: 'rt', types: ['TX', 'RX'], rows: DISPLAY.rows, sel: ['#t-body', '#t-badge', '#t-expand', '#t-activity'] },
    { key: 'ph', types: ['PH'], rows: DISPLAY.phoneRows, sel: ['#p-body', '#p-badge', '#p-expand', '#p-activity'] },
  ].map((p) => {
    const [body, badge, expand, activity] = p.sel.map($);
    // instant: next update without enter/leave animation; stick: scroll to the newest line
    return Object.assign(p, { body, badge, expand, activity, phone: p.key === 'ph', expanded: false, instant: true, stick: false });
  });

  const isAlert = (s) => SEV[s.level] >= 2;
  const isOpenAlert = (s) => !!s && s.visible && !s.resolved && !s.expired && isAlert(s);
  const bySev = (a, b) => SEV[b.level] - SEV[a.level];
  const duration = () => E.duration(sc, opts);

  function setHtml(node, key, html) {
    if (cache[key] !== html) {
      node.innerHTML = html;
      cache[key] = html;
    }
  }

  // Keyed update so lines keep their DOM node (and CSS transitions) between frames.
  // Lines that drop out fade and collapse instead of disappearing; new lines fade in.
  function reconcile(container, nodes, noAnim) {
    const keep = new Set(nodes.map((n) => n.key));
    const old = new Map();
    Array.from(container.children).forEach((c) => old.set(c.dataset.key, c));
    let ref = container.firstChild;
    nodes.forEach((n) => {
      while (ref && !keep.has(ref.dataset.key)) ref = ref.nextSibling; // leave departing lines where they are
      let node = old.get(n.key);
      let fresh = false;
      if (node) {
        old.delete(n.key);
        if (node._leaving) stayLine(node);
      } else {
        node = document.createElement('div');
        node.dataset.key = n.key;
        if (n.ev) node.dataset.ev = n.ev;
        fresh = !noAnim;
      }
      if (node.className !== n.cls) node.className = n.cls;
      if (node._html !== n.html) {
        node.innerHTML = n.html;
        node._html = n.html;
      }
      if (node === ref) ref = ref.nextSibling;
      else container.insertBefore(node, ref);
      if (fresh && node.animate) node.animate([{ opacity: 0 }], { duration: 350, easing: 'ease-out' });
    });
    old.forEach((node) => (noAnim ? node.remove() : leaveLine(node)));
  }

  function leaveLine(node) {
    if (node._leaving) return;
    node._leaving = true;
    node.style.height = node.offsetHeight + 'px';
    node.style.minHeight = '0px';
    void node.offsetHeight; // start the collapse from the current height
    node.classList.add('leaving');
    node._timer = setTimeout(() => node.remove(), 500);
  }

  function stayLine(node) {
    clearTimeout(node._timer);
    node._leaving = false;
    node.style.height = '';
    node.style.minHeight = '';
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
    playing = false;
    hoverEv = null;
    PANELS.forEach((p) => { p.instant = true; });
    stopAudio();
    updatePlay();
    $('#sc-desc').textContent = sc.description || '';
    $('#sc-look').innerHTML = (sc.lookFor || []).map((x) => `<li>${esc(x)}</li>`).join('');
    renderNotes();
    renderTicks();
    render();
  }

  // The design discussion for this scenario (right column, show/hide)
  function renderNotes() {
    const n = sc.notes;
    const body = $('#notes-body');
    if (!n) {
      body.innerHTML = '<p class="notes-empty">Not discussed yet.</p>';
      return;
    }
    const list = (title, items, cls) =>
      items && items.length ? `<h4 class="${cls}">${title}</h4><ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    body.innerHTML =
      (n.purpose ? `<h4>Purpose</h4><p>${esc(n.purpose)}</p>` : '') +
      list('How the display helps', n.helps, 'helps') +
      list('Pros', n.pros, 'pro') +
      list('Cons and risks', n.cons, 'con') +
      list('Decided', n.decisions, 'dec') +
      list('Open questions', n.open, 'open');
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

  function hasOpenAlert(ev) {
    return ev.issues.some((is) => {
      const s = states[is.id];
      return isOpenAlert(s);
    });
  }

  function spanClass(tk) {
    const c = [tk.kind];
    const s = tk.issue && states[tk.issue];
    if (s && s.visible) c.push('iss', s.resolved ? 'res' : s.expired ? 'exp' : 'lvl-' + s.level);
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
      if (tk.unk) out += `<span class="unk" data-tip="Not understood">?</span>${w}`;
      else out += tk.lc ? `<span class="lc" data-tip="Uncertain word (low confidence)">${w}</span>` : w;
    });
    if (open) out += '</span>';
    return out;
  }

  function pill(s) {
    const settled = s.resolved || s.expired;
    const level = settled ? s.issue.level : s.level;
    const short = settled ? s.issue.short : s.short;
    let cls = 'pill ';
    if (s.resolved) cls += 'res';
    else if (s.expired) cls += 'exp';
    else cls += 'lvl-' + level + (level === 'warning' ? ' esc' : '');
    const icon = s.resolved ? '✓' : s.expired ? '–' : ICON[level];
    return `<span class="${cls}" data-issue="${esc(s.id)}"><b>${icon}</b>${esc(short)}</span>`;
  }

  const isLive = (s) => !s.resolved && !s.expired;

  function statusHtml(ev, done, shown) {
    const own = ev.issues.map((is) => states[is.id]).filter((s) => s.visible);

    const ownOpen = own.filter((s) => isLive(s) && isAlert(s)).sort(bySev);
    if (ownOpen.length) {
      return pill(ownOpen[0]) + (ownOpen.length > 1 ? `<span class="more">+${ownOpen.length - 1}</span>` : '');
    }

    // issues that live on another line but concern this one (via words already shown, or via its readback)
    const viaWords = ev.tokens.slice(0, shown).map((t) => t.issue).filter((id) => id && ev.linked.includes(id));
    const linkedIds = viaWords.concat(...ev.readbacks.map((id) => sc.byId[id].issues.map((x) => x.id)));
    const linked = linkedIds.map((id) => states[id]).filter((s) => s && s.visible && SEV[s.issue.level] >= 2);
    const linkedOpen = linked.filter(isLive).sort(bySev);
    if (linkedOpen.length) {
      const s = linkedOpen[0];
      return `<span class="ldot lvl-${s.level}" data-issue="${esc(s.id)}">●</span>`;
    }

    const info = own.filter((s) => isLive(s) && s.level === 'info');
    if (info.length) return pill(info[0]);

    // corrected or timed out: stays as a quiet record on the line
    const ownDone = own.filter((s) => !isLive(s) && SEV[s.issue.level] >= 2);
    if (ownDone.length) return pill(ownDone[ownDone.length - 1]);

    const linkedFixed = linked.filter((s) => s.resolved);
    if (linkedFixed.length) return `<span class="ldot res" data-issue="${esc(linkedFixed[0].id)}">✓</span>`;
    if (linked.length) return ''; // linked item timed out: nothing to say

    // readback heard but could not be verified (unclear words): "?" instead of ✓
    const unverified = ev.readbacks
      .map((id) => sc.byId[id].issues.map((is) => states[is.id]))
      .reduce((a, b) => a.concat(b), [])
      .filter((s) => s.visible && isLive(s) && s.level === 'info');
    if (unverified.length) return `<span class="rbq" data-issue="${esc(unverified[0].id)}">?</span>`;

    if (ev.rb && done) {
      const answered = ev.readbacks.some((id) => T >= E.completeTime(sc.byId[id], opts) + 0.35);
      return answered
        ? '<span class="rbok" data-tip="Readback matches the clearance">✓</span>'
        : '<span class="rbwait" data-tip="Awaiting readback">○</span>';
    }
    return '';
  }

  function lineNode(it, p) {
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
    if (it.rank && !hasOpenAlert(ev)) cls.push('age' + Math.min(it.rank, 3)); // history stays readable
    if (hoverEv === ev.id) cls.push('hover');
    else if (hoverEv && ev.rel.includes(hoverEv)) cls.push('rel');
    // phone lines are labelled with who is speaking (our own sector in the TX colour)
    const label = p.phone ? ev.who || 'PH' : ev.type;
    const labelCls = p.phone ? (ev.who === ctx.sectorCode ? 'tx' : 'ph') : ev.type.toLowerCase();
    const html =
      `<span class="ttype ${labelCls}">${esc(label)}</span>` +
      `<span class="ttime">${ev.clock}</span>` +
      `<span class="ttext">${text}</span>` +
      `<span class="tstat">${statusHtml(ev, done, shown)}</span>`;
    return { key: 'e:' + ev.id, ev: ev.id, cls: cls.join(' '), html };
  }

  function renderPanel(p) {
    // Newest at the bottom; empty rows keep the panel at a fixed size.
    // Default: the last few lines. HIST: 10 rows tall, scrollable through the whole history.
    const started = sc.events.filter((ev) => T >= ev.t && p.types.includes(ev.type));
    const n = p.expanded ? opts.histRows : p.rows;
    const lines = p.expanded ? started : started.slice(-n);
    const items = [];
    for (let i = lines.length; i < n; i++) items.push({ key: 'f' + i, filler: true });
    lines.forEach((ev, i) => items.push({ ev, rank: lines.length - 1 - i }));

    const nodes = items.map((it) => (it.filler ? { key: it.key, cls: 'tline filler', html: '' } : lineNode(it, p)));

    const b = p.body;
    const atBottom = b.scrollHeight - b.scrollTop - b.clientHeight < 8;
    const bodyCls = 'tbody' + (p.phone ? ' phone' : '') + (p.expanded ? ' expanded' : '');
    if (b.className !== bodyCls) b.className = bodyCls;
    reconcile(b, nodes, p.instant);
    p.instant = false;
    // the panel is as tall as its last n rows; departing lines slide out over the top edge
    const h = Array.from(b.children)
      .filter((c) => !c._leaving)
      .slice(-n)
      .reduce((sum, c) => sum + c.offsetHeight, 0);
    if (b.style.height !== h + 'px') b.style.height = h + 'px';
    if (!p.expanded) b.scrollTop = 0;
    else if (atBottom || p.stick) b.scrollTop = b.scrollHeight; // follow new lines unless scrolled back
    p.stick = false;

    // header: open-item counter and live activity, for this panel's lines only
    const open = Object.values(states).filter((s) => isOpenAlert(s) && p.types.includes(sc.byId[s.issue.owner].type));
    const warn = open.some((s) => s.level === 'warning');
    const badgeKey = open.length + (warn ? 'w' : 'c');
    if (cache['badge:' + p.key] !== badgeKey) {
      cache['badge:' + p.key] = badgeKey;
      p.badge.hidden = !open.length;
      p.badge.className = 'badge lvl-' + (warn ? 'warning' : 'caution');
      p.badge.textContent = `${warn ? ICON.warning : ICON.caution} ${open.length} OPEN`;
    }
    const live = sc.events.filter((ev) => p.types.includes(ev.type) && T >= ev.t && T < ev.t + ev.dur);
    const types = Array.from(new Set(live.map((ev) => ev.type)));
    setHtml(p.activity, 'activity:' + p.key, types.map((t) => `<span class="act ${t.toLowerCase()}"><i></i>${t}</span>`).join(''));
    p.expand.classList.toggle('on', p.expanded);
  }

  function renderTranscript() {
    PANELS.forEach(renderPanel);
  }

  function toggleExpand(p) {
    p.expanded = !p.expanded;
    p.stick = p.expanded;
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
      const rank = SEV[s.level];
      s.issue.cs.forEach((c) => {
        if (!marks[c] || rank > marks[c].rank) marks[c] = { rank, cls: 'lvl-' + s.level };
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
      const nx = ctx.sectors[f.next] || {};
      const nxTip = nx.name ? ` data-tip="${esc(nx.name)}${f.transferred ? ' (transferred)' : ''}"` : '';
      const cls = [speaking.has(f.cs) ? 'spk' : '', f.transferred ? 'done' : ''].join(' ').trim();
      return (
        `<tr class="${cls}">` +
        `<td class="mk ${mk ? mk.cls : ''}"></td>` +
        `<td class="cs">${esc(f.cs)}${sim}</td>` +
        `<td>${esc(f.type)}</td><td>${esc(f.ades)}</td>` +
        `<td class="num${fresh(f, 'cfl')}">${pad3(f.cfl)}</td>` +
        `<td class="num${fresh(f, 'xfl')}">${pad3(f.xfl)}</td>` +
        `<td class="${starBad ? 'bad' : ''}${fresh(f, 'star')}"${starTip}>${esc(f.star || '')}</td>` +
        `<td${nxTip}>${esc(f.next || '')}${f.transferred ? ' <span class="st">✓</span>' : ''}</td>` +
        `<td class="num">${esc(nx.freq || '')}</td></tr>`
      );
    }).join('');
    setHtml(el.traffic, 'traffic', rows);
  }

  /* ---------- tooltip ---------- */

  let tip = null;
  const mouse = { x: 0, y: 0 };

  function tipHtml() {
    if (tip.text) return esc(tip.text);
    const s = states[tip.issue];
    const is = s.issue;
    const lv = s.resolved ? 'res' : s.expired ? 'exp' : 'lvl-' + s.level;
    const label = s.resolved ? 'CORRECTED' : s.expired ? 'TIMED OUT' : LEVEL_NAME[s.level];
    let h = `<div class="tt"><span class="lv ${lv}">${label}</span>${esc(is.title)}</div><p>${esc(is.detail)}</p>`;
    if (s.escalated && is.escalate.detail) h += `<p>${esc(is.escalate.detail)}</p>`;
    let meta = '';
    const mins = (x) => (x % 60 ? `${x} s` : `${x / 60} min`);
    if (s.resolved) {
      const r = sc.byId[is.resolvedBy];
      meta = `Resolved by ${r.type} ${r.clock}`;
    } else if (s.expired) {
      meta = `Not resolved within ${mins(Math.round(s.times.expire - s.times.appear))}, so it faded to neutral.`;
    } else {
      const parts = [];
      if (is.resolvedBy) parts.push('Clears itself when the correction is heard on frequency.');
      if (isFinite(s.times.expire)) parts.push(`Otherwise fades after ${mins(Math.round(s.times.expire - s.times.appear))}.`);
      else if (s.level === 'warning') parts.push('Warnings do not time out.');
      meta = parts.join(' ');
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
    if (!playing && T >= duration() - 0.05) T = 0;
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
  }

  function fmtElapsed(s) {
    s = Math.max(0, Math.floor(s));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  /* ---------- voice & speed ---------- */

  function syncPrefs() {
    el.voice.setAttribute('aria-pressed', String(opts.voice));
    $('#voice-label').textContent = opts.voice ? 'Voice on' : 'Voice off';
    el.speed.value = String(opts.speed);
  }

  function toggleVoice() {
    opts.voice = !opts.voice;
    if (!opts.voice) stopAudio();
    saveStore();
    syncPrefs();
  }

  /* ---------- main loop ---------- */

  function render() {
    states = {};
    Object.values(sc.issues).forEach((is) => { states[is.id] = E.issueState(sc, is, T, opts); });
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
    el.speed.addEventListener('change', () => { opts.speed = Number(el.speed.value); saveStore(); });
    el.voice.addEventListener('click', toggleVoice);

    el.scrub.addEventListener('pointerdown', () => { scrubbing = true; stopAudio(); });
    window.addEventListener('pointerup', () => { scrubbing = false; });
    el.scrub.addEventListener('input', () => { T = Number(el.scrub.value) / 10; stopAudio(); });

    PANELS.forEach((p) => {
      p.expand.addEventListener('click', () => toggleExpand(p));
      p.badge.addEventListener('click', () => toggleExpand(p));
      p.body.addEventListener('mouseover', (e) => {
        const line = e.target.closest('.tline[data-ev]');
        hoverEv = line ? line.dataset.ev : null;
      });
      p.body.addEventListener('mouseleave', () => { hoverEv = null; });
    });

    const notes = $('#notes');
    notes.open = opts.notesOpen;
    notes.addEventListener('toggle', () => {
      opts.notesOpen = notes.open;
      saveStore();
    });

    // keep Space for play/pause instead of re-clicking the last button
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) b.blur();
    });
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof Element && (t.matches('select, textarea') || (t.matches('input') && t.type !== 'checkbox'))) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'r' || e.key === 'R') restart();
      else if (e.key === 'e' || e.key === 'E') toggleExpand(PANELS[0]);
      else if (e.key === 'v' || e.key === 'V') toggleVoice();
    });

    if ('speechSynthesis' in window) {
      loadVoices();
      speechSynthesis.addEventListener('voiceschanged', loadVoices);
    }

    syncPrefs();
    const h = parseHash();
    loadScenario(h.id, h.at);
    requestAnimationFrame(frame);
  }

  init();
})();
