// SALTFLATS AND LIGHTHOUSE (concept pass, mission 9 "Signal"): a bright, windy noon on the salt flats. A hard
// salt-crust yard inside a timber windbreak, dunes with marram grass, the white lighthouse and the keeper's cottage,
// beach huts, the wreck of Ennis's raft, wet sand running down to the sea, blowing sand. High sun, pale sky.
// Sky: Poly Haven "kloofendal_48d_partly_cloudy_puresky" (CC0).
import * as THREE from 'three';
import { ARENA } from '../../sim/sim.ts';
import { Ctx, Batch, cylGeo, latheGeo, mat4, instanced, pbr, plain, glow, sky, rig, smoke, building, drawWindows, rng, scaleUV, windowTex, water, signMesh, gulls } from './common.ts';
import type { World, Windows, PlumeSrc } from './common.ts';

export function saltflats(ctx: Ctx): World {
  const { sim } = ctx, A = ARENA, rich = ctx.rich;
  sky(ctx, { level: 'saltflats', scale: 2.95, intensity: 0.85, envIntensity: 1.0, horizon: [0.432, 0.464, 0.562], fogNear: 80, fogFar: 420, haze: 0.04, fogK: 1.0 });
  const { sun } = rig(ctx, {
    key: { color: '#fff2dc', intensity: 3.3, dir: [0.553, 0.743, 0.377] },
    hemi: { sky: '#b7cff0', ground: '#cdb894', intensity: 0.7 },
    rim: { color: '#dce8ff', intensity: 0.9, dir: [-0.6, 0.45, -0.65] },
  });

  // (step 6 review) the salt crust and dunes were near-white glare on the real GPU: darker tints
  const crust = pbr('sand', { tile: 5, color: '#c9c2b4', normalScale: 0.6, roughFixed: 0.95 });
  const sand = pbr('sand', { tile: 6, color: '#c8b38f', roughFixed: 0.95 });
  const wet = pbr('wet_sand', { tile: 7, color: '#a69a86', roughFixed: 0.35 });
  const planks = pbr('planks', { tile: 1.2, color: '#c8b8a2', roughFixed: 0.8 });
  const drift = pbr('planks_dark', { tile: 1.5, color: '#b8ab9c', roughFixed: 0.8 });
  const concrete = pbr('concrete', { tile: 3, color: '#c9c4ba', roughFixed: 0.9 });
  const white = pbr('paint_white', { tile: 5, color: '#e2ded6', roughFixed: 0.6, noCol: true, normalScale: 0.5 });
  const plaster = pbr('plaster', { tile: 3, color: '#efe9dd', roughFixed: 0.85 });
  const roof = pbr('roof_tiles', { tile: 2.2, color: '#7f7a78', roughFixed: 0.75 });
  const rust = pbr('rust', { tile: 1.6 });
  const iron = plain('#2c2d2f', 0.5, 0.6);
  const glass = plain('#3d4a55', 0.08, 0.3, { envMapIntensity: 1.8 });
  const capRed = plain('#8e2f26', 0.5, 0.2), band = plain('#232528', 0.6);
  const grass = plain('#a8a36c', 0.9, 0, { side: THREE.DoubleSide });
  const huts = ['#b9cfd6', '#e0c592', '#d7a08b', '#e8e2d2', '#a9b7a6'].map((c) => pbr('planks', { tile: 1.0, color: c, roughFixed: 0.8 }));

  const near = new Batch(), far = new Batch();
  const win: Windows = { dark: [], lit: [] };

  // ---------------------------------------------------------------- the salt-crust yard and the dunes round it
  const yard = scaleUV(new THREE.PlaneGeometry(A * 2 + 1, A * 2 + 1), A * 2 + 1, A * 2 + 1); yard.rotateX(-Math.PI / 2);
  near.add(crust, yard, mat4(0, 0.003, 0));
  const N = rich ? 140 : 70, S = 420, dunes = new THREE.PlaneGeometry(S, S, N, N); dunes.rotateX(-Math.PI / 2);
  const dp = dunes.attributes.position as THREE.BufferAttribute;
  const hAt = (x: number, z: number) => {
    const r = Math.max(Math.abs(x), Math.abs(z)), k = THREE.MathUtils.smoothstep(r, 24, 55);
    const seaward = THREE.MathUtils.smoothstep(-z, 40, 95); // flattens toward the sea in -z
    const h = 3.2 * Math.sin(x * 0.07 + Math.sin(z * 0.05) * 1.6) * Math.cos(z * 0.06) + 2.2 * Math.sin(x * 0.023 - z * 0.031 + 1.3) + 3;
    return Math.max(0, h) * k * (1 - seaward) - seaward * 0.6;
  };
  for (let i = 0; i < dp.count; i++) dp.setY(i, hAt(dp.getX(i), dp.getZ(i)) - 0.02);
  dunes.computeVertexNormals(); scaleUV(dunes, S, S);
  far.add(sand, dunes, null);
  // wet flats and the sea to the north (-z)
  const flats = scaleUV(new THREE.PlaneGeometry(420, 120), 420, 120); flats.rotateX(-Math.PI / 2);
  far.add(wet, flats, mat4(0, -0.55, -150));
  water(ctx, { y: -0.75, size: 600, color: '#3b5866', roughness: 0.08, amp: 0.18, tile: 8, speed: 0.9, z: -390, w: 900, d: 600 });

  // ---------------------------------------------------------------- the timber windbreak at the boundary (posts, slats, a low kerb)
  const W = A + 0.3, posts: THREE.Matrix4[] = [];
  for (const s of [-1, 1]) {
    near.box(concrete, 2 * W + 0.4, 0.3, 0.4, 0, 0.15, s * W, 0, true); near.box(concrete, 0.4, 0.3, 2 * W + 0.4, s * W, 0.15, 0, 0, true);
    for (const y of [0.55, 0.85, 1.15, 1.45]) { near.box(drift, 2 * W, 0.18, 0.05, 0, y, s * W, 0, true); near.box(drift, 0.05, 0.18, 2 * W, s * W, y, 0, 0, true); }
    for (let u = -W; u <= W + 0.01; u += 2.4) posts.push(mat4(u, 0.9, s * W), mat4(s * W, 0.9, u));
  }
  instanced(ctx.root, cylGeo(0.08, 0.1, 1.8, 7), drift, posts, true);

  // ---------------------------------------------------------------- the sim's geometry, dressed (exact boxes)
  for (const b of sim.boxes) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, bot = b.bottom ?? 0, h = b.top - bot, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (b.name?.includes('crate')) {
      near.box(drift, w, h, d, cx, h / 2, cz, 0, true);
      near.box(rust, w + 0.01, 0.06, d + 0.01, cx, h * 0.3, cz); near.box(rust, w + 0.01, 0.06, d + 0.01, cx, h * 0.8, cz);
    } else if (b.name === 'run wall') {
      near.box(concrete, w, h, d, cx, h / 2, cz, 0, true);
      const s = signMesh('SALTFLATS  KEEP TO THE BOARDS', 6.5, 0.7, { bg: '#f1ede2', fg: '#8e2f26', border: '#232528' }); s.position.set(b.x0 - 0.012, 2.2, cz); s.rotation.y = -Math.PI / 2; ctx.add(s);
    } else if (b.name === 'slide bar') {
      near.add(drift, cylGeo(h / 2, h / 2 * 0.9, w, 12).rotateZ(Math.PI / 2), mat4(cx, bot + h / 2, cz), true);
      for (const x of [b.x0, b.x1]) near.box(drift, 0.2, bot, 0.2, x, bot / 2, cz, 0, true);
    } else if (b.name === 'step') {
      near.box(concrete, w, h, d, cx, h / 2, cz, 0, true);
    } else near.box(concrete, w, h, d, cx, bot + h / 2, cz, 0, true);
  }

  // ---------------------------------------------------------------- the lighthouse and the keeper's cottage (north-west, on the last dune)
  const LX = -40, LZ = -56, LY = hAt(LX, LZ);
  far.box(concrete, 12, 2.5, 12, LX, LY + 0.2, LZ);
  near.add(white, latheGeo([[0, 0], [4.2, 0], [4.0, 4], [3.4, 16], [2.9, 27], [0, 27]], 28), mat4(LX, LY + 1.4, LZ), false);
  near.add(band, cylGeo(3.62, 3.75, 3.2, 28, true), mat4(LX, LY + 1.4 + 11, LZ));
  near.add(band, cylGeo(4.2, 4.2, 0.4, 28), mat4(LX, LY + 1.4 + 27.2, LZ));
  near.add(glass, cylGeo(2.2, 2.2, 3.0, 16), mat4(LX, LY + 1.4 + 28.9, LZ));
  near.add(glow('#fff1c8', 2.2), cylGeo(0.7, 0.7, 1.4, 12), mat4(LX, LY + 1.4 + 28.9, LZ));
  near.add(capRed, new THREE.ConeGeometry(2.6, 2.2, 16), mat4(LX, LY + 1.4 + 31.5, LZ));
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; near.add(iron, cylGeo(0.03, 0.03, 1.1, 4), mat4(LX + Math.cos(a) * 4, LY + 1.4 + 27.95, LZ + Math.sin(a) * 4)); }
  near.add(iron, new THREE.TorusGeometry(4, 0.04, 4, 32).rotateX(Math.PI / 2), mat4(LX, LY + 1.4 + 28.5, LZ));
  building(far, win, { x: LX + 11, y: LY - 0.2, z: LZ + 4, w: 10, d: 7, h: 4.2, wall: plaster, roof, faces: [0, 2], storeys: 1, bay: 2.4, lit: 0, seed: 7 });
  // beach huts on the southern dunes
  for (let i = 0; i < 6; i++) { const x = -22 + i * 7.5, z = 33 + (i % 2) * 2; building(far, win, { x, y: hAt(x, z) - 0.3, z, w: 3.2, d: 3.4, h: 2.6, wall: huts[i % huts.length], roof, roofH: 1.3, faces: [], seed: 60 + i }); }
  // the wreck of Ennis's raft, half buried east of the yard: ribs, a keel and loose planks
  const WX = 29, WZ = 6;
  near.add(drift, cylGeo(0.25, 0.25, 9, 8).rotateX(Math.PI / 2), mat4(WX, 0.1, WZ, 0.35), true);
  for (let i = 0; i < 7; i++) near.add(drift, new THREE.TorusGeometry(1.8 - Math.abs(i - 3) * 0.18, 0.12, 5, 10, Math.PI * (0.55 + (i % 3) * 0.1)), mat4(WX + Math.sin(0.35) * (i - 3) * 1.2, -0.1, WZ + Math.cos(0.35) * (i - 3) * 1.2, 0.35 + Math.PI / 2, 0, 0.3 + (i % 2) * 0.4), true);
  const RW = rng(3);
  for (let i = 0; i < 9; i++) near.box(drift, 0.25, 0.06, 2 + RW() * 1.5, WX + (RW() - 0.5) * 7, 0.05, WZ + (RW() - 0.5) * 7, RW() * 3);
  // a windsock on a mast by the hut row
  near.add(iron, cylGeo(0.05, 0.07, 6, 6), mat4(-30, 3 + hAt(-30, 26), 26));
  const sockG = new THREE.CylinderGeometry(0.35, 0.15, 2.0, 10, 6, true); sockG.rotateZ(Math.PI / 2); sockG.translate(1.0, 0, 0);
  const sock = new THREE.Mesh(sockG, plain('#d8642c', 0.7, 0, { side: THREE.DoubleSide })); sock.position.set(-30, 5.9 + hAt(-30, 26), 26); ctx.add(sock);
  ctx.updaters.push((_dt, t) => { sock.rotation.y = -0.6 + Math.sin(t * 0.7) * 0.15; sock.rotation.z = -0.1 + Math.sin(t * 3.1) * 0.05; });

  // ---------------------------------------------------------------- marram grass on the dunes (instanced tufts)
  const tuft = new THREE.ConeGeometry(0.35, 0.9, 5, 1, true); tuft.translate(0, 0.45, 0);
  const tufts: THREE.Matrix4[] = [], RG = rng(77);
  for (let i = 0; i < (rich ? 520 : 160); i++) {
    const x = (RG() * 2 - 1) * 120, z = -40 + RG() * 160; const r = Math.max(Math.abs(x), Math.abs(z));
    if (r < 21.5 || (Math.abs(x - WX) < 6 && Math.abs(z - WZ) < 6)) continue;
    const s = 0.7 + RG() * 0.9; tufts.push(mat4(x, hAt(x, z) - 0.05, z, RG() * 6, (RG() - 0.5) * 0.3, (RG() - 0.5) * 0.3, s, s * (0.8 + RG() * 0.6), s));
  }
  instanced(ctx.root, tuft, grass, tufts, false);

  // blowing sand: low drifting puffs across the yard and the dunes
  const drifts: PlumeSrc[] = [];
  for (let i = 0; i < 10; i++) drifts.push({ x: -30 + RG() * 50, y: 0.15, z: -25 + RG() * 50, size: 2.2, rise: 0.12, life: 7 });
  smoke(ctx, drifts, { color: '#e6d6b4', per: 16, opacity: 0.16, wind: [5.5, 1.6] });
  gulls(ctx, 7, { x: -10, y: 0, z: -30 }, 40, 14);

  ctx.root.updateMatrixWorld(true);
  near.build(ctx.root); far.build(ctx.root);
  drawWindows(ctx, win, '#ffd9a0', 1.0, windowTex(2, 2, '#e9e4d8'));

  return {
    level: 'saltflats', sun, exposure: 0.9,
    update(dt, focus) { ctx.t += dt; for (const u of ctx.updaters) u(dt, ctx.t, focus); },
  };
}
