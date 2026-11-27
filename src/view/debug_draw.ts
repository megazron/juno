// (test cheats) hitboxes and a free camera. Hitboxes: every body's capsule as a wire cylinder (Juno green, foes amber,
// bosses red), the yard's boxes as wire boxes, props as rings, and the live hit spheres of Juno's current move (white).
import * as THREE from 'three';
import type { Sim } from '../sim/sim.ts';

const wire = (c: string) => new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.55, depthTest: false, toneMapped: false });
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); CYL.translate(0, 0.5, 0);
const SPH = new THREE.SphereGeometry(1, 10, 8);
const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.translate(0.5, 0.5, 0.5);
const RING = new THREE.TorusGeometry(1, 0.03, 4, 24); RING.rotateX(Math.PI / 2);

export class Hitboxes {
  g = new THREE.Group(); private pool = new Map<string, THREE.Mesh[]>(); private used = new Map<string, number>();
  private mats = { p: wire('#39ff88'), e: wire('#ffcf7a'), boss: wire('#ff4a4a'), box: wire('#6fa8ff'), prop: wire('#d48cff'), hit: wire('#ffffff') };
  constructor(scene: THREE.Scene) { this.g.renderOrder = 999; this.g.visible = false; scene.add(this.g); }
  private take(kind: keyof Hitboxes['mats'], geo: THREE.BufferGeometry): THREE.Mesh {
    const key = kind + geo.uuid; const list = this.pool.get(key) ?? []; this.pool.set(key, list);
    const n = this.used.get(key) ?? 0; this.used.set(key, n + 1);
    if (!list[n]) { const m = new THREE.Mesh(geo, this.mats[kind]); m.renderOrder = 999; m.frustumCulled = false; this.g.add(m); list[n] = m; }
    list[n].visible = true; return list[n];
  }
  update(sim: Sim, on: boolean) {
    this.g.visible = on; if (!on) return;
    for (const l of this.pool.values()) for (const m of l) m.visible = false;
    this.used.clear();
    const body = (kind: 'p' | 'e' | 'boss', b: { x: number; y: number; z: number; r: number; h: number }) => { const m = this.take(kind, CYL); m.position.set(b.x, b.y, b.z); m.scale.set(b.r, b.h, b.r); };
    body('p', sim.p.b);
    for (const e of sim.enemies) if (e.state !== 'dead') body(e.boss ? 'boss' : 'e', e.b);
    for (const x of sim.boxes) { const m = this.take('box', BOX); const y0 = x.bottom ?? 0; m.position.set(x.x0, y0, x.z0); m.scale.set(Math.max(0.01, x.x1 - x.x0), Math.max(0.01, x.top - y0), Math.max(0.01, x.z1 - x.z0)); }
    for (const q of sim.props) { const m = this.take('prop', RING); m.position.set(q.x, q.y + 0.05, q.z); m.scale.setScalar(0.8); }
    const p = sim.p, mv = p.move;
    if (p.state === 'move' && mv) {
      const fx = Math.sin(p.b.yaw), fz = Math.cos(p.b.yaw);
      for (const h of mv.hits) {
        const h0 = mv.startup + h.at, h1 = h0 + (h.len ?? (mv.active - h.at)) - 1; if (p.mf < h0 || p.mf > h1) continue;
        const m = this.take('hit', h.aoe ? RING : SPH);
        if (h.aoe) { m.position.set(p.b.x, p.b.y + 0.1, p.b.z); m.scale.setScalar(h.radius); } else { m.position.set(p.b.x + fx * h.reach, p.b.y + h.up, p.b.z + fz * h.reach); m.scale.setScalar(h.radius); }
      }
    }
  }
}

/** a free-flying camera: WASD to move, Q / E down and up, Shift fast, the mouse or right stick to look */
export class FreeCam {
  on = false; pos = new THREE.Vector3(); yaw = 0; pitch = 0;
  start(cam: THREE.PerspectiveCamera) { this.on = true; this.pos.copy(cam.position); const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); this.yaw = e.y; this.pitch = e.x; }
  look(dx: number, dy: number) { this.yaw -= dx; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy)); }
  apply(cam: THREE.PerspectiveCamera, keys: Set<string>, dt: number) {
    cam.rotation.order = 'YXZ'; cam.rotation.set(this.pitch, this.yaw, 0);
    const v = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 14 : 4) * dt;
    const f = new THREE.Vector3(0, 0, -1).applyEuler(cam.rotation), r = new THREE.Vector3(1, 0, 0).applyEuler(cam.rotation);
    if (keys.has('KeyW')) this.pos.addScaledVector(f, v); if (keys.has('KeyS')) this.pos.addScaledVector(f, -v);
    if (keys.has('KeyD')) this.pos.addScaledVector(r, v); if (keys.has('KeyA')) this.pos.addScaledVector(r, -v);
    if (keys.has('KeyE')) this.pos.y += v; if (keys.has('KeyQ')) this.pos.y -= v;
    cam.position.copy(this.pos); cam.fov = 55; cam.updateProjectionMatrix();
  }
}
