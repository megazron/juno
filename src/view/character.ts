// Builds a character from a rig (the same parts the probe checks), with toon shading and ink outlines,
// and poses it from a Pose (joint angles in radians).
import * as THREE from 'three';
import { JOINTS, PARENT } from '../anim/rigs.ts';
import type { Rig, JointName, Part } from '../anim/rigs.ts';
import type { Pose } from '../anim/poses.ts';
import { LIE } from '../anim/fk.ts';
import { SkinModel } from './skin.ts';
import type { SkinOpts } from './skin.ts';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const D = Math.PI / 180;
let gradient: THREE.DataTexture | null = null;
export function toonGradient() {
  if (gradient) return gradient;
  const d = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.needsUpdate = true;
  return gradient;
}
export function toonMat(color: string, o: { emissive?: string; glow?: number; gloss?: boolean } = {}): THREE.MeshToonMaterial | THREE.MeshStandardMaterial {
  if (o.gloss) return new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.05, emissive: o.emissive || '#000000', emissiveIntensity: o.glow ?? 0 });
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), emissive: o.emissive || '#000000', emissiveIntensity: o.glow ?? 0 });
}

/** a view-facing rim light (fresnel) on a material, so a dark body still separates from the ground and from a big form */
export function addRim(m: THREE.Material, color: string, k: number) {
  const rc = new THREE.Color(color);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rimCol = { value: rc }; sh.uniforms.rimK = { value: k };
    sh.fragmentShader = 'uniform vec3 rimCol; uniform float rimK;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
      'float rimF = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);\n gl_FragColor.rgb += rimCol * pow(rimF, 2.2) * rimK;\n#include <dithering_fragment>');
  };
  m.customProgramCacheKey = () => 'rim' + color + k;
}
/** the player's body marks the stencil buffer, so a foe behind it can be drawn through it as a silhouette */
function markStencil(m: THREE.Material) { m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp; }
const xrayCache = new Map<string, THREE.MeshBasicMaterial>();
/** a foe hidden behind the player's body shows through it as a flat warm silhouette (only where the player covers it) */
function xrayMat(color: string) {
  let m = xrayCache.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, depthFunc: THREE.GreaterDepth, toneMapped: false });
    m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.EqualStencilFunc; m.stencilFail = THREE.KeepStencilOp; m.stencilZFail = THREE.KeepStencilOp; m.stencilZPass = THREE.KeepStencilOp;
    xrayCache.set(color, m);
  }
  return m;
}
const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(p: Part, w = 0.018): { g: THREE.BufferGeometry; pos: THREE.Vector3; quat: THREE.Quaternion; os: THREE.Vector3 } {
  const key = JSON.stringify([p.shape, p.a, p.b, p.r, p.size]); // outline width w (m) only scales the shell
  const pos = new THREE.Vector3(...p.a), quat = new THREE.Quaternion();
  if (p.rot) quat.setFromEuler(new THREE.Euler(p.rot[0] * D, p.rot[1] * D, p.rot[2] * D, 'XYZ'));
  let g = geoCache.get(key); let os = new THREE.Vector3(1, 1, 1);
  if (p.shape === 'cap') {
    const a = new THREE.Vector3(...p.a), b = new THREE.Vector3(...p.b!), len = a.distanceTo(b);
    if (!g) g = new THREE.CapsuleGeometry(p.r!, Math.max(0.001, len), 4, 12);
    pos.copy(a).add(b).multiplyScalar(0.5);
    if (len > 1e-6) quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const k = (p.r! + w) / p.r!; os.set(k, (len / 2 + p.r! + w) / (len / 2 + p.r!), k);
  } else if (p.shape === 'box') {
    const s = p.size!; if (!g) g = new THREE.BoxGeometry(s[0], s[1], s[2]);
    os.set((s[0] + 2 * w) / s[0], (s[1] + 2 * w) / s[1], (s[2] + 2 * w) / s[2]);
  } else if (p.shape === 'sph') { if (!g) g = new THREE.SphereGeometry(p.r!, 18, 12); const k = (p.r! + w) / p.r!; os.set(k, k, k); }
  else if (p.shape === 'cyl') { if (!g) g = new THREE.CylinderGeometry(p.r!, p.r!, p.size![1], 20); const k = (p.r! + w) / p.r!; os.set(k, (p.size![1] + 2 * w) / p.size![1], k); }
  else { if (!g) g = new THREE.ConeGeometry(p.r!, p.size![1], 18); const k = (p.r! + w) / p.r!; os.set(k, (p.size![1] + 2 * w) / p.size![1], k); }
  geoCache.set(key, g);
  return { g, pos, quat, os };
}

interface MatRec { m: THREE.MeshToonMaterial | THREE.MeshStandardMaterial; e: THREE.Color; ei: number }
export class CharView {
  root = new THREE.Group();   // world position + yaw
  shakeG = new THREE.Group(); // victim shake offset
  lift = new THREE.Group();   // whole-body pitch about the feet (falls, lying down)
  joints = {} as Record<JointName, THREE.Object3D>;
  mats: MatRec[] = [];
  tags = new Map<string, MatRec[]>();
  meshes: THREE.Mesh[] = [];
  rig: Rig;
  outlineMat: THREE.MeshBasicMaterial;
  /** the Blender model once it has loaded (the primitives stand in until then) */
  skin: SkinModel | null = null;
  opts: { rim?: string; rimK?: number; outlineW?: number; mark?: boolean; xray?: string };
  constructor(rig: Rig, o: { rim?: string; rimK?: number; outlineW?: number; mark?: boolean; xray?: string } = {}) {
    CharView.all.push(this);
    this.rig = rig; this.opts = o;
    this.root.add(this.shakeG); this.shakeG.add(this.lift);
    if (rig.scale) this.shakeG.scale.setScalar(rig.scale); // (PINTSIZE) posed big, drawn small
    this.outlineMat = new THREE.MeshBasicMaterial({ color: rig.outline, side: THREE.BackSide });
    if (o.mark) markStencil(this.outlineMat);
    const xray = o.xray ? xrayMat(o.xray) : null;
    for (const j of JOINTS) {
      const o = new THREE.Object3D(); o.name = j; this.joints[j] = o;
      const off = rig.offsets[j] || [0, 0, 0]; o.position.set(off[0], off[1], off[2]);
      const par = PARENT[j]; (par ? this.joints[par] : this.lift).add(o);
    }
    const shared = new Map<string, MatRec>();
    for (const p of rig.parts) {
      const k = `${p.color}|${p.emissive}|${p.glow}|${p.gloss}|${p.tag}`;
      let mr = shared.get(k);
      if (!mr) { const m = toonMat(p.color, p); if (o.rim) addRim(m, o.rim, o.rimK ?? 0.6); if (o.mark) markStencil(m); mr = { m, e: m.emissive.clone(), ei: m.emissiveIntensity }; shared.set(k, mr); this.mats.push(mr); if (p.tag) { const t = p.tag.replace(/[LR]$/, ''); if (!this.tags.has(t)) this.tags.set(t, []); this.tags.get(t)!.push(mr); } }
      const { g, pos, quat, os } = geo(p, o.outlineW ?? 0.018);
      const mesh = new THREE.Mesh(g, mr.m); mesh.position.copy(pos); mesh.quaternion.copy(quat); mesh.castShadow = true;
      const ol = new THREE.Mesh(g, this.outlineMat); ol.scale.copy(os); mesh.add(ol);
      if (xray) { const x = new THREE.Mesh(g, xray); x.renderOrder = 20; mesh.add(x); }
      this.joints[p.joint].add(mesh); this.meshes.push(mesh);
    }
  }
  /** swap the primitives for the skinned model */
  useSkin(gltf: GLTF, o: Omit<SkinOpts, 'outline' | 'mark' | 'xray' | 'rim' | 'rimK'> & Partial<SkinOpts>) {
    const saved = JOINTS.map((j) => this.joints[j].rotation.clone());
    const hy = this.joints.hips.position.y, lr = this.lift.rotation.clone(), lp = this.lift.position.clone();
    this.joints.hips.position.y = this.rig.offsets.hips![1]; this.lift.rotation.set(0, 0, 0); this.lift.position.set(0, 0, 0);
    this.skin = new SkinModel(gltf, this.joints, this.lift, { outline: this.rig.outline, mark: this.opts.mark, xray: this.opts.xray, rim: this.opts.rim, rimK: this.opts.rimK, ...o });
    JOINTS.forEach((j, i) => this.joints[j].rotation.copy(saved[i]));
    this.joints.hips.position.y = hy; this.lift.rotation.copy(lr); this.lift.position.copy(lp);
    for (const m of this.meshes) m.visible = false;
  }
  apply(p: Pose) {
    for (const j of JOINTS) { const v = p.j[j]; if (v) this.joints[j].rotation.set(v[0], v[1], v[2], 'XYZ'); }
    const off = this.rig.offsets.hips!; this.joints.hips.position.set(off[0] + (p.hx ?? 0), off[1] + p.y, off[2] + (p.hz ?? 0)); // (step 6) mocap hips shift, as fk.ts
    this.lift.rotation.set(p.p, p.ry, 0, 'YXZ');
    this.lift.position.y = p.lift ?? (LIE[String(this.rig.form)] ?? 0.1) * Math.abs(Math.sin(p.p));
  }
  /** a white impact flash over the whole body (0..1) */
  flash(k: number, color = '#ffffff') {
    if (this.skin) { this.skin.flash(k > 0 ? k * 0.8 : 0, color); return; }
    for (const r of this.mats) { if (k > 0) { r.m.emissive.set(color); r.m.emissiveIntensity = Math.max(r.ei, k); } else { r.m.emissive.copy(r.e); r.m.emissiveIntensity = r.ei; } }
  }
  glow(tag: string, k: number, color?: string) { if (this.skin) { this.skin.glow(tag, k, color); return; } for (const r of this.tags.get(tag) || []) { r.m.emissiveIntensity = k; r.ei = k; if (color) { r.m.emissive.set(color); r.e.set(color); } } }
  setVisible(v: boolean) { this.root.visible = v; }
  /** (painterly look) every character view, for animation on twos */
  static all: CharView[] = [];
  private held: { q: THREE.Quaternion[]; hp: THREE.Vector3; lr: THREE.Quaternion; lp: THREE.Vector3 } | null = null;
  /** (painterly look, on twos) on a key beat keep this frame's pose; between beats put the kept pose back, so the body moves
   *  at 12 poses a second while its root, the camera and everything else move every frame */
  hold(key: boolean) {
    let o: THREE.Object3D | null = this.root; while (o) { if (!o.visible) { this.held = null; return; } o = o.parent; }
    if (key || !this.held) {
      const h = this.held ?? (this.held = { q: JOINTS.map(() => new THREE.Quaternion()), hp: new THREE.Vector3(), lr: new THREE.Quaternion(), lp: new THREE.Vector3() });
      JOINTS.forEach((j, i) => h.q[i].copy(this.joints[j].quaternion)); h.hp.copy(this.joints.hips.position); h.lr.copy(this.lift.quaternion); h.lp.copy(this.lift.position);
      return;
    }
    const h = this.held;
    JOINTS.forEach((j, i) => this.joints[j].quaternion.copy(h.q[i])); this.joints.hips.position.copy(h.hp); this.lift.quaternion.copy(h.lr); this.lift.position.copy(h.lp);
  }
}
