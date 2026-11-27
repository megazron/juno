// Writes tools/art/rigs.json: every rig's joints (rest positions in root space), parents and body parts, for the
// Blender model builder (tools/art/build.py). The models are built around the same joints and volumes the probes check.
// node --experimental-strip-types tools/art/rigs_json.ts
import { writeFileSync } from 'node:fs';
import { RIGS, JOINTS, PARENT } from '../../src/anim/rigs.ts';
import type { Rig } from '../../src/anim/rigs.ts';
import { ENEMY_RIGS } from '../../src/view/enemies.ts';
import { NEXT_RIGS } from '../../src/anim/rigs_next.ts';

const out: Record<string, unknown> = {};
const all: Record<string, Rig> = { ...RIGS, ...ENEMY_RIGS, ...NEXT_RIGS } as Record<string, Rig>;
for (const [name, rig] of Object.entries(all)) {
  const pos: Record<string, number[]> = {};
  for (const j of JOINTS) {
    const o = rig.offsets[j] || [0, 0, 0], p = PARENT[j];
    const b = p ? pos[p] : [0, 0, 0];
    pos[j] = [b[0] + o[0], b[1] + o[1], b[2] + o[2]];
  }
  // (a rig with a scale is authored big and drawn small: the model is built at the authored size)
  out[name] = { height: rig.height / (rig.scale ?? 1), outline: rig.outline, joints: pos, parent: PARENT, parts: rig.parts };
}
writeFileSync(new URL('./rigs.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('rigs.json:', Object.keys(out).join(' '));
