// Artist-made props and facade kits (CC0, Poly Haven; docs/ASSET_SOURCES.md, docs/LEGAL.md), packed by
// tools/assets/pack.sh into public/env/kit/NAME.glb (meshopt geometry, KTX2 textures).
// The level code places them synchronously; the files load in the background and appear when ready.
// window.__junoEnv.ready is true once every requested file has loaded (the capture plans wait on it).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Ctx, Windows } from './common.ts';
import { mat4 } from './common.ts';

const BASE = './';
let loaderP: Promise<GLTFLoader> | null = null;
const files = new Map<string, Promise<THREE.Group>>();
const state = { asked: 0, loaded: 0, failed: [] as string[], tris: 0 };
(globalThis as any).__junoEnv = { get ready() { return state.asked === state.loaded + state.failed.length; }, state };

/** the KTX2 loader needs the renderer; the level code has none, so take it from the scene's first render */
function loader(ctx: Ctx): Promise<GLTFLoader> {
  if (!loaderP) loaderP = new Promise((res) => {
    const prev = ctx.scene.onBeforeRender;
    ctx.scene.onBeforeRender = function (this: THREE.Scene, r, ...rest) {
      ctx.scene.onBeforeRender = prev; prev.call(this, r, ...rest);
      const ktx = new KTX2Loader().setTranscoderPath(BASE + 'basis/').detectSupport(r);
      const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); l.setKTX2Loader(ktx); res(l);
    } as typeof prev;
  });
  return loaderP;
}
function file(ctx: Ctx, name: string): Promise<THREE.Group> {
  let p = files.get(name);
  if (!p) {
    state.asked++;
    p = loader(ctx).then((l) => l.loadAsync(BASE + 'env/kit/' + name + '.glb')).then((g) => { state.loaded++; return g.scene; },
      (e) => { state.failed.push(name); console.warn('kit', name, e); return new THREE.Group(); });
    files.set(name, p);
  }
  return p;
}

export interface Place { x: number; y?: number; z: number; ry?: number; s?: number; sx?: number; sy?: number; sz?: number }
export interface PropOpts { cast?: boolean; tint?: THREE.ColorRepresentation; /** only these node names */ only?: string[]; envK?: number }

const tinted = new Map<string, THREE.Material>();
function look(m: THREE.Material, o: PropOpts) {
  if (!o.tint && o.envK === undefined) return m;
  const key = m.uuid + String(o.tint) + o.envK;
  let t = tinted.get(key);
  if (!t) { const c = (m as THREE.MeshStandardMaterial).clone(); if (o.tint) c.color.multiply(new THREE.Color(o.tint)); if (o.envK !== undefined) c.envMapIntensity = o.envK; tinted.set(key, c); t = c; }
  return t;
}

/** Instanced copies of a whole asset (every mesh in the file, in its own frame) at each placement. */
export function prop(ctx: Ctx, name: string, at: Place[], o: PropOpts = {}) {
  if (!at.length) return;
  const ms = at.map((p) => mat4(p.x, p.y ?? 0, p.z, p.ry ?? 0, 0, 0, p.sx ?? p.s ?? 1, p.sy ?? p.s ?? 1, p.sz ?? p.s ?? 1));
  const group = new THREE.Group(); ctx.add(group);
  file(ctx, name).then((scene) => {
    scene.updateMatrixWorld(true);
    scene.traverse((n) => {
      const mesh = n as THREE.Mesh; if (!mesh.isMesh) return;
      if (o.only && !o.only.some((k) => mesh.name.startsWith(k) || mesh.parent?.name.startsWith(k))) return;
      const im = new THREE.InstancedMesh(mesh.geometry, look(mesh.material as THREE.Material, o), ms.length);
      ms.forEach((m, i) => im.setMatrixAt(i, m.clone().multiply(mesh.matrixWorld)));
      im.castShadow = o.cast ?? false; im.receiveShadow = true; im.computeBoundingSphere();
      state.tris += ((mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3) * ms.length;
      group.add(im);
    });
  });
  return group;
}

/** Named pieces of a modular kit, each at its own list of matrices (pieces are modelled in their own frame). */
export function pieces(ctx: Ctx, name: string, put: Map<string, THREE.Matrix4[]>, o: PropOpts = {}) {
  const group = new THREE.Group(); ctx.add(group);
  file(ctx, name).then((scene) => {
    const all: THREE.Mesh[] = [];
    scene.traverse((n) => { if ((n as THREE.Mesh).isMesh) all.push(n as THREE.Mesh); });
    for (const [piece, ms] of put) {
      // a piece is a node: one mesh, or a group of meshes when it has several materials
      const meshes = all.filter((m) => m.name === piece || m.parent?.name === piece); if (!meshes.length) { console.warn('kit piece missing', name, piece); continue; }
      for (const mesh of meshes) {
        const im = new THREE.InstancedMesh(mesh.geometry, look(mesh.material as THREE.Material, o), ms.length);
        ms.forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = o.cast ?? false; im.receiveShadow = true; im.computeBoundingSphere();
        state.tris += ((mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3) * ms.length;
        group.add(im);
      }
    }
  });
  return group;
}

// ------------------------------------------------------------------ facades from the modular kits
// Both Poly Haven kits are on a 3 m grid: a wall piece spans x -3..0, y 0..3, its face at z = 0 looking +z; the
// window or door insert of the same name shares the wall's origin. I stretch the bays a little to fit each wall.
export type KitId = 'factory' | 'apartments';
const KIT: Record<KitId, { file: string; ground: string[]; upper: string[]; course?: string; top: string[]; dado?: Record<string, string>; pier: string }> = {
  factory: {
    file: 'modular_factory_facade',
    ground: ['door_garage_door', 'window_tall_large', 'door_recessed_small', 'window_tall_small', 'window_tall_large', 'door_centered_large'],
    upper: ['window_centered_large', 'window_centered_medium', 'window_tall_small', 'window_centered_double', 'window_offset_small'],
    course: 'cornice01_standard_standard', top: ['cornice02_standard_standard', 'crown_standard_standard'],
    dado: { door_garage_door: 'dado_garage_door', door_recessed_small: 'dado_door_recessed_small', door_centered_large: 'dado_door_centered_large' },
    pier: 'wall_pier_standard',
  },
  apartments: {
    file: 'modular_urban_apartments_facade',
    ground: ['door_window_small', 'door_centered_small', 'door_window_small', 'door_offset_small', 'door_window_small'],
    upper: ['window_centered_large', 'window_offset_small', 'window_centered_double', 'window_centered_small'],
    course: 'cornice_standard_standard', top: ['crown_standard_standard'],
    pier: 'wall_pier_standard',
  },
};
/** wall piece name, insert piece name, and its width in metres */
function wallFor(kit: KitId, insert: string): [string, string | null, number] {
  if (insert === 'door_garage_door') return ['wall_door_garage_door', 'door_garage_door_01', 6];
  if (kit === 'factory' && insert.startsWith('window_')) return ['wall_' + insert + '_01', insert + '_01', 3];
  if (insert.startsWith('door_')) return ['wall_' + insert + '_01', insert + '_01', 3];
  return ['wall_' + insert + '_01', insert + '_01', 3];
}

export interface FacadeWall {
  /** the wall's right end (looking at it from outside) at ground level, the wall running to the left for len metres */
  m: THREE.Matrix4; len: number; storeys: number; storeyH?: number;
  seed?: number; lit?: number; groundShop?: boolean;
}
/**
 * Facades from a kit on a list of walls. win (optional) gets a warm lit pane behind some windows (drawn by the
 * level's drawWindows, so the night bloom stays).
 */
export function facades(ctx: Ctx, kit: KitId, walls: FacadeWall[], o: PropOpts & { win?: Windows } = {}) {
  const K = KIT[kit], put = new Map<string, THREE.Matrix4[]>();
  const add = (piece: string, m: THREE.Matrix4) => { (put.get(piece) ?? put.set(piece, []).get(piece)!).push(m); };
  for (const w of walls) {
    let r = (w.seed ?? 1) * 9301 + 49297; const R = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    const sh = (w.storeyH ?? 3) / 3, H = w.storeys * 3 * sh;
    // ground floor: a run of doors and windows filling len (garage doors are 6 m)
    const ground: [string, number][] = []; let used = 0;
    while (used < w.len - 1.5) {
      let ins = K.ground[Math.floor(R() * K.ground.length)];
      if (ins === 'door_garage_door' && w.len - used < 6 * 0.85) ins = 'window_tall_large';
      const wd = ins === 'door_garage_door' ? 6 : 3; ground.push([ins, wd]); used += wd;
    }
    const k = w.len / Math.max(used, 3);
    let u = 0;
    for (const [ins, wd] of ground) {
      const [wall, piece] = wallFor(kit, ins);
      const m = w.m.clone().multiply(mat4(-u * k, 0, 0, 0, 0, 0, k, sh, 1));
      add(wall, m); if (piece) add(piece, m);
      if (K.dado) add((K.dado[ins] ?? 'dado_standard_standard') + '_01', m);
      u += wd;
    }
    // upper floors: one window type per storey, the same all along (as a builder would)
    const n = Math.max(1, Math.round(w.len / 3)), bk = w.len / (n * 3);
    for (let s = 1; s < w.storeys; s++) {
      const ins = K.upper[Math.floor(R() * K.upper.length)];
      const [wall, piece] = wallFor(kit, ins);
      for (let i = 0; i < n; i++) {
        const m = w.m.clone().multiply(mat4(-i * 3 * bk, s * 3 * sh, 0, 0, 0, 0, bk, sh, 1));
        add(wall, m); if (piece) add(piece, m);
        if (o.win && R() < (w.lit ?? 0.3)) o.win.lit.push(w.m.clone().multiply(mat4(-(i + 0.5) * 3 * bk, (s + 0.5) * 3 * sh, -0.26, 0, 0, 0, 1.4 * bk, 1.4 * sh, 1)));
      }
      if (K.course) for (let i = 0; i < n; i++) add(K.course + '_01', w.m.clone().multiply(mat4(-i * 3 * bk, s * 3 * sh, 0, 0, 0, 0, bk, 1, 1)));
    }
    for (const t of K.top) for (let i = 0; i < n; i++) add(t + '_01', w.m.clone().multiply(mat4(-i * 3 * bk, H + (t.startsWith('crown') && K.top.length > 1 ? 0.15 : 0), 0, 0, 0, 0, bk, 1, 1)));
    // piers at both ends of every floor
    for (let s = 0; s < w.storeys; s++) for (const e of [0.15, w.len + 0.15]) add(K.pier + '_01', w.m.clone().multiply(mat4(-e + 0.15, s * 3 * sh, 0.02, 0, 0, 0, 1, sh, 1)));
  }
  return pieces(ctx, K.file, put, o);
}

/** The wall matrices for the faces of a box building (same face ids as common.ts building(): 0 +z, 1 -z, 2 +x, 3 -x). */
export function faceWalls(b: { x: number; y?: number; z: number; w: number; d: number; ry?: number }, faces: number[], storeys: number, h: number, extra: Partial<FacadeWall> = {}): FacadeWall[] {
  const B = mat4(b.x, b.y ?? 0, b.z, b.ry ?? 0);
  return faces.map((f, i) => {
    const along = f < 2 ? b.w : b.d, depth = f < 2 ? b.d : b.w;
    const fr = f === 0 ? 0 : f === 1 ? Math.PI : f === 2 ? Math.PI / 2 : -Math.PI / 2;
    // the right end of the wall seen from outside, standing 30 cm proud of the box face (the window recesses need the depth)
    const m = B.clone().multiply(mat4(0, 0, 0, fr)).multiply(mat4(along / 2, 0, depth / 2 + 0.3));
    return { m, len: along, storeys, storeyH: h / storeys, seed: Math.round(b.x * 7 + b.z * 13) + i, ...extra };
  });
}
