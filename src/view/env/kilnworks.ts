// KILNWORKS (the slice district, mission 2 "Twelve Chimneys"): a red-brick pottery works yard at a warm, hazy late
// afternoon. Clay yard with puddles and the old tram rails, bottle kilns with fire in their mouths, sheds and workshops
// with lit windows, the Twelve Chimneys smoking on the skyline. Sky: Poly Haven "industrial_sunset_02_puresky" (CC0).
import { storm } from './storm.ts';
import * as THREE from 'three';
import { ARENA } from '../../sim/sim.ts';
import { Ctx, Batch, boxGeo, cylGeo, latheGeo, mat4, instanced, pbr, plain, glow, sky, rig, smoke, building, drawWindows, signMesh, blobAlpha, rng, scaleUV, windowTex, roofGeo } from './common.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World, PlumeSrc, Windows, BuildingOpts } from './common.ts';
import { prop, facades, faceWalls } from './kit.ts';
import type { Place, FacadeWall } from './kit.ts';

export function kilnworks(ctx: Ctx): World {
  const { sim } = ctx, A = ARENA, rich = ctx.rich;
  if (!ctx.storm) sky(ctx, { level: 'kilnworks', scale: 4.83, intensity: 0.42, envIntensity: 0.85, horizon: [1.919, 0.826, 0.764], tint: [1, 0.97, 0.95], fogNear: 55, fogFar: 320, haze: 0.08, fogK: 0.75 });
  const { sun, rim: rimL, hemi } = rig(ctx, {
    key: { color: '#ffc995', intensity: 2.3, dir: [0.81, 0.52, 0.59] },
    hemi: { sky: '#bccbe0', ground: '#7d5642', intensity: 0.75 },
    rim: { color: '#b9cbff', intensity: 1.5, dir: [-0.7, 0.55, -0.55] },
  });

  // ---------------------------------------------------------------- materials (natural colours; CC0 textures)
  const brick = pbr('brick_red', { tile: 1.25, roughFixed: 0.88 });
  const brickFar = pbr('brick_red', { tile: 1.6, color: '#8a7570', roughFixed: 0.88 });
  const brickStack = pbr('brick_red', { tile: 0.8, color: '#e8d2c8', roughFixed: 0.88 });
  const clay = pbr('clay', { tile: 4.5, color: '#9c857a', normalScale: 0.6, roughFixed: 0.92 });
  const clayFar = pbr('clay', { tile: 6, color: '#8f7062', roughFixed: 0.95 });
  const cobble = pbr('cobble', { tile: 2.2, color: '#b5a79c', roughFixed: 0.8 });
  const concrete = pbr('concrete', { tile: 3, color: '#b0aaa1', roughFixed: 0.9 });
  const roof = pbr('roof_tiles', { tile: 2.4, roughFixed: 0.75 });
  const rust = pbr('rust', { tile: 1.5 });
  const planks = pbr('planks', { tile: 1.4, color: '#c9b19a', roughFixed: 0.8 });
  const iron = plain('#2f2c2a', 0.5, 0.7);
  const saggarMat = plain('#b77d5c', 0.92);
  const puddle = plain('#2e2a26', 0.05, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 1.3, transparent: true, alphaMap: blobAlpha(), depthWrite: false });
  // (review of the 1-2 and 1-3 clips) the kiln mouths and fireboxes were flat orange rectangles at 5x, each a blown-out
  // patch with a wide bloom. Now a firebed: white-hot only in a low band of coals, flames thinning to dark brick red at
  // the arch, soot at the edges; at night the peak is lower still (the eye is adapted to the dark)
  const fire = new THREE.MeshBasicMaterial({ map: fireTex(), color: new THREE.Color('#ffffff').multiplyScalar(ctx.storm ? 1.7 : 2.6) });
  const ember = glow('#ff9a40', ctx.storm ? 1.5 : 2.4);

  const near = new Batch(), far = new Batch();
  const win: Windows = { dark: [], lit: [] };

  // ---------------------------------------------------------------- ground: the clay yard, the cobbled tram strip, puddles
  const yard = scaleUV(new THREE.PlaneGeometry(A * 2, A * 2), A * 2, A * 2); yard.rotateX(-Math.PI / 2);
  near.add(clay, yard, null);
  const outer = scaleUV(new THREE.PlaneGeometry(500, 500), 500, 500); outer.rotateX(-Math.PI / 2);
  far.add(clayFar, outer, mat4(0, -0.02, 0));
  const TX = 4.5; // the tram line runs north-south through the yard, into the big shed
  const strip = scaleUV(new THREE.PlaneGeometry(3.2, 150), 3.2, 150); strip.rotateX(-Math.PI / 2);
  near.add(cobble, strip, mat4(TX, 0.004, -40));
  for (const dx of [-0.72, 0.72]) near.add(rust, boxGeo(0.08, 0.03, 150), mat4(TX + dx, 0.015, -40));
  const R = rng(4);
  for (let i = 0; i < (rich ? 16 : 8); i++) {
    const x = (R() * 2 - 1) * (A - 2), z = (R() * 2 - 1) * (A - 2);
    const r = 0.8 + R() * 1.6; near.add(puddle, new THREE.PlaneGeometry(r, r * (0.6 + R() * 0.5)).rotateX(-Math.PI / 2), mat4(x, 0.006, z, R() * 6));
  }

  // ---------------------------------------------------------------- the yard boundary: a dwarf brick wall with iron railings
  // (the camera treats the boundary as solid up to 2.7 m; the railings let the yard see the works round it)
  const WH = 1.05, WT = 0.6, gate0 = TX - 1.8, gate1 = TX + 1.8, RH = 2.3;
  const W = A + WT / 2;
  const bars: THREE.Matrix4[] = [];
  const wallSeg = (u0: number, u1: number, s: number, alongX: boolean) => {
    const L = u1 - u0, c = (u0 + u1) / 2;
    if (alongX) { near.box(brick, L, WH, WT, c, WH / 2, s, 0, true); near.box(concrete, L, 0.12, WT + 0.12, c, WH + 0.06, s); near.box(iron, L, 0.06, 0.06, c, RH, s); near.box(iron, L, 0.05, 0.05, c, WH + 0.3, s); }
    else { near.box(brick, WT, WH, L, s, WH / 2, c, 0, true); near.box(concrete, WT + 0.12, 0.12, L, s, WH + 0.06, c); near.box(iron, 0.06, 0.06, L, s, RH, c); near.box(iron, 0.05, 0.05, L, s, WH + 0.3, c); }
    for (let u = u0 + 0.08; u < u1; u += 0.16) bars.push(alongX ? mat4(u, (WH + RH) / 2, s) : mat4(s, (WH + RH) / 2, u));
  };
  for (const s of [-1, 1]) {
    wallSeg(-W - WT / 2, gate0, s * W, true); wallSeg(gate1, W + WT / 2, s * W, true);
    wallSeg(-W, W, s * W, false);
    // iron gates where the tram line crosses the boundary
    near.box(iron, gate1 - gate0, 0.1, 0.08, TX, 2.3, s * W); near.box(iron, gate1 - gate0, 0.08, 0.08, TX, 0.25, s * W);
    for (let i = 0; i <= 16; i++) near.box(iron, 0.04, 2.3, 0.04, gate0 + (i / 16) * (gate1 - gate0), 1.2, s * W);
  }
  instanced(ctx.root, cylGeo(0.016, 0.016, RH - WH, 5), iron, bars, false);
  // brick piers every ~6 m and at the gates, capped
  const pier = (x: number, z: number) => { near.box(brick, 0.8, 2.5, 0.8, x, 1.25, z, 0, true); near.box(concrete, 0.95, 0.14, 0.95, x, 2.57, z); };
  for (let u = -A; u <= A + 0.01; u += 6) for (const s of [-1, 1]) { if (Math.abs(u - TX) > 2.4) pier(u, s * W); pier(s * W, u); }
  for (const s of [-1, 1]) for (const gx of [gate0 - 0.45, gate1 + 0.45]) pier(gx, s * W);

  // two fireboxes set into the yard wall (west and east): warm light on the fighters
  const lights: { l: THREE.PointLight; base: number; ph: number }[] = [];
  const firebox = (x: number, z: number, nx: number) => {
    const fx = x, ry = nx > 0 ? -Math.PI / 2 : Math.PI / 2;
    near.box(brick, 0.62, 2.3, 2.6, fx + nx * 0.3, 1.15, z, 0, true); near.box(concrete, 0.72, 0.15, 2.8, fx + nx * 0.3, 2.35, z);
    near.box(iron, 0.06, 0.08, 1.5, fx - nx * 0.02, 1.12, z); near.box(iron, 0.06, 1.0, 0.08, fx - nx * 0.02, 0.6, z - 0.75); near.box(iron, 0.06, 1.0, 0.08, fx - nx * 0.02, 0.6, z + 0.75);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.95), fire); g.position.set(fx - nx * 0.012, 0.6, z); g.rotation.y = ry; ctx.add(g);
    const l = new THREE.PointLight('#ff8a3a', 9, 0, 2); l.position.set(x - nx * 2.4, 2.2, z); ctx.add(l); lights.push({ l, base: 9, ph: Math.random() * 9 });
  };
  firebox(-A, -6, -1); firebox(A, 9, 1);

  // ---------------------------------------------------------------- the sim's geometry, dressed (exact boxes)
  for (const b of sim.boxes) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, bot = b.bottom ?? 0, h = b.top - bot, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (b.name?.includes('crate')) {
      // a pallet of fresh bricks, strapped
      near.box(planks, w, 0.14, d, cx, 0.07, cz, 0, true);
      near.box(brickStack, w - 0.04, h - 0.14, d - 0.04, cx, 0.14 + (h - 0.14) / 2, cz, 0, true);
      for (const f of [-0.25, 0.25]) { near.box(iron, w + 0.01, h - 0.1, 0.03, cx, 0.1 + (h - 0.1) / 2, cz + f * d, 0); near.box(iron, w + 0.01, 0.03, d + 0.01, cx, b.top - 0.005, cz + f * d, 0); }
    } else if (b.name === 'run wall') {
      near.box(brick, w, h - 0.14, d, cx, (h - 0.14) / 2, cz, 0, true);
      near.box(concrete, w + 0.08, 0.14, d + 0.08, cx, b.top - 0.07, cz, 0, true);
      const s = signMesh('KILNWORKS  No. 4 YARD', 6.5, 1.1, { bg: '#e7dccb', fg: '#3a2a22', border: '#7a2f22' });
      s.position.set(b.x0 - 0.012, 2.4, cz); s.rotation.y = -Math.PI / 2; ctx.add(s);
    } else if (b.name === 'slide bar') {
      near.box(rust, w, h, d, cx, bot + h / 2, cz, 0, true);
      for (const x of [b.x0, b.x1]) near.box(iron, 0.2, bot, 0.2, x, bot / 2, cz, 0, true);
    } else if (b.name === 'step') {
      near.box(concrete, w, h, d, cx, h / 2, cz, 0, true);
      near.box(iron, w + 0.02, 0.05, 0.05, cx, h - 0.02, b.z0, 0); near.box(iron, w + 0.02, 0.05, 0.05, cx, h - 0.02, b.z1, 0);
    } else near.box(brick, w, h, d, cx, bot + h / 2, cz, 0, true);
  }

  // ---------------------------------------------------------------- the apron beyond the wall (kept under ~2 m: the camera can rise over the wall)
  const saggar = latheGeo([[0, 0], [0.3, 0], [0.31, 0.02], [0.31, 0.2], [0.34, 0.21], [0.34, 0.24], [0.29, 0.24], [0.29, 0.03], [0, 0.03]], 14);
  const saggarStacks: THREE.Matrix4[] = [], pallets: THREE.Matrix4[] = [], heaps: THREE.Matrix4[] = [];
  const RA = rng(11);
  const apron = (n: number, f: (x: number, z: number, ry: number) => void) => {
    for (let i = 0; i < n; i++) {
      const side = Math.floor(RA() * 4), u = (RA() * 2 - 1) * (A + 3), o = A + 1.6 + RA() * 3.8;
      const x = side === 0 ? u : side === 1 ? u : side === 2 ? o : -o, z = side === 0 ? o : side === 1 ? -o : u;
      if (Math.abs(x - TX) < 3 && Math.abs(z) > A) continue;
      f(x, z, RA() * Math.PI);
    }
  };
  apron(rich ? 34 : 14, (x, z, ry) => { const n = 4 + Math.floor(RA() * 4); for (let k = 0; k < (RA() < 0.5 ? 2 : 1); k++) saggarStacks.push(mat4(x + k * 0.7, 0, z, ry, 0, 0, 1, n / 7, 1)); });
  apron(rich ? 16 : 6, (x, z, ry) => pallets.push(mat4(x, 0, z, ry)));
  apron(rich ? 8 : 3, (x, z, ry) => heaps.push(mat4(x, 0, z, ry, 0, 0, 1.4 + RA(), 0.6 + RA() * 0.4, 1.2 + RA())));
  // a stack is one saggar scaled up in y by its count, with the texture of rings drawn by the lathe profile
  const stackG = mergeGeometries(Array.from({ length: 7 }, (_, k) => saggar.clone().translate(0, k * 0.24, 0)))!;
  instanced(ctx.root, stackG, saggarMat, saggarStacks, true);
  const palletG = boxGeo(1.2, 0.14, 1.0);
  instanced(ctx.root, palletG.clone().translate(0, 0.07, 0), planks, pallets, true);
  instanced(ctx.root, boxGeo(1.1, 0.8, 0.9).translate(0, 0.54, 0), brickStack, pallets, true);
  const heapG = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  instanced(ctx.root, heapG, clay, heaps, false);

  // ---------------------------------------------------------------- buildings round the yard (from 24 m out)
  // north: the big making shed with a sawtooth roof; the tram line runs in through an arched door
  // The near buildings wear Poly Haven's modular factory facade (artist-made, CC0; tools/assets/pack.sh) on the faces
  // the yard sees; the mobile and low presets keep the plain boxes with drawn windows.
  const kitWalls: FacadeWall[] = [];
  const works = (o: BuildingOpts) => {
    if (!rich) { building(near, win, o); return; }
    building(near, win, { ...o, faces: [] });
    kitWalls.push(...faceWalls(o, o.faces ?? [0], Math.max(2, Math.round(o.h / 3.3)), o.h, { lit: o.lit }));
  };
  building(near, win, { x: -6, z: -32, w: 44, d: 12, h: 8, wall: brick, roof: roof, trim: concrete, roofKind: 'saw', roofH: 3, faces: rich ? [] : [0], storeys: 2, bay: 3.2, lit: 0.35, cast: false, seed: 3 });
  if (rich) for (const [x1, x0] of [[16, TX + 2.85], [TX - 2.85, -28]]) kitWalls.push({ m: mat4(x1, 0, -25.7), len: x1 - x0, storeys: 2, storeyH: 4, seed: 3 + x1, lit: 0.35 });
  near.box(iron, 4.2, 4.6, 0.1, TX, 2.3, -25.95); // the shed door (dark opening)
  near.box(brick, 0.7, 5.4, 0.8, TX - 2.45, 2.7, -25.8); near.box(brick, 0.7, 5.4, 0.8, TX + 2.45, 2.7, -25.8); near.box(brick, 5.6, 0.8, 0.8, TX, 5.4, -25.8);
  const shedSign = signMesh('KILNWORKS', 9, 1.4, { bg: '#d8c9b2', fg: '#4a2018', border: '#4a2018' }); shedSign.position.set(-14, 6.9, rich ? -25.6 : -25.93); ctx.add(shedSign);
  // east: a row of two-storey workshops; south: offices and the clay store; west: drying sheds
  works({ x: 31, z: -12, w: 10, d: 14, h: 7, wall: brick, roof, trim: concrete, faces: [3], lit: 0.4, seed: 5 });
  works({ x: 31, z: 4, w: 10, d: 14, h: 6.2, wall: brick, roof, trim: concrete, faces: [3], lit: 0.3, seed: 6 });
  works({ x: 30, z: 20, w: 8, d: 10, h: 9, wall: brick, roof, trim: concrete, faces: [3, 0], lit: 0.4, seed: 8 });
  works({ x: -6, z: 30, w: 26, d: 9, h: 7.5, wall: brick, roof, trim: concrete, faces: [1], lit: 0.5, seed: 9 });
  works({ x: 16, z: 31, w: 12, d: 10, h: 5.5, wall: brick, roof, trim: concrete, faces: [1], lit: 0.2, seed: 10 });
  // daylight level: no lit panes behind the kit's glass (they read as flat yellow blocks on the GPU); the kit's brick
  // is tinted toward the red factory brick of the rest of the works
  if (kitWalls.length) facades(ctx, 'factory', kitWalls, { cast: false, tint: '#d9a08a' });
  // yard clutter on the apron (Poly Haven props, under 2 m so the camera still rises over the wall)
  if (rich) {
    const RP = rng(31), spots = (n: number): Place[] => {
      const out: Place[] = [];
      while (out.length < n) {
        const side = Math.floor(RP() * 4), u = (RP() * 2 - 1) * (A + 2), o = A + 1.4 + RP() * 3.6;
        const x = side < 2 ? u : side === 2 ? o : -o, z = side === 0 ? o : side === 1 ? -o : u;
        if (Math.abs(x - TX) < 3.2 && Math.abs(z) > A) continue;
        out.push({ x, z, ry: RP() * Math.PI * 2 });
      }
      return out;
    };
    prop(ctx, 'Barrel_01', spots(8), { cast: true });
    prop(ctx, 'barrel_03', spots(6), { cast: true });
    prop(ctx, 'wooden_barrels_01', spots(2).map((p) => ({ ...p, ry: Math.round((p.ry ?? 0) / (Math.PI / 2)) * Math.PI / 2 })), { cast: true });
    prop(ctx, 'cement_bag', spots(14).map((p, i) => ({ ...p, y: (i % 3) * 0.17 })), { cast: true });
    prop(ctx, 'wooden_crate_02', spots(6), { cast: true });
    prop(ctx, 'hand_truck', spots(2), { cast: true });
    prop(ctx, 'portable_generator', spots(1), { cast: true });
    prop(ctx, 'propane_tank', spots(4), { cast: true });
    prop(ctx, 'metal_trash_can', spots(2), { cast: true });
    // street lamps at the apron corners, hanging lamps over the workshop doors
    prop(ctx, 'street_lamp_01', [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ x: sx * (A + 5.2), z: sz * (A + 5.2), ry: Math.atan2(-sx, -sz) })), { cast: false });
  }

  // open drying shed (posts + roof) with racks of greenware
  for (const [sx, sz, sw, sd] of [[-30, 14, 10, 18], [-29, -12, 8, 14]] as const) {
    for (let i = -1; i <= 1; i += 2) for (let j = 0; j <= 3; j++) near.box(planks, 0.25, 3.6, 0.25, sx + i * sw / 2, 1.8, sz - sd / 2 + j * sd / 3);
    near.add(roof, roofGeo(sd, sw, 1.8, 0.4), mat4(sx, 3.6, sz, Math.PI / 2));
    for (let k = 0; k < 3; k++) near.box(planks, 0.6, 0.05, sd - 1, sx + (k - 1) * 2.2, 1.0, sz), near.box(planks, 0.6, 0.05, sd - 1, sx + (k - 1) * 2.2, 1.8, sz);
  }
  // ---------------------------------------------------------------- bottle kilns with fire in their mouths
  const kilnProfile: [number, number][] = [[0, 0], [5.3, 0], [5.4, 0.3], [5.4, 3.2], [5.05, 6], [4.1, 8.8], [2.6, 11.2], [1.7, 12.8], [1.75, 13.5], [1.55, 13.7], [0, 13.7]];
  const kilnG = latheGeo(kilnProfile, 30);
  const plumes: PlumeSrc[] = [];
  const kilns: [number, number][] = [[-31, -30], [27, -36], [-35, 3], [33, 34]];
  kilns.forEach(([kx, kz], i) => {
    near.add(brick, kilnG, mat4(kx, 0, kz), i < 2);
    for (const [y, r] of [[1.6, 5.47], [3.4, 5.42], [5.2, 5.12], [7.0, 4.55]] as const) near.add(rust, cylGeo(r, r, 0.22, 30, true), mat4(kx, y, kz));
    // the mouth faces the yard
    const a = Math.atan2(-kx, -kz), mx = kx + Math.sin(a) * 5.45, mz = kz + Math.cos(a) * 5.45;
    near.box(brick, 2.6, 2.9, 0.7, mx, 1.45, mz, a);
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.9), fire); mouth.position.set(mx + Math.sin(a) * 0.36, 0.95, mz + Math.cos(a) * 0.36); mouth.rotation.y = a; ctx.add(mouth);
    if (i < 2) { const kb = ctx.storm ? 22 : 40, l = new THREE.PointLight('#ff8433', kb, 0, 2); l.position.set(mx + Math.sin(a) * 2.5, 1.4, mz + Math.cos(a) * 2.5); ctx.add(l); lights.push({ l, base: kb, ph: i * 3.1 }); }
    plumes.push({ x: kx, y: 13.9, z: kz, size: 3.2, rise: 1.6, life: 10 });
  });

  // ---------------------------------------------------------------- the Twelve Chimneys on the northern skyline
  for (let i = 0; i < 12; i++) {
    const x = -110 + i * 20 + Math.sin(i * 2.3) * 5, z = -78 - 26 * Math.abs(Math.sin(i * 1.7)) - (i % 3) * 8, h = 30 + ((i * 7) % 5) * 4;
    const rb = 2.6, rt = 1.55;
    far.add(brick, cylGeo(rt, rb, h, 18), mat4(x, h / 2, z));
    far.add(concrete, cylGeo(rt + 0.35, rt + 0.3, 1.0, 18), mat4(x, h - 0.6, z));
    far.add(iron, cylGeo(rt + 0.05, rt + 0.05, 0.5, 18, true), mat4(x, h + 0.1, z));
    near.add(ember, new THREE.CircleGeometry(rt * 0.9, 16).rotateX(-Math.PI / 2), mat4(x, h + 0.36, z));
    far.box(brickFar, 7, 4, 7, x, 2, z);
    if (i % 3 !== 1) plumes.push({ x, y: h + 0.5, z, size: 7 + (i % 3) * 2, rise: 2.4, life: 16 });
  }
  // the town beyond: rows of brick roofs fading into the haze
  const RB = rng(21);
  for (let i = 0; i < (rich ? 70 : 30); i++) {
    const a = RB() * Math.PI * 2, r = 55 + RB() * 95, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z < -70 && Math.abs(x) < 120) continue;
    const w = 8 + RB() * 14, d = 6 + RB() * 8, h = 5 + RB() * 9;
    building(far, win, { x, z, w, d, h, ry: Math.round(a / (Math.PI / 2)) * (Math.PI / 2), wall: brickFar, roof, roofKind: RB() < 0.3 ? 'saw' : 'gable', faces: [0, 1], lit: 0.3, bay: 3, seed: i + 100 });
  }

  ctx.root.updateMatrixWorld(true);
  near.build(ctx.root); far.build(ctx.root);
  drawWindows(ctx, win, '#ffbe7a', 1.5, windowTex(4, 5, '#2b2420'));
  const st = ctx.storm ? storm(ctx, { sun, rim: rimL, hemi, site: ctx.stormSite || 'yard' }) : null;
  smoke(ctx, plumes, { color: '#9a8f88', per: rich ? 24 : 0, opacity: 0.42, wind: [1.6, 0.5] });

  return {
    level: 'kilnworks', sun, exposure: st ? 1.05 : 1.0, storm: st ?? undefined,
    update(dt, focus) {
      ctx.t += dt;
      for (const u of ctx.updaters) u(dt, ctx.t, focus);
      for (const f of lights) f.l.intensity = f.base * (0.85 + 0.1 * Math.sin(ctx.t * 7.3 + f.ph) + 0.06 * Math.sin(ctx.t * 17.1 + f.ph * 2));
    },
  };
}

/** a firebed seen through a kiln mouth: coals at the bottom, flame tongues, a dark arch */
export function fireTex() {
  const W = 128, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = '#120503'; g.fillRect(0, 0, W, H);
  const body = g.createLinearGradient(0, H, 0, 0);
  body.addColorStop(0, '#ffb24a'); body.addColorStop(0.16, '#ff7a1e'); body.addColorStop(0.45, '#b8330c'); body.addColorStop(0.8, '#3a0d05'); body.addColorStop(1, '#120503');
  g.fillStyle = body; g.fillRect(0, 0, W, H);
  let r = 7; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  // flame tongues
  for (let i = 0; i < 22; i++) { const x = rnd() * W, w = 5 + rnd() * 12, h = 30 + rnd() * 70; const t = g.createLinearGradient(0, H, 0, H - h); t.addColorStop(0, 'rgba(255,214,130,0.75)'); t.addColorStop(0.5, 'rgba(255,120,30,0.35)'); t.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = t; g.beginPath(); g.moveTo(x - w, H); g.quadraticCurveTo(x - w * 0.4, H - h * 0.6, x + (rnd() - 0.5) * 10, H - h); g.quadraticCurveTo(x + w * 0.4, H - h * 0.6, x + w, H); g.fill(); }
  // coals: dark lumps with bright cracks along the bottom
  for (let i = 0; i < 60; i++) { const x = rnd() * W, y = H - rnd() * 22, q = 2 + rnd() * 5; g.fillStyle = rnd() < 0.55 ? 'rgba(40,10,4,0.8)' : 'rgba(255,236,190,0.9)'; g.beginPath(); g.ellipse(x, y, q, q * 0.6, 0, 0, 6.3); g.fill(); }
  // soot round the opening
  const v = g.createRadialGradient(W / 2, H * 0.62, W * 0.2, W / 2, H * 0.62, W * 0.72); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.85)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
