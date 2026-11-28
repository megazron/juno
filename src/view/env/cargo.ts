// (quality reset, docs/LOOK.md section 3) Built ship and harbour pieces in place of plain boxes: steel cargo containers
// with real corrugation, corner castings, door gear and stencilled codes; timber crates of boards and battens; steel
// bulkheads with stiffeners, seams and rivet rows; twin mooring bitts; an enclosed lifeboat on curved davits; mooring
// lines. Every piece is made of geometry the light can rake across, on the CC0 texture sets (Poly Haven, docs/LEGAL.md).
// All sizes are in metres; every builder fills a box footprint so the sim's collision boxes stay exact.
import * as THREE from 'three';
import { boxGeo, cylGeo, latheGeo, mat4, pbr, plain, signTex } from './common.ts';

/** put one geometry with one material at a local transform */
export type Put = (m: THREE.Material, g: THREE.BufferGeometry, x: number, y: number, z: number, ry?: number, rx?: number, rz?: number) => void;

let M: Record<string, THREE.Material> | null = null;
/** the shared materials (made on first use: the textures load once) */
export function cargoMats() {
  if (M) return M;
  const stencil = (t: string, w = 512, h = 128) => {
    const tx = signTex(t, { bg: 'rgba(0,0,0,0)', fg: '#e8e4da', w, h, font: `600 ${Math.round(h * 0.42)}px "DejaVu Sans Mono", monospace` });
    return new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  };
  M = {
    // container paint over the corrugated steel scan (greyed so each box takes its own colour)
    boxRed: pbr('container', { tile: 2.4, color: '#8a4636', roughness: 0.62 }), boxBlue: pbr('container', { tile: 2.4, color: '#3c5068', roughness: 0.6 }),
    boxOchre: pbr('container', { tile: 2.4, color: '#9a7a44', roughness: 0.64 }), boxGrey: pbr('container', { tile: 2.4, color: '#6e7478', roughness: 0.6 }),
    castings: plain('#2a2a28', 0.7, 0.6), gear: plain('#3c3f42', 0.45, 0.8),
    codeA: stencil('MRGU 304512 7'), codeB: stencil('OFHU 118420 3'), codeC: stencil('MRGU 270066 1'), size: stencil('22G1   MAX 30480 KG', 512, 96),
    timber: pbr('planks', { tile: 1.1, color: '#9a8670', roughFixed: 0.78 }), batten: pbr('planks', { tile: 0.9, color: '#6e5c4a', roughFixed: 0.82 }),
    band: plain('#3a3d40', 0.5, 0.7),
    paint: pbr('paint_rust', { tile: 2.2, color: '#a29e96', roughness: 0.72, normalScale: 0.9 }), paintDark: pbr('paint_rust', { tile: 2.2, color: '#6a6862', roughness: 0.7 }),
    rivet: plain('#5e5a52', 0.5, 0.6), pipe: plain('#4a3a2e', 0.55, 0.5),
    bitt: pbr('rust', { tile: 1, color: '#4a4a48' }), rope: plain('#6a6250', 0.95, 0), ropeWet: plain('#4e483c', 0.7, 0),
    boatHull: plain('#b8592c', 0.5, 0.05), boatTop: plain('#c9c4b8', 0.55, 0.05), boatGlass: plain('#1c2226', 0.15, 0.3),
  };
  return M;
}

// ------------------------------------------------------------------ geometry helpers
/** a corrugated wall panel: L along x, H tall, its face towards +z; trapezoid ribs every `pitch` m, `amp` deep */
function corrugated(L: number, H: number, pitch = 0.3, amp = 0.04, vertical = true) {
  const n = Math.max(1, Math.round(L / pitch)), seg = n * 4;
  const g = new THREE.PlaneGeometry(L, H, vertical ? seg : 1, vertical ? 1 : seg);
  const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
  const cols = (vertical ? seg : 1) + 1;
  for (let i = 0; i < p.count; i++) {
    const k = vertical ? i % cols : Math.floor(i / cols);
    p.setZ(i, (k % 4 === 1 || k % 4 === 2) ? amp : 0);
    uv.setXY(i, uv.getX(i) * L, uv.getY(i) * H);
  }
  g.computeVertexNormals(); return g;
}
const tmpV = new THREE.Vector3();

// ------------------------------------------------------------------ the cargo container
/** One container, length L along local x, width W along z, height H; standing on y = 0. */
export function container(put: Put, L: number, W: number, H: number, x: number, z: number, ry: number, seed: number) {
  const m = cargoMats();
  const paint = [m.boxRed, m.boxBlue, m.boxOchre, m.boxGrey][seed % 4], code = [m.codeA, m.codeB, m.codeC][seed % 3];
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (g: THREE.BufferGeometry, mat: THREE.Material, lx: number, ly: number, lz: number, lry = 0) => put(mat, g, x + lx * c + lz * s, ly, z - lx * s + lz * c, ry + lry);
  const F = 0.16, inL = L - 2 * F, inH = H - 2 * F;
  // the two long sides (corrugated, ribs vertical), the blind end (corrugated), the roof (shallow ribs across)
  for (const sd of [-1, 1]) at(corrugated(inL, inH, 0.28, 0.045), paint, 0, H / 2, sd * (W / 2 - 0.05), sd > 0 ? 0 : Math.PI);
  at(corrugated(W - 2 * F, inH, 0.24, 0.04), paint, -L / 2 + 0.05, H / 2, 0, -Math.PI / 2);
  { const g = corrugated(inL, W - 0.1, 0.5, 0.025, true); g.rotateX(-Math.PI / 2); at(g, paint, 0, H - 0.04, 0); }
  // the door end: two flat leaves with four vertical lock rods, cam keepers and handles
  at(boxGeo(0.05, inH, W - 2 * F), paint, L / 2 - 0.06, H / 2, 0);
  at(boxGeo(0.02, inH, 0.012), m.castings, L / 2 - 0.03, H / 2, 0);
  for (const rz of [-0.78, -0.38, 0.38, 0.78]) {
    const rzW = rz * (W / 2 - F) / 1.06;
    at(cylGeo(0.022, 0.022, inH, 6), m.gear, L / 2 - 0.0, H / 2, rzW);
    for (const y of [F + 0.1, H - F - 0.1]) at(boxGeo(0.06, 0.08, 0.07), m.gear, L / 2 + 0.01, y, rzW);
    at(boxGeo(0.05, 0.03, 0.3), m.gear, L / 2 + 0.03, H * 0.48, rzW + 0.13 * Math.sign(rz));
  }
  // the frame: corner posts, top and bottom rails, corner castings (slightly proud, dark)
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) {
    at(boxGeo(F, H - 0.2, F), paint, ex * (L / 2 - F / 2), H / 2, ez * (W / 2 - F / 2));
    for (const y of [0.09, H - 0.09]) at(boxGeo(0.19, 0.18, 0.19), m.castings, ex * (L / 2 - 0.09), y, ez * (W / 2 - 0.09));
  }
  for (const y of [0.09, H - 0.09]) {
    for (const ez of [-1, 1]) at(boxGeo(L - 0.38, 0.15, 0.12), paint, 0, y, ez * (W / 2 - 0.06));
    for (const ex of [-1, 1]) at(boxGeo(0.12, 0.15, W - 0.38), paint, ex * (L / 2 - 0.06), y, 0);
  }
  // stencilled codes: upper right of each side and on the right door leaf
  const plate = new THREE.PlaneGeometry(1.6, 0.4), small = new THREE.PlaneGeometry(1.3, 0.24);
  for (const sd of [-1, 1]) at(plate, code, sd * (L / 2 - 1.3), H - 0.48, sd * (W / 2 + 0.002), sd > 0 ? 0 : Math.PI);
  at(plate, code, L / 2 + 0.03, H - 0.5, -W / 4 + 0.05, Math.PI / 2);
  at(small, m.size, L / 2 + 0.03, H - 0.85, -W / 4 + 0.05, Math.PI / 2);
}

/** Fill a box footprint (w along x, d along z, h tall) with containers side by side (each about 2.44 m wide). */
export function containerBox(put: Put, w: number, d: number, h: number, cx: number, cz: number, seed: number) {
  const along = w >= d, L = along ? w : d, S = along ? d : w, n = Math.max(1, Math.round(S / 2.44)), W = S / n;
  for (let i = 0; i < n; i++) {
    const o = -S / 2 + W * (i + 0.5);
    container(put, L, W - 0.04, h, along ? cx : cx + o, along ? cz + o : cz, along ? 0 : Math.PI / 2, seed + i);
  }
}

// ------------------------------------------------------------------ the timber crate
/** A timber crate: horizontal boards with gaps, corner battens, a diagonal brace on the long faces, two steel bands. */
export function crate(put: Put, w: number, h: number, d: number, cx: number, cz: number, ry = 0) {
  const m = cargoMats(), c = Math.cos(ry), s = Math.sin(ry);
  const at = (g: THREE.BufferGeometry, mat: THREE.Material, lx: number, ly: number, lz: number, lry = 0, lrz = 0) => put(mat, g, cx + lx * c + lz * s, ly, cz - lx * s + lz * c, ry + lry, 0, lrz);
  at(boxGeo(w - 0.08, h - 0.06, d - 0.08), m.batten, 0, h / 2, 0); // the dark inside seen through the gaps
  const rows = Math.max(3, Math.round(h / 0.16)), bh = h / rows;
  for (let r = 0; r < rows; r++) {
    const y = bh * (r + 0.5);
    for (const sd of [-1, 1]) {
      at(boxGeo(w - 0.02, bh - 0.018, 0.025), m.timber, 0, y, sd * (d / 2 - 0.0125));
      at(boxGeo(0.025, bh - 0.018, d - 0.02), m.timber, sd * (w / 2 - 0.0125), y, 0);
    }
  }
  at(boxGeo(w, 0.03, d), m.timber, 0, h - 0.015, 0);
  // battens: corners and edges, then the brace across each long face
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) at(boxGeo(0.09, h, 0.09), m.batten, ex * (w / 2 - 0.02), h / 2, ez * (d / 2 - 0.02));
  for (const sd of [-1, 1]) {
    for (const y of [0.05, h - 0.05]) at(boxGeo(w, 0.09, 0.04), m.batten, 0, y, sd * (d / 2 + 0.01));
    const L = Math.hypot(w - 0.2, h - 0.2), a = Math.atan2(h - 0.2, w - 0.2);
    at(boxGeo(L, 0.09, 0.035), m.batten, 0, h / 2, sd * (d / 2 + 0.012), 0, sd * a);
  }
  for (const fx of [-0.3, 0.3]) {
    at(boxGeo(0.04, h + 0.01, d + 0.06), m.band, fx * w, h / 2, 0);
    at(boxGeo(0.04, 0.012, d + 0.06), m.band, fx * w, h + 0.005, 0);
  }
}

// ------------------------------------------------------------------ the steel bulkhead
/** A ship's bulkhead wall (w along x, d along z, h tall): painted plate, vertical stiffeners both sides, a horizontal
 *  seam with a rivet row, a top angle, and a pipe run with brackets on one face. Rivets go to `rivets`. */
export function bulkhead(put: Put, w: number, h: number, d: number, cx: number, cz: number, rivets: THREE.Matrix4[]) {
  const m = cargoMats(), along = w >= d, L = along ? w : d, T = along ? d : w, ry = along ? 0 : Math.PI / 2;
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (g: THREE.BufferGeometry, mat: THREE.Material, lx: number, ly: number, lz: number, lry = 0) => put(mat, g, cx + lx * c + lz * s, ly, cz - lx * s + lz * c, ry + lry);
  const pos = (lx: number, ly: number, lz: number) => tmpV.set(cx + lx * c + lz * s, ly, cz - lx * s + lz * c);
  at(boxGeo(L, h, T * 0.7), m.paint, 0, h / 2, 0);
  at(boxGeo(L + 0.04, 0.12, T * 0.7 + 0.16), m.paintDark, 0, h - 0.06, 0);
  at(boxGeo(L + 0.02, 0.22, T * 0.7 + 0.06), m.paintDark, 0, 0.11, 0); // the scuffed foot
  for (const sd of [-1, 1]) {
    const fz = sd * T * 0.35;
    for (let u = -L / 2 + 0.35; u < L / 2; u += 0.7) at(boxGeo(0.05, h - 0.3, 0.1), m.paint, u, h / 2, fz + sd * 0.05);
    for (const y of [h * 0.36, h * 0.72]) {
      at(boxGeo(L, 0.012, 0.012), m.paintDark, 0, y, fz + sd * 0.006);
      for (let u = -L / 2 + 0.12; u < L / 2; u += 0.14) { const p = pos(u, y + 0.04, fz + sd * 0.004); rivets.push(mat4(p.x, p.y, p.z)); }
    }
  }
  // the pipe run on the +side face
  const fz = T * 0.35 + 0.16;
  { const g = cylGeo(0.05, 0.05, L, 10); g.rotateZ(Math.PI / 2); at(g, m.pipe, 0, h - 0.45, fz); }
  for (let u = -L / 2 + 0.6; u < L / 2; u += 1.8) at(boxGeo(0.06, 0.2, 0.16), m.paintDark, u, h - 0.45, fz - 0.07);
}

// ------------------------------------------------------------------ mooring gear
/** a pair of mooring bitts on a base plate (cast iron, rust under the paint) */
export function bitts(put: Put, x: number, y: number, z: number, ry = 0) {
  const m = cargoMats(), c = Math.cos(ry), s = Math.sin(ry);
  const post = latheGeo([[0, 0], [0.2, 0], [0.2, 0.06], [0.16, 0.1], [0.15, 0.5], [0.2, 0.56], [0.22, 0.62], [0.2, 0.66], [0, 0.67]], 18);
  put(m.bitt, boxGeo(1.25, 0.05, 0.5), x, y + 0.025, z, ry);
  for (const o of [-0.38, 0.38]) put(m.bitt, post, x + o * c, y + 0.05, z - o * s, ry);
}
/** a single quay bollard (mushroom head) */
export function bollard(put: Put, x: number, y: number, z: number) {
  const m = cargoMats();
  put(m.bitt, latheGeo([[0, 0], [0.32, 0], [0.32, 0.05], [0.24, 0.1], [0.22, 0.48], [0.3, 0.6], [0.32, 0.68], [0.26, 0.74], [0, 0.76]], 20), x, y, z);
}
/** a mooring line hanging between two points (a sagging rope, wet), a few turns round the bitt at the start */
export function mooringLine(put: Put, a: THREE.Vector3, b: THREE.Vector3, sag = 0.8, r = 0.035) {
  const m = cargoMats(), pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -4 * sag * t * (1 - t), 0))); }
  put(m.ropeWet, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 6, false), 0, 0, 0);
  for (let k = 0; k < 3; k++) { const g = new THREE.TorusGeometry(0.2, r, 6, 16); g.rotateX(Math.PI / 2); put(m.rope, g, a.x, a.y - 0.1 - k * 0.06, a.z); }
}

// ------------------------------------------------------------------ the lifeboat
/** An enclosed lifeboat (length L along local z) hanging from two curved davits; the boat's keel at height y. */
export function lifeboat(put: Put, L: number, x: number, y: number, z: number, side: number, davits = true) {
  const m = cargoMats(), B = L * 0.32;
  // the hull: a box of many sections pulled in to a rounded bilge and fine ends
  const hull = new THREE.BoxGeometry(B, 1.0, L, 6, 4, 16), p = hull.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getZ(i) / (L / 2), v = (p.getY(i) + 0.5); // u -1..1 along, v 0 (keel) .. 1 (gunwale)
    const end = Math.pow(Math.abs(u), 2.4), bilge = 0.35 + 0.65 * Math.sqrt(v);
    p.setX(i, p.getX(i) * (1 - 0.85 * end) * bilge);
    p.setY(i, p.getY(i) + 0.18 * u * u); // sheer: the ends rise
  }
  hull.computeVertexNormals();
  put(m.boatHull, hull, x, y + 0.5, z);
  // the canopy: a long rounded roof with a window band and a hatch
  const cap = new THREE.CapsuleGeometry(B * 0.42, L * 0.62, 4, 12); cap.rotateX(Math.PI / 2); cap.scale(1, 0.62, 1);
  put(m.boatTop, cap, x, y + 1.08, z);
  put(m.boatGlass, boxGeo(B * 0.86, 0.14, L * 0.46), x, y + 1.18, z);
  put(m.boatTop, boxGeo(B * 0.5, 0.18, 0.8), x, y + 1.42, z + L * 0.1);
  put(m.boatHull, boxGeo(B * 1.02, 0.06, L * 0.86), x, y + 0.98, z); // the rubbing strake
  if (!davits) return;
  // two davits: a curved arm from the deck out over the boat, the falls (wire) down to the hooks
  for (const dz of [-L * 0.36, L * 0.36]) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x - side * 1.2, y - 1.6, z + dz), new THREE.Vector3(x - side * 1.3, y + 2.6, z + dz), new THREE.Vector3(x, y + 2.4, z + dz));
    put(m.gear, new THREE.TubeGeometry(curve, 16, 0.09, 8, false), 0, 0, 0);
    put(m.gear, cylGeo(0.012, 0.012, 1.0, 4), x, y + 1.9, z + dz);
  }
}

/** Put into a THREE.Group (the story view's stage pieces) */
export function groupPut(g: THREE.Group, cast = true): Put {
  return (mat, geo, x, y, z, ry = 0, rx = 0, rz = 0) => { const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = cast; me.receiveShadow = true; g.add(me); };
}
/** Put into a Batch-like adder (the level code's merged batches) */
export function batchPut(add: (mat: THREE.Material, g: THREE.BufferGeometry, m: THREE.Matrix4 | null, cast?: boolean) => void, cast = true): Put {
  return (mat, geo, x, y, z, ry = 0, rx = 0, rz = 0) => add(mat, geo, mat4(x, y, z, ry, rx, rz), cast);
}
