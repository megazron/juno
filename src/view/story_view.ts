// The story mode's view (docs/CAMPAIGN.md): dresses each stage's boxes, draws the pickups, the person of a Kinship
// Trial, Ennis, the falling chimney; runs the cutscene camera with letterbox bars and voiced captions; shows the goal,
// the hint, the boss bar and the level result. It also fires the music and narrator hooks (HANDOFF.md "Story hooks"):
//   window.__junoMusic?.cue(name, data)   and   window.dispatchEvent(new CustomEvent('juno:cue', { detail }))
//   window.__junoNarrator?.(hook, data)   hooks: 'level_intro', 'level_outro', 'region_end'
import { t as tr } from '../ui/i18n.ts';
import { CALM, StuckHint } from '../ui/look.ts';
import { fireTex } from './env/kilnworks.ts';
import { containerBox, crate, bulkhead, lifeboat, groupPut } from './env/cargo.ts';
import { visemes } from './visemes.ts';
import type { Visemes } from './visemes.ts';
import * as THREE from 'three';
import type { Sim, SimEvent, Enemy } from '../sim/sim.ts';
import { CUTS, SPEAKERS, BOSSES } from '../sim/campaign.ts';
import type { Runner, Line, Shot, Who, Look, Cast } from '../sim/campaign.ts';
import { actor0, setGesture, actPD } from '../anim/perform.ts';
import type { Actor, Gesture } from '../anim/perform.ts';
import { evalPD, resolve, groundPose, ctx0 } from '../anim/poses.ts';
import type { PD } from '../anim/poses.ts';
import type { AnimCtx, Pose } from '../anim/poses.ts';
import { RIGS } from '../anim/rigs.ts';
import { STATS } from '../sim/moves.ts';
import type { FormId } from '../sim/moves.ts';
import { FORM_NAME } from '../sim/moves.ts';
import type { CharView } from './character.ts';
import type { FX } from './fx.ts';
import type { Sfx } from '../audio/sfx.ts';
import { pbr, plain, glow, boxGeo, cylGeo } from './env/common.ts';
import { MODELS } from './models.ts';

declare global { interface Window { __junoMusic?: { cue: (name: string, data: Record<string, unknown>) => void }; __junoNarrator?: (hook: string, data: Record<string, unknown>) => void } }

/** gestures that put the body on the floor (kneels, lying): the pose is rested on the ground */
const GROUND = new Set<Gesture>(['kneel', 'kneel_over', 'kneel_hurt']);
/** (face rig) what the brows do in each gesture: knit (< 0) in anger and effort, raised (> 0) in fear, wonder and pleading */
const BROW: Partial<Record<Gesture, number>> = { fists: -0.9, stance: -0.8, guard_up: -0.7, shout: -1, brace: -0.6, point: 0.5, flinch: 0.9, look_up: 0.7, reach: 0.6, kneel_over: 0.7, kneel_hurt: -0.5, kneel_wrist: 0.4, wrist: 0.4,
  hold_wrist_up: -0.4, slump: 0.3, lecture: -0.3, arms_wide: 0.5, offer: 0.4, cross: -0.6, stagger: 0.6, lie: 0.5, lie_reach: 0.9, hand_chest: 0.5 };
/** who acts a speaker's line (the talk layer) */
const SPEAKS: Record<string, Who> = { juno: 'juno', ennis: 'ennis', hakka: 'npc', ixa: 'npc', oreth: 'npc', pim: 'npc', brack: 'boss', corr: 'boss', sevh: 'sevh' };
/** the trial people's own models (tools/art/real/people.py) and the rig each one stands on */
const PERSON: Record<string, { key: string; form: FormId }> = { 'Hakka-Ru': { key: 'hakka', form: 'brawn' }, 'Ixa Varr': { key: 'ixa', form: 'onetwo' }, 'Guildmaster Oreth': { key: 'oreth', form: 'uturn' } };
/** (headless checks) the cutscene camera jumps to its mark instead of easing, so a stepped screenshot shows the framing */
const SNAP = new URLSearchParams(location.search).get('snapcam') === '1';
const css = (el: HTMLElement, s: string) => { el.style.cssText = s; return el; };
const div = (s: string, parent: HTMLElement = document.body) => { const d = document.createElement('div'); css(d, s); parent.appendChild(d); return d; };

export class StoryView {
  root = new THREE.Group(); stageG = new THREE.Group(); pickG = new THREE.Group();
  mats: Record<string, THREE.Material> = {};
  pickMeshes = new Map<object, THREE.Object3D>();
  npc: CharView | null = null; npcForm: FormId | null = null; npcKey = ''; ennis: CharView | null = null;
  chimney: THREE.Group | null = null;
  hatch: THREE.Group | null = null; cover: THREE.Mesh | null = null; shut: THREE.Group | null = null; marks: THREE.Group = new THREE.Group(); pipEl: HTMLElement | null = null; pipT = 0; stuck = new StuckHint(); goalT = 0; calmPip = '';
  // DOM
  barTop: HTMLElement; barBot: HTMLElement; cap: HTMLElement; capWho: HTMLElement; capText: HTMLElement; goalEl: HTMLElement; hintEl: HTMLElement;
  bossEl: HTMLElement; bossName: HTMLElement; bossFill: HTMLElement; bossPhase: HTMLElement; memory: HTMLElement; card: HTMLElement; title: HTMLElement;
  letter = 0; capT = 0; titleT = 0; titleLevel = false;
  camPos = new THREE.Vector3(); camLook = new THREE.Vector3(); fov = 55;
  scene: THREE.Scene; sim: Sim; r: Runner; fx: FX; sfx: Sfx; makeChar: (key: string) => CharView; onStage: () => void;
  constructor(scene: THREE.Scene, sim: Sim, r: Runner, fx: FX, sfx: Sfx, makeChar: (key: string) => CharView, onStage: () => void) {
    this.scene = scene; this.sim = sim; this.r = r; this.fx = fx; this.sfx = sfx; this.makeChar = makeChar; this.onStage = onStage;
    scene.add(this.root); this.root.add(this.stageG, this.pickG);
    const M = this.mats;
    M.container = pbr('rust', { tile: 1.6, color: '#7c5a48' }); M.containerB = pbr('hull_blue', { tile: 2, color: '#3e566e' });
    M.crate = pbr('planks', { tile: 1, color: '#b49c84', roughFixed: 0.8 }); M.steel = plain('#4b5157', 0.45, 0.75);
    // (review of the 1-1 clip) the ship's white paint was the brightest thing on the night deck: the bulkhead cut a white edge through
    // the car-deck fights. Weathered grey-white, rougher
    M.white = pbr('paint_white', { tile: 2.5, color: '#8f9294', roughFixed: 0.72, noCol: true, normalScale: 0.5 }); M.orange = plain('#d9672a', 0.6);
    M.brick = pbr('brick_red', { tile: 1.25, roughFixed: 0.88 }); M.brickD = pbr('brick_red', { tile: 1.25, color: '#7a6560', roughFixed: 0.9 });
    M.clay = pbr('clay', { tile: 3, color: '#9c857a', roughFixed: 0.92 }); M.concrete = pbr('concrete', { tile: 3, color: '#9c9a96', roughFixed: 0.9 });
    M.dark = plain('#202427', 0.6, 0.3); M.lamp = glow('#ffd9a8', 0.45); M.green = glow('#39ff88', 2.5); M.ember = new THREE.MeshBasicMaterial({ map: fireTex(), color: new THREE.Color('#ffffff').multiplyScalar(1.5) }); // (a firebed, not a flat orange tile)
    M.page = new THREE.MeshBasicMaterial({ color: '#f4efe2', side: THREE.DoubleSide }); M.knot = new THREE.MeshBasicMaterial({ color: new THREE.Color('#b6ff3a').multiplyScalar(2), toneMapped: true }); if (CALM) M.knot = new THREE.MeshStandardMaterial({ color: '#2c3a30', emissive: '#7dffb0', emissiveIntensity: 0.06, roughness: 0.4, metalness: 0.3 }) as any; // (quality reset) a knot of thread lying on the deck, not a glowing orb
    // DOM: letterbox, captions, goal, hint, boss bar, memory tint, result card, level title
    this.barTop = div('position:fixed;left:0;right:0;top:0;height:0;background:#000;z-index:30;pointer-events:none');
    this.barBot = div('position:fixed;left:0;right:0;bottom:0;height:0;background:#000;z-index:30;pointer-events:none');
    this.cap = div('position:fixed;left:50%;bottom:6vh;transform:translateX(-50%);max-width:70vw;text-align:center;z-index:31;pointer-events:none;opacity:0;transition:opacity .25s;font:600 2.3vh/1.35 system-ui,sans-serif;color:#eef6f0;text-shadow:0 2px 6px #000,0 0 2px #000');
    this.capWho = div('font:800 1.6vh system-ui,sans-serif;letter-spacing:.18em;margin-bottom:.4vh', this.cap); this.capText = div('', this.cap);
    this.goalEl = div('position:fixed;left:1.2vw;top:19vh;z-index:20;pointer-events:none;font:700 1.7vh system-ui,sans-serif;color:#d8ffe6;letter-spacing:.06em;text-shadow:0 1px 4px #000;border-left:3px solid #39ff88;padding:.4vh .8vw;background:rgba(5,7,6,.55);clip-path:polygon(0 0,100% 0,96% 100%,0 100%)');
    this.hintEl = div('position:fixed;left:50%;top:9vh;transform:translateX(-50%);z-index:20;pointer-events:none;font:600 1.7vh system-ui,sans-serif;color:#eef6f0;text-shadow:0 1px 4px #000;background:rgba(5,7,6,.6);padding:.5vh 1.2vw;border:1px solid rgba(57,255,136,.45);clip-path:polygon(2% 0,100% 0,98% 100%,0 100%);opacity:0;transition:opacity .3s');
    this.bossEl = div('position:fixed;left:50%;top:2.2vh;transform:translateX(-50%);width:46vw;z-index:21;pointer-events:none;display:none');
    this.bossName = div('font:800 1.8vh system-ui,sans-serif;letter-spacing:.22em;color:#e0b25a;text-align:center;text-shadow:0 1px 4px #000', this.bossEl);
    const bar = div('height:1.1vh;margin-top:.5vh;background:rgba(20,10,10,.8);border:1px solid #e0b25a;clip-path:polygon(1% 0,100% 0,99% 100%,0 100%)', this.bossEl);
    this.bossFill = div('height:100%;width:100%;background:linear-gradient(90deg,#7a1a1f,#e0b25a)', bar);
    this.bossPhase = div('font:700 1.4vh system-ui,sans-serif;letter-spacing:.16em;color:#f1e9da;text-align:center;margin-top:.4vh;text-shadow:0 1px 4px #000', this.bossEl);
    this.memory = div('position:fixed;inset:0;z-index:5;pointer-events:none;opacity:0;transition:opacity .8s;background:radial-gradient(ellipse at center,rgba(60,255,150,0) 40%,rgba(20,80,50,.45) 100%);mix-blend-mode:screen');
    this.card = div('position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;display:none;min-width:34vw;padding:3vh 3vw;background:rgba(5,7,6,.9);border:1px solid #39ff88;color:#eef6f0;font:600 2vh/1.7 system-ui,sans-serif;clip-path:polygon(3% 0,100% 0,97% 100%,0 100%)');
    this.title = div('position:fixed;left:6vw;bottom:20vh;z-index:32;pointer-events:none;opacity:0;transition:opacity .6s;color:#eef6f0;text-shadow:0 2px 8px #000');
    if (CALM) this.calmStyle();
    this.buildStage();
    this.makeLight();
    // the level title shows when the hold card lifts (main.ts), or after the cold open
    window.__junoNarrator?.('level_intro', { level: r.lv.id, name: r.lv.name, region: r.lv.region });
    (this.sfx as any).music?.level?.(r.lv.id);
  }

  showTitle() {
    const lv = this.r.lv;
    if (CALM) { // a quiet chapter card: place and name, no region code, no goal paragraph
      this.title.innerHTML = `<div style="font:500 1.4vh Inter,'Segoe UI',system-ui;letter-spacing:.4em;color:rgba(232,226,214,.6)">${tr(lv.region).toUpperCase()}</div><div style="font:300 4.6vh Inter,'Segoe UI',system-ui;letter-spacing:.18em;color:#ece6da;margin-top:.6vh">${tr(lv.name).toUpperCase()}</div>`;
      this.titleT = 3.6; this.titleLevel = true; return;
    }
    this.title.innerHTML = `<div style="font:700 1.6vh system-ui;letter-spacing:.3em;color:#39ff88">REGION 1 &middot; ${lv.region.toUpperCase()} &middot; ${lv.id}</div><div style="font:900 6vh system-ui;letter-spacing:.06em">${tr(lv.name).toUpperCase()}</div><div style="font:600 1.9vh system-ui;color:#c9d8cf">${tr(lv.goal)}</div>`;
    this.titleT = 3.6; this.titleLevel = true;
  }

  /** dress the stage's level boxes (not the ones powers make: those are drawn by the powers view) */
  buildStage() {
    for (const c of [...this.stageG.children]) { this.stageG.remove(c); c.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); }); }
    const M = this.mats;
    for (const b of this.sim.boxes) {
      if (b.dyn || !b.look) continue;
      const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.top - (b.bottom ?? 0), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      const g = new THREE.Group(); g.position.set(cx, (b.bottom ?? 0), cz);
      const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
      // (quality reset) built pieces in place of the plain boxes on the ferry (env/cargo.ts)
      if (CALM && (b.look === 'container' || b.look === 'crate' || b.look === 'bulkhead' || b.look === 'lifeboat')) {
        const put = groupPut(g), seed = Math.abs(Math.round(cx * 3 + cz * 7));
        if (b.look === 'container') containerBox(put, w, d, h, 0, 0, seed);
        else if (b.look === 'crate') { const along = w >= d, L = along ? w : d, n = Math.max(1, Math.round(L / 1.3)), u = L / n;
          for (let i = 0; i < n; i++) { const o = -L / 2 + u * (i + 0.5); crate(put, along ? u - 0.05 : w, h, along ? d : u - 0.05, along ? o : 0, along ? 0 : o, 0); } }
        else if (b.look === 'bulkhead') { const rv: THREE.Matrix4[] = []; bulkhead(put, w, h, d, 0, 0, rv); const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 6, 4), cargoRivet(), rv.length); rv.forEach((m, i) => im.setMatrixAt(i, m)); g.add(im); }
        else { // a lifeboat in its cradle on the deck
          add(boxGeo(w, 0.25, d), M.steel, 0, 0.125); for (const sz of [-1, 1]) add(boxGeo(w * 0.9, h - 1.6, 0.16), M.steel, 0, (h - 1.6) / 2, sz * d * 0.3);
          const along = d >= w; const gg = new THREE.Group(); lifeboat(groupPut(gg), Math.max(w, d) * 0.95, 0, h - 1.55, 0, 1, false); if (!along) gg.rotation.y = Math.PI / 2; g.add(gg); }
        this.stageG.add(g); continue;
      }
      switch (b.look) {
        case 'container': { add(boxGeo(w, h, d), (Math.round(cx + cz) & 1) ? M.container : M.containerB, 0, h / 2); for (let i = -w / 2 + 0.3; i < w / 2; i += 0.6) add(boxGeo(0.06, h * 0.92, d + 0.04), M.steel, i, h / 2); break; }
        case 'crate': case 'pallet': { add(boxGeo(w, h, d), M.crate, 0, h / 2); add(boxGeo(w + 0.04, 0.08, d + 0.04), M.dark, 0, h * 0.5); break; }
        case 'bulkhead': case 'parapet': add(boxGeo(w, h, d), b.look === 'parapet' ? M.brickD : M.white, 0, h / 2); break;
        case 'lifeboat': { add(boxGeo(w, 0.3, d), M.steel, 0, 0.15); const hull = add(boxGeo(w * 0.7, 0.9, d * 0.92), M.orange, 0, h - 1.0); hull.scale.set(1, 1, 1); add(boxGeo(w * 0.72, 0.5, d * 0.7), M.white, 0, h - 0.35); for (const sz of [-1, 1]) for (const sx of [-1, 1]) add(boxGeo(0.12, h - 0.6, 0.12), M.steel, sx * w * 0.45, (h - 0.6) / 2, sz * d * 0.35); break; }
        case 'wheelhouse': { add(boxGeo(w, h, d), M.white, 0, h / 2); for (let x = -w * 0.4; x <= w * 0.41; x += w * 0.16) add(boxGeo(w * 0.12, 0.8, 0.06), M.lamp, x, h - 1.0, d / 2 + 0.04); add(boxGeo(w + 0.4, 0.15, d + 0.4), M.dark, 0, h); break; }
        case 'funnel': { add(cylGeo(w * 0.45, w * 0.5, h, 20), M.dark, 0, h / 2); add(cylGeo(w * 0.46, w * 0.46, 0.6, 20, true), M.orange, 0, h - 0.9); break; }
        case 'winch': { add(boxGeo(w, h * 0.5, d), M.steel, 0, h * 0.25); const dr = add(cylGeo(h * 0.35, h * 0.35, w * 0.8, 14), M.dark, 0, h * 0.7); dr.rotation.z = Math.PI / 2; break; }
        case 'kiln': { add(boxGeo(w, h, d), M.brick, 0, h / 2); for (let x = -w / 2 + 2; x < w / 2 - 1; x += 4) { add(boxGeo(1.3, 1.4, 0.12), M.dark, x, 0.75, d / 2 + 0.05); add(boxGeo(0.9, 0.8, 0.1), M.ember, x, 0.55, d / 2 + 0.07); } break; }
        case 'brickwall': add(boxGeo(w, h, d), M.brickD, 0, h / 2); break;
        case 'conveyor': { add(boxGeo(w, h * 0.8, d), M.steel, 0, h * 0.4); add(boxGeo(w, 0.12, d * 0.9), M.dark, 0, h); for (let x = -w / 2 + 0.5; x < w / 2; x += 1.2) add(boxGeo(0.5, 0.35, 0.5), M.clay, x, h + 0.2, 0); break; }
        case 'boiler': { add(boxGeo(w, h, d), M.brick, 0, h / 2); const bo = add(cylGeo(1.4, 1.4, d * 0.8, 18), M.steel, w / 2 + 0.2, 1.4, 0); bo.rotation.x = Math.PI / 2; break; }
        case 'steamgate': { add(boxGeo(w, h, d), M.steel, 0, h / 2); for (let x = -w / 2 + 0.3; x < w / 2; x += 0.5) add(boxGeo(0.08, h, 0.08), M.dark, x, h / 2, d / 2 + 0.05); break; }
        case 'stack': { add(boxGeo(w, h, d), M.brick, 0, h / 2); add(boxGeo(w + 0.3, 0.4, d + 0.3), M.brickD, 0, h); break; }
        case 'chimney': { const c = add(cylGeo(2.1, 2.2, d, 20), M.brick, 0, 0.1, 0); c.rotation.x = Math.PI / 2; break; }
        case 'shutter': break;
        default: add(boxGeo(w, h, d), M.concrete, 0, h / 2);
      }
      this.stageG.add(g);
    }
    // (review of the 1-2 clip) the P.A. voice came from an empty wall: a mast with three horn loudspeakers stands where each
    // P.A. shot of this level looks
    { const seen = new Set<string>();
      for (const b of this.r.lv.beats) { if (b.k !== 'cut') continue;
        for (const sh of CUTS[b.id]?.shots ?? []) { if (sh.line?.who !== 'halcyon' || !Array.isArray(sh.look)) continue;
          const [x, y, z] = sh.look as [number, number, number], key = `${x},${z}`; if (seen.has(key)) continue; seen.add(key);
          const g = new THREE.Group(); g.position.set(x, 0, z + 0.5);
          const put = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number, rx = 0, ry = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(px, py, pz); me.rotation.set(rx, ry, 0); me.castShadow = true; g.add(me); return me; };
          put(cylGeo(0.07, 0.11, y + 0.5, 10), M.steel, 0, (y + 0.5) / 2, 0); put(boxGeo(1.5, 0.08, 0.08), M.steel, 0, y, 0); put(boxGeo(0.3, 0.4, 0.22), M.dark, 0, y - 0.5, 0.12);
          // (seen on the GPU: small, dark, unlit, it did not read) the horns are painted a worn signal cream, with a lit red tally lamp on the box
          const hornM = new THREE.MeshStandardMaterial({ color: '#c8b98e', roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide, emissive: '#2a2416', emissiveIntensity: 0.6 });
          put(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: '#400808', emissive: '#ff3020', emissiveIntensity: 3.0 }), 0, y - 0.38, 0.24);
          for (const i of [-1, 0, 1]) { const h = new THREE.Group(); h.position.set(i * 0.62, y, 0.05); h.rotation.y = i * 0.5; g.add(h);
            const cone = new THREE.Mesh(cylGeo(0.36, 0.05, 0.7, 18, true), hornM); cone.rotation.x = Math.PI / 2 - 0.12; cone.position.set(0, -0.05, 0.42); cone.castShadow = true; h.add(cone);
            const drv = new THREE.Mesh(cylGeo(0.09, 0.09, 0.3, 10), M.dark); drv.rotation.x = Math.PI / 2; h.add(drv); }
          this.stageG.add(g); } } }
    // (puzzles) the rotten hatch over the hold: dark gaps between grey, broken planks; a steel cover drops over it when the lever is pulled
    this.hatch = null; this.cover = null; this.shut = null;
    for (const z of this.r.rot) {
      const g = new THREE.Group(), w = z.x1 - z.x0, d = z.z1 - z.z0; g.position.set((z.x0 + z.x1) / 2, 0, (z.z0 + z.z1) / 2);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: '#050505' })); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.01; g.add(hole);
      const plank = pbr('planks', { tile: 1, color: '#6a5a4c', roughFixed: 0.95 });
      for (let x = -w / 2 + 0.3; x < w / 2; x += 0.62) { const L = d * (0.55 + 0.45 * ((x * 7.3) % 1 + 1) % 1); const m = new THREE.Mesh(boxGeo(0.5, 0.06, L), plank); m.position.set(x, 0.04, (d - L) / 2 * (Math.sin(x * 3) > 0 ? 1 : -1)); m.rotation.z = Math.sin(x * 5) * 0.06; m.receiveShadow = true; g.add(m); }
      // painted warning: a yellow-black edge so the weak floor reads from a distance
      for (const sz of [-1, 1]) { const e = new THREE.Mesh(boxGeo(w, 0.03, 0.18), plain('#d9b030', 0.6)); e.position.set(0, 0.02, sz * (d / 2 + 0.09)); g.add(e); }
      const cover = new THREE.Mesh(boxGeo(w + 0.2, 0.1, d + 0.2), M.steel); cover.position.y = 6; cover.visible = false; g.add(cover);
      this.stageG.add(g); this.hatch = g; this.cover = cover;
    }
    for (const b of this.sim.boxes) if (b.name === 'shutter') {
      const g = new THREE.Group(); g.position.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
      const w = b.x1 - b.x0, h = 1.9;
      for (let y = 0.08; y < h; y += 0.16) { const sl = new THREE.Mesh(boxGeo(w, 0.14, 0.12), M.steel); sl.position.y = y; sl.castShadow = true; g.add(sl); }
      for (const sx of [-1, 1]) { const st = new THREE.Mesh(boxGeo(0.1, 0.12, 0.14), plain('#d9b030', 0.5)); st.position.set(sx * (w / 2 - 0.2), 0.1, 0.08); g.add(st); }
      this.stageG.add(g); this.shut = g;
    }
    // pickups of this stage
    for (const c of [...this.pickG.children]) this.pickG.remove(c);
    this.pickMeshes.clear();
    for (const k of this.r.pickups) {
      if (k.stage !== this.r.stage || k.got) continue;
      const g = new THREE.Group(); g.position.set(k.x, k.y + 0.9, k.z);
      if (k.kind === 'page') { const pg = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), M.page); g.add(pg); const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.03), M.knot); ln.position.z = 0.002; g.add(ln); }
      else g.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.13, 0.04, 48, 6), M.knot));
      this.pickG.add(g); this.pickMeshes.set(k, g);
    }
  }

  onEvent(e: SimEvent) {
    switch (e.t) {
      case 'stage': this.buildStage(); this.onStage(); break;
      case 'line': this.say(e.line as Line, e.f as number | undefined); break;
      case 'goal': this.goalEl.textContent = CALM ? tr(e.text as string) : tr(e.text as string).toUpperCase(); this.goalT = 6; break;
      case 'cue': {
        if (e.name === 'cut_end' && e.id === 'cold_open') this.showTitle();
        if (e.name === 'cut_start' && e.id === 'brand') this.broadcast(true); if (e.name === 'cut_end' && e.id === 'brand') this.broadcast(false);
        window.__junoMusic?.cue(e.name as string, e); window.dispatchEvent(new CustomEvent('juno:cue', { detail: e }));
        // the score agent's hooks on the Sfx object (HANDOFF.md "Music and audio"), when they exist
        const m = (this.sfx as any).music;
        if (m) {
          if (e.name === 'cut_start') m.cutscene?.({ id: e.id, music: e.music, on: true }); else if (e.name === 'cut_end') m.cutscene?.({ id: e.id, on: false });
          else if (e.name === 'boss_phase') m.sting?.(`boss_${e.id}_${e.phase}`); else if (e.name === 'boss_defeat') m.sting?.(`boss_${e.id}_down`);
          else if (e.name === 'intensity') m.intensity?.(Math.round((e.level as number) * 3)); else if (e.name === 'transform') m.sting?.('transform');
          else if (e.name === 'trial_start' || e.name === 'trial_end') m.cutscene?.({ id: 'trial_' + e.id, on: e.name === 'trial_start' });
        }
        break;
      }
      case 'trial': {
        this.memory.style.opacity = e.on ? '1' : '0';
        if (e.on && this.r.npc) this.fx.ring(this.r.npc.x, 0.05, this.r.npc.z, 0.4, 3.5, '#9dffc8', 0.6, true);
        break;
      }
      case 'npc': if (e.on) { this.setNpc(e.form as FormId, e.person as string); if (this.r.npc) this.fx.spark(this.r.npc.x, 1.2, this.r.npc.z, 40, '#9dffc8', 3, { up: 2, size: 0.05, life: 1.2 }); } else this.setNpc(null); break;
      case 'unlockform': this.banner(`${FORM_NAME[e.form as FormId]} UNLOCKED`, `the thread of ${e.person}`); this.sfx.power('trial'); break;
      case 'boss': { this.bossEl.style.display = 'block'; this.bossName.textContent = e.name as string; this.bossPhase.textContent = tr(`PHASE ${(e.phase as number) + 1}: ${tr(e.phaseName as string)}`); if ((e.phase as number) > 0) this.banner(`PHASE ${(e.phase as number) + 1}`, tr(e.phaseName as string)); break; }
      case 'bossdown': this.bossEl.style.display = 'none'; break;
      case 'pickup': { const k = [...this.pickMeshes.keys()].find((q: any) => q.x === e.x && q.z === e.z); if (k) { this.pickG.remove(this.pickMeshes.get(k)!); this.pickMeshes.delete(k); } this.fx.spark(e.x as number, (e.y as number) + 0.9, e.z as number, 18, e.kind === 'page' ? '#f4efe2' : '#b6ff3a', 5, { up: 3, size: 0.04, life: 0.6 }); if (e.kind === 'page') this.banner("PIP'S PAGE", `${e.n} of ${this.r.lv.pages.length}`); break; }
      case 'freed': this.fx.chunk(e.x as number, 1, e.z as number, 22, '#3a0d10', 6, 0.1); this.fx.spark(e.x as number, 1.2, e.z as number, 26, '#e0b25a', 7); this.banner('FREED', 'the lacquer breaks'); break;
      case 'lacquered': this.fx.puff(e.x as number, 1, e.z as number, 14, '#5a1d22', 0.7, 0.6, 1.2, 0.4); break;
      case 'ennis': this.setEnnis(!!e.on); break;
      case 'opened': this.fx.puff(e.x as number, 1.4, e.z as number, 30, '#e8f0ec', 1.2, 1.2, 2.2, 1.6); break;
      case 'chimneyland': this.fx.chunk(0, 0.6, -2, 40, '#7a4a3a', 9, 0.16); this.fx.puff(0, 0.5, -2, 40, '#cfc6bb', 3, 2, 3, 0.6); this.buildStage(); break;
      case 'chimneybreak': this.fx.chunk(0, 0.5, -2, 50, '#7a4a3a', 7, 0.18); this.buildStage(); break;
      case 'brickfall': this.fx.chunk(e.x as number, 6, e.z as number, 6, '#8a5a48', 3, 0.12); break;
      case 'fellin': this.banner('INTO THE PIT', 'back to the bank'); break;
      case 'fellthrough': this.banner('TOO HEAVY', 'the hatch gave way under BRAWNSTONE'); this.fx.chunk(e.x as number, 0.2, e.z as number, 26, '#6a5a4c', 6, 0.12); this.fx.puff(e.x as number, 0.3, e.z as number, 20, '#8a7a6a', 1, 2, 1.2, 0.6); (this.sfx as any).hit?.('heavy', 'brick'); break;
      case 'sink': this.banner('TOO HEAVY', 'the foam raft sinks under BRAWNSTONE'); this.fx.puff(e.x as number, 0.2, e.z as number, 30, '#f2fff4', 1.4, 2, 1.5, 0.4); break;
      case 'shutter': if (e.open) this.banner('THE SHUTTER IS UP', 'too low for BRAWNSTONE'); else this.banner('THE SHUTTER DROPS', 'hold the plate again'); break;
      case 'pip': this.pip(e.text as string); break;
      case 'setpiece': if (e.on) this.banner(e.id === 'bigwave' ? 'THE BIG WAVE' : 'THE CHIMNEY FALLS', ''); if (e.id === 'chimney') this.chimneyFall(!!e.on); break;
      case 'levelclear': this.showResult(e.result as any); this.onResult?.(e.result as any); window.__junoNarrator?.('level_outro', { level: this.r.lv.id, result: e.result }); if (this.r.lv.id === '1-3') window.__junoNarrator?.('region_end', { region: 1 }); break;
    }
  }
  /** Pip's notebook: a hint in his crayon voice, on a paper card, after a while stuck on a puzzle */
  pip(text: string) {
    if (CALM) { this.calmPip = tr(text).replace(/^PIP: /i, ''); this.pipT = 8; return; }
    if (!this.pipEl) this.pipEl = div('position:fixed;right:2vw;top:24vh;width:24vw;z-index:22;pointer-events:none;background:#f2ead6;color:#2a2a3a;padding:1.4vh 1.2vw;transform:rotate(-1.5deg);box-shadow:0 6px 18px rgba(0,0,0,.6);font:600 1.8vh/1.4 "Comic Sans MS","Segoe Print",cursive;transition:opacity .4s;opacity:0;border-left:6px solid #39ff88');
    this.pipEl.innerHTML = `<div style="font:800 1.3vh system-ui;letter-spacing:.2em;color:#3a7a52;margin-bottom:.6vh">${tr("PIP'S NOTEBOOK")}</div>${tr(text).replace(/^PIP: /i, '')}`;
    this.pipT = 9; (this.sfx as any).pop?.();
  }
  /** (quality reset) quiet type: no green chrome, no slanted panels; the boss bar is a hairline */
  calmStyle() {
    const f = 'font-family:Inter,"Segoe UI",system-ui,sans-serif';
    this.goalEl.style.cssText = `position:fixed;left:3.2vw;bottom:8vh;z-index:20;pointer-events:none;${f};font-weight:500;font-size:1.5vh;color:rgba(232,226,214,.78);letter-spacing:.04em;text-shadow:0 1px 3px #000;transition:opacity .8s;opacity:0`;
    this.hintEl.style.cssText = `position:fixed;left:50%;bottom:13vh;transform:translateX(-50%);z-index:20;pointer-events:none;${f};font-weight:500;font-size:1.6vh;color:rgba(236,232,222,.85);text-shadow:0 1px 4px #000;opacity:0;transition:opacity .8s`;
    this.cap.style.font = '500 2.2vh/1.4 Inter,"Segoe UI",system-ui,sans-serif'; this.capWho.style.cssText = 'font:600 1.3vh Inter,"Segoe UI",system-ui,sans-serif;letter-spacing:.2em;margin-bottom:.4vh;opacity:.7';
    this.bossEl.style.top = '4vh'; this.bossEl.style.width = '34vw';
    this.bossName.style.cssText = `${f};font-weight:500;font-size:1.4vh;letter-spacing:.3em;color:rgba(232,226,214,.8);text-align:center;text-shadow:0 1px 3px #000`;
    const bar = this.bossFill.parentElement!; bar.style.cssText = 'height:2px;margin-top:.8vh;background:rgba(255,255,255,.15)';
    this.bossFill.style.background = '#c9bfae'; this.bossPhase.style.display = 'none';
    this.memory.style.background = 'radial-gradient(ellipse at center,rgba(0,0,0,0) 45%,rgba(0,0,0,.5) 100%)'; this.memory.style.mixBlendMode = 'normal';
  }
  banner(a: string, b: string) {
    if (CALM) return;
    this.title.innerHTML = `<div style="font:900 4vh system-ui;letter-spacing:.08em;color:#d8ffe6">${tr(a)}</div><div style="font:600 1.8vh system-ui;color:#9dffc8;letter-spacing:.12em">${tr(b).toUpperCase()}</div>`;
    this.titleT = 2.2; this.titleLevel = false;
  }
  say(l: Line, frames?: number) {
    const sp = SPEAKERS[l.who] ?? { name: l.who.toUpperCase(), color: '#fff', voice: l.who };
    this.capWho.textContent = sp.name; this.capWho.style.color = sp.color; this.capText.textContent = tr(l.text);
    this.capT = Math.max(2.4, (frames ?? 150) / 60 - 0.1);
    this.speaking = SPEAKS[l.who] ?? null;
    // (voice cast) Juno heard while he is in a form: <id>.<form>.mp3 if the cast recorded it, else his own voice
    const form = this.sim.p.form;
    this.playVoice(l.id, l.who === 'juno' && form !== 'human' && this.voIndex[`${l.id}.${form}`] ? `${l.id}.${form}` : undefined);
  }
  /** Juno's lines the voice cast also recorded in a form's voice (tools/vo/direction.json "variants": keep in step) */
  voIndex: Record<string, 1> = Object.fromEntries(Object.entries({ a2: ['brawn'], a3: ['brawn'], d2: ['brawn'], k2: ['brawn'], b2: ['brawn', 'onetwo'], ch1: ['brawn', 'onetwo', 'uturn'], v2: ['brawn', 'onetwo', 'uturn'], s3: ['brawn', 'onetwo', 'uturn'] }).flatMap(([id, fs]) => fs.map((f) => [`${id}.${f}`, 1 as const])));
  voiceBufs = new Map<string, Promise<AudioBuffer | null>>(); voiceSrc: AudioBufferSourceNode | null = null;
  voiceEnvs = new WeakMap<AudioBuffer, Visemes>(); voiceEnv: Visemes | null = null; voiceT0 = 0; jaw = 0; mWide = 0; mLip = 0;
  /** how open the speaker's mouth is right now (0..1), from the playing line */
  voiceLevel(): number { const i = this.voiceFrame(); return i >= 0 ? this.voiceEnv!.jaw[i] : 0; }
  voiceFrame(): number { const c = this.sfx.ctx, e = this.voiceEnv; if (!c || !e) return -1; const i = Math.floor((c.currentTime - this.voiceT0) * 60); return i >= 0 && i < e.n ? i : -1; }
  viewOf(who: Who): CharView | null { const foe = this.r.boss ?? this.nearFoe(); return who === 'juno' ? this.playerView : who === 'npc' ? this.npc : who === 'ennis' ? this.ennis : who === 'boss' ? (foe ? this.enemyView(foe) : null) : this.sevhV; }
  /** (face rig) every frame: the speaker's jaw follows the line, the brows follow the gesture; a body with no face (a visor,
   *  a wall of brick) pulses its lamp with the words instead */
  stepFaces(dt: number, t: number) {
    const vf = this.voiceFrame(), lv = vf >= 0 ? this.voiceEnv!.jaw[vf] : 0; this.jaw += (lv - this.jaw) * Math.min(1, dt * (lv > this.jaw ? 34 : 16));
    const kk = Math.min(1, dt * 24); this.mWide += ((vf >= 0 ? this.voiceEnv!.wide[vf] : 0) - this.mWide) * kk; this.mLip += ((vf >= 0 ? this.voiceEnv!.lip[vf] : 0) - this.mLip) * kk;
    for (const w of Object.keys(this.actors) as Who[]) {
      const v = this.viewOf(w); if (!v?.skin) continue;
      if (w !== 'juno') v.skin.u.uTime.value = t; // (the game drives Juno's and the foes' clocks)
      const a = this.actors[w], talk = this.speaking === w ? this.jaw : 0;
      // (eyes) the head turns to the look as far as a neck goes (75 degrees round, 35 up or down): the eyes carry the rest
      if (v.skin.hasFace === 1) { const e = this.eye(w, this.looks[w], this.tv3.copy(this.sim.p.b as any)); v.skin.setGaze(e ? e[0] - Math.max(-1.31, Math.min(1.31, e[0])) : 0, e ? -(e[1] - Math.max(-0.61, Math.min(0.61, e[1]))) : 0, a.g === 'flinch' || a.g === 'kneel_hurt' ? 1.35 : 1); }
      if (v.skin.hasFace) v.skin.setFace(Math.pow(talk, 0.75) * 0.5, (BROW[a.g] ?? 0) + talk * 0.25 * a.talk, a.g === 'kneel_hurt' || a.g === 'flinch' ? 0.25 : 0, this.speaking === w ? this.mWide : 0, this.speaking === w ? this.mLip : 0);
      else if (talk > 0.02 && this.r.cut) { const ch = v.skin.channels.eye !== undefined ? 'eye' : 'window'; v.glow(ch, 0.8 + 2.4 * talk); }
    }
  }
  /** the voice plays through the game's own audio graph (so the capture tap records it), with the music ducked under it */
  playVoice(id: string, variant?: string) {
    const c = this.sfx.ctx; if (!c) return;
    if (!this.voiceBufs.has(id)) this.playVoiceLoad(id);
    if (variant && !this.voiceBufs.has(variant)) this.playVoiceLoad(variant);
    const base = this.voiceBufs.get(id)!;
    (variant ? this.voiceBufs.get(variant)!.then((v) => v ?? base) : base).then((buf) => {
      if (!buf) return;
      try { this.voiceSrc?.stop(); } catch { /* already ended */ }
      const src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; g.gain.value = 1.15; src.connect(g); g.connect(this.sfx.master);
      const mg = this.sfx.musicG?.gain; if (mg) { const t = c.currentTime; mg.cancelScheduledValues(t); mg.setTargetAtTime(0.14, t, 0.08); mg.setTargetAtTime(0.34, t + buf.duration, 0.4); }
      src.start(); this.voiceSrc = src;
      // (face rig) mouth shapes from the recording itself, 60 times a second (visemes.ts)
      let env = this.voiceEnvs.get(buf);
      if (!env) { env = visemes(buf.getChannelData(0), buf.sampleRate); this.voiceEnvs.set(buf, env); }
      this.voiceEnv = env; this.voiceT0 = c.currentTime;
    });
  }
  /** fetch every line of the level up front so the first line is not late */
  preloadVoices(ids: string[]) { for (const id of ids) if (!this.voiceBufs.has(id) && this.sfx.ctx) this.playVoiceLoad(id); return Promise.all(ids.map((id) => this.voiceBufs.get(id) ?? null)); }
  /** every voiced line of this level (its cutscenes), so the hold screen can load them before the cold open */
  lineIds() {
    const ids: string[] = [];
    for (const b of this.r.lv.beats) if (b.k === 'cut') for (const sh of CUTS[b.id].shots) if (sh.line) { ids.push(sh.line.id); if (sh.line.who === 'juno') for (const f of this.r.lv.forms) if (this.voIndex[`${sh.line.id}.${f}`]) ids.push(`${sh.line.id}.${f}`); }
    return ids;
  }
  playVoiceLoad(id: string) { const c = this.sfx.ctx!; this.voiceBufs.set(id, fetch(`./audio/vo/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? c.decodeAudioData(b) : null)).catch(() => null)); }
  setNpc(form: FormId | null, person = '') {
    if (this.npc) { this.root.remove(this.npc.root); this.npc = null; this.npcForm = null; }
    if (!form || !this.r.npc) return;
    const who = PERSON[person] ?? { key: form, form };
    const v = this.makeChar(who.key); v.root.position.set(this.r.npc.x, 0, this.r.npc.z); this.root.add(v.root); this.npc = v; this.npcForm = who.form; this.npcKey = who.key;
    setGesture(this.actors.npc, 'none'); this.looks.npc = 'face:juno';
  }
  /** Ennis lands on the deck in front of Juno and lies on his back, head towards him; going, he fades into the Spindle's light */
  setEnnis(on: boolean) {
    if (!on) { if (this.ennis) this.ennisFade = 0; return; }
    if (this.ennis) { this.root.remove(this.ennis.root); this.ennis = null; }
    const v = this.makeChar('ennis'), p = this.sim.p.b, yaw = p.yaw, H = STATS.airmail.height;
    v.root.position.set(p.x + Math.sin(yaw) * (H + 0.75), 0, p.z + Math.cos(yaw) * (H + 0.75)); v.root.rotation.y = yaw;
    // on his back: the body is laid flat about the feet (head towards Juno), the acting moves the arms and head
    v.shakeG.rotation.x = -Math.PI / 2; v.shakeG.position.y = 0.16;
    this.root.add(v.root); this.ennis = v; this.ennisFade = -1;
    this.actors.ennis = actor0(3.7); setGesture(this.actors.ennis, 'lie'); this.actors.ennis.t = 9;
  }
  screen: THREE.Mesh | null = null;
  /** the Halcyon screen Sevh speaks from: her face, filmed live from her own small scene (stepSevh), on oxblood with gold
   *  edging, and the archive's notice for Juno under her once she names him */
  broadcast(on: boolean) {
    if (!on) { if (this.screen) { this.root.remove(this.screen); this.screen = null; } return; }
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(1024, 512, { samples: 4 }); this.rt.texture.colorSpace = THREE.LinearSRGBColorSpace; }
    const g = new THREE.Group(); g.position.set(0, 6, -16.9);
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 5.6), new THREE.MeshStandardMaterial({ color: '#1a1414', roughness: 0.4, metalness: 0.6 })); frame.position.z = -0.05; g.add(frame);
    const vid = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: this.rt.texture })); g.add(vid);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const c = cv.getContext('2d')!;
    c.strokeStyle = '#e0b25a'; c.lineWidth = 6; c.strokeRect(14, 14, 996, 484);
    c.fillStyle = '#e0b25a'; c.font = '600 26px system-ui'; c.textAlign = 'left'; c.fillText('HALCYON PRESERVES  /  PUBLIC SAFETY NOTICE', 40, 58);
    const gr = c.createLinearGradient(0, 330, 0, 512); gr.addColorStop(0, 'rgba(20,4,6,0)'); gr.addColorStop(0.35, 'rgba(20,4,6,0.85)'); c.fillStyle = gr; c.fillRect(14, 330, 996, 168);
    c.textAlign = 'center'; c.font = '900 64px system-ui'; c.fillStyle = '#f4e2b8'; c.fillText('JUNO', 512, 420);
    c.font = '800 36px system-ui'; c.fillStyle = '#e0b25a'; c.fillText('DESTROYER OF THE UNIVERSE', 512, 466);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, opacity: 0 })); top.position.z = 0.01; g.add(top);
    this.noticeM = top;
    this.root.add(g); this.screen = g as unknown as THREE.Mesh;
  }
  chimneyFall(on: boolean) {
    if (!on) { if (this.chimney) { this.root.remove(this.chimney); this.chimney = null; } return; }
    const g = new THREE.Group(); g.position.set(0, 0, -17);
    const c = new THREE.Mesh(cylGeo(2.1, 2.4, 26, 20), this.mats.brick); c.position.y = 13; c.castShadow = true; g.add(c);
    const lip = new THREE.Mesh(cylGeo(2.5, 2.5, 0.8, 20), this.mats.brickD); lip.position.y = 25.6; g.add(lip);
    this.root.add(g); this.chimney = g;
  }

  // ------------------------------------------------------------------ (region-1 polish) acting, cameras by the actors' heads
  actors: Record<Who, Actor> = { juno: actor0(1.1), npc: actor0(2.3), ennis: actor0(3.7), boss: actor0(4.1), sevh: actor0(5.9) };
  shotKey = ''; pending: Cast[] = []; speaking: Who | null = null;
  playerView: CharView | null = null; enemyView: (e: Enemy) => CharView | null = () => null;
  tv = new THREE.Vector3(); tv2 = new THREE.Vector3(); tv3 = new THREE.Vector3();
  /** the world position of an actor's face (its head joint, a little up), or null */
  head(who: Who, out = new THREE.Vector3()): THREE.Vector3 | null {
    const foe = this.r.boss ?? this.nearFoe();
    const v = who === 'juno' ? this.playerView : who === 'npc' ? this.npc : who === 'ennis' ? this.ennis : who === 'boss' ? (foe ? this.enemyView(foe) : null) : this.sevhV;
    if (!v) return null;
    v.joints.head.getWorldPosition(out); out.y += 0.06 * v.root.scale.y; return out;
  }
  /** the foe a shot means when there is no boss: the nearest live one that is not a lacquered person */
  nearFoe(): Enemy | null { const p = this.sim.p.b; let best: Enemy | null = null, bd = 1e9; for (const e of this.sim.enemies) { if (e.state === 'dead' || e.kind === 'statue') continue; const d = Math.hypot(e.b.x - p.x, e.b.z - p.z); if (d < bd) { bd = d; best = e; } } return best; }
  heightOf(who: Who) { return who === 'juno' ? STATS[this.sim.p.form].height : who === 'npc' && this.npcForm ? STATS[this.npcForm].height : who === 'ennis' ? STATS.airmail.height : who === 'boss' && (this.r.boss ?? this.nearFoe()) ? (this.r.boss ?? this.nearFoe())!.b.h : 1.7; }
  yawOf(who: Who) { return who === 'juno' ? this.sim.p.b.yaw : who === 'npc' && this.npc ? this.npc.root.rotation.y : who === 'ennis' && this.ennis ? this.ennis.root.rotation.y : who === 'boss' && (this.r.boss ?? this.nearFoe()) ? (this.r.boss ?? this.nearFoe())!.b.yaw : 0; }
  lookAt(l: Look, player: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    if (Array.isArray(l)) return out.set(l[0], l[1], l[2]);
    if (l === 'player') return out.copy(player).add(this.tv2.set(0, STATS[this.sim.p.form].height * 0.85, 0));
    if (l === 'light') return out.copy(this.light.position);
    if (l === 'screen') return out.set(0, 6, -16.9);
    if (l === 'wrist') { if (this.playerView) return this.playerView.joints.handL.getWorldPosition(out); return out.copy(player); }
    if (l === 'boss' || l === 'npc') return this.head(l, out) ?? out.copy(player);
    const who = l.slice(5) as Who; return this.head(who, out) ?? out.copy(player).add(this.tv2.set(0, 1.3, 0));
  }
  /** the eye line in the actor's body frame (yaw, pitch; radians) from its head to a look target */
  eye(who: Who, l: Look | null | undefined, player: THREE.Vector3): [number, number] | null {
    if (!l) return null;
    const h = this.head(who, this.tv); if (!h) return null;
    const t = this.lookAt(l, player, this.tv2), dx = t.x - h.x, dy = t.y - h.y, dz = t.z - h.z, yaw = this.yawOf(who);
    const lz = dx * Math.sin(yaw) + dz * Math.cos(yaw), lx = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    return [Math.atan2(lx, lz), -Math.atan2(dy, Math.hypot(lx, lz))];
  }
  looks: Partial<Record<Who, Look | null>> = {};
  /** Juno's pose in a cutscene: the captured idle (or what the sim is doing) with the shot's gesture, eye line and talk */
  playerPose(form: FormId, anim: AnimCtx, player: THREE.Vector3): Pose | null {
    if (!this.r.cut) return null;
    const a = this.actors.juno; if (a.g === 'none' && !a.talk && !this.looks.juno) return null;
    const pd = actPD(form, evalPD(anim), a, anim.t, this.eye('juno', this.looks.juno, player));
    const pose = resolve(form, pd);
    return GROUND.has(a.g) || GROUND.has(a.prev) ? groundPose(RIGS[form], pose) : pose;
  }
  /** an NPC (the trial person, Ennis): idle capture of its rig plus the acting */
  poseNpc(v: CharView, who: Who, form: FormId, t: number, player: THREE.Vector3) {
    const a = this.actors[who];
    // (review of the 1-1 clip) a body on its back gets no standing idle under it: AIRMAIL's idle leans 20 degrees forward at
    // the hips, which laid flat held Ennis's head and chest half a metre off the deck ("floating at an angle"). Flat, breathing.
    const lying = a.g === 'lie' || a.g === 'lie_reach';
    const br = Math.sin(t * 1.9 + a.seed);
    const base: PD = lying ? { chest: [-2 - 1.5 * br, 0, 0], spine: [-1, 0, 0] } : evalPD({ ...ctx0(form), t: t + a.seed * 3 });
    const pd = actPD(form, base, a, t, lying ? null : this.eye(who, this.looks[who], player));
    let pose = resolve(form, pd);
    if (GROUND.has(a.g) || GROUND.has(a.prev)) pose = groundPose(RIGS[form], pose);
    v.apply(pose);
  }
  // the falling courier (cold open): a blue-white light out of the cloud onto the deck
  light = new THREE.Group(); lightCore!: THREE.Mesh; lightHalo!: THREE.Mesh; lightL!: THREE.PointLight; lightOn = false; lightT = 0;
  makeLight() {
    this.lightCore = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#bfe6ff').multiplyScalar(6), toneMapped: true }));
    this.lightL = new THREE.PointLight('#9fd8ff', 0, 60, 1.4);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(4, 40, 28), new THREE.MeshBasicMaterial({ color: '#6fb8ff', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lightHalo = halo; this.light.add(this.lightCore, this.lightL, halo); this.lightCore.visible = halo.visible = false; this.root.add(this.light); // (the lamp stays in the scene at 0: hiding a light rebuilds every material, a hitch as the shot starts)
    this.root.add(this.keyL);
  }
  /** (review of the 1-2 and 1-3 clips: faces in close-ups were dark shapes against lit walls) a film key for the acted
   *  shots: a soft warm lamp beside the lens on the subject's face, as bright at any distance. Always in the scene at 0
   *  so no material is rebuilt when a cutscene starts */
  keyL = new THREE.PointLight('#ffe6cc', 0, 0, 2); keyK = 0;
  stepLight(dt: number) {
    const r = this.r, c = r.cut;
    const on = !!c && c.id === 'cold_open' && r.shot === 1;
    if (on) {
      const k = Math.min(1, r.shotF / c!.shots[1].f), e = k * k;
      // from high over the bay, falling steep and fast towards the deck beside Juno
      this.light.position.set(90 - 87 * e, 70 - 69.2 * e, -40 + 41.6 * e);
      // (review of the 1-1 clip) the light ends 3 m from the lens: at full size its core and halo filled the frame white for a
      // second. It shrinks to a hard point as it comes in and the lamp stays under what the deck can take; the impact flash is short
      const near = Math.max(0, (k - 0.6) / 0.4);
      this.lightCore.scale.setScalar(1 - 0.8 * near); this.lightHalo.scale.setScalar(1 - 0.7 * near); (this.lightHalo.material as THREE.MeshBasicMaterial).opacity = 0.2 * (1 - 0.75 * near);
      this.lightCore.visible = this.lightHalo.visible = true; this.lightL.intensity = 400 + 500 * e;
      this.fx.spark(this.light.position.x, this.light.position.y, this.light.position.z, 8, '#bfe6ff', 3, { size: 0.25, life: 1.4 });
      this.lightOn = true;
    } else if (this.lightOn) {
      this.lightOn = false; this.lightCore.visible = this.lightHalo.visible = false; this.lightL.intensity = 0;
      // the impact: a flash ring on the deck, spray and sparks where Ennis lands
      const x = 3, z = 1.6; this.fx.ring(x, 0.05, z, 0.3, 6, '#bfe6ff', 0.6, true); this.fx.spark(x, 0.6, z, 60, '#bfe6ff', 10, { up: 5, size: 0.05, life: 0.9 }); this.fx.spark(x, 0.2, z, 50, '#e8f4ff', 6, { up: 3, size: 0.03, life: 1.2, g: 6 });
      (this.sfx as any).thunder?.(40, 1.2);
    }
    void dt;
  }
  // Sevh's broadcast: her model in its own small scene, filmed onto the Halcyon screen (a render target)
  sevhV: CharView | null = null; sevhScene: THREE.Scene | null = null; sevhCam: THREE.PerspectiveCamera | null = null; rt: THREE.WebGLRenderTarget | null = null;
  renderer: THREE.WebGLRenderer | null = null; noticeM: THREE.Mesh | null = null;

  /** per render frame; returns true when a cutscene owns the camera */
  update(dt: number, camera: THREE.PerspectiveCamera, player: THREE.Vector3, enemyView: (e: Enemy) => CharView | null, playerView: CharView): boolean {
    const r = this.r, t = performance.now() / 1000;
    this.enemyView = enemyView; this.playerView = playerView;
    // pickups spin and bob
    for (const g of this.pickMeshes.values()) { g.rotation.y += dt * 1.6; g.position.y += Math.sin(t * 2.4) * 0.002; }
    // the cast: gestures and eye lines from the shot, talk while the actor's line is spoken
    const key = r.cut ? `${r.cut.id}:${r.shot}` : '';
    if (key !== this.shotKey) {
      this.shotKey = key; const sh = r.cut?.shots[Math.max(0, r.shot)];
      this.pending = [...(sh?.cast ?? [])].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
      if (!r.cut) { for (const w of Object.keys(this.actors) as Who[]) { if (w !== 'ennis') setGesture(this.actors[w], 'none'); this.looks[w] = null; } }
    }
    // (a big form's raised fists filled its own close-up: it squares up in 'stance' instead)
    while (this.pending.length && (this.pending[0].at ?? 0) <= r.shotF) { const c = this.pending.shift()!; if (c.g) setGesture(this.actors[c.who], c.who === 'juno' && c.g === 'fists' && this.heightOf('juno') > 2.4 ? 'stance' : c.g); if (c.look !== undefined) this.looks[c.who] = c.look; }
    for (const w of Object.keys(this.actors) as Who[]) { const a = this.actors[w]; a.t += dt; a.talk += ((this.capT > 0.15 && this.speaking === w ? 1 : 0) - a.talk) * Math.min(1, dt * 6); }
    // the trial person: its own model, lit softly (the memory), facing Juno unless the shot turns it; posed by the acting
    if (this.npc && this.npcForm) {
      if (!r.cut) { this.looks.npc = 'face:juno'; }
      this.npc.root.rotation.y = Math.atan2(player.x - this.npc.root.position.x, player.z - this.npc.root.position.z);
      this.poseNpc(this.npc, 'npc', this.npcForm, t, player);
      this.npc.flash(0.04 + 0.02 * Math.sin(t * 2), '#9dffc8');
      for (const ch of Object.keys(MODELS[this.npcKey]?.channels ?? {})) this.npc.glow(ch, (ch === 'orb' ? 0.35 : 0.9) + 0.2 * Math.sin(t * 1.3)); // (f1 clip: Pim was a white ball: her orb at full glow in a close-up)
    }
    if (this.ennis) {
      this.poseNpc(this.ennis, 'ennis', 'airmail', t, player);
      for (const ch of ['edge', 'spark', 'eye']) this.ennis.glow(ch, ch === 'eye' ? 0.6 : 0.25 + 0.15 * Math.sin(t * 5));
      if (this.ennisFade >= 0) { this.ennisFade += dt; const k = Math.max(0, this.ennisFade - 1.2) / 1.6; this.ennis.flash(Math.min(1, k * 1.4), '#9dffc8'); if (Math.random() < k * 2) { const p = this.ennis.joints.chest.getWorldPosition(this.tv); this.fx.spark(p.x, p.y, p.z, 4, '#9dffc8', 1.5, { up: 2.5, size: 0.04, life: 1.4 }); } if (k >= 1) { this.root.remove(this.ennis.root); this.ennis = null; this.ennisFade = -1; } }
    }
    this.stepLight(dt);
    this.stepFaces(dt, t);
    // (puzzles) the cover drops when the lever is pulled; the shutter rides its counterweight; Pip's card fades
    if (this.cover) { const on = this.sim.props.some((q) => q.kind === 'lever' && q.on); if (on) { this.cover.visible = true; this.cover.position.y = Math.max(0.08, this.cover.position.y - dt * 14); } }
    if (this.shut) { const sb = this.sim.boxes.find((x) => x.name === 'shutter'); const want = sb?.bottom ? sb.bottom : 0; this.shut.position.y += (want - this.shut.position.y) * Math.min(1, dt * (want > 0 ? 3 : 9)); }
    if (CALM) this.pipT -= dt;
    if (this.pipEl) { this.pipT -= dt; this.pipEl.style.opacity = this.pipT > 0 && !r.cut ? '1' : '0'; }
    this.markProps(t);
    this.stepSevh(dt, t);
    // the falling chimney: tips over 1.5 s from the far kiln towards the camera, lands across the pit, then is drawn as the bridge box
    if (this.chimney) { const k = Math.min(1, Math.max(0, r.chimF / 90)); this.chimney.rotation.x = (k * k) * (Math.PI / 2); this.chimney.visible = r.chimF < 92; }
    // captions, hint, goal, titles
    this.capT -= dt; this.cap.style.opacity = this.capT > 0 ? '1' : '0';
    // (review of the 1-1 clip) the level title never sits over a fight or a cutscene: a foe within 14 m or a cut takes it down
    if (this.titleT > 0 && this.titleLevel && (r.cut || this.sim.enemies.some((e) => e.state !== 'dead' && e.kind !== 'statue' && Math.hypot(e.b.x - player.x, e.b.z - player.z) < 14))) this.titleT = 0;
    this.titleT -= dt; this.title.style.opacity = this.titleT > 0 ? '1' : '0';
    if (CALM) {
      // (quality reset) the goal shows for a few seconds when it changes; a hint only when the player is stuck
      if (!r.cut) this.goalT -= dt; this.goalEl.style.opacity = !r.cut && this.goalT > 0 ? '1' : '0';
      let hint = r.cut ? '' : this.stuck.update(tr(r.hint), dt); if (!r.cut && this.pipT > 0 && this.calmPip) hint = this.calmPip;
      if (hint && this.hintEl.textContent !== hint) this.hintEl.textContent = hint; this.hintEl.style.opacity = hint ? '1' : '0';
    } else {
    this.goalEl.style.opacity = r.cut ? '0' : '1'; // cutscenes are clean frames
    const hint = r.cut ? '' : tr(r.hint); if (this.hintEl.textContent !== hint) this.hintEl.textContent = hint; this.hintEl.style.opacity = hint ? '1' : '0';
    }
    if (r.boss && r.boss.state !== 'dead') this.bossFill.style.width = `${Math.max(0, r.boss.hp / r.boss.hpMax) * 100}%`;
    // letterbox
    this.letter += ((r.cut ? 1 : 0) - this.letter) * Math.min(1, dt * 4);
    this.barTop.style.height = this.barBot.style.height = `${this.letter * 11}vh`;
    if (!r.cut) { if (this.keyK > 0) { this.keyK = Math.max(0, this.keyK - dt * 5); this.keyL.intensity *= 0.8; if (this.keyK === 0) this.keyL.intensity = 0; } return false; }
    const sh: Shot = r.cut.shots[Math.max(0, r.shot)]; if (!sh) return false;
    const k = Math.min(1, r.shotF / sh.f), e = k * k * (3 - 2 * k);
    const a = new THREE.Vector3(...sh.from).lerp(new THREE.Vector3(...sh.to), e);
    let pos: THREE.Vector3, look: THREE.Vector3;
    if (sh.mode && sh.who) {
      const who = sh.who, s = this.heightOf(who) / 1.45, hd = this.head(who) ?? player.clone().add(new THREE.Vector3(0, 1.3, 0));
      look = this.lookAt(sh.look, player);
      if (sh.mode === 'ots') {
        const fx = look.x - hd.x, fz = look.z - hd.z, fl = Math.hypot(fx, fz) || 1, ux = fx / fl, uz = fz / fl;
        // (region-1 review) BRAWNSTONE is as wide as it is tall: over ITS shoulder means well out past the fist, and higher
        const wide = who === 'juno' && this.sim.p.form === 'brawn' ? 1.7 : 0, ax = a.x * s + Math.sign(a.x || 1) * wide;
        pos = new THREE.Vector3(hd.x - uz * ax - ux * a.z * s, hd.y + a.y * s + wide * 0.5, hd.z + ux * ax - uz * a.z * s);
        // frame both: look at a point between the shoulder and the target, weighted to the target
        look = hd.clone().lerp(look, 0.75);
      } else {
        const yaw = this.yawOf(who), ux = Math.sin(yaw), uz = Math.cos(yaw);
        // (GPU look) a close-up of BRAWNSTONE at a person's distance was filled by its own raised fists: a big, wide form is
        // framed from further back and a little higher (its fists cast 'stance' too, see the cast loop)
        const back = who === 'juno' && this.sim.p.form === 'brawn' ? 1.7 : 1, up = back > 1 ? 0.25 * s : 0;
        pos = new THREE.Vector3(hd.x + ux * a.z * s * back - uz * a.x * s, hd.y + a.y * s + up, hd.z + uz * a.z * s * back + ux * a.x * s);
      }
    } else if (sh.rel) {
      const yaw = this.sim.p.b.yaw, s = STATS[this.sim.p.form].height / 1.45;
      pos = new THREE.Vector3((a.x * Math.cos(yaw) + a.z * Math.sin(yaw)) * s, a.y * s, (-a.x * Math.sin(yaw) + a.z * Math.cos(yaw)) * s).add(player);
      look = this.lookAt(sh.look, player);
    } else { pos = a; look = this.lookAt(sh.look, player); }
    // the key stands by the subject like a lamp on a set (1.6 m towards the lens, to one side and above, at the subject's scale):
    // beside the lens it burned out the shoulder the shot looks over
    { const staged = !!(sh.mode && sh.who), tgt = sh.mode === 'cu' && sh.who ? (this.head(sh.who) ?? look) : this.lookAt(sh.look, player, new THREE.Vector3()), sc = Math.max(0.06, (sh.who && sh.mode === 'cu' ? this.heightOf(sh.who) : 1.7) / 1.7);
      this.keyK += ((staged ? 1 : 0) - this.keyK) * Math.min(1, dt * 5);
      if (staged) { const fw = this.tv.copy(tgt).sub(pos); fw.y = 0; fw.normalize(); this.keyL.position.set(tgt.x - fw.x * 1.6 * sc - fw.z * 1.2 * sc, tgt.y + 0.9 * sc, tgt.z - fw.z * 1.6 * sc + fw.x * 1.2 * sc); }
      this.keyL.intensity = this.keyK * 1.1 * 5.0 * sc * sc; }
    if (this.camPos.lengthSq() === 0 || r.shotF < 2 || SNAP) { this.camPos.copy(pos); this.camLook.copy(look); }
    this.camPos.lerp(pos, Math.min(1, dt * 6)); this.camLook.lerp(look, Math.min(1, dt * 6));
    camera.position.copy(this.camPos); camera.lookAt(this.camLook);
    // a hand-held drift (two slow sines), never a static frame
    camera.rotation.z += Math.sin(t * 0.7) * 0.004; camera.rotateX(Math.sin(t * 0.53) * 0.003); camera.rotateY(Math.sin(t * 0.41 + 1) * 0.003);
    camera.fov = sh.fov ?? 42; camera.updateProjectionMatrix();
    return true;
  }
  /** readable puzzles: the props the current puzzle needs get a pulsing ring and a soft beam of light (no pixel hunting) */
  markProps(t: number) {
    if (!this.marks.parent) this.root.add(this.marks);
    const b = this.r.beat, need = b?.k === 'puzzle' && !this.r.cut ? this.sim.props.filter((q) => b.props.includes(q.kind) && !q.on) : [];
    while (this.marks.children.length < need.length) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40), new THREE.MeshBasicMaterial({ color: '#39ff88', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#39ff88', transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beam.position.y = 3.5; g.add(beam);
      this.marks.add(g);
    }
    this.marks.children.forEach((g, i) => { const q = need[i]; g.visible = !!q; if (q) { g.position.set(q.x, q.kind === 'plate' ? 0 : 0, q.z); const k = 1 + 0.12 * Math.sin(t * 4 + i); g.scale.set(k, 1, k);
      // (seen on the GPU in the trial) the marker is there to be found from across the yard: with the player standing in it, and
      // most of all an 8 cm one whose lens is inside the beam, it turned the whole picture green. Arrived: the beam goes, the ring dims
      const near = Math.hypot(q.x - this.sim.p.b.x, q.z - this.sim.p.b.z), far = Math.max(0, Math.min(1, (near - 1.4) / 1.6));
      g.children[1].visible = far > 0.02; ((g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.07 * far; ((g.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.48 * far; } });
  }
  stepSevh(_dt: number, t: number) {
    const on = !!this.screen && !!this.renderer;
    if (!on) return;
    if (!this.sevhScene) {
      const sc = new THREE.Scene(); sc.background = new THREE.Color('#1a0608'); sc.environment = this.scene.environment; sc.environmentIntensity = 0.6;
      const key = new THREE.DirectionalLight('#ffe2b0', 2.6); key.position.set(1.2, 2.4, 2); sc.add(key);
      const rim = new THREE.DirectionalLight('#e0b25a', 2.2); rim.position.set(-2, 2, -2); sc.add(rim);
      sc.add(new THREE.HemisphereLight('#6a4a3a', '#140404', 0.8));
      const back = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ color: '#2a0c10' })); back.position.set(0, 1.6, -1.2); sc.add(back);
      for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 4), new THREE.MeshBasicMaterial({ color: '#5a2a14' })); b.position.set(-1.5 + i * 0.5, 1.6, -1.15); sc.add(b); }
      const v = this.makeChar('sevh'); v.root.scale.setScalar(1.12); sc.add(v.root); this.sevhV = v;
      const cam = new THREE.PerspectiveCamera(26, 2, 0.05, 20); cam.position.set(0.15, 1.82, 1.75); cam.lookAt(0, 1.72, 0);
      this.sevhScene = sc; this.sevhCam = cam;
    }
    // her pose: still, upright, the hands moving with the words (the varnisher rig: explicit joints)
    const a = this.actors.sevh, v = this.sevhV!;
    const base: Record<string, [number, number, number]> = { spine: [2, 0, 0], chest: [-3, 0, 0], neck: [2, 0, 0], head: [4, Math.sin(t * 0.4) * 3, 0], armL: [-6, 0, 8], foreL: [-24, 0, 0], armR: [-6, 0, -8], foreR: [-24, 0, 0], thighL: [0, 0, 2], shinL: [0, 0, 0], thighR: [0, 0, -2], shinR: [0, 0, 0] };
    const pd = actPD('human', base as any, a, t, null) as any;
    const j: any = {}; for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'tail']) { const q = pd[n] ?? [0, 0, 0]; j[n] = [q[0] * Math.PI / 180, q[1] * Math.PI / 180, q[2] * Math.PI / 180]; }
    v.apply({ j, y: 0, p: 0, ry: 0 } as Pose); v.glow('eye', 0.8); v.glow('edge', 0.7);
    const rnd = this.renderer!, prev = rnd.getRenderTarget();
    rnd.setRenderTarget(this.rt); rnd.render(this.sevhScene!, this.sevhCam!); rnd.setRenderTarget(prev);
    // the name card comes up under her as she says it (the second shot)
    if (this.noticeM) (this.noticeM.material as THREE.MeshBasicMaterial).opacity = this.r.cut?.id === 'brand' && this.r.shot >= 1 && this.r.shotF > 70 || this.r.shot >= 2 ? 1 : 0;
  }
  ennisFade = -1;
  onResult: ((res: { knots: number }) => void) | null = null;
  showResult(res: { level: string; frames: number; knots: number; pages: number; pagesOf: number; rank: string; deaths: number; freed: number }) {
    const m = Math.floor(res.frames / 3600), s = Math.floor(res.frames / 60) % 60;
    if (CALM) {
      // (quality reset, LOOK.md section 7) a quiet results card: the level's name, the time and what was saved, in a
      // plain face on a dark glass panel. No rank letter, no green, no shop prompt; the Spindle tree stays behind T.
      const row = (k: string, v: string) => `<div style="display:flex;justify-content:space-between;gap:3vw;border-top:1px solid rgba(255,255,255,.08);padding:.7vh 0"><span style="color:#8f979c">${k}</span><span>${v}</span></div>`;
      this.card.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;display:none;min-width:26vw;padding:3.2vh 2.6vw 2.4vh;background:rgba(10,13,16,.78);backdrop-filter:blur(6px);border:0;border-left:2px solid rgba(217,210,196,.5);color:#e4e1da;font:400 1.7vh/1.5 system-ui,sans-serif;letter-spacing:.02em';
      this.card.innerHTML = `<div style="font:500 1.3vh system-ui;letter-spacing:.32em;color:#8f979c">${tr(`LEVEL ${res.level}`)}</div><div style="font:300 3.6vh system-ui;letter-spacing:.04em;margin:.4vh 0 1.8vh">${tr(this.r.lv.name)}</div>
        ${row(tr('Time'), `${m}:${String(s).padStart(2, '0')}`)}${res.freed ? row(tr('People freed'), String(res.freed)) : ''}${row(tr("Pip's pages"), `${res.pages} / ${res.pagesOf}`)}${row(tr('Knots'), String(res.knots))}
        <div style="margin-top:1.8vh;font-size:1.4vh;color:#8f979c">${tr('Next:')} ${nextName(res.level)}</div>`;
      this.card.style.display = 'block'; this.bossEl.style.display = 'none'; return;
    }
    this.card.innerHTML = `<div style="font:800 1.5vh system-ui;letter-spacing:.3em;color:#39ff88">${tr(`LEVEL ${res.level} CLEAR`)}</div><div style="font:900 4.2vh system-ui;margin:.6vh 0 1.4vh">${tr(this.r.lv.name).toUpperCase()}</div>
      <div>${tr('Style rank')} <b style="color:#b6ff3a">${res.rank}</b></div><div>${tr('Time')} ${m}:${String(s).padStart(2, '0')}</div><div>${tr('Knots earned')} <b>${res.knots}</b></div><div>${tr("Pip's pages")} ${res.pages} / ${res.pagesOf}</div>${res.freed ? `<div>${tr('People freed')} ${res.freed}</div>` : ''}
      <div style="margin-top:1.4vh;font-size:1.5vh;color:#9dbfa9">${tr('Next:')} ${nextName(res.level)}</div><div style="margin-top:.6vh;font-size:1.4vh;color:#b6ff3a;letter-spacing:.1em">${tr('T: SPEND YOUR KNOTS ON THE SPINDLE TREE')}</div>`;
    this.card.style.display = 'block';
    this.bossEl.style.display = 'none';
  }
  dispose() { this.rt?.dispose(); this.pipEl?.remove(); for (const el of [this.barTop, this.barBot, this.cap, this.goalEl, this.hintEl, this.bossEl, this.memory, this.card, this.title]) el.remove(); this.scene.remove(this.root); }
}
let rivetM: THREE.Material | null = null;
function cargoRivet() { return rivetM ??= new THREE.MeshStandardMaterial({ color: '#5e5a52', roughness: 0.5, metalness: 0.6 }); }
function nextName(id: string) { return id === '1-1' ? '1-2 Kiln Row' : id === '1-2' ? '1-3 Twelve Chimneys' : 'Region 2: Last Orders (not built yet)'; }
void BOSSES; void CUTS;
