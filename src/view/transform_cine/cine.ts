// The first-time transformation cinematic (6-10 s, skippable). It has its own scene and camera and draws through the
// game's renderer and post chain while the game is paused, then hands back to the short in-game transformation.
// The beats, shots, materials and props of each form live in specs.ts; the sound bed and the shout are rendered offline
// (tools/transform) and played on the game's own audio graph, on the audio clock, so picture and sound stay in sync.
import * as THREE from 'three';
import type { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import type { Post } from '../post.ts';
import type { Sfx } from '../../audio/sfx.ts';
import type { CharView } from '../character.ts';
import { FX } from '../fx.ts';
import { STATS } from '../../sim/moves.ts';
import type { FormId } from '../../sim/moves.ts';
import { evalPD, resolve, ctx0 } from '../../anim/poses.ts';
import type { PD } from '../../anim/poses.ts';
import { actor0, setGesture, actPD } from '../../anim/perform.ts';
import type { Actor, Gesture } from '../../anim/perform.ts';
import type { JointName, V3 } from '../../anim/rigs.ts';
import { cineFor } from './specs.ts';
import type { CineSpec, Shot } from './specs.ts';
import { Weave } from './weave.ts';
import { Ribbons } from './ribbons.ts';
import { Backdrop, Loom, memorySet } from './space.ts';

export interface CineHost {
  renderer: THREE.WebGLRenderer; post: Post; sfx: Sfx; quality: string; env: THREE.Texture | null;
  /** a skinned view for a model key on a rig key, or null when that model is not loaded */
  make: (key: string, rig: string) => CharView | null;
  /** the form's display name (for a form that has no spec yet) */
  name?: (form: string) => string;
}
type Mode = 'first' | 'always' | 'off';
let STORE = 'juno.cine';
/** (test cheats) a test session keeps the seen cinematics under another key */
export function cineTestSession() { STORE = 'juno.cheat.cine'; }
/** the player's setting and the forms whose cinematic has been seen (localStorage) */
export const cineSettings = {
  read(): { mode: Mode; seen: string[] } { try { const o = JSON.parse(localStorage.getItem(STORE) || '{}'); return { mode: o.mode === 'always' || o.mode === 'off' ? o.mode : 'first', seen: Array.isArray(o.seen) ? o.seen : [] }; } catch { return { mode: 'first', seen: [] }; } },
  write(o: { mode: Mode; seen: string[] }) { try { localStorage.setItem(STORE, JSON.stringify(o)); } catch { /* private mode */ } },
  get mode(): Mode { return this.read().mode; },
  set mode(m: Mode) { const o = this.read(); o.mode = m; this.write(o); },
  seen(form: string) { return this.read().seen.includes(form); },
  markSeen(form: string) { const o = this.read(); if (!o.seen.includes(form)) o.seen.push(form); this.write(o); },
  reset() { const o = this.read(); o.seen = []; this.write(o); },
};

const ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const cl = (k: number) => Math.max(0, Math.min(1, k));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const R = Math.PI / 180;
const CULTURE_G: Record<string, Gesture> = { wall: 'offer', ring: 'bow', relay: 'offer', workshop: 'turn_back', canopy: 'hold_wrist_up', raft: 'hand_chest', none: 'offer' };

interface Stream { o: number; ts: number; far: THREE.Vector3; a0: number; turns: number; r: number; hit: boolean; w: number }
interface Flier { a: THREE.Vector3; b: THREE.Vector3; ts: number; dur: number; spin: THREE.Vector3; s: number; done: boolean }
interface Strand { a: THREE.Vector3; j: JointName; ts: number; snap: number }

export class TransformCine {
  active = false;
  /** (tests, contact sheets) hold the clock at this second */
  hold: number | null = null;
  host: CineHost; light: boolean;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(38, 16 / 9, 0.05, 300);
  fx: FX; ribbons: Ribbons; backdrop: Backdrop; loom: Loom | null = null;
  key = new THREE.DirectionalLight('#fff1e0', 2.4); rim = new THREE.DirectionalLight('#39ff88', 3); hemi = new THREE.HemisphereLight('#2c3a34', '#050605', 0.7);
  memLight = new THREE.PointLight('#ffd6a0', 0, 14, 1.6);
  views = new Map<string, CharView>(); weaves = new Map<CharView, Weave>();
  spec!: CineSpec; juno: CharView | null = null; form: CharView | null = null; person: CharView | null = null; personRig = '';
  mem: { group: THREE.Group; tick: (t: number) => void } | null = null;
  aJ: Actor = actor0(1); aF: Actor = actor0(2); aP: Actor = actor0(3);
  t = 0; tw = 0; slow = 1; t0 = 0; usingAudio = false; last = 0; done: (() => void) | null = null; ending = -1;
  streams: Stream[] = []; fliers: Flier[] = []; strands: Strand[] = [];
  flierMesh: THREE.InstancedMesh | null = null;
  bed: AudioBufferSourceNode | null = null; shoutSrc: AudioBufferSourceNode | null = null; outG: GainNode | null = null; musicWas = 0.5;
  audio = new Map<string, Promise<AudioBuffer | null>>();
  ui: HTMLDivElement; title: HTMLDivElement; cap: HTMLDivElement; flash: HTMLDivElement; mem2d: HTMLDivElement;
  private fired = new Set<string>(); private exposureWas = 1; private tmp = new THREE.Vector3(); private tmp2 = new THREE.Vector3();
  private col = new THREE.Color(); private shake = 0;

  constructor(host: CineHost) {
    this.host = host; this.light = host.quality === 'mobile' || host.quality === 'low';
    const s = this.scene; s.background = new THREE.Color('#000000'); s.fog = new THREE.FogExp2('#000000', 0.028);
    s.environment = host.env; s.environmentIntensity = 0.35;
    this.key.position.set(-3, 5, 4); this.rim.position.set(2.5, 3, -5); this.memLight.position.set(1.5, 2.6, 2.2);
    s.add(this.key, this.rim, this.hemi, this.memLight, this.cam);
    this.fx = new FX(s);
    this.ribbons = new Ribbons(this.light ? 40 : 90, 40); s.add(this.ribbons.mesh);
    this.backdrop = this.light ? new Backdrop(14, 8) : new Backdrop(30, 17); this.cam.add(this.backdrop.mesh);
    // the overlay: letterbox, the name slash, the memory caption, the flash back to the game
    const ui = this.ui = document.createElement('div');
    ui.style.cssText = 'position:fixed;inset:0;z-index:70;pointer-events:none;display:none;font-family:system-ui,"Segoe UI",sans-serif';
    ui.innerHTML = `<div style="position:absolute;left:0;right:0;top:0;height:9vh;background:#000"></div><div style="position:absolute;left:0;right:0;bottom:0;height:9vh;background:#000"></div>`;
    this.mem2d = document.createElement('div'); this.mem2d.style.cssText = 'position:absolute;inset:0;opacity:0;transition:opacity .25s;background:radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 38%, rgba(10,6,0,.78) 100%)';
    this.title = document.createElement('div');
    this.title.style.cssText = 'position:absolute;left:50%;top:62%;transform:translate(-50%,-50%) skewX(-12deg) scale(1.6);opacity:0;transition:opacity .12s,transform .28s cubic-bezier(.2,1.6,.4,1);font:900 italic 12vh system-ui;letter-spacing:.06em;color:#f2fff6;-webkit-text-stroke:2px #020403;padding:0 6vw;white-space:nowrap;border-top:3px solid var(--c);border-bottom:3px solid var(--c);background:linear-gradient(90deg,transparent,rgba(3,8,5,.86) 12%,rgba(3,8,5,.86) 88%,transparent);text-shadow:0 0 22px var(--c),0 0 3px #fff';
    this.cap = document.createElement('div');
    this.cap.style.cssText = 'position:absolute;left:5vw;bottom:12vh;opacity:0;transition:opacity .3s;color:#ffe9c8;text-shadow:0 2px 8px #000';
    this.flash = document.createElement('div'); this.flash.style.cssText = 'position:fixed;inset:0;z-index:71;pointer-events:none;background:#effff4;opacity:0';
    ui.append(this.mem2d, this.title, this.cap); document.body.append(ui, this.flash);
    addEventListener('keydown', (e) => { if (this.active && ['Enter', 'Escape', 'Space', 'KeyX', 'KeyJ', 'KeyK'].includes(e.code)) { e.preventDefault(); this.skip(); } }, true);
    addEventListener('pointerdown', () => { if (this.active && this.t > 0.4) this.skip(); }, true);
  }

  /** should the cinematic play for this form now (the player's setting and the seen flag) */
  wants(form: string): boolean {
    if (form === 'human') return false;
    const s = cineSettings.read();
    return s.mode === 'always' || (s.mode === 'first' && !s.seen.includes(form));
  }
  /** fetch and decode the form's sound bed and shout ahead of time */
  preload(form: string) {
    const sp = cineFor(form, this.host.name?.(form) ?? form.toUpperCase());
    // the shout: the voice cast's name shout for the form (tools/vo, the form's own body treatment), else my own (tools/transform)
    const shout = this.buf(`./audio/vo/forms/${sp.form}_name.mp3`).then((x) => x ?? this.buf(`./audio/transform/shout_${sp.voice}.mp3`));
    return Promise.all([this.buf(`./audio/transform/${sp.sound}.mp3`), shout]);
  }
  private buf(url: string): Promise<AudioBuffer | null> {
    let p = this.audio.get(url);
    if (!p) { const c = this.host.sfx.ctx; if (!c) return Promise.resolve(null); p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? c.decodeAudioData(b) : null)).catch(() => null); this.audio.set(url, p); }
    return p;
  }
  private view(key: string, rig: string, slot: string): CharView | null {
    const id = slot + ':' + key; let v = this.views.get(id);
    if (!v) { v = this.host.make(key, rig) ?? undefined; if (!v || !v.skin) return null; this.views.set(id, v); this.scene.add(v.root); }
    return v;
  }

  /** play the cinematic for `form`. `snap` is the last game frame (the room that falls away); onDone when it hands back */
  async play(form: string, snap: HTMLCanvasElement | null, onDone: () => void) {
    if (this.active) return;
    const sp = this.spec = cineFor(form, this.host.name?.(form) ?? form.toUpperCase());
    this.active = true; this.done = onDone; this.ending = -1; this.fired.clear();
    cineSettings.markSeen(form);
    // the cast: Juno, the form (its weave runs the other way on Juno), the person whose thread it is
    for (const v of this.views.values()) v.setVisible(false);
    this.juno = this.view('human', 'human', 'j'); this.form = this.view(form, form, 'f');
    this.person = (sp.personModel && this.view(sp.personModel, form, 'p')) || this.view(form, form, 'p');
    const wv = (v: CharView | null, inv: boolean) => { if (!v) return; let w = this.weaves.get(v); if (!w) { w = new Weave(v); this.weaves.set(v, w); } w.configure(sp.weave.mode, sp.weave.origins, sp.weave.cell, sp.weave.edge, sp.weave.core, inv); };
    wv(this.juno, true); wv(this.form, false);
    // the places
    if (this.loom) { this.scene.remove(this.loom.group); }
    this.loom = new Loom(sp.loom, this.light); this.scene.add(this.loom.group);
    if (this.mem) this.scene.remove(this.mem.group);
    this.mem = memorySet(sp.culture, sp.weave.edge, this.light); this.scene.add(this.mem.group); this.mem.group.visible = false;
    this.rim.color.set(sp.loom);
    const tex = snap ? this.snapTex(snap) : null;
    this.backdrop.u.uTex.value = tex; this.backdrop.mesh.visible = !!tex; (this.backdrop.u.uEdge.value as THREE.Color).set(sp.weave.edge);
    this.scene.background = new THREE.Color(tex ? '#000000' : '#020302');
    this.buildStreams(); this.buildFliers();
    this.aJ = actor0(1); this.aF = actor0(2); this.aP = actor0(3);
    setGesture(this.aJ, 'none'); this.aJ.t = 9;
    // overlay
    this.ui.style.display = 'block'; this.title.textContent = sp.name; this.title.style.setProperty('--c', sp.weave.edge); this.title.style.opacity = '0'; this.title.style.transform = 'translate(-50%,-50%) skewX(-12deg) scale(1.6)';
    this.cap.innerHTML = sp.person ? `<div style="font:700 1.6vh system-ui;letter-spacing:.34em;color:#c9b48a">A THREAD GIVEN BY</div><div style="font:800 3.6vh system-ui;letter-spacing:.06em">${sp.person.toUpperCase()}</div><div style="font:600 1.7vh system-ui;letter-spacing:.2em;color:#d9c7a6">${sp.people.toUpperCase()}</div>` : '';
    this.flash.style.transition = 'none'; this.flash.style.opacity = '0';
    // compile every material now (the woven bodies and the memory), before the clock starts
    { const vis = [...this.views.values()].map((v) => v.root.visible); for (const v of [this.juno, this.form, this.person]) v?.setVisible(true); this.mem.group.visible = true;
      try { this.host.renderer.compile(this.scene, this.cam); } catch { /* compile is a hint */ }
      [...this.views.values()].forEach((v, i) => v.setVisible(vis[i])); this.mem.group.visible = false; }
    this.exposureWas = this.host.renderer.toneMappingExposure; this.host.renderer.toneMappingExposure = 1.0;
    // sound: wait (briefly) for the bed and shout, then start them on the audio clock
    const sfx = this.host.sfx, c = sfx.ctx;
    const [bed, shout] = await Promise.race([this.preload(form), new Promise<[null, null]>((r) => setTimeout(() => r([null, null]), 2500))]);
    this.usingAudio = false;
    if (c && sfx.master) {
      this.outG = c.createGain(); this.outG.gain.value = 1; this.outG.connect(sfx.master);
      const t0 = c.currentTime + 0.06; this.t0 = t0;
      if (bed) { const s = c.createBufferSource(); s.buffer = bed; s.connect(this.outG); s.start(t0); this.bed = s; this.usingAudio = true; }
      if (shout) { const s = c.createBufferSource(); s.buffer = shout; const g = c.createGain(); g.gain.value = 1.15; s.connect(g); g.connect(this.outG); s.start(t0 + sp.shout); this.shoutSrc = s; }
      if (sfx.musicG) { this.musicWas = sfx.musicG.gain.value; sfx.musicG.gain.cancelScheduledValues(c.currentTime); sfx.musicG.gain.setTargetAtTime(0.02, c.currentTime, 0.12); }
    }
    (window as any).__junoMusic?.cue?.('cine_start', { form });
    window.dispatchEvent(new CustomEvent('juno:cue', { detail: { t: 'cine_start', form } }));
    this.t = 0; this.tw = 0; this.last = performance.now();
  }
  private snapTex(src: HTMLCanvasElement): THREE.Texture {
    // a soft, slightly darkened copy: it sits behind the macro shots like a shallow depth of field
    const w = Math.max(2, Math.round(src.width / 2)), h = Math.max(2, Math.round(src.height / 2));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d')!; g.filter = 'blur(2px) brightness(0.9)'; g.drawImage(src, 0, 0, w, h);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  private buildStreams() {
    const sp = this.spec, b = sp.beats, span = b.glimpse - b.weave, n = this.light ? 3 : 7;
    this.streams = [];
    sp.weave.origins.forEach((o, i) => {
      const start = o.delay * span * 0.85;
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 9;
        this.streams.push({ o: i, ts: start + k * 0.2 + Math.random() * 0.12, far: new THREE.Vector3(Math.cos(a) * r, 1 + Math.random() * 9, Math.sin(a) * r), a0: Math.random() * 6.28, turns: 1.2 + Math.random() * 1.8, r: 0.6 + Math.random() * 1.4, hit: false, w: 0.012 + Math.random() * 0.02 });
      }
    });
    // (pull) the first thread out of the bead and the long thread up into the dark at the fall
    this.strands = [];
    if (sp.bits === 'strands') for (let k = 0; k < (this.light ? 6 : 14); k++) {
      const a = Math.random() * Math.PI * 2, js: JointName[] = ['handL', 'handR', 'footL', 'footR', 'chest', 'tail', 'head'];
      this.strands.push({ a: new THREE.Vector3(Math.cos(a) * 7, 1 + Math.random() * 6, Math.sin(a) * 7), j: js[k % js.length], ts: 0.2 + k * (span * 0.7 / 14), snap: 0.7 });
    }
  }
  private buildFliers() {
    const sp = this.spec;
    if (this.flierMesh) { this.scene.remove(this.flierMesh); this.flierMesh.geometry.dispose(); this.flierMesh = null; }
    const kind = sp.bits; this.fliers = [];
    let geo: THREE.BufferGeometry | null = null, mat: THREE.Material | null = null;
    const ec = new THREE.Color(sp.weave.edge);
    if (kind === 'blocks') { geo = new THREE.BoxGeometry(0.32, 0.18, 0.22); mat = new THREE.MeshStandardMaterial({ color: '#3a3532', roughness: 0.85, emissive: ec, emissiveIntensity: 0.06 }); }
    if (kind === 'shards') { geo = new THREE.OctahedronGeometry(0.06, 0); geo.scale(0.6, 2.2, 0.6); mat = new THREE.MeshStandardMaterial({ color: '#4a3510', roughness: 0.05, metalness: 0.2, emissive: '#b6ff3a', emissiveIntensity: 0.9, transparent: true, opacity: 0.85 }); }
    if (kind === 'bubbles') { geo = new THREE.SphereGeometry(0.07, 12, 8); mat = new THREE.MeshBasicMaterial({ color: ec.clone().multiplyScalar(1.5), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }); }
    if (kind === 'wind') { geo = new THREE.PlaneGeometry(0.5, 0.18, 4, 1); mat = new THREE.MeshStandardMaterial({ color: '#1d2a44', roughness: 0.7, side: THREE.DoubleSide, emissive: ec, emissiveIntensity: 0.35 }); }
    if (kind === 'steam') { geo = new THREE.TorusGeometry(0.09, 0.025, 6, 16); mat = new THREE.MeshStandardMaterial({ color: '#6a3a20', roughness: 0.35, metalness: 0.9, emissive: ec, emissiveIntensity: 0.2 }); }
    if (!geo || !mat) return;
    const n = this.light ? 40 : 110;
    this.flierMesh = new THREE.InstancedMesh(geo, mat, n); this.flierMesh.frustumCulled = false; this.scene.add(this.flierMesh);
    const b = sp.beats, span = b.glimpse - b.weave;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 6;
      this.fliers.push({ a: new THREE.Vector3(Math.cos(a) * r, Math.random() * 6 - 1, Math.sin(a) * r), b: new THREE.Vector3(), ts: (i / n) * span * 0.9, dur: 0.45 + Math.random() * 0.35, spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9), s: 0.7 + Math.random() * 0.7, done: false });
    }
  }

  skip() {
    if (!this.active || this.ending >= 0) return;
    const c = this.host.sfx.ctx;
    if (c && this.outG) { this.outG.gain.setTargetAtTime(0, c.currentTime, 0.06); }
    this.finish(0.22);
  }
  private finish(fade: number) {
    this.ending = fade;
    this.flash.style.transition = `opacity ${Math.max(0.05, fade)}s`; this.flash.style.opacity = '1';
    setTimeout(() => this.close(), fade * 1000 + 30);
  }
  private close() {
    if (!this.active) return;
    this.active = false;
    for (const v of this.views.values()) v.setVisible(false);
    if (this.flierMesh) this.flierMesh.visible = false;
    this.ui.style.display = 'none'; this.title.style.opacity = '0'; this.cap.style.opacity = '0'; this.mem2d.style.opacity = '0';
    this.flash.style.transition = 'opacity .45s'; requestAnimationFrame(() => { this.flash.style.opacity = '0'; });
    this.host.renderer.toneMappingExposure = this.exposureWas;
    const sfx = this.host.sfx, c = sfx.ctx;
    if (c) {
      const stopAt = c.currentTime + 0.3; try { this.bed?.stop(stopAt); this.shoutSrc?.stop(stopAt); } catch { /* already stopped */ }
      if (this.outG) this.outG.gain.setTargetAtTime(0, c.currentTime + 0.1, 0.08);
      if (sfx.musicG) sfx.musicG.gain.setTargetAtTime(this.musicWas || 0.5, c.currentTime + 0.2, 0.5);
    }
    this.bed = null; this.shoutSrc = null;
    const form = this.spec.form;
    (window as any).__junoMusic?.cue?.('cine_end', { form });
    window.dispatchEvent(new CustomEvent('juno:cue', { detail: { t: 'cine_end', form } }));
    const d = this.done; this.done = null; d?.();
  }

  /** once per drawn frame while active */
  frame(dt: number) {
    if (!this.active) return;
    const c = this.host.sfx.ctx;
    if (this.hold !== null) this.t = this.hold; else if (this.usingAudio && c) this.t = Math.max(0, c.currentTime - this.t0); else this.t += dt;
    const t = this.t, sp = this.spec, b = sp.beats;
    if (this.ending < 0 && this.hold === null && t >= b.out) { this.finish(Math.max(0.15, b.end - b.out)); }
    const shot = this.shotAt(t); this.slow = shot.slow ?? 1;
    this.tw += dt * this.slow;
    this.updateCast(t, dt);
    this.updateThreads(t, dt);
    this.updatePlaces(t, dt);
    this.camera(t, shot);
    this.cues(t);
    this.fx.update(dt * this.slow, this.cam.position);
    this.render(dt);
  }
  private once(k: string) { if (this.fired.has(k)) return false; this.fired.add(k); return true; }
  private shotAt(t: number): Shot { const s = this.spec.shots; let cur = s[0]; for (const x of s) if (x.t <= t) cur = x; return cur; }
  private weaveP(t: number) { const b = this.spec.beats; return cl((t - b.weave) / (b.glimpse - 0.3 - b.weave)) * 1.12; }

  private pose(v: CharView, form: string, a: Actor, t: number, extra?: (pd: PD) => void) {
    const f = form as FormId;
    const base = evalPD({ ...ctx0(f), t });
    const pd = actPD(f, base, a, t, null);
    extra?.(pd);
    v.apply(resolve(f, pd));
    if (v.skin) v.skin.u.uTime.value = t;
  }
  private updateCast(t: number, dt: number) {
    const sp = this.spec, b = sp.beats, J = this.juno, F = this.form, P = this.person;
    const p = this.weaveP(t), Hj = STATS.human.height, Hf = (STATS as any)[sp.form]?.height ?? 1.8;
    this.aJ.t += dt; this.aF.t += dt * (t > b.weave && t < b.glimpse ? this.slow : 1); this.aP.t += dt;
    // Juno: the pull, then the weave pose; he lifts a little off the floor as the loom takes him
    if (J) {
      const show = t < b.glimpse; J.setVisible(show);
      if (show) {
        if (t < b.fall) setGesture(this.aJ, sp.juno.pull); else setGesture(this.aJ, sp.juno.weave);
        const u = ease((t - 0.25) / 0.75);
        this.pose(J, 'human', this.aJ, t, (pd) => {
          if (t >= b.fall + 0.5) return;
          // the bowstring draw: the left arm out in front with the bead, the right hand pinches at the wrist and draws out
          const k = 1 - ease((t - b.fall) / 0.5);
          const mix = (j: string, v: V3) => { const o = ((pd as any)[j] as V3) ?? [0, 0, 0]; (pd as any)[j] = [lerp(o[0], v[0], k), lerp(o[1], v[1], k), lerp(o[2], v[2], k)]; };
          mix('armL', [-84, 0, 4]); mix('foreL', [-24, 0, 0]); mix('handL', [0, 0, 0]);
          mix('armR', [lerp(-86, -82, u), 0, lerp(30, -78, u)]); mix('foreR', [lerp(-62, -6, u), 0, 0]);
          mix('chest', [4, lerp(-10, 14, u), 0]); mix('head', [lerp(14, 4, u), lerp(-26, 6, u), 0]);
        });
        const lift = 0.18 * ease((t - b.fall) / (b.weave - b.fall + 0.8));
        J.root.position.set(0, lift, 0); J.root.rotation.y = 0; J.root.scale.setScalar(1);
        J.glow('spindle', 1.4 + 3 * ease(t / 0.5)); J.glow('notch', 1 + 2 * ease(t / 0.5)); J.glow('accent', 1 + 2.5 * ease((t - 0.5) / 1)); J.glow('eye', 0.6 + 3 * ease((t - b.fall) / 0.6));
        const w = this.weaves.get(J); if (w) w.update(t < b.weave ? -1 : p - 0.02, Hj * 1.04, this.tw, 0);
        J.skin?.setAura(t > b.weave ? 0.25 * (1 - p) : 0, sp.weave.edge);
      }
    }
    // the form: woven over Juno (growing from his size to its own), then the reveal
    if (F) {
      const weaving = t >= b.weave && t < b.glimpse, reveal = t >= b.hit;
      F.setVisible(weaving || reveal);
      if (weaving || reveal) {
        const sc = reveal ? 1 : lerp(Hj / Hf, 1, ease((p - 0.1) / 0.9));
        F.root.scale.setScalar(sc);
        F.root.position.set(0, reveal ? 0 : 0.18 * (1 - ease((p - 0.8) / 0.4)), 0); F.root.rotation.y = 0;
        if (reveal) { if (t < sp.shout + 0.9) setGesture(this.aF, sp.formPose.reveal); else setGesture(this.aF, sp.formPose.hold); }
        else setGesture(this.aF, sp.formPose.weave);
        if (reveal && this.once('revealPose')) { this.aF.t = 0.3; }
        this.pose(F, sp.form, this.aF, t);
        const w = this.weaves.get(F); if (w) w.update(reveal ? 3 : p, Hf * sc * 1.04, this.tw, weaving ? ease((p - 0.85) / 0.3) : Math.max(0, 1 - (t - b.hit) / 0.5));
        // eyes and the form's own glows light last (the close-up on the face is timed to it)
        const eyeK = reveal ? 1.3 : 1.6 * ease((p - 0.78) / 0.3);
        F.glow('eye', eyeK); F.glow('seam', 0.3 + eyeK * 0.6); F.glow('window', 0.3 + eyeK * 0.5); F.glow('core', 0.4 + eyeK); F.glow('knuckle', 0.6 + eyeK); F.glow('tank', 0.5 + eyeK * 0.6); F.glow('edge', 0.4 + eyeK * 0.7); F.glow('spots', 0.4 + eyeK * 0.5); F.glow('glue', 0.4 + eyeK * 0.5); F.glow('stripe', 0.3 + eyeK * 0.8); F.glow('mood', 0.6 + eyeK * 0.4);
        if (F.skin && sp.form === 'rush') { F.skin.u.uSpeed.value = reveal ? 0.8 : 0.3; F.skin.u.uMelt.value = reveal ? 0 : 1 - p; }
        F.skin?.setAura(reveal ? Math.max(0.15, 0.7 - (t - b.hit) * 0.6) : 0.3 * ease((p - 0.7) / 0.4), sp.weave.edge);
      }
    }
    // the person, in the memory
    if (P) {
      const show = t >= b.glimpse && t < b.hit; P.setVisible(show);
      if (show) {
        setGesture(this.aP, CULTURE_G[sp.culture] ?? 'offer');
        P.root.scale.setScalar(1); P.root.position.set(0, 0, 0); P.root.rotation.y = 0;
        this.pose(P, sp.form, this.aP, t);
        const w = this.weaves.get(P); if (w) w.update(3, Hf, this.tw, 0);
        P.flash(0.12 + 0.05 * Math.sin(t * 7), '#ffcf8a'); P.glow('eye', 1.4);
        P.skin?.setAura(0.25, '#ffcf8a');
      }
    }
  }

  private updateThreads(t: number, dt: number) {
    const sp = this.spec, b = sp.beats, cam = this.cam.position, rb = this.ribbons, J = this.juno, F = this.form;
    rb.begin();
    const edge = this.col.set(sp.weave.edge).multiplyScalar(2.2), hot = new THREE.Color(sp.weave.core).multiplyScalar(3);
    // 1. the pull: a thread out of the bead, pinched and drawn out; at the fall it runs up into the dark
    if (J && t < b.weave + 0.4) {
      const bead = J.joints.foreL.localToWorld(this.tmp.set(0, -0.16, 0)).clone();
      const hand = J.joints.handR.localToWorld(this.tmp2.set(0, -0.06, 0)).clone();
      const u = cl((t - 0.25) / 0.75);
      if (t > 0.18) {
        const pts: THREE.Vector3[] = [], up = cl((t - b.fall) / (b.weave - b.fall));
        const end = hand.clone().lerp(new THREE.Vector3(hand.x + 2, hand.y + 14, hand.z - 3), ease(up));
        for (let i = 0; i < 32; i++) { const k = i / 31, p = bead.clone().lerp(end, k); p.y += Math.sin(k * Math.PI) * (0.03 + 0.05 * (1 - u)) * Math.sin(t * 30 + k * 9) ; pts.push(p); }
        rb.add(pts, 0.014 + 0.01 * u, hot, cam, (k) => 0.6 + 0.4 * Math.sin(k * 40 - t * 20) ** 2);
      }
      if (this.once('beadspark')) this.fx.spark(bead.x, bead.y, bead.z, 10, sp.weave.core, 2.5, { size: 0.012, life: 0.3, g: 0 });
      if (t > 0.25 && this.once('pinch')) this.fx.spark(bead.x, bead.y, bead.z, 24, sp.weave.edge, 3.5, { size: 0.015, life: 0.4, g: 0, stretch: 2 });
    }
    // 2. the weave: threads stream out of the loom, spiral in and strike the part they weave
    if (t >= b.weave && t < b.glimpse) {
      const tw = t - b.weave;
      const who = (o: number) => { const j = sp.weave.origins[o].j as JointName; const p = this.weaveP(t); const v = p > 0.55 && F ? F : J ?? F; return v!.joints[j].getWorldPosition(new THREE.Vector3()); };
      for (const s of this.streams) {
        const k0 = (tw - s.ts) / 0.55, k1 = (tw - s.ts - 0.32) / 0.55;
        if (k0 <= 0 || k1 >= 1) continue;
        const tgt = who(s.o), dir = tgt.clone().sub(s.far), L = dir.length(); dir.normalize();
        const ax = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), ay = new THREE.Vector3().crossVectors(ax, dir);
        const pts: THREE.Vector3[] = [], a = cl(k1), z = cl(k0);
        for (let i = 0; i < 36; i++) {
          const u = a + (z - a) * (i / 35), e = 1 - (1 - u) * (1 - u), ang = s.a0 + u * s.turns * 6.283, rr = s.r * (1 - e);
          pts.push(s.far.clone().addScaledVector(dir, L * e).addScaledVector(ax, Math.cos(ang) * rr).addScaledVector(ay, Math.sin(ang) * rr));
        }
        rb.add(pts, s.w * 1.4, edge, cam, (u) => 0.25 + 0.75 * u);
        if (k0 >= 1 && !s.hit) { s.hit = true; this.fx.spark(tgt.x, tgt.y, tgt.z, this.light ? 4 : 9, sp.weave.core, 2.2, { size: 0.012, life: 0.25, g: 0 }); }
      }
      // glue strands (HANGTIME): lines from the loom to the body go taut, then snap free
      for (const s of this.strands) {
        const k = (tw - s.ts) / 0.9; if (k <= 0 || k >= 1) continue;
        const v = this.weaveP(t) > 0.55 && F ? F : J ?? F; const tg = v!.joints[s.j].getWorldPosition(new THREE.Vector3());
        if (k < s.snap) {
          const sag = (1 - k / s.snap) * 0.8, pts: THREE.Vector3[] = [];
          for (let i = 0; i < 24; i++) { const u = i / 23, p = s.a.clone().lerp(tg, u); p.y -= Math.sin(u * Math.PI) * sag; pts.push(p); }
          rb.add(pts, 0.012, edge, cam, () => 0.4 + 0.6 * (k / s.snap));
        } else if (this.once('snap' + s.ts)) this.fx.spark(tg.x, tg.y, tg.z, 10, sp.weave.edge, 4, { size: 0.012, life: 0.2, g: 0, stretch: 3 });
      }
      // wind streaks (AIRMAIL): ribbons of air sweeping round the body
      if (sp.bits === 'wind') for (let i = 0; i < (this.light ? 4 : 9); i++) {
        const ph = this.tw * (1.6 + i * 0.13) + i * 1.7, r = 0.9 + (i % 3) * 0.5, y = 0.4 + i * 0.22, pts: THREE.Vector3[] = [];
        for (let j = 0; j < 24; j++) { const a = ph + j * 0.06; pts.push(new THREE.Vector3(Math.cos(a) * r, y + Math.sin(a * 2) * 0.1, Math.sin(a) * r)); }
        rb.add(pts, 0.025, new THREE.Color(sp.weave.core).multiplyScalar(0.6), cam, (u) => u);
      }
    }
    rb.end();
  }

  private updatePlaces(t: number, dt: number) {
    const sp = this.spec, b = sp.beats, F = this.form, J = this.juno;
    // the room falls away
    this.backdrop.u.uK.value = t < b.fall ? 0 : ((t - b.fall) / (b.weave - b.fall)) * 1.25;
    this.backdrop.mesh.visible = !!this.backdrop.u.uTex.value && t < b.weave + 0.4;
    this.backdrop.fit(this.cam, 60);
    // the loom: present from the fall, dim in the memory, flung outward at the reveal
    const mem = t >= b.glimpse && t < b.hit;
    const k = mem ? 0.25 : t < b.fall ? 0 : ease((t - b.fall) / (b.weave - b.fall));
    const burst = t >= b.hit ? cl((t - b.hit) / 1.3) : 0;
    this.loom?.update(dt, k, burst, this.slow);
    if (this.mem) { this.mem.group.visible = mem; if (mem) this.mem.tick(t - b.glimpse); const tok = (this.mem.group as any).token as THREE.Mesh | undefined; if (tok && this.person) { this.person.joints.handR.getWorldPosition(tok.position); tok.rotation.y = t * 3; } }
    this.memLight.intensity = mem ? 22 : 0; this.key.intensity = mem ? 0.9 : t >= b.hit ? 2.8 : 2.2; this.rim.intensity = t >= b.hit ? 5 : mem ? 1.2 : 3;
    this.key.color.set(mem ? '#ffd8a8' : '#fff1e0');
    this.mem2d.style.opacity = mem ? '1' : '0'; this.cap.style.opacity = mem && sp.person ? '1' : '0';
    (this.scene.fog as THREE.FogExp2).color.set(mem ? '#0a0603' : '#000000');
    // fliers: the form's material flies in from the loom and seats on the body at the weave front
    const fm = this.flierMesh;
    if (fm) {
      const weaving = t >= b.weave && t < b.glimpse; fm.visible = weaving;
      if (weaving) {
        const tw = t - b.weave, p = this.weaveP(t), Hf = (STATS as any)[sp.form]?.height ?? 1.8, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), pos = new THREE.Vector3();
        const sc = F ? F.root.scale.x : 1;
        this.fliers.forEach((f, i) => {
          const k = (tw - f.ts) / f.dur;
          if (k <= 0 || k >= 1) { if (k >= 1 && !f.done) { f.done = true; this.arrive(f.b); } m.makeScale(0, 0, 0); fm.setMatrixAt(i, m); return; }
          if (f.b.lengthSq() === 0) {
            // where the weave front is when it lands
            const pl = Math.min(1, p + 0.08);
            if (sp.weave.mode === 'stone') { const a = Math.random() * 6.283; f.b.set(Math.cos(a) * 0.32 * Hf * sc, pl * 0.92 * Hf * sc, Math.sin(a) * 0.24 * Hf * sc); }
            else { const o = sp.weave.origins.filter((x) => x.delay <= pl); const oj = (o[Math.floor(Math.random() * o.length)] ?? sp.weave.origins[0]).j as JointName; const v = (p > 0.55 && F) ? F : (J ?? F)!; v.joints[oj].getWorldPosition(f.b); f.b.x += (Math.random() - 0.5) * 0.3; f.b.y += (Math.random() - 0.5) * 0.3; f.b.z += (Math.random() - 0.5) * 0.3; }
          }
          const ee = 1 - Math.pow(1 - k, 3);
          pos.copy(f.a).lerp(f.b, ee); if (sp.bits === 'bubbles') pos.y += Math.sin(k * Math.PI) * 0.4;
          e.set(f.spin.x * (1 - ee), f.spin.y * (1 - ee), f.spin.z * (1 - ee)); q.setFromEuler(e);
          s.setScalar(f.s * (sp.bits === 'blocks' ? Hf / 1.8 * sc : 1) * (sp.bits === 'bubbles' ? 1 + k : 1));
          m.compose(pos, q, s); fm.setMatrixAt(i, m);
        });
        fm.instanceMatrix.needsUpdate = true;
      }
    }
    // steam (U-TURN) vents off the back as the copper sets; RUSH HOUR drips
    if (t >= b.weave && t < b.glimpse && F) {
      const p = this.weaveP(t);
      if (sp.bits === 'steam' && Math.random() < (this.light ? 0.3 : 0.7)) { const c = F.joints.chest.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.4, -0.3)); this.fx.puff(c.x, c.y, c.z, 1, '#cfd8d4', 0.25 + p * 0.3, 1.2, 0.8, 1.6); }
      if (sp.bits === 'shards' && Math.random() < 0.5) { const c = F.joints.chest.getWorldPosition(new THREE.Vector3()); this.fx.spark(c.x, c.y, c.z, 1, '#b6ff3a', 1.5, { size: 0.02, life: 0.5, g: 3 }); }
      if (sp.bits === 'motes' && Math.random() < 0.6) { const c = F.joints.chest.getWorldPosition(new THREE.Vector3()); this.fx.spark(c.x + (Math.random() - 0.5), c.y + (Math.random() - 0.5) * 1.4, c.z + (Math.random() - 0.5), 1, sp.weave.edge, 0.6, { size: 0.02, life: 0.6, g: -0.5 }); }
    }
  }
  /** a flier seats on the body */
  private arrive(at: THREE.Vector3) {
    const sp = this.spec;
    if (sp.bits === 'blocks') this.fx.puff(at.x, at.y, at.z, 2, '#8c8074', 0.18, 0.8, 0.4, 0.2);
    else if (sp.bits === 'bubbles') this.fx.ring(at.x, at.y, at.z, 0.05, 0.3, sp.weave.edge, 0.2, false, this.cam);
    else this.fx.spark(at.x, at.y, at.z, 3, sp.weave.core, 1.5, { size: 0.012, life: 0.2, g: 0 });
  }

  private cues(t: number) {
    const sp = this.spec, b = sp.beats;
    // the hard cut on the impact: an impact frame, the burst, the threads flung out
    if (t >= b.hit && this.once('hit')) {
      this.host.post.impact(3); this.shake = 0.45;
      const H = (STATS as any)[sp.form]?.height ?? 1.8, y = H * 0.5, n = this.light ? 0.5 : 1;
      this.fx.spark(0, y, 0, Math.round(60 * n), sp.weave.edge, 12, { up: 0.1, spread: 1, size: 0.03, stretch: 3, life: 0.5, g: 1 });
      this.fx.spark(0, y, 0, Math.round(26 * n), sp.weave.core, 15, { up: 0.1, spread: 1, size: 0.02, stretch: 3, life: 0.3, g: 0 });
      this.fx.ring(0, 0.04, 0, 0.4, 3 + H, sp.weave.edge, 0.5, true);
      if (sp.bits === 'blocks') { this.fx.chunk(0, 0.4, 0, Math.round(30 * n), '#3a3532', 6, 0.16); this.fx.puff(0, 0.2, 0, Math.round(24 * n), '#8c8074', 1.1, 4, 0.9, 0.4); }
      if (sp.bits === 'steam') this.fx.puff(0, y, 0, Math.round(26 * n), '#dfe8e4', 0.9, 4, 1.0, 1.2);
      if (sp.bits === 'wind') { this.fx.ring(0, y, 0, 0.5, 5, sp.weave.core, 0.6, false, this.cam); this.fx.puff(0, 0.2, 0, Math.round(16 * n), '#9fb4c8', 1, 5, 0.8, 0.3); }
      if (sp.bits === 'shards') this.fx.spark(0, y, 0, Math.round(40 * n), '#e4ffb0', 9, { up: 0.2, size: 0.03, stretch: 4, life: 0.6, g: 6 });
    }
    // 1-2: the second hit lands a beat after the first, as its bubble pops
    if (sp.bits === 'bubbles' && t >= b.hit + 0.09 && this.once('hit2')) { this.host.post.impact(2); this.fx.ring(0, 1, 0, 0.3, 4, sp.weave.core, 0.4, false, this.cam); this.shake = 0.5; }
    if (t >= sp.shout && this.once('title')) { this.title.style.opacity = '1'; this.title.style.transform = 'translate(-50%,-50%) skewX(-12deg) scale(1)'; }
    if (t >= b.out - 0.35 && this.once('titleOut')) this.title.style.opacity = '0';
  }

  private camera(t: number, s: Shot) {
    const sp = this.spec, i = sp.shots.indexOf(s), next = sp.shots[i + 1], t1 = next ? next.t : sp.beats.end;
    const u = ease((t - s.t) / Math.max(0.01, t1 - s.t));
    const v = s.who === 'juno' ? this.juno : s.who === 'person' ? this.person : s.who === 'form' ? this.form : (this.weaveP(t) > 0.55 ? this.form : this.juno);
    const sub = v ?? this.juno ?? this.form;
    const H = sub === this.juno ? STATS.human.height : ((STATS as any)[sp.form]?.height ?? 1.8) * (sub?.root.scale.x ?? 1);
    const k = H / 1.8, d0 = lerp(s.d[0], s.d[1], u), d = d0 * (d0 < 1 ? Math.sqrt(k) : k);
    const yaw = lerp(s.yaw[0], s.yaw[1], u) * R, h = lerp(s.h?.[0] ?? 0, s.h?.[1] ?? 0, u) * k;
    const tgt = new THREE.Vector3();
    if (sub) { if (s.at === 'root') sub.root.getWorldPosition(tgt); else sub.joints[s.at].getWorldPosition(tgt); }
    tgt.y += (s.up ?? 0) * (s.at === 'root' ? k : Math.sqrt(k));
    this.cam.position.set(tgt.x + Math.sin(yaw) * d, tgt.y + h, tgt.z + Math.cos(yaw) * d);
    if (this.cam.position.y < 0.08) this.cam.position.y = 0.08;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - 1 / 60); const a = this.shake * 0.06; this.cam.position.x += (Math.random() - 0.5) * a; this.cam.position.y += (Math.random() - 0.5) * a; }
    this.cam.lookAt(tgt);
    if (s.roll) this.cam.rotateZ(s.roll * R);
    this.cam.fov = lerp(s.fov?.[0] ?? 38, s.fov?.[1] ?? 38, u);
    const sz = this.host.renderer.getSize(new THREE.Vector2()); this.cam.aspect = sz.x / Math.max(1, sz.y);
    this.cam.updateProjectionMatrix();
  }

  private render(dt: number) {
    const post = this.host.post, comp = post.composer;
    if (!comp) { this.host.renderer.render(this.scene, this.cam); return; }
    const rp = comp.passes[0] as RenderPass, s0 = rp.scene, c0 = rp.camera;
    rp.scene = this.scene; rp.camera = this.cam;
    post.render(dt);
    rp.scene = s0; rp.camera = c0;
  }
}
