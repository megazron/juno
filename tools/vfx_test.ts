// (vfx) every move has its own effect: a recipe for every move in the move table, and no two moves share one.
import { MOVES } from '../src/sim/moves.ts';
import { RECIPES } from '../src/view/vfx.ts';
let fail = 0;
const ids = Object.keys(MOVES), missing = ids.filter((id) => !RECIPES[id]);
const seen = new Map<string, string>(), dup: string[] = [];
for (const [id, r] of Object.entries(RECIPES)) { const k = r.split(' ').sort().join(' '); if (seen.has(k)) dup.push(`${id}=${seen.get(k)}`); else seen.set(k, id); }
if (missing.length) { fail++; console.log('FAIL  moves with no effect recipe:', missing.join(' ')); } else console.log(`ok    all ${ids.length} moves have an effect recipe`);
if (dup.length) { fail++; console.log('FAIL  moves sharing a recipe:', dup.join(' ')); } else console.log('ok    no two moves share a recipe');
process.exit(fail ? 1 : 0);
