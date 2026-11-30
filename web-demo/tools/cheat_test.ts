// The cheat menu's jumps, headless: for every level and Kinship Trial and every checkpoint, start fresh from the game's
// own seed, jump (the autopilot plays there through the normal sim and story code), check the checkpoint is reached
// without a NaN or a throw, that the same jump twice lands on the same state (the snapshot is reproducible), and that
// a fresh autopilot then finishes the level from there.
//   node --experimental-strip-types tools/cheat_test.ts [level] [-v]
import { Sim } from '../src/sim/sim.ts';
import { Runner } from '../src/sim/campaign.ts';
import { campaignBot } from '../src/campaign_bot.ts';
import { checkpoints, jumpTo, ffStep, allLevels, cutIndex, trialIndex, parseCheat, cheatQuery, CHEAT_WORD } from '../src/sim/cheats.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, what: string, got: unknown = '') => { if (c) pass++; else fail++; if (!c || verbose) console.log(`${c ? 'ok  ' : 'FAIL'}  ${what}${got !== '' ? '  -> ' + JSON.stringify(got) : ''}`); };
const only = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null, verbose = process.argv.includes('-v');
const SEED = 2026, MAX = 60 * 60 * 12;

function jump(level: string, cp: string) {
  const s = new Sim(SEED); const r = new Runner(s, level); const bot = campaignBot(r);
  const f = jumpTo(r, cp, () => { ffStep(s, r, bot); r.out = []; checkNaN(s); });
  return { s, r, f };
}
function checkNaN(s: Sim) { for (const e of s.enemies) if (!Number.isFinite(e.b.x + e.b.z + e.hp)) throw new Error('NaN enemy'); if (!Number.isFinite(s.p.b.x + s.p.b.z + s.p.hp)) throw new Error('NaN player'); }

for (const lv of allLevels()) {
  if (only && lv.id !== only) continue;
  const cps = checkpoints(lv);
  let line = `${lv.id}:`;
  for (const cp of cps) {
    let a: ReturnType<typeof jump>;
    try { a = jump(lv.id, cp.id); } catch (e) { ok(false, `${lv.id} ${cp.id}: jump throws`, String(e)); continue; }
    ok(a.f >= 0, `${lv.id} ${cp.id}: reached`, a.f);
    if (a.f < 0) continue;
    const b = jump(lv.id, cp.id);
    ok(b.f === a.f && b.s.hash() === a.s.hash() && b.r.i === a.r.i, `${lv.id} ${cp.id}: the same jump lands on the same state`, [a.f, b.f]);
    // play on from the checkpoint with a fresh autopilot, the way a tester takes over
    const bot = campaignBot(a.r); let g = 0;
    try { for (; g < MAX && !a.r.done; g++) { if (a.r.cut) a.r.skipCut(); ffStep(a.s, a.r, bot); a.r.out = []; checkNaN(a.s); } } catch (e) { ok(false, `${lv.id} ${cp.id}: play from it throws`, String(e)); continue; }
    ok(a.r.done, `${lv.id} ${cp.id}: the level completes from it`, a.r.done ? '' : `stuck at beat ${a.r.i} ${a.r.beat?.k} (${a.r.hint})`);
    line += ` ${cp.id}@${(a.f / 60).toFixed(0)}s`;
  }
  console.log(line);
}
if (!only) {
  // the menu's lists point at real checkpoints
  for (const c of cutIndex()) { const lv = allLevels().find((l) => l.id === c.level)!; ok(checkpoints(lv).some((q) => q.id === `cut:${c.cut}`), `cutscene ${c.cut} has a checkpoint`); }
  ok(trialIndex().length >= 4, 'every Kinship Trial is listed', trialIndex().map((t) => t.cp));
  // the URL round trip, and a wrong word is no cheat session
  const o = parseCheat(new URLSearchParams(cheatQuery('1-2', { at: 'boss:brack:2', god: true, speed: 0.5, roster: ['brawn', 'onetwo'], knots: 300 }).slice(1)));
  ok(!!o && o.at === 'boss:brack:2' && o.god === true && o.speed === 0.5 && o.roster!.length === 2 && o.knots === 300, 'cheat URL round trip', o);
  ok(parseCheat(new URLSearchParams('cheat=nope')) === null && parseCheat(new URLSearchParams(`cheat=${CHEAT_WORD.toLowerCase()}`)) !== null, 'only the word opens a cheat session');
}
console.log(`\ncheat test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
