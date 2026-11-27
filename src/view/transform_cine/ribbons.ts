// Glowing threads as camera-facing ribbons, all in one draw: each thread is a polyline the cinematic rebuilds every frame
// (the pull thread, the threads streaming out of the loom, glue strands, sail streamers). Additive, so a colour of black
// is invisible and brightness is the colour's value (over 1 blooms).
import * as THREE from 'three';

export class Ribbons {
  mesh: THREE.Mesh; geo: THREE.BufferGeometry;
  pos: Float32Array; col: Float32Array; n = 0; maxT: number; maxP: number;
  private tA = new THREE.Vector3(); private tB = new THREE.Vector3(); private side = new THREE.Vector3(); private toC = new THREE.Vector3();
  constructor(maxThreads: number, maxPoints: number) {
    this.maxT = maxThreads; this.maxP = maxPoints;
    const nv = maxThreads * maxPoints * 2;
    this.pos = new Float32Array(nv * 3); this.col = new Float32Array(nv * 3);
    const idx: number[] = [];
    for (let t = 0; t < maxThreads; t++) for (let i = 0; i < maxPoints - 1; i++) { const a = (t * maxPoints + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: true }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  begin() { this.n = 0; }
  /** one thread: points (at most maxPoints), width at the middle (m), colour, brightness along it (0..1 -> k(u)) */
  add(pts: THREE.Vector3[], width: number, color: THREE.Color, cam: THREE.Vector3, k: (u: number) => number = () => 1) {
    if (this.n >= this.maxT || pts.length < 2) return;
    const P = this.maxP, m = Math.min(pts.length, P), base = this.n * P * 2;
    for (let i = 0; i < P; i++) {
      const j = Math.min(i, m - 1), p = pts[j];
      this.tA.copy(pts[Math.min(m - 1, j + 1)]).sub(pts[Math.max(0, j - 1)]);
      this.toC.copy(cam).sub(p);
      this.side.crossVectors(this.tA, this.toC); const l = this.side.length(); if (l > 1e-6) this.side.multiplyScalar(1 / l); else this.side.set(0, 1, 0);
      const u = j / Math.max(1, m - 1), w = width * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, u * 0.9 + 0.05)))) * (i < m ? 1 : 0);
      const b = (i < m ? k(u) : 0);
      for (let s = 0; s < 2; s++) {
        const o = (base + i * 2 + s) * 3, sg = s ? -0.5 : 0.5;
        this.pos[o] = p.x + this.side.x * w * sg; this.pos[o + 1] = p.y + this.side.y * w * sg; this.pos[o + 2] = p.z + this.side.z * w * sg;
        this.col[o] = color.r * b; this.col[o + 1] = color.g * b; this.col[o + 2] = color.b * b;
      }
    }
    this.n++;
  }
  end() {
    // threads not used this frame collapse to nothing
    for (let t = this.n; t < this.maxT; t++) { const a = t * this.maxP * 2 * 3, b = (t + 1) * this.maxP * 2 * 3; this.pos.fill(0, a, b); this.col.fill(0, a, b); }
    this.geo.attributes.position.needsUpdate = true; (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.tB.set(0, 0, 0);
  }
}
