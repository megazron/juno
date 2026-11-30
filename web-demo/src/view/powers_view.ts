// (powers) Everything the powers put into the world, drawn from sim state each frame: stone walls and ramps rising out
// of the ground, foam rafts, the rubble gate, the water channel, swing hooks, the yard's puzzle props, shots (masonry,
// steam / foam / tar, bubbles, glue, flasks, webs), pools and nets, updrafts and the tornado, glue lines and the
// Spindle cord, frozen / glued / set shells on enemies, RUSH HOUR's afterimages and BRAWNSTONE's falling tower.
// It also turns the power events into particles (fx.ts) and synthesized sound (sfx.ts). Pooled: nothing allocates per hit.
import { CALM } from '../ui/look.ts';
import { pbr } from './env/common.ts';
import * as THREE from 'three';
import type { Sim, SimEvent, Box, Enemy } from '../sim/sim.ts';
import type { FX } from './fx.ts';
import type { Sfx } from '../audio/sfx.ts';
import type { Hud } from '../ui/hud.ts';
import type { CharView } from './character.ts';
import { MOVES, FORM_NAME } from '../sim/moves.ts';
import type { FormId } from '../sim/moves.ts';
import { HERO } from '../ui/hud.ts';

const AMMO_COL: Record<string, string> = { steam: '#e8fff4', foam: '#f6f2e6', tar: '#1c1a16' };
const AMMO_GLOW: Record<string, string> = { steam: '#b6ffd8', foam: '#e8fff0', tar: '#3dff8a' };
const GLUE = '#e0a840', THREAD = '#b6ff3a'; // (HANGTIME's glue was lime: in the reel it read as toy slime. It is an amber resin now)
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** a canvas texture painted once */
function canvasTex(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, repeat = 1) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; paint(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** dark basalt: grain, chisel marks; its emissive map is the cracks, lit green like BRAWNSTONE's mortar */
function stoneTextures() {
  const seed = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const cracks: [number, number, number, number][] = [];
  for (let i = 0; i < 9; i++) { let x = seed() * 256, y = seed() * 256; for (let k = 0; k < 6; k++) { const nx = x + (seed() - 0.5) * 60, ny = y + (seed() - 0.3) * 50; cracks.push([x, y, nx, ny]); x = nx; y = ny; } }
  const col = canvasTex(256, 256, (c) => {
    c.fillStyle = '#34322f'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const v = 30 + seed() * 40; c.fillStyle = `rgba(${v},${v - 2},${v - 5},${0.25 + seed() * 0.4})`; c.fillRect(seed() * 256, seed() * 256, 1 + seed() * 3, 1 + seed() * 3); }
    c.strokeStyle = 'rgba(10,10,10,0.9)'; c.lineWidth = 2.2; for (const [a, b, x, y] of cracks) { c.beginPath(); c.moveTo(a, b); c.lineTo(x, y); c.stroke(); }
    c.strokeStyle = 'rgba(90,86,80,0.35)'; c.lineWidth = 1; for (let i = 0; i < 40; i++) { const x = seed() * 256, y = seed() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 8 + seed() * 10, y + (seed() - 0.5) * 4); c.stroke(); }
  });
  const glow = canvasTex(256, 256, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#ff8a3a'; c.lineWidth = 1.4; c.shadowColor = '#ff8a3a'; c.shadowBlur = 6; // (BRAWNSTONE's stone glows magma in its seams: green is the thread's)
    for (const [a, b, x, y] of cracks) { c.beginPath(); c.moveTo(a, b); c.lineTo(x, y); c.stroke(); }
  });
  return { col, glow };
}
function brickTexture() {
  return canvasTex(256, 256, (c) => {
    c.fillStyle = '#5b4a3e'; c.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) {
      const x = k * 64 + (r % 2) * 32, y = r * 32, v = 70 + Math.random() * 40;
      c.fillStyle = `rgb(${v + 40},${v * 0.55},${v * 0.42})`; c.fillRect(x + 2, y + 2, 60, 28);
      if (Math.random() < 0.35) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + 2 + Math.random() * 40, y + 2, 18, 28); }
    }
    c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 3; for (let i = 0; i < 5; i++) { c.beginPath(); let x = Math.random() * 256, y = 0; c.moveTo(x, y); while (y < 256) { x += (Math.random() - 0.5) * 30; y += 20; c.lineTo(x, y); } c.stroke(); }
  });
}
/** a rough-hewn block: a box whose corners are pulled about a little, so it does not read as a CG cube */
function hewnBox(w: number, h: number, d: number, seed: number) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position as THREE.BufferAttribute;
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280 - 0.5);
  const key = new Map<string, [number, number, number]>();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let o = key.get(k); if (!o) { o = [r() * 0.07 * w, r() * 0.05 * h + (y > 0 ? -Math.abs(r()) * 0.08 : 0), r() * 0.07 * d]; key.set(k, o); }
    p.setXYZ(i, x + o[0], y + o[1], z + o[2]);
  }
  g.computeVertexNormals();
  // world-scaled UVs so the stone grain is the same size on every block
  const uv = g.attributes.uv as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); const u = ax > 0.6 ? p.getZ(i) : p.getX(i), v = ay > 0.6 ? p.getZ(i) : p.getY(i); uv.setXY(i, u * 0.6, v * 0.6); }
  return g;
}

interface Ghost { v: CharView; life: number; max: number }
/** free a removed object's geometry (and its own materials; the shared stone, brick, foam and funnel materials are kept) */
const SHARED = new Set<THREE.Material>();
function dispose(o: THREE.Object3D, mats = false) {
  o.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); if (mats) for (const x of ([] as THREE.Material[]).concat(m.material)) if (!SHARED.has(x)) x.dispose(); });
}

export class PowersView {
  scene: THREE.Scene; fx: FX; sfx: Sfx; hud: Hud; makeGhost: () => CharView | null; shake: (k: number) => void;
  root = new THREE.Group();
  stoneMat: THREE.MeshStandardMaterial; stoneFade: THREE.MeshStandardMaterial; brickMat: THREE.MeshStandardMaterial; foamMat: THREE.MeshStandardMaterial; ironMat: THREE.MeshStandardMaterial;
  glowMat = new THREE.MeshBasicMaterial({ color: '#39ff88', toneMapped: false });
  boxMeshes = new Map<Box, THREE.Object3D>();
  // pools
  boulders: THREE.Mesh[] = []; blobs: THREE.Mesh[] = []; flasks: THREE.Mesh[] = []; zoneMeshes = new Map<number, THREE.Object3D>();
  lines: THREE.Mesh[] = []; shells = new Map<number, THREE.Mesh>(); decals: { m: THREE.Mesh; life: number }[] = []; ghosts: Ghost[] = [];
  shield: THREE.Mesh; tower: THREE.Group; towerT = -1; towerLand = 0.5; towerAt = new THREE.Vector3();
  props = new Map<number, THREE.Group>(); water: THREE.Mesh | null = null; waterPos: Float32Array | null = null;
  webTex: THREE.Texture; crackTex: THREE.Texture; funnelMat: THREE.ShaderMaterial; draftMat: THREE.ShaderMaterial;
  t = 0; cam: THREE.Camera | undefined;
  constructor(scene: THREE.Scene, sim: Sim, fx: FX, sfx: Sfx, hud: Hud, makeGhost: () => CharView | null, shake: (k: number) => void) {
    this.scene = scene; this.fx = fx; this.sfx = sfx; this.hud = hud; this.makeGhost = makeGhost; this.shake = shake;
    scene.add(this.root);
    const st = stoneTextures();
    this.stoneMat = new THREE.MeshStandardMaterial({ map: st.col, emissiveMap: st.glow, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.92, metalness: 0.02 });
    // (quality reset) BRAWNSTONE's walls are his own bedded rock (a real rock scan, Poly Haven CC0), wet in the rain, no glowing seams
    if (CALM) this.stoneMat = pbr('strata_dark', { tile: 2.2, color: '#a39a8e', roughness: 0.8 });
    this.brickMat = new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.95 });
    this.foamMat = new THREE.MeshStandardMaterial({ color: '#eef2e8', roughness: 0.55, emissive: '#cfe8d8', emissiveIntensity: 0.12 });
    this.ironMat = new THREE.MeshStandardMaterial({ color: '#2b2d2f', roughness: 0.55, metalness: 0.75 });
    // (GPU look: a Fault Slam wall rose right at the lens, its glowing seams a green flare, then a black slab over the fight)
    // a wall or ramp between the camera and Juno, or within reach of the lens, is drawn as faint glass with its seams dimmed
    this.stoneFade = this.stoneMat.clone(); this.stoneFade.transparent = true; this.stoneFade.opacity = 0.18; this.stoneFade.depthWrite = false; this.stoneFade.emissiveIntensity = 0.08;
    for (const m of [this.stoneMat, this.brickMat, this.foamMat, this.ironMat, this.stoneFade]) SHARED.add(m);
    this.webTex = canvasTex(256, 256, (c) => {
      c.clearRect(0, 0, 256, 256); c.strokeStyle = 'rgba(236,196,120,0.85)'; c.lineWidth = 1.6; c.shadowColor = '#c8902a'; c.shadowBlur = 3; // (amber resin strands, not lime)
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(a) * 126, 128 + Math.sin(a) * 126); c.stroke(); }
      for (let r = 14; r < 128; r += 15) { c.beginPath(); for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2, rr = r + Math.sin(i * 3.1) * 3; const x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr; if (i) c.quadraticCurveTo(128 + Math.cos(a - 0.22) * (rr - 4), 128 + Math.sin(a - 0.22) * (rr - 4), x, y); else c.moveTo(x, y); } c.stroke(); }
    });
    this.crackTex = canvasTex(256, 64, (c) => {
      c.clearRect(0, 0, 256, 64); const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(12,10,8,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; for (let x = 0; x < 256; x += 4) { const h = 10 + Math.random() * 22; c.fillRect(x, 32 - h / 2, 5, h); }
      c.strokeStyle = 'rgba(255,150,70,1)'; c.lineWidth = 2; c.shadowColor = '#ff8a3a'; c.shadowBlur = 8; c.beginPath(); let y = 32; c.moveTo(0, y); for (let x = 0; x <= 256; x += 8) { y = 32 + (Math.random() - 0.5) * 14; c.lineTo(x, y); } c.stroke();
    });
    // a funnel of turning wind: a lathe from a narrow foot to a wide mouth, streaked by a scrolling shader
    const vs = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`;
    const fs = (col: string, k: number) => `uniform float uT; uniform float uK; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){ vec2 p = vec2(vUv.x*8.0 + uT*2.6 + vUv.y*3.0, vUv.y*5.0 - uT*0.7); float s = n(p)*0.6 + n(p*2.3)*0.4; float band = smoothstep(0.45, 0.9, s);
        float rim = pow(1.0 - abs(dot(vN, vV)), 1.4); float a = (band*0.75 + rim*0.35) * uK * smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.85, 1.0, vUv.y));
        gl_FragColor = vec4(mix(vec3(0.42,0.46,0.44), vec3${col}, band) * ${k.toFixed(2)}, clamp(a, 0.0, 0.85)); }`;
    this.funnelMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 1 } }, vertexShader: vs, fragmentShader: fs('(0.82,1.0,0.88)', 1.2), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.draftMat = null as unknown as THREE.ShaderMaterial;
    this.draftMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 1 } }, vertexShader: vs, fragmentShader: fs('(0.75,1.0,0.85)', 0.45), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    SHARED.add(this.funnelMat); SHARED.add(this.draftMat);
    // pools
    const rock = new THREE.DodecahedronGeometry(1, 1); { const p = rock.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 5.1 + p.getY(i) * 3.7 + p.getZ(i) * 2.3)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); } rock.computeVertexNormals(); }
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(rock, this.stoneMat); m.castShadow = true; m.visible = false; this.root.add(m); this.boulders.push(m); }
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, emissive: '#000000', transparent: true, opacity: 0.95 })); m.visible = false; this.root.add(m); this.blobs.push(m); }
    const fl = new THREE.CylinderGeometry(0.07, 0.11, 0.26, 10); fl.translate(0, 0, 0);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(fl, new THREE.MeshStandardMaterial({ color: '#c8f0d8', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.75, emissive: '#3dff8a', emissiveIntensity: 0.6 })); m.visible = false; this.root.add(m); this.flasks.push(m); }
    const lg = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); lg.translate(0, 0.5, 0); lg.rotateX(Math.PI / 2);
    for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: GLUE, toneMapped: false, transparent: true, opacity: 0.9 })); m.visible = false; m.frustumCulled = false; this.root.add(m); this.lines.push(m); }
    for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.crackTex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 1; this.root.add(m); this.decals.push({ m, life: 0 }); }
    // Juno's Spindle Shield: a woven disc of thread
    const shTex = canvasTex(256, 256, (c) => { c.clearRect(0, 0, 256, 256); c.strokeStyle = 'rgba(190,255,120,0.95)'; c.shadowColor = '#b6ff3a'; c.shadowBlur = 6; c.lineWidth = 2; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI; c.beginPath(); c.moveTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124); c.lineTo(128 - Math.cos(a) * 124, 128 - Math.sin(a) * 124); c.stroke(); } c.lineWidth = 4; c.beginPath(); c.arc(128, 128, 122, 0, Math.PI * 2); c.stroke(); for (let r = 30; r < 120; r += 22) { c.lineWidth = 1.5; c.beginPath(); c.arc(128, 128, r, 0, Math.PI * 2); c.stroke(); } });
    this.shield = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    this.shield.visible = false; this.root.add(this.shield);
    // BRAWNSTONE's Demolition Day: a stone tower (courses of hewn blocks, a crown of merlons) that drops out of the sky
    this.tower = new THREE.Group();
    for (let k = 0; k < 7; k++) for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(hewnBox(1.35, 1.1, 1.35, k * 4 + i), this.stoneMat); b.position.set((i % 2 ? 0.7 : -0.7), 0.55 + k * 1.12, (i < 2 ? 0.7 : -0.7)); b.castShadow = true; this.tower.add(b); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = new THREE.Mesh(hewnBox(0.55, 0.7, 0.55, 90 + i), this.stoneMat); b.position.set(Math.cos(a) * 1.15, 8.2, Math.sin(a) * 1.15); this.tower.add(b); }
    this.tower.visible = false; this.root.add(this.tower);
    this.buildWorld(sim);
  }

  furn = new THREE.Group();
  /** (campaign) a new stage: the channel, hooks and props of the new layout */
  rebuild(sim: Sim) {
    this.root.remove(this.furn); this.furn.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    this.furn = new THREE.Group(); this.props.clear(); this.water = null as any; this.buildWorld(sim);
  }
  buildWorld(sim: Sim) {
    if (!this.furn.parent) this.root.add(this.furn);
    for (const w of sim.water) {
      const W = w.x1 - w.x0, D = w.z1 - w.z0, g = new THREE.PlaneGeometry(W, D, 48, 14); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#0d2e2c', roughness: 0.22, metalness: 0.0, transparent: true, opacity: 0.92, envMapIntensity: 0.6 }));
      m.position.set((w.x0 + w.x1) / 2, 0.035, (w.z0 + w.z1) / 2); m.receiveShadow = true; this.furn.add(m); this.water = m; this.waterPos = (g.attributes.position.array as Float32Array).slice();
      // the channel's stone lip
      for (const [x, z, sx, sz] of [[(w.x0 + w.x1) / 2, w.z0 - 0.15, W + 0.6, 0.3], [(w.x0 + w.x1) / 2, w.z1 + 0.15, W + 0.6, 0.3], [w.x0 - 0.15, (w.z0 + w.z1) / 2, 0.3, D], [w.x1 + 0.15, (w.z0 + w.z1) / 2, 0.3, D]]) {
        const lip = new THREE.Mesh(hewnBox(sx, 0.12, sz, x * 3 + z), this.stoneMat); lip.position.set(x, 0.06, z); lip.receiveShadow = true; this.furn.add(lip);
      }
    }
    // swing hooks: an iron mast with a lit ring, so a hook reads from across the yard
    for (const a of sim.anchors) {
      const g = new THREE.Group();
      const baseX = a.land ? a.x + Math.sign(a.x) * 0.0 : a.x, baseZ = a.z, base = a.land ? a.land.y : 0;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, a.y - base + 0.4, 8), this.ironMat); pole.position.set(baseX + 0.45, base + (a.y - base + 0.4) / 2, baseZ); pole.castShadow = true; g.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.08), this.ironMat); arm.position.set(baseX + 0.2, a.y + 0.3, baseZ); g.add(arm);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 20), new THREE.MeshBasicMaterial({ color: '#7dff4a', toneMapped: false })); ring.position.set(a.x, a.y, a.z); g.add(ring);
      this.furn.add(g);
    }
    for (const p of sim.props) {
      const g = new THREE.Group(); g.position.set(p.x, p.kind === 'plate' ? 0 : p.y, p.z);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#2a332d', toneMapped: false })); lamp.name = 'lamp';
      switch (p.kind) {
        case 'valve': { const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 10), this.ironMat); pipe.position.y = -0.2; g.add(pipe); const w = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 22), this.ironMat); w.name = 'spin'; w.position.set(0, 0.1, -0.2); g.add(w); for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.04), this.ironMat); s.rotation.z = i * Math.PI / 3; w.add(s); } lamp.position.set(0, 0.7, 0); break; }
        case 'keyhole': { // a lock plate at the foot of a door, the hole 12 cm high: only an 8 cm marksman goes in
          const plate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.05), new THREE.MeshStandardMaterial({ color: '#6a5a2c', metalness: 0.85, roughness: 0.32 })); plate.position.y = 0.25; g.add(plate);
          const hole = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), new THREE.MeshBasicMaterial({ color: '#020202' })); hole.position.set(0, 0.1, 0.027); g.add(hole);
          const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.09), new THREE.MeshBasicMaterial({ color: '#020202' })); slot.position.set(0, 0.045, 0.027); g.add(slot);
          const back = hole.clone(); back.rotation.y = Math.PI; back.position.z = -0.027; g.add(back); lamp.position.set(0, 0.42, 0.04); lamp.scale.setScalar(0.4);
          break;
        }
        case 'trough': { // a stone trough with a water line that climbs as the orb is poured in
          const st = new THREE.MeshStandardMaterial({ color: '#5c5a55', roughness: 0.9 });
          for (const [w, h, d, x, y, z] of [[1.3, 0.1, 0.6, 0, 0.05, 0], [1.3, 0.4, 0.08, 0, 0.25, 0.26], [1.3, 0.4, 0.08, 0, 0.25, -0.26], [0.08, 0.4, 0.6, 0.61, 0.25, 0], [0.08, 0.4, 0.6, -0.61, 0.25, 0]] as number[][]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), st); m.position.set(x, y, z); m.castShadow = true; g.add(m); }
          const water = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.44), new THREE.MeshStandardMaterial({ color: '#2a6a72', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85, emissive: '#0a3a3a', emissiveIntensity: 0.6 })); water.rotation.x = -Math.PI / 2; water.name = 'water'; water.position.y = 0.11; g.add(water);
          lamp.position.set(0.61, 0.52, 0);
          break;
        }
        case 'lever': { const plate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.1), this.ironMat); g.add(plate); const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), new THREE.MeshStandardMaterial({ color: '#7a6a3a', metalness: 0.6, roughness: 0.4 })); arm.geometry.translate(0, 0.35, 0); arm.position.set(0, 0, 0.12); arm.rotation.x = -0.6; arm.name = 'arm'; g.add(arm); lamp.position.set(0.4, 0.5, 0.08); break; }
        case 'vane': { const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3, 8), this.ironMat); mast.position.y = -1.5; g.add(mast); const hub = new THREE.Group(); hub.name = 'spin'; hub.position.z = -0.15; for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.03), new THREE.MeshStandardMaterial({ color: '#c9c2b0', roughness: 0.6 })); bl.geometry.translate(0, 0.5, 0); bl.rotation.z = i * Math.PI / 2; hub.add(bl); } g.add(hub); lamp.position.set(0, 0.4, 0.1); break; }
        case 'plate': { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.95, 0.12, 24), this.ironMat); pl.position.y = 0.06; pl.name = 'plate'; g.add(pl); const rg = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 32), new THREE.MeshBasicMaterial({ color: '#244a32', toneMapped: false })); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.125; rg.name = 'glyph'; g.add(rg); lamp.position.set(0, 0.16, 0); break; }
        case 'gong': { const fr = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 1.8), this.ironMat); fr.position.set(0.3, -0.6, 0); g.add(fr); const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 32), new THREE.MeshStandardMaterial({ color: '#8a6a2a', metalness: 0.85, roughness: 0.3 })); disc.rotation.z = Math.PI / 2; disc.name = 'spin'; g.add(disc); lamp.position.set(0.3, 0.8, 0); break; }
        case 'beacon': case 'flag': {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, p.kind === 'flag' ? 2.2 : 1.0, 8), this.ironMat); post.position.y = p.kind === 'flag' ? 1.1 : 0.5; g.add(post);
          if (p.kind === 'beacon') { const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.22, 0.3, 14), this.ironMat); bowl.position.y = 1.1; g.add(bowl); lamp.position.set(0, 1.3, 0); lamp.scale.setScalar(2.2); }
          else { const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55, 6, 1), new THREE.MeshStandardMaterial({ color: '#2a3a30', side: THREE.DoubleSide, roughness: 0.9 })); cloth.geometry.translate(0.45, 0, 0); cloth.position.y = 1.9; cloth.name = 'cloth'; g.add(cloth); lamp.position.set(0, 2.25, 0); }
          break;
        }
        case 'gate': lamp.position.set(0, 1.6, -0.4); break;
      }
      g.add(lamp); this.furn.add(g); this.props.set(p.id, g);
    }
  }

  // ------------------------------------------------------------------ events: particles and sound
  onEvent(e: SimEvent, sim: Sim, cur: { x: number; y: number; z: number }, pv: CharView) {
    const fx = this.fx, p = sim.p;
    this.sfx.power(e.t, e);
    switch (e.t) {
      case 'power': this.hud.say(e.name.toUpperCase(), HERO[e.form as FormId], 0.55); break;
      case 'cooldown': break;
      // ---- PINTSIZE: water, light through water, and the size of everything else
      case 'lance': {
        fx.ring(e.x, e.y, e.z, 0.01, e.full ? 0.18 : 0.05, '#e4fffa', e.full ? 0.22 : 0.12, false, this.cam); // (a muzzle ring 0.4 m from the lens: small)
        fx.spark(e.x, e.y, e.z, e.full ? 18 : 6, '#bff7ee', e.full ? 5 : 2.5, { dir: [-e.dx, -e.dy + 0.3, -e.dz], spread: 0.5, size: 0.012, life: 0.3, g: 6 });
        if (e.full) { this.shake(0.3); this.hud.say('FULL LANCE', HERO.pintsize, 0.6); }
        break;
      }
      case 'weak': {
        this.hud.say(e.k ? 'TOO SMALL' : e.back ? 'WEAK POINT: FROM BEHIND x3' : 'WEAK POINT x3', '#f2fffb', 0.7);
        // (GPU look) sized for an 8 cm form at its own 0.44 m camera: the 0.9 m ring and the soft cloud filled the lower frame
        fx.ring(e.x, e.y, e.z, 0.02, 0.28, '#f2fffb', 0.2, false, this.cam); fx.ring(e.x, e.y, e.z, 0.12, 0.01, '#7fe8d8', 0.28, false, this.cam);
        fx.spark(e.x, e.y, e.z, 18, '#f2fffb', 3, { size: 0.012, life: 0.4, g: 7 }); this.shake(0.25);
        break;
      }
      case 'harvest': {
        for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, r = rnd(0.25, 0.5); fx.spark(e.x + Math.cos(a) * r, e.y + rnd(0.02, 0.3), e.z + Math.sin(a) * r, 1, '#bff7ee', 1.4, { dir: [-Math.cos(a), 0.25, -Math.sin(a)], spread: 0.15, size: 0.012, life: 0.35, g: 0 }); }
        this.hud.say(`ORB ${e.n} / 6${e.wet ? '  (wet air: fast)' : ''}`, HERO.pintsize, 0.45);
        break;
      }
      case 'noorb': this.hud.say(`ORB EMPTY: hold R to harvest (needs ${e.need})`, '#ffd27a', 0.9); break;
      case 'mist': this.hud.say('MIST SCREEN', HERO.pintsize, 0.7); for (let i = 0; i < 14; i++) { const mx = e.x + rnd(-2, 2), my = rnd(0.05, 0.4), mz = e.z + rnd(-2, 2); if (!this.cam || this.cam.position.distanceTo(new THREE.Vector3(mx, my, mz)) > 1.3) fx.puff(mx, my, mz, 2, '#d9ece8', 0.8, 2.5, 1.2, 0.2); } break; // (the bank stays off the lens: from PINTSIZE's 0.44 m camera it was a white-out)
      case 'losttrack': { const en = sim.enemyById(e.id); if (en) fx.ring(en.b.x, en.b.y + en.b.h + 0.25, en.b.z, 0.12, 0.02, '#ffd27a', 0.5, false, this.cam); break; }
      case 'downpour': {
        this.hud.say(`DOWNPOUR x${e.n}`, HERO.pintsize, 0.8);
        for (let i = 0; i < 10 + e.n * 5; i++) fx.spark(e.x + rnd(-0.5, 0.5), rnd(0.5, 5.5), e.z + rnd(-0.5, 0.5), 1, '#e4fffa', 14, { dir: [0, -1, 0], spread: 0.04, size: 0.03, life: 0.4, g: 20, stretch: 6 });
        fx.ring(e.x, 0.05, e.z, 0.2, 1.6, '#bff7ee', 0.4, true); fx.puff(e.x, 0.2, e.z, 10, '#d4ebe7', 0.25, 3, 0.7, 0.5); this.shake(0.35);
        break;
      }
      case 'cloudburst': {
        this.hud.say('CLOUDBURST', '#f2fffb', 1.2);
        // (GPU look: the spout started at the 8 cm body, 0.4 m from its lens, and filled the frame white) thin drops from a hand's height up
        for (let i = 0; i < 40; i++) fx.spark(e.x + rnd(-0.1, 0.1), e.y + rnd(0.5, 0.9), e.z + rnd(-0.1, 0.1), 1, '#e4fffa', rnd(10, 18), { dir: [rnd(-0.1, 0.1), 1, rnd(-0.1, 0.1)], spread: 0.05, size: 0.012, life: 0.9, g: 4, stretch: 5 });
        fx.ring(e.x, e.y + 0.02, e.z, 0.1, 3.5, '#bff7ee', 0.45, true); for (let i = 0; i < 10; i++) fx.puff(e.x + rnd(-6, 6), rnd(7, 9), e.z + rnd(-6, 6), 3, '#9fb6b6', 2.4, 1, 2.2, 0); this.shake(0.4);
        break;
      }
      // ---- PINTSIZE, the rest of its book: each its own picture
      case 'bankshot': { // the lance kinks at the wall: a flat splash crown on the face it hit, and a bright bead where it turned
        fx.ring(e.x, e.y, e.z, 0.02, 0.45, '#e4fffa', 0.2, false, this.cam); fx.ring(e.x, e.y, e.z, 0.1, 0.02, '#7fe8d8', 0.25, false, this.cam);
        fx.spark(e.x, e.y, e.z, 14, '#f2fffb', 4, { dir: [e.dx, e.dy + 0.4, e.dz], spread: 0.9, size: 0.014, life: 0.35, g: 7 });
        this.hud.say(e.left ? 'BANK SHOT' : 'DOUBLE BANK', HERO.pintsize, 0.5);
        break;
      }
      case 'decoy': this.hud.say('MIST DECOY', HERO.pintsize, 0.7); for (let i = 0; i < 10; i++) fx.puff(e.x + rnd(-0.08, 0.08), e.y + rnd(0, 0.1), e.z + rnd(-0.08, 0.08), 1, '#e8f6f3', 0.08, 0.3, 0.6, 0.4); fx.spark(e.x, e.y + 0.05, e.z, 10, '#f2fffb', 0.8, { size: 0.008, life: 0.7, g: 0 }); break;
      case 'pour': this.hud.say(e.n ? 'FILL TROUGH' : 'ORB EMPTY', HERO.pintsize, 0.7); break;
      case 'fill': { // a stream from the orb arcs into the trough; the water line climbs a sixth each charge
        for (let i = 0; i < 9; i++) { const k = i / 8; fx.spark(cur.x + (e.x - cur.x) * k, cur.y + 0.1 + Math.sin(k * Math.PI) * 0.5 + (e.y - cur.y) * k, cur.z + (e.z - cur.z) * k, 1, '#bff7ee', 0.4, { size: 0.02, life: 0.3, g: 5 }); }
        fx.ring(e.x, e.y + 0.02, e.z, 0.05, 0.45, '#e4fffa', 0.3, true); this.hud.say(`TROUGH ${e.n} / 6`, HERO.pintsize, 0.45);
        break;
      }
      case 'flood': { // the orb bursts: a wall of water with a white crest rolls out 10 m (stepFlood draws the front)
        this.hud.say('FLASH FLOOD', '#f2fffb', 1.2); this.floodT = 0; this.floodAt.set(e.x, 0, e.z); this.floodYaw = e.yaw; this.shake(0.6);
        fx.ring(e.x, 0.05, e.z, 0.2, 3, '#e4fffa', 0.5, true); fx.spark(e.x, 0.3, e.z, 40, '#f2fffb', 9, { up: 5, size: 0.03, life: 0.7, g: 12 });
        break;
      }
      case 'washed': fx.spark(e.x, e.y, e.z, 26, '#e4fffa', 8, { up: 4, size: 0.03, life: 0.6, g: 12 }); fx.ring(e.x, 0.05, e.z, 0.2, 1.4, '#bff7ee', 0.4, true); break;
      case 'quench': for (let i = 0; i < 8; i++) fx.puff(e.x + rnd(-0.3, 0.3), e.y + rnd(-0.2, 0.4), e.z + rnd(-0.3, 0.3), 1, '#f0f4f2', 0.5, 0.6, 1.4, 2.2); this.hud.say('STEAMED', '#f0f4f2', 0.6); break;
      case 'deepride': this.hud.say(e.machine ? 'DEEP RIDE: IN THE JOINTS' : 'DEEP RIDE', HERO.pintsize, 0.9); break;
      case 'deepspark': { // the machine shorts from inside: hard yellow-white arcs out of a joint, a wisp of smoke
        fx.spark(e.x, e.y, e.z, 9, '#fff2b0', 5, { size: 0.02, life: 0.22, g: 9 }); fx.spark(e.x, e.y, e.z, 3, '#9fd8ff', 7, { size: 0.03, life: 0.12, stretch: 4 });
        if (Math.random() < 0.5) fx.puff(e.x, e.y, e.z, 1, '#3a3a3a', 0.18, 0.4, 0.9, 1.2);
        break;
      }
      case 'deepfall': fx.ring(e.x, 0.05, e.z, 0.3, 2.4, e.machine ? '#fff2b0' : '#bff7ee', 0.4, true); fx.spark(e.x, e.y, e.z, 30, '#fff2b0', 8, { size: 0.03 }); for (let i = 0; i < 6; i++) fx.puff(e.x + rnd(-0.5, 0.5), 0.2, e.z + rnd(-0.5, 0.5), 1, '#4a4a48', 0.6, 0.5, 1.5, 0.8); this.shake(0.5); this.hud.say(e.machine ? 'SEIZED' : 'SHAKEN OFF', '#fff2b0', 0.8); break;
      case 'bubblefloat': this.bubbleOn = !!e.on; if (!e.on) { fx.ring(e.x, e.y + 0.05, e.z, 0.03, 0.35, '#e4fffa', 0.2, false, this.cam); fx.spark(e.x, e.y + 0.05, e.z, 14, '#e4fffa', 2.5, { size: 0.012, life: 0.35, g: 6 }); } else this.hud.say('BUBBLE FLOAT', HERO.pintsize, 0.6); break;
      case 'keyhole': {
        if (e.phase === 'in') { this.hud.say('KEYHOLE', HERO.pintsize, 0.7); fx.spark(e.x, e.y, e.z, 6, '#bff7ee', 0.8, { size: 0.008, life: 0.4, g: 1 }); }
        else if (e.phase === 'click') { fx.spark(e.x, e.y + 0.3, e.z, 8, '#ffe9a8', 2, { size: 0.014, life: 0.25 }); fx.ring(e.x, e.y + 0.3, e.z, 0.02, 0.3, '#ffe9a8', 0.2, false, this.cam); }
        else fx.spark(e.x, e.y + 0.03, e.z, 8, '#bff7ee', 1.2, { up: 1, size: 0.01, life: 0.35 });
        break;
      }
      case 'pin': this.hud.say('PIN POINT x4: MARKED', '#f2fffb', 0.7); break;
      case 'rideleap': this.hud.say('RIDE ALONG', HERO.pintsize, 0.6); fx.spark(cur.x, cur.y, cur.z, 8, '#bff7ee', 2, { up: 2, size: 0.012, life: 0.3 }); break;
      case 'ridejab': fx.spark(e.x, e.y, e.z, 5, '#f2fffb', 2.5, { size: 0.014, life: 0.25 }); fx.ring(e.x, e.y, e.z, 0.02, 0.18, '#7fe8d8', 0.14, false, this.cam); break;
      case 'ridecrash': fx.spark(e.x, e.y, e.z, 18, '#ffe0a0', 7, { size: 0.03 }); fx.ring(e.x, 0.06, e.z, 0.2, 1.6, '#f2fffb', 0.3, true); this.shake(0.35); this.hud.say('CRASH', '#ffe0a0', 0.5); break;
      case 'rideoff': fx.spark(e.x, e.y, e.z, 12, '#bff7ee', 3, { up: 2.5, size: 0.014, life: 0.4, g: 8 }); break;
      case 'toosmall': fx.ring(cur.x, cur.y, cur.z, 0.02, 0.3, '#f2fffb', 0.16, false, this.cam); break;
      case 'crawl': fx.spark(e.x, e.y, e.z, 2, '#bff7ee', 0.5, { size: 0.008, life: 0.4, g: 2 }); break;
      case 'crawltop': fx.spark(e.x, e.y, e.z, 6, '#bff7ee', 1.2, { up: 1, size: 0.01, life: 0.35 }); break;
      case 'vent': this.hud.say('VENTING', '#d8ffe6', 0.6); for (let i = 0; i < 4; i++) fx.puff(cur.x, cur.y + 1.9, cur.z, 3, '#e8f0ec', 0.45, 1.5, 0.9, 2.2); break;
      case 'nowarmth': this.hud.say('NOT ENOUGH WARMTH', '#c9c9c9', 0.5); break;
      case 'noanchor': this.hud.say('NO HOOK IN REACH', '#c9c9c9', 0.5); break;
      // stone
      case 'slam': fx.ring(e.x, 0.06, e.z, 0.4, e.big ? 5 : 3.6, '#ff8a3a', 0.45, true); fx.chunk(e.x, 0.2, e.z, e.big ? 22 : 14, '#3a3835', 6, 0.16); fx.puff(e.x, 0.15, e.z, 16, '#b9ab98', 0.9, 4, 0.8, 0.5); this.shake(0.35); break;
      case 'quaketrail': { fx.chunk(e.x, 0.1, e.z, 3, '#34322f', 5, 0.15); fx.puff(e.x, 0.1, e.z, 2, '#a89a88', 0.6, 1.4, 0.6, 0.6); this.decal(e.x, e.z, Math.atan2(e.dx, e.dz), 1.3); break; }
      case 'wall': fx.puff(e.x, 0.2, e.z, 18, '#a89a88', 0.9, 3, 0.9, 1.0); fx.chunk(e.x, 0.5, e.z, 10, '#34322f', 5, 0.14); this.shake(0.2); break;
      case 'ramp': fx.puff(e.x, 0.3, e.z, 22, '#a89a88', 0.9, 3, 1.0, 1.2); this.shake(0.25); break;
      case 'rip': fx.chunk(e.x, e.y, e.z, 16, '#34322f', 6, 0.16); fx.puff(e.x, 0.3, e.z, 10, '#a89a88', 0.8, 2.5, 0.8, 0.8); break;
      case 'smash': case 'crumble': {
        const col = e.kind === 'rubble' ? '#7a4632' : e.kind === 'foam' ? '#eef2e8' : '#34322f', big = e.t === 'smash';
        for (let i = 0; i < (big ? 4 : 2); i++) fx.chunk(e.x + rnd(-e.w / 2, e.w / 2), rnd(0.3, e.h), e.z + rnd(-e.d / 2, e.d / 2), big ? 9 : 5, col, big ? 7 : 2.5, big ? 0.2 : 0.14);
        fx.puff(e.x, 0.4, e.z, big ? 20 : 10, '#a89a88', 1.0, big ? 4 : 2, 1.0, 0.8); if (big) this.shake(0.3); break;
      }
      case 'fortressblock': fx.spark(e.x, e.y, e.z, 14, '#ffb070', 7, { size: 0.04 }); fx.chunk(e.x, e.y, e.z, 4, '#34322f', 3, 0.1); break;
      case 'rampart': fx.ring(e.x, 0.08, e.z, 0.6, 3.4, '#ff8a3a', 0.4, true); fx.chunk(e.x, 0.3, e.z, 14, '#34322f', 6, 0.15); fx.puff(e.x, 0.2, e.z, 14, '#a89a88', 0.9, 3.5, 0.7, 0.6); this.shake(0.3); break;
      case 'tower': this.towerT = 0; this.towerLand = e.land; this.towerAt.set(e.x, 0, e.z); this.tower.visible = true; this.hud.say('DEMOLITION DAY', HERO.brawn, 1.2); break;
      case 'towerland': fx.ring(e.x, 0.08, e.z, 1, 8, '#ff8a3a', 0.6, true); fx.ring(e.x, 0.1, e.z, 0.5, 5, '#ffffff', 0.35, true); for (let i = 0; i < 6; i++) fx.chunk(e.x + rnd(-1.2, 1.2), rnd(1, 6), e.z + rnd(-1.2, 1.2), 10, '#34322f', 8, 0.24); fx.puff(e.x, 0.3, e.z, 40, '#b9ab98', 1.6, 7, 1.4, 1.2); this.shake(1.0); break;
      case 'wallstop': fx.chunk(e.x, e.y, e.z, 8, '#34322f', 4, 0.12); this.shake(0.3); break;
      case 'hurl': break;
      case 'shotend': this.shotBurst(e); break;
      // bubbles
      case 'stick': fx.ring(e.x, e.y, e.z, 0.05, 0.4, '#bfe4ff', 0.15, false, this.cam); break;
      case 'clap': fx.ring(e.x, e.y, e.z, 0.2, 2.4, '#d8ffe6', 0.25, true); fx.spark(e.x, e.y, e.z, 20, '#d8ffe6', 9, { size: 0.03 }); break;
      case 'counter': this.hud.say('COUNTER', HERO.onetwo, 0.5); break;
      case 'bubblestep': fx.ring(e.x, e.y, e.z, 0.1, 1.0, '#cfeaff', 0.25, true); fx.spark(e.x, e.y, e.z, 10, '#cfeaff', 5, { size: 0.025 }); break;
      // speed
      case 'afterimage': this.ghost(e.x, e.y, e.z, e.yaw, pv, e.ring ? 0.35 : 0.45, e.ring ? '#ffb43a' : '#ffd84a'); break;
      case 'echo': this.ghost(e.x, e.y, e.z, e.yaw, pv, 0.35, '#fff2c0', true); fx.spark(e.x, e.y + 1, e.z, 16, '#ffd84a', 9, { size: 0.035 }); break;
      case 'cyclone': for (let i = 0; i < 2; i++) { const a = Math.random() * Math.PI * 2, r = rnd(0.8, 3.2); fx.puff(e.x + Math.cos(a) * r, rnd(0.1, 2.2), e.z + Math.sin(a) * r, 1, '#b9ab98', 0.5, 2.5, 0.5, 1.5); fx.spark(e.x + Math.cos(a) * r, rnd(0.3, 2.5), e.z + Math.sin(a) * r, 2, '#e4ffb0', 9, { dir: [-Math.sin(a), 0.3, Math.cos(a)], spread: 0.15, size: 0.025, life: 0.25, g: -2, stretch: 4 }); } break;
      case 'overclock': this.hud.say('OVERCLOCK', HERO.rush, 0.9); this.shake(0.15); break; // (no drawn speed lines: a cartoon device over a realistic picture, seen in the reel)
      case 'glass': this.hud.say(e.on ? 'GLASS' : 'GOO', HERO.rush, 0.5); fx.spark(cur.x, cur.y + 1, cur.z, 26, e.on ? '#e4ffb0' : '#7dff3a', 4, { size: 0.03, life: 0.4 }); break;
      case 'wallclimb': case 'walltop': fx.puff(cur.x, cur.y + 0.2, cur.z, 6, '#a89a88', 0.4, 1.5, 0.4, 0.3); break;
      case 'waterrun': fx.puff(e.x, 0.08, e.z, 3, '#cfe8e6', 0.35, 2.2, 0.35, 1.4); fx.ring(e.x, 0.05, e.z, 0.1, 0.9, '#cfe8e6', 0.35, true); break;
      case 'dunk': fx.puff(e.x, 0.1, e.z, 22, '#cfe8e6', 0.6, 3.5, 0.6, 3); fx.ring(e.x, 0.05, e.z, 0.3, 2.4, '#cfe8e6', 0.5, true); if (e.who === 'player') this.hud.say('TOO DEEP: back to the bank', '#9fd8d0', 0.9); break;
      // steam, foam, tar
      case 'cannon': fx.puff(e.x, e.y, e.z, e.big ? 16 : 9, AMMO_COL[e.ammo], e.big ? 0.6 : 0.4, e.big ? 4 : 2.5, 0.6, 1.2); fx.spark(e.x, e.y, e.z, e.big ? 18 : 10, AMMO_GLOW[e.ammo], 8, { size: 0.03 }); this.shake(e.big ? 0.3 : 0.12); break;
      case 'jet': for (let k = 0; k < 2; k++) fx.ring(e.x - Math.sin(e.yaw) * (0.4 + k * 0.5), e.y + (e.air ? 0.6 : 1.4), e.z - Math.cos(e.yaw) * (0.4 + k * 0.5), 0.15, 0.75 + k * 0.3, '#e8f0ec', 0.5, e.air, undefined); break;
      case 'jetwash': fx.puff(e.x, e.y, e.z, 3, '#e8f0ec', 0.45, 3, 0.6, 0.6); fx.spark(e.x, e.y, e.z, 3, '#d8ffe6', 10, { dir: [e.dx, -0.1, e.dz], spread: 0.25, size: 0.03, stretch: 3 }); break;
      case 'splash': fx.puff(e.x, 0.15, e.z, 14, AMMO_COL[e.ammo], 0.6, 3, 0.7, 0.8); fx.ring(e.x, 0.06, e.z, 0.2, 2.3, AMMO_GLOW[e.ammo], 0.35, true); break;
      case 'raft': fx.puff(e.x, 0.25, e.z, 24, '#f4f6ee', 0.55, 2.4, 0.9, 0.6); fx.ring(e.x, 0.06, e.z, 0.4, 2.6, '#e8fff0', 0.4, true); this.hud.say('FOAM RAFT', HERO.uturn, 0.6); break;
      case 'mix': this.hud.say(`REAGENT: ${String(sim.p.pw.ammo).toUpperCase()}`, HERO.uturn, 0.6); fx.puff(cur.x, cur.y + 1.7, cur.z, 5, AMMO_COL[sim.p.pw.ammo], 0.25, 1, 0.5, 1); break;
      case 'sprinkler': for (let k = 0; k < 2; k++) { const a = e.yaw + k * Math.PI; fx.puff(e.x + Math.sin(a) * 0.8, e.y, e.z + Math.cos(a) * 0.8, 2, AMMO_COL[e.ammo], 0.45, 5, 0.7, 0.5); fx.spark(e.x, e.y, e.z, 4, AMMO_GLOW[e.ammo], 12, { dir: [Math.sin(a), 0.05, Math.cos(a)], spread: 0.2, size: 0.03, stretch: 3 }); } break;
      case 'rocket': fx.puff(e.x, 0.2, e.z, 16, '#e8f0ec', 0.7, 3, 0.9, 0.4); break;
      case 'boilslam': fx.ring(e.x, 0.08, e.z, 0.6, 5, AMMO_GLOW[sim.p.pw.ammo], 0.5, true); fx.puff(e.x, 0.3, e.z, 30, AMMO_COL[sim.p.pw.ammo], 1.1, 5, 1.0, 1.4); fx.chunk(e.x, 0.3, e.z, 14, '#34322f', 6, 0.13); this.shake(0.6); break;
      case 'freeze': { const en = sim.enemyById(e.id); if (en) { fx.puff(en.b.x, en.b.y + en.b.h * 0.5, en.b.z, 10, '#f4f6ee', 0.5, 1.5, 0.7, 0.5); fx.spark(en.b.x, en.b.y + en.b.h * 0.6, en.b.z, 12, '#e8fff0', 4, { size: 0.03 }); } this.hud.say('FROZEN IN FOAM', '#e8fff0', 0.5); break; }
      case 'shatter': fx.chunk(e.x, e.y, e.z, 16, e.fx === 'set' ? '#6a5a3a' : '#eef2e8', 6, 0.11); fx.spark(e.x, e.y, e.z, 18, '#ffffff', 9, { size: 0.03 }); this.hud.say('SHATTER', '#ffffff', 0.5); break;
      case 'burn': fx.spark(e.x, e.y, e.z, 4, '#ffb36b', 3, { up: 2, size: 0.03, g: -3, life: 0.5 }); fx.puff(e.x, e.y + 0.3, e.z, 1, '#5a5550', 0.3, 0.5, 0.8, 1.2); break;
      case 'ignite': { const en = sim.enemyById(e.id); if (en) fx.spark(en.b.x, en.b.y + 1, en.b.z, 24, '#ffb36b', 6, { up: 1.5, size: 0.04 }); this.hud.say('TAR IGNITES', '#ffb36b', 0.6); break; }
      case 'tarred': { const en = sim.enemyById(e.id); if (en) fx.chunk(en.b.x, en.b.y + en.b.h * 0.7, en.b.z, 6, '#141210', 1.5, 0.06); break; }
      // glue
      case 'glueshot': { const h = pv.joints.handR.getWorldPosition(new THREE.Vector3()); fx.spark(h.x, h.y, h.z, 8, GLUE, 5, { size: 0.025 }); break; }
      case 'yank': { const en = sim.enemyById(e.id); if (en) fx.ring(en.b.x, en.b.y + 1, en.b.z, 0.1, 1.2, GLUE, 0.2, false, this.cam); this.hud.say('YANK', HERO.hangtime, 0.4); break; }
      case 'tie': this.hud.say(e.n === 2 ? 'TIED TOGETHER' : 'TIED TO THE WALL', HERO.hangtime, 0.7); break;
      case 'crash': fx.ring(e.x, e.y, e.z, 0.2, 2.2, GLUE, 0.3, true); fx.spark(e.x, e.y, e.z, 26, '#d8ffe6', 9, { size: 0.04 }); this.shake(0.35); this.hud.say('CRASH', HERO.hangtime, 0.6); break;
      case 'web': fx.ring(e.x, 0.06, e.z, 0.3, 2.2, GLUE, 0.3, true); break;
      case 'caught': fx.puff(e.x, 0.3, e.z, 8, '#c8ffb0', 0.35, 1.5, 0.5, 0.6); this.hud.say('CAUGHT IN THE WEB', HERO.hangtime, 0.5); break;
      case 'gluearmour': fx.ring(cur.x, cur.y + 1, cur.z, 0.3, 1.6, GLUE, 0.35, false, this.cam); fx.spark(cur.x, cur.y + 1, cur.z, 30, GLUE, 4, { size: 0.03 }); break;
      case 'gluestick': { const en = sim.enemyById(e.id); if (en) fx.spark(en.b.x, en.b.y + 1, en.b.z, 14, GLUE, 5, { size: 0.03 }); this.hud.say('STUCK TO THE ARMOUR', HERO.hangtime, 0.5); break; }
      case 'swingrelease': fx.puff(cur.x, cur.y + 1, cur.z, 3, '#c8ffb0', 0.25, 1, 0.3, 0); break;
      case 'trip': { const en = sim.enemyById(e.id); if (en) fx.puff(en.b.x, 0.1, en.b.z, 8, '#a89a88', 0.5, 2, 0.5, 0.4); this.hud.say('TRIPPED', HERO.human, 0.5); break; }
      case 'shieldblock': fx.spark(e.x, e.y, e.z, 18, THREAD, 7, { size: 0.03 }); fx.ring(e.x, e.y, e.z, 0.2, 1.1, THREAD, 0.2, false, this.cam); if (e.reflect) this.hud.say('SENT BACK', HERO.human, 0.5); break;
      // wind
      case 'gust': { const fx_ = Math.sin(e.yaw), fz = Math.cos(e.yaw); for (let i = 0; i < 26; i++) { const a = e.yaw + rnd(-0.55, 0.55), d = rnd(0.5, 2.5); fx.spark(e.x + Math.sin(a) * d, rnd(0.4, 2.4) + p.b.y, e.z + Math.cos(a) * d, 1, '#eef6f0', rnd(14, 22), { dir: [Math.sin(a), rnd(-0.05, 0.1), Math.cos(a)], spread: 0.05, size: 0.035, life: 0.35, g: 0, stretch: 6 }); } fx.puff(e.x + fx_ * 2, 0.2, e.z + fz * 2, 10, '#b9ab98', 0.6, 5, 0.6, 0.4); break; }
      case 'flywind': { const vx = -p.b.vx, vz = -p.b.vz, l = Math.hypot(vx, vz) || 1; for (let i = 0; i < (e.fast ? 4 : 2); i++) fx.spark(e.x + rnd(-0.7, 0.7), e.y + rnd(0.6, 2.0), e.z + rnd(-0.7, 0.7), 1, '#dff3ea', 10, { dir: [vx / l, 0, vz / l], spread: 0.05, size: 0.02, life: 0.3, g: 0, stretch: 7 }); break; }
      case 'dive': for (let i = 0; i < 6; i++) fx.spark(e.x, e.y + 1, e.z, 1, '#eef6f0', 12, { up: 2, size: 0.03, life: 0.4, g: 0, stretch: 6 }); break;
      case 'divebomb': fx.ring(e.x, 0.07, e.z, 0.4, 3.6, '#d8ffe6', 0.45, true); fx.puff(e.x, 0.2, e.z, 24, '#b9ab98', 1.0, 5, 0.8, 0.6); fx.chunk(e.x, 0.2, e.z, 10, '#34322f', 5, 0.12); this.shake(0.45); break;
      case 'grab': this.hud.say('SKY CARRY', HERO.airmail, 0.5); break;
      case 'drop': this.hud.say('DROPPED', HERO.airmail, 0.4); break;
      case 'falldmg': { fx.ring(e.x, 0.07, e.z, 0.3, 2.4, '#d8ffe6', 0.4, true); fx.puff(e.x, 0.2, e.z, 14, '#b9ab98', 0.8, 3.5, 0.7, 0.5); this.shake(0.3); this.hud.say(`DROPPED FROM ${(e.h as number).toFixed(1)} M`, HERO.airmail, 0.6); break; }
      case 'updraft': this.hud.say('UPDRAFT', HERO.airmail, 0.5); break;
      case 'tornado': this.hud.say('TORNADO', HERO.airmail, 1.2); break;
      case 'twister': { const z = sim.zones.find((q) => q.kind === 'tornado'); if (z) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = rnd(0.6, 2.6), y = rnd(0, 5); const px = z.x + Math.cos(a) * r, pz = z.z + Math.sin(a) * r; if (!this.cam || Math.hypot(px - this.cam.position.x, y - this.cam.position.y, pz - this.cam.position.z) > 2.2) fx.puff(px, y, pz, 1, '#9a9488', 0.5 + y * 0.08, 3, 0.6, 2); /* (no dust cloud on the lens: in the reel the super was a white-out) */ if (i === 0) fx.chunk(z.x + Math.cos(a) * r, y, z.z + Math.sin(a) * r, 1, '#34322f', 3, 0.08); } break; }
      case 'blowback': fx.spark(e.x, e.y, e.z, 8, '#eef6f0', 6, { size: 0.025 }); this.hud.say('BLOWN BACK', HERO.airmail, 0.4); break;
      // the yard
      case 'prop': { fx.ring(e.x, e.y, e.z, 0.2, 1.8, '#7dff4a', 0.5, false, this.cam); fx.spark(e.x, e.y, e.z, 24, '#b6ff3a', 6, { size: 0.035 }); const name: Record<string, string> = { gate: 'GATE BROKEN', plate: 'PLATE HELD', valve: 'VALVE OPEN', vane: 'VANE SPINNING', lever: 'LEVER PULLED', gong: 'GONG STRUCK', beacon: 'BEACON LIT', flag: 'FLAG RAISED', keyhole: 'LOCK PICKED', trough: 'TROUGH FULL' }; this.hud.say(`${name[e.kind] ?? 'DONE'}  ${e.n}/${e.of}`, '#b6ff3a', 1.0); break; }
      case 'trial': if (!sim.allowed) this.hud.say('YARD TRIAL COMPLETE: every thread answered', '#d8ffe6', 2.4); break;
      case 'zipdone': break;
    }
  }
  shotBurst(e: SimEvent) {
    const fx = this.fx;
    if (e.kind === 'boulder') { fx.chunk(e.x, e.y, e.z, e.big ? 22 : 14, '#34322f', e.big ? 8 : 6, e.big ? 0.22 : 0.16); fx.puff(e.x, Math.max(0.2, e.y), e.z, e.big ? 18 : 10, '#a89a88', 0.9, 4, 0.8, 0.6); fx.ring(e.x, 0.07, e.z, 0.3, e.boom || 1.8, '#b6ff3a', 0.35, true); this.shake(e.big ? 0.4 : 0.25); }
    else if (e.kind === 'steam') { fx.puff(e.x, e.y, e.z, e.big ? 26 : 12, AMMO_COL[e.ammo], e.big ? 0.8 : 0.5, e.big ? 4.5 : 2.5, 0.8, e.ammo === 'steam' ? 2 : 0.4); fx.spark(e.x, e.y, e.z, 14, AMMO_GLOW[e.ammo], 7, { size: 0.03 }); if (e.ammo === 'tar') fx.chunk(e.x, e.y, e.z, 10, '#141210', 4, 0.07); if (e.boom) fx.ring(e.x, e.y, e.z, 0.3, e.boom, AMMO_GLOW[e.ammo], 0.35, false, this.cam); }
    else if (e.kind === 'bubble') fx.spark(e.x, e.y, e.z, 6, '#cfeaff', 4, { size: 0.02 });
    // (PINTSIZE) water hitting: a crown of droplets, a wet ring on the ground; a weak-point hit throws three times the water
    else if (e.kind === 'lance' || e.kind === 'drop') {
      const k = e.weak ? 3 : e.big ? 2.2 : 1;
      fx.spark(e.x, e.y, e.z, Math.round(7 * k), '#e4fffa', 2.2 + k, { up: 2.2 + k * 0.6, size: 0.016 + 0.006 * k, life: 0.5, g: 9, spread: 1 });
      fx.puff(e.x, e.y, e.z, Math.round(2 * k), '#d4ebe7', 0.14 * Math.min(k, 1.3), 0.8, 0.35, 0.3); // (a weak-point hit throws more drops, not a bigger cloud)
      if (e.floor || e.kind === 'drop') fx.ring(e.x, 0.04, e.z, 0.05, (e.boom || 0.35) * (e.kind === 'drop' ? 1.6 : 1), '#bff7ee', 0.3, true);
    }
    else if (e.kind === 'glue') fx.spark(e.x, e.y, e.z, 6, GLUE, 3, { size: 0.02 });
  }
  decal(x: number, z: number, yaw: number, len: number) {
    const d = this.decals.find((q) => q.life <= 0) || this.decals[0];
    d.life = 2.4; d.m.visible = true; d.m.position.set(x, 0.025, z); d.m.rotation.set(-Math.PI / 2, 0, yaw + Math.PI / 2); d.m.scale.set(len, 0.9, 1);
  }
  ghost(x: number, y: number, z: number, yaw: number, pv: CharView, life: number, color: string, strike = false) {
    let g = this.ghosts.find((q) => q.life <= 0);
    if (!g && this.ghosts.length < 8) { const v = this.makeGhost(); if (v) { this.scene.add(v.root); g = { v, life: 0, max: 1 }; this.ghosts.push(g); } }
    if (!g) return;
    if (this.cam && this.cam.position.distanceTo(new THREE.Vector3(x, y + 1, z)) < 2.6) return; // a ghost on the lens fills the screen
    g.life = life; g.max = life;
    // copy the player's pose of this moment (or a strike for an echo)
    for (const j of Object.keys(pv.joints) as (keyof CharView['joints'])[]) g.v.joints[j].rotation.copy(pv.joints[j].rotation);
    g.v.joints.hips.position.copy(pv.joints.hips.position); g.v.lift.rotation.copy(pv.lift.rotation); g.v.lift.position.copy(pv.lift.position);
    if (strike) { g.v.joints.armR.rotation.set(-1.6, 0, -0.05); g.v.joints.foreR.rotation.set(-0.1, 0, 0); g.v.joints.chest.rotation.set(0.35, -0.4, 0); }
    g.v.root.position.set(x, y, z); g.v.root.rotation.y = yaw; g.v.root.visible = true;
    if (g.v.skin) { g.v.skin.mesh.visible = false; g.v.skin.outline.visible = false; g.v.skin.setAura(0.8, color); }
  }

  // ------------------------------------------------------------------ per frame
  // (PINTSIZE) Flash Flood's wave front, the Bubble Float bubble, Pin Point marks
  floodT = -1; floodAt = new THREE.Vector3(); floodYaw = 0; floodG: THREE.Group | null = null; bubbleOn = false; bubbleM: THREE.Mesh | null = null; pinM = new Map<number, THREE.Mesh>();
  stepPint(sim: Sim, dt: number, pv: CharView) {
    const fx = this.fx;
    if (this.floodT >= 0) {
      if (!this.floodG) {
        const g = new THREE.Group();
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 4, true, -0.62, 1.24), new THREE.MeshStandardMaterial({ color: '#5fb8c4', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.6, side: THREE.DoubleSide, emissive: '#1a5a66', emissiveIntensity: 0.7, depthWrite: false })); wall.name = 'wall'; wall.geometry.translate(0, 0.5, 0);
        const crest = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 40, 1.24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#f2fffb').multiplyScalar(1.6), transparent: true, opacity: 0.95 })); crest.name = 'crest'; crest.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.62);
        const sheet = new THREE.Mesh(new THREE.CircleGeometry(1, 40, Math.PI / 2 - 0.62, 1.24), new THREE.MeshStandardMaterial({ color: '#2a5a62', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); sheet.name = 'sheet'; sheet.rotation.x = -Math.PI / 2; sheet.position.y = 0.03;
        g.add(wall, crest, sheet); this.floodG = g; this.root.add(g);
      }
      this.floodT += dt; const k = Math.min(1, this.floodT / 0.5), R = 0.4 + 9.6 * k, late = Math.max(0, (this.floodT - 0.5) / 0.9), g = this.floodG;
      g.visible = late < 1; g.position.copy(this.floodAt); g.rotation.y = this.floodYaw;
      const hgt = (0.5 + 1.1 * Math.sin(k * Math.PI * 0.85)) * (1 - late);
      const wall = g.getObjectByName('wall') as THREE.Mesh, crest = g.getObjectByName('crest') as THREE.Mesh, sheet = g.getObjectByName('sheet') as THREE.Mesh;
      wall.scale.set(R, Math.max(0.01, hgt), R); (wall.material as THREE.MeshStandardMaterial).opacity = 0.6 * (1 - late);
      crest.scale.set(R, R, 1 + hgt * 3); crest.position.y = hgt; (crest.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - late);
      sheet.scale.set(R, R, 1); (sheet.material as THREE.MeshStandardMaterial).opacity = 0.55 * (1 - late);
      if (late <= 0) for (let i = 0; i < 6; i++) { const a = this.floodYaw + rnd(-0.6, 0.6), x = this.floodAt.x + Math.sin(a) * R, z = this.floodAt.z + Math.cos(a) * R; fx.spark(x, hgt * rnd(0.6, 1), z, 2, '#f2fffb', 3, { dir: [Math.sin(a), 0.6, Math.cos(a)], spread: 0.5, size: 0.03, life: 0.4, g: 9 }); if (i < 2) fx.puff(x, 0.15, z, 1, '#e8f6f3', 0.5, 0.8, 0.7, 0.3); }
      if (late >= 1) this.floodT = -1;
    }
    // the bubble: the orb blown up round it, a thin skin that catches the light, wobbling
    const want = this.bubbleOn && sim.p.form === 'pintsize' && sim.p.move?.id === 'p_A2';
    if (want && !this.bubbleM) { this.bubbleM = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshPhysicalMaterial({ color: '#dffaf5', roughness: 0.02, metalness: 0, transmission: 0, transparent: true, opacity: 0.28, clearcoat: 1, clearcoatRoughness: 0.02, emissive: '#7fe8d8', emissiveIntensity: 0.25, depthWrite: false })); this.bubbleM.renderOrder = 7; this.root.add(this.bubbleM); }
    if (this.bubbleM) {
      this.bubbleM.visible = want;
      if (want) { const b = sim.p.b, t = performance.now() / 1000, w = 0.06 * Math.sin(t * 7); this.bubbleM.position.set(b.x, b.y + 0.05, b.z); this.bubbleM.scale.set(0.11 * (1 + w), 0.11 * (1 - w), 0.11 * (1 + w)); if (Math.random() < 0.25) fx.spark(b.x + rnd(-0.1, 0.1), b.y - 0.04, b.z + rnd(-0.1, 0.1), 1, '#e4fffa', 0.2, { size: 0.006, life: 0.5, g: 1.5 }); }
    }
    // Pin Point: a thin reticle stays on the marked foe's back
    const pins = sim.p.pw.pins;
    for (const [id, m] of this.pinM) if (!((pins[id] ?? 0) > 0) || !sim.enemyById(id)) { this.root.remove(m); this.pinM.delete(id); }
    for (const k of Object.keys(pins)) {
      const id = Number(k), e = sim.enemyById(id); if (!e) continue;
      let m = this.pinM.get(id);
      if (!m) { m = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.19, 4, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#f2fffb').multiplyScalar(1.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false })); m.renderOrder = 30; this.pinM.set(id, m); this.root.add(m); }
      m.position.set(e.b.x, e.b.y + e.b.h * 0.6, e.b.z); if (this.cam) m.quaternion.copy(this.cam.quaternion); m.rotateZ(performance.now() / 500); m.scale.setScalar(1 + 0.15 * Math.sin(performance.now() / 120));
    }
    void pv;
  }
  /** a box (centre cx, cz, half size r) at the lens (2), near it or across the line from the lens to the player (1) */
  blocksView(cx: number, cz: number, r: number, p: Sim['p']): 0 | 1 | 2 {
    if (!this.cam) return 0;
    const c = this.cam.position, ax = p.b.x - c.x, az = p.b.z - c.z, L2 = ax * ax + az * az || 1;
    const u = Math.max(0, Math.min(1, ((cx - c.x) * ax + (cz - c.z) * az) / L2)), dx = c.x + ax * u - cx, dz = c.z + az * u - cz;
    const dc = Math.hypot(cx - c.x, cz - c.z);
    return dc < r + 1.2 ? 2 : dc < r + 4.0 || (u < 0.92 && Math.hypot(dx, dz) < r + 0.35) ? 1 : 0; // 2: at the lens, not drawn
  }
  update(sim: Sim, dt: number, cam: THREE.Camera, pv: CharView, enemyView: (e: Enemy) => CharView | null) {
    this.t += dt; this.cam = cam; this.stepPint(sim, dt, pv); const t = this.t, p = sim.p;
    this.funnelMat.uniforms.uT.value = t; this.draftMat.uniforms.uT.value = t;
    // dynamic boxes
    const live = new Set<Box>();
    for (const b of sim.boxes) {
      if (!b.dyn) continue; live.add(b);
      let m = this.boxMeshes.get(b);
      const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.top - (b.bottom ?? 0);
      if (!m) {
        if (b.kind === 'foam') { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), this.foamMat); s.scale.set(rnd(0.5, 0.8), rnd(0.16, 0.28), rnd(0.5, 0.8)); s.position.set(rnd(-w / 2 + 0.4, w / 2 - 0.4), 0.18, rnd(-d / 2 + 0.4, d / 2 - 0.4)); s.receiveShadow = true; g.add(s); } m = g; }
        else { const mesh = new THREE.Mesh(hewnBox(w, h, d, (b.id ?? 3) % 97), b.kind === 'rubble' ? this.brickMat : this.stoneMat); mesh.castShadow = true; mesh.receiveShadow = true; m = mesh; }
        this.boxMeshes.set(b, m); this.root.add(m);
      }
      // walls and ramps rise out of the ground over 10 f (ramp steps one after another)
      const age = b.born !== undefined ? sim.frame - b.born : 99, k = Math.max(0, Math.min(1, age / 10)), e = 1 - (1 - k) * (1 - k);
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (b.kind === 'foam') { m.position.set(cx, 0.06 + Math.sin(t * 2 + cx) * 0.03, cz); m.rotation.z = Math.sin(t * 1.3 + cz) * 0.02; }
      else { m.position.set(cx + (k < 1 ? Math.sin(age * 9) * 0.03 : 0), (b.bottom ?? 0) + h / 2 - h * (1 - e), cz); m.visible = age >= 0;
        if (b.kind !== 'rubble' && (m as THREE.Mesh).isMesh) { const bv = this.blocksView(cx, cz, Math.max(w, d) / 2, p); (m as THREE.Mesh).material = bv ? this.stoneFade : this.stoneMat; if (bv === 2) m.visible = false; } }
      if (b.life !== undefined && b.life < 40 && b.kind !== 'foam') m.position.y -= (1 - b.life / 40) * h * 0.25;
    }
    for (const [b, m] of this.boxMeshes) if (!live.has(b)) { this.root.remove(m); this.boxMeshes.delete(b); dispose(m); }
    // water: a slow swell
    if (this.water && this.waterPos) { const a = (this.water.geometry as THREE.PlaneGeometry).attributes.position as THREE.BufferAttribute, src = this.waterPos; for (let i = 0; i < a.count; i++) { const x = src[i * 3], z = src[i * 3 + 2]; a.setY(i, Math.sin(x * 1.3 + t * 1.6) * 0.02 + Math.sin(z * 2.1 - t * 1.1) * 0.015); } a.needsUpdate = true; (this.water.geometry as THREE.BufferGeometry).computeVertexNormals(); }
    // props
    for (const pr of sim.props) {
      const g = this.props.get(pr.id); if (!g) continue;
      const lamp = g.getObjectByName('lamp') as THREE.Mesh; (lamp.material as THREE.MeshBasicMaterial).color.set(pr.on ? '#7dff4a' : '#2a332d');
      const spin = g.getObjectByName('spin');
      if (pr.kind === 'valve' && spin) { spin.rotation.y = pr.on ? Math.min(pr.t * 0.12, 9) : 0; if (pr.on && Math.random() < 0.3) this.fx.puff(pr.x, pr.y + 0.9, pr.z, 1, '#e8f0ec', 0.3, 0.5, 1.2, 1.8); }
      if (pr.kind === 'vane' && spin) spin.rotation.z += dt * (pr.on ? 9 : 0.4);
      if (pr.kind === 'gong' && spin) spin.rotation.x = pr.on ? Math.sin(pr.t * 0.25) * 0.4 * Math.exp(-pr.t / 120) : 0;
      if (pr.kind === 'trough') { const w = g.getObjectByName('water'); if (w) { const want = 0.11 + 0.3 * Math.min(1, (pr.fill ?? 0) / 6); w.position.y += (want - w.position.y) * Math.min(1, dt * 4); } }
      if (pr.kind === 'lever') { const arm = g.getObjectByName('arm'); if (arm) arm.rotation.x = pr.on ? 0.9 : -0.6; }
      if (pr.kind === 'plate') { const pl = g.getObjectByName('plate'); if (pl) pl.position.y = pr.on ? 0.0 : 0.06; const gl = g.getObjectByName('glyph') as THREE.Mesh; if (gl) (gl.material as THREE.MeshBasicMaterial).color.set(pr.on ? '#7dff4a' : p.pw.fortressF > 0 && Math.hypot(pr.x - p.b.x, pr.z - p.b.z) < 1.3 ? '#3dbf6a' : '#244a32'); }
      if (pr.kind === 'flag') { const c = g.getObjectByName('cloth') as THREE.Mesh; if (c) { c.position.y = pr.on ? 1.9 : 0.9; (c.material as THREE.MeshStandardMaterial).color.set(pr.on ? '#39ff88' : '#2a3a30'); (c.material as THREE.MeshStandardMaterial).emissive.set(pr.on ? '#1a6a3a' : '#000000'); c.rotation.y = Math.sin(t * 3) * 0.2; } }
      if (pr.kind === 'beacon' && pr.on && Math.random() < 0.5) { this.fx.spark(pr.x, pr.y + 1.3, pr.z, 1, '#7dff4a', 2, { up: 3, size: 0.04, g: -3, life: 0.7 }); }
    }
    // shots
    let bi = 0, li = 0, fi = 0, oi = 0;
    for (const s of sim.shots) {
      if (s.kind === 'boulder' && bi < this.boulders.length) { const m = this.boulders[bi++]; m.visible = true; m.position.set(s.x, s.y, s.z); m.scale.setScalar(s.r * 1.25); m.rotation.set(s.age * 0.21, s.age * 0.13, 0); if (s.age % 3 === 0) this.fx.chunk(s.x, s.y, s.z, 1, '#34322f', 1, 0.07); }
      else if ((s.kind === 'steam' || s.kind === 'bubble' || s.kind === 'glue' || s.kind === 'web') && li < this.blobs.length) {
        const m = this.blobs[li++], mat = m.material as THREE.MeshStandardMaterial; m.visible = true; m.position.set(s.x, s.y, s.z);
        if (s.kind === 'steam') { const a = s.ammo ?? 'steam'; mat.color.set(AMMO_COL[a]); mat.emissive.set(a === 'tar' ? '#0a1a10' : AMMO_GLOW[a]); mat.emissiveIntensity = a === 'steam' ? 0.35 : 0.15; mat.roughness = a === 'tar' ? 0.08 : 0.7; mat.opacity = a === 'tar' ? 0.95 : 0.75; m.scale.setScalar(s.r * 0.7 * (0.9 + 0.15 * Math.sin(t * 40))); this.fx.puff(s.x, s.y, s.z, 2, AMMO_COL[a], s.r * 1.3, 0.8, 0.5, a === 'steam' ? 0.8 : 0); }
        else if (s.kind === 'bubble') { mat.color.set('#dcefff'); mat.emissive.set('#5fa8dc'); mat.emissiveIntensity = 0.3; mat.opacity = 0.38; mat.roughness = 0.02; m.scale.setScalar(s.r); } // (a soap-film bubble, not a green lamp)
        else { mat.color.set(GLUE); mat.emissive.set(GLUE); mat.emissiveIntensity = 1.2; mat.opacity = 0.9; m.scale.setScalar(s.r * 0.6); }
      }
      else if (s.kind === 'flask' && fi < this.flasks.length) { const m = this.flasks[fi++]; m.visible = true; m.position.set(s.x, s.y, s.z); m.rotation.set(s.age * 0.3, 0, s.age * 0.2); ((m.material as THREE.MeshStandardMaterial).emissive).set(AMMO_GLOW[s.ammo ?? 'steam']); }
      // (PINTSIZE) a water lance or a needle-drop: a bright needle with a sparkling contrail behind it
      if (s.kind === 'lance' || s.kind === 'drop') {
        const v = Math.hypot(s.vx, s.vy, s.vz) || 1, len = Math.min(s.big ? 2.6 : 1.3, s.age * v / 60 + 0.15), hx = new THREE.Vector3(s.x, s.y, s.z);
        this.line(oi++, hx.clone().addScaledVector(new THREE.Vector3(s.vx, s.vy, s.vz), -len / v), hx, s.big ? '#f2fffb' : '#bff7ee', s.big ? 0.05 : s.kind === 'drop' ? 0.03 : 0.016);
        if (s.age % 2 === 0) this.fx.spark(s.x - s.vx / v * 0.3, s.y - s.vy / v * 0.3, s.z - s.vz / v * 0.3, s.big ? 3 : 1, '#e4fffa', 0.6, { size: s.big ? 0.03 : 0.014, life: s.big ? 0.7 : 0.45, g: 1.2, spread: 1 });
      }
      // a glue shot in flight: the line from the wrist to it
      if (s.kind === 'glue') this.line(oi++, pv.joints.handR.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(s.x, s.y, s.z), GLUE, 0.025);
    }
    for (; bi < this.boulders.length; bi++) this.boulders[bi].visible = false;
    for (; li < this.blobs.length; li++) this.blobs[li].visible = false;
    for (; fi < this.flasks.length; fi++) this.flasks[fi].visible = false;
    // tethers and lines
    const hand = pv.joints.handR.getWorldPosition(new THREE.Vector3());
    const ePos = (id: number, out: THREE.Vector3) => { const e = sim.enemyById(id); if (!e) return null; return out.set(e.b.x, e.b.y + e.b.h * 0.55, e.b.z); };
    for (const th of sim.tethers) {
      const a = th.a === -1 ? hand.clone() : th.a === -2 ? new THREE.Vector3(th.x, th.y, th.z) : ePos(th.a, new THREE.Vector3());
      const b = th.b === -2 ? new THREE.Vector3(th.x, th.y, th.z) : ePos(th.b, new THREE.Vector3());
      if (!a || !b) continue;
      const fade = 1 - th.t / th.max;
      this.line(oi++, a, b, th.kind === 'thread' || th.kind === 'lever' && p.form === 'human' ? THREAD : GLUE, (th.kind === 'hammock' ? 0.035 : 0.028) * (0.5 + fade * 0.5));
    }
    if (p.state === 'swing' && p.pw.swing) this.line(oi++, hand, new THREE.Vector3(p.pw.swing.ax, p.pw.swing.ay, p.pw.swing.az), p.form === 'human' ? THREAD : GLUE, 0.03);
    if (p.pw.carry >= 0) { const e = sim.enemyById(p.pw.carry); if (e) { const l = pv.joints.handL.getWorldPosition(new THREE.Vector3()); this.line(oi++, l, new THREE.Vector3(e.b.x, e.b.y + e.b.h * 0.8, e.b.z), '#d8ffe6', 0.02); this.line(oi++, hand, new THREE.Vector3(e.b.x, e.b.y + e.b.h * 0.8, e.b.z), '#d8ffe6', 0.02); } }
    for (; oi < this.lines.length; oi++) this.lines[oi].visible = false;
    // zones
    const zl = new Set<number>();
    for (const z of sim.zones) {
      zl.add(z.id); let m = this.zoneMeshes.get(z.id);
      if (!m) { m = this.makeZone(z.kind, z.ammo); this.zoneMeshes.set(z.id, m); this.root.add(m); }
      const k = z.max - z.life, fadeIn = Math.min(1, k / 12), fadeOut = Math.min(1, z.life / 30);
      m.position.set(z.x, m.userData.y ?? 0, z.z);
      if (z.kind === 'puddle') { m.scale.set(z.r * fadeIn, z.r * fadeIn, 1); ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.9 * fadeOut; if (z.ammo === 'steam' && Math.random() < 0.4) this.fx.puff(z.x + rnd(-z.r, z.r) * 0.7, 0.1, z.z + rnd(-z.r, z.r) * 0.7, 1, '#e8f0ec', 0.35, 0.4, 1.0, 1.6); if (z.ammo === 'foam' && Math.random() < 0.2) this.fx.puff(z.x + rnd(-z.r, z.r) * 0.6, 0.08, z.z + rnd(-z.r, z.r) * 0.6, 1, '#f4f6ee', 0.15, 0.2, 0.6, 0.2); }
      else if (z.kind === 'web') { m.scale.set(z.r * fadeIn, z.r * fadeIn, 1); ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = fadeOut * (z.catches >= 3 ? 0.4 : 0.95); }
      else if (z.kind === 'updraft') { m.scale.set(z.r, 3.6 * fadeIn, z.r); this.draftMat.uniforms.uK.value = fadeOut * 0.5; if (Math.random() < 0.6) this.fx.spark(z.x + rnd(-z.r, z.r) * 0.7, 0.2, z.z + rnd(-z.r, z.r) * 0.7, 1, '#dff3ea', 6, { dir: [0, 1, 0], spread: 0.08, size: 0.025, life: 0.6, g: -4, stretch: 5 }); }
      else if (z.kind === 'mist') {
        m.scale.setScalar(0.4 + 0.6 * Math.min(1, k / 40)); m.rotation.y += dt * 0.12;
        m.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (mm && mm.isMeshBasicMaterial) mm.opacity = (o.userData.o ?? 0.1) * Math.min(1, k / 30) * fadeOut; });
        if (Math.random() < 0.3) this.fx.puff(z.x + rnd(-z.r, z.r) * 0.8, rnd(0.05, 0.5), z.z + rnd(-z.r, z.r) * 0.8, 1, '#cfe2de', 0.7, 0.5, 1.6, 0.2);
      }
      else if (z.kind === 'decoy') {
        m.position.y = 0.004 * Math.sin(k * 0.12); m.rotation.y = Math.sin(k * 0.05) * 0.5;
        m.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (mm && mm.isMeshBasicMaterial) mm.opacity = (o.userData.o ?? 0.5) * fadeIn * fadeOut * (0.8 + 0.2 * Math.sin(k * 0.4)); });
        if (Math.random() < 0.35) this.fx.spark(z.x + rnd(-0.03, 0.03), rnd(0.01, 0.09), z.z + rnd(-0.03, 0.03), 1, '#f2fffb', 0.15, { size: 0.006, life: 0.5, g: -0.3 });
        if (k % 40 === 0) this.fx.ring(z.x, 0.02, z.z, 0.05, 0.5, '#ffd27a', 0.5, true); // the bait calls: a warm ring the foes read as a target
      }
      else if (z.kind === 'tornado') { m.scale.set(1.0 * fadeIn, 1.4 * fadeIn, 1.0 * fadeIn); m.rotation.y -= dt * 6; const dIn = this.cam ? Math.hypot(this.cam.position.x - z.x, this.cam.position.z - z.z) : 9; this.funnelMat.uniforms.uK.value = fadeOut * Math.max(0.2, Math.min(1, (dIn - 1.5) / 2.5)); } // (a lens inside the funnel saw only its wall)
    }
    for (const [id, m] of this.zoneMeshes) if (!zl.has(id)) { this.root.remove(m); this.zoneMeshes.delete(id); dispose(m, true); }
    // enemy shells: foam (frozen), glue (stuck), set mud; tar drips and burning
    const seen = new Set<number>();
    for (const e of sim.enemies) {
      if (e.state === 'dead') continue;
      const locked = e.state === 'stuck' && e.sx.lock > 0 && e.sx.lockFx !== '';
      if (locked) {
        seen.add(e.id); let m = this.shells.get(e.id);
        if (!m) { m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5 })); { const pp = m.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pp.count; i++) { const k = 0.85 + 0.25 * Math.abs(Math.sin(pp.getX(i) * 7 + pp.getY(i) * 5 + pp.getZ(i) * 3)); pp.setXYZ(i, pp.getX(i) * k, pp.getY(i) * k, pp.getZ(i) * k); } m.geometry.computeVertexNormals(); } this.shells.set(e.id, m); this.root.add(m); }
        const mat = m.material as THREE.MeshStandardMaterial, fxk = e.sx.lockFx;
        mat.color.set(fxk === 'foam' ? '#eef2e8' : fxk === 'glue' ? '#9dff70' : '#6a5a3a'); mat.opacity = fxk === 'foam' ? 0.88 : fxk === 'glue' ? 0.45 : 0.8;
        mat.emissive.set(fxk === 'glue' ? '#2a8a20' : '#000000'); mat.emissiveIntensity = fxk === 'glue' ? 0.5 : 0; mat.roughness = fxk === 'set' ? 0.15 : 0.6;
        const grow = Math.min(1, (e.sx.lock > 0 ? 1 : 0) * 1), ev = enemyView(e);
        m.position.set(e.b.x, e.b.y + e.b.h * 0.48, e.b.z); m.scale.set(e.b.r * 1.35 * grow, e.b.h * 0.6 * grow, e.b.r * 1.35 * grow); m.rotation.y = e.id; m.visible = true;
        void ev;
      }
      if (e.sx.burn > 0 && Math.random() < 0.35) this.fx.spark(e.b.x + rnd(-0.3, 0.3), e.b.y + rnd(0.3, e.b.h), e.b.z + rnd(-0.3, 0.3), 1, '#ffb36b', 2, { up: 3, size: 0.03, g: -4, life: 0.4 });
      if (e.sx.slow > 0 && Math.random() < 0.15) this.fx.chunk(e.b.x + rnd(-0.3, 0.3), e.b.y + e.b.h * 0.6, e.b.z + rnd(-0.3, 0.3), 1, '#141210', 0.3, 0.05);
      if (e.sx.wet > 0 && Math.random() < 0.1) this.fx.spark(e.b.x, e.b.y + e.b.h * 0.8, e.b.z, 1, '#cfe8e6', 1, { size: 0.02, g: 9, life: 0.4 });
    }
    for (const [id, m] of this.shells) if (!seen.has(id)) { this.root.remove(m); this.shells.delete(id); dispose(m, true); }
    // Juno's shield: a woven disc on the Spindle arm while it is up
    const mv = p.move, shieldUp = p.form === 'human' && mv?.id === 'h_P2' && p.mf >= mv.startup - 1 && p.mf < mv.startup + mv.active;
    this.shield.visible = shieldUp;
    if (shieldUp) { const fa = pv.joints.foreL.localToWorld(new THREE.Vector3(0, -0.12, 0.08)); this.shield.position.copy(fa); this.shield.rotation.set(0, p.b.yaw, 0); this.shield.translateZ(0.12); const k = Math.min(1, (p.mf - mv!.startup + 2) / 3); this.shield.scale.setScalar(k * (1 + 0.04 * Math.sin(t * 30))); }
    // ghosts fade
    for (const g of this.ghosts) { if (g.life <= 0) { g.v.root.visible = false; continue; } g.life -= dt; const k = Math.max(0, g.life / g.max); if (g.v.skin) g.v.skin.setAura(0.85 * k, undefined); g.v.root.visible = g.life > 0; }
    // the tower: drops out of the sky and lands on the active frame, then breaks apart and sinks
    if (this.towerT >= 0) {
      this.towerT += dt; const u = this.towerT / Math.max(0.1, this.towerLand);
      if (u < 1) { const y = 16 * (1 - u * u); this.tower.position.set(this.towerAt.x, y, this.towerAt.z); this.tower.rotation.set(0.05 * (1 - u), 0.4, 0); this.tower.scale.setScalar(1); }
      else { const k = this.towerT - this.towerLand; this.tower.position.y = -k * 2.4; this.tower.rotation.z = Math.min(0.25, k * 0.3); if (k > 1.8) { this.tower.visible = false; this.towerT = -1; } }
    }
    for (const d of this.decals) { if (d.life <= 0) continue; d.life -= dt; (d.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, d.life / 0.8) * (this.cam ? Math.max(0, Math.min(1, (this.cam.position.distanceTo(d.m.position) - 1.6) / 2.4)) : 1); if (d.life <= 0) d.m.visible = false; } // (a crack's glowing seam under the lens bloomed into a green flare: it fades near the camera)
    void cam;
  }
  line(i: number, a: THREE.Vector3, b: THREE.Vector3, color: string, w: number) {
    const m = this.lines[i]; if (!m) return;
    const d = b.clone().sub(a), l = d.length(); if (l < 0.01) { m.visible = false; return; }
    m.visible = true; m.position.copy(a); m.lookAt(b); m.scale.set(w, w, l);
    (m.material as THREE.MeshBasicMaterial).color.set(color);
  }
  makeZone(kind: string, ammo?: string): THREE.Object3D {
    if (kind === 'puddle') { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshStandardMaterial({ color: ammo === 'tar' ? '#2a2119' : ammo === 'foam' ? '#eef2e8' : '#3a4440', roughness: ammo === 'tar' ? 0.14 : 0.4, metalness: 0, /* (a tar pool read as a black hole in daylight: warm dark pitch with a sheen) */ transparent: true, opacity: 0.9, emissive: ammo === 'steam' ? '#2a5a44' : '#000000', emissiveIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.x = -Math.PI / 2; m.userData.y = 0.03; m.renderOrder = 1; return m; }
    if (kind === 'web') { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ map: this.webTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.x = -Math.PI / 2; m.userData.y = 0.04; return m; }
    if (kind === 'mist') {
      // a low fog bank: soft overlapping lobes, thick at the ground and thin at head height (PINTSIZE is at the bottom of it)
      const g = new THREE.Group(), geo = new THREE.IcosahedronGeometry(1, 4);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996, r = 5.4 * Math.sqrt((i + 0.5) / 26), s = rnd(1.3, 2.4), o = rnd(0.07, 0.13);
        const mm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: i % 3 ? '#b9cfcb' : '#d9ece8', transparent: true, opacity: o, depthWrite: false, fog: true }));
        mm.position.set(Math.cos(a) * r, rnd(0.1, 0.5), Math.sin(a) * r); mm.scale.set(s, s * rnd(0.3, 0.5), s); mm.userData.o = o; mm.renderOrder = 6; g.add(mm);
      }
      return g;
    }
    if (kind === 'decoy') {
      // a figure of mist the size of PINTSIZE: a body, a head, the orb on its back, all of it drifting and glittering
      const g = new THREE.Group(), geo = new THREE.IcosahedronGeometry(1, 4);
      for (const [x, y, z, sx, sy] of [[0, 0.035, 0, 0.022, 0.035], [0, 0.072, 0, 0.016, 0.016], [0, 0.05, -0.03, 0.02, 0.02], [0.018, 0.02, 0, 0.008, 0.02], [-0.018, 0.02, 0, 0.008, 0.02]]) {
        const mm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#e8f6f3', transparent: true, opacity: 0.55, depthWrite: false })); mm.position.set(x, y, z); mm.scale.set(sx, sy, sx); mm.userData.o = 0.55; g.add(mm);
      }
      return g;
    }
    if (kind === 'updraft') { const g = new THREE.CylinderGeometry(1, 0.8, 1, 24, 1, true); g.translate(0, 0.5, 0); return new THREE.Mesh(g, this.draftMat); }
    const pts: THREE.Vector2[] = []; for (let i = 0; i <= 16; i++) { const y = i / 16; pts.push(new THREE.Vector2(0.35 + 2.6 * y * y + 0.15 * Math.sin(y * 9), y * 6)); }
    return new THREE.Mesh(new THREE.LatheGeometry(pts, 32), this.funnelMat);
  }
}
void MOVES; void FORM_NAME;
