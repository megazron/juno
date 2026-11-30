// The level environments (step 6). The sim's yard (ARENA, sim.boxes) is the same in every level; each level dresses
// it differently and builds its own district round it, with its own sky, light rig and exposure.
// Pick one with ?level=kilnworks|ferry|lantern|saltflats (default kilnworks). Level code lives in src/view/env/.
import * as THREE from 'three';
import type { Sim } from '../sim/sim.ts';
import { Ctx, setTexQuality } from './env/common.ts';
import type { Quality, World } from './env/common.ts';
import { kilnworks } from './env/kilnworks.ts';
import { ferry } from './env/ferry.ts';
import { lantern } from './env/lantern.ts';
import { saltflats } from './env/saltflats.ts';

export type { World } from './env/common.ts';
export const LEVELS = { kilnworks, ferry, lantern, saltflats } as const;
export type LevelId = keyof typeof LEVELS;

export function buildWorld(scene: THREE.Scene, sim: Sim, level: string = 'kilnworks', quality?: string, o: { storm?: boolean; site?: '' | 'yard' | 'break' } = {}): World {
  const q = (quality ?? new URLSearchParams(location.search).get('quality') ?? 'web') as Quality;
  setTexQuality(q);
  const id: LevelId = level in LEVELS ? (level as LevelId) : 'kilnworks';
  const ctx = new Ctx(scene, sim, q, !!o.storm); ctx.stormSite = o.site ?? '';
  return LEVELS[id](ctx);
}
