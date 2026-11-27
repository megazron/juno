// Forward kinematics for the rigs (root space: feet at the origin, facing +Z). Same maths as the three.js hierarchy
// the view builds: each joint is translate(offset) * rotate(euler XYZ); the root is yaw(ry) * lift * pitch(p).
import * as THREE from 'three';
import { JOINTS, PARENT } from './rigs.ts';
import type { Rig, JointName, Part } from './rigs.ts';
import type { Pose } from './poses.ts';

/** how high the root lifts when the body is pitched flat (lying down), so the back rests on the floor */
export const LIE: Record<string, number> = { human: 0.1, brawn: 0.42, onetwo: 0.17, rush: 0.14, uturn: 0.18, hangtime: 0.14, airmail: 0.14, pintsize: 0.14, hound: 0.0, varnisher: 0.12, shell: 0.2 };

export function rootMatrix(form: string, pose: Pose, out = new THREE.Matrix4()) {
  const lift = pose.lift ?? (LIE[form] ?? 0.1) * Math.abs(Math.sin(pose.p));
  const m = new THREE.Matrix4().makeRotationY(pose.ry);
  m.multiply(new THREE.Matrix4().makeTranslation(0, lift, 0));
  m.multiply(new THREE.Matrix4().makeRotationX(pose.p));
  return out.copy(m);
}

export function fk(rig: Rig, pose: Pose): Record<JointName, THREE.Matrix4> {
  const W = {} as Record<JointName, THREE.Matrix4>;
  const root = rootMatrix(String(rig.form), pose);
  if (rig.scale) root.scale(new THREE.Vector3(rig.scale, rig.scale, rig.scale)); // a tiny form: posed big, probed at its real size
  const e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (const j of JOINTS) {
    const off = rig.offsets[j] || [0, 0, 0];
    const v = pose.j[j] || [0, 0, 0];
    const pos = j === 'hips' ? new THREE.Vector3(off[0] + (pose.hx ?? 0), off[1] + pose.y, off[2] + (pose.hz ?? 0)) : new THREE.Vector3(off[0], off[1], off[2]);
    q.setFromEuler(e.set(v[0], v[1], v[2], 'XYZ'));
    const local = new THREE.Matrix4().compose(pos, q, one);
    const par = PARENT[j];
    W[j] = (par ? W[par] : root).clone().multiply(local);
  }
  return W;
}

export interface Capsule { a: THREE.Vector3; b: THREE.Vector3; r: number; part: Part; name: string }
const D = Math.PI / 180;
/** every part as a capsule in root space (boxes: along their longest side, radius of the inscribed cross-section) */
export function capsules(rig: Rig, W: Record<JointName, THREE.Matrix4>): Capsule[] {
  const out: Capsule[] = [];
  for (const p of rig.parts) {
    const M = W[p.joint];
    let a: THREE.Vector3, b: THREE.Vector3, r: number;
    const rot = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((p.rot?.[0] ?? 0) * D, (p.rot?.[1] ?? 0) * D, (p.rot?.[2] ?? 0) * D, 'XYZ'));
    const c = new THREE.Vector3(...p.a);
    if (p.shape === 'cap') { a = c.clone(); b = new THREE.Vector3(...p.b!); r = p.r!; }
    else if (p.shape === 'sph') { a = c.clone(); b = c.clone(); r = p.r!; }
    else if (p.shape === 'box') {
      const s = p.size!; const ax = s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2;
      const half = s[ax] / 2, others = [0, 1, 2].filter((i) => i !== ax).map((i) => s[i] / 2);
      r = Math.min(...others); const len = Math.max(0, half - r);
      const d = new THREE.Vector3(ax === 0 ? 1 : 0, ax === 1 ? 1 : 0, ax === 2 ? 1 : 0).applyMatrix4(rot).multiplyScalar(len);
      a = c.clone().sub(d); b = c.clone().add(d);
    } else { // cyl / cone along local Y of size[1]
      const h = (p.size?.[1] ?? 0.1) / 2; r = p.r!;
      const d = new THREE.Vector3(0, Math.max(0, h - r * 0.5), 0).applyMatrix4(rot);
      a = c.clone().sub(d); b = c.clone().add(d); if (p.shape === 'cone') r *= 0.75;
    }
    out.push({ a: a.applyMatrix4(M), b: b.applyMatrix4(M), r: r * (rig.scale ?? 1), part: p, name: p.joint + ':' + p.shape });
  }
  return out;
}

/** shortest distance between segments ab and cd */
export function segDist(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): number {
  const u = b.clone().sub(a), v = d.clone().sub(c), w = a.clone().sub(c);
  const A = u.dot(u), B = u.dot(v), C = v.dot(v), Dd = u.dot(w), E = v.dot(w);
  const den = A * C - B * B;
  let s = 0, t = 0;
  if (A < 1e-9 && C < 1e-9) return a.distanceTo(c);
  if (A < 1e-9) { t = Math.min(1, Math.max(0, E / C)); }
  else if (C < 1e-9) { s = Math.min(1, Math.max(0, -Dd / A)); }
  else {
    s = den > 1e-9 ? Math.min(1, Math.max(0, (B * E - C * Dd) / den)) : 0;
    t = (B * s + E) / C;
    if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -Dd / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - Dd) / A)); }
  }
  const p = a.clone().add(u.multiplyScalar(s)), q = c.clone().add(v.multiplyScalar(t));
  return p.distanceTo(q);
}
