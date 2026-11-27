// The transformation gallery (the Codex replay): every form's cinematic on demand, played from a frame of the Kilnworks
// yard with Juno standing in it (the room that falls away), through the same renderer, post chain and sound graph as the game.
//   cine.html                     the menu
//   cine.html?form=brawn&auto=1   play one (capture)        cine.html?all=1   play every form back to back
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sim } from './sim/sim.ts';
import { RIGS } from './anim/rigs.ts';
import type { Rig } from './anim/rigs.ts';
import { ENEMY_RIGS } from './view/enemies.ts';
import { evalPose, ctx0 } from './anim/poses.ts';
import { FORM_NAME } from './sim/moves.ts';
import type { FormId } from './sim/moves.ts';
import { CharView } from './view/character.ts';
import { loadModel } from './view/skin.ts';
import { MODELS, HERO_RIM } from './view/models.ts';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildWorld } from './view/world.ts';
import { Post } from './view/post.ts';
import { Sfx } from './audio/sfx.ts';
import { TransformCine, cineSettings } from './view/transform_cine/cine.ts';
import { CINE_FORMS, CINES } from './view/transform_cine/specs.ts';

const Q = new URLSearchParams(location.search);
const quality = Q.get('quality') || 'web';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'mobile' ? 1 : 1.25));
renderer.shadowMap.enabled = quality !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 400);
const post = new Post(renderer, scene, camera, quality);
const sim = new Sim(2026);
const world = buildWorld(scene, sim, Q.get('level') || 'kilnworks', quality); renderer.toneMappingExposure = world.exposure;
const sfx = new Sfx();

const gltfs = new Map<string, GLTF>();
const PERSON_RIG: Record<string, Rig> = { hakka: RIGS.brawn, ixa: RIGS.onetwo, oreth: RIGS.uturn, ennis: RIGS.airmail, sevh: ENEMY_RIGS.varnisher };
function make(key: string, rig: string): CharView | null {
  const g = gltfs.get(key), d = MODELS[key]; if (!g || !d) return null;
  const v = new CharView(PERSON_RIG[key] ?? RIGS[rig as FormId] ?? RIGS.human, {});
  v.useSkin(g, { channels: d.channels, colors: d.colors, ps: d.ps, inner: d.inner, spec: d.spec, albedo: d.albedo, outlineW: d.outlineW, rim: d.rim ?? HERO_RIM, rimK: 0.35 });
  return v;
}
const people = CINE_FORMS.map((f) => CINES[f].personModel).filter((x): x is string => !!x);
const ready = Promise.all(['human', ...CINE_FORMS, ...people].map((k) => MODELS[k] ? loadModel(MODELS[k].file).then((g) => { gltfs.set(k, g); }).catch(() => { /* a person model that is not built yet: the form stands in */ }) : null));

// Juno standing in the yard: the frame the cinematic starts from
const juno = new CharView(RIGS.human, {}); scene.add(juno.root);
const anim = ctx0('human');
const cine = new TransformCine({ renderer, post, sfx, quality, env: scene.environment, make, name: (f) => (FORM_NAME as any)[f] ?? f.toUpperCase() });

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); post.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

let last = performance.now(), t = 0, pending: string | null = null, queue: string[] = [];
const state = { playing: null as string | null, played: [] as string[], ready: false };
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt;
  if (cine.active) { cine.frame(dt); return; }
  anim.t = t; juno.apply(evalPose(anim)); juno.root.position.set(0, 0, 4); juno.root.rotation.y = Math.PI * 0.85;
  if (juno.skin) { juno.skin.u.uTime.value = t; juno.glow('spindle', 1.2 + 0.4 * Math.sin(t * 4)); juno.glow('accent', 1); }
  const f = juno.root.position;
  camera.position.set(f.x + 1.6, 1.75, f.z - 3.1); camera.lookAt(f.x, 1.05, f.z);
  world.update(dt, { x: f.x, y: 0, z: f.z } as any);
  post.render(dt);
  if (pending) {
    // the frame just drawn is the one the room falls away from
    const form = pending; pending = null; state.playing = form;
    cine.play(form, canvas, () => { state.played.push(form); state.playing = null; mark(); if (queue.length) setTimeout(() => go(queue.shift()!), 900); });
  }
}
requestAnimationFrame(frame);
function go(form: string) { sfx.start(); if (!cine.active) pending = form; }

const menu = document.getElementById('menu')!;
const btns: Record<string, HTMLButtonElement> = {};
for (const f of CINE_FORMS) { const b = document.createElement('button'); b.textContent = CINES[f].name; b.onclick = () => go(f); menu.appendChild(b); btns[f] = b; }
{ const b = document.createElement('button'); b.textContent = 'PLAY ALL'; b.onclick = () => { queue = CINE_FORMS.slice(1); go(CINE_FORMS[0]); }; menu.appendChild(b); }
const small = document.createElement('small'); small.textContent = 'In the game each one plays the first time Juno becomes that form (settings: P panel). Skip: Enter, Esc, X or a click.'; menu.appendChild(small);
function mark() { for (const f of CINE_FORMS) btns[f].classList.toggle('seen', cineSettings.seen(f)); menu.style.display = cine.active ? 'none' : 'flex'; }
mark();
setInterval(() => { menu.style.display = cine.active || pending ? 'none' : 'flex'; }, 200);

ready.then(() => {
  const g = gltfs.get('human'); const d = MODELS.human;
  if (g) juno.useSkin(g, { channels: d.channels, colors: d.colors, outlineW: d.outlineW, rim: HERO_RIM, rimK: 0.35 });
  for (const f of CINE_FORMS) cine.preload(f);
  state.ready = true;
  if (Q.get('all') === '1') { queue = CINE_FORMS.slice(1); setTimeout(() => go(CINE_FORMS[0]), 1500); }
  else if (Q.get('form') && Q.get('auto') === '1') setTimeout(() => go(Q.get('form')!), 1500);
});
declare global { interface Window { __cine: any; __juno: any } }
// the capture hook (tools/gpu_capture.py records the game's master bus through __juno.audioTap)
window.__juno = { ready: true, audioTap: () => (sfx.tap ? sfx.tap.stream : null) };
window.__cine = { start: () => { sfx.start(); return !!sfx.ctx; }, state, go, cine, settings: cineSettings, perf: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }) };
