// Shared pieces for the level environments (step 6, owner: "The world should be different based on levels").
// Everything here is my own three.js code; the only third-party data are the CC0 textures and skies listed in
// docs/LEGAL.md (ambientCG, Poly Haven), loaded from public/env/.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import type { Sim } from '../../sim/sim.ts';

export type Quality = 'web' | 'mobile' | 'low' | 'ultra';
export type V3 = { x: number; y: number; z: number };

export interface World {
  level: string;
  /** the shadowed key light; it follows the focus inside update() */
  sun: THREE.DirectionalLight;
  /** renderer.toneMappingExposure for this level */
  exposure: number;
  update(dt: number, focus: V3): void;
  /** (campaign 1-1) the storm night: lightning state and the thunder hook */
  storm?: import('./storm.ts').Storm;
}

export class Ctx {
  root = new THREE.Group();
  updaters: ((dt: number, t: number, focus: V3) => void)[] = [];
  /** false on the mobile and low presets: fewer props, no particles, 512 px textures */
  rich: boolean;
  t = 0;
  /** (campaign 1-1) build the level as a storm night */
  storm = false;
  /** (campaign) which storm: '' = the ferry's, 'yard' (1-2), 'break' (1-3) */
  stormSite: '' | 'yard' | 'break' = '';
  scene: THREE.Scene; sim: Sim; quality: Quality;
  constructor(scene: THREE.Scene, sim: Sim, quality: Quality, storm = false) {
    this.scene = scene; this.sim = sim; this.quality = quality; this.storm = storm;
    this.rich = quality === 'web' || quality === 'ultra';
    scene.add(this.root);
  }
  add(o: THREE.Object3D) { this.root.add(o); return o; }
}

// ------------------------------------------------------------------ geometry with UVs in metres
/** A box whose UVs run in metres on every face (so one texture tile size works on any box). */
export function boxGeo(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // face order: +x, -x, +y, -y, +z, -z; 4 vertices each
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]); }
  return g;
}
/** Scale a geometry's UVs (u by su, v by sv), e.g. a cylinder's u to its circumference in metres. */
export function scaleUV(g: THREE.BufferGeometry, su: number, sv: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g;
}
export function cylGeo(rt: number, rb: number, h: number, seg = 16, open = false) {
  return scaleUV(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), Math.PI * (rt + rb), h);
}
/** A lathe from (radius, height) points, UVs in metres (u round the circumference at the widest point). */
export function latheGeo(pts: [number, number][], seg = 20) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const rMax = Math.max(...pts.map((p) => p[0]));
  return scaleUV(g, Math.PI * 2 * rMax, len);
}
/** A pitched roof prism: length along x, span along z, ridge height h. UVs in metres along the slope. */
export function roofGeo(len: number, span: number, h: number, over = 0.3) {
  const s = new THREE.Shape(); const hw = span / 2 + over;
  s.moveTo(-hw, -over * h / (span / 2)); s.lineTo(0, h); s.lineTo(hw, -over * h / (span / 2)); s.lineTo(-hw, -over * h / (span / 2));
  const g = new THREE.ExtrudeGeometry(s, { depth: len + over * 2, bevelEnabled: false });
  g.translate(0, 0, -(len + over * 2) / 2); g.rotateY(Math.PI / 2);
  // ExtrudeGeometry's world UVs are already in shape units (metres); keep them
  return g;
}

const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E4 = new THREE.Euler(), S4 = new THREE.Vector3(), P4 = new THREE.Vector3();
export function mat4(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(P4.set(x, y, z), Q4.setFromEuler(E4.set(rx, ry, rz)), S4.set(sx, sy, sz));
}

/** Collects static geometry per material and merges it into one mesh each (one draw per material and shadow flag). */
export class Batch {
  private parts = new Map<string, { mat: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
  add(mat: THREE.Material, g: THREE.BufferGeometry, m: THREE.Matrix4 | null, cast = false) {
    const key = mat.uuid + (cast ? ':c' : ':n');
    let p = this.parts.get(key); if (!p) { p = { mat, cast, geos: [] }; this.parts.set(key, p); }
    let geo = g.index ? g.toNonIndexed() : g.clone();
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') geo.deleteAttribute(a);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (m) geo.applyMatrix4(m);
    p.geos.push(geo);
  }
  box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, cast = false) {
    this.add(mat, boxGeo(w, h, d), mat4(x, y, z, ry), cast);
  }
  build(parent: THREE.Object3D) {
    let n = 0;
    for (const p of this.parts.values()) {
      if (!p.geos.length) continue;
      const g = mergeGeometries(p.geos, false); if (!g) continue;
      const mesh = new THREE.Mesh(g, p.mat); mesh.castShadow = p.cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh); n++;
      for (const x of p.geos) x.dispose();
    }
    this.parts.clear();
    return n;
  }
}

/** Instanced copies of one geometry (props repeated round a level). */
export function instanced(parent: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, ms: THREE.Matrix4[], cast = false) {
  if (!ms.length) return null;
  const im = new THREE.InstancedMesh(g, mat, ms.length);
  ms.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); parent.add(im); return im;
}

// ------------------------------------------------------------------ materials from the CC0 texture sets
const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
let texSuffix = '';
export function setTexQuality(q: Quality) { texSuffix = q === 'web' || q === 'ultra' ? '' : '_512'; }
function tex(name: string, kind: 'col' | 'nrm' | 'orm', tile: number) {
  const key = `${name}/${kind}`;
  let base = texCache.get(key);
  if (!base) {
    base = texLoader.load(`./env/tex/${name}/${kind}${texSuffix}.webp`);
    base.wrapS = base.wrapT = THREE.RepeatWrapping; base.anisotropy = 4;
    if (kind === 'col') base.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, base);
  }
  const t = base.clone(); t.repeat.set(1 / tile, 1 / tile); return t;
}
export interface PbrOpts { /** a fixed roughness instead of the texture's (big ground planes: avoids glare) */ roughFixed?: number; tile?: number; color?: THREE.ColorRepresentation; roughness?: number; metalness?: number; normalScale?: number; emissive?: THREE.ColorRepresentation; emissiveIntensity?: number; envMapIntensity?: number; side?: THREE.Side; noOrm?: boolean;
  /** (step 6 review) no colour map: plain paint over the set's normal/AO (the chipped-paint set's chips read as dark spots at building scale) */ noCol?: boolean }
/** A MeshStandardMaterial on one of the shipped CC0 texture sets (env/tex/NAME). tile = metres per texture repeat. */
export function pbr(name: string, o: PbrOpts = {}) {
  const tile = o.tile ?? 2;
  const m = new THREE.MeshStandardMaterial({
    map: o.noCol ? null : tex(name, 'col', tile), normalMap: tex(name, 'nrm', tile),
    color: o.color ?? '#ffffff', roughness: o.roughness ?? 1, metalness: o.metalness ?? 0,
    envMapIntensity: o.envMapIntensity ?? 1, side: o.side ?? THREE.FrontSide,
  });
  if (!o.noOrm) { const orm = tex(name, 'orm', tile); m.aoMap = orm; m.aoMapIntensity = 0.8; if (o.roughFixed === undefined) { m.roughnessMap = orm; m.metalnessMap = orm; } }
  if (o.roughFixed !== undefined) m.roughness = o.roughFixed;
  m.normalScale.setScalar(o.normalScale ?? 1);
  if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
  return m;
}
export function plain(color: THREE.ColorRepresentation, roughness = 0.85, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}
/** an emissive-only material (lit windows, lantern paper, kiln fire); intensity > 1 feeds the bloom */
export function glow(color: THREE.ColorRepresentation, k = 2) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: true });
}

// ------------------------------------------------------------------ sky dome + image-based light
export interface SkyOpts {
  level: string; scale: number; intensity: number; envIntensity: number;
  /** the linear horizon colour (from tools/env/hdri.py) times intensity is the fog colour */
  horizon: [number, number, number]; tint?: [number, number, number];
  fogNear: number; fogFar: number; haze?: number;
  /** fog colour = horizon x intensity x fogK (below 1 keeps far scenery from washing out) */
  fogK?: number;
}
export function sky(ctx: Ctx, o: SkyOpts) {
  const tint = new THREE.Vector3(...(o.tint ?? [1, 1, 1]));
  const fk = o.intensity * (o.fogK ?? 1);
  const fogCol = new THREE.Color().setRGB(o.horizon[0] * fk * tint.x, o.horizon[1] * fk * tint.y, o.horizon[2] * fk * tint.z, THREE.LinearSRGBColorSpace);
  ctx.scene.background = fogCol.clone();
  ctx.scene.fog = new THREE.Fog(fogCol, o.fogNear, o.fogFar);
  const map = texLoader.load(`./env/${o.level}/${ctx.rich ? 'sky' : 'sky_lo'}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; map.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uScale: { value: o.scale * o.intensity }, uTint: { value: tint }, uFog: { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) }, uHaze: { value: o.haze ?? 0.06 } },
    vertexShader: /* glsl */`varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float uScale; uniform vec3 uTint; uniform vec3 uFog; uniform float uHaze; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float el = asin(clamp(d.y, -1.0, 1.0));
        float u = atan(d.z, d.x) * 0.15915494 + 0.5;
        float v = (1.5707963 - el) / (1.5707963 + 0.1396263); // zenith 0 .. 8 degrees below the horizon 1
        vec3 c = texture2D(map, vec2(u, 1.0 - clamp(v, 0.0, 0.999))).rgb * uScale * uTint;
        // haze down to the fog colour at the horizon, so far scenery melts into the sky
        float h = smoothstep(-0.02, uHaze, el);
        c = mix(uFog, c, h);
        // keep the bright sky round the sun from flooding the bloom
        float L = dot(c, vec3(0.2126, 0.7152, 0.0722)); c *= min(1.0, 1.4 / max(L, 1e-4));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), mat);
  dome.frustumCulled = false; dome.renderOrder = -1000;
  dome.onBeforeRender = (_r, _s, cam) => { dome.position.copy(cam.position); dome.updateMatrixWorld(); };
  ctx.add(dome);
  // image-based light: the same sky, small, as scene.environment (three runs PMREM on it)
  new HDRLoader().load(`./env/${o.level}/env.hdr`, (t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    ctx.scene.environment = t; ctx.scene.environmentIntensity = o.envIntensity;
  });
  ctx.scene.environmentIntensity = o.envIntensity * 0.6;
  return { fogCol };
}

// ------------------------------------------------------------------ light rig
export interface RigOpts {
  key: { color: THREE.ColorRepresentation; intensity: number; dir: [number, number, number] };
  hemi: { sky: THREE.ColorRepresentation; ground: THREE.ColorRepresentation; intensity: number };
  rim: { color: THREE.ColorRepresentation; intensity: number; dir: [number, number, number] };
  ambient?: { color: THREE.ColorRepresentation; intensity: number };
}
export function rig(ctx: Ctx, o: RigOpts) {
  const hemi = new THREE.HemisphereLight(o.hemi.sky, o.hemi.ground, o.hemi.intensity); ctx.add(hemi);
  if (o.ambient) ctx.add(new THREE.AmbientLight(o.ambient.color, o.ambient.intensity));
  const sun = new THREE.DirectionalLight(o.key.color, o.key.intensity); sun.castShadow = ctx.quality !== 'low';
  const sm = ctx.quality === 'ultra' ? 2048 : ctx.quality === 'web' ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.near = 1; sc.far = 80;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  ctx.scene.add(sun); ctx.scene.add(sun.target);
  const rim = new THREE.DirectionalLight(o.rim.color, o.rim.intensity); ctx.add(rim); ctx.add(rim.target);
  const kd = new THREE.Vector3(...o.key.dir).normalize(), rd = new THREE.Vector3(...o.rim.dir).normalize();
  const place = (f: V3) => {
    sun.position.set(f.x + kd.x * 35, f.y + kd.y * 35, f.z + kd.z * 35); sun.target.position.set(f.x, 0, f.z); sun.target.updateMatrixWorld();
    rim.position.set(f.x + rd.x * 20, f.y + rd.y * 20, f.z + rd.z * 20); rim.target.position.set(f.x, 1, f.z); rim.target.updateMatrixWorld();
  };
  place({ x: 0, y: 0, z: 0 });
  ctx.updaters.push((_dt, _t, f) => place(f));
  return { sun, rim, hemi };
}

// ------------------------------------------------------------------ smoke / mist particles (one draw)
export interface PlumeSrc { x: number; y: number; z: number; rate?: number; size?: number; rise?: number; life?: number }
export function smoke(ctx: Ctx, srcs: PlumeSrc[], o: { color: THREE.ColorRepresentation; per?: number; opacity?: number; wind?: [number, number] }) {
  if (!ctx.rich || !srcs.length) return;
  const per = o.per ?? 26, N = srcs.length * per;
  const pos = new Float32Array(N * 3), age = new Float32Array(N), size = new Float32Array(N), seed = new Float32Array(N);
  const life: number[] = [];
  for (let i = 0; i < N; i++) { const s = srcs[Math.floor(i / per)]; life[i] = (s.life ?? 9) * (0.8 + Math.random() * 0.4); age[i] = Math.random() * life[i]; seed[i] = Math.random(); size[i] = s.size ?? 4; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aAge', new THREE.BufferAttribute(age, 1));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const lifeA = new Float32Array(life); g.setAttribute('aLife', new THREE.BufferAttribute(lifeA, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(o.color) }, uPx: { value: 600 }, uOpacity: { value: o.opacity ?? 0.55 } },
    vertexShader: /* glsl */`
      attribute float aAge; attribute float aSize; attribute float aSeed; attribute float aLife; uniform float uPx; varying float vA; varying float vSeed;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float k = aAge / aLife;
        gl_PointSize = clamp(aSize * (0.5 + k * 1.8) * uPx / max(1.0, -mv.z), 1.0, 512.0);
        vA = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.55, 1.0, k)); vSeed = aSeed; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity; varying float vA; varying float vSeed;
      void main() { vec2 p = gl_PointCoord - 0.5; float r = length(p);
        float n = 0.75 + 0.25 * sin(p.x * 13.0 + vSeed * 40.0) * sin(p.y * 11.0 - vSeed * 23.0);
        float a = smoothstep(0.5, 0.0, r) * n * vA * uOpacity; if (a < 0.004) discard;
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5;
  pts.onBeforeRender = (r, _s, cam) => { const c = cam as THREE.PerspectiveCamera; const h = r.getDrawingBufferSize(new THREE.Vector2()).y; mat.uniforms.uPx.value = h / (2 * Math.tan(THREE.MathUtils.degToRad((c.fov ?? 55) / 2))); };
  ctx.add(pts);
  const wind = o.wind ?? [1.2, 0.4];
  ctx.updaters.push((dt) => {
    for (let i = 0; i < N; i++) {
      const s = srcs[Math.floor(i / per)];
      age[i] += dt * (s.rate ?? 1);
      if (age[i] > lifeA[i]) { age[i] -= lifeA[i]; seed[i] = Math.random(); }
      const k = age[i], rise = s.rise ?? 2.2;
      pos[i * 3] = s.x + wind[0] * k * k * 0.12 + Math.sin(seed[i] * 31 + k * 0.6) * 0.6 * k * 0.25;
      pos[i * 3 + 1] = s.y + rise * k * (1 - k / (lifeA[i] * 2.6));
      pos[i * 3 + 2] = s.z + wind[1] * k * k * 0.12 + Math.cos(seed[i] * 17 + k * 0.5) * 0.6 * k * 0.25;
    }
    g.attributes.position.needsUpdate = true; g.attributes.aAge.needsUpdate = true; g.attributes.aSeed.needsUpdate = true;
  });
}

// ------------------------------------------------------------------ water (vertex waves + a scrolling normal map)
function waterNormals(seed = 1) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!;
  const hgt = new Float32Array(S * S); let r = seed;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  const waves = Array.from({ length: 14 }, () => ({ kx: Math.round((rnd() * 2 - 1) * 9), ky: Math.round((rnd() * 2 - 1) * 9), p: rnd() * 6.28, a: 0.4 + rnd() }));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let h = 0; for (const w of waves) h += w.a / Math.max(1, Math.hypot(w.kx, w.ky)) * Math.sin((w.kx * x + w.ky * y) / S * 6.2832 + w.p); hgt[y * S + x] = h; }
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = hgt[y * S + ((x + 1) % S)] - hgt[y * S + ((x + S - 1) % S)], dy = hgt[((y + 1) % S) * S + x] - hgt[((y + S - 1) % S) * S + x];
    const n = new THREE.Vector3(-dx * 3, -dy * 3, 1).normalize(); const i = (y * S + x) * 4;
    img.data[i] = (n.x * 0.5 + 0.5) * 255; img.data[i + 1] = (n.y * 0.5 + 0.5) * 255; img.data[i + 2] = (n.z * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export interface WaterOpts { y: number; size: number; color: THREE.ColorRepresentation; roughness?: number; amp?: number; tile?: number; seg?: number; speed?: number; x?: number; z?: number; w?: number; d?: number; /** (campaign 1-1) a storm swell: long rollers and white caps on the crests */ swell?: number }
export function water(ctx: Ctx, o: WaterOpts) {
  const w = o.w ?? o.size, d = o.d ?? o.size, seg = ctx.rich ? (o.seg ?? 120) : 40;
  const g = new THREE.PlaneGeometry(w, d, seg, seg); g.rotateX(-Math.PI / 2);
  const nm = waterNormals(7); nm.repeat.set(w / (o.tile ?? 9), d / (o.tile ?? 9));
  const mat = new THREE.MeshStandardMaterial({ color: o.color, roughness: o.roughness ?? 0.12, metalness: 0.0, normalMap: nm, envMapIntensity: 1.2 });
  mat.normalScale.setScalar(0.55);
  const uT = { value: 0 }, amp = o.amp ?? 0.35;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    const sw = o.swell ?? 0;
    sh.vertexShader = 'uniform float uT;\nvarying float vWh;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
        float A = ${amp.toFixed(3)};
        vec2 d1 = vec2(0.8, 0.6), d2 = vec2(-0.5, 0.86), d3 = vec2(0.2, -0.98);
        float f1 = ${sw ? '0.085' : '0.21'}, f2 = ${sw ? '0.16' : '0.37'}, f3 = ${sw ? '0.43' : '0.63'};
        float p1 = dot(d1, wp0.xz) * f1 + uT * 1.1, p2 = dot(d2, wp0.xz) * f2 + uT * 1.6, p3 = dot(d3, wp0.xz) * f3 + uT * 2.1;
        float wh = A * (sin(p1) + 0.5 * sin(p2) + 0.25 * sin(p3));
        vec2 gr = A * (cos(p1) * f1 * d1 + 0.5 * cos(p2) * f2 * d2 + 0.25 * cos(p3) * f3 * d3);
        vec3 objectNormal = normalize(vec3(-gr.x, 1.0, -gr.y));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3( tangent.xyz );
        #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position); transformed.y += wh; vWh = wh / A;');
    sh.fragmentShader = 'varying float vWh;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.47, 0.52), smoothstep(0.8, 1.35, vWh) * ${(sw * 0.75).toFixed(2)});`);
  };
  const m = new THREE.Mesh(g, mat); m.position.set(o.x ?? 0, o.y, o.z ?? 0); m.receiveShadow = true; ctx.add(m);
  const sp = o.speed ?? 1;
  ctx.updaters.push((_dt, t) => { uT.value = t * sp; nm.offset.x = (t * 0.012 * sp) % 1; nm.offset.y = (t * 0.007 * sp) % 1; });
  return m;
}

// ------------------------------------------------------------------ gulls (two instanced wings + bodies, one flap each)
export function gulls(ctx: Ctx, n: number, centre: V3, radius: number, height: number) {
  if (!ctx.rich || n <= 0) return;
  const body = new THREE.CapsuleGeometry(0.09, 0.32, 3, 6); body.rotateX(Math.PI / 2);
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.12, 0.42, 0.02, -0.05, 0, 0, 0.1, 0.42, 0.02, -0.05, 0.78, -0.02, 0.06, 0, 0, 0.1], 3));
  wing.computeVertexNormals();
  const mb = plain('#e9ecef', 0.7), mw = plain('#d9dde2', 0.7, 0, { side: THREE.DoubleSide });
  const B = new THREE.InstancedMesh(body, mb, n), L = new THREE.InstancedMesh(wing, mw, n), R = new THREE.InstancedMesh(wing, mw, n);
  for (const m of [B, L, R]) { m.frustumCulled = false; ctx.add(m); }
  const birds = Array.from({ length: n }, (_, i) => ({ a: (i / n) * Math.PI * 2, r: radius * (0.6 + Math.random() * 0.6), h: height + Math.random() * 8, sp: 0.12 + Math.random() * 0.1, ph: Math.random() * 6, dir: Math.random() < 0.5 ? 1 : -1 }));
  const m = new THREE.Matrix4(), w = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  ctx.updaters.push((dt, t) => {
    birds.forEach((b, i) => {
      b.a += dt * b.sp * b.dir;
      p.set(centre.x + Math.cos(b.a) * b.r, b.h + Math.sin(t * 0.4 + b.ph) * 1.2, centre.z + Math.sin(b.a) * b.r);
      const yaw = Math.atan2(-Math.sin(b.a) * b.dir, Math.cos(b.a) * b.dir) + Math.PI / 2;
      e.set(0, -yaw + Math.PI / 2, -0.25 * b.dir); q.setFromEuler(e); m.compose(p, q, s.set(1.4, 1.4, 1.4));
      B.setMatrixAt(i, m);
      const flap = Math.sin(t * 7 + b.ph) * (0.5 + 0.5 * Math.sin(t * 0.7 + b.ph * 3)) * 0.7;
      w.makeRotationZ(flap); L.setMatrixAt(i, m.clone().multiply(w));
      w.makeRotationZ(Math.PI - flap); const wr = new THREE.Matrix4().makeScale(1, -1, 1);
      R.setMatrixAt(i, m.clone().multiply(w).multiply(wr));
    });
    B.instanceMatrix.needsUpdate = L.instanceMatrix.needsUpdate = R.instanceMatrix.needsUpdate = true;
  });
}

// ------------------------------------------------------------------ rain streaks (one draw)
export function rain(ctx: Ctx, n: number, color: THREE.ColorRepresentation, wind: [number, number] = [2, 1]) {
  if (!ctx.rich) return;
  const pos = new Float32Array(n * 6), base = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { base[i * 3] = Math.random() * 40 - 20; base[i * 3 + 1] = Math.random() * 18; base[i * 3 + 2] = Math.random() * 40 - 20; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false });
  const ls = new THREE.LineSegments(g, mat); ls.frustumCulled = false; ctx.add(ls);
  const fall = 14;
  ctx.updaters.push((dt, _t, f) => {
    for (let i = 0; i < n; i++) {
      let y = base[i * 3 + 1] - dt * fall; if (y < 0) y += 18; base[i * 3 + 1] = y;
      base[i * 3] += dt * wind[0]; base[i * 3 + 2] += dt * wind[1];
      const x = f.x + ((base[i * 3] % 40) + 60) % 40 - 20, z = f.z + ((base[i * 3 + 2] % 40) + 60) % 40 - 20;
      pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x - wind[0] * 0.05; pos[i * 6 + 4] = y + 0.55; pos[i * 6 + 5] = z - wind[1] * 0.05;
    }
    g.attributes.position.needsUpdate = true;
  });
}

// ------------------------------------------------------------------ painted signs (original text only)
export function signTex(text: string, o: { bg: string; fg: string; w?: number; h?: number; font?: string; border?: string }) {
  const W = o.w ?? 1024, H = o.h ?? 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = o.bg; g.fillRect(0, 0, W, H);
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = H * 0.05; g.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12); }
  g.fillStyle = o.fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = o.font ?? `bold ${Math.round(H * 0.5)}px Georgia, serif`;
  g.fillText(text, W / 2, H / 2 + H * 0.03);
  // weathering: speckle so the paint does not read as a clean decal
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(40,30,20,${Math.random() * 0.18})`; g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 5, 1 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function signMesh(text: string, w: number, h: number, o: { bg: string; fg: string; border?: string; font?: string }) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: signTex(text, { ...o, w: 1024, h: Math.round(1024 * h / w) }), roughness: 0.8 }));
  return m;
}

/** a rough irregular disc (puddles, sand patches) in the xz plane */
export function blobGeo(r: number, seed: number, seg = 18) {
  const s = new THREE.Shape(); let k = seed;
  const rnd = () => { k = (k * 9301 + 49297) % 233280; return k / 233280; };
  const rs = Array.from({ length: seg }, () => r * (0.7 + rnd() * 0.5));
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, rr = rs[i % seg]; if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g;
}

/** tiny deterministic random for prop layout (the same yard every load) */
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ------------------------------------------------------------------ windows and modular buildings
/** a multi-pane window (iron or timber glazing bars) as a texture; used on both the dark and the lit window materials */
export function windowTex(cols = 3, rows = 4, frame = '#2a2522', pane = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 128; c.height = 192; const g = c.getContext('2d')!;
  g.fillStyle = frame; g.fillRect(0, 0, 128, 192);
  const m = 8, bw = 4, pw = (128 - m * 2 - bw * (cols - 1)) / cols, ph = (192 - m * 2 - bw * (rows - 1)) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const v = 0.75 + Math.random() * 0.25; g.fillStyle = pane; g.globalAlpha = v; g.fillRect(m + i * (pw + bw), m + j * (ph + bw), pw, ph); g.globalAlpha = 1;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export interface Windows { dark: THREE.Matrix4[]; lit: THREE.Matrix4[] }
export interface BuildingOpts {
  x: number; z: number; w: number; d: number; h: number; ry?: number; y?: number;
  wall: THREE.Material; roof?: THREE.Material; trim?: THREE.Material;
  roofKind?: 'gable' | 'saw' | 'flat' | 'hip'; roofH?: number;
  /** windows on these faces: 0 = +z (front), 1 = -z, 2 = +x, 3 = -x */
  faces?: number[]; storeys?: number; bay?: number; lit?: number; winW?: number; winH?: number; cast?: boolean; seed?: number;
}
/** A modular building: walls, a roof, a parapet or eaves trim and a grid of windows (windows go to the shared lists). */
export function building(b: Batch, win: Windows, o: BuildingOpts) {
  const ry = o.ry ?? 0, B = mat4(o.x, o.y ?? 0, o.z, ry), r = rng(o.seed ?? Math.round(o.x * 13 + o.z * 7));
  const put = (mat: THREE.Material, g: THREE.BufferGeometry, x: number, y: number, z: number, lry = 0) => b.add(mat, g, B.clone().multiply(mat4(x, y, z, lry)), o.cast ?? false);
  put(o.wall, boxGeo(o.w, o.h, o.d), 0, o.h / 2, 0);
  const rk = o.roofKind ?? 'gable', rh = o.roofH ?? Math.min(o.w, o.d) * 0.35;
  if (o.roof && rk === 'gable') put(o.roof, roofGeo(o.w, o.d, rh, 0.35), 0, o.h, 0);
  if (o.roof && rk === 'saw') {
    const n = Math.max(2, Math.round(o.w / 5)), sw = o.w / n;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(sw, 0); s.lineTo(0, rh); s.lineTo(0, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: o.d + 0.4, bevelEnabled: false }); g.translate(0, 0, -(o.d + 0.4) / 2);
      put(o.roof, g, -o.w / 2 + i * sw, o.h, 0);
    }
  }
  if (o.roof && rk === 'hip') put(o.roof, new THREE.ConeGeometry(Math.hypot(o.w, o.d) / 2 + 0.3, rh, 4, 1).rotateY(Math.PI / 4).scale(o.w / Math.hypot(o.w, o.d) * 1.42, 1, o.d / Math.hypot(o.w, o.d) * 1.42), 0, o.h + rh / 2, 0);
  if (o.trim) {
    if (rk === 'flat') { put(o.trim, boxGeo(o.w + 0.3, 0.5, o.d + 0.3), 0, o.h + 0.25, 0); }
    else put(o.trim, boxGeo(o.w + 0.25, 0.25, o.d + 0.25), 0, o.h - 0.1, 0);
  }
  const st = o.storeys ?? Math.max(1, Math.floor(o.h / 3.4)), bay = o.bay ?? 2.6, ww = o.winW ?? 1.1, wh = o.winH ?? 1.7;
  for (const f of o.faces ?? [0]) {
    const along = f < 2 ? o.w : o.d, depth = f < 2 ? o.d : o.w, n = Math.max(1, Math.floor((along - 1) / bay));
    for (let s = 0; s < st; s++) for (let i = 0; i < n; i++) {
      const u = -along / 2 + (i + 0.5) * (along / n), y = (s + 0.55) * (o.h / st);
      if (y + wh / 2 > o.h - 0.2) continue;
      const lx = f < 2 ? u : (f === 2 ? depth / 2 + 0.03 : -depth / 2 - 0.03), lz = f < 2 ? (f === 0 ? depth / 2 + 0.03 : -depth / 2 - 0.03) : u;
      const fr = f === 0 ? 0 : f === 1 ? Math.PI : f === 2 ? Math.PI / 2 : -Math.PI / 2;
      const m = B.clone().multiply(mat4(lx, y, lz, fr, 0, 0, ww, wh, 1));
      (r() < (o.lit ?? 0.25) ? win.lit : win.dark).push(m);
    }
  }
}
/** draw the shared window lists: dark glass (reflects the sky) and warm lit panes (bloom) */
export function drawWindows(ctx: Ctx, win: Windows, litColor: THREE.ColorRepresentation = '#ffb873', litK = 1.6, tex = windowTex()) {
  const q = new THREE.PlaneGeometry(1, 1);
  const dark = new THREE.MeshStandardMaterial({ map: tex, color: '#3a4450', roughness: 0.18, metalness: 0.2, envMapIntensity: 1.4 });
  const lit = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(litColor).multiplyScalar(litK) });
  instanced(ctx.root, q, dark, win.dark); instanced(ctx.root, q, lit, win.lit);
}

/** a soft-edged irregular blob as an alpha texture (puddles, wet patches, sand drifts) */
let blobTexC: THREE.Texture | null = null;
export function blobAlpha() {
  if (blobTexC) return blobTexC;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 7; i++) {
    const x = S / 2 + (Math.random() - 0.5) * S * 0.35, y = S / 2 + (Math.random() - 0.5) * S * 0.35, r = S * (0.14 + Math.random() * 0.16);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  blobTexC = new THREE.CanvasTexture(c); return blobTexC;
}
