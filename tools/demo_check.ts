// Runs each scripted demo headless and prints what happened (the recordings use the same scripts).
import { Sim } from '../src/sim/sim.ts';
import { DEMOS, stepper } from '../src/demo.ts';
const only = process.argv[2];
let bad = 0;
for (const [name, d] of Object.entries(DEMOS)) {
  if (only && name !== only) continue;
  const s = new Sim(2026);
  s.wave([{ kind: 'hound', x: -3, z: -2 }, { kind: 'varnisher', x: 5, z: -8 }, { kind: 'shell', x: 2, z: -4 }]);
  const next = stepper(s, d);
  const log: string[] = []; const count: Record<string, number> = {}; const seen = new Set<string>();
  let f = 0;
  for (; f < 3600; f++) {
    const inp = next(); if (!inp) break;
    s.step(inp);
    for (const e of s.events) {
      count[e.t] = (count[e.t] || 0) + 1; seen.add(e.t); if (e.t === 'power') seen.add('power:' + e.move); if (e.t === 'prop') seen.add('prop:' + e.kind); if (e.t === 'super') seen.add('super:' + e.form);
      if (['power', 'prop', 'super', 'tower', 'ramp', 'wall', 'crash', 'freeze', 'shatter', 'yank', 'echo', 'divebomb', 'falldmg', 'raft', 'trial', 'counter', 'caught', 'gluestick', 'fortressblock', 'shieldblock', 'grapple', 'lineswing', 'wallclimb', 'waterrun', 'dunk', 'ignite', 'tarred', 'smash', 'gust', 'bubblestep', 'overclock', 'glass', 'vent'].includes(e.t) && !(e.t === 'waterrun' && count.waterrun > 1)) log.push(`${f}:${e.t}${e.move ? '/' + e.move : ''}${e.kind && e.t === 'prop' ? '/' + e.kind : ''}`);
      if (['transform', 'formed', 'rethread', 'launch', 'chase', 'crack', 'parry', 'bank', 'guardbreak', 'dizzy', 'perfectdodge', 'bounce', 'dropout', 'ko', 'phit', 'slide', 'mantle', 'wallrun', 'walljump', 'trap', 'stuck', 'denied', 'nospark'].includes(e.t) || (e.t === 'hit' && e.kind !== 'light'))
        log.push(`${f}:${e.t}${e.kind ? '/' + e.kind : ''}${e.move ? '/' + e.move : ''}${e.form ? '/' + e.form : ''}${e.to ? '>' + e.to : ''}${e.perfect ? ' PERFECT' : ''}${e.rtFin ? ' RT-FIN' : ''}`);
    }
  }
  const crash = s.p.hp <= 0;
  console.log(`== ${name}: ${f} frames (${(f / 60).toFixed(1)} s), max combo ${s.p.maxCombo}, hits ${count.hit || 0}, player hp ${Math.round(s.p.hp)}, form ${s.p.form}${crash ? ' KO' : ''}`);
  console.log('   ' + log.join('  '));
  if (f >= 3600) { console.log('   DID NOT FINISH'); bad++; }
  const miss = (d.expect ?? []).filter((x) => !seen.has(x));
  if (miss.length) { console.log('   MISSING: ' + miss.join(' ')); bad++; }
}
process.exit(bad ? 1 : 0);
