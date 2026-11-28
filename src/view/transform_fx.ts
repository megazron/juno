// The transformation as a spectacle, inside the sim's beat (full beat: 15 f of control loss, 24 f in all; skippable).
//  1. thread pull: a glowing thread whips out of the Spindle on Juno's wrist and over his head
//  2. cocoon of light: three strands of cord wind up round him, a shell of light swells from his size to the form's
//  3. burst: on the 'formed' frame the cocoon bursts into thread shards, a ground ring and a flash on the new body
// All of it is effects: the timing is the sim's (a skip jumps straight to the burst).
import * as THREE from 'three';
import { CALM } from '../ui/look.ts';
import type { FX } from './fx.ts';

const STRANDS = 3;
function helix(phase: number, turns: number): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 120; i++) { const t = i / 120, a = phase + t * Math.PI * 2 * turns, r = 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.15)); pts.push(new THREE.Vector3(Math.cos(a) * r, t, Math.sin(a) * r)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.018, 5, false);
}
const shellVert = /* glsl */`varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const shellFrag = /* glsl */`uniform vec3 uCol; uniform float uK; uniform float uFill; uniform float uTime; varying vec3 vN; varying vec3 vV;
void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float band = 0.75 + 0.25 * sin(vN.y * 30.0 + uTime * 25.0);
  // (review of the 1-2 clip) the fill was the same white over the whole shell: from a camera a few metres off, with the bloom,
  // BRAWNSTONE's cocoon whited out half the frame. The light is in the middle of the cocoon now and the rim stays a line;
  // (seen on the GPU after that: still a white ball at the frame edge) it keeps the form's colour and is capped below white.
  // (q2 on the GPU: BRAWNSTONE turning into ONE-TWO at the start of a boss fight was still a lantern as tall as him, under
  // the bloom a flare over a third of the frame) the fill and its cap are about half: a lit shell, not a lamp.
  float core = pow(1.0 - f, 2.2);
  vec3 c = mix(uCol, vec3(1.0, 0.97, 0.88), uFill * 0.25); gl_FragColor = vec4(min(c * (pow(f, 1.6) * band * uK * 0.5 + uFill * 0.12 * (0.15 + 0.85 * core)), vec3(0.3)), 1.0); }`;

export class TransformFX {
  group = new THREE.Group();
  strands: THREE.Mesh[] = [];
  shell: THREE.Mesh; shellU: Record<string, THREE.IUniform>;
  pull: THREE.Mesh | null = null; pullMat: THREE.MeshBasicMaterial;
  t = -1; ctrl = 0.25; total = 0.4; fromH = 1.46; toH = 3.4; col = new THREE.Color(); burstT = -1; short = false;
  scene: THREE.Scene; fx: FX;
  constructor(scene: THREE.Scene, fx: FX) {
    this.scene = scene; this.fx = fx;
    scene.add(this.group); this.group.visible = false;
    for (let i = 0; i < STRANDS; i++) {
      const m = new THREE.Mesh(helix((i / STRANDS) * Math.PI * 2, 4.5 + i * 0.7), new THREE.MeshBasicMaterial({ color: '#39ff88', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true }));
      m.frustumCulled = false; this.group.add(m); this.strands.push(m);
    }
    this.shellU = { uCol: { value: new THREE.Color() }, uK: { value: 0 }, uFill: { value: 0 }, uTime: { value: 0 } };
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.ShaderMaterial({ uniforms: this.shellU, vertexShader: shellVert, fragmentShader: shellFrag, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true }));
    this.shell.frustumCulled = false; this.group.add(this.shell);
    this.pullMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#d8ffe6').multiplyScalar(2.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true });
  }
  /** begin the beat: ctrl and total in seconds, the spindle's world position (where the thread comes from) */
  start(ctrl: number, total: number, color: string, fromH: number, toH: number, at: THREE.Vector3, spindle: THREE.Vector3 | null, short = false) {
    this.t = 0; this.burstT = -1; this.ctrl = ctrl; this.total = total; this.col.set(color); this.fromH = fromH; this.toH = toH; this.short = short;
    this.group.visible = true; this.group.position.copy(at);
    // (step 3 style) the thread is Juno's signature green wound into the form's colour, over-bright so it blooms through the cocoon
    for (const [i, s] of this.strands.entries()) (s.material as THREE.MeshBasicMaterial).color.copy(this.col).lerp(new THREE.Color(i % 2 ? '#39ff88' : '#ffffff'), 0.4).multiplyScalar(1.15);
    // (quality reset, LOOK.md) one thread of the Spindle's own light winds round him: no cocoon of light, no colours
    if (CALM) { for (const s of this.strands) (s.material as THREE.MeshBasicMaterial).color.set('#7dffb0').multiplyScalar(0.9); this.pullMat.color.set('#7dffb0').multiplyScalar(1.2); }
    (this.shellU.uCol.value as THREE.Color).copy(this.col);
    if (this.pull) { this.group.remove(this.pull); this.pull.geometry.dispose(); this.pull = null; }
    if (spindle && !short) {
      // the thread: out of the wrist, a whip over the head, then down into the first turn of the cocoon
      const s = spindle.clone().sub(at), h = fromH;
      const pts = [s, s.clone().add(new THREE.Vector3(0.25, 0.45, 0.2)), new THREE.Vector3(0.5, h * 1.25, 0.1), new THREE.Vector3(-0.45, h * 1.05, -0.3), new THREE.Vector3(-0.55, h * 0.4, 0.15), new THREE.Vector3(0.5, 0.05, 0)];
      this.pull = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.016, 5, false), this.pullMat);
      this.pull.frustumCulled = false; this.group.add(this.pull);
      if (!CALM) this.fx.spark(spindle.x, spindle.y, spindle.z, 14, '#fff1c4', 4, { size: 0.02, life: 0.25 });
    }
  }
  /** the 'formed' frame: the cocoon bursts */
  burst(at: THREE.Vector3) {
    if (this.t < 0) return;
    this.burstT = 0; this.group.position.copy(at);
    const h = this.toH, c = '#' + this.col.getHexString();
    // thread shards fly out, a ring runs over the ground, a puff of clay dust
    // (quality reset) the new body arrives in a burst of rain spray and grit: a physical event, not a light show
    if (CALM) { this.fx.puff(at.x, 0.2 + h * 0.3, at.z, this.short ? 10 : 22, '#59605f', 0.6 + h * 0.18, 2.2, 0.7, 0.6); this.fx.chunk(at.x, 0.3, at.z, this.short ? 6 : 14, '#2e2c29', 5, 0.08); this.fx.spark(at.x, h * 0.5, at.z, 30, '#9aa4a8', 4, { spread: 1, size: 0.012, life: 0.4, g: 9 }); return; }
    this.fx.spark(at.x, at.y + h * 0.5, at.z, this.short ? 18 : 46, c, this.short ? 7 : 11, { up: 0.1, spread: 1, size: 0.035, stretch: 3, life: 0.34, g: 2 });
    this.fx.spark(at.x, at.y + h * 0.5, at.z, this.short ? 8 : 22, '#fff6dc', this.short ? 9 : 14, { up: 0.1, spread: 1, size: 0.02, stretch: 3, life: 0.22, g: 0 });
    if (!this.short) { this.fx.ring(at.x, 0.06, at.z, 0.4, 2.6 + h * 0.6, c, 0.4, true); this.fx.puff(at.x, 0.1, at.z, 12, '#e8cfa8', 0.5 + h * 0.1, 3, 0.45, 0.4); }
  }
  /** the flash on the new body (0..1), for the view */
  bodyFlash(): number { if (CALM) return 0; return this.burstT >= 0 ? Math.max(0, 1 - this.burstT / 0.16) : 0; }
  update(dt: number, at: THREE.Vector3) {
    if (this.t < 0) return;
    this.t += dt; this.shellU.uTime.value = this.t; this.group.position.copy(at);
    const u = Math.min(1, this.t / this.ctrl); // 0..1 up to the burst
    // 1. thread pull: grows along its path over the first 40%, then is reeled into the cocoon
    if (this.pull) {
      const g = this.pull.geometry as THREE.TubeGeometry, n = g.index!.count;
      const a = Math.min(1, u / 0.4), b = Math.max(0, (u - 0.4) / 0.35);
      const s0 = Math.floor(n * Math.min(1, b) / 6) * 6, s1 = Math.floor(n * a / 6) * 6;
      g.setDrawRange(s0, Math.max(0, s1 - s0)); this.pull.visible = b < 1;
    }
    // 2. cocoon: strands wind up from the feet (from 20%), the shell swells from Juno's size to the form's
    const burst = this.burstT >= 0;
    if (burst) this.burstT += dt;
    const w = this.short ? Math.min(1, u * 1.4) : Math.max(0, Math.min(1, (u - 0.2) / 0.55));
    const hNow = this.fromH + (this.toH - this.fromH) * ease(Math.max(0, Math.min(1, (u - 0.45) / 0.55)));
    const open = burst ? Math.min(1, this.burstT / 0.12) : 0;
    this.strands.forEach((s, i) => {
      const g = s.geometry as THREE.TubeGeometry, n = g.index!.count;
      const e = Math.floor(n * Math.min(1, w * (1.1 - i * 0.05)) / 6) * 6;
      g.setDrawRange(0, e);
      const r = hNow * 0.42 * (1 - 0.22 * w) * (1 + open * 1.8);
      s.scale.set(r, hNow * (1 + open * 0.3), r); s.rotation.y += dt * (16 + i * 5) * (i % 2 ? -1 : 1);
      (s.material as THREE.MeshBasicMaterial).opacity = (1 - open) * Math.min(1, w * 3);
      s.visible = open < 1 && (!CALM || i === 0);
    });
    const sq = 1 + Math.sin(this.t * 40) * 0.03;
    this.shell.scale.set(hNow * 0.36 * sq * (1 + open * 0.8), hNow * 0.56 / sq * (1 + open * 0.4), hNow * 0.36 * sq * (1 + open * 0.8));
    this.shell.position.y = hNow * 0.5;
    this.shellU.uK.value = Math.min(1, w * 1.5) * 1.6 * (1 - open);
    this.shellU.uFill.value = burst ? Math.max(0, 0.9 - this.burstT / 0.1) : Math.max(0, (u - 0.6) / 0.4) * 0.8;
    this.shell.visible = !CALM && (this.shellU.uK.value > 0.01 || this.shellU.uFill.value > 0.01);
    // embers drift off the cocoon while it knits
    if (!CALM && !burst && w > 0 && Math.random() < 0.8) this.fx.spark(at.x + (Math.random() - 0.5) * hNow * 0.6, at.y + Math.random() * hNow, at.z + (Math.random() - 0.5) * hNow * 0.6, 1, '#' + this.col.getHexString(), 1.2, { up: 1, size: 0.025, life: 0.35, g: -1 });
    if ((burst && this.burstT > 0.2) || this.t > this.total + 0.5) { this.t = -1; this.group.visible = false; }
  }
  /** how hidden the body is behind the cocoon (0..1): the old body fades into the light, the new one bursts out */
  cover(): number { if (this.t < 0 || this.burstT >= 0) return 0; const u = Math.min(1, this.t / this.ctrl); return Math.max(0, Math.min(1, (u - 0.55) / 0.3)); }
}
const ease = (t: number) => t * t * (3 - 2 * t);
