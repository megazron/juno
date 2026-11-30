// LANTERN MARKET (concept pass, mission 4 "Lantern Night"): a wet cobbled market square at night between two canals.
// Floating stalls bob on the water, strings of paper lanterns hang over the square, tall canal houses with lit windows
// and shopfronts, Lamp Bridge over the east canal. Cool moonlight with warm lantern light. Sky: Poly Haven
// "kloppenheim_07_puresky" (CC0), dimmed to night.
import * as THREE from 'three';
import { ARENA } from '../../sim/sim.ts';
import { Ctx, Batch, cylGeo, mat4, instanced, pbr, plain, glow, sky, rig, building, drawWindows, signMesh, rng, scaleUV, windowTex, water, blobAlpha } from './common.ts';
import type { World, Windows } from './common.ts';
import { prop, facades, faceWalls } from './kit.ts';
import type { FacadeWall } from './kit.ts';

export function lantern(ctx: Ctx): World {
  const { sim } = ctx, A = ARENA, rich = ctx.rich;
  sky(ctx, { level: 'lantern', scale: 1.23, intensity: 0.16, envIntensity: 0.45, horizon: [0.33, 0.32, 0.32], tint: [0.62, 0.74, 1.12], fogNear: 40, fogFar: 260, haze: 0.05, fogK: 1.0 });
  const { sun } = rig(ctx, {
    key: { color: '#a9bde8', intensity: 1.0, dir: [0.64, 0.62, 0.46] },
    hemi: { sky: '#506290', ground: '#3d2c20', intensity: 0.75 },
    rim: { color: '#ffb272', intensity: 1.2, dir: [-0.6, 0.45, -0.7] },
  });

  const cobble = pbr('cobble', { tile: 2.4, color: '#8d8782', roughFixed: 0.45 });
  const stone = pbr('stone_wall', { tile: 2.2, color: '#9a948c', roughFixed: 0.9 });
  const brick = pbr('brick_red', { tile: 1.3, color: '#b39a90', roughFixed: 0.88 });
  const planksDark = pbr('planks_dark', { tile: 1.5, roughFixed: 0.8 });
  const planks = pbr('planks', { tile: 1.2, color: '#b39d86', roughFixed: 0.8 });
  const roof = pbr('roof_tiles', { tile: 2.2, color: '#8c7a72', roughFixed: 0.75 });
  const plasters = ['#d9cdb6', '#b98e6c', '#a8b0b6', '#c7a083', '#e2d9bd', '#9e8a7a'].map((c) => pbr('plaster', { tile: 3, color: c, roughFixed: 0.85 }));
  const iron = plain('#26262a', 0.45, 0.7);
  const puddle = plain('#1d1c1e', 0.04, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 1.5, transparent: true, alphaMap: blobAlpha(), depthWrite: false });
  const shopGlow = glow('#ffbf80', 1.6), lampGlow = glow('#ffc58a', 4);
  const cloths = ['#a8432f', '#c98a3a', '#e3d6bd', '#6b4a7a'].map((c) => plain(c, 0.85, 0, { side: THREE.DoubleSide }));

  const near = new Batch(), far = new Batch();
  const win: Windows = { dark: [], lit: [] };
  const CY = -1.5; // canal water level

  // ---------------------------------------------------------------- the square: wet cobbles, puddles
  const sq = scaleUV(new THREE.PlaneGeometry(A * 2 + 1.2, 140), A * 2 + 1.2, 140); sq.rotateX(-Math.PI / 2);
  near.add(cobble, sq, null);
  for (const s of [-1, 1]) { const q = scaleUV(new THREE.PlaneGeometry(60, 160), 60, 160); q.rotateX(-Math.PI / 2); far.add(cobble, q, mat4(s * 61, 0, 0)); }
  const R = rng(9);
  for (let i = 0; i < (rich ? 22 : 10); i++) { const r = 0.9 + R() * 2.2; near.add(puddle, new THREE.PlaneGeometry(r, r * (0.5 + R() * 0.5)).rotateX(-Math.PI / 2), mat4((R() * 2 - 1) * (A - 1), 0.006, (R() * 2 - 1) * (A - 1), R() * 6)); }

  // ---------------------------------------------------------------- the canals east and west, with stone walls
  water(ctx, { y: CY, size: 400, color: '#0e1620', roughness: 0.06, amp: 0.06, tile: 5, speed: 0.6 });
  for (const s of [-1, 1]) {
    near.box(stone, 0.8, 2.2, 160, s * (A + 0.9), -1.1, 0, 0, false);
    far.box(stone, 0.8, 2.2, 160, s * 31.4, -1.1, 0);
  }
  // the boundary: a stone parapet with an iron railing (the camera treats it as solid to 2.7 m)
  const W = A + 0.35, bars: THREE.Matrix4[] = [];
  for (const s of [-1, 1]) {
    near.box(stone, 0.5, 0.85, 2 * W + 0.5, s * W, 0.425, 0, 0, true); near.box(stone, 2 * W + 0.5, 0.85, 0.5, 0, 0.425, s * W, 0, true);
    near.box(iron, 0.06, 0.06, 2 * W, s * W, 1.55, 0); near.box(iron, 2 * W, 0.06, 0.06, 0, 1.55, s * W);
    for (let u = -W; u <= W; u += 0.22) { bars.push(mat4(s * W, 1.2, u), mat4(u, 1.2, s * W)); }
  }
  instanced(ctx.root, cylGeo(0.014, 0.014, 0.7, 5), iron, bars);
  // lamp posts on the parapet, each with a real warm light
  const posts: [number, number][] = [[-W, -9], [W, 9], [-9, -W], [9, W], [-W, 9], [W, -9]];
  const lights: { l: THREE.PointLight; ph: number }[] = [];
  posts.forEach(([x, z], i) => {
    near.add(iron, cylGeo(0.07, 0.11, 3.4, 8), mat4(x, 2.55, z)); near.add(iron, cylGeo(0.26, 0.18, 0.12, 8), mat4(x, 4.3, z));
    near.add(lampGlow, cylGeo(0.18, 0.13, 0.42, 8), mat4(x, 4.05, z));
    if (i < 4) { const l = new THREE.PointLight('#ffb36b', 22, 0, 2); l.position.set(x * 0.95, 3.8, z * 0.95); ctx.add(l); lights.push({ l, ph: i * 2.1 }); }
  });

  // ---------------------------------------------------------------- the sim's geometry, dressed (exact boxes)
  const produce = [plain('#b8432c', 0.6), plain('#d98a2b', 0.6), plain('#7b2a3a', 0.6)];
  for (const b of sim.boxes) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, bot = b.bottom ?? 0, h = b.top - bot, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (b.name?.includes('crate')) {
      // stacked market crates, fruit on top
      const n = Math.max(2, Math.round(h / 0.42));
      for (let k = 0; k < n; k++) near.box(planks, w - (k % 2) * 0.04, h / n - 0.02, d - (k % 2) * 0.04, cx, (k + 0.5) * (h / n), cz, 0, true);
      near.box(produce[b.name.includes('high') ? 1 : 0], w - 0.12, 0.04, d - 0.12, cx, b.top - 0.03, cz);
    } else if (b.name === 'run wall') {
      near.box(brick, w, h - 0.2, d, cx, (h - 0.2) / 2, cz, 0, true);
      near.box(stone, w + 0.12, 0.2, d + 0.12, cx, b.top - 0.1, cz, 0, true);
      const s = signMesh('LANTERN MARKET', 6, 1.0, { bg: '#2a1c18', fg: '#f0c98a', border: '#a8432f' }); s.position.set(b.x0 - 0.012, 2.5, cz); s.rotation.y = -Math.PI / 2; ctx.add(s);
      for (const z of [b.z0 + 1, b.z1 - 1]) near.add(lampGlow, cylGeo(0.16, 0.12, 0.36, 8), mat4(b.x0 - 0.35, 2.9, z));
    } else if (b.name === 'slide bar') {
      near.box(planksDark, w, h, d, cx, bot + h / 2, cz, 0, true);
      for (const x of [b.x0, b.x1]) near.box(planksDark, 0.2, bot, 0.2, x, bot / 2, cz, 0, true);
    } else if (b.name === 'step') {
      near.box(stone, w, h, d, cx, h / 2, cz, 0, true);
    } else near.box(stone, w, h, d, cx, bot + h / 2, cz, 0, true);
  }

  // ---------------------------------------------------------------- canal houses: north and south of the square, and across both canals
  const RH = rng(17);
  // the two rows round the square wear Poly Haven's modular apartment facade (artist-made, CC0) on the web preset
  const kitWalls: FacadeWall[] = [];
  const row = (fixed: number, axisX: boolean, face: number, from: number, to: number, base: number) => {
    let u = from;
    while (u < to) {
      const w = 5 + RH() * 3, h = 10 + RH() * 7, d = 9;
      const x = axisX ? u + w / 2 : fixed, z = axisX ? fixed : u + w / 2;
      const ry = axisX ? 0 : Math.PI / 2;
      const wall = RH() < 0.25 ? brick : plasters[Math.floor(RH() * plasters.length)];
      const roofH = 3 + RH() * 2, seed = base + Math.round(u * 3);
      building(far, win, { x, z, w, d, h, ry, wall, roof, roofKind: 'gable', roofH, faces: rich ? [] : [face], storeys: Math.floor(h / 3.2), bay: 1.7, lit: 0.5, winW: 0.9, winH: 1.5, seed });
      if (rich) kitWalls.push(...faceWalls({ x, z, w, d, ry }, [face], Math.max(3, Math.round(h / 3.2)), h, { lit: 0.5, seed }));
      // a lit shopfront and an awning on the ground floor
      const fz = axisX ? fixed + (face === 0 ? d / 2 + 0.02 : -d / 2 - 0.02) : z;
      if (axisX) { near.add(shopGlow, new THREE.PlaneGeometry(w * 0.7, 2.0), mat4(x, 1.3, fz, face === 0 ? 0 : Math.PI)); near.add(cloths[Math.floor(RH() * cloths.length)], new THREE.PlaneGeometry(w * 0.85, 1.4), mat4(x, 2.75, fz + (face === 0 ? 0.6 : -0.6), face === 0 ? 0 : Math.PI, face === 0 ? -1.0 : 1.0)); }
      u += w + 0.05;
    }
  };
  row(A + 6.5, true, 1, -A - 14, A + 14, 100);   // south of the square, facing north
  row(-A - 6.5, true, 0, -A - 14, A + 14, 200);  // north of the square, facing south
  if (kitWalls.length) facades(ctx, 'apartments', kitWalls, { win, tint: '#e9dccb' });
  // across the canals: houses facing the water (rotated rows)
  for (const s of [-1, 1]) {
    let u = -70;
    while (u < 70) {
      const w = 5 + RH() * 3, h = 10 + RH() * 8;
      building(far, win, { x: s * 36.5, z: u + w / 2, w, d: 9, h, ry: s > 0 ? Math.PI / 2 : -Math.PI / 2, wall: RH() < 0.3 ? brick : plasters[Math.floor(RH() * plasters.length)], roof, roofH: 3 + RH() * 2, faces: [1], storeys: Math.floor(h / 3.2), bay: 1.7, lit: 0.5, winW: 0.9, winH: 1.5, seed: 300 + Math.round(u * 3) + (s > 0 ? 1000 : 0) });
      u += w + 0.05;
    }
  }
  // far rooftops for the skyline
  for (let i = 0; i < (rich ? 50 : 20); i++) {
    const a = RH() * Math.PI * 2, r = 70 + RH() * 80;
    building(far, win, { x: Math.cos(a) * r, z: Math.sin(a) * r, w: 8 + RH() * 8, d: 8, h: 10 + RH() * 12, ry: a, wall: plasters[i % plasters.length], roof, faces: [0, 1], lit: 0.4, bay: 2.5, seed: 500 + i });
  }

  // ---------------------------------------------------------------- Lamp Bridge over the east canal
  const BZ = -6;
  near.add(stone, new THREE.CylinderGeometry(7.5, 7.5, 4.6, 24, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), mat4(25.2, -6.8, BZ, Math.PI / 2), false);
  near.box(stone, 12.2, 0.5, 4.6, 25.2, 0.55, BZ); near.box(stone, 12.2, 0.9, 0.35, 25.2, 1.2, BZ - 2.15); near.box(stone, 12.2, 0.9, 0.35, 25.2, 1.2, BZ + 2.15);
  for (const x of [20.5, 29.8]) for (const dz of [-2.15, 2.15]) { near.add(iron, cylGeo(0.06, 0.09, 2.6, 8), mat4(x, 2.9, BZ + dz)); near.add(lampGlow, cylGeo(0.17, 0.12, 0.38, 8), mat4(x, 4.3, BZ + dz)); }

  // ---------------------------------------------------------------- floating stalls on the canals (instanced, they bob)
  const boatG = new THREE.CapsuleGeometry(1.1, 4.4, 4, 10); boatG.rotateX(Math.PI / 2); boatG.scale(1, 0.45, 1);
  const awnG = new THREE.ConeGeometry(2.2, 1.0, 4, 1).rotateY(Math.PI / 4).scale(0.9, 1, 1.7);
  const crateG = new THREE.BoxGeometry(1.6, 0.4, 3.4);
  const stalls = Array.from({ length: rich ? 7 : 4 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (24.5 + (i % 3) * 0.8), z: -40 + i * 13 + (i % 2) * 4, ph: i * 1.7 }));
  const hullM = new THREE.InstancedMesh(boatG, planksDark, stalls.length), awnM = new THREE.InstancedMesh(awnG, plain('#ffffff', 0.85, 0, { side: THREE.DoubleSide }), stalls.length), goodsM = new THREE.InstancedMesh(crateG, planks, stalls.length);
  const lampM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6), lampGlow, stalls.length * 2);
  for (const m of [hullM, awnM, goodsM, lampM]) { m.frustumCulled = false; ctx.add(m); }
  const cols = ['#a8432f', '#c98a3a', '#e3d6bd', '#6b4a7a'];
  stalls.forEach((_, i) => awnM.setColorAt(i, new THREE.Color(cols[i % cols.length])));
  const stallLights: THREE.PointLight[] = [];
  for (let i = 0; i < 2; i++) { const l = new THREE.PointLight('#ffb36b', 10, 0, 2); ctx.add(l); stallLights.push(l); }
  const m4 = new THREE.Matrix4();
  ctx.updaters.push((_dt, t) => {
    stalls.forEach((s, i) => {
      const bob = Math.sin(t * 1.1 + s.ph) * 0.06, roll = Math.sin(t * 0.9 + s.ph * 2) * 0.03, y = CY + 0.15 + bob;
      hullM.setMatrixAt(i, m4.copy(mat4(s.x, y, s.z, 0, 0, roll)));
      goodsM.setMatrixAt(i, m4.copy(mat4(s.x, y + 0.55, s.z, 0, 0, roll)));
      awnM.setMatrixAt(i, m4.copy(mat4(s.x, y + 2.9, s.z, 0, 0, roll)));
      lampM.setMatrixAt(i * 2, m4.copy(mat4(s.x + 0.9, y + 2.1, s.z - 1.6))); lampM.setMatrixAt(i * 2 + 1, m4.copy(mat4(s.x - 0.9, y + 2.1, s.z + 1.6)));
      if (i < 2) stallLights[i].position.set(s.x, y + 2.0, s.z);
    });
    hullM.instanceMatrix.needsUpdate = awnM.instanceMatrix.needsUpdate = goodsM.instanceMatrix.needsUpdate = lampM.instanceMatrix.needsUpdate = true;
    for (const f of lights) f.l.intensity = 22 * (0.94 + 0.06 * Math.sin(t * 5.3 + f.ph));
  });
  // stall poles
  for (const s of stalls) for (const dz of [-1.8, 1.8]) near.add(planksDark, cylGeo(0.05, 0.05, 2.6, 6), mat4(s.x, CY + 1.6, s.z + dz));

  // ---------------------------------------------------------------- strings of paper lanterns over the square
  const bulbs: THREE.Matrix4[] = [], bulbCols: THREE.Color[] = [], line: number[] = [];
  const pal = ['#ffb066', '#ff8a52', '#ffd9a0', '#e8604a'].map((c) => new THREE.Color(c));
  const strings: [number, number, number, number][] = [[-A - 4, -14, A + 4, -10], [-A - 4, -4, A + 4, 2], [-A - 4, 8, A + 4, 12], [-10, -A - 4, -6, A + 4], [8, -A - 4, 12, A + 4]];
  for (const [x0, z0, x1, z1] of strings) {
    // (step 6 review) higher: at 7.6 m the camera rose into a lantern ball during juggles (a solid disc over the fight)
    const n = 22, y0 = 10.5, sag = 1.4;
    let px = x0, py = y0, pz = z0;
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k, y = y0 - sag * 4 * k * (1 - k);
      if (i > 0) line.push(px, py, pz, x, y, z);
      if (i > 0 && i < n) { bulbs.push(mat4(x, y - 0.32, z, 0, 0, 0, 1, 1.25, 1)); bulbCols.push(pal[(i * 7 + Math.abs(Math.round(x0))) % pal.length]); }
      px = x; py = y; pz = z;
    }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
  ctx.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#141210' })));
  // (step 6 review) 2.6 bloomed into big orange discs over the fight when the camera rose near a string: 1.45
  const bm = instanced(ctx.root, new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.45, 1.45) }), bulbs);
  if (bm) { bulbCols.forEach((c, i) => bm.setColorAt(i, c)); bm.instanceColor!.needsUpdate = true; }

  ctx.root.updateMatrixWorld(true);
  near.build(ctx.root); far.build(ctx.root);
  drawWindows(ctx, win, '#ffc285', 1.5, windowTex(2, 3, '#2a2420'));

  return {
    level: 'lantern', sun, exposure: 1.35,
    update(dt, focus) { ctx.t += dt; for (const u of ctx.updaters) u(dt, ctx.t, focus); },
  };
}
