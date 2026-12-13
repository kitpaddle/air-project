// Checks the scenario data for broken references and overlapping transmissions.
// Usage: node tools/validate.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const sandbox = {};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ['js/context.js', 'js/history.js', 'js/scenarios.js', 'js/engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
}
const { context: ctx, scenarios, engine: E } = sandbox.AIR;

let errors = 0;
let warnings = 0;
const err = (s, m) => { errors++; console.log(`  ERROR   [${s}] ${m}`); };
const warn = (s, m) => { warnings++; console.log(`  warning [${s}] ${m}`); };

const LEVELS = ['info', 'notice', 'caution', 'warning'];
const FIELDS = ['cfl', 'xfl', 'star', 'transferred'];
const o = { mode: 'word', latency: 1.5 }; // same as DISPLAY in js/app.js
const scIds = new Set();

for (const raw of scenarios) {
  if (scIds.has(raw.id)) err(raw.id, 'duplicate scenario id');
  scIds.add(raw.id);

  const rawIds = raw.events.filter((e) => e.id).map((e) => e.id);
  rawIds.forEach((id, i) => { if (rawIds.indexOf(id) !== i) err(raw.id, `duplicate event id ${id}`); });
  raw.events.forEach((e, i) => {
    if (i && e.t < raw.events[i - 1].t) warn(raw.id, `events not in time order at t=${e.t}`);
  });

  (raw.history || []).forEach((id) => { if (!sandbox.AIR.history[id]) err(raw.id, `unknown history entry ${id}`); });

  const sc = E.prepare(raw, ctx);
  sc.events.filter((ev) => ev.history).forEach((ev) => {
    if (ev.issues.length || ev.tokens.some((t) => (t.issues || []).length)) err(sc.id, `${ev.id}: history must not contain issues`);
    if (E.completeTime(ev, o) > 0) err(sc.id, `${ev.id}: history line not complete before the scenario starts`);
  });

  sc.events.forEach((ev) => {
    if (!['TX', 'RX', 'PH'].includes(ev.type)) err(sc.id, `${ev.id}: unknown type ${ev.type}`);
    if (!ev.blocked && !ev.tokens.length) err(sc.id, `${ev.id}: no text`);
    if (ev.blocked && !ev.dur) err(sc.id, `${ev.id}: blocked event needs dur`);
    if (ev.type === 'PH' && !ev.who) warn(sc.id, `${ev.id}: phone line without "who" (e.g. 'APP', 'S7', '${ctx.sectorCode}')`);
    ev.readbackOf.forEach((r) => { if (!sc.byId[r]) err(sc.id, `${ev.id}: readbackOf unknown event ${r}`); });
    ev.tokens.forEach((t) => (t.issues || []).forEach((id) => { if (!sc.issues[id]) err(sc.id, `${ev.id}: markup refers to unknown issue ${id}`); }));
    Object.values(ev.spans).forEach((s) => {
      const known = ctx.traffic.some((f) => f.rt.toLowerCase() === s.text.toLowerCase());
      // an unknown callsign is fine if it is deliberately flagged (issue) or uncertain (~)
      if (s.kind === 'cs' && !known && !s.issue && !/~/.test(ev.text)) warn(sc.id, `${ev.id}: callsign "${s.text}" not in context.traffic`);
    });
    ev.sets.forEach((s) => {
      if (!ctx.traffic.some((f) => f.cs === s.cs)) err(sc.id, `${ev.id}: sets unknown flight ${s.cs}`);
      Object.keys(s).filter((k) => k !== 'cs' && !FIELDS.includes(k)).forEach((k) => warn(sc.id, `${ev.id}: sets unknown field ${k}`));
    });
  });

  Object.values(sc.issues).forEach((is) => {
    if (!LEVELS.includes(is.level)) err(sc.id, `issue ${is.id}: bad level ${is.level}`);
    if (is.resolvedBy && !sc.byId[is.resolvedBy]) err(sc.id, `issue ${is.id}: resolvedBy unknown event ${is.resolvedBy}`);
    if (!is.short || !is.title || !is.detail) warn(sc.id, `issue ${is.id}: missing short/title/detail`);
    if (/@\{/.test(is.detail || '')) err(sc.id, `issue ${is.id}: unresolved @{...} in detail`);
    is.cs.forEach((c) => { if (!ctx.traffic.some((f) => f.cs === c)) err(sc.id, `issue ${is.id}: unknown cs ${c}`); });
    const tm = E.issueTimes(sc, is, o);
    if (tm.resolve < tm.appear) warn(sc.id, `issue ${is.id}: resolved before it appears`);
  });

  // Radio and phone are separate channels; within a channel nothing should overlap
  for (const ch of [['TX', 'RX'], ['PH']]) {
    const evs = sc.events.filter((e) => ch.includes(e.type));
    for (let i = 1; i < evs.length; i++) {
      const p = evs[i - 1];
      const c = evs[i];
      const gap = c.t - (p.t + p.dur);
      if (gap < 0.6) warn(sc.id, `${p.id} ends ${(p.t + p.dur).toFixed(2)}s, ${c.id} starts ${c.t}s (gap ${gap.toFixed(2)}s)`);
    }
  }

  console.log(`${sc.id.padEnd(18)} ${String(sc.events.length).padStart(2)} events  ${Object.keys(sc.issues).length} issues  ${E.duration(sc, o).toFixed(1)} s`);
}

console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
