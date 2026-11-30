// JUNO: Destroyer of the Universe. Phase 0 grey-box combat prototype: the training yard.
import { narratorGate } from './narrator/gate';
import * as THREE from 'three';
import { FORM_DEFS } from './sim/formdefs.ts';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sim, ARENA } from './sim/sim.ts';
import { Trails } from './view/trails.ts';
import { Post } from './view/post.ts';
import type { SimEvent, EKind, Enemy } from './sim/sim.ts';
import { Clock } from './sim/clock.ts';
import { FORM_NAME, STATS, FORMS, perForm } from './sim/moves.ts';
import type { FormId, HitKind } from './sim/moves.ts';
import { RIGS } from './anim/rigs.ts';
import type { Rig } from './anim/rigs.ts';
import { evalPose, ctx0 } from './anim/poses.ts';
import type { AnimCtx } from './anim/poses.ts';
import { playerCtx } from './anim/ctx.ts';
import { CharView } from './view/character.ts';
import { ENEMY_RIGS, enemyPose, houndCycle } from './view/enemies.ts';
import { FX } from './view/fx.ts';
import { TransformFX } from './view/transform_fx.ts';
import { loadModel } from './view/skin.ts';
import { MODELS, HERO_RIM } from './view/models.ts';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KICK } from './view/kick.ts';
import { buildWorld } from './view/world.ts';
import { Sfx } from './audio/sfx.ts';
import { Input } from './input/input.ts';
import { Hud, HERO } from './ui/hud.ts';
import { DEMOS, runDemo } from './demo.ts';
import { setupTouch } from './ui/touch.ts';
import { PowersView } from './view/powers_view.ts';
import { resetYard } from './sim/powers.ts';
import { MOVES, STARTERS } from './sim/moves.ts';
import { Runner, LEVELS, TRIALS } from './sim/campaign.ts';
import { StoryView } from './view/story_view.ts';
import { KnotsScreen } from './ui/knots.ts';
import { campaignBot } from './campaign_bot.ts';
import { Vfx } from './view/vfx.ts';
import { TransformCine, cineSettings, cineTestSession } from './view/transform_cine/cine.ts';
import { NO_INPUT } from './sim/sim.ts';
import { parseCheat, jumpTo, ffStep, FF_KEEP, CHEAT_WORD } from './sim/cheats.ts';
import type { CheatOpts } from './sim/cheats.ts';
import { CheatMenu, CodeWatcher, cornerTaps } from './ui/cheat_menu.ts';
import { Hitboxes, FreeCam } from './view/debug_draw.ts';
import { t as tr } from './ui/i18n.ts';
import { CALM, PAINT, TWOS } from './ui/look.ts';
import { HAZE } from './view/paint.ts';
import { BrushTitle } from './ui/brush_title.ts';

const Q = new URLSearchParams(location.search);
// (test cheats) `?cheat=<word>` (src/sim/cheats.ts) starts a test session: it is marked on screen and keeps its own save keys
const cheatQ = parseCheat(Q);
let cheat: CheatOpts = cheatQ ?? {}, cheatOn = !!cheatQ;
let storyBot: (() => import('./sim/sim.ts').InputFrame) | null = null;
function cheatSession() { if (!cheatOn) { cheatOn = true; } KnotsScreen.prefix = 'juno.cheat.'; cineTestSession(); cheatMenu?.markSession(); }
if (cheatOn) { KnotsScreen.prefix = 'juno.cheat.'; cineTestSession(); }
const quality = Q.get('quality') || 'web';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'ultra' ? 2 : quality === 'mobile' ? 1 : 1.25));
renderer.shadowMap.enabled = quality !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = new URLSearchParams(location.search).get('ui') === 'full' ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping; // (quality reset) AgX: highlights roll off to white instead of skewing to saturated yellow and cyan renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 400);
const post = new Post(renderer, scene, camera, quality);
// finishers and supers: the cinematic impact by default, the two-tone ink frame as an option (?impact=ink)
post.style = Q.get('impact') === 'ink' ? 'ink' : 'cine';

const sim = new Sim(Number(Q.get('seed') || 2026));
// (campaign) story mode: ?story=1-1 (or 1-2, 1-3); &bot=1 lets the autopilot play it (recordings)
const storyId = Q.get('story'); const story = storyId && [...LEVELS, ...TRIALS].some((l) => l.id === storyId) ? new Runner(sim, storyId) : null;
const startWave: { kind: EKind; x: number; z: number }[] = [{ kind: 'hound', x: -3, z: -2 }, { kind: 'varnisher', x: 5, z: -8 }, { kind: 'shell', x: 2, z: -4 }];
if (!story && Q.get('enemies') !== '0') sim.wave(Q.get('wave') ? JSON.parse(Q.get('wave')!) : startWave);
if (Q.get('passive') === '1') { sim.settings.passive = true; for (const e of sim.enemies) e.passive = true; }
// (powers) boxes a power can make or break (the rubble gate, stone walls, rafts) are drawn by the powers view, not the level
const allBoxes = sim.boxes; sim.boxes = story ? [] : allBoxes.filter((b) => !b.dyn);
// (campaign) region 1 is Storm Night (src/view/env/storm.ts): 1-1 the storm on the ferry, 1-2 at its height over Kiln Row,
// 1-3 breaking over the chimneys before dawn
const world = buildWorld(scene, sim, story ? story.lv.world : Q.get('level') || 'kilnworks', quality, { storm: !!story || Q.get('storm') === '1', site: story?.lv.id === '1-2' ? 'yard' : story?.lv.id === '1-3' ? 'break' : (Q.get('level') || 'kilnworks') === 'kilnworks' && Q.get('storm') === '1' ? 'yard' : '' }); renderer.toneMappingExposure = world.exposure;
sim.boxes = allBoxes;
const fx = new FX(scene);
const tfx = new TransformFX(scene, fx);
const sfx = new Sfx();
if (world.storm) world.storm.onThunder = (d, k) => sfx.thunder(d, k);
const hud = new Hud();
const input = new Input(canvas);
const clock = new Clock(sim);
const opts = { reduceShake: Q.get('shake') === '0', reduceFlash: false };
{ const go = document.querySelector('#title .go'); if (go?.textContent) go.textContent = tr(go.textContent); } // (the title prompt in the chosen language)
// (powers) the world furniture and effects of every power; RUSH HOUR's afterimages are aura-only copies of its model
const pview = new PowersView(scene, sim, fx, sfx, hud, () => { if (!gltfs.has('rush')) return null; const v = new CharView(RIGS.rush, {}); skinView(v, 'rush'); return v.skin ? v : null; }, (k) => { cam.trauma = Math.min(1, cam.trauma + k * (opts.reduceShake ? 0.3 : 1)); });

// (vfx) every move's own composition of layers (src/view/vfx.ts), on top of the shared hit feedback
const vfx = new Vfx(scene, fx, post, quality === 'mobile' || quality === 'low', (k) => { cam.trauma = Math.min(1, cam.trauma + k * (opts.reduceShake ? 0.3 : 1)); }, (n) => { if (!opts.reduceFlash) post.impact(n); }, (x, y, z) => project(x, y, z)); vfx.cam = camera;
// ------------------------------------------------------------------ characters
const pv = {} as Record<FormId, CharView>;
const rushTrails = new Trails(6, new THREE.Color('#d8ffe6'), new THREE.Color('#39ff88'), 0.075);
const TR_PTS = [new THREE.Vector3(0, 0.32, -0.46), new THREE.Vector3(0, -0.06, 0), new THREE.Vector3(0, 0.18, -0.26), new THREE.Vector3(0, 0.13, -0.5)];
scene.add(rushTrails.mesh);
const smear = new Trails(4, new THREE.Color('#d8ffe6'), new THREE.Color('#39ff88'), 0.1); scene.add(smear.mesh);
const smearPrev = Array.from({ length: 4 }, () => new THREE.Vector3());
for (const f of FORMS) { pv[f] = new CharView(RIGS[f], { mark: true }); scene.add(pv[f].root); pv[f].setVisible(f === 'human'); }
const ev = new Map<number, { v: CharView; phase: number; glint: boolean; fade: number }>();
// the Blender models: the primitives stand in until each one has loaded (Q art=0 keeps the primitives)
const gltfs = new Map<string, GLTF>();
const useArt = Q.get('art') !== '0';
function skinView(v: CharView, key: string) {
  const g = gltfs.get(key), d = MODELS[key]; if (!g || !d || v.skin) return;
  v.useSkin(g, { channels: d.channels, colors: d.colors, ps: d.ps, inner: d.inner, spec: d.spec, albedo: d.albedo, outlineW: d.outlineW * (v.opts.outlineW ? 1.25 : 1), rim: v.opts.rim ?? d.rim ?? HERO_RIM, rimK: v.opts.rimK ?? 0.35 });
}
// (campaign) the story's people and bosses, each their own model (tools/art/real/people.py), loaded with the level
const PERSON_RIG: Record<string, Rig> = { hakka: RIGS.brawn, ixa: RIGS.onetwo, oreth: RIGS.uturn, ennis: RIGS.airmail, sevh: ENEMY_RIGS.varnisher };
const STORY_MODELS: Record<string, string[]> = { '1-1': ['ennis', 'alpha'], '1-2': ['hakka', 'ixa', 'brack'], '1-3': ['oreth', 'corr', 'sevh', 'kite'] };
const artReady = useArt ? Promise.all([...FORMS, 'hound', 'varnisher', 'shell', ...(story ? STORY_MODELS[story.lv.id] ?? [] : [])].map((k) => loadModel(MODELS[k].file).then((g) => { gltfs.set(k, g); if (k === 'human') gltfs.set('statue', g); }).catch((e) => console.warn('model', k, e)))).then(() => {
  for (const f of Object.keys(pv) as FormId[]) skinView(pv[f], f);
  for (const r of ev.values()) skinView(r.v, (r.v.rig.form as string));
}) : Promise.resolve();
// (transform cinematics) the first time Juno becomes a form, its full cinematic plays (src/view/transform_cine), then the
// short in-game transformation as before. The game is paused while it plays. ?cine=0 never, ?cine=1 also under scripted demos.
const cine = new TransformCine({ renderer, post, sfx, quality, env: scene.environment, name: (f) => FORM_NAME[f as FormId] ?? f.toUpperCase(),
  make: (key, rig) => { if (!gltfs.has(key)) return null; const v = new CharView(PERSON_RIG[key] ?? RIGS[rig as FormId] ?? RIGS.human, {}); skinView(v, key); return v.skin ? v : null; } });
let cinePending: string | null = null;
// (quality reset) the calm look plays the transformation in the world, in the storm, without the stylised film (?cine=1 brings it back)
const cineOk = (to: string) => Q.get('cine') !== '0' && (!CALM || Q.get('cine') === '1') && (input.script === null || Q.get('cine') === '1') && gltfs.has(to) && gltfs.has('human') && cine.wants(to);
const anim: AnimCtx = ctx0('human');
let lastRootSay = -9999;
let shownForm: FormId = 'human', popT = 1, runPhase = 0, lastStepPhase = 0;
const prev = { x: 0, y: 0, z: 0 }, cur = { x: 0, y: 0, z: 0 };
const eprev = new Map<number, { x: number; y: number; z: number }>();

/** (campaign) a lacquered person: Juno's model under a glossy oxblood shell with gold edging (the Lacquer's colours) */
function lacquerView(v: CharView) { v.skin?.faceOff();
  if (!v.skin) { (v as any).lacq = false; return; }
  v.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && (m as any).isMeshStandardMaterial) { m.color.set('#4a1216'); m.roughness = 0.08; m.metalness = 0.35; m.roughnessMap = null; m.metalnessMap = null; m.emissive?.set('#1a0505'); m.needsUpdate = true; } });
  (v as any).lacq = true;
}
function syncEnemies() {
  for (const e of sim.enemies) if (!ev.has(e.id)) {
    // readability next to a 3.4 m form: a warm rim light and a thicker ink line on the dark Lacquer bodies, and a ground ring
    const v = new CharView(ENEMY_RIGS[e.kind], e.kind === 'shell' ? { rim: '#bff3ee', rimK: 0.35, outlineW: 0.024, xray: '#bff3ee' } : { rim: '#ffcf7a', rimK: 0.75, outlineW: 0.03, xray: '#ffcf7a' });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: 0.14, depthWrite: false, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.scale.setScalar(e.b.r * 1.25); ring.renderOrder = 2; ring.visible = !CALM; v.root.add(ring); (v as any).ring = ring;
    skinView(v, e.boss && MODELS[e.boss] ? e.boss : e.kind); if (e.kind === 'statue') lacquerView(v);
    scene.add(v.root); ev.set(e.id, { v, phase: Math.random() * 6, glint: false, fade: 1 });
  }
  for (const [id, r] of ev) if (!sim.enemies.find((e) => e.id === id)) { scene.remove(r.v.root); ev.delete(id); }
}
syncEnemies();

// bubbles (1-2), globs (Varnisher), set-mud traps (RUSH HOUR): drawn straight from sim state
// (q3a on the GPU: 1-2's bubbles were still mint glowing balls) a lit soap film: pale water, a thin-film sheen, a faint back face
const bubbleMat = new THREE.MeshPhysicalMaterial({ color: '#d6ecff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [180, 520], clearcoat: 1, clearcoatRoughness: 0.03, emissive: '#5f8fb8', emissiveIntensity: 0.12, depthWrite: false });
const bubbleRim = new THREE.MeshBasicMaterial({ color: '#8fc4ff', transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false });
const bubbles: THREE.Mesh[] = []; for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), bubbleMat); m.add(new THREE.Mesh(new THREE.SphereGeometry(1.08, 16, 12), bubbleRim)); m.visible = false; scene.add(m); bubbles.push(m); }
const globMat = new THREE.MeshStandardMaterial({ color: '#2a0d10', roughness: 0.1, emissive: '#c0303a', emissiveIntensity: 0.6 });
const globs: THREE.Mesh[] = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), globMat); m.visible = false; scene.add(m); globs.push(m); }
const trapMat = new THREE.MeshStandardMaterial({ color: '#c8d8c0', roughness: 0.25, transparent: true, opacity: 0.92 });
const traps: THREE.Mesh[] = []; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.08, 28), trapMat); m.visible = false; m.receiveShadow = true; scene.add(m); traps.push(m); }
// dizzy stars (thread knots orbiting the head)
const starMat = new THREE.MeshBasicMaterial({ color: '#b6ff3a', toneMapped: false });
const stars: THREE.Mesh[] = []; for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(new THREE.TorusKnotGeometry(0.06, 0.02, 32, 6), starMat); m.visible = false; scene.add(m); stars.push(m); }

// ------------------------------------------------------------------ camera
// (step 6) lower and closer than step 5 (faces and bodies must read in play): pitch 0.34 -> 0.17 rad, each form ~25% closer
const cam = { face: 0, faceHold: 0, focus: new THREE.Vector3(0, 1, 6), yaw: Math.PI, pitch: 0.17, dist: 3.6, pos: new THREE.Vector3(0, 3, 10), look: new THREE.Vector3(),
  kick: new THREE.Vector3(), wide: 0, wideK: 0, roll: 0, tilt: 0, fovT: -1, fovK: { deg: 0, inF: 6, outF: 14 }, trauma: 0, orbit: 0, orbitDur: 0, orbitDir: 1, faceDir: 1, pullK: 1 };
const WIDE_SUPER = new Set(['brawn', 'airmail', 'uturn', 'hangtime', 'rush']);
const DIST: Record<FormId, number> = perForm((f) => FORM_DEFS[f].cam[0]);
const SHOULDER: Record<FormId, number> = perForm((f) => FORM_DEFS[f].cam[1]);
function nearestFoe(r: number): Enemy | null { let best: Enemy | null = null, bd = r; for (const e of sim.enemies) { if (e.state === 'dead' || e.kind === 'statue') continue; const d = Math.hypot(e.b.x - sim.p.b.x, e.b.z - sim.p.b.z); if (d < bd) { bd = d; best = e; } } return best; }
/** first hit (0..1) of the segment a->b against the yard's boxes and its fence */
function rayBoxes(a: THREE.Vector3, b: THREE.Vector3, skipLow = false): number {
  let best = 1;
  const boxes: [number, number, number, number, number, number][] = sim.boxes.filter((x) => x.kind !== 'stone' && x.kind !== 'ramp' && (!skipLow || x.top > 3.2 || x.bottom !== undefined)).map((x) => [x.x0 - 0.15, (x.bottom ?? 0) - 0.15, x.z0 - 0.15, x.x1 + 0.15, x.top + 0.15, x.z1 + 0.15]);
  const W = ARENA + 0.6; boxes.push([-W - 1, 0, W - 0.6, W + 1, 2.7, W + 1], [-W - 1, 0, -W - 1, W + 1, 2.7, -W + 0.6], [W - 0.6, 0, -W - 1, W + 1, 2.7, W + 1], [-W - 1, 0, -W - 1, -W + 0.6, 2.7, W + 1]);
  const d = [b.x - a.x, b.y - a.y, b.z - a.z], o = [a.x, a.y, a.z];
  for (const bx of boxes) {
    let t0 = 0, t1 = 1, ok = true;
    for (let i = 0; i < 3 && ok; i++) {
      const lo = bx[i], hi = bx[i + 3];
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo || o[i] > hi) ok = false; continue; }
      let ta = (lo - o[i]) / d[i], tb = (hi - o[i]) / d[i]; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) ok = false;
    }
    if (ok && t0 > 0 && t0 < best) best = t0;
  }
  return best;
}
/** (quality reset) the first point (0..1) of the segment a->b where a lens would come within 0.35 m of any level box,
 *  power-made rock included: the lens is a ball, not a point, so it never stops against a face with the near plane
 *  through it. A box the look point itself is inside the pad of (the hero hugging a wall) is tested with a thin pad. */
function lensClear(a: THREE.Vector3, b: THREE.Vector3): number {
  let best = 1; const d = [b.x - a.x, b.y - a.y, b.z - a.z], o = [a.x, a.y, a.z];
  const W = ARENA + 0.6, fence = [[-W - 1, 0, W - 0.6, W + 1, 2.7, W + 1], [-W - 1, 0, -W - 1, W + 1, 2.7, -W + 0.6], [W - 0.6, 0, -W - 1, W + 1, 2.7, W + 1], [-W - 1, 0, -W - 1, -W + 0.6, 2.7, W + 1]];
  const all = [...sim.boxes.map((x) => [x.x0, x.bottom ?? 0, x.z0, x.x1, x.top, x.z1]), ...fence];
  for (const q of all) {
    let pad = 0.35;
    if (o[0] > q[0] - pad && o[0] < q[3] + pad && o[1] > q[1] - pad && o[1] < q[4] + pad && o[2] > q[2] - pad && o[2] < q[5] + pad) pad = 0.04;
    let t0 = 0, t1 = 1, ok = true;
    for (let i = 0; i < 3 && ok; i++) {
      const lo = q[i] - pad, hi = q[i + 3] + pad;
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo || o[i] > hi) ok = false; continue; }
      let ta = (lo - o[i]) / d[i], tb = (hi - o[i]) / d[i]; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) ok = false;
    }
    if (ok && t0 > 0 && t0 < best) best = t0;
  }
  return best;
}
/** first hit (0..1) of the segment a->b against one box */
function rayBoxes1(a: THREE.Vector3, b: THREE.Vector3, x: { x0: number; x1: number; z0: number; z1: number; top: number; bottom?: number }): number {
  const bx = [x.x0 - 0.15, (x.bottom ?? 0) - 0.15, x.z0 - 0.15, x.x1 + 0.15, x.top + 0.15, x.z1 + 0.15], d = [b.x - a.x, b.y - a.y, b.z - a.z], o = [a.x, a.y, a.z];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (o[i] < bx[i] || o[i] > bx[i + 3]) return 1; continue; } let ta = (bx[i] - o[i]) / d[i], tb = (bx[i + 3] - o[i]) / d[i]; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return 1; }
  return t0 > 0 ? t0 : 1;
}
/** first hit (0..1) of the segment a->b against an upright cylinder */
function rayCyl(a: THREE.Vector3, b: THREE.Vector3, cx: number, cz: number, r: number, y0: number, y1: number): number {
  const dx = b.x - a.x, dz = b.z - a.z, fx = a.x - cx, fz = a.z - cz;
  const A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - r * r;
  if (C < 0) return 1; // the look point itself is inside (the player is next to the foe): no pull-in
  const disc = B * B - 4 * A * C; if (A < 1e-9 || disc < 0) return 1;
  const t = (-B - Math.sqrt(disc)) / (2 * A); if (t <= 0 || t >= 1) return 1;
  const y = a.y + (b.y - a.y) * t; return y >= y0 && y <= y1 ? t : 1;
}
function addKick(kind: HitKind, hx: number, hy: number, hz: number) {
  const k = KICK[kind], s = opts.reduceShake ? 0.25 : 1;
  const d = new THREE.Vector3(hx, hy, hz).sub(camera.position).normalize();
  cam.kick.addScaledVector(d, k.push * s);
  cam.roll += (Math.random() < 0.5 ? -1 : 1) * k.rollDeg * s * Math.PI / 180;
  if (k.tiltUpDeg) cam.tilt += k.tiltUpDeg * s * Math.PI / 180;
  if (k.fovDeg) { cam.fovT = 0; cam.fovK = { deg: k.fovDeg * s, inF: k.fovIn, outF: k.fovOut }; }
  cam.trauma = Math.min(1, cam.trauma + k.shake * s * 1.6);
}

// ------------------------------------------------------------------ events: sound, effects, camera
let rtTo: string | null = null, brawnHeat = 0, oneFan = 0;
// (painterly look) finishers: the brush title, debris held in the air (fxHang s), a low tilted camera (paintLow, decays) on heavy blows
const brush = PAINT ? new BrushTitle() : null;
let fxHang = 0, paintLow = 0, paintSide = 1, lastTwo = -1;
const FORM_SPARK: Record<FormId, string> = perForm((f) => FORM_DEFS[f].colour);
/** (review of the trial clip) an 8 cm form's sparks and streaks are sized for it: at a person's size, 60 cm from a lens on the
 *  cobbles, one Dew Lance was three white bars across the whole frame. Its big moves (the super, the flood, the finisher) are half size. */
const PINT_BIG = new Set(['p_SUP', 'p_S2', 'p_FIN', 'p_P3', 'p_E2']);
const PINT_VFX = (move: string) => (PINT_BIG.has(move) ? 0.5 : 0.28); // (big moves at full size: the finisher's rings swept the 0.44 m lens as full-frame bands, seen on the GPU)
function onEvent(e: SimEvent) {
  const p = sim.p;
  if (e.t === 'power' && MOVES[e.move] && MOVES[e.move].hits.length === 0) vfx.play(e.move, p.b.x, p.b.y + STATS[p.form].height * 0.5, p.b.z, [Math.sin(p.b.yaw), Math.cos(p.b.yaw)], p.form === 'pintsize' ? PINT_VFX(e.move) : 1);
  switch (e.t) {
    case 'swing': sfx.whoosh(e.kind, e.form); if (PAINT && ((MOVES[e.move]?.lunge ?? 0) >= 0.8 || e.kind === 'finisher' || e.kind === 'super')) post.speed(0.25); break;
    case 'hit': {
      const kind = e.kind as HitKind;
      if (!e.glance) vfx.play(e.move, e.x, e.y, e.z, [e.dx ?? 0, e.dz ?? 1], e.form === 'pintsize' ? PINT_VFX(e.move) : 1);
      sfx.hit(kind, sfx.matFor(e.form, e.enemy, e.glance), e.glance);
      if (e.glance) { fx.spark(e.x, e.y, e.z, 8, '#ffd27a', 5, { size: 0.02 }); hud.say('SLIDES OFF', '#ffd27a', 0.4); break; }
      const big = kind === 'finisher' || kind === 'super', heavy = big || kind !== 'light';
      const dir: [number, number, number] = [e.dx, 0.25, e.dz];
      // (GPU look) the generic hit burst is sized for people: on PINTSIZE's hits, seen from its 0.44 m camera, the pale ring
      // and the sparks covered the lower frame. Its own hits get the same scale as its moves' effects
      const vs = e.form === 'pintsize' ? PINT_VFX(e.move) : 1;
      if (!CALM) fx.spark(e.x, e.y, e.z, Math.ceil((heavy ? 26 : 12) * Math.max(0.4, vs)), FORM_SPARK[e.form as FormId], (heavy ? 11 : 7) * Math.max(0.4, vs), { dir, spread: 0.9, size: (heavy ? 0.05 : 0.035) * Math.max(0.4, vs), stretch: 1.5 });
      if (!CALM) fx.spark(e.x, e.y, e.z, heavy ? 10 : 5, '#fff3d6', (heavy ? 14 : 9) * Math.max(0.4, vs), { dir, spread: 0.5, size: 0.025 * Math.max(0.5, vs), life: 0.18 });
      // (quality reset) a hit throws rain water off the body instead of a ring and coloured sparks
      if (CALM) fx.spark(e.x, e.y, e.z, heavy ? 14 : 6, '#9aa4a8', heavy ? 4 : 2.5, { dir, spread: 1.2, size: 0.012, life: 0.35, g: 9 });
      else fx.ring(e.x, e.y, e.z, 0.15 * vs, (heavy ? 1.4 : 0.7) * vs, '#d8ffe6', heavy ? 0.22 : 0.14, false, camera);
      if (e.form === 'brawn' && heavy) brawnHeat = 1;
      if (e.form === 'onetwo' && big) oneFan = 1;
      if (e.form === 'brawn') fx.chunk(e.x, e.y, e.z, heavy ? 9 : 4, '#3a3835', heavy ? 5 : 3, 0.14, [e.dx, e.dz]);
      if (e.form === 'rush') fx.chunk(e.x, e.y, e.z, heavy ? 8 : 4, '#3b2c16', 4, 0.06, [-e.dx, -e.dz]);
      if (e.enemy === 'hound' || e.enemy === 'varnisher') fx.chunk(e.x, e.y, e.z, heavy ? 4 : 2, '#1a0f10', 3, 0.07);
      addKick(kind, e.x, e.y, e.z);
      const gs = e.form === 'pintsize' ? 0.2 : 1; // (PINTSIZE's ground ring at full size swept its low lens as green bands)
      if (big && !CALM) { if (!opts.reduceFlash) { const sp = project(e.x, e.y, e.z); if (post.style === 'ink') hud.impact(kind === 'super' ? 'invert' : 'white', 2, sp.x, sp.y); post.impact(2, sp.x / innerWidth, 1 - sp.y / innerHeight); } if (post.style === 'ink') hud.speedLines(0.3); fx.ring(e.x, 0.05, e.z, 0.5 * gs, 6 * gs, HERO[shownForm], 0.45, true); fx.puff(e.x, 0.1, e.z, 14, '#e8cfa8', 0.8 * gs, 5 * gs, 0.7, 0.4); }
      else if (kind === 'launcher') { fx.puff(e.x, 0.1, e.z, 8, '#e8cfa8', 0.5 * gs, 2.5 * gs, 0.5, 1.2); }
      if (PAINT && heavy) {
        // (painterly look) heavy blows drop the lens low and tilt it; finishers and supers also get the ink impact frames,
        // the move's name slashed across the frame, and shards that hang in the air for a moment
        paintLow = big ? 1 : Math.max(paintLow, 0.55); paintSide = Math.random() < 0.5 ? -1 : 1;
        if (big) {
          const sp = project(e.x, e.y, e.z);
          if (!opts.reduceFlash) post.ink(3, sp.x / innerWidth, 1 - sp.y / innerHeight);
          post.speed(0.35); fxHang = 0.4;
          const nm = MOVES[e.move]?.name; if (nm) brush?.show(nm.toUpperCase(), '#b6ff3a');
          const foeLacq = e.enemy === 'hound' || e.enemy === 'varnisher';
          fx.chunk(e.x, e.y, e.z, 16, foeLacq ? '#5a0a10' : '#3a3835', 7, 0.11, [e.dx, e.dz]);
          fx.spark(e.x, e.y, e.z, 10, '#d8ffe6', 7, { dir, spread: 1.0, size: 0.02, life: 0.5 });
        }
      }
      if (e.rtFin) hud.say('RETHREAD FINISHER', '#b6ff3a', 1.0);
      else if (kind === 'finisher') hud.say('FINISHER', '#b6ff3a', 0.9);
      break;
    }
    case 'crack': sfx.crack(); fx.chunk(e.x, e.y, e.z, 16, '#1a0f10', 5, 0.1); fx.spark(e.x, e.y, e.z, 14, '#c9a14a', 8); hud.say('COAT CRACKED', '#ffd27a', 0.7); break;
    case 'block': sfx.shieldClang(); fx.spark(e.x, e.y, e.z, 12, '#8a9096', 8, { size: 0.03 }); cam.trauma += 0.05; break;
    case 'guardbreak': if (PAINT && !opts.reduceFlash) { const sp = project(e.x, e.y, e.z); post.ink(2, sp.x / innerWidth, 1 - sp.y / innerHeight); } sfx.guardBreak(); fx.chunk(e.x, e.y, e.z, 14, '#3b4046', 6, 0.14); fx.ring(e.x, e.y, e.z, 0.2, 2.2, '#9fc9c2', 0.3, false, camera); hud.say('GUARD BREAK', '#9fc9c2', 0.9); cam.trauma += 0.2; break;
    case 'bounce': case 'wallbounce': case 'wallsplat': sfx.land('brawn', 12); fx.puff(e.x, Math.max(0.1, e.y), e.z, 10, '#e8cfa8', 0.6, 3, 0.5, 0.6); cam.trauma += 0.08; if (e.t === 'wallbounce') hud.say('WALL BOUNCE', '#f1e9da', 0.5); break;
    case 'land': fx.puff(e.x, 0.1, e.z, 8, '#e8cfa8', 0.55, 2.5, 0.5, 0.3); sfx.land('brawn', 8); break;
    case 'parry': sfx.parry(e.perfect); fx.ring(e.x, e.y, e.z, 0.2, e.perfect ? 2.4 : 1.2, e.perfect ? '#d8ffe6' : '#b6ff3a', 0.3, false, camera); fx.spark(e.x, e.y, e.z, e.perfect ? 30 : 14, '#b6ff3a', 10); hud.say(e.perfect ? 'PERFECT PARRY' : 'PARRY', '#b6ff3a', e.perfect ? 1.0 : 0.6); cam.trauma += 0.12; break;
    case 'pblock': sfx.block(); fx.spark(e.x, e.y, e.z, 6, '#f1e9da', 5); break;
    case 'bank': sfx.block(); sfx.pop(); fx.ring(e.x, e.y, e.z, 0.2, 1.0, '#2dffb0', 0.25, false, camera); hud.say(`BANKED x${e.n}`, '#2dffb0', 0.6); break;
    case 'bankspend': hud.say('BANKED SNAP', '#2dffb0', 0.5); break;
    case 'set': sfx.parry(false); hud.say('SET!', '#b6ff3a', 0.6); fx.spark(e.x, e.y, e.z, 16, '#b6ff3a', 8); break;
    case 'perfectdodge': sfx.dodge(true); hud.say('PERFECT DODGE', '#9dffc8', 0.8); break;
    case 'dodge': if (PAINT) post.speed(0.18); sfx.dodge(false); fx.puff(p.b.x, 0.1, p.b.z, 4, '#e8cfa8', 0.3, 1.5, 0.3, 0.2); break;
    case 'slide': sfx.dodge(false); break;
    case 'jump': case 'walljump': sfx.jump(); fx.puff(p.b.x, p.b.y + 0.05, p.b.z, 4, '#e8cfa8', 0.3, 1.2, 0.3, 0.2); break;
    case 'pland': sfx.land(e.form, e.v); if (e.v < -6) fx.puff(p.b.x, p.b.y + 0.05, p.b.z, e.form === 'brawn' ? 12 : 5, '#e8cfa8', e.form === 'brawn' ? 0.8 : 0.35, 2.5, 0.4, 0.2); if (e.form === 'brawn' && e.v < -6) cam.trauma += 0.15; break;
    case 'transform': {
      sfx.transform(e.to, e.full); hud.stick(e.name, HERO[e.to as FormId]);
      { const from = pv[shownForm], sp = shownForm === 'human' ? from.joints.foreL.localToWorld(new THREE.Vector3(0, -0.16, 0)) : null;
        tfx.start(e.ctrl / 60, e.len / 60, HERO[e.to as FormId], STATS[shownForm].height, STATS[e.to as FormId].height, new THREE.Vector3(cur.x, cur.y, cur.z), sp, !e.full); }
      if (e.to !== 'human' && cineOk(e.to)) cinePending = e.to;
      break;
    }
    case 'rethread': hud.stick(e.name, HERO[e.to as FormId]); sfx.transform(e.to, false); if (e.fin) { cam.orbit = 0; cam.orbitDur = 0.4; tfx.start(24 / 60, 24 / 60, HERO[e.to as FormId], STATS[p.form].height, STATS[e.to as FormId].height, new THREE.Vector3(cur.x, cur.y, cur.z), null, false); } else rtTo = e.to; break;
    case 'cocoon': tfx.start(8 / 60, 8 / 60, HERO[(rtTo || 'human') as FormId], STATS[p.form].height, STATS[(rtTo || p.form) as FormId].height, new THREE.Vector3(cur.x, cur.y, cur.z), null, true); break;
    case 'formed': popT = 0; tfx.burst(new THREE.Vector3(cur.x, cur.y, cur.z)); if (!e.rethread && !opts.reduceFlash) { post.ripple(0.5, 0.45, 0.8, 0.5, 0.5); post.chroma(0.12); } /* (was a three-frame negative of the whole picture on every transformation) */ fx.puff(p.b.x, 0.1, p.b.z, 10, '#e8cfa8', 0.6, 3, 0.4, 0.4); if (!e.rethread) fx.ring(p.b.x, 0.06, p.b.z, 0.5, 3.0, HERO[e.form as FormId], 0.35, true); break;
    case 'ring': sfx.ring(); cam.trauma += 0.1; break;
    case 'skip': break;
    case 'telegraph': sfx.telegraph(e.unblockable); break;
    case 'fire': sfx.fire(); if ((e.n ?? 1) > 1) { const q = sim.enemies.find((x) => x.id === e.id); if (q) fx.puff(q.b.x, q.b.y + 1, q.b.z, 10, q.boss === 'brack' ? '#ffcf8a' : '#5a1d22', 0.6, 2, 0.8, 0.5); } break;
    // (campaign bosses) a leap lands: a shock ring on the ground, dust, a crack, the camera jolts
    case 'shock': sfx.land('brawn', 16); sfx.hit('heavy', 'brick'); fx.ring(e.x, 0.06, e.z, 0.3, e.r, '#ffcf7a', 0.4, true); fx.puff(e.x, 0.2, e.z, 26, '#9c8a7a', 1.2, 3, 0.9, 0.4); vfx.decal('crack', e.x, e.z, e.r * 0.5); cam.trauma = Math.min(1, cam.trauma + 0.35); break;
    case 'eswing': { const q = sim.enemies.find((x) => x.id === e.id); if (q?.boss && q.atk?.spin) { fx.ring(q.b.x, q.b.y + 0.6, q.b.z, 0.4, q.atk.radius, q.boss === 'corr' ? '#e0b25a' : '#ff6a3a', 0.25, true); sfx.whoosh('heavy', 'brawn'); } if (q?.boss && q.atk?.unblockable && !q.atk.leap) { fx.ring(q.b.x, 0.06, q.b.z, 0.3, q.atk.radius + q.atk.reach, '#ff3a2a', 0.3, true); } break; }
    case 'shieldoff': sfx.guardBreak(); fx.chunk(e.x, 1.2, e.z, 30, '#3b4046', 8, 0.16); hud.say('THE SHIELD IS DOWN', '#ffb02a', 1.2); cam.trauma += 0.3; break;
    case 'splat': sfx.splat(); fx.puff(e.x, e.y, e.z, 5, '#5a1d22', 0.25, 2, 0.4, 0.2); break;
    case 'phit': sfx.phit(); hud.hurt(); cam.trauma = Math.min(1, cam.trauma + (e.kind === 'heavy' ? 0.35 : 0.18) * (opts.reduceShake ? 0.3 : 1)); fx.spark(e.x, e.y, e.z, 10, '#ff5a4a', 6); break;
    case 'rooted': if (sim.frame - lastRootSay > 600) { lastRootSay = sim.frame; hud.say('LACQUERED! Mash to break free', '#c0303a', 1.0); } else hud.say('LACQUERED', '#c0303a', 0.5); break;
    case 'unravel': hud.say(`UNRAVELLED: ${FORM_NAME[e.form as FormId]} frayed 30 s`, '#c9c9c9', 1.6); sfx.denied(); break;
    case 'denied': sfx.denied(); hud.say('THAT THREAD IS FRAYED', '#c9c9c9', 0.6); break;
    case 'nospark': sfx.denied(); hud.say('NEED 1 SPARK', '#c9c9c9', 0.5); break;
    case 'overheat': hud.say('CLUBS OVERHEATED', '#ff7a4a', 0.7); break;
    case 'dizzy': hud.say('STAGGERED', '#b6ff3a', 0.5); break;
    case 'ko': sfx.ko(); fx.chunk(e.x, e.y + 0.6, e.z, 18, e.kind === 'shell' ? '#3b4046' : '#1a0f10', 5, 0.11); fx.spark(e.x, e.y + 0.6, e.z, 20, '#c9a14a', 7); break;
    case 'pko': hud.say('KNOCKED DOWN', '#ff5a4a', 1.4); break;
    case 'pop': sfx.pop(e.big); fx.ring(e.x, e.y, e.z, 0.1, e.big ? 1.6 : 0.6, '#cfeaff', 0.18, false, camera); fx.spark(e.x, e.y, e.z, e.big ? 16 : 6, '#9fd4ff', 6, { size: 0.025 }); break;
    // (powers) the big area supers get a wide, high shot instead of the orbit (the orbit swung the camera into the tower)
    case 'super': cam.orbit = 0; if (WIDE_SUPER.has(e.form)) { cam.orbitDur = 0; cam.wide = 2.6; } else cam.orbitDur = 1.1; hud.say('SUPER', HERO[e.form as FormId], 1.0); break;
    case 'superhit': cam.trauma = Math.min(1, cam.trauma + 0.4); break;
    case 'trap': fx.puff(e.x, 0.1, e.z, 10, '#c8d8c0', 0.5, 3, 0.5, 0.5); break;
    case 'stuck': hud.say('SET IN MUD', '#c8d8c0', 0.5); break;
    case 'launch': break;
    case 'chase': fx.puff(p.b.x, 0.1, p.b.z, 6, '#e8cfa8', 0.4, 2, 0.4, 0.4); break;
    case 'riposte': hud.say('RIPOSTE', '#b6ff3a', 0.6); break;
    case 'lock': sfx.ui(); break;
    case 'mantle': case 'wallrun': sfx.jump(); break;
    case 'shieldup': break;
    case 'wallstun': sfx.shieldClang(); hud.say('CHARGED THE WALL', '#9fc9c2', 0.8); cam.trauma += 0.2; break;
  }
  pview.onEvent(e, sim, cur, pv[shownForm]);
}

// ------------------------------------------------------------------ training panel, touch, title
const panelActions: Record<string, () => void> = {
  'Spawn Gloss Hound': () => sim.spawn('hound', sim.p.b.x + 4, sim.p.b.z - 4),
  'Spawn Varnisher': () => sim.spawn('varnisher', sim.p.b.x - 6, sim.p.b.z - 8),
  'Spawn Shellback': () => sim.spawn('shell', sim.p.b.x, sim.p.b.z - 5),
  'Reset yard': () => { resetYard(sim); for (const e of sim.enemies) e.state = 'dead'; sim.enemies = []; sim.respawnQ = []; sim.wave(startWave); sim.p.hp = sim.p.hpMax; sim.p.warmth = sim.p.warmthMax; sim.p.spark = 5; sim.p.frayed = perForm(() => 0); sim.p.lockout = 0; },
  'Clear enemies': () => { sim.enemies = []; sim.lastWave = []; sim.respawnQ = []; },
  'Replay full transform beat': () => { sim.p.uses = perForm(() => 0); },
  'Play this form\'s transformation cinematic': () => { if (sim.p.form === 'human') return; hud.panel.style.display = 'none'; paused = false; cinePending = sim.p.form; },
  'Show every transformation cinematic again': () => { cineSettings.reset(); },
};
const toggles = {
  'Enemies passive (dummies)': { get: () => sim.settings.passive, set: (v: boolean) => { sim.settings.passive = v; for (const e of sim.enemies) e.passive = v; } },
  'Infinite Spark': { get: () => sim.settings.infiniteSpark, set: (v: boolean) => { sim.settings.infiniteSpark = v; } },
  'Warmth drains in combat': { get: () => sim.settings.warmthDrain, set: (v: boolean) => { sim.settings.warmthDrain = v; } },
  'Auto respawn': { get: () => sim.settings.autoRespawn, set: (v: boolean) => { sim.settings.autoRespawn = v; } },
  'Reduce camera shake': { get: () => opts.reduceShake, set: (v: boolean) => { opts.reduceShake = v; } },
  'Reduce flashing': { get: () => opts.reduceFlash, set: (v: boolean) => { opts.reduceFlash = v; fx.reduceFlash = v; } },
  'Music': { get: () => sfx.musicOn, set: (v: boolean) => { sfx.musicOn = v; } },
  'Transformation cinematic every time': { get: () => cineSettings.mode === 'always', set: (v: boolean) => { cineSettings.mode = v ? 'always' : 'first'; } },
  'Transformation cinematics off': { get: () => cineSettings.mode === 'off', set: (v: boolean) => { cineSettings.mode = v ? 'off' : 'first'; } },
};
hud.buildPanel(sim, panelActions, toggles);
let paused = false;
// (test cheats) the word or the pad sequence opens the test menu, on the title or in pause; on the title a key that could
// start the word waits a moment before it starts the game
const watcher = new CodeWatcher(() => { clearTimeout(titleWait); cheatMenu?.toggle(true); });
let titleWait = 0;
const narratorFirst = narratorGate(document.getElementById('title')!, Q); // MegaZroN's cold open before the title on a first visit
const startGame = () => { if (narratorFirst()) return; if (story) storyHold(); else begin(); };
input.onKey = (code) => {
  if (cheatMenu?.open) return;
  if (!started || paused) { if (watcher.push(code)) return; }
  if (!started) { if (holding) return; clearTimeout(titleWait); if (watcher.prefix()) titleWait = setTimeout(startGame, 1500) as unknown as number; else startGame(); return; }
  if (code === 'KeyP' || code === 'Escape' || code === 'PadStart') { const on = hud.panel.style.display === 'none'; hud.panel.style.display = on ? 'block' : 'none'; paused = on; if (on) document.exitPointerLock?.(); }
  if (code === 'KeyO') { hud.showFrame = !hud.showFrame; hud.frame.style.display = hud.showFrame ? 'block' : 'none'; }
  if (code === 'KeyM') sfx.musicOn = !sfx.musicOn;
  if (cam.orbitDur > 0 && code !== 'KeyP') cam.orbitDur = 0; // skip the super orbit
};
const title = document.getElementById('title')!;
let started = false;
function begin() { if (started) return; started = true; artReady.then(() => warmAll()); title.style.display = 'none'; sfx.start(); if (world.storm) sfx.rainBed(); for (const f of FORMS) if (f !== 'human') cine.preload(f); }
title.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.clientX < innerWidth * 0.12 && e.clientY < innerHeight * 0.12) return; /* the corner taps of the test menu */ startGame(); });
/** (glitch sweep) the first time a form, a foe, a cocoon or an effect was drawn, the frame stood still while its shaders were
 *  built and its textures went to the card (the opening transformation of 1-2 froze for 2.7 s on the capture). renderer.compile
 *  only sees what is visible, so here everything hidden is shown for the compile, with the lights left exactly as they are (the
 *  number of lights is part of every shader), then hidden again; the textures of everything in the scene are uploaded too. */
function warmAll() {
  const shown: THREE.Object3D[] = [], lightsOff: THREE.Object3D[] = [];
  const eff = (o: THREE.Object3D) => { for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) return false; return true; };
  scene.traverse((o) => { if ((o as THREE.Light).isLight && o.visible && !eff(o)) lightsOff.push(o); });
  scene.traverse((o) => { if (!o.visible && !(o as THREE.Light).isLight) { shown.push(o); o.visible = true; } });
  for (const l of lightsOff) l.visible = false;
  try {
    renderer.compile(scene, camera);
    const seen = new Set<THREE.Texture>();
    scene.traverse((o) => {
      const ms = (o as THREE.Mesh).material; if (!ms) return;
      for (const m of Array.isArray(ms) ? ms : [ms]) {
        for (const t of [...Object.values(m as unknown as Record<string, unknown>), ...Object.values((m.userData ?? {}) as Record<string, unknown>)]) {
          if (t && (t as THREE.Texture).isTexture && !(t as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture && (t as THREE.Texture).image && !seen.has(t as THREE.Texture)) { seen.add(t as THREE.Texture); try { renderer.initTexture(t as THREE.Texture); } catch { /* a texture that is not loaded yet uploads when it is drawn */ } }
        }
      }
    });
  } catch { /* the warm-up is a hint: the game runs without it */ }
  for (const o of shown) o.visible = false;
  for (const l of lightsOff) l.visible = true;
}
// (campaign) a story level holds on a black title card until the models, every voiced line and the shaders are loaded
// and a few frames have been drawn, so the cold open is never played to grey primitives or a hitch (step-8 clip note 2)
let holding = false;
async function storyHold() {
  if (started || holding || !story) return; holding = true;
  title.style.display = 'none';
  const hold = document.createElement('div');
  hold.style.cssText = 'position:fixed;inset:0;z-index:60;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#d8ffe6;font-family:system-ui,sans-serif;transition:opacity 1.4s;pointer-events:none';
  hold.innerHTML = `<div style="font:600 1.5vh system-ui;letter-spacing:.5em;color:#6f9a80">JUNO: DESTROYER OF THE UNIVERSE</div><div style="font:800 1.7vh system-ui;letter-spacing:.32em;color:#39ff88;margin-top:3vh">REGION 1 &middot; ${story.lv.region.toUpperCase()}</div><div style="font:900 7vh system-ui;letter-spacing:.08em;margin-top:.6vh">${story.lv.id} &nbsp;${story.lv.name.toUpperCase()}</div><div style="width:18vw;height:2px;background:#0f2a1a;margin-top:4vh"><div id="holdbar" style="height:100%;width:0;background:#39ff88;transition:width .3s"></div></div>`;
  document.body.appendChild(hold);
  const bar = hold.querySelector('#holdbar') as HTMLElement;
  const t0 = performance.now();
  sfx.start(); if (world.storm) sfx.rainBed();
  await artReady; bar.style.width = '45%';
  if (storyView) await Promise.race([storyView.preloadVoices(storyView.lineIds()), new Promise((r) => setTimeout(r, 9000))]);
  bar.style.width = '75%';
  if (cheat.at && cheat.at !== 'start') cheatJump(cheat.at);
  warmAll();
  await new Promise<void>((r) => { let n = 0; const f = () => { if (++n >= 40) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  bar.style.width = '100%';
  // hold the card at least 2.5 s (a title beat, not a flash)
  await new Promise((r) => setTimeout(r, Math.max(300, 2500 - (performance.now() - t0))));
  // (review of the 1-2 clip) the card fades out BEFORE play begins: the first transformation used to flash under the fading title
  hold.style.opacity = '0'; setTimeout(() => hold.remove(), 1600);
  await new Promise((r) => setTimeout(r, 1500)); // (the whole 1.4 s fade: at 1.1 s the title still showed faintly over the opening transformation of 1-2)
  // (review of the 1-2 clip) no level title over a transformation or a cutscene that comes in the first beats: the card has just shown it
  started = true; if (!(cheat.at && cheat.at !== 'start') && !story.lv.beats.slice(1, 4).some((b) => b.k === 'cut')) storyView?.showTitle(); // (a test jump starts mid-level: no level title over it)
}
if (Q.get('autostart') === '1') { if (story) storyHold(); else begin(); }
const touchOn = Q.get('touch') === '1' || matchMedia('(pointer: coarse)').matches;
if (touchOn) setupTouch(input, () => sim.p.spark >= sim.p.sparkMax, () => STARTERS[sim.p.form].P.map((id) => MOVES[id].name));

// ------------------------------------------------------------------ the loop
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); post?.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

function stepOnce() {
  if (paused || cine.active || cinePending) return;
  prev.x = sim.p.b.x; prev.y = sim.p.b.y; prev.z = sim.p.b.z;
  for (const e of sim.enemies) eprev.set(e.id, { x: e.b.x, y: e.b.y, z: e.b.z });
  const inp = freeCam.on && !input.script ? NO_INPUT : input.frame(cam.yaw, sim.frame);
  if (cheat.loom) sim.settings.infiniteSpark = true;
  sim.step(story?.cut ? NO_INPUT : inp);
  for (const e of sim.events) onEvent(e);
  if (story && storyView) { story.step(); for (const e of story.out) { storyView.onEvent(e); if (e.t === "guardbreak" || e.t === "shieldoff") onEvent(e); } story.out = []; }
  syncEnemies();
}

// (reels) a whole-game time scale for the slow-motion half of a best-attacks reel (window.__juno.timeScale)
let reelScale = 1;
/** (pacing checks) once a second: wall seconds : sim frame : story beat : frames per second : form (window.__juno.timeline()) */
const tline: string[] = [];
let last = performance.now(), tAcc = 0, frames = 0, fpsT = 0, fps = 60;
const tmpV = new THREE.Vector3(), tmpCur = new THREE.Vector3();
function project(x: number, y: number, z: number) { tmpV.set(x, y, z).project(camera); return { x: (tmpV.x * 0.5 + 0.5) * innerWidth, y: (-tmpV.y * 0.5 + 0.5) * innerHeight, vis: tmpV.z < 1 && tmpV.z > -1 }; }

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now; tAcc += dt;
  frames++; fpsT += dt; if (fpsT > 1) { fps = frames / fpsT; frames = 0; fpsT = 0; if (started && tline.length < 600) tline.push(`${Math.round(tAcc)}:${sim.frame}:${story ? story.i : -1}:${Math.round(fps)}:${sim.p.form}`); }
  // camera look (per real frame, so it stays smooth in slow-mo)
  input.pollPadKeys();
  const lk = input.takeLook(dt);
  if (freeCam.on) freeCam.look(lk.x, lk.y);
  else { cam.yaw -= lk.x; cam.pitch = Math.max(-0.15, Math.min(1.1, cam.pitch + lk.y)); }
  if (cine.active) { cine.frame(dt); return; }
  const alpha = started ? clock.advance(dt * reelScale, stepOnce) : 0;
  render(dt, alpha);
  // (transform cinematics) the frame just drawn is the room that falls away
  if (cinePending && !cine.active) { const f = cinePending; hud.root.style.opacity = '0'; cine.play(f, canvas, () => { cinePending = null; hud.root.style.opacity = '1'; }); if (!cine.active) cinePending = null; }
}

/** (step 3) a foe close to the camera fills the corner of a 55 degree view even when it is not in the way (step-2 clip 8: the
 *  Shellback's shield edge). Inside a clearance radius, measured from the foe AND from the front of a Shellback's shield,
 *  the camera rises over it (looking down past it) instead of only sliding sideways, which can slide it into the shield. */
function clearFoe(pos: THREE.Vector3, e: Enemy) {
  const pts: [number, number][] = [[e.b.x, e.b.z]];
  if (e.kind === 'shell') pts.push([e.b.x + Math.sin(e.b.yaw) * 0.9, e.b.z + Math.cos(e.b.yaw) * 0.9]);
  const D = e.b.r + (e.kind === 'shell' ? 3.4 : 1.8), top = e.b.y + e.b.h;
  for (const [x, z] of pts) {
    const d = Math.hypot(pos.x - x, pos.z - z);
    if (d < D) { const k = (D - d) / D; pos.y = Math.max(pos.y, pos.y + Math.min(1.2, top + 1.0 - pos.y) * Math.min(1, k * 1.6)); } // (lift capped: it used to end top-down)
  }
}

function render(dt: number, alpha: number) {
  const p = sim.p, b = p.b;
  cur.x = prev.x + (b.x - prev.x) * alpha; cur.y = prev.y + (b.y - prev.y) * alpha; cur.z = prev.z + (b.z - prev.z) * alpha;
  if (p.freeze > 0) { cur.x = b.x; cur.y = b.y; cur.z = b.z; }
  // which body is shown: the old body until the beat ends, then the new one pops in
  const want: FormId = p.form;
  if (want !== shownForm) { pv[shownForm].setVisible(false); shownForm = want; pv[shownForm].setVisible(true); }
  const v = pv[shownForm];
  const hs = Math.hypot(b.vx, b.vz);
  runPhase += (hs / Math.max(0.6, STATS[shownForm].height * 0.62)) * dt * (p.freeze > 0 ? 0 : sim.timeScale) * 1.6;
  playerCtx(sim, anim, shownForm, runPhase, alpha, tAcc);
  // (step 6) footsteps on the mocap gait phase (0 = left foot strike, pi = right)
  if (b.ground && hs > 1 && Math.floor(anim.phase / Math.PI) !== Math.floor(lastStepPhase / Math.PI)) sfx.step(shownForm);
  lastStepPhase = anim.phase;
  // (campaign) in a cutscene Juno acts: the shot's gesture, eye line and talk over the captured idle (src/anim/perform.ts)
  v.apply((story?.cut && storyView?.playerPose(shownForm, anim, tmpCur.set(cur.x, cur.y, cur.z))) || evalPose(anim));
  popT = Math.min(1, popT + dt / 0.18);
  const pop = popT < 1 ? 0.75 + 0.25 * (1 - Math.pow(1 - popT, 3)) + Math.sin(popT * Math.PI) * 0.12 : 1;
  v.root.scale.setScalar(pop);
  v.root.position.set(cur.x, cur.y, cur.z); v.root.rotation.y = b.yaw;
  // form-specific glow: BRAWNSTONE windows fill with Spark, 1-2 knuckles burn when it strikes, RUSH HOUR goes from goo to glass
  const sk = v.skin;
  if (sk) sk.u.uTime.value = tAcc;
  brawnHeat = Math.max(0, brawnHeat - dt * 1.2); oneFan = Math.max(0, oneFan - dt * 1.5);
  if (shownForm === 'brawn') { v.glow('window', 0.25 + 1.0 * (p.spark / p.sparkMax)); v.glow('door', 0.6 + 0.8 * (p.spark / p.sparkMax)); v.glow('chimney', 0.2 + 2.2 * brawnHeat); v.glow('seam', p.state === 'down' ? 1.6 : (v.skin?.pbr ? 0.2 + 0.45 * (p.spark / p.sparkMax) : 0));
    if (brawnHeat > 0.5 && Math.random() < 0.5) for (const sx of [1, -1]) { const c = v.joints.chest.localToWorld(new THREE.Vector3(sx * 0.7, 1.7, -0.2)); fx.spark(c.x, c.y, c.z, 1, '#ff8a3a', 2, { up: 2, size: 0.04, life: 0.5, g: -2 }); fx.puff(c.x, c.y, c.z, 1, '#c9b6a0', 0.35, 0.5, 0.8, 1.5); } }
  // (PINTSIZE) the orb's glow is the ammo count; the dew beads pulse while it harvests; the lance tip lights while a shot winds up
  if (shownForm === 'pintsize') { const hv = p.move?.id === 'p_P2', aim = !!p.move && (p.move.id === 'p_S' || p.move.id === 'p_SC' || p.move.id === 'p_H'); v.glow('orb', 0.1 + 0.05 * p.pw.orb + (hv ? 0.35 * Math.sin(tAcc * 18) ** 2 : 0)); v.glow('bead', hv ? 1.6 + Math.sin(tAcc * 22) : 0.5); v.glow('eye', 1.0); v.glow('tip', aim ? 2.6 : 0.3); }
  if (shownForm === 'onetwo' && sk) { const mood = p.combo > 6 ? '#ffffff' : p.combo > 2 ? '#cfeaff' : '#8fc4ff'; v.glow('mood', 0.6 + Math.min(1.2, p.combo * 0.1), mood); v.glow('eye', 1.0); v.glow('fan', 0.4 + oneFan * 2); for (let i = 0; i < 5; i++) sk.pose('fan' + i, -0.25 * oneFan, 0, (i - 2) * 0.2 * oneFan); }
  if (shownForm === 'onetwo') { const hot = p.move && p.mf >= p.move.startup - 3 && p.mf < p.move.startup + p.move.active + 4; v.glow('knuckle', p.overheat > 0 ? 1.2 : hot ? 2.2 : 0.5, p.overheat > 0 ? '#ff3a1a' : '#d8ffe6'); if (p.overheat > 0 && Math.random() < 0.3) fx.puff(cur.x, cur.y + 1.1, cur.z, 1, '#f1e9da', 0.18, 0.5, 0.6, 1.2); }
  if (shownForm === 'rush' && sk) { sk.u.uSpeed.value = p.speed; sk.u.uMelt.value = Math.max(0, 1 - p.speed * 2.5) * (hs < 0.5 ? 1 : 0.4); v.glow('eye', 0.8 + p.speed); v.glow('stripe', 0.3 + 2.4 * p.speed); const sw = Math.sin(tAcc * 7) * (0.2 + 0.3 * Math.min(1, hs / 8)); sk.pose('tail2', -0.3 * Math.min(1, hs / 8), sw, 0); sk.pose('tail3', -0.4 * Math.min(1, hs / 8), sw * 1.3, 0); }
  if (shownForm === 'rush') { v.glow('core', 0.5 + 2.5 * p.speed); for (const m of v.mats) if ((m.m as THREE.MeshStandardMaterial).roughness !== undefined) (m.m as THREE.MeshStandardMaterial).roughness = 0.85 - 0.75 * p.speed; if (p.speed > 0.6 && Math.random() < p.speed * 0.6) fx.spark(cur.x, cur.y + 0.9, cur.z, 1, '#c8d8c0', 3, { dir: [-Math.sin(b.yaw), 0.2, -Math.cos(b.yaw)], spread: 0.3, size: 0.02, g: 4 }); }
  // RUSH HOUR's motion trails: crest, hands, heels and tail draw orange ribbons at speed and in a dodge
  {
    const on = shownForm === 'rush' && p.state !== 'transform' && p.state !== 'cocoon';
    const k = on ? Math.max(Math.min(1, Math.max(0, p.speed - 0.15) * 1.6) * Math.min(1, hs / 3), p.state === 'dodge' ? 1 : 0) : 0;
    const jv = v.joints; v.root.updateMatrixWorld(true);
    rushTrails.update([jv.head.localToWorld(TR_PTS[0].clone()), jv.handL.localToWorld(TR_PTS[1].clone()), jv.handR.localToWorld(TR_PTS[1].clone()),
      jv.footL.localToWorld(TR_PTS[2].clone()), jv.footR.localToWorld(TR_PTS[2].clone()), jv.tail.localToWorld(TR_PTS[3].clone())], k, camera);
  }
  // (step 3 style) smears: hands and feet leave a short bright arc while a move is live; each limb by how fast it moves
  {
    const mv = p.move, live = !!mv && p.mf >= mv.startup - 3 && p.mf <= mv.startup + mv.active + 3;
    const jv = v.joints; v.root.updateMatrixWorld(true);
    const pts = [jv.handL.localToWorld(new THREE.Vector3(0, -0.08, 0)), jv.handR.localToWorld(new THREE.Vector3(0, -0.08, 0)), jv.footL.localToWorld(new THREE.Vector3(0, 0.05, 0.1)), jv.footR.localToWorld(new THREE.Vector3(0, 0.05, 0.1))];
    const wts = pts.map((q, i) => { const sp = smearPrev[i].distanceTo(q) / Math.max(1e-3, dt); smearPrev[i].copy(q); return Math.min(1, Math.max(0, sp - 3) / 6); });
    smear.width = STATS[shownForm].height * 0.07; smear.tail.set(MODELS[shownForm]?.aura || '#39ff88');
    smear.update(pts, live && p.freeze <= 0 && (!CALM || PAINT) ? 1 : 0, camera, undefined, wts); // (quality reset) no drawn smears
  }
  // (powers) U-TURN's tanks glow with the loaded reagent and its barrels with heat; HANGTIME's glue glands while a line is out;
  // AIRMAIL's sail edges while it flies
  if (shownForm === 'uturn') { const am = p.pw.ammo, live = p.move && p.move.form === 'uturn' && p.mf >= p.move.startup - 4 && p.mf < p.move.startup + p.move.active + 4; v.glow('tank', 1.0 + (live ? 1.6 : 0), am === 'steam' ? '#d8ffe6' : am === 'foam' ? '#f2fff4' : '#2dff7a'); v.glow('pipe', 0.3 + p.pw.heat * 0.45 + (p.pw.vent > 0 ? 1.5 : 0)); v.glow('jet', live ? 2.2 : 0.2); v.glow('eye', 1.0); }
  if (shownForm === 'hangtime') { const live = (p.move && p.move.form === 'hangtime' && p.mf >= p.move.startup - 3 && p.mf < p.move.startup + p.move.active + 6) || p.state === 'swing'; v.glow('glue', live ? 2.4 : 0.5 + (p.pw.armourT > 0 ? 1.2 : 0)); v.glow('spots', 0.6 + (live ? 1.2 : 0)); v.glow('eye', 1.0); }
  if (shownForm === 'airmail') { v.glow('edge', p.pw.flying ? 1.8 + 0.4 * Math.sin(tAcc * 6) : 0.6); v.glow('spark', p.move && p.move.form === 'airmail' ? 2.0 : 0.4); v.glow('eye', 1.0); }
  if (shownForm === 'human') { const tf = p.state === 'transform' ? 1 : 0; v.glow('spindle', 1.2 + 0.4 * Math.sin(tAcc * 4) + tf * 3); v.glow('notch', 1.0 + tf * 2.5); v.glow('accent', 0.9 + 0.25 * Math.sin(tAcc * 2.2) + (p.spark / p.sparkMax) * 0.6 + tf * 2.5); v.glow('eye', 0.5 + tf * 2.5); }
  // (step 3 style) the energy aura: flares through the transformation and on supers, a low burn when Spark is full
  if (sk) {
    const tfing = p.state === 'transform' || p.state === 'cocoon', mk = p.move?.kind;
    const ak = tfing ? 1.7 : popT < 1 ? 1.4 * (1 - popT) + 0.3 : mk === 'super' ? 1.3 : mk === 'finisher' ? 0.8 : p.spark >= p.sparkMax ? 0.35 : 0;
    // (step 5) the realistic models keep the shell aura for the transformation only; in play it is a faint edge
    sk.setAura(CALM ? (tfing ? ak * 0.4 : 0) : sk.pbr && !tfing ? ak * 0.3 : ak, MODELS[(p.tf?.to || shownForm) as string]?.aura || '#39ff88');
  }
  // the transformation: the old body fades into the cocoon's light, the new one bursts out with a flash
  const tfCol = HERO[(p.tf?.to || p.rt?.to || rtTo || shownForm) as FormId];
  // (was 1.0/0.8: with the cocoon's shell the body glowed white under the bloom)
  if (sk) v.flash(CALM ? tfx.cover() * 0.12 : Math.max(tfx.cover() * 0.55, tfx.bodyFlash() * 0.5), CALM ? '#7dffb0' : tfCol); else v.flash(p.state === 'transform' || p.state === 'cocoon' ? 0.6 : 0, tfCol);
  if (p.state === 'dodge' && Math.random() < 0.7) fx.puff(cur.x, cur.y + STATS[shownForm].height * 0.5, cur.z, 1, HERO[shownForm], 0.25 * Math.min(1, STATS[shownForm].height / 1.7), 0.2, 0.25, 0); // (sized by the body: PINTSIZE's dodge trail was a teal cloud over its 0.44 m lens, the cyan cloud seen on the GPU)

  // enemies
  let si = 0;
  for (const e of sim.enemies) {
    const r = ev.get(e.id); if (!r) continue;
    const pr = eprev.get(e.id) || e.b;
    const fr = e.freeze > 0 ? 1 : alpha;
    let x = pr.x + (e.b.x - pr.x) * fr, y = pr.y + (e.b.y - pr.y) * fr, z = pr.z + (e.b.z - pr.z) * fr;
    if (e.shake > 0 && e.freeze > 0) { // the victim shakes 2 px while frozen
      const px = 2 * (2 * camera.position.distanceTo(tmpV.set(x, y, z)) * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
      x += (Math.random() * 2 - 1) * px; z += (Math.random() * 2 - 1) * px; y += (Math.random() * 2 - 1) * px;
    }
    { const sp = Math.hypot(e.b.vx, e.b.vz); r.phase += (e.kind === 'hound' ? sp * Math.PI * 2 / houndCycle(sp) : sp * 2.2) * dt * (e.freeze > 0 ? 0 : 1); }
    { const pose = enemyPose(e, r.phase, tAcc, e.st);
      // (GPU look: a thrown boss turned over very fast between frames when a new hit restarted its air pose) in the air the body
      // turns at most 4 rad/s towards its pose; on the ground it takes the pose as it is
      const rr = r as any; if (e.state === 'air' && rr.pit !== undefined) { const d = pose.p - rr.pit, mx = 4 * dt; rr.pit += Math.max(-mx, Math.min(mx, d)); pose.p = rr.pit; } else rr.pit = pose.p;
      r.v.apply(pose); }
    r.v.root.position.set(x, y, z); r.v.root.rotation.y = e.b.yaw;
    { const ring = (r.v as any).ring as THREE.Mesh, tgt = e.id === p.target && p.locked || e.id === p.comboTarget && p.comboT > 0; // (review of the 1-1 clip) the ring under a boss was a thick gold hoop 1.7 times too big (the body's scale on top of its
      // radius) and always on: now a thin line, faint unless the foe is the target, and a boss only wears it while targeted
      ring.position.y = (0.03 - y) / (e.scale ?? 1); ring.scale.setScalar(e.b.r * 1.2 / (e.scale ?? 1)); ring.visible = !CALM && e.state !== 'dead' && (!e.boss || tgt); (ring.material as THREE.MeshBasicMaterial).opacity = tgt ? 0.5 : 0.14; (ring.material as THREE.MeshBasicMaterial).color.set(e.kind === 'shell' ? '#bff3ee' : '#ffcf7a'); }
    if (e.kind === 'statue' && !(r.v as any).lacq && r.v.skin) lacquerView(r.v);
    r.v.root.scale.setScalar(e.scale ?? 1);
    if (e.state === 'dead') { r.fade = Math.max(0, 1 - e.st / 60); r.v.root.scale.set(e.scale ?? 1, r.fade * (e.scale ?? 1), e.scale ?? 1); r.v.root.visible = r.fade > 0.02; }
    // telegraphs: a gold glint as the parry window opens; a red-gold pulse on unblockables
    const unbl = e.state === 'windup' && e.atk?.unblockable;
    if (e.hitFlash > 0) r.v.flash(e.hitFlash / 6 * 0.5, '#ffdcae'); // (review of the Brack fight: at 1.6 and white the rim light bloomed into white blotches over a faceted body; a brief warm edge now)
    else if (unbl && !CALM) r.v.flash(0.6 + 0.4 * Math.sin(tAcc * 30), Math.sin(tAcc * 30) > 0 ? '#ff3020' : '#b6ff3a');
    else r.v.flash(0);
    if (!CALM && e.state === 'windup' && e.atk && !e.atk.unblockable && e.atk.windup - e.st === 7 && !r.glint) { r.glint = true; fx.spark(x, y + e.b.h * 0.85, z, 10, '#d8ffe6', 4, { size: 0.03, life: 0.2 }); fx.ring(x, y + e.b.h * 0.85, z, 0.05, 0.5, '#b6ff3a', 0.15, false, camera); }
    if (e.state !== 'windup') r.glint = false;
    if (r.v.skin) { const k = r.v.skin; k.u.uTime.value = tAcc;
      if (e.kind === 'hound') { r.v.glow('edge', e.coat > 0 ? 0.6 : 0.05); r.v.glow('eye', e.state === 'dead' ? 0 : 1); }
      if (e.kind === 'kite') r.v.glow('eye', e.state === 'dead' ? 0 : e.state === 'windup' ? 1.5 + Math.sin(tAcc * 40) : 0.9);
      if (e.kind === 'varnisher') { r.v.glow('edge', 0.4); r.v.glow('eye', e.state === 'dead' ? 0 : 1); r.v.glow('tank', 0.6 + 0.3 * Math.sin(tAcc * 5)); r.v.glow('nozzle', e.state === 'windup' ? 1 + 1.5 * Math.min(1, e.st / 30) : 0.3); }
      if (e.kind === 'shell') { k.vis('shield', e.shield); r.v.glow('shield', e.state === 'windup' && e.atk?.unblockable ? 1.2 + Math.sin(tAcc * 30) : 0.25); r.v.glow('eye', e.state === 'broken' ? 0.1 : 1); r.v.glow('seam', e.state === 'broken' ? 0 : 0.6); }
    }
    if (e.kind === 'hound' && !r.v.skin) { for (const m of r.v.mats) if ((m.m as THREE.MeshStandardMaterial).roughness !== undefined) (m.m as THREE.MeshStandardMaterial).roughness = e.coat > 0 ? 0.12 : 0.95; r.v.glow('edge', e.coat > 0 ? 0.4 : 0.05); }
    if (e.kind === 'shell' && !r.v.skin) { r.v.glow('shield', e.shield ? 0.15 : 0); for (const m of r.v.meshes) if (m.parent?.name === 'foreL' && (m.geometry as THREE.BoxGeometry).parameters?.depth > 0.5) m.visible = e.shield; r.v.glow('eye', e.state === 'broken' ? 0.1 : 0.8); }
    if (e.dizzy > 0 && e.state !== 'dead') for (let k = 0; k < 3 && si < stars.length; k++, si++) { const a = tAcc * 4 + (k / 3) * Math.PI * 2; stars[si].visible = true; stars[si].position.set(x + Math.cos(a) * 0.4, y + e.b.h + 0.2, z + Math.sin(a) * 0.4); stars[si].rotation.set(a, a * 2, 0); }
  }
  for (; si < stars.length; si++) stars[si].visible = false;
  sim.bubbles.forEach((u, i) => { if (i >= bubbles.length) return; const m = bubbles[i]; m.visible = true; const left = (u.f - sim.frame) / 10, s = (u.big ? 0.5 : 0.2) * (1 + 0.15 * Math.sin(tAcc * 40)) * (left < 0.3 ? 1 + (0.3 - left) : 1); m.position.set(u.x, u.y, u.z); m.scale.setScalar(s); });
  for (let i = sim.bubbles.length; i < bubbles.length; i++) bubbles[i].visible = false;
  globs.forEach((m, i) => { const q = sim.projs[i]; m.visible = !!q; if (q) { m.position.set(q.x, q.y, q.z); m.scale.setScalar(1 + 0.15 * Math.sin(tAcc * 30)); } });
  traps.forEach((m, i) => { const t = sim.traps[i]; m.visible = !!t; if (t) { m.position.set(t.x, 0.04, t.z); m.scale.set(t.r, 1, t.r); } });
  v.root.updateMatrixWorld(true);
  pview.update(sim, dt, camera, v, (e) => ev.get(e.id)?.v ?? null);
  hud.padKeys = input.usingPad;

  // camera: over the shoulder; in a fight it frames the player and the foe together, so a big form never hides the enemy
  // (step 3) during a transformation the camera already frames the form that is coming (it was tight on the burst into BRAWNSTONE)
  const comingForm: FormId = p.state === 'transform' && p.tf ? p.tf.to : p.rt ? p.rt.to : shownForm;
  const h = STATS[comingForm].height;
  const target = new THREE.Vector3(cur.x, cur.y + (p.state === 'slide' ? 0.45 : h * (comingForm === 'brawn' ? 0.66 : 0.78)), cur.z);
  const lockT = p.locked ? sim.enemyById(p.target) : null;
  const foe = lockT || (p.comboT > 0 ? sim.enemyById(p.comboTarget) : null) || nearestFoe(9);
  if (lockT) { const ty = Math.atan2(lockT.b.x - cur.x, lockT.b.z - cur.z); let d0 = ty - cam.yaw; while (d0 > Math.PI) d0 -= 2 * Math.PI; while (d0 < -Math.PI) d0 += 2 * Math.PI; cam.yaw += d0 * Math.min(1, dt * 5); }
  // a big form never stands between the camera and the foe it is fighting: if the foe lines up behind the body, ease round
  if (foe && shownForm === 'brawn' && !lockT && cam.orbitDur <= 0) {
    let a = Math.atan2(foe.b.x - cur.x, foe.b.z - cur.z) - cam.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
    // the angle at which the foe clears BRAWNSTONE's shoulders and fists (1.6 m to the side) as seen from behind
    const need = Math.min(1.2, Math.atan2(1.6 + foe.b.r, Math.max(1, Math.hypot(foe.b.x - cur.x, foe.b.z - cur.z))));
    if (Math.abs(a) < need) cam.yaw -= (a >= 0 ? 1 : -1) * dt * 1.6 * (need - Math.abs(a)) / need;
  }
  if (cam.orbitDur > 0) { cam.orbit += dt; cam.yaw += dt * (Math.PI * 0.55) / cam.orbitDur * cam.orbitDir; if (cam.orbit >= cam.orbitDur) cam.orbitDur = 0; }
  let extra = 0;
  // (review of the f1 clip) an 8 cm form was a dot under a top-down camera: every lift here is sized for a person. A tiny form
  // keeps the lens at its own height just behind it, so foes tower over it; the view only tips up a little towards the foe
  const tiny = STATS[comingForm].height < 0.5;
  if (foe) { const fp = new THREE.Vector3(foe.b.x, foe.b.y + foe.b.h * 0.5, foe.b.z); const sep = fp.distanceTo(target); target.lerp(fp, tiny ? 0.08 : 0.35); extra = Math.min(tiny ? 0.3 : 2.0, Math.max(0, sep - 2.5) * 0.45); }
  cam.focus.lerp(target, Math.min(1, dt * 10));
  const distForm = comingForm;
  cam.wide = Math.max(0, cam.wide - dt); cam.wideK += ((cam.wide > 0 ? 1 : 0) - cam.wideK) * Math.min(1, dt * 3);
  // (q3a on the GPU: Cloudburst was a near-black frame) the orbit pull-in of 0.8 m took PINTSIZE's 0.44 m lens through its body to the far side: the pull-in and the wide shot scale with the form's own distance
  cam.dist += (DIST[distForm] + extra + (cam.orbitDur > 0 ? -0.8 * Math.min(1, DIST[distForm] / 4) : 0) + cam.wideK * 4.5 * Math.min(1, DIST[distForm] / 3) - cam.dist) * Math.min(1, dt * (distForm !== shownForm ? 10 : 3));
  // (step 6) the transformation is the one moment the hero stands still and the player has no control: the view (not the
  // input yaw) swings round to a three-quarter front view so the new form's face reads, then swings back behind
  const tfView = p.state === 'transform' || p.state === 'cocoon' || (p.rt !== null && p.rt.phase !== 'hand');
  // (review of the 1-3 clip) the swing went one way only: beside a wall it put the lens against the bricks of the form
  // growing out of Juno. As the transformation starts it now picks the side with the most room, or stays behind if neither has any
  if (tfView && cam.faceHold <= 0) {
    const room = (sg: number) => { const yw = cam.yaw + sg * 2.35, d = DIST[comingForm]; const lk = cam.focus, to = new THREE.Vector3(lk.x - Math.sin(yw) * d, lk.y + d * 0.2, lk.z - Math.cos(yw) * d); const lim = ARENA - 0.6; return Math.min(rayBoxes(lk, to, true), Math.abs(to.x) > lim || Math.abs(to.z) > lim ? 0.5 : 1); };
    const a = room(1), b = room(-1), need = Math.min(0.9, (STATS[comingForm].radius * 2.2 + 1.2) / DIST[comingForm]);
    cam.faceDir = Math.max(a, b) < need ? 0 : a >= b ? 1 : -1;
  }
  if (tfView) cam.faceHold = 0.5; else cam.faceHold = Math.max(0, cam.faceHold - dt);
  cam.face += ((cam.faceHold > 0 && !opts.reduceShake ? 2.35 * cam.faceDir : 0) - cam.face) * Math.min(1, dt * (cam.faceHold > 0 ? 3.5 : 2.5));
  const vyaw = cam.yaw + cam.face;
  const fx_ = Math.sin(vyaw), fz_ = Math.cos(vyaw), rx_ = -fz_, rz_ = fx_;
  // (review of the 1-2 and 1-3 clips) BRAWNSTONE was seen from above his own head for whole levels: at 6.6 m back the base pitch
  // alone puts the lens 1.5 m over the focus. A giant is shot from below his shoulders: the base pitch drops by 0.11 rad for him
  paintLow = Math.max(0, paintLow - dt * 1.6);
  const pitch = cam.pitch + cam.tilt * 0.5 + (shownForm === 'brawn' ? -0.11 : 0) + cam.wideK * 0.32 - (PAINT ? 0.2 * paintLow * paintLow : 0);
  const shoulder = SHOULDER[shownForm];
  const look = cam.focus.clone().add(new THREE.Vector3(rx_ * shoulder * 0.5, 0, rz_ * shoulder * 0.5));
  const want3 = new THREE.Vector3(look.x - fx_ * cam.dist * Math.cos(pitch) + rx_ * shoulder * 0.5, look.y + cam.dist * Math.sin(pitch), look.z - fz_ * cam.dist * Math.cos(pitch) + rz_ * shoulder * 0.5);
  // never inside a wall, a crate or the slide bar: pull in along the ray from the look point
  // (powers) a low wall (pocket walls, stone walls, crates, under 3.2 m) lifts the camera over it instead of pulling it in,
  // and a pull-in never comes closer than the form's own bulk (it used to end up inside BRAWNSTONE)
  // (review of the 1-2 and 1-3 clips) only a wall the view can still look across from near eye level lifts it (a 3 m crate
  // stack used to put the camera at 4 m, looking down on the fight); a taller one pulls the camera in below
  // (a power's stone walls and ramps are drawn see-through when they stand in the way: the camera ignores them. Lifting over a Fault Slam
  // wall put the lens on top of BRAWNSTONE, looking down into his fists, seen on the GPU)
  for (const x of sim.boxes) { if (x.kind === 'stone' || x.kind === 'ramp' || x.top > 3.2 || x.bottom !== undefined || x.top + 0.6 > look.y + 1.0) continue; if (rayBoxes1(look, want3, x) < 1) want3.y = Math.max(want3.y, x.top + 0.6); }
  const hitT = rayBoxes(look, want3, true);
  // (the bulk is the form that is coming: the camera used to settle close to Juno and BRAWNSTONE then grew round it)
  const bulk = STATS[STATS[comingForm].radius > STATS[shownForm].radius ? comingForm : shownForm];
  const minK = Math.min(0.85, (bulk.radius * 2.2 + 0.9) / Math.max(1, look.distanceTo(want3)));
  // (region-1 review) a wall closer than the form's own bulk: the camera used to stay INSIDE the wall (full-frame grey for
  // seconds by the containers). Now it comes in front of the wall and rises over the hero's shoulder instead
  if (hitT < 1) { const k = hitT - 0.08; if (k >= minK) want3.lerpVectors(look, want3, k); else { want3.lerpVectors(look, want3, Math.max(0.12, k)); want3.y = Math.max(want3.y, look.y + bulk.height * 0.4 + 0.7); } }
  // foes: a foe between the camera and the player pulls the camera in front of it; a camera passing close to a foe is
  // pushed out from it (step-1 clip 6: the Shellback's shield filled the screen as RUSH HOUR spun round)
  for (const e of sim.enemies) {
    if (e.state === 'dead' || e.kind === 'statue' || e.kind === 'kite') continue; // (a lacquered person stands still; a drone flies over: neither shoves the camera)
    const R = e.b.r + (e.kind === 'shell' ? 1.5 : 1.0), top = e.b.y + e.b.h + 0.4;
    const t2 = rayCyl(look, want3, e.b.x, e.b.z, R, e.b.y, top);
    // (region-1 review) a foe in the line of sight used to pull the camera to 20% of its distance and clearFoe then lifted
    // it: a top-down view for most of a brawl. Now the camera only rises enough to see over the foe (at most 1.3 m)
    if (t2 < 1 && !tiny) want3.y = Math.max(want3.y, Math.min(want3.y + 1.3, top + 0.5));
    const dx = want3.x - e.b.x, dz = want3.z - e.b.z, d = Math.hypot(dx, dz);
    if (d < R && want3.y < top) { const k = (R - d) / Math.max(1e-3, d); want3.x += dx * k; want3.z += dz * k; }
    if (!tiny) clearFoe(want3, e);
  }
  if (want3.y < (tiny ? 0.1 : 0.35)) want3.y = tiny ? 0.1 : 0.35;
  // (campaign) never behind the yard's boundary (the Kilnworks brick wall and railings, the ferry's bulwarks): the camera
  // stops at the wall and climbs instead, looking down over the player (region-1 clips: 1-2's clay pit, 1-3's roof arena)
  // (region-1 review) the climb is small now (it ended top-down with the hero's back to a wall); instead the view swings
  // round along the wall, the way that leaves the camera the most room
  { const lim = ARENA - 0.6;
    const over = (yw: number) => { const x = look.x - Math.sin(yw) * cam.dist * Math.cos(pitch), z = look.z - Math.cos(yw) * cam.dist * Math.cos(pitch); return Math.max(0, Math.abs(x) - lim) + Math.max(0, Math.abs(z) - lim); };
    const o0 = over(vyaw);
    if (o0 > 0.3 && !lockT && cam.faceHold <= 0) { const a = over(vyaw + 0.3), b = over(vyaw - 0.3); if (Math.min(a, b) < o0 - 0.02) cam.yaw += (a < b ? 1 : -1) * dt * 1.8 * Math.min(1, o0 / 2); }
    for (const ax of ['x', 'z'] as const) { const o = Math.abs(want3[ax]) - lim; if (o > 0) { want3[ax] = Math.sign(want3[ax]) * lim; want3.y = Math.max(want3.y, Math.min(look.y + 0.9, want3.y + o * 0.25)); } } } // (review of the f1 clip: with BRAWNSTONE's 7 to 9 m camera this climb was on for most of every fight: the view measured 0.39 rad down, not 0.22)
  if (CALM) {
    // (quality reset) the last word on walls: the lens comes in along the line to the hero as far as the nearest box
    // needs (at once), and eases back out slowly once the way is clear, so a wall never fills the frame and the view
    // does not pump. Pulled in closer than the hero's bulk it rises over the shoulder, if that is clear.
    const need = lensClear(look, want3);
    cam.pullK = need < cam.pullK ? need : Math.min(need, cam.pullK + dt * 0.7);
    if (cam.pullK < 0.999) {
      const full = want3.clone(); want3.lerpVectors(look, full, cam.pullK);
      if (cam.pullK < minK) { const up = want3.clone(); up.y = Math.max(up.y, look.y + bulk.height * 0.35 + 0.5); if (lensClear(look, up) > 0.98) want3.copy(up); }
    }
  }
  cam.pos.lerp(want3, Math.min(1, dt * 12));
  // the smoothed camera must not cut through a foe on its way round either
  for (const e of sim.enemies) {
    if (e.state === 'dead' || e.kind === 'statue' || e.kind === 'kite') continue; // (a lacquered person stands still; a drone flies over: neither shoves the camera)
    const R = e.b.r + (e.kind === 'shell' ? 1.5 : 1.0), dx = cam.pos.x - e.b.x, dz = cam.pos.z - e.b.z, d = Math.hypot(dx, dz);
    if (d < R && cam.pos.y < e.b.y + e.b.h + 0.4 && d > 1e-3) { cam.pos.x = e.b.x + dx / d * R; cam.pos.z = e.b.z + dz / d * R; }
    if (!tiny) clearFoe(cam.pos, e);
  }
  { const lim = ARENA - 0.6; cam.pos.x = Math.max(-lim, Math.min(lim, cam.pos.x)); cam.pos.z = Math.max(-lim, Math.min(lim, cam.pos.z)); }
  if (CALM) { const k2 = lensClear(look, cam.pos); if (k2 < 1) cam.pos.lerpVectors(look, cam.pos, Math.max(0.05, k2)); }
  // (powers) never leave the smoothed camera inside a box (a wall it is swinging past): lift it out over the top
  // (review of the 1-1 clip) only over a box it can still look across from (a top-down frame as play started: the camera
  // had been lifted onto a 5 m wall beside Juno); out of a taller one it comes forward along its line of sight instead
  // (review of the Brack fight) the camera hangs off the form's root, and a big form's moves throw its body far from its root: in
  // BRAWNSTONE's finisher the lens ended inside his back. The lens keeps a body's width from his chest, head and hips, and most of one from his fists (seen on the GPU: a Fault Slam swung them through the lens).
  if (!tiny && !(story?.cut)) { const R0 = Math.max(0.5, STATS[shownForm].height * (shownForm === 'brawn' ? 0.5 : 0.3));
    for (const j of ['chest', 'head', 'hips', 'handL', 'handR'] as const) { const w = pv[shownForm].joints[j].getWorldPosition(tmpV), d = cam.pos.distanceTo(w), R = j.startsWith('hand') ? R0 * 0.62 : R0; if (d < R && d > 1e-3) cam.pos.addScaledVector(tmpCur.copy(cam.pos).sub(w).divideScalar(d), (R - d) * Math.min(1, dt * 20)); } }
  // (moved after the body push: in q3a that push shoved the lens into the lifeboat beside BRAWNSTONE, the red deck prop) the lens
  // never ends inside a prop of any height: over a low one it lifts, otherwise it comes forward along its line of sight to the
  // prop's face; a power's walls and ramps are left to the see-through fade
  for (const x of sim.boxes) if (x.kind !== 'stone' && x.kind !== 'ramp' && cam.pos.x > x.x0 - 0.2 && cam.pos.x < x.x1 + 0.2 && cam.pos.z > x.z0 - 0.2 && cam.pos.z < x.z1 + 0.2 && cam.pos.y < x.top + 0.3 && cam.pos.y > (x.bottom ?? 0) - 0.3) {
    if (x.top + 0.3 <= cam.look.y + 1.6) { cam.pos.y = x.top + 0.3; continue; }
    const k = rayBoxes1(cam.look, cam.pos, x);
    if (k < 1 && k > 0.02) cam.pos.lerpVectors(cam.look, cam.pos, Math.max(0.05, k - 0.06));
    else { const cx = (x.x0 + x.x1) / 2, cz = (x.z0 + x.z1) / 2, hx = (x.x1 - x.x0) / 2 + 0.25, hz = (x.z1 - x.z0) / 2 + 0.25, dx = cam.pos.x - cx, dz = cam.pos.z - cz;
      if (hx - Math.abs(dx) < hz - Math.abs(dz)) cam.pos.x = cx + Math.sign(dx || 1) * hx; else cam.pos.z = cz + Math.sign(dz || 1) * hz; }
  }
  cam.look.lerp(look, Math.min(1, dt * 14));
  // kicks decay: push over ~6 f, roll over ~10 f, tilt follows the launch then eases back
  cam.kick.multiplyScalar(Math.exp(-dt * 16)); cam.roll *= Math.exp(-dt * 9); cam.tilt *= Math.exp(-dt * 3);
  cam.trauma = Math.max(0, cam.trauma - dt * (PAINT ? 2.6 : 1.8)); // (painterly look) shorter, sharper shakes
  const sh = cam.trauma * cam.trauma * (opts.reduceShake ? 0.25 : 1) * (PAINT ? 0.28 : 0.35);
  camera.position.copy(cam.pos).add(cam.kick).add(new THREE.Vector3((Math.random() * 2 - 1) * sh, (Math.random() * 2 - 1) * sh, (Math.random() * 2 - 1) * sh));
  camera.lookAt(cam.look.x, cam.look.y + cam.tilt * 2, cam.look.z);
  camera.rotateZ(cam.roll + (PAINT && !opts.reduceShake ? paintSide * 0.11 * paintLow * paintLow : 0));
  let fovOff = 0;
  if (cam.fovT >= 0) { cam.fovT += dt * 60; const k = cam.fovK; fovOff = cam.fovT < k.inF ? k.deg * (cam.fovT / k.inF) : k.deg * Math.max(0, 1 - (cam.fovT - k.inF) / k.outF); if (cam.fovT > k.inF + k.outF) cam.fovT = -1; }
  camera.fov = 55 + fovOff; camera.updateProjectionMatrix();
  if (story && storyView) {
    hud.root.style.opacity = story.cut ? '0' : '1'; // cutscenes are clean frames
    const owned = storyView.update(dt, camera, new THREE.Vector3(cur.x, cur.y, cur.z), (e) => ev.get(e.id)?.v ?? null, pv[shownForm]);
    if (!owned && Math.abs(story.tilt) > 0.001) camera.rotation.z += story.tilt * 0.55; // the deck rolls under the camera
  }
  // slow-mo reads as a slight desaturation
  canvas.style.filter = sim.slowmo > 0 ? 'saturate(0.55) contrast(1.08)' : sim.eSlow > 0 ? 'saturate(0.6) contrast(1.12) hue-rotate(-14deg) brightness(0.95)' : '';
  world.update(dt, cur); // (step 6) the level's key light follows the player; water, smoke, gulls and fire animate
  tfx.update(dt, new THREE.Vector3(cur.x, cur.y, cur.z));
  fxHang = Math.max(0, fxHang - dt);
  fx.update(dt * (fxHang > 0 ? 0.03 : sim.slowmo > 0 ? Math.max(0.35, sim.slowScale) : 1), new THREE.Vector3(cur.x, cur.y, cur.z));
  vfx.update(dt);
  hud.update(sim, dt, project);
  // (test cheats) hitboxes, the free camera, no HUD
  hitboxes.update(sim, !!cheat.hit);
  if (freeCam.on) freeCam.apply(camera, input.keys, dt);
  if (cheat.hud === false) hudVis(false);
  // (step 5) count every pass of the frame (the post chain renders several), not just the last one
  renderer.info.autoReset = false; renderer.info.reset();
  if (PAINT) {
    // (painterly look) green haze in the scene's own fog too, focus on the hero, characters on twos (12 poses a second)
    if (scene.fog) (scene.fog as THREE.Fog).color.copy(HAZE);
    if (scene.background instanceof THREE.Color) scene.background.copy(HAZE).multiplyScalar(0.8);
    post.focus(camera.position.distanceTo(tmpV.set(cur.x, cur.y + STATS[shownForm].height * 0.6, cur.z)));
    if (TWOS) { const k = Math.floor(tAcc * 12), key = k !== lastTwo; lastTwo = k; for (const cv of CharView.all) cv.hold(key); }
  }
  post.render(dt);
}
// (campaign) the story view: stage dressing, cutscenes, captions, voices, music and narrator hooks
const storyView = story ? new StoryView(scene, sim, story, fx, sfx, (key) => { const v = new CharView(PERSON_RIG[key] ?? RIGS[key as FormId], { mark: false }); skinView(v, key); return v; }, () => {
  pview.rebuild(sim); for (const [id, r] of ev) { scene.remove(r.v.root); ev.delete(id); } syncEnemies();
}) : null;
// (campaign) the Knots screen (T or Tab): spend the Knots a level gives on the Spindle tree (src/ui/knots.ts)
const knots = new KnotsScreen(['brawn', 'onetwo', 'uturn', 'rush', 'hangtime', 'airmail', 'pintsize']);
// (skill tree) the mutations bought change the sim (`?muts=all` turns every built one on, for demos and recordings)
function syncMuts() { sim.muts.clear(); for (const m of cheat.muts ?? []) sim.muts.add(m); for (const [f, slots] of Object.entries(knots.tree)) for (const sl of slots) if (sl.startsWith('M')) sim.muts.add(`${f}:${sl}`); if (Q.get('muts') === 'all') for (const sl of ['M1', 'M2', 'M3']) sim.muts.add(`pintsize:${sl}`); }
syncMuts(); knots.onBuy = () => syncMuts();
if (story) {
  knots.setForms([...(story.lv.forms.length ? story.lv.forms : ['brawn']), ...(story.lv.id === '1-2' ? ['onetwo'] : story.lv.id === '1-3' ? ['uturn'] : [])]);
  const knotsWas = knots.toggle.bind(knots);
  knots.toggle = (on = !knots.open) => { knotsWas(on); paused = on || hud.panel.style.display !== 'none'; };
  storyView!.onResult = (res) => {
    knots.earn(res.knots);
    // (recordings) the autopilot opens the tree after the result card and buys what it can, so the screen is seen in use
    if (Q.get('bot') === '1' && CALM) setTimeout(() => { window.__juno.knotsDone = true; }, 4500); // (quality reset) the recording stays on the results card
    else if (Q.get('bot') === '1') { setTimeout(() => knots.toggle(true), 4500); for (let i = 0; i < 3; i++) setTimeout(() => knots.autoBuy(), 6500 + i * 1400); setTimeout(() => { knots.toggle(false); window.__juno.knotsDone = true; }, 12500); }
  };
  storyView!.renderer = renderer;
  pview.rebuild(sim);
  addEventListener('keydown', (k) => { if ((k.code === 'Enter' || k.code === 'KeyX') && story.cut) story.skipCut(); });
  if (Q.get('bot') === '1') { const bot = campaignBot(story); storyBot = bot; input.script = () => bot(); }
}

// ------------------------------------------------------------------ test cheats (src/sim/cheats.ts, src/ui/cheat_menu.ts)
const hitboxes = new Hitboxes(scene), freeCam = new FreeCam();
function hudVis(show: boolean) {
  for (const c of Array.from(hud.root.children)) if (c !== hud.panel) (c as HTMLElement).style.visibility = show ? '' : 'hidden';
  const sv = storyView as unknown as Record<string, HTMLElement | undefined> | null;
  if (sv) for (const k of ['goalEl', 'hintEl', 'bossEl', 'pipEl']) if (sv[k]) sv[k]!.style.visibility = show ? '' : 'hidden';
}
/** a jump: play the level from its start to the checkpoint with the autopilot, through the same sim and story code as
 *  play (src/sim/cheats.ts ffStep); the story view hears only what still matters (the stage, who is there, the goal, the
 *  boss bar), then everything of the last frame, so the checkpoint itself starts with its cut, line and music cue */
function cheatJump(at: string) {
  if (!story || !storyView) return;
  const bot = storyBot ?? campaignBot(story);
  let last: SimEvent[] = [];
  const hear = (evs: SimEvent[], all: boolean) => { for (const e of evs) if (all || FF_KEEP.has(e.t)) storyView.onEvent(e); };
  let f = -1;
  try { f = jumpTo(story, at, () => { hear(last, false); ffStep(sim, story, bot); last = story.out; story.out = []; }); } catch (e) { console.warn('[cheat] jump failed', e); }
  hear(last, true); hear(story.out, true); story.out = [];
  if (f < 0) console.warn('[cheat] checkpoint not reached:', at);
  // the banners of the frames skipped over (a page picked up, a phase name) do not linger over the checkpoint
  const sv = storyView as unknown as { titleT: number; title: HTMLElement }; sv.titleT = 0; sv.title.style.opacity = '0';
  syncEnemies(); pview.rebuild(sim);
  prev.x = cur.x = sim.p.b.x; prev.y = cur.y = sim.p.b.y; prev.z = cur.z = sim.p.b.z;
  for (const e of sim.enemies) eprev.set(e.id, { x: e.b.x, y: e.b.y, z: e.b.z });
  cam.yaw = sim.p.b.yaw;
  window.__juno.jumped = { at, frames: f, beat: story.i, kind: story.beat?.k ?? 'end' };
}
function applyCheat(o: CheatOpts) {
  cheat = o; cheatSession();
  sim.settings.god = !!o.god; sim.settings.oneHit = !!o.oneHit; if (o.loom) sim.settings.infiniteSpark = true;
  reelScale = o.speed ?? 1;
  if (o.free && !freeCam.on) freeCam.start(camera); else if (!o.free) freeCam.on = false;
  hudVis(o.hud !== false);
  if (o.roster) sim.allowed = !story && o.roster.length === FORMS.length - 1 ? null : new Set(o.roster as FormId[]);
  if (o.knots !== undefined && o.knots !== knots.knots) { knots.knots = o.knots; knots.save(); }
  syncMuts();
}
const cheatMenu = new CheatMenu({
  level: story ? story.lv.id : null,
  forms: FORMS.filter((f) => f !== 'human').map((f) => ({ id: f, name: FORM_NAME[f] })),
  muts: ['pintsize:M1', 'pintsize:M2', 'pintsize:M3'],
  get: () => cheat,
  live: () => ({ roster: sim.allowed ? [...sim.allowed] : FORMS.filter((f) => f !== 'human'), knots: knots.knots, muts: [...sim.muts] }),
  apply: applyCheat,
  playCine: (form) => { if (!started) startGame(); const t = setInterval(() => { if (started && window.__juno.artReady) { clearInterval(t); cinePending = form; } }, 200); },
  pause: (on) => { paused = on || hud.panel.style.display !== 'none' || knots.open; },
  weather: story ? undefined : { options: ['clear', 'storm'], current: Q.get('storm') === '1' ? 'storm' : 'clear', set: (w) => { const q = new URLSearchParams(location.search); q.set('storm', w === 'storm' ? '1' : '0'); q.set('cheat', CHEAT_WORD); location.search = q.toString(); } },
});
cornerTaps(() => cheatMenu.toggle(true));
if (cheatQ) { cheatMenu.markSession(); artReady.then(() => applyCheat(cheat)); applyCheat(cheat); }
requestAnimationFrame(frame);
artReady.then(() => { window.__juno.artReady = true; });

// ------------------------------------------------------------------ test and capture hook
declare global { interface Window { __juno: any } }
window.__juno = {
  ready: true, sim, opts, cam, artReady: false,
  /** (test cheats) the session and the menu; `jumped` is set once a `?at=` jump has landed */
  /** play has begun (the level card has faded): capture plans wait for this, not for artReady, or the card is in the clip */
  started: () => started,
  cheat: () => ({ on: cheatOn, opts: cheat, menu: cheatMenu.open, prefix: KnotsScreen.prefix }), jumped: null as null | Record<string, unknown>,
  /** (transform cinematics) play one now, and its state */
  cine: (form: string) => { cinePending = form; return true; }, cineState: () => ({ active: cine.active, t: cine.t, form: cine.active ? cine.spec.form : null }), cineSettings,
  perf: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, progs: renderer.info.programs?.length, fps }),
  audioTap: () => (sfx.tap ? sfx.tap.stream : null),
  begin,
  /** (reels) whole-game time scale, and a lower-third caption over the recording */
  timeScale: (k: number) => { reelScale = k; return k; },
  caption: (a: string, b = '') => { let el = document.getElementById('reelcap'); if (!el) { el = document.createElement('div'); el.id = 'reelcap'; el.style.cssText = 'position:fixed;left:3vw;bottom:5vh;z-index:45;pointer-events:none;color:#d8ffe6;text-shadow:0 2px 8px #000;transition:opacity .4s'; document.body.appendChild(el); } el.innerHTML = a ? `<div style="font:900 4.4vh system-ui;letter-spacing:.06em">${a}</div><div style="font:700 1.8vh system-ui;letter-spacing:.3em;color:#39ff88">${b}</div>` : ''; return true; },
  fps: () => fps, timeline: () => tline.join(' '),
  demo: (name: string) => { const d = DEMOS[name]; if (!d) return false; runDemo(sim, input, d, () => cam.yaw, (y: number) => { cam.yaw = y; }); return true; },
  demoDone: () => input.script === null,
  /** step the game n frames right now (through the same input and event path), then draw once: for slow test browsers */
  fastForward: (n: number) => { for (let i = 0; i < n; i++) stepOnce(); render(1 / 60, 0); return sim.frame; },
  story: () => story ? { level: story.lv.id, beat: story.i, kind: story.beat?.k, cut: story.cut?.id ?? null, shot: story.shot, shotF: story.shotF, shotLen: story.cut ? story.cut.shots[Math.max(0, story.shot)]?.f : 0, done: story.done, result: story.result, stage: story.stage, boss: story.boss ? [story.bossPhase, Math.round(story.boss.hp)] : null } : null,
  state: () => ({ frame: sim.frame, form: sim.p.form, state: sim.p.state, hp: sim.p.hp, combo: sim.p.combo, maxCombo: sim.p.maxCombo, enemies: sim.enemies.map((e: Enemy) => [e.kind, e.state, Math.round(e.hp)]), fps }),
};
