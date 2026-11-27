// Roster reveal: each character on a clay plinth. Black silhouette first (the silhouette rule), then lit, a turntable
// turn in its idle, then its authored clips (run, strings, super, hit, knock-down and get-up) with their glows driven
// as the game drives them. Juno transforms into each form with the in-game transformation effect.
//   reveal.html?set=forms|enemies|NAME[,NAME]&clips=1&turn=1
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RIGS } from './anim/rigs.ts';
import type { Rig } from './anim/rigs.ts';
import { NEXT_RIGS } from './anim/rigs_next.ts';
import { ENEMY_RIGS, enemyPose } from './view/enemies.ts';
import { evalPose, ctx0 } from './anim/poses.ts';
import { gaitCycle } from './anim/gait.ts';
import type { AnimCtx, Pose } from './anim/poses.ts';
import { nextPose, NEXT_CLIPS } from './anim/poses_next.ts';
import { MOVES, moveTotal, FORM_NAME } from './sim/moves.ts';
import type { FormId } from './sim/moves.ts';
import { CharView } from './view/character.ts';
import { loadModel } from './view/skin.ts';
import { MODELS, HERO_RIM } from './view/models.ts';
import { FX } from './view/fx.ts';
import { TransformFX } from './view/transform_fx.ts';
import { Sfx } from './audio/sfx.ts';
import { Trails } from './view/trails.ts';
import { Post } from './view/post.ts';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
// (step 6 review) the step-6 rig plus the step-5b albedo lift washed everything out (Juno's charcoal jacket read light
// grey, BRAWNSTONE's basalt near white): exposure down from 1.05, hemisphere and environment down. ?exposure= to judge.
const Q0 = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = +(Q0.get('exposure') || 0.78); renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 200);
const post = new Post(renderer, scene, camera, Q.get('quality') || 'web');
// (step 5) the realistic models are physically based: a dim studio environment gives their metal and leather something to reflect
// (step 6) brighter: the owner said step 5 was far too dark; a studio environment at full strength plus a three-point rig below
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6;
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#15181b'); gr.addColorStop(0.55, '#2a2e33'); gr.addColorStop(0.85, '#40454b'); gr.addColorStop(1, '#4a4f55');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
}
const silBg = new THREE.Color('#f1e9da');
// key (warm white, shadows), fill (cool, from the camera's other side), rim (neutral white from behind); no green light any more
const hemi = new THREE.HemisphereLight('#c9d2dc', '#3a352f', 0.8); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3e4', 3.2); sun.position.set(6, 12, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
{ const sc = sun.shadow.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -5; sc.right = sc.top = 5; sc.near = 1; sc.far = 40; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; }
scene.add(sun);
const fill = new THREE.DirectionalLight('#cfdcff', 1.1); fill.position.set(-8, 4, 7); scene.add(fill);
const back = new THREE.DirectionalLight('#ffffff', 2.4); back.position.set(-6, 6, -9); scene.add(back);
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.3, 64), new THREE.MeshStandardMaterial({ color: '#3a3c3e', roughness: 0.8 }));
plinth.position.y = -0.15; plinth.receiveShadow = true; scene.add(plinth);
const trim = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.05, 8, 80), new THREE.MeshBasicMaterial({ color: new THREE.Color('#1f8f55') })); trim.rotation.x = Math.PI / 2; trim.position.y = 0.0; scene.add(trim);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: '#26282a', roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.3; floor.receiveShadow = true; scene.add(floor);
const fx = new FX(scene);
const tfx = new TransformFX(scene, fx);

// ------------------------------------------------------------------ the cast
const ALL_RIGS: Record<string, Rig> = { ...RIGS, ...NEXT_RIGS, ...ENEMY_RIGS } as Record<string, Rig>;
const NAMES: Record<string, string> = { ...FORM_NAME, uturn: 'U-TURN', hangtime: 'HANGTIME', airmail: 'AIRMAIL', hound: 'GLOSS HOUND', varnisher: 'VARNISHER', shell: 'SHELLBACK KEEPER' };
const CAPTION: Record<string, string> = {
  human: 'Juno, 15. Spiked ink hair, a split-tail jacket, the clay Spindle on his left wrist.',
  brawn: 'A Ttek mason of living basalt. Its mortar seams fill with green as Spark builds; bastion shoulders vent heat.',
  onetwo: 'A Stomat\'ri duellist. Rank tallies cut in the shoulder, bound fists, a bone striking plate that heats as it focuses.',
  rush: 'A Rheolite relay runner. Living fluid that sets into smoked glass at speed; a token for every leg it has run.',
  uturn: 'A Brachin alchemist-gunner. It fights back to back: a twin boiler fires over its shoulders. Reagent vials, guild cowl.',
  hangtime: 'A Peripatan line-dancer from the canopy cities. Glue glands at the wrists, a bead for every line crossed.',
  airmail: 'A Velai sky courier. The courier\'s seal on its chest, message tubes, a sail-mantle and two mast sails.',
  hound: 'Lacquer construct. Cracked oxblood-black lacquer seamed in gold; the seams glow until the coat is broken.',
  varnisher: 'Lacquer sprayer. A glowing varnish tank on its back and a spray-arm.',
  shell: 'Halcyon guard robot. Gunmetal shell, a cold visor, a front shield that blocks until it is broken.',
};
const SETS: Record<string, string[]> = { forms: ['human', 'brawn', 'onetwo', 'rush', 'uturn', 'hangtime', 'airmail'], enemies: ['hound', 'varnisher', 'shell'] };
const set = (Q.get('set') || 'forms');
const cast = SETS[set] || set.split(',');
const views: Record<string, CharView> = {};
const ui = document.getElementById('ui')!;
const sticker = document.getElementById('sticker')!, cap = document.getElementById('cap')!, clipEl = document.getElementById('clip')!;

async function loadAll() {
  const need = new Set([...cast, 'human']);
  for (const n of need) {
    const v = new CharView(ALL_RIGS[n], { mark: false }); views[n] = v; v.setVisible(false); scene.add(v.root);
    const def = MODELS[n];
    try { const g = await loadModel(def.file); v.useSkin(g, { channels: def.channels, colors: def.colors, ps: def.ps, inner: def.inner, spec: def.spec, albedo: def.albedo, outlineW: def.outlineW, rim: n === 'hound' || n === 'varnisher' ? '#ffcf7a' : n === 'shell' ? '#bff3ee' : HERO_RIM, rimK: n === 'hound' || n === 'varnisher' ? 0.6 : 0.35 }); }
    catch (e) { console.warn('model', n, e); }
    v.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }
}

// ------------------------------------------------------------------ poses for each clip
type Seg = { who: string; kind: 'sil' | 'turn' | 'clip' | 'tf'; dur: number; clip?: string; label?: string };
const anim: AnimCtx = ctx0('human');
function playablePose(f: FormId, clip: string, fr: number, t: number): Pose {
  Object.assign(anim, ctx0(f), { t });
  if (clip === 'idle') return evalPose(anim);
  if (clip === 'run') { Object.assign(anim, { speed: f === 'rush' ? 10 : f === 'brawn' ? 5 : 6.5, phase: (() => { const v = f === 'rush' ? 10 : f === 'brawn' ? 5 : 6.5; return t * 2 * Math.PI * v / gaitCycle(f as FormId, v); })(), rush: f === 'rush' ? Math.min(1, t * 0.6) : 0 }); return evalPose(anim); }
  if (clip === 'hit') { Object.assign(anim, { state: 'hitstun', stateT: fr }); return evalPose(anim); }
  if (clip === 'down') { const left = Math.max(0, 70 - fr); Object.assign(anim, { state: 'down', stateT: fr, downLeft: fr < 30 ? 99 : left < 16 ? left : 17 }); if (fr >= 30 && left >= 16) anim.downLeft = left; return evalPose(anim); }
  if (clip === 'transform') { Object.assign(anim, { state: 'transform', tfT: fr }); return evalPose(anim); }
  // a string: play each move through its frames
  let k = fr;
  for (const id of clip.split('+')) {
    const m = MOVES[id], n = moveTotal(m);
    if (k < n) { Object.assign(anim, { state: 'move', move: m, mf: k, air: !!m.air }); return evalPose(anim); }
    k -= n;
  }
  return evalPose(anim);
}
const STRINGS: Record<string, [string, string][]> = {
  human: [['h_L1+h_L2+h_L3', 'L-L-L: snap kick, back kick, spin kick'], ['h_H', 'H: shoulder barge'], ['h_S', 'S: tide-hook pull']],
  brawn: [['b_L1+b_L2+b_L3', 'L-L-L: jab, jab, overhead clap'], ['b_L1+b_L2+b_LLH', 'L-L-H: ground-scoop launcher'], ['b_H', 'H: haymaker'], ['b_AL1+b_AL2+b_AH', 'air L-L-H: claps, body-slam spike'], ['b_FIN', 'Finisher: Topple'], ['b_SUP', 'Super: Demolition Day']],
  onetwo: [['o_L1+o_L2+o_L3', 'L-L-L: jab, jab, snap'], ['o_L1+o_L2+o_LLH', 'L-L-H: rising snap'], ['o_H1+o_H2+o_H3', 'H-H-H: charged snaps'], ['o_FIN', 'Finisher: Pop'], ['o_SUP', 'Super: Bubble Barrage']],
  rush: [['r_L1+r_L2+r_L3+r_L4+r_L5', 'L x5: the accelerating flurry'], ['r_L1+r_L2+r_LLH', 'L-L-H: hardened uppercut'], ['r_H', 'H: splash slam'], ['r_S', 'S: Seep'], ['r_FIN', 'Finisher: Set Stone'], ['r_SUP', 'Super: Gridlock']],
};
function enemyFake(kind: string, state: string, st: number, atk: string | null, speed: number): any {
  return { kind, state, st, b: { vx: 0, vz: speed, yaw: 0 }, atk: atk ? { id: atk, windup: atk === 'charge' ? 36 : atk === 'glob' ? 30 : atk === 'lunge' ? 20 : 14 } : null, dizzy: 0, shield: true, coat: 1 };
}
const ECLIPS: Record<string, { name: string; len: number; f: (fr: number, t: number) => any }[]> = {
  hound: [{ name: 'run', len: 100, f: () => enemyFake('hound', 'chase', 0, null, 6) }, { name: 'lunge: wind-up, bite', len: 50, f: (fr) => fr < 20 ? enemyFake('hound', 'windup', fr, 'lunge', 0) : enemyFake('hound', 'attack', fr - 20, 'lunge', 0) },
    { name: 'launched, lands, gets up', len: 90, f: (fr) => fr < 30 ? enemyFake('hound', 'air', fr, null, 0) : fr < 60 ? enemyFake('hound', 'down', fr - 30, null, 0) : enemyFake('hound', 'getup', fr - 60, null, 0) }],
  varnisher: [{ name: 'walk', len: 100, f: () => enemyFake('varnisher', 'chase', 0, null, 3) }, { name: 'lacquer glob', len: 60, f: (fr) => fr < 30 ? enemyFake('varnisher', 'windup', fr, 'glob', 0) : enemyFake('varnisher', 'attack', fr - 30, 'glob', 0) },
    { name: 'knocked down, gets up', len: 90, f: (fr) => fr < 30 ? enemyFake('varnisher', 'air', fr, null, 0) : fr < 60 ? enemyFake('varnisher', 'down', fr - 30, null, 0) : enemyFake('varnisher', 'getup', fr - 60, null, 0) }],
  shell: [{ name: 'walk, shield up', len: 100, f: () => enemyFake('shell', 'chase', 0, null, 2.5) }, { name: 'shield bash', len: 50, f: (fr) => fr < 22 ? enemyFake('shell', 'windup', fr, 'bash', 0) : enemyFake('shell', 'attack', fr - 22, 'bash', 0) },
    { name: 'charge (unblockable)', len: 70, f: (fr) => fr < 36 ? enemyFake('shell', 'windup', fr, 'charge', 0) : enemyFake('shell', 'attack', fr - 36, 'charge', 0) },
    { name: 'guard broken', len: 60, f: () => ({ ...enemyFake('shell', 'broken', 0, null, 0), shield: false }) }],
};

const segs: Seg[] = [];
const clips = Q.get('clips') !== '0', turn = Q.get('turn') !== '0';
for (const n of cast) {
  if (n !== 'human' && SETS.forms.includes(n) && turn) segs.push({ who: n, kind: 'tf', dur: 1.3 });
  if (turn) { segs.push({ who: n, kind: 'sil', dur: 1.0 }); segs.push({ who: n, kind: 'turn', dur: 6.0 }); }
  if (!clips) continue;
  if ((RIGS as any)[n]) {
    segs.push({ who: n, kind: 'clip', clip: 'run', dur: 2.2, label: 'run' });
    for (const [c, l] of STRINGS[n] || []) { const fr = c.split('+').reduce((a, id) => a + moveTotal(MOVES[id]), 0); segs.push({ who: n, kind: 'clip', clip: c, dur: fr / 60 + 0.4, label: l }); }
    segs.push({ who: n, kind: 'clip', clip: 'hit', dur: 0.8, label: 'hit' }); segs.push({ who: n, kind: 'clip', clip: 'down', dur: 1.5, label: 'knock-down, get-up' });
  } else if (NEXT_CLIPS[n]) { for (const c of NEXT_CLIPS[n].slice(1)) segs.push({ who: n, kind: 'clip', clip: c.name, dur: c.len / 60 + 0.3, label: c.name }); }
  else if (ECLIPS[n]) { for (const c of ECLIPS[n]) segs.push({ who: n, kind: 'clip', clip: c.name, dur: c.len / 60 + 0.3, label: c.name }); }
}
const total = segs.reduce((a, s) => a + s.dur, 0);

// ------------------------------------------------------------------ playback
let segI = -1, segT = 0, shown = '', spin = 0, done = false, tfFired = false, tfBurst = false;
function show(n: string) { if (shown === n) return; if (shown) views[shown].setVisible(false); shown = n; views[n].setVisible(true); }
function poseFor(n: string, s: Seg, t: number, fr: number) {
  const v = views[n];
  if ((RIGS as any)[n]) {
    const p = s.kind === 'clip' ? playablePose(n as FormId, s.clip!, fr, t) : playablePose(n as FormId, 'idle', 0, t);
    v.apply(p);
    drive(n, s, fr, t);
  } else if ((NEXT_RIGS as any)[n]) {
    const np = nextPose(n, s.kind === 'clip' ? s.clip! : 'idle', fr, t);
    v.apply(np.pose);
    if (v.skin) { for (const [k, e] of Object.entries(np.extra)) v.skin.pose(k, e[0], e[1], e[2]); v.skin.u.uWave.value = np.wave; v.skin.u.uBillow.value = np.billow; v.skin.u.uRun.value = np.glow.run ?? -1; for (const [k, g] of Object.entries(np.glow)) if (k !== 'run') v.glow(k, g); }
  } else {
    const c = s.kind === 'clip' ? ECLIPS[n].find((x) => x.name === s.clip)! : null;
    const e = c ? c.f(fr, t) : enemyFake(n, 'idle', 0, null, 0);
    const ph = t * (e.b.vz > 4 ? 14 : 8);
    v.apply(enemyPose(e, e.b.vz > 0 ? ph : 0, t, e.st));
    if (v.skin) { v.glow('eye', 1); v.glow('edge', 0.5); v.glow('tank', 0.6 + 0.3 * Math.sin(t * 5)); v.glow('nozzle', e.state === 'windup' ? 1.5 : 0.3); v.skin.vis('shield', e.shield !== false); v.glow('shield', e.state === 'windup' && e.atk?.id === 'charge' ? 1 + Math.sin(t * 30) : 0.2); }
  }
}
/** the glows the game drives, shown going through their range */
function drive(n: string, s: Seg, fr: number, t: number) {
  const v = views[n]; if (!v.skin) return;
  const cyc = 0.5 + 0.5 * Math.sin(t * 1.3);
  if (n === 'human') { v.glow('spindle', 1.2 + 0.4 * Math.sin(t * 4)); v.glow('notch', 1.0); v.glow('accent', 0.9 + 0.25 * Math.sin(t * 2.2)); v.glow('eye', 0.6); }
  if (n === 'brawn') { v.glow('window', 0.25 + 0.9 * cyc); v.glow('door', 0.6 + 0.8 * cyc); v.glow('chimney', s.kind === 'clip' && /H|FIN|SUP/.test(s.clip!) ? 1.6 : 0.2); v.glow('seam', v.skin?.pbr ? 0.45 + 0.9 * cyc : 0.0); }
  if (n === 'onetwo') { const hot = s.kind === 'clip' && fr % 22 > 8 && fr % 22 < 16; v.glow('knuckle', hot ? 2.4 : 0.6 + 0.4 * cyc); v.glow('mood', 0.7 + 0.5 * cyc); v.glow('eye', 1.0); v.glow('fan', s.clip === 'o_FIN' ? 2 : 0.4); }
  if (n === 'rush') { const sp = s.clip === 'run' ? Math.min(1, fr / 80) : s.kind === 'clip' ? 0.7 : cyc * 0.3; v.skin.u.uSpeed.value = sp; v.skin.u.uMelt.value = 1 - sp; v.glow('core', 0.4 + 2.6 * sp); v.glow('eye', 0.8 + sp); v.glow('stripe', 0.3 + 2.4 * sp); }
  // RUSH HOUR's splash tail swings behind it
  if (n === 'rush') { v.skin.pose('tail2', Math.sin(t * 6) * 0.2, Math.sin(t * 4) * 0.4, 0); v.skin.pose('tail3', Math.sin(t * 6 - 1) * 0.3, Math.sin(t * 4 - 1) * 0.5, 0); }
  if (n === 'onetwo') { const fl = s.clip === 'o_FIN' ? 1 : 0; for (let i = 0; i < 5; i++) v.skin.pose('fan' + i, -0.2 * fl, 0, (i - 2) * 0.18 * fl); }
}

// ------------------------------------------------------------------ sound (step 3: the reveal clips were silent)
const sfx = new Sfx();
const MAT: Record<string, 'brick' | 'club' | 'goo' | 'kick'> = { human: 'kick', brawn: 'brick', onetwo: 'club', rush: 'goo' };
/** fire the sounds whose frame falls in (f0, f1] of the current segment */
function sounds(s: Seg, f0: number, f1: number) {
  if (!sfx.ok()) return;
  const at = (f: number) => f > f0 && f <= f1;
  const n = s.who;
  if (s.kind === 'sil' && at(42)) sfx.ui();
  if (s.kind === 'tf') { if (at(18)) sfx.transform(n as FormId, true); return; }
  if (s.kind !== 'clip') return;
  if ((RIGS as any)[n]) {
    const form = n as FormId;
    if (s.clip === 'run') { const per = form === 'rush' ? 9 : form === 'brawn' ? 22 : 15; if (f1 > 0 && Math.floor(f1 / per) !== Math.floor(Math.max(0, f0) / per)) sfx.step(form); return; }
    if (s.clip === 'hit') { if (at(2)) sfx.phit(); return; }
    if (s.clip === 'down') { if (at(3)) sfx.phit(); if (at(24)) sfx.land(form, -12); return; }
    let base = 0;
    for (const id of s.clip!.split('+')) {
      const m = MOVES[id]; if (!m) continue;
      const kind = m.hits[0]?.kind || 'light';
      if (at(base + 1)) sfx.whoosh(kind, form);
      for (const h of m.hits) if (at(base + m.startup + h.at)) sfx.hit(h.kind, MAT[form]);
      if (m.kind === 'super' && at(base + 1)) sfx.transform(form, false);
      base += moveTotal(m);
    }
    return;
  }
  // the next forms and the enemies: a swing at the start, an impact where the clip name says so
  if (at(2)) sfx.whoosh(/super|slam|bash|charge|bite|lunge/.test(s.clip!) ? 'heavy' : 'light', n === 'uturn' || n === 'hangtime' ? 'brawn' : 'rush');
  if (/bite|lunge/.test(s.clip!) && at(26)) sfx.hit('light', 'lacquer' as any);
  if (/glob/.test(s.clip!) && at(31)) sfx.fire();
  if (/bash/.test(s.clip!) && at(24)) sfx.shieldClang();
  if (/charge/.test(s.clip!) && at(10)) sfx.telegraph(true);
  if (/guard broken/.test(s.clip!) && at(2)) sfx.guardBreak();
  if (/launched|knocked/.test(s.clip!)) { if (at(2)) sfx.hit('launcher', 'lacquer' as any); if (at(32)) sfx.land('human', -12); }
  if (/run|walk/.test(s.clip!) && f1 % 14 < f0 % 14) sfx.step('human');
}
let lastFr = -1;

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = 1 / 60; // fixed: the capture records what is drawn, frame by frame
  if (done) return;
  if (segI < 0 || segT >= segs[segI].dur) {
    segI++; segT = 0; tfFired = tfBurst = false;
    if (segI >= segs.length) { done = true; (window as any).__reveal.done = true; return; }
    const s = segs[segI]; show(s.kind === 'tf' ? 'human' : s.who);
    if (s.kind !== 'tf') { sticker.textContent = NAMES[s.who] + (s.kind === 'sil' ? '' : ''); sticker.style.setProperty('--c', HEROC[s.who] || '#39ff88'); cap.textContent = s.kind === 'clip' ? '' : CAPTION[s.who]; clipEl.textContent = s.label || (s.kind === 'turn' ? 'idle, turntable' : ''); }
    sticker.style.opacity = s.kind === 'sil' || s.kind === 'tf' ? '0' : '1';
    if (s.kind === 'turn') spin = 0;
  }
  const s = segs[segI]; segT += dt;
  const t = now / 1000, fr = Math.floor(segT * 60);
  if (segT <= dt * 1.01) lastFr = -1;
  sounds(s, lastFr, fr); lastFr = fr;
  // silhouette: black shape on a bright backdrop, then the lights come up
  const sil = s.kind === 'sil' ? (segT < 0.7 ? 1 : 1 - (segT - 0.7) / 0.3) : 0;
  scene.background = sil > 0.5 ? silBg : bgTex;
  plinth.visible = trim.visible = floor.visible = sil < 0.5;
  for (const v of Object.values(views)) if (v.skin) { v.skin.u.uSil.value = sil; v.skin.u.uTime.value = t; }
  if (s.kind === 'tf') {
    const to = s.who, v = views.human;
    const ctrl = 15 / 60, tot = 24 / 60;
    if (!tfFired && segT > 0.3) { tfFired = true; const sp = new THREE.Vector3(0, -0.16, 0); v.joints.foreL.localToWorld(sp); tfx.start(ctrl, tot, HEROC[to], 1.46, ALL_RIGS[to].height, new THREE.Vector3(0, 0, 0), sp); }
    const tfT = tfFired ? (segT - 0.3) * 60 : 0;
    poseFor('human', { who: 'human', kind: 'clip', clip: tfFired ? 'transform' : 'idle', dur: 1 }, t, tfT);
    if (tfFired && !tfBurst && segT - 0.3 >= ctrl) { tfBurst = true; tfx.burst(new THREE.Vector3()); show(to); post.impact(3); views.human.skin?.setAura(0); }
    views.human.skin?.setAura(tfFired && !tfBurst ? 1.7 : 0, MODELS[to]?.aura);
    if (tfBurst) { views[to].skin?.setAura(Math.max(0.3, 1.8 - (segT - 0.3 - ctrl) * 1.6), MODELS[to]?.aura); poseFor(to, { who: to, kind: 'turn', dur: 1 }, t, 0); const k = Math.min(1, (segT - 0.3 - ctrl) / 0.18); views[to].root.scale.setScalar(0.75 + 0.25 * (1 - Math.pow(1 - k, 3)) + Math.sin(k * Math.PI) * 0.12); views[to].skin?.flash(tfx.bodyFlash() * 1.2, HEROC[to]); }
    else views.human.skin?.flash(tfx.cover() * 1.5, HEROC[to]);
  } else {
    views[s.who].root.scale.setScalar(1);
    views[s.who].skin?.flash(0);
    views[s.who].skin?.setAura(s.kind === 'clip' && /SUP/.test(s.clip || '') ? 1.3 : s.kind === 'clip' && /FIN/.test(s.clip || '') ? 0.8 : 0, MODELS[s.who]?.aura);
    poseFor(s.who, s, t, fr);
  }
  if (s.kind === 'turn') spin += dt * (Math.PI * 2 / 6.0);
  const v = views[shown];
  v.root.rotation.y = s.kind === 'turn' ? spin : s.kind === 'sil' ? Math.PI / 2 : -0.6;
  // camera frames the character's height
  // (step 3) the frame also grows to keep the highest joint in view (BRAWNSTONE's fists overhead went out of the top)
  let topY = 0; v.root.updateMatrixWorld(true);
  for (const j of Object.values(v.joints)) { j.getWorldPosition(tmpTop); topY = Math.max(topY, tmpTop.y); }
  const hRig = Math.max(1.3, ALL_RIGS[shown].height), wide = shown === 'hangtime' || shown === 'airmail' || shown === 'hound' ? 1.25 : 1;
  const want = Math.max(hRig, topY + 0.45 * Math.max(0.5, hRig / 3.4));
  frameH = segT < dt * 1.5 || frameH === 0 ? want : frameH + (Math.max(want, frameH * 0.995) - frameH) * 0.25;
  const h = frameH, dist = h * 2.05 * wide + 1.0, lookY = h * 0.5;
  camera.position.set(Math.sin(0.25) * dist, lookY + h * 0.16, Math.cos(0.25) * dist);
  camera.lookAt(0, lookY, 0);
  // RUSH HOUR's motion trails stream back while it runs and strikes (it runs in place here, so the old points drift back)
  if (views.rush) {
    const on = shown === 'rush' && s.kind === 'clip' && s.clip !== 'hit' && s.clip !== 'down';
    const sp = s.clip === 'run' ? Math.min(1, fr / 50) : 0.8, rv = views.rush; rv.root.updateMatrixWorld(true);
    const back = new THREE.Vector3(Math.sin(rv.root.rotation.y), 0, Math.cos(rv.root.rotation.y)).multiplyScalar(-(s.clip === 'run' ? 9 : 3) * sp * dt);
    rushTrails.update([rv.joints.head.localToWorld(new THREE.Vector3(0, 0.32, -0.46)), rv.joints.handL.localToWorld(new THREE.Vector3(0, -0.06, 0)), rv.joints.handR.localToWorld(new THREE.Vector3(0, -0.06, 0)),
      rv.joints.footL.localToWorld(new THREE.Vector3(0, 0.18, -0.26)), rv.joints.footR.localToWorld(new THREE.Vector3(0, 0.18, -0.26)), rv.joints.tail.localToWorld(new THREE.Vector3(0, 0.13, -0.5))], on ? sp : 0, camera, back);
  }
  tfx.update(dt, new THREE.Vector3());
  fx.update(dt, new THREE.Vector3());
  post.render(dt);
}
const bgTex = scene.background as THREE.Texture;
const tmpTop = new THREE.Vector3(); let frameH = 0;
const rushTrails = new Trails(6, new THREE.Color('#d8ffe6'), new THREE.Color('#39ff88'), 0.075); scene.add(rushTrails.mesh);
// (step 4) name-tag edges: each form's own green; the enemies keep gold, oxblood and a cold steel
const HEROC: Record<string, string> = { human: '#39ff88', brawn: '#7dff4a', onetwo: '#2dffb0', rush: '#b6ff3a', uturn: '#3dffa0', hangtime: '#22e07a', airmail: '#a8ffcf', hound: '#d8a84a', varnisher: '#c0303a', shell: '#9fc9c2' };
function resize() { renderer.setSize(innerWidth, innerHeight, false); post.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let fpsN = 0, fpsT0 = performance.now(), fpsV = 0;
const info = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, progs: renderer.info.programs?.length, fps: fpsV });
(window as any).__reveal = { ready: false, done: false, total, segs: segs.length, info };
// the capture tool's hook (no sound on this page)
(window as any).__juno = { ready: false, audioTap: () => (sfx.tap ? sfx.tap.stream : null), start: () => { if (!started) { started = true; if (Q.get('sound') !== '0') sfx.start(); requestAnimationFrame(frame); } return total; }, done: () => done, info };
let started = false;
/** draw one picture of one character (for the contact-sheet tool): clip '' = idle */
(window as any).__juno.pose = (who: string, clip: string, fr: number, yaw: number, sil = 0, zoom = 1) => {
  show(who); const seg: Seg = { who, kind: clip ? 'clip' : 'turn', dur: 1, clip };
  for (const v of Object.values(views)) if (v.skin) { v.skin.u.uSil.value = sil; v.skin.u.uTime.value = fr / 60; }
  scene.background = sil > 0.5 ? silBg : bgTex; plinth.visible = trim.visible = floor.visible = sil < 0.5;
  views[who].root.scale.setScalar(1); poseFor(who, seg, fr / 60 + 1, fr); views[who].root.rotation.y = yaw;
  // zoom > 1 closes in on the upper body and face (the contact sheet's close-up mode)
  const h = Math.max(1.3, ALL_RIGS[who].height), dist = (h * 2.6 + 1.2) / zoom, ly = h * (0.5 + 0.32 * (1 - 1 / zoom));
  camera.position.set(Math.sin(0.25) * dist, ly + h * 0.22 / zoom, Math.cos(0.25) * dist); camera.lookAt(0, ly, 0);
  sticker.style.opacity = '0'; cap.textContent = ''; clipEl.textContent = who + ' ' + (clip || 'idle');
  post.render(1 / 60); return info();
};
const tick = () => { fpsN++; const n = performance.now(); if (n - fpsT0 > 1000) { fpsV = fpsN * 1000 / (n - fpsT0); fpsN = 0; fpsT0 = n; } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
loadAll().then(() => { if (Q.get('sound') !== '0') sfx.start(); (window as any).__reveal.ready = true; (window as any).__juno.ready = true; ui.style.display = 'block'; renderer.compile(scene, camera); if (Q.get('autostart') !== '0') (window as any).__juno.start(); });
