/*
 * Simulation engine: pure functions, no DOM.
 * Everything visible is computed from the scenario time T, so play, pause,
 * scrubbing and stepping are all the same operation.
 */
(function (root) {
  'use strict';
  const AIR = (root.AIR = root.AIR || {});

  const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
  const PHONETIC = {
    A: 'alfa', B: 'bravo', C: 'charlie', D: 'delta', E: 'echo', F: 'foxtrot', G: 'golf', H: 'hotel',
    I: 'india', J: 'juliett', K: 'kilo', L: 'lima', M: 'mike', N: 'november', O: 'oscar', P: 'papa',
    Q: 'quebec', R: 'romeo', S: 'sierra', T: 'tango', U: 'uniform', V: 'victor', W: 'whiskey',
    X: 'x-ray', Y: 'yankee', Z: 'zulu',
  };
  // Internal level names and what the owner calls them on screen:
  //   info    = blue   "information"  (never an alert, always stays)
  //   notice  = purple "caution"      (something minor, the controller decides)
  //   caution = amber  "warning"      (a likely, more serious error)
  //   warning = red                   (exists, currently unused)
  const SEV = { info: 1, notice: 1.5, caution: 2, warning: 3 };
  // Unresolved issues fade to neutral after this many seconds; warnings never do.
  // (Owner's provisional rule 2026-12-08: cautions after 2 min, to be revisited.)
  // Nothing times out (owner, 2026-12-12): amber and purple items stay until the system hears the
  // correction, and blue information always stays. A per-issue `timeout` is still possible but unused.
  const TIMEOUT = {};

  /* ---------- text ---------- */

  function stripMarkup(text) {
    return String(text || '')
      .replace(/\^\^\w*/g, '') // blocked-transmission marker
      .replace(/%\d+(?=~)/g, '') // certainty in ~word%72~
      .replace(/~\?([^~]*)~/g, '$1') // not understood: keep what was actually said (for speech)
      .replace(/\|[^\]}]*(?=[\]}])/g, '')
      .replace(/[[\]{}~]/g, '');
  }

  function spell(s) {
    return s
      .split('')
      .map((ch) => (/\d/.test(ch) ? DIGITS[+ch] : ch === '.' ? 'decimal' : PHONETIC[ch.toUpperCase()] || ch))
      .join(' ');
  }

  // ATC-style spoken form: "128.175" -> "one two eight decimal one seven five", "7RK" -> "seven romeo kilo"
  function toSpeech(text) {
    return stripMarkup(text).replace(/[A-Za-z]*\d[A-Za-z0-9]*(?:\.\d+)?/g, spell);
  }

  function spokenCount(text) {
    return toSpeech(text).split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;
  }

  // Parse scenario markup into display tokens.
  function parseText(src) {
    const tokens = [];
    const spans = {};
    const re = /\[([^\]]*)\]|\{([^}]*)\}|([^[{]+)/g;
    let m;
    let n = 0;
    let pendingSpace = false;
    while ((m = re.exec(src)) !== null) {
      let kind = null;
      let body;
      if (m[1] !== undefined) { kind = 'cs'; body = m[1]; }
      else if (m[2] !== undefined) { kind = 'el'; body = m[2]; }
      else body = m[3];
      let issues = [];
      let inferred = null;
      let key = null;
      if (kind) {
        const bar = body.indexOf('|');
        if (bar >= 0) {
          const ref = body.slice(bar + 1).trim();
          // {28175|=128.175}: accepted, but not a full readback (taken as 128.175)
          if (ref[0] === '=') inferred = ref.slice(1).trim();
          // {flight level 200|e1} or, if words carry several issues, {flight level 200|e1,e2}
          else issues = ref.split(',').map((x) => x.trim()).filter(Boolean);
          body = body.slice(0, bar);
        }
        key = 's' + n++;
        const plain = body.replace(/%\d+(?=~)/g, '').replace(/~/g, '').replace(/\s+/g, ' ').trim();
        spans[key] = { kind, issue: issues[0] || null, issues, inferred, text: plain };
      }
      const issue = issues[0] || null;
      for (const part of body.match(/\s+|\S+/g) || []) {
        if (/^\s/.test(part)) { pendingSpace = true; continue; }
        const bm = /^\^\^(\w*)$/.exec(part);
        if (bm) {
          // ^^e1 : blocked transmission detected from this point (amber triangle, linked to issue e1)
          const bid = bm[1] || issue;
          tokens.push({ text: '', block: true, kind, issue: bid, issues: bid ? [bid] : [], span: key, space: pendingSpace && tokens.length > 0 });
          pendingSpace = false;
          continue;
        }
        let text = part;
        let lc = false;
        let conf = null;
        let unk = false;
        let say = '';
        const lm = /^~([^~]+)~(.*)$/.exec(part);
        if (lm && lm[1][0] === '?') {
          // ~?word~ : said but not understood at all; "word" is only used for timing/speech
          unk = true;
          say = lm[1].slice(1);
          text = lm[2];
        } else if (lm) {
          // ~word~ or ~word%72~ : recognised with less than 90 % certainty
          const [w, pct] = lm[1].split('%');
          text = w + lm[2];
          lc = true;
          conf = pct ? Number(pct) : null;
        }
        tokens.push({ text, lc, conf, unk, say, kind, issue, issues, span: key, space: pendingSpace && tokens.length > 0 });
        pendingSpace = false;
      }
    }
    return { tokens, spans };
  }

  /* ---------- clock ---------- */

  function parseClock(s) {
    const [h, mi, se] = String(s).split(':').map(Number);
    return h * 3600 + mi * 60 + (se || 0);
  }

  function fmtClock(sec) {
    sec = ((Math.floor(sec) % 86400) + 86400) % 86400;
    const p = (x) => String(x).padStart(2, '0');
    return `${p(Math.floor(sec / 3600))}:${p(Math.floor(sec / 60) % 60)}:${p(sec % 60)}`;
  }

  /* ---------- scenario preparation ---------- */

  function estDur(text) {
    let s = 0;
    parseText(text || '').tokens.forEach((tk) => {
      s += tk.unk ? Math.max(1, spokenCount(tk.say)) : spokenCount(tk.text);
    });
    return 0.35 + 0.31 * Math.max(s, 1);
  }

  // Pre-fill: lay the scenario's `history` exchanges (from js/history.js) out before t = 0,
  // radio and phone separately, newest ending just before the scenario starts.
  const HIST = {
    rt: { end: -3.5, gaps: [8, 13, 10, 15, 9, 12] },
    ph: { end: -25, gaps: [40, 55, 35] },
  };
  function expandHistory(raw) {
    const lib = AIR.history || {};
    const channels = { rt: [], ph: [] };
    (raw.history || []).forEach((id) => {
      const ex = lib[id];
      if (ex) channels[ex[0].type === 'PH' ? 'ph' : 'rt'].push({ id, ex });
    });
    const out = [];
    Object.keys(channels).forEach((ch) => {
      const list = channels[ch];
      let cursor = HIST[ch].end;
      for (let k = list.length - 1; k >= 0; k--) {
        const { id, ex } = list[k];
        const durs = ex.map((e) => estDur(e.text));
        const total = durs.reduce((a, b) => a + b, 0) + 1.2 * (ex.length - 1);
        const start = cursor - total;
        let t = start;
        ex.forEach((e, i) => {
          const ev = Object.assign({}, e, { id: `h_${id}_${i}`, t: Math.round(t * 100) / 100, history: true });
          if (e.rbOf != null) ev.readbackOf = `h_${id}_${e.rbOf}`;
          delete ev.rbOf;
          out.push(ev);
          t += durs[i] + 1.2;
        });
        cursor = start - HIST[ch].gaps[(list.length - 1 - k) % HIST[ch].gaps.length];
      }
    });
    return out;
  }

  function prepare(raw, ctx) {
    const byRt = {};
    ctx.traffic.forEach((f) => { byRt[f.rt.toLowerCase()] = f.cs; });
    const startSec = parseClock(raw.start || '12:00:00');
    const issues = {};
    const uniq = (a) => Array.from(new Set(a));

    const allEvents = expandHistory(raw).concat(raw.events);
    const ordered = allEvents.map((e, i) => ({ e, i })).sort((a, b) => a.e.t - b.e.t || a.i - b.i);
    const events = ordered.map(({ e }, idx) => {
      const ev = Object.assign({}, e);
      ev.id = e.id || 'ev' + idx;
      ev.idx = idx;
      const parsed = parseText(e.text || '');
      ev.tokens = parsed.tokens;
      ev.spans = parsed.spans;
      let total = 0;
      ev.tokens.forEach((tk) => {
        tk.sw = tk.unk ? Math.max(1, spokenCount(tk.say)) : spokenCount(tk.text);
        total += tk.sw;
      });
      ev.spoken = total;
      ev.dur = e.dur || +(0.35 + 0.31 * Math.max(total, 1)).toFixed(2);
      let cum = 0;
      ev.tokens.forEach((tk) => { cum += tk.sw; tk.frac = total ? cum / total : 1; });
      Object.values(ev.spans).forEach((s) => {
        if (s.kind === 'cs') s.cs = byRt[s.text.toLowerCase()] || null;
      });
      ev.callsigns = uniq(Object.values(ev.spans).map((s) => s.cs).filter(Boolean));
      ev.readbackOf = e.readbackOf ? [].concat(e.readbackOf) : [];
      ev.sets = e.sets ? [].concat(e.sets) : [];
      ev.clock = fmtClock(startSec + e.t);
      ev.issues = (e.issues || []).map((is) => {
        const issue = Object.assign({}, is, { owner: ev.id });
        issue.cs = is.cs ? [].concat(is.cs) : ev.callsigns.slice();
        issues[issue.id] = issue;
        return issue;
      });
      return ev;
    });

    const byId = {};
    events.forEach((ev) => { byId[ev.id] = ev; });

    events.forEach((ev) => {
      const own = ev.issues.map((x) => x.id);
      ev.linked = uniq(ev.tokens.reduce((a, t) => a.concat(t.issues || []), []).filter((id) => !own.includes(id)));
      ev.readbacks = events.filter((x) => x.readbackOf.includes(ev.id)).map((x) => x.id);
      ev.rel = [];
    });

    // which lines belong together (used for the discussion bands)
    const link = (a, b) => {
      if (a === b || !byId[a] || !byId[b]) return;
      if (!byId[a].rel.includes(b)) byId[a].rel.push(b);
      if (!byId[b].rel.includes(a)) byId[b].rel.push(a);
    };
    events.forEach((ev) => ev.readbackOf.forEach((r) => link(ev.id, r)));
    Object.values(issues).forEach((is) => {
      const members = events.filter((ev) => ev.tokens.some((t) => (t.issues || []).includes(is.id))).map((ev) => ev.id);
      members.push(is.owner);
      if (is.resolvedBy) members.push(is.resolvedBy);
      members.forEach((a) => members.forEach((b) => link(a, b)));
    });

    // Discussion bands: two alternating, very subtle row shades so each discussion reads as one block.
    // R/T: a line continues the discussion if it is about the same flight or linked to it (e.g. a
    // readback); otherwise the shade switches. Phone: one call is one discussion (a new call starts
    // when there is more than 4 s of silence, or with newCall: true). Counted from the first line of
    // the history, so a band keeps its shade while lines scroll.
    let band = 0;
    let group = null;
    events.filter((ev) => ev.type !== 'PH').forEach((ev) => {
      const same = group && (ev.callsigns.some((c) => group.cs.has(c)) || ev.rel.some((id) => group.ids.has(id)));
      if (!same) {
        if (group) band = 1 - band;
        group = { cs: new Set(), ids: new Set() };
      }
      ev.callsigns.forEach((c) => group.cs.add(c));
      group.ids.add(ev.id);
      ev.band = band;
    });
    let pband = 0;
    let prevEnd = null;
    events.filter((ev) => ev.type === 'PH').forEach((ev) => {
      if (prevEnd != null && (ev.newCall || ev.t - prevEnd > 4)) pband = 1 - pband;
      ev.band = pband;
      prevEnd = ev.t + ev.dur;
    });

    // "@{c1}" in issue texts -> "TX 14:31:41"
    const sub = (s) => s && s.replace(/@\{(\w+)\}/g, (m0, id) => (byId[id] ? `${byId[id].type} ${byId[id].clock}` : m0));
    Object.values(issues).forEach((is) => {
      is.detail = sub(is.detail);
      if (is.escalate) is.escalate = Object.assign({}, is.escalate, { detail: sub(is.escalate.detail) });
    });

    return Object.assign({}, raw, { startSec, events, byId, issues });
  }

  /* ---------- timing ---------- */
  // o = { mode: 'word' | 'tx', latency: seconds from spoken word to shown word }

  function completeTime(ev, o) {
    return ev.t + ev.dur + o.latency;
  }

  function tokenTime(ev, tk, o) {
    return ev.t + ev.dur * tk.frac + o.latency;
  }

  function visibleCount(ev, T, o) {
    if (T < ev.t) return 0;
    if (o.mode === 'tx') return T >= completeTime(ev, o) ? ev.tokens.length : 0;
    let n = 0;
    for (const tk of ev.tokens) {
      if (tokenTime(ev, tk, o) <= T) n++;
      else break;
    }
    return n;
  }

  function issueTimes(sc, is, o) {
    const ev = sc.byId[is.owner];
    let appear = null;
    if (is.noReply) {
      // no reply: as soon as anyone else transmits first on the same channel, or after N s of silence
      const end = ev.t + ev.dur;
      const channel = ev.type === 'PH' ? ['PH'] : ['TX', 'RX'];
      const other = sc.events.find((x) => x.t > end && channel.includes(x.type) && !x.readbackOf.includes(ev.id));
      appear = Math.min(end + (is.silence || 12), other ? other.t + 0.3 : Infinity);
    } else if (is.at != null) appear = ev.t + is.at;
    else if (o.mode === 'word' && is.when !== 'end') {
      const toks = ev.tokens.filter((t) => (t.issues || []).includes(is.id));
      if (toks.length) {
        const key = toks[0].span;
        const lastTok = toks.filter((t) => t.span === key).pop();
        appear = tokenTime(ev, lastTok, o) + 0.3;
      }
    }
    if (appear == null) appear = completeTime(ev, o) + 0.3;
    const resolver = is.resolvedBy && sc.byId[is.resolvedBy];
    const resolve = resolver ? completeTime(resolver, o) + 0.3 : Infinity;
    const escalate = is.escalate ? ev.t + is.escalate.at : Infinity;
    const timeout = is.timeout !== undefined ? is.timeout : TIMEOUT[is.level];
    let expire = timeout ? appear + timeout : Infinity;
    const toWarning = is.escalate && (is.escalate.level || 'warning') === 'warning';
    if (expire >= resolve || (toWarning && escalate < resolve && escalate <= expire)) expire = Infinity;
    return { appear, resolve, escalate, expire };
  }

  // The ATCO is not expected to interact with the panel: an issue only changes
  // state by time (escalation, time-out) or by what is said on frequency (resolution).
  function issueState(sc, is, T, o) {
    const tm = issueTimes(sc, is, o);
    const st = {
      id: is.id,
      issue: is,
      times: tm,
      visible: T >= tm.appear,
      resolved: T >= tm.resolve,
      expired: T >= tm.expire,
      escalated: false,
      level: is.level,
      short: is.short,
    };
    if (is.escalate && T >= tm.escalate && tm.escalate < tm.resolve) {
      st.escalated = true;
      st.level = is.escalate.level || 'warning';
      st.short = is.escalate.short || is.short;
    }
    return st;
  }

  function duration(sc, o) {
    let end = 0;
    sc.events.forEach((ev) => { end = Math.max(end, completeTime(ev, o)); });
    Object.values(sc.issues).forEach((is) => {
      const tm = issueTimes(sc, is, o);
      [tm.appear, tm.resolve, tm.escalate, tm.expire].forEach((x) => { if (isFinite(x)) end = Math.max(end, x); });
    });
    return end + 3;
  }

  // Moments worth stopping at when stepping: transcripts complete, issues change
  function stepTargets(sc, o) {
    const out = [];
    sc.events.forEach((ev) => out.push(completeTime(ev, o)));
    Object.values(sc.issues).forEach((is) => {
      const tm = issueTimes(sc, is, o);
      out.push(tm.appear);
      if (isFinite(tm.resolve)) out.push(tm.resolve);
      if (isFinite(tm.escalate) && tm.escalate < tm.resolve) out.push(tm.escalate);
      if (isFinite(tm.expire)) out.push(tm.expire);
    });
    const uniq = Array.from(new Set(out.map((x) => Math.round(x * 100) / 100 + 0.001)));
    return uniq.filter((x) => x > 0).sort((a, b) => a - b); // pre-filled history is before 0
  }

  /* ---------- traffic ---------- */

  function trafficAt(sc, ctx, T, o) {
    const list = ctx.traffic.map((f) => Object.assign({}, f, { changed: {} }));
    const by = {};
    list.forEach((f) => { by[f.cs] = f; });
    const apply = (s, at) => {
      const f = by[s.cs];
      if (!f) return;
      Object.keys(s).forEach((k) => {
        if (k === 'cs') return;
        f[k] = s[k];
        if (at != null) f.changed[k] = at;
      });
    };
    (sc.init || []).forEach((s) => apply(s, null));
    sc.events.forEach((ev) => {
      const ct = completeTime(ev, o);
      if (ct <= T) ev.sets.forEach((s) => apply(s, ct));
    });
    return list;
  }

  AIR.engine = {
    SEV, TIMEOUT, stripMarkup, toSpeech, spokenCount, parseText, parseClock, fmtClock, prepare,
    completeTime, tokenTime, visibleCount, issueTimes, issueState, duration, stepTargets, trafficAt,
  };
})(typeof window !== 'undefined' ? window : globalThis);
