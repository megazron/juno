// FERRY DECK (mission 1 "Low Tide"): the car and passenger deck of the ferry Marigold, moored at Old Ferry on a stormy
// evening. Painted steel deck with rust, bulwarks and railings at the play boundary, the superstructure with the
// wheelhouse, funnel and lifeboats ahead; the harbour round it: moving water, the quay with cranes, the Old Ferry
// terraces up the hill and Heron Bridge across the water; gulls and rain. Sky: Poly Haven "kloppenheim_01_puresky" (CC0).
import { CALM } from '../../ui/look.ts';
import * as THREE from 'three';
import { ARENA } from '../../sim/sim.ts';
import { storm } from './storm.ts';
import { Ctx, Batch, boxGeo, cylGeo, mat4, instanced, pbr, plain, glow, sky, rig, building, drawWindows, signMesh, rng, scaleUV, windowTex, water, gulls, rain } from './common.ts';
import type { World, Windows } from './common.ts';
import { prop, facades, faceWalls } from './kit.ts';
import type { FacadeWall } from './kit.ts';
import { bitts, bollard, mooringLine, lifeboat, containerBox, batchPut } from './cargo.ts';

/** a plan outline (x, z points) extruded up from y0 to y1; UVs in metres */
function prism(pts: [number, number][], y0: number, y1: number) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g;
}

export function ferry(ctx: Ctx): World {
  const { sim } = ctx, A = ARENA, rich = ctx.rich;
  // (campaign 1-1) the storm night replaces the daylight sky (storm.ts)
  if (!ctx.storm) sky(ctx, { level: 'ferry', scale: 4.39, intensity: 0.5, envIntensity: 1.0, horizon: [0.858, 0.745, 0.779], tint: [0.88, 0.94, 1.06], fogNear: 60, fogFar: 380, haze: 0.06, fogK: 0.85 });
  const { sun, rim: rimL, hemi } = rig(ctx, {
    key: { color: '#e4e9f2', intensity: 2.1, dir: [0.81, 0.5, 0.58] },
    hemi: { sky: '#a3b1c4', ground: '#4a4f55', intensity: 1.0 },
    rim: { color: '#aac2e2', intensity: 1.3, dir: [-0.7, 0.5, -0.5] },
  });

  // ---------------------------------------------------------------- materials
  // (quality reset, LOOK.md) wet steel: a real floor-plate scan (Poly Haven, CC0) under rain, its roughness map kept and
  // lowered (water fills the pores) so the deck lamps lie on it as long streaks; the superstructure is old painted steel
  // with rust coming through, not clean white boxes
  const deck = CALM ? pbr('deck_steel', { tile: 1.1, color: '#8a9096', normalScale: 1.0, roughness: 0.42, metalness: 1, envMapIntensity: 1.6 }) : pbr('concrete', { tile: 4, color: '#56606a', normalScale: 1.2, roughFixed: 0.72 });
  const white = CALM ? pbr('paint_rust', { tile: 2.2, color: '#c4c0b6', roughness: 0.7, normalScale: 0.9 }) : pbr('paint_white', { tile: 2.5, color: '#cfcbc3', roughFixed: 0.6, noCol: true, normalScale: 0.5 });
  const hull = pbr('hull_blue', { tile: 3, color: '#3c4658' });
  const rust = pbr('rust', { tile: 2 });
  const planks = pbr('planks', { tile: 1.2, color: '#b49c84', roughFixed: 0.8 });
  const concrete = pbr('concrete', { tile: 4, color: '#9c9a96', roughFixed: 0.9 });
  const roof = pbr('roof_tiles', { tile: 2.4, color: '#a58a7c', roughFixed: 0.75 });
  const steel = plain('#4b5157', CALM ? 0.32 : 0.45, 0.75), dark = plain('#202427', 0.6, 0.3);
  const lane = plain(CALM ? '#7d6a36' : '#d1b04a', CALM ? 0.4 : 0.7, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const orange = plain('#d9672a', 0.6), canopy = plain('#e8e4da', 0.8);
  const funnelM = plain('#2b2f33', 0.6, 0.2), funnelBand = plain('#d9a032', 0.55);
  const plasters = ['#e6dccb', '#cfa77d', '#b9c3c8', '#c98f73', '#ddd2a8'].map((c) => pbr('plaster', { tile: 3, color: c, roughFixed: 0.85 }));
  const stone = pbr('stone_wall', { tile: 2.5, color: '#a7a29a', roughFixed: 0.9 });
  const lamp = glow('#ffd9a8', 3), redLamp = glow('#ff4a3a', 3);

  const near = new Batch(), far = new Batch();
  const win: Windows = { dark: [], lit: [] };
  const WY = -3.2; // the water line

  // ---------------------------------------------------------------- the hull and deck (bow at -z, stern at +z)
  const plan: [number, number][] = [[-19.2, 27], [19.2, 27], [19.2, -34], [14, -44], [5, -49], [-5, -49], [-14, -44], [-19.2, -34]];
  near.add(hull, prism(plan, WY - 1.2, -0.02), null, false);
  far.add(white, prism(plan.map(([x, z]) => [x * 1.003, z * 1.003]), -1.2, -0.6), null);
  const deckG = new THREE.ShapeGeometry(new THREE.Shape(plan.map(([x, z]) => new THREE.Vector2(x, -z)))); deckG.rotateX(-Math.PI / 2);
  near.add(deck, deckG, null);
  // painted lane lines and a hatch outline on the car deck
  for (const x of [-12, -6, 6, 12]) for (let z = -16; z < 17; z += 4) near.box(lane, 0.14, 0.004, 2.2, x, 0.002, z + 1);
  near.box(lane, 30, 0.004, 0.14, 0, 0.002, 16.6);

  // ---------------------------------------------------------------- bulwarks and railings at the boundary (camera treats it as solid to 2.7 m)
  const W = A + 0.75;
  const stanch: THREE.Matrix4[] = [];
  for (const s of [-1, 1]) {
    // ship's sides: bulwark plate 1.15 m, a varnished cap rail, stanchions and two pipe rails above to 1.9 m
    near.box(white, 0.3, 1.15, 61, s * W, 0.575, -3.5, 0, true);
    near.box(planks, 0.42, 0.1, 61, s * W, 1.2, -3.5);
    for (const y of [1.55, 1.9]) near.add(steel, cylGeo(0.035, 0.035, 61, 6).rotateX(Math.PI / 2), mat4(s * W, y, -3.5));
    for (let z = -33; z <= 26; z += 1.5) stanch.push(mat4(s * W, 1.55, z));
    // the transverse railings fore and aft of the car deck
    const zb = s * (A + 0.3);
    for (const y of [0.5, 1.0, 1.45]) near.add(steel, cylGeo(0.03, 0.03, 2 * A - 1, 6).rotateZ(Math.PI / 2), mat4(0, y, zb));
    near.box(white, 2 * A - 1, 0.35, 0.12, 0, 0.175, zb);
    for (let x = -A + 0.5; x <= A - 0.5; x += 1.8) stanch.push(mat4(x, 0.75, zb, 0, 0, 0, 1, 1.5 / 0.7, 1));
  }
  instanced(ctx.root, cylGeo(0.035, 0.035, 0.7, 6), steel, stanch, true);
  // life rings on the bulwarks, bollards and a windlass on the fore and aft decks
  const rings: THREE.Matrix4[] = [];
  for (const s of [-1, 1]) for (let z = -14; z <= 14; z += 9.5) rings.push(mat4(s * (W - 0.2), 0.75, z, Math.PI / 2));
  for (const x of [-10, 10]) rings.push(mat4(x, 0.75, A + 0.2), mat4(x, 0.75, -A - 0.2));
  const nearPut = batchPut((m, g, mm, c) => near.add(m, g, mm, c), true), farPut = batchPut((m, g, mm) => far.add(m, g, mm, false), false);
  if (CALM) {
    // (quality reset) real lifebuoys (Poly Haven, CC0) in fewer places, and cast twin bitts with lines to the quay: the
    // flat orange tori read as markers on the deck from the game camera
    prop(ctx, 'lifebuoy', [...[-1, 1].flatMap((s) => [-12, 8].map((z) => ({ x: s * (W - 0.19), y: 0.62, z, ry: -s * Math.PI / 2 }))), { x: -10, y: 0.6, z: A + 0.12 }], { cast: true });
    for (const s of [-1, 1]) for (const z of [-22, 21, 25]) bitts(nearPut, s * 16.85, 0, z, Math.PI / 2);
  } else {
  instanced(ctx.root, new THREE.TorusGeometry(0.34, 0.08, 8, 20), orange, rings, false);
  const bol: THREE.Matrix4[] = [];
  for (const s of [-1, 1]) for (const z of [-22, 21, 25]) { bol.push(mat4(s * 16.5, 0.3, z), mat4(s * 16.5 + 0.7 * s, 0.3, z)); }
  instanced(ctx.root, cylGeo(0.22, 0.25, 0.6, 12), dark, bol, true);
  }
  for (const s of [-1, 1]) near.add(dark, cylGeo(0.6, 0.6, 0.9, 14).rotateZ(Math.PI / 2), mat4(s * 6, 0.6, -21.5), false);
  near.box(dark, 10, 0.5, 1.2, 0, 0.25, -21.5);

  // ---------------------------------------------------------------- the sim's geometry, dressed (exact boxes)
  const porthole = plain('#26313a', 0.1, 0.3, { envMapIntensity: 1.6 });
  for (const b of sim.boxes) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, bot = b.bottom ?? 0, h = b.top - bot, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (b.name?.includes('crate')) {
      // timber cargo crates with steel corner trims
      near.box(planks, w, h, d, cx, h / 2, cz, 0, true);
      for (const [ex, ez] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) near.box(steel, 0.08, h + 0.01, 0.08, ex + (ex < cx ? 0.035 : -0.035), h / 2, ez + (ez < cz ? 0.035 : -0.035));
      near.box(steel, w + 0.01, 0.06, d + 0.01, cx, h - 0.03, cz);
    } else if (b.name === 'run wall') {
      // a deckhouse (stair tower) with portholes and the ship's name board
      near.box(white, w, h, d, cx, h / 2, cz, 0, true);
      near.box(steel, w + 0.1, 0.1, d + 0.1, cx, b.top - 0.05, cz);
      for (const z of [cz - 4.5, cz - 1.5, cz + 1.5, cz + 4.5]) for (const sx of [-1, 1]) {
        near.add(porthole, new THREE.CircleGeometry(0.26, 18), mat4(sx < 0 ? b.x0 - 0.01 : b.x1 + 0.01, 2.6, z, sx * Math.PI / 2));
      }
      const s = signMesh('MARIGOLD   OLD FERRY', 5.5, 0.8, { bg: '#1f2e44', fg: '#efe7d6', border: '#d9a032' }); s.position.set(b.x0 - 0.012, 1.45, cz); s.rotation.y = -Math.PI / 2; ctx.add(s);
    } else if (b.name === 'slide bar') {
      near.add(rust, cylGeo(h / 2, h / 2, w, 14).rotateZ(Math.PI / 2), mat4(cx, bot + h / 2, cz), true);
      for (const x of [b.x0, b.x1]) near.box(steel, 0.2, bot, 0.2, x, bot / 2, cz, 0, true);
    } else if (b.name === 'step') {
      near.box(deck, w, h, d, cx, h / 2, cz, 0, true);
      near.box(lane, w + 0.02, 0.06, 0.06, cx, h - 0.02, b.z0); near.box(lane, w + 0.02, 0.06, 0.06, cx, h - 0.02, b.z1);
    } else near.box(white, w, h, d, cx, bot + h / 2, cz, 0, true);
  }

  // ---------------------------------------------------------------- the superstructure ahead (from z = -24)
  const w0 = { d: win.dark.length, l: win.lit.length };
  building(near, win, { x: 0, z: -32, w: 30, d: 16, h: 5.6, wall: white, trim: steel, roofKind: 'flat', faces: [0, 2, 3], storeys: 2, bay: 1.9, lit: 0.55, winW: 1.2, winH: 1.0, seed: 41 });
  building(near, win, { x: 0, z: -34, w: 20, d: 10, h: 8.4, wall: white, trim: steel, roofKind: 'flat', faces: [0], storeys: 3, bay: 2.2, lit: 0.6, winW: 1.3, winH: 0.9, seed: 43 });
  // the wheelhouse on top, a mast with lamps, bridge wings
  building(near, win, { x: 0, z: -37, w: 14, d: 5, h: 11, wall: white, trim: steel, roofKind: 'flat', faces: [0, 2, 3], storeys: 1, bay: 1.6, lit: 0.3, winW: 1.3, winH: 1.1, seed: 44 });
  const supWin = [...win.dark.slice(w0.d), ...win.lit.slice(w0.l)];
  near.box(white, 26, 0.3, 3, 0, 9.3, -37.5); near.box(steel, 26, 0.9, 0.06, 0, 9.9, -36.05);
  near.add(steel, cylGeo(0.12, 0.18, 7, 8), mat4(0, 14.5, -38));
  near.box(steel, 3, 0.12, 0.12, 0, 16.5, -38);
  for (const [x, y, m] of [[0, 18.1, lamp], [-1.5, 16.6, lamp], [1.5, 16.6, redLamp]] as const) near.add(m, new THREE.SphereGeometry(0.14, 8, 6), mat4(x, y, -38));
  // the funnel: dark with a marigold band
  near.add(funnelM, cylGeo(1.9, 2.3, 6, 20).scale(1.25, 1, 1), mat4(0, 11.4, -31.5, 0, -0.08), true);
  near.add(funnelBand, cylGeo(1.95, 2.0, 1.1, 20, true).scale(1.25, 1, 1), mat4(0, 12.6, -31.5, 0, -0.08));
  near.add(dark, cylGeo(1.75, 1.75, 0.3, 20).scale(1.25, 1, 1), mat4(0, 14.45, -31.7, 0, -0.08));
  const nameSign = signMesh('MARIGOLD', 10, 1.3, { bg: '#f1ece2', fg: '#1f2e44' }); nameSign.position.set(0, 7.0, -28.97); ctx.add(nameSign);
  // lifeboats on davits along both sides of the superstructure
  const boatG = new THREE.CapsuleGeometry(0.9, 4.2, 4, 10); boatG.rotateX(Math.PI / 2); boatG.scale(1, 0.7, 1);
  const boats: THREE.Matrix4[] = [], tops: THREE.Matrix4[] = [];
  for (const s of [-1, 1]) for (const z of [-28, -35]) {
    boats.push(mat4(s * 16.4, 6.4, z)); tops.push(mat4(s * 16.4, 6.85, z, 0, 0, 0, 0.92, 0.55, 0.92));
    for (const dz of [-2, 2]) { near.box(steel, 0.18, 2.6, 0.18, s * 15.2, 6.4, z + dz); near.box(steel, 1.6, 0.16, 0.16, s * 15.9, 7.7, z + dz); }
  }
  if (CALM) for (const s of [-1, 1]) for (const z of [-28, -35]) lifeboat(nearPut, 6.4, s * 16.4, 5.7, z, s);
  else { instanced(ctx.root, boatG, orange, boats, true); instanced(ctx.root, boatG, canopy, tops, false); }
  // aft deck: a flagstaff with a flag that moves in the wind
  near.add(steel, cylGeo(0.05, 0.07, 6, 6), mat4(0, 3, 26.2));
  const flagG = new THREE.PlaneGeometry(1.8, 1.1, 12, 4); flagG.translate(0.9, 0, 0);
  const flag = new THREE.Mesh(flagG, plain('#d9a032', 0.8, 0, { side: THREE.DoubleSide })); flag.position.set(0, 5.4, 26.2); flag.rotation.y = Math.PI * 0.7; ctx.add(flag);
  const fp = flagG.attributes.position as THREE.BufferAttribute, fx0 = Float32Array.from(fp.array as Float32Array);
  ctx.updaters.push((_dt, t) => {
    for (let i = 0; i < fp.count; i++) { const x = fx0[i * 3]; fp.setZ(i, Math.sin(x * 2.6 - t * 7) * 0.16 * x); fp.setY(i, fx0[i * 3 + 1] - x * 0.06 + Math.sin(x * 3 - t * 9) * 0.03 * x); }
    fp.needsUpdate = true; flagG.computeVertexNormals();
  });

  // deck floodlights on the superstructure: warm light over the car deck
  for (const x of [-9, 9]) {
    const sp = new THREE.SpotLight('#ffd6a6', 90, 0, 0.75, 0.7, 2); sp.position.set(x, 8.8, -24.6); sp.target.position.set(x * 0.4, 0, -4); ctx.add(sp); ctx.add(sp.target);
    near.box(steel, 0.5, 0.35, 0.4, x, 8.9, -24.2); near.add(lamp, new THREE.PlaneGeometry(0.42, 0.26), mat4(x, 8.88, -23.99));
  }

  // ---------------------------------------------------------------- the harbour
  water(ctx, ctx.storm ? { y: WY, size: 700, color: '#0e171d', roughness: 0.06, amp: 1.25, tile: 5, speed: 1.6, swell: 1 } : { y: WY, size: 700, color: '#2a3a44', roughness: 0.1, amp: 0.38, tile: 7, speed: 1.1 });
  // the quay to starboard (+x): a stone wall, bollards, warehouses and two cranes
  const QY = WY + 4.65;
  far.box(stone, 14, 6, 260, 36, QY - 3.15, -20);
  far.box(concrete, 14, 0.3, 260, 36, QY - 0.15, -20);
  const kitWalls: FacadeWall[] = [], terraceWalls: FacadeWall[] = [], KIT = CALM && rich;
  if (CALM) {
    for (let z = -120; z < 100; z += 9) bollard(farPut, 29.8, QY, z);
    // lines from the starboard bitts through the fairleads on the bulwark to the quay bollards
    for (const z of [-22, 21, 25]) {
      const a = new THREE.Vector3(16.85, 0.62, z), f = new THREE.Vector3(W + 0.1, 1.22, z + 0.4), q = new THREE.Vector3(29.8, QY + 0.62, Math.round((z + 120) / 9) * 9 - 120);
      mooringLine(nearPut, a, f, 0.05); mooringLine(nearPut, f, q, 0.9, 0.04);
    }
    // tyre fenders on the quay face, cargo stacked on the quay (corrugated containers, one to three high)
    prop(ctx, 'old_tyre', Array.from({ length: 30 }, (_, i) => ({ x: 28.92, y: QY - 1.4, z: -118 + i * 7.3, ry: Math.PI / 2 })), {});
    const RC = rng(21);
    for (let z = -104; z < 70; z += 14 + Math.floor(RC() * 10)) {
      const rows = 1 + Math.floor(RC() * 2);
      for (let r = 0; r < rows; r++) { const hgt = 1 + Math.floor(RC() * 3);
        for (let k = 0; k < hgt; k++) containerBox((m, g, x, y, zz, ry, rx, rz) => farPut(m, g, x, y + k * 2.6 + QY, zz, ry, rx, rz), 2.44, 6.06, 2.59, 34.5 + r * 2.6, z, Math.floor(RC() * 97)); }
    }
  } else for (let z = -120; z < 100; z += 9) far.add(dark, cylGeo(0.3, 0.35, 0.7, 10), mat4(29.6, QY + 0.35, z));
  for (let i = 0; i < (rich ? 7 : 4); i++) {
    const o = { x: 54, z: -110 + i * 32, w: 18, d: 26, h: 9 + (i % 3) * 2, wall: i % 2 ? stone : plasters[2], roof, faces: [3], storeys: 2, lit: 0.3, bay: 4, seed: 70 + i };
    // (quality reset) the warehouses wear Poly Haven's modular factory facade (CC0) on the face the ferry sees
    if (KIT) { building(far, win, { ...o, faces: [] }); kitWalls.push(...faceWalls(o, [3], 3, o.h, { lit: 0.3, seed: 70 + i })); } else building(far, win, o);
  }
  // cranes: four legs, a cab, a long jib over the water
  const crane = (z: number, yaw: number) => {
    for (const dx of [-3, 3]) for (const dz of [-3, 3]) far.box(rust, 0.6, 18, 0.6, 38 + dx, QY + 9, z + dz);
    far.box(rust, 7.5, 1, 7.5, 38, QY + 18.5, z); far.box(white, 4, 3.5, 4, 38, QY + 21, z);
    far.add(rust, boxGeo(30, 1.1, 1.4), mat4(38 - Math.cos(yaw) * 12, QY + 23, z + Math.sin(yaw) * 12, yaw));
    far.add(steel, cylGeo(0.05, 0.05, 14, 4), mat4(38 - Math.cos(yaw) * 22, QY + 16, z + Math.sin(yaw) * 22));
  };
  crane(-70, 0.15); crane(-20, -0.25);
  // artist-made harbour pieces (Poly Haven, CC0): an old three-master moored at the quay, buoys in the channel,
  // cargo on the quay edge
  prop(ctx, 'dutch_ship_medium', [{ x: 25.2, y: WY - 0.6, z: -52, ry: Math.PI }], { cast: false });
  prop(ctx, 'ocean_buoy', [[13, -48], [20, -92], [8, -130], [-14, -70]].map(([x, z], i) => ({ x, y: WY - 0.5, z, ry: i * 1.3 })), {});
  if (rich) {
    const RQ = rng(9);
    prop(ctx, 'wooden_crate_02', Array.from({ length: 10 }, () => ({ x: 31 + RQ() * 4, y: QY, z: -100 + RQ() * 160, ry: RQ() * 0.4 })), { cast: true });
    prop(ctx, 'Barrel_01', Array.from({ length: 12 }, () => ({ x: 31 + RQ() * 4, y: QY, z: -100 + RQ() * 160, ry: RQ() * 6 })), { cast: true });
    prop(ctx, 'street_lamp_01', Array.from({ length: 8 }, (_, i) => ({ x: 30.4, y: QY, z: -110 + i * 27, ry: -Math.PI / 2 })), {});
  }
  // Old Ferry: terraces of houses climbing the hill to port (-x), lit windows at dusk
  const RT = rng(5);
  const hill = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  far.add(pbr('wet_sand', { tile: 6, color: '#6e6a5e' }), scaleUV(hill, 40, 40), mat4(-185, WY - 2, -40, 0, 0, 0, 100, 52, 190));
  for (let row = 0; row < (rich ? 6 : 4); row++) {
    const x = -96 - row * 13, y = WY + 1 + row * 7.5;
    for (let i = 0; i < 14; i++) {
      const z = -150 + i * 19 + (row % 2) * 8 + RT() * 3; if (RT() < 0.12) continue;
      const h = 7 + RT() * 5;
      far.box(stone, 12, y + 1.6 - WY, 18, x - 1, (y + 1.6 + WY) / 2, z); // the terrace wall under each house
      const o = { x, y: y + 1.6, z, w: 9, d: 15 + RT() * 3, h, wall: plasters[Math.floor(RT() * plasters.length)], roof, faces: [2], storeys: 2, bay: 3.2, lit: 0.45, seed: row * 50 + i };
      // (quality reset) the near rows of houses wear the modular apartment facade (CC0); the far rows stay massing
      if (KIT && row < 3) { building(far, win, { ...o, faces: [] }); terraceWalls.push(...faceWalls(o, [2], 3, Math.max(h, 8), { lit: 0.4, seed: row * 50 + i })); } else building(far, win, o);
    }
  }
  // the sea wall at the foot of Old Ferry
  far.box(stone, 6, 5, 320, -90, WY + 1.2, -30);
  // Heron Bridge across the harbour mouth, far ahead: a long deck on stone piers with arches, lamps along it
  const BZ = -230;
  far.box(stone, 420, 2.2, 9, -20, 16, BZ);
  for (let x = -220; x <= 180; x += 28) { far.box(stone, 5, 24, 10, x, 4, BZ); far.add(stone, new THREE.TorusGeometry(11.5, 1.2, 6, 14, Math.PI), mat4(x + 14, 2.5, BZ, 0, 0, 0, 1, 1.1, 4)); }
  const bl: THREE.Matrix4[] = [];
  for (let x = -220; x <= 180; x += 14) bl.push(mat4(x, 18.2, BZ - 4.3), mat4(x, 18.2, BZ + 4.3));
  instanced(ctx.root, new THREE.SphereGeometry(0.45, 8, 6), lamp, bl, false);
  // a breakwater astern with a harbour light
  far.box(stone, 120, 3, 8, -40, WY + 0.5, 120);
  far.add(white, cylGeo(1.4, 1.8, 10, 12), mat4(18, WY + 6, 120)); far.add(redLamp, new THREE.SphereGeometry(0.8, 10, 8), mat4(18, WY + 11.6, 120));

  if (CALM) {
    // window frames standing proud of the superstructure (the painted panes alone read as stickers on a box), rails along
    // the edges of the upper decks, floodlights (Poly Haven, CC0) in place of the plain lamp boxes
    const fr = new THREE.Shape(); fr.moveTo(-0.62, -0.6); fr.lineTo(0.62, -0.6); fr.lineTo(0.62, 0.6); fr.lineTo(-0.62, 0.6);
    const hole = new THREE.Path(); hole.moveTo(-0.5, -0.5); hole.lineTo(-0.5, 0.5); hole.lineTo(0.5, 0.5); hole.lineTo(0.5, -0.5); fr.holes.push(hole);
    const frG = new THREE.ExtrudeGeometry(fr, { depth: 0.07, bevelEnabled: false }); frG.translate(0, 0, -0.01);
    instanced(ctx.root, frG, steel, supWin, false);
    const st2: THREE.Matrix4[] = [];
    for (const [y, z, hw] of [[5.6, -24.1, 15], [8.4, -29.1, 10]] as const) {
      for (const ry of [1.0, 0.55]) near.add(steel, cylGeo(0.03, 0.03, 2 * hw, 6).rotateZ(Math.PI / 2), mat4(0, y + ry, z));
      for (let x = -hw; x <= hw; x += 1.5) st2.push(mat4(x, y + 0.5, z));
    }
    instanced(ctx.root, cylGeo(0.03, 0.03, 1.0, 6), steel, st2, true);
    prop(ctx, 'security_light', [-9, 9].map((x) => ({ x, y: 8.95, z: -24.05, ry: Math.PI })), {});
  }
  if (kitWalls.length) facades(ctx, 'factory', kitWalls, { cast: false, tint: '#9aa2a8', win });
  if (terraceWalls.length) facades(ctx, 'apartments', terraceWalls, { cast: false, tint: '#c9bfb2', win });
  ctx.root.updateMatrixWorld(true);
  near.build(ctx.root); far.build(ctx.root);
  drawWindows(ctx, win, '#ffd09a', 1.4, windowTex(2, 2, '#30363c'));
  const st = ctx.storm ? storm(ctx, { sun, rim: rimL, hemi }) : null;
  if (!st) { gulls(ctx, 10, { x: 0, y: 0, z: -10 }, 32, 16); rain(ctx, 1100, '#b9c6d4', [3.0, 1.2]); }
  if (st && CALM) mist(ctx, WY);

  return {
    level: 'ferry', sun, exposure: st ? 1.0 : 1.15, storm: st ?? undefined,
    update(dt, focus) { ctx.t += dt; for (const u of ctx.updaters) u(dt, ctx.t, focus); },
  };
}

/** (quality reset) layers of low mist between the ferry and the shore: each card is a soft band of grey-blue haze, lit a
 *  little by the town, so the harbour steps back in planes instead of one flat fog. They drift slowly. */
function mist(ctx: Ctx, WY: number) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!;
  const img = g.createImageData(256, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) {
    const v = y / 63, band = Math.sin(Math.PI * v) ** 1.6, n = 0.55 + 0.45 * Math.sin(x * 0.07 + Math.sin(x * 0.023) * 3 + y * 0.05) * Math.sin(x * 0.031 + 1.3);
    const i = (y * 256 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(255 * band * n);
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping;
  const cards: [number, number, number, number, number, number][] = [ // x, z, yaw, width, height, opacity
    [44, -30, Math.PI / 2, 260, 10, 0.22], [72, -40, Math.PI / 2, 320, 16, 0.3], [-62, -30, Math.PI / 2, 320, 12, 0.24], [-100, -40, Math.PI / 2, 360, 22, 0.3],
    [0, -120, 0, 300, 14, 0.26], [0, -190, 0, 420, 26, 0.34], [-20, 90, 0, 300, 14, 0.24],
  ];
  const mats: THREE.MeshBasicMaterial[] = [];
  for (const [x, z, yaw, w, h, o] of cards) {
    const m = new THREE.MeshBasicMaterial({ map: tex.clone(), color: '#2a333c', transparent: true, opacity: o, depthWrite: false, fog: true, side: THREE.DoubleSide });
    m.map!.repeat.set(w / 120, 1); mats.push(m);
    const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); me.position.set(x, WY + h * 0.38, z); me.rotation.y = yaw; me.renderOrder = -1; ctx.add(me);
  }
  ctx.updaters.push((dt) => { mats.forEach((m, i) => { m.map!.offset.x += dt * 0.004 * (1 + i * 0.3); }); });
}
