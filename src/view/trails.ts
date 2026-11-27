// Motion trails: camera-facing ribbons that follow points on a body (RUSH HOUR's crest, hands, heels, tail).
// Each trail keeps the last N world positions; the ribbon tapers and fades towards its old end. CPU-built, one draw per set.
import * as THREE from 'three';

const N = 18;
export class Trails {
  mesh: THREE.Mesh;
  private pts: THREE.Vector3[][];
  private geo: THREE.BufferGeometry;
  private pos: Float32Array; private col: Float32Array;
  private k = 0; // overall strength 0..1
  head: THREE.Color; tail: THREE.Color; width: number;
  constructor(count: number, head: THREE.Color, tail: THREE.Color, width = 0.07) {
    this.head = head; this.tail = tail; this.width = width;
    this.pts = Array.from({ length: count }, () => []);
    const nv = count * N * 2;
    this.pos = new Float32Array(nv * 3); this.col = new Float32Array(nv * 4);
    const idx: number[] = [];
    for (let t = 0; t < count; t++) for (let i = 0; i < N - 1; i++) { const a = (t * N + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  /** push this frame's emitter positions; strength 0 lets the trails shrink away */
  /** drift: moves the old points each frame (the reveal page runs in place, so the trail streams back as if moving) */
  update(points: THREE.Vector3[], strength: number, cam: THREE.Camera, drift?: THREE.Vector3, weights?: number[]) {
    this.k += (strength - this.k) * 0.35;
    const camPos = cam.position, d = new THREE.Vector3(), toC = new THREE.Vector3(), side = new THREE.Vector3();
    for (let t = 0; t < this.pts.length; t++) {
      const h = this.pts[t];
      if (drift) for (const q of h) q.add(drift);
      if (this.k < 0.02) h.length = 0; else { h.unshift(points[t].clone()); if (h.length > N) h.length = N; }
      for (let i = 0; i < N; i++) {
        const a = (t * N + i) * 2, p = h[Math.min(i, h.length - 1)];
        if (!p) { for (let j = 0; j < 2; j++) { this.pos.set([0, -99, 0], (a + j) * 3); this.col.set([0, 0, 0, 0], (a + j) * 4); } continue; }
        const q = h[Math.min(i + 1, h.length - 1)], r = h[Math.min(Math.max(i - 1, 0), h.length - 1)];
        d.subVectors(r, q); if (d.lengthSq() < 1e-8) d.set(0, 1, 0);
        toC.subVectors(camPos, p); side.crossVectors(d, toC); if (side.lengthSq() < 1e-10) side.set(0, 1, 0); side.normalize();
        const u = i / (N - 1), w = this.width * (1 - u) * this.k;
        this.pos.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w], a * 3);
        this.pos.set([p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], (a + 1) * 3);
        const c = this.head.clone().lerp(this.tail, u), al = (1 - u) * (1 - u) * this.k * (i < h.length ? 1 : 0) * (weights ? weights[t] : 1);
        this.col.set([c.r * al, c.g * al, c.b * al, al], a * 4); this.col.set([c.r * al, c.g * al, c.b * al, al], (a + 1) * 4);
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
    this.mesh.visible = this.k >= 0.02;
  }
}
