// Story mode, headless: the autopilot plays each region-1 level start to finish through the input path.
// Checks every beat is reachable, the level ends with a result, and the run is deterministic.
//   node --experimental-strip-types tools/campaign_test.ts [level] [-v]
import { Sim } from '../src/sim/sim.ts';
import { Runner, LEVELS, TRIALS } from '../src/sim/campaign.ts';
import { campaignBot } from '../src/campaign_bot.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, what: string, got: unknown = '') => { if (c) pass++; else fail++; console.log(`${c ? 'ok  ' : 'FAIL'}  ${what}${got !== '' ? '  -> ' + JSON.stringify(got) : ''}`); };
const only = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null, verbose = process.argv.includes('-v');

function play(id: string, seed = 7) {
  const s = new Sim(seed); const r = new Runner(s, id); const bot = campaignBot(r);
  const log: string[] = []; let lastI = -1, max = 60 * 60 * 12, f = 0;
  for (; f < max && !r.done; f++) {
    s.step(bot()); r.step(); r.out = [];
    if (r.i !== lastI) { lastI = r.i; const b = r.beat; log.push(`${(f / 60).toFixed(1)}s #${r.i} ${b ? b.k + ('id' in b ? ' ' + (b as any).id : '') : 'end'} form=${s.p.form} hp=${Math.round(s.p.hp)}`); }
    for (const e of s.enemies) if (!Number.isFinite(e.b.x + e.b.z)) throw new Error('NaN enemy');
  }
  return { r, s, log, f };
}
// (the Kinship Trials are played too: T-8 is PINTSIZE's, the autopilot plays it as PINTSIZE)
for (const lv of [...LEVELS, ...TRIALS]) {
  if (only && lv.id !== only) continue;
  const a = play(lv.id);
  // (the game itself starts from seed 2026: with it the autopilot paced in front of the trial's store door for good, and seed 7 never showed it)
  { const g = play(lv.id, 2026); ok(g.r.done, `${lv.id}: the autopilot finishes it from the game's own seed too`, g.r.done ? `${(g.f / 60).toFixed(0)} s, ${g.r.result!.deaths} deaths` : `stuck at beat ${g.r.i} ${g.r.beat?.k} (${g.r.hint})`); }
  if (verbose || !a.r.done) console.log(a.log.join('\n'));
  ok(a.r.done, `${lv.id} ${lv.name}: the autopilot finishes it`, a.r.done ? `${(a.f / 60).toFixed(0)} s` : `stuck at beat ${a.r.i} ${a.r.beat?.k} (${a.r.hint})`);
  if (a.r.done) {
    const res = a.r.result!;
    ok(res.knots > 15, `${lv.id}: earns Knots`, res);
    const b = play(lv.id);
    ok(b.f === a.f && b.s.hash() === a.s.hash(), `${lv.id}: deterministic`, [a.f, b.f]);
  }
}
console.log(`\ncampaign test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
