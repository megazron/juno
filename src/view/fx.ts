// Effects: thread-burst sparks, debris chunks, puffs, rings, the knitting cocoon. Pooled; nothing allocates per hit.
import { CALM } from '../ui/look.ts';
import * as THREE from 'three';
import { toonGradient } from './character.ts';

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; g: number; drag: number; spin: number; rx: number; ry: number; stretch: number; floor: boolean }
/** (review of the trial clip) a puff of dust, steam or mist was a small opaque ball with a toon ramp: faceted lumps. It is a
 *  soft body now: lit by the scene, thick in the middle and gone at the edge (no outline to see facets on), a lumpy shape
 *  that differs per puff, growing as it thins. aFade (per puff) takes it in and out. */
function puffMat() {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.62, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade; varying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  { float id = float(gl_InstanceID); vec3 d = normalize(position);
    transformed += d * 0.11 * (sin(d.x * 5.0 + id * 1.7) + sin(d.y * 6.0 + id * 2.3) * sin(d.z * 4.0 + id)); vFade = aFade; }`);
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `{
    float f = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    diffuseColor.a *= smoothstep(0.08, 0.85, f) * smoothstep(0.08, 0.85, f) * vFade;
    outgoingLight = outgoingLight * 0.8 + diffuseColor.rgb * 0.05;
  }
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'junopuff';
  return m;
}
class Pool {
  fade: THREE.InstancedBufferAttribute | null = null;
  mesh: THREE.InstancedMesh; ps: (P | null)[]; n = 0; kind: 'spark' | 'chunk' | 'puff';
  m4 = new THREE.Matrix4(); q = new THREE.Quaternion(); v = new THREE.Vector3(); s = new THREE.Vector3(); e = new THREE.Euler();
  constructor(scene: THREE.Scene, kind: 'spark' | 'chunk' | 'puff', max: number) {
    this.kind = kind;
    const geo = kind === 'puff' ? new THREE.IcosahedronGeometry(0.5, 3) : new THREE.BoxGeometry(1, 1, 1);
    const mat = kind === 'spark' ? new THREE.MeshBasicMaterial({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })
      : kind === 'puff' ? puffMat()
      : new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: toonGradient() });
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    if (kind === 'chunk') this.mesh.castShadow = true;
    if (kind === 'puff') { this.fade = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); geo.setAttribute('aFade', this.fade); }
    this.ps = new Array(max).fill(null); scene.add(this.mesh);
  }
  add(p: P, color: THREE.Color) {
    let i = this.ps.findIndex((x) => x === null);
    if (i < 0) { i = this.n % this.ps.length; }
    this.ps[i] = p; this.n++; this.mesh.setColorAt(i, color); this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) {
    let top = 0;
    for (let i = 0; i < this.ps.length; i++) {
      const p = this.ps[i];
      if (!p) { this.m4.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m4); continue; }
      p.life -= dt; if (p.life <= 0) { this.ps[i] = null; this.m4.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m4); continue; }
      p.vy -= p.g * dt; const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor && p.y < 0.04) { p.y = 0.04; p.vy = -p.vy * 0.3; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.6; }
      const u = p.life / p.max;
      if (this.kind === 'spark') {
        const sp = Math.hypot(p.vx, p.vy, p.vz) || 1;
        this.v.set(p.vx / sp, p.vy / sp, p.vz / sp); this.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.v);
        const w = p.size * (0.4 + 0.6 * u); this.s.set(w, w, w + p.stretch * sp * 0.03 * u);
      } else if (this.kind === 'chunk') {
        p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt; this.q.setFromEuler(this.e.set(p.rx, p.ry, 0)); const w = p.size * Math.min(1, u * 4); this.s.set(w, w * 0.7, w * 1.2);
      } else { this.q.identity(); const w = p.size * (0.45 + 0.85 * Math.pow(1 - u, 0.6)); this.s.set(w, w * 0.86, w); this.fade!.setX(i, Math.min(1, (1 - u) * 8) * Math.min(1, u * 1.7)); }
      this.m4.compose(this.v.set(p.x, p.y, p.z), this.q, this.s); this.mesh.setMatrixAt(i, this.m4); top = i + 1;
    }
    this.mesh.count = Math.max(top, 0); this.mesh.instanceMatrix.needsUpdate = true; if (this.fade) this.fade.needsUpdate = true;
  }
}

interface Ring { m: THREE.Mesh; life: number; max: number; r0: number; r1: number; flat: boolean }

export class FX {
  sparks: Pool; chunks: Pool; puffs: Pool;
  rings: Ring[] = [];
  scene: THREE.Scene;
  cocoon: THREE.Mesh; cocoonT = -1; cocoonLen = 0.4; cocoonH = 1.5; cocoonCol = new THREE.Color('#39ff88');
  col = new THREE.Color();
  reduceFlash = false;
  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.sparks = new Pool(scene, 'spark', 600); this.chunks = new Pool(scene, 'chunk', 260); this.puffs = new Pool(scene, 'puff', 220);
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      m.visible = false; scene.add(m); this.rings.push({ m, life: 0, max: 1, r0: 0, r1: 1, flat: true });
    }
    // the knitting cocoon: a helix of cord that winds up the body and unwinds
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 260; i++) { const t = i / 260; const a = t * Math.PI * 2 * 9; const r = 0.5 + 0.25 * Math.sin(t * Math.PI); pts.push(new THREE.Vector3(Math.cos(a) * r, t, Math.sin(a) * r)); }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 520, 0.022, 6, false);
    this.cocoon = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: '#39ff88', toneMapped: false }));
    this.cocoon.visible = false; scene.add(this.cocoon);
  }

  spark(x: number, y: number, z: number, n: number, color: string, speed: number, o: { up?: number; dir?: [number, number, number]; spread?: number; size?: number; life?: number; g?: number; stretch?: number } = {}) {
    this.col.set(color);
    for (let i = 0; i < n; i++) {
      let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1 + (o.up ?? 0.3), dz = Math.random() * 2 - 1;
      if (o.dir) { const s = o.spread ?? 0.6; dx = o.dir[0] + dx * s; dy = o.dir[1] + dy * s; dz = o.dir[2] + dz * s; }
      const l = Math.hypot(dx, dy, dz) || 1, v = speed * (0.4 + Math.random() * 0.8);
      const life = (o.life ?? 0.28) * (0.6 + Math.random() * 0.6);
      this.sparks.add({ x, y, z, vx: dx / l * v, vy: dy / l * v, vz: dz / l * v, life, max: life, size: (o.size ?? 0.035) * (0.7 + Math.random() * 0.6), g: o.g ?? 6, drag: 4, spin: 0, rx: 0, ry: 0, stretch: o.stretch ?? 1, floor: false }, this.col);
    }
  }
  chunk(x: number, y: number, z: number, n: number, color: string, speed: number, size = 0.12, dir?: [number, number]) {
    if (CALM) { n = Math.ceil(n * 0.45); size *= 0.45; } // (quality reset, GPU look: big rubble cubes read as toy blocks) fewer, smaller fragments
    for (let i = 0; i < n; i++) {
      this.col.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
      let vx = Math.cos(a) * v, vz = Math.sin(a) * v; if (dir) { vx = vx * 0.5 + dir[0] * v; vz = vz * 0.5 + dir[1] * v; }
      const life = 1.1 + Math.random() * 0.6;
      this.chunks.add({ x, y, z, vx, vy: speed * (0.5 + Math.random()), vz, life, max: life, size: size * (0.6 + Math.random() * 0.8), g: 18, drag: 0.6, spin: (Math.random() - 0.5) * 20, rx: Math.random() * 6, ry: Math.random() * 6, stretch: 0, floor: true }, this.col);
    }
  }
  puff(x: number, y: number, z: number, n: number, color: string, size: number, speed = 1.2, life = 0.5, up = 0.4) {
    this.col.set(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      const l = life * (0.7 + Math.random() * 0.6);
      this.puffs.add({ x: x + Math.cos(a) * 0.1, y, z: z + Math.sin(a) * 0.1, vx: Math.cos(a) * v, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * v, life: l, max: l, size: size * (0.7 + Math.random() * 0.6), g: -0.5, drag: 3, spin: 0, rx: 0, ry: 0, stretch: 0, floor: false }, this.col);
    }
  }
  ring(x: number, y: number, z: number, r0: number, r1: number, color: string, life = 0.3, flat = true, cam?: THREE.Camera) {
    if (CALM) return; // (quality reset) no drawn shock rings
    const r = this.rings.find((q) => q.life <= 0) || this.rings[0];
    r.life = life; r.max = life; r.r0 = r0; r.r1 = r1; r.flat = flat;
    r.m.position.set(x, y, z); (r.m.material as THREE.MeshBasicMaterial).color.set(color);
    if (flat) r.m.rotation.set(-Math.PI / 2, 0, 0); else if (cam) r.m.quaternion.copy(cam.quaternion);
    r.m.visible = true;
  }
  startCocoon(len: number, h: number, color: string) { this.cocoonT = 0; this.cocoonLen = len; this.cocoonH = h; this.cocoonCol.set(color); (this.cocoon.material as THREE.MeshBasicMaterial).color.copy(this.cocoonCol); }

  update(dt: number, at: THREE.Vector3) {
    this.sparks.update(dt); this.chunks.update(dt); this.puffs.update(dt);
    // (boss fights read as clutter: rings everywhere at once) a ring far from the action fades, and when many are alive at
    // once each is fainter, so the newest and nearest carry the picture
    let live = 0; for (const r of this.rings) if (r.life > 0) live++;
    const crowd = live > 4 ? 4 / live : 1;
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt; const u = 1 - r.life / r.max, e = 1 - (1 - u) * (1 - u);
      const s = r.r0 + (r.r1 - r.r0) * e; r.m.scale.set(s, s, s);
      const far = Math.max(0.3, Math.min(1, 1 - (r.m.position.distanceTo(at) - 7) / 9));
      (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - u) * (this.reduceFlash ? 0.5 : 1) * far * Math.max(0.45, crowd);
      if (r.life <= 0) r.m.visible = false;
    }
    if (this.cocoonT >= 0) {
      this.cocoonT += dt;
      const u = this.cocoonT / this.cocoonLen;
      const g = this.cocoon.geometry as THREE.TubeGeometry; const total = g.index ? g.index.count : 0;
      // wind up over the first 60%, then unwind from the bottom
      const a = Math.min(1, u / 0.6), b = u < 0.6 ? 0 : Math.min(1, (u - 0.6) / 0.4);
      const start = Math.floor(total * b / 6) * 6, end = Math.floor(total * a / 6) * 6;
      g.setDrawRange(start, Math.max(0, end - start));
      this.cocoon.visible = u < 1; this.cocoon.position.copy(at); this.cocoon.scale.set(this.cocoonH * 0.45, this.cocoonH, this.cocoonH * 0.45);
      this.cocoon.rotation.y += dt * 14;
      if (u >= 1) this.cocoonT = -1;
    }
  }
}
