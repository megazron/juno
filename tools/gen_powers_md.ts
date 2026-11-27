// Writes docs/POWERS.md from src/sim/powerbook.ts. `--check` fails if the file is stale (CI).
// Run: node --experimental-strip-types tools/gen_powers_md.ts [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { POWERBOOK, SLOTS, SLOT_GROUP, UNLOCK } from '../src/sim/powerbook.ts';

const out: string[] = [];
const w = (s = '') => out.push(s);
const cell = (s: string) => s.replace(/\|/g, '/');

w('# POWERS: the 15 playable forms (21 powers each)');
w();
w('Generated from `src/sim/powerbook.ts` by `tools/gen_powers_md.ts`. Edit the power book, not this file. Nothing here is final until the owner says so.');
w();
w('Owner, 2026-11-26: "The powers are nice. I want at least 20 different types of powers for each alien." Every form below has 21, built the same way so a player who learns one form can read the next:');
w();
w('| Group | Slots | What it is | How you get it |');
w('|---|---|---|---|');
w('| Core | C1-C4 | four powers on their own buttons | after the Kinship Trial |');
w('| Variants | V1-V4 | a charged (hold) or directional version of a core power | skill tree |');
w('| Aerial | A1-A2 | two powers that work in the air | skill tree |');
w('| Enders | E1-E2 | a launcher or combo ender that ends a string in a power | E1 at the trial, E2 skill tree |');
w('| Environment | N1-N2 | what the form does to the world (puzzle keys) | skill tree |');
w('| Counter | K | Guard tapped 0-7 f before a hit, then the form\'s answer | after the trial |');
w('| Traversal | T | the way the form moves through a level | after the trial |');
w('| Supers | S1-S2 | Super (F / LT+RT) at 5 Spark; hold Super for the second | S1 at the trial, S2 capstone |');
w('| Mutations | M1-M3 | tree capstones that change how a power works | skill tree |');
w();
w('**Inputs.** P1..P4 = keyboard E R C V, gamepad B, RT+X, RT+Y, RT+B, the four touch power buttons. L / H = light / heavy. Guard = Q / LB. Trav = Ctrl / RT (the context button on touch). "hold" = keep the button down; fwd / back / side = the left stick towards, away from, or across the target. "air" = pressed while airborne. Touch: variants are a hold or a swipe on the power button; the auto-combo option fires the enders.');
w();
w('**Frame data** is startup / active / recovery at 60 Hz (a move\'s first frame is 1). "hold" in the active column means it lasts while the button is held, up to the number given where there is one. Passive mutations show 0/0/0. Damage is in brackets in the effect (the Gloss Hound has 60 health). Hit-stop, hitstun and juggle rules are DESIGN.md section 5.');
w();
w('**Costs.** Spark pips (5 max, built by hits and parries), Warmth seconds (the transformation time, DESIGN.md section 3), PINTSIZE\'s orb charges. Cooldowns in seconds.');
w();
w('**Enemy reactions** used across the roster: flinch, stagger, knocked down, launched (to 3.2 m unless given), spiked, wall-splat, pushed, pulled, frozen (foam), set (mud or stone), glued, slowed, burning, tripped, floating, carried and dropped, tied, caged, pinned (grounded), rooted, blinded, fear (flee), shocked (stun), marked, disarmed, turned ally (hacked machines only), coat cracked / armour broken (lacquer). A heavy hit on a frozen, set or caged foe shatters the shell for 1.5x.');
w();
w('**Skill trees (Knots).** Knots are earned in levels (hits, style rank, the Knot trails that lead to secrets, Pip\'s pages, bosses) and spent on any form\'s tree. Each form has three branches: **Might** (V1 3, V4 5, E2 8, M1 12 Knots), **Reach** (V2 3, A1 5, N1 8, M2 12), **Flow** (V3 3, A2 5, N2 8, M3 12), and a **capstone** S2 (15, needs tier 3 in all three branches). A full tree is 99 Knots. A Weave Chain (three forms in one combo) doubles the Knots from that combo. **Rule for the levels:** the critical path of every level needs only base powers (C1-C4, E1, K, T, S1); tree powers open shortcuts, secrets and collectibles, so replaying old levels with new forms and new nodes always pays.');
w();
w('**Distinct effects.** Every power has its own VFX line and its own sound in the build. Within a form no two powers share an effect name or a VFX line (tools/powers_test.ts checks it).');
w();
w('## The roster');
w();
w('| # | Form | Power fantasy | Person who shared the thread |');
w('|---|---|---|---|');
POWERBOOK.forEach((f, i) => w(`| ${i + 1} | ${f.name} | ${f.fantasy} | ${f.people} |`));
w();
for (const f of POWERBOOK) {
  w(`## ${f.name}: ${f.fantasy.split(':')[0].toLowerCase()}`);
  w();
  w(`${f.fantasy}. ${f.people}.`);
  w();
  w('| Slot | Power | Input | Effect | Frames | Cost | Cooldown | Enemy reaction | Traversal / puzzle use | VFX | Unlock |');
  w('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const p of f.powers) {
    const u = UNLOCK[p.slot];
    const unlock = u.branch === 'base' ? 'base' : u.branch === 'Capstone' ? 'capstone, 15' : `${u.branch} ${u.tier}, ${u.knots}`;
    const frames = p.hold ? `${p.startup}/hold/${p.recovery}` : p.startup + p.active + p.recovery === 0 ? 'passive' : `${p.startup}/${p.active}/${p.recovery}`;
    w(`| ${p.slot} ${SLOT_GROUP[p.slot]} | **${cell(p.name)}** | ${cell(p.input)} | ${cell(p.effect)} | ${frames} | ${cell(p.cost)} | ${cell(p.cd)} | ${cell(p.react)} | ${cell(p.use)} | ${cell(p.vfx)} | ${unlock} |`);
  }
  w();
}
w('## Juno (human)');
w();
w('Juno is not an alien form and keeps his small kit from step 7 (Thread Pull, Spindle Shield, Trip Line, Thread Whip, Loose Thread) plus parkour and the tide-hook. His tree is the parkour tree in DESIGN.md section 9.');
w();
w('## How this is built (status)');
w();
w('The six forms built in step 7 have their four core powers, E1 and S1 in the sim (src/sim/moves.ts, src/sim/powers.ts). Everything else in this book is design, built form by form; tools/powers_test.ts checks the book (21 powers per form, every slot filled, frame data present, names and VFX unique within a form) and, for every power marked built, the sim\'s frame data against the book.');

const text = out.join('\n') + '\n';
const path = new URL('../docs/POWERS.md', import.meta.url);
if (process.argv.includes('--check')) {
  const cur = readFileSync(path, 'utf8');
  if (cur !== text) { console.error('docs/POWERS.md is stale: run node --experimental-strip-types tools/gen_powers_md.ts'); process.exit(1); }
  console.log('POWERS.md current');
} else {
  writeFileSync(path, text);
  const n = POWERBOOK.reduce((a, f) => a + f.powers.length, 0);
  console.log(`wrote docs/POWERS.md: ${POWERBOOK.length} forms, ${n} powers`);
}
void SLOTS;
