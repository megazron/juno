// The face check: one character's head, close, so the face rig (lids, brows, jaw: src/view/skin.ts) can be looked at.
//   face.html?m=human            the head, blinking and talking by itself
//   window.__face.show(name) / .set(jaw, brow, lids, wide, lip) / .yaw(deg)   (tools/face_shots.mjs drives these for the sheets)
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
import { visemes } from './view/visemes.ts';
import type { Visemes } from './view/visemes.ts';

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
// `&vo=k2,o1` each head of the cycle speaks a recorded line (public/audio/vo/<id>.mp3), its mouth shaped by visemes.ts
const voList = (Q.get('vo') || '').split(',').filter(Boolean), HOLD = voList.length ? 8000 : 6000;
let actx: AudioContext | null = null, tap: MediaStreamAudioDestinationNode | null = null, spoken: Visemes | null = null, spokenT0 = 0;
async function speak(id?: string) {
  spoken = null; if (!id) return;
  try {
    if (!actx) { actx = new AudioContext(); tap = actx.createMediaStreamDestination(); }
    const buf = await actx.decodeAudioData(await (await fetch(`./audio/vo/${id}.mp3`)).arrayBuffer());
    const src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination); src.connect(tap!); src.start(actx.currentTime + 0.6);
    spoken = visemes(buf.getChannelData(0), buf.sampleRate); spokenT0 = actx.currentTime + 0.6;
  } catch { spoken = null; }
}
let gz: [number, number, number] | null = null;
let view: CharView | null = null, name = '', auto = true, yawDeg = 18; const face = { jaw: 0, brow: 0, lids: 0, wide: 0, lip: 0 };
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
    const vi = spoken && actx ? Math.floor((actx.currentTime - spokenT0) * 60) : -1;
    if (spoken && vi >= 0 && vi < spoken.n) { k.u.uTime.value = t / 1000; k.setFace(Math.pow(spoken.jaw[vi], 0.75) * 0.5, 0.15 + spoken.jaw[vi] * 0.2, 0, spoken.wide[vi], spoken.lip[vi]); }
    else if (voList.length) { k.u.uTime.value = t / 1000; k.setFace(0, 0, 0); }
    else if (auto) { const s = t / 1000; k.u.uTime.value = s; const w = Math.max(0, Math.sin(s * 9.1) * 0.5 + 0.5) * (Math.sin(s * 1.3) > -0.3 ? 1 : 0); k.setFace(w * 0.5, Math.sin(s * 0.7), 0); }
    else { k.u.uTime.value = 0; (k.u.uFaceR.value as THREE.Vector4).z = 0; k.setFace(face.jaw, face.brow, face.lids, face.wide, face.lip); }
    // (eyes) set by the sheets; in a recording the eyes travel slowly so the iris, the lids and the catchlight can be judged
    if (gz) k.setGaze(gz[0], gz[1], gz[2]); else if (Q.get('cycle')) { const s = t / 1000; k.setGaze(0.5 * Math.sin(s * 0.9) * (Math.sin(s * 0.31) > 0 ? 1 : 0), 0.4 * Math.sin(s * 0.63) * (Math.sin(s * 0.31) > 0 ? 0 : 1)); }
    for (const ch of Object.keys(k.channels)) k.glow(ch, 1);
  }
  frame(); renderer.render(scene, camera);
}
renderer.setAnimationLoop(render);
(window as any).__face = {
  ready: false, names: Object.keys(MODELS).filter((n) => n !== 'statue' && n !== 'kite'),
  show: async (n: string) => { const r = await show(n); render(0); return r; },
  set: (jaw: number, brow: number, lids: number, wide = 0, lip = 0) => { auto = false; face.jaw = jaw; face.brow = brow; face.lids = lids; face.wide = wide; face.lip = lip; render(0); },
  yaw: (d: number) => { yawDeg = d; render(0); },
  gaze: (x: number, y: number, pupil = 1) => { gz = [x, y, pupil]; render(0); },
};
// (recordings) `?cycle=human,ennis,oreth` shows each head for 6 s; tools/gpu_capture.py wants a __juno with ready and audioTap
const cyc = (Q.get('cycle') || '').split(',').filter((n) => MODELS[n]);
(window as any).__juno = { ready: true, artReady: false, audioTap: () => tap?.stream ?? null, faceDone: false };
show(cyc[0] || Q.get('m') || 'human').then(async () => {
  (window as any).__face.ready = true; (window as any).__juno.artReady = true;
  void speak(voList[0]);
  for (let i = 1; i < cyc.length; i++) { await new Promise((r) => setTimeout(r, HOLD)); await show(cyc[i]); void speak(voList[i]); }
  if (cyc.length) { await new Promise((r) => setTimeout(r, HOLD)); (window as any).__juno.faceDone = true; }
});
