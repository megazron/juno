// The face check: one character's head, close, so the face rig (lids, brows, jaw: src/view/skin.ts) can be looked at.
//   face.html?m=human            the head, blinking and talking by itself
//   window.__face.show(name) / .set(jaw, brow, lids) / .yaw(deg)   (tools/face_shots.mjs drives these for the sheets)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RIGS } from './anim/rigs.ts';
import type { Rig } from './anim/rigs.ts';
import { ENEMY_RIGS } from './view/enemies.ts';
import { CharView } from './view/character.ts';
import { loadModel } from './view/skin.ts';
import { MODELS } from './view/models.ts';
import { FACES } from './view/faces.gen.ts';
import type { FormId } from './sim/moves.ts';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#0a0d0c');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
const key = new THREE.DirectionalLight('#fff1dc', 2.4); key.position.set(1.5, 2.5, 3); scene.add(key);
const rim = new THREE.DirectionalLight('#9dffc8', 1.2); rim.position.set(-2, 1.5, -2); scene.add(rim);
const camera = new THREE.PerspectiveCamera(24, 1, 0.02, 50);
const PERSON_RIG: Record<string, Rig> = { hakka: RIGS.brawn, ixa: RIGS.onetwo, oreth: RIGS.uturn, ennis: RIGS.airmail, sevh: ENEMY_RIGS.varnisher, corr: ENEMY_RIGS.varnisher, varnisher: ENEMY_RIGS.varnisher, alpha: ENEMY_RIGS.hound, hound: ENEMY_RIGS.hound, brack: ENEMY_RIGS.shell, shell: ENEMY_RIGS.shell };
let view: CharView | null = null, name = '', auto = true, yawDeg = 18; const face = { jaw: 0, brow: 0, lids: 0 };
async function show(n: string) {
  if (view) { scene.remove(view.root); view = null; }
  const d = MODELS[n]; const g = await loadModel(d.file);
  const v = new CharView(PERSON_RIG[n] ?? RIGS[n as FormId] ?? RIGS.human, {});
  v.useSkin(g, { channels: d.channels, colors: d.colors, ps: d.ps, inner: d.inner, spec: d.spec, albedo: d.albedo, outlineW: d.outlineW, rim: '#9dffc8', rimK: 0.25 });
  scene.add(v.root); view = v; name = n; return !!v.skin?.hasFace;
}
function frame() {
  const f = FACES[MODELS[name]?.file ?? ''], hd = new THREE.Vector3();
  if (view) { view.root.updateWorldMatrix(true, true); view.joints.head.getWorldPosition(hd); }
  const s = (view?.rig.scale ?? 1), c = f ? new THREE.Vector3(f[0], f[1] - f[3] * 1.1, f[2]).multiplyScalar(s) : hd.clone().add(new THREE.Vector3(0, 0.05, 0.05));
  const dist = (f ? f[3] / 0.0308 : 1.6) * 0.62 * s, a = yawDeg * Math.PI / 180;
  camera.position.set(c.x + Math.sin(a) * dist, c.y + 0.02 * s, c.z + Math.cos(a) * dist); camera.lookAt(c);
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
function render(t: number) {
  if (view?.skin) {
    const k = view.skin;
    if (auto) { const s = t / 1000; k.u.uTime.value = s; const w = Math.max(0, Math.sin(s * 9.1) * 0.5 + 0.5) * (Math.sin(s * 1.3) > -0.3 ? 1 : 0); k.setFace(w * 0.5, Math.sin(s * 0.7), 0); }
    else { k.u.uTime.value = 0; (k.u.uFaceR.value as THREE.Vector4).z = 0; k.setFace(face.jaw, face.brow, face.lids); }
    for (const ch of Object.keys(k.channels)) k.glow(ch, 1);
  }
  frame(); renderer.render(scene, camera);
}
renderer.setAnimationLoop(render);
(window as any).__face = {
  ready: false, names: Object.keys(MODELS).filter((n) => n !== 'statue' && n !== 'kite'),
  show: async (n: string) => { const r = await show(n); render(0); return r; },
  set: (jaw: number, brow: number, lids: number) => { auto = false; face.jaw = jaw; face.brow = brow; face.lids = lids; render(0); },
  yaw: (d: number) => { yawDeg = d; render(0); },
};
// (recordings) `?cycle=human,ennis,oreth` shows each head for 6 s; tools/gpu_capture.py wants a __juno with ready and audioTap
const cyc = (Q.get('cycle') || '').split(',').filter((n) => MODELS[n]);
(window as any).__juno = { ready: true, artReady: false, audioTap: () => null, faceDone: false };
show(cyc[0] || Q.get('m') || 'human').then(async () => {
  (window as any).__face.ready = true; (window as any).__juno.artReady = true;
  for (let i = 1; i < cyc.length; i++) { await new Promise((r) => setTimeout(r, 6000)); await show(cyc[i]); }
  if (cyc.length) { await new Promise((r) => setTimeout(r, 6000)); (window as any).__juno.faceDone = true; }
});
