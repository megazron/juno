// Skinned character models (built in Blender by tools/art/build.py, compressed by tools/art/pack.sh) on top of a
// CharView. The model's bones are re-parented onto the CharView's joint objects, so the same pose library (and the
// same FK the probes check) drives the mesh. One draw for the body and one for its ink line.
// Shader: toon ramp + rim light + a stylised highlight, procedural surface patterns, and glow channels: each vertex
// belongs to a channel (UV0.x) the game drives from state (BRAWNSTONE windows = Spark, RUSH HOUR core = speed ...).
import * as THREE from 'three';
import { CALM, PAINT } from '../ui/look.ts';
/** (painterly look) the hero's bodies: a red rim from the threat's side; foes get a green one from Juno's side */
const HERO_FILES = new Set(['human', 'brawn', 'onetwo', 'rush', 'uturn', 'hangtime', 'airmail', 'pintsize']);
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { JOINTS } from '../anim/rigs.ts';
import type { JointName } from '../anim/rigs.ts';
import { MODELS } from './models.ts';
import { FACES } from './faces.gen.ts';
let faceSeed = 0.61;
/** (review of the face stills) a child's jaw is short: at the adult swing Juno's open mouth reached his collar */
const JAW_GAIN: Record<string, number> = { human: 0.62 };
/** (GPU look at Sevh's painted eyes: white showed all round the iris, a startled stare) how far the upper lid rests
 *  over the eye when the face is at ease, 0 (wide) .. 1 (shut). Models not listed rest wide open. */
const LID_REST: Record<string, number> = { sevh: 0.34, human: 0.12, ennis: 0.1, oreth: 0.22, ixa: 0.16 };
/** (eyes) what is painted on each model's eyeballs: iris colour, the white, and how much the iris still glows in the dark
 *  (a person's eye barely does, a form's eye keeps a little of its light). Models not listed: a pale green iris. */
/** models whose eyeballs are not on a glow channel: found by the ball's sphere instead */
const GEO_EYES = new Set(['sevh']);
/** ?eyedbg=1 draws the eye test in flat colour near each eye: red = the eyeball test (em), green = the front test, blue = painted */
const EYE_DBG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('eyedbg');
const EYES: Record<string, [iris: string, white: string, glow: number]> = {
  human: ['#5c7a3a', '#e6dfd6', 0.05], ennis: ['#5fa8dc', '#dfe6ea', 0.3], airmail: ['#6fd8b0', '#dfe6ea', 0.3], oreth: ['#b8a040', '#d8d4dc', 0.25], uturn: ['#58c890', '#d8d4dc', 0.3],
  ixa: ['#e0a84a', '#e8dcc8', 0.35], onetwo: ['#48d8a0', '#e0e4dc', 0.35], rush: ['#a8d83a', '#e4e8d8', 0.4], hangtime: ['#48c880', '#dce4dc', 0.3], sevh: ['#b8924a', '#e2d8cc', 0.06],
};

export const NCH = 8;
let loader: GLTFLoader | null = null;
const cache = new Map<string, Promise<GLTF>>();
// (step 5) realistic models carry baked PBR textures: models/<name>_tex/{col,nrm,orm,glow}.webp (1024 px on the mobile preset)
export interface PbrTex { col: THREE.Texture; nrm: THREE.Texture; orm: THREE.Texture; glow: THREE.Texture }
const TEX_SUFFIX = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('quality') === 'mobile') ? '_1k' : '';
const texLoader = new THREE.TextureLoader();
function loadTex(name: string): Promise<PbrTex> {
  const one = (k: string, srgb: boolean) => texLoader.loadAsync(`./models/${name}_tex/${k}${TEX_SUFFIX}.webp`).then((t) => {
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t;
  });
  return Promise.all([one('col', true), one('nrm', false), one('orm', false), one('glow', false)]).then(([col, nrm, orm, glow]) => ({ col, nrm, orm, glow }));
}
export function loadModel(name: string): Promise<GLTF> {
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  let p = cache.get(name);
  if (!p) {
    const pbr = Object.values(MODELS).some((d) => d.file === name && d.pbr);
    // phone LOD: models/<name>_lod.glb (tools/art/real/lod.mjs, about 30% of the triangles) on the mobile preset
    const l = loader;
    p = (TEX_SUFFIX ? l.loadAsync(`./models/${name}_lod.glb`).catch(() => l.loadAsync(`./models/${name}.glb`)) : l.loadAsync(`./models/${name}.glb`)).then(async (g) => { g.userData.file = name; if (pbr) g.userData.tex = await loadTex(name); return g; });
    cache.set(name, p);
  }
  return p;
}

// shared vertex code: glow channel, pattern, channel visibility (a hidden channel collapses), shader motion
const VERT_HEAD = /* glsl */`
attribute vec2 aGlow; attribute vec2 aPat;
uniform float uVis[${NCH}]; uniform float uTime; uniform float uWave; uniform float uBillow; uniform float uMelt;
uniform vec4 uFaceM; uniform vec4 uFaceR; uniform vec3 uFaceA; uniform vec2 uFaceV; uniform vec4 uEye; uniform float uLidRest;
varying float vCh; varying float vGs; varying float vPat; varying float vPv; varying vec3 vObjP; varying vec3 vObjN;
` + /* glsl */`
// (eyes) where the eyes point, as tangents right and up of straight ahead: the look the game sets (uEye.xy) plus the small
// darts a living eye makes between fixations (a new one every 0.7 s or so from the clock; half of them go back to the look)
vec2 junoGaze() {
  float tb = uTime * 1.35 + uFaceR.z * 3.7, cyc = floor(tb), ph = fract(tb);
  vec3 h0 = fract(sin(vec3(cyc - 1.0) * vec3(12.9898, 78.233, 37.719) + uFaceR.z) * 43758.5453);
  vec3 h1 = fract(sin(vec3(cyc) * vec3(12.9898, 78.233, 37.719) + uFaceR.z) * 43758.5453);
  vec2 a = step(0.5, h0.z) * (h0.xy - 0.5) * vec2(0.34, 0.14), b = step(0.5, h1.z) * (h1.xy - 0.5) * vec2(0.34, 0.14);
  return uEye.xy + mix(a, b, smoothstep(0.0, 0.07, ph));
}
`;
const VERT_BODY = /* glsl */`
  vCh = floor(aGlow.x * 16.0); vGs = aGlow.y; vPat = floor(aPat.x * 32.0); vPv = aPat.y;
  vObjP = position; vObjN = normal;
  if (uVis[int(vCh + 0.5)] < 0.5) transformed = vec3(0.0);
  // (face rig) the head's skin moves in its bind pose, before the bones: lids close over the eyeballs (a blink every few
  // seconds from the clock, each face on its own beat), brows lift or knit, the jaw swings on its hinge with the voice.
  // uFaceM = eye mid xyz + half the eye distance; uFaceR = eyeball radius, mode (1 whole face, 2 jaw only), seed, on
  if (uFaceR.w > 0.5 && aPat.y > 0.5) {
    // the head's scale: between what the eye distance says and what the eyeball size says (an alien head with close-set eyes is bigger than its eye distance)
    float R = uFaceR.x, U = 0.5 * (uFaceM.w / 0.0308 + R / 0.0113);
    vec3 q = transformed - uFaceM.xyz;
    float sx = abs(q.x) - uFaceM.w, dy = q.y, dz = q.z;
    float ball = step(1.04 * R, length(vec3(sx, dy, dz))); // the eyeball itself stays
    if (uFaceR.y < 1.5) {
      float tb = uTime * 0.29 + uFaceR.z, cyc = floor(tb), ph = fract(tb);
      float hb = fract(sin(cyc * 12.9898 + uFaceR.z * 78.233) * 43758.5453);
      float d = (ph - (0.08 + 0.55 * hb)) / 0.29;
      float bl = smoothstep(0.0, 0.055, d) * (1.0 - smoothstep(0.075, 0.2, d));
      if (hb > 0.72) { float d2 = d - 0.32; bl = max(bl, smoothstep(0.0, 0.055, d2) * (1.0 - smoothstep(0.075, 0.2, d2))); }
      bl = max(bl, max(uFaceA.y, uLidRest));
      // (eyes) the upper lid rides the eye: it comes down with a downward look
      bl = max(bl, clamp(-junoGaze().y * 1.1, 0.0, 0.45));
      float front = step(-0.3 * R, dz) * ball;
      float wx = 1.0 - smoothstep(1.2 * R, 1.8 * R, abs(sx));
      float wU = smoothstep(1.75 * R, 0.95 * R, dy) * step(-0.2 * R, dy) * wx * front;
      float wL = smoothstep(-1.5 * R, -0.7 * R, dy) * (1.0 - step(-0.2 * R, dy)) * wx * front;
      if (wU + wL > 0.0) {
        float ny = dy - bl * wU * (dy + 0.4 * R) * 0.95 + bl * wL * 0.3 * R;
        float rr = 1.1 * R, zs = sqrt(max(0.0, rr * rr - sx * sx - ny * ny));
        transformed.y += ny - dy; transformed.z = mix(transformed.z, max(transformed.z, uFaceM.z + zs), bl * wU);
      }
      float wB = smoothstep(1.35 * R, 1.9 * R, dy) * (1.0 - smoothstep(2.9 * R, 4.0 * R, dy)) * (1.0 - smoothstep(uFaceM.w + 2.2 * R, uFaceM.w + 3.4 * R, abs(q.x))) * step(-0.3 * R, dz);
      float inner = 1.0 - smoothstep(0.3 * uFaceM.w, 1.3 * uFaceM.w, abs(q.x));
      float br = uFaceA.z;
      transformed.y += R * wB * (br > 0.0 ? 0.85 * br : 0.95 * br * (0.25 + inner));
      transformed.x -= sign(q.x) * R * 0.3 * max(0.0, -br) * wB * inner;
    }
    float my = -0.065 * U, cy = -0.112 * U;
    float xj = 1.0 - smoothstep(0.05 * U, 0.075 * U, abs(q.x));
    float wJ = smoothstep(my + 0.002 * U, my - 0.009 * U, dy) * smoothstep(cy - 0.05 * U, cy - 0.012 * U, dy) * smoothstep(-0.075 * U, -0.03 * U, dz) * xj;
    float ja = uFaceA.x * 0.3 * wJ;
    vec2 jr = vec2(dy + 0.040 * U, dz + 0.085 * U);
    transformed.y += (jr.x * cos(ja) - jr.y * sin(ja)) - jr.x; transformed.z += (jr.x * sin(ja) + jr.y * cos(ja)) - jr.y;
    float wUp = smoothstep(my + 0.02 * U, my + 0.004 * U, dy) * step(my, dy) * smoothstep(-0.02 * U, 0.0, dz) * (1.0 - smoothstep(0.02 * U, 0.04 * U, abs(q.x)));
    transformed.y += (uFaceA.x * 0.003 + uFaceV.y * 0.0035) * U * wUp;
    // (mouth shapes) uFaceV.x: the corners spread (+) or the lips round and push forward (-); uFaceV.y: the lips part over
    // the teeth with no jaw (the upper lip lifts above, the lower lip drops here)
    float wM = (1.0 - smoothstep(0.012 * U, 0.03 * U, abs(dy - my))) * smoothstep(-0.03 * U, -0.005 * U, dz) * (1.0 - smoothstep(0.03 * U, 0.05 * U, abs(q.x)));
    float cor = smoothstep(0.006 * U, 0.026 * U, abs(q.x));
    transformed.x += sign(q.x) * uFaceV.x * (uFaceV.x > 0.0 ? 0.0045 : 0.007) * U * wM * cor;
    transformed.z += max(0.0, -uFaceV.x) * 0.005 * U * wM * (1.0 - 0.5 * cor);
    float wLo = smoothstep(my - 0.02 * U, my - 0.004 * U, dy) * step(dy, my) * smoothstep(-0.02 * U, 0.0, dz) * (1.0 - smoothstep(0.02 * U, 0.04 * U, abs(q.x)));
    transformed.y -= uFaceV.y * 0.003 * U * wLo;
  }
  // 6 leglets: a travelling wave along the body (pv = position along it)
  if (vPat == 6.0) { transformed.z += sin(uTime * 9.0 - vPv * 40.0) * 0.035 * uWave; transformed.y += max(0.0, cos(uTime * 9.0 - vPv * 40.0)) * 0.02 * uWave; }
  // 5 tendrils: sway more the further down they hang (pv)
  if (vPat == 5.0) { float k = vPv * vPv; transformed.x += sin(uTime * 2.3 + position.z * 3.0 + position.x * 2.0) * 0.12 * k; transformed.z += cos(uTime * 1.7 + position.x * 4.0) * 0.1 * k - 0.15 * k * uWave; }
  // 8 the sail billows (pv = distance from its edges)
  if (vPat == 8.0) { transformed.z += uBillow * vPv * 0.12 + sin(uTime * 3.0 + position.y * 2.0) * 0.015 * vPv; }
  // goo melts and wobbles when it is slow
  if ((vPat == 2.0 && vPv < 0.5) || vPat == 9.0) { transformed += normal * (sin(uTime * 5.0 + position.y * 23.0 + position.x * 9.0) * 0.008 + 0.006) * uMelt; transformed.y -= uMelt * 0.02 * clamp(1.2 - position.y, 0.0, 1.0); }
`;
const FRAG_HEAD = /* glsl */`
uniform vec3 uGlowCol[${NCH}]; uniform float uGlowK[${NCH}];
uniform vec3 uRimCol; uniform float uRimK; uniform float uPS; uniform vec3 uInner; uniform float uFace; uniform float uFlash; uniform vec3 uFlashCol; uniform float uSpeed; uniform float uTime; uniform float uSpec; uniform float uRun; uniform float uSil;
varying float vCh; varying float vGs; varying float vPat; varying float vPv; varying vec3 vObjP; varying vec3 vObjN;
float jh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 jh2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
// distance to the nearest cell edge of a voronoi (crackle glaze)
float crack(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = jh2(i + g); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return d2 - d1;
}
// (step 4) voronoi: x = distance to the nearest cell edge, y = a hash of the nearest cell (for per-facet shading)
vec2 vor(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; vec2 c1 = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = jh2(i + g); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; c1 = i + g; } else if (d < d2) d2 = d; }
  return vec2(d2 - d1, jh(c1));
}
// triplanar 2D coordinates from the bind-pose position
vec2 tri(vec3 p, vec3 n) { vec3 a = abs(n); return a.x > a.y && a.x > a.z ? p.zy : a.y > a.z ? p.xz : p.xy; }
`;
const FRAG_ALBEDO = /* glsl */`
  float patLine = 0.0; float glossy = 0.0; float veinMask = 0.0;
  float vPatR = floor(vPat + 0.5); // ids are interpolated: round them, or some pixels miss their pattern (white glitter)
  if (vPatR == 1.0) { // brick: running bond, mortar lines lighter, each brick a little different
    vec2 q = tri(vObjP, vObjN) * vec2(4.2, 8.4); q.x += mod(floor(q.y), 2.0) * 0.5; vec2 b = fract(q), id = floor(q);
    float mort = 1.0 - smoothstep(0.03, 0.08, min(min(b.x, 1.0 - b.x) * 0.5, min(b.y, 1.0 - b.y)));
    diffuseColor.rgb *= 0.86 + 0.28 * jh(id);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.47, 0.36), mort * 0.55 * vPv);
  }
  if (vPatR == 2.0) { // crackle glaze: fine dark lines on the glass parts; they glow at speed
    float c = crack(tri(vObjP, vObjN) * 9.0); patLine = (1.0 - smoothstep(0.02, 0.07, c)) * vPv;
    diffuseColor.rgb *= 1.0 - patLine * 0.35 * (1.0 - uSpeed);
    glossy = vPv * (0.25 + 0.75 * uSpeed);
  }
  if (vPatR == 3.0) { // jewel armour: bands; pv = band hue position
    diffuseColor.rgb *= 0.9 + 0.2 * smoothstep(0.3, 0.7, fract(vObjP.y * 9.0)); glossy = 0.6;
  }
  if (vPatR == 4.0) { // velvet: soft fine bumps
    diffuseColor.rgb *= 0.88 + 0.12 * jh(floor(tri(vObjP, vObjN) * 60.0));
  }
  if (vPatR == 9.0) { // goo: wet, with slow bubbles rising inside it (the light part is in FRAG_LIGHT)
    vec3 q = vObjP * 11.0; q.y -= uTime * (0.6 + 2.5 * uSpeed); vec3 ci = floor(q); vec3 cf = fract(q) - 0.5;
    float bb = jh(ci.xy + ci.z * 7.31); float bub = bb > 0.82 ? 1.0 - smoothstep(0.1, 0.16, length(cf + vec3(jh2(ci.zx) - 0.5, 0.0) * 0.3)) : 0.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.78, 0.45), bub * 0.6); glossy = 1.0;
  }
  if (vPatR == 11.0) { glossy = 0.15; }
  if (vPatR == 12.0) { glossy = 1.0; }
  if (vPatR == 13.0) { glossy = 0.7; diffuseColor.rgb *= 0.92 + 0.08 * smoothstep(0.45, 0.55, fract(vObjP.y * 12.0)); }
  if (vPatR == 14.0) { glossy = 1.0; }
  if (vPatR == 15.0) { diffuseColor.rgb *= 0.8 + 0.35 * jh(vec2(floor(atan(vObjP.x, vObjP.z) * 18.0), floor(vObjP.y * 30.0))); }
  if (vPatR == 10.0) { diffuseColor.rgb *= 0.95 + 0.05 * sin(vObjP.y * 120.0); }
  // ---- (step 4) detail patterns: dark surfaces with ink-cut detail; the part's glow channel lights only the lines
  if (vPatR == 16.0) { // cracked stone: chiselled facets, dark cracks, glowing seams down the widest cracks
    vec2 q = tri(vObjP, vObjN) * 2.6 / uPS; vec2 a = vor(q), b = vor(q * 3.1 + 7.3);
    diffuseColor.rgb *= 0.72 + 0.42 * a.y;
    float ink = 1.0 - smoothstep(0.02, 0.07, a.x), fine = 1.0 - smoothstep(0.01, 0.035, b.x);
    diffuseColor.rgb *= 1.0 - ink * 0.8 - fine * 0.35; patLine = ink; glossy = uSpec;
    veinMask = (1.0 - smoothstep(0.0, 0.04, a.x)) * step(0.55, jh(floor(q * 0.7))) * vPv;
  }
  if (vPatR == 17.0) { // chitin: overlapping plates down the body, a bright ridge on each lip, a dark groove under it
    float b = fract(vObjP.y * 9.0 / uPS + 0.15 * sin(atan(vObjP.x, vObjP.z) * 3.0));
    float ridge = smoothstep(0.8, 0.95, b) * (1.0 - smoothstep(0.95, 1.0, b)), groove = 1.0 - smoothstep(0.0, 0.1, b);
    diffuseColor.rgb *= 0.86 + 0.5 * ridge - 0.6 * groove;
    diffuseColor.rgb *= 0.93 + 0.07 * jh(floor(tri(vObjP, vObjN) * vec2(140.0, 9.0)));
    glossy = 0.9; patLine = groove; veinMask = groove * vPv;
  }
  if (vPatR == 18.0) { // fine scales in offset rows, dark edges
    vec2 q = tri(vObjP, vObjN) * vec2(30.0, 42.0) / uPS; q.x += mod(floor(q.y), 2.0) * 0.5; vec2 f = fract(q) - vec2(0.5, 0.3);
    float d = length(f * vec2(1.0, 1.3)); float edge = smoothstep(0.36, 0.52, d);
    diffuseColor.rgb *= (0.82 + 0.3 * (1.0 - d)) * (1.0 - edge * 0.55); glossy = 0.45; veinMask = edge * vPv * 0.5;
  }
  if (vPatR == 19.0) { // dark skin with branching energy veins
    vec2 q = tri(vObjP, vObjN) * 5.0 / uPS; vec2 a = vor(q), b = vor(q * 2.7 + 3.3);
    float l1 = 1.0 - smoothstep(0.0, 0.05, a.x), l2 = 1.0 - smoothstep(0.0, 0.03, b.x);
    float vv = max(l1 * step(0.35, jh(floor(q * 0.6))), l2 * 0.6 * step(0.55, a.y));
    diffuseColor.rgb *= 0.9 - vv * 0.4; veinMask = vv * vPv; glossy = 0.25;
  }
  if (vPatR == 20.0) { // engraved bands: rules and rows of angular glyphs (cylindrical, about the part's own axis)
    vec2 g = vec2(atan(vObjP.x, vObjP.z) * 7.0, vObjP.y * 18.0) / uPS; vec2 cid = floor(g), cf = fract(g);
    float row = mod(cid.y, 4.0); float glyph = 0.0;
    if (row == 1.0 || row == 2.0) {
      vec2 sc = vec2(cf.x, (cf.y + row - 1.0) * 0.5) * 3.0; vec2 si = floor(sc), sf = fract(sc);
      float vs = step(0.5, jh(cid * vec2(1.0, 0.0) + si * 0.37 + 1.3)) * (1.0 - smoothstep(0.1, 0.2, abs(sf.x - 0.5)));
      float hs = step(0.62, jh(cid * vec2(1.7, 0.0) + si.yx * 0.53 + 4.1)) * (1.0 - smoothstep(0.1, 0.2, abs(sf.y - 0.5)));
      glyph = max(vs, hs) * step(0.12, cf.x) * step(cf.x, 0.88);
    }
    float rule = row == 0.0 ? 1.0 - smoothstep(0.04, 0.1, abs(cf.y - 0.5)) : 0.0;
    diffuseColor.rgb *= 1.0 - glyph * 0.6 - rule * 0.45; veinMask = glyph * vPv; glossy = 0.65; patLine = glyph;
  }
  if (vPatR == 21.0) { // leather: dark, matte, fine grain, stitched seams
    diffuseColor.rgb *= 0.9 + 0.1 * jh(floor(tri(vObjP, vObjN) * 90.0));
    float st = step(0.5, fract(vObjP.y * 60.0)) * (1.0 - smoothstep(0.004, 0.008, abs(fract(atan(vObjP.x, vObjP.z) * 1.2) - 0.5) * 0.1));
    diffuseColor.rgb *= 1.0 - st * 0.25; glossy = 0.2;
  }
`;
const FRAG_EMIT = /* glsl */`
  int ich = int(floor(vCh + 0.5));
  float runK = 1.0;
  // 7 beads: runway lights that run along the body in sequence (uRun = where the pulse is, < 0 = steady)
  if (vPatR == 7.0 && uRun >= 0.0) { float dd = (vPv - uRun) * 7.0; runK = 0.35 + 2.2 * exp(-dd * dd); }
  // (step 4) detail patterns glow only along their lines (seams, veins, glyphs), brighter than a whole-part glow
  if (ich > 0) totalEmissiveRadiance += uGlowCol[ich] * uGlowK[ich] * vGs * runK * (vPatR >= 16.0 ? veinMask * 1.7 : 1.0);
  if (vPatR == 2.0) totalEmissiveRadiance += uInner * patLine * uSpeed * uSpeed * 1.6;
  totalEmissiveRadiance += uFlashCol * uFlash;
`;
const FRAG_LIGHT = /* glsl */`
  {
    vec3 nv = normalize(normal); vec3 vv = normalize(vViewPosition);
    float rimF = 1.0 - max(dot(nv, vv), 0.0);
    // a hard-edged back/rim light (cel band), stronger on the side away from the key light: the figure pops off a dark ground
    float backSide = 0.55 + 0.45 * clamp(-dot(nv, normalize(vec3(-0.45, 0.75, 0.5))) + 0.3, 0.0, 1.0);
    // (step 4) the rim band is narrower and fades with the lit side, so a flat armour facet seen edge-on gets a rim
    // stroke instead of turning into a white slab
    outgoingLight += uRimCol * smoothstep(0.8, 0.86, rimF) * uRimK * backSide * 1.0;
    // a stylised highlight from a fixed key light (upper left, view space): a hard-edged blob
    vec3 Lk = normalize(vec3(-0.45, 0.75, 0.5)); vec3 hv = normalize(Lk + vv);
    float sp = smoothstep(0.88 - glossy * 0.04, 0.94 - glossy * 0.04, dot(nv, hv)) * max(glossy, uSpec * 0.2);
    // (step 4) the highlight takes the surface colour and stays faint: on a flat armour facet it is all-or-nothing, so a
    // white highlight turned whole plates into white slabs
    outgoingLight += (diffuseColor.rgb * 2.2 + vec3(0.035)) * sp;
    // goo reads translucent: lit from inside at the middle of each shape, deep at the edges
    if (floor(vPat + 0.5) == 9.0) { float inner = pow(max(dot(nv, vv), 0.0), 1.6); outgoingLight = outgoingLight * (0.55 + 0.35 * inner) + uInner * inner * inner * (0.015 + 0.16 * uSpeed); }
    // (step 4) faces read at game distance: skin gets a soft fill from the camera side, so a face never sinks into the shadow band
    if (floor(vPat + 0.5) == 11.0) outgoingLight += diffuseColor.rgb * uFace * 0.55 * pow(max(dot(nv, vv), 0.0), 1.4);
    outgoingLight = mix(outgoingLight, vec3(0.015, 0.012, 0.02), uSil);
  }
`;

function common(u: Record<string, THREE.IUniform>) {
  return { uVis: { value: new Array(NCH).fill(1) }, uTime: u.uTime, uWave: u.uWave, uBillow: u.uBillow, uMelt: u.uMelt, uFaceM: u.uFaceM, uFaceR: u.uFaceR, uFaceA: u.uFaceA, uFaceV: u.uFaceV, uEye: u.uEye, uLidRest: u.uLidRest };
}

export interface SkinOpts { outline: string; outlineW: number; rim?: string; rimK?: number; mark?: boolean; xray?: string; channels: Record<string, number>; colors?: Record<number, string>; spec?: number; ps?: number; inner?: string; /** (step 6) PBR base colour multiplier */ albedo?: number }

let grad: THREE.DataTexture | null = null;
function ramp() {
  if (grad) return grad;
  // 3 bands with a soft shoulder: shadow, mid, lit
  // (step 3, manhwa style) a hard 3-tone cel ramp: deep cool shadow, a cool mid, a warm-white light; no soft shoulder
  // (step 4) the shadow band leans green-black instead of blue
  const d = new Uint8Array([38, 56, 48, 255, 38, 56, 48, 255, 138, 158, 148, 255, 255, 252, 244, 255, 255, 252, 244, 255]);
  grad = new THREE.DataTexture(d, 5, 1, THREE.RGBAFormat); grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  return grad;
}

export class SkinModel {
  pbr = false;
  mesh: THREE.SkinnedMesh; outline: THREE.SkinnedMesh; xray: THREE.SkinnedMesh | null = null; aura: THREE.SkinnedMesh;
  auraK = { value: 0 }; auraC = { value: new THREE.Color('#39ff88') };
  u: Record<string, THREE.IUniform>;
  channels: Record<string, number>;
  bones = new Map<string, THREE.Bone>();
  rest = new Map<string, THREE.Quaternion>();
  /** (step 5b) view-only cloth: coat-skirt panel chains swung each frame (null when the model has none) */
  skirt: Skirt | null = null;
  constructor(gltf: GLTF, joints: Record<JointName, THREE.Object3D>, lift: THREE.Object3D, o: SkinOpts) {
    this.channels = o.channels;
    const scene = gltf.scene.clone(true);
    let src: THREE.SkinnedMesh | null = null;
    scene.traverse((c) => { if ((c as THREE.SkinnedMesh).isSkinnedMesh) src = c as THREE.SkinnedMesh; });
    if (!src) throw new Error('no skinned mesh');
    const sm = src as THREE.SkinnedMesh;
    // three's clone keeps the skeleton of the original: rebuild it from the cloned bones
    const byName = new Map<string, THREE.Bone>();
    scene.traverse((c) => { if ((c as THREE.Bone).isBone) byName.set(c.name, c as THREE.Bone); });
    const bones = sm.skeleton.bones.map((b) => byName.get(b.name)!);
    const skel = new THREE.Skeleton(bones, sm.skeleton.boneInverses.map((m) => m.clone()));
    // joints to rest, then hang the model under the lift group and move each joint bone onto its joint object
    for (const j of JOINTS) joints[j].rotation.set(0, 0, 0);
    lift.add(scene); lift.updateWorldMatrix(true, true);
    for (const b of bones) this.bones.set(b.name, b);
    for (const j of JOINTS) { const b = byName.get(j); if (b) joints[j].attach(b); }
    for (const b of bones) this.rest.set(b.name, b.quaternion.clone());
    const geo = sm.geometry;
    geo.setAttribute('aGlow', geo.getAttribute('_glow')); geo.setAttribute('aPat', geo.getAttribute('_pat'));
    const u: Record<string, THREE.IUniform> = this.u = {
      uTime: { value: 0 }, uWave: { value: 0 }, uBillow: { value: 0 }, uMelt: { value: 0 }, uSpeed: { value: 0 }, uSpec: { value: o.spec ?? 0 },
      uGlowCol: { value: Array.from({ length: NCH }, (_, i) => new THREE.Color(o.colors?.[i] ?? '#ffffff')) },
      uGlowK: { value: new Array(NCH).fill(1) },
      uRimCol: { value: new THREE.Color(o.rim ?? '#ffffff') }, uRimK: { value: o.rimK ?? 0.25 }, uPS: { value: o.ps ?? 1 }, uInner: { value: new THREE.Color(o.inner ?? '#39ff88') }, uFace: { value: 1 },
      uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color('#ffffff') }, uRun: { value: -1 }, uSil: { value: 0 },
      // (quality reset, LOOK.md: green is only the thread light) every glow channel is dimmed to a quiet ember, except the Spindle's own
      uCalmK: { value: CALM ? new THREE.Vector4(...[1, 2, 3, 4].map((c) => ((o.channels.spindle ?? o.channels.thread) === c ? 1 : 0.18))) : new THREE.Vector4(1, 1, 1, 1) },
      uFaceM: { value: new THREE.Vector4() }, uFaceR: { value: new THREE.Vector4() }, uFaceA: { value: new THREE.Vector3() }, uFaceV: { value: new THREE.Vector2() }, uLidRest: { value: 0 },
      uEye: { value: new THREE.Vector4(0, 0, 1, 0.3) }, uIris: { value: new THREE.Color('#58c890') }, uWhite: { value: new THREE.Color('#e0e0dc') }, uEyeM: { value: new THREE.Vector4(0, 0, 0, 0) }, // (w defaults to 1: Sevh's eyes took the glow test on channel 4 and were never painted)
    };
    // (face rig) the eyes of this model (tools/art/face_marks.py): lids, brows and jaw are placed from them
    const fm = FACES[String(gltf.userData.file ?? '')];
    if (fm) { (u.uFaceM.value as THREE.Vector4).set(fm[0], fm[1], fm[2], fm[3]); (u.uFaceR.value as THREE.Vector4).set(fm[4], fm[5], (faceSeed = (faceSeed * 1.618 + 0.37) % 7.0), 1); this.hasFace = fm[5]; this.jawGain = JAW_GAIN[String(gltf.userData.file ?? '')] ?? 1; u.uLidRest.value = LID_REST[String(gltf.userData.file ?? '')] ?? 0;
      const ey = EYES[String(gltf.userData.file ?? '')]; if (ey) { (u.uIris.value as THREE.Color).set(ey[0]); (u.uWhite.value as THREE.Color).set(ey[1]); (u.uEye.value as THREE.Vector4).w = ey[2]; }
      const ec = o.channels.eye; if (ec >= 1 && ec <= 4 && !GEO_EYES.has(String(gltf.userData.file ?? ''))) (u.uEyeM.value as THREE.Vector4).setComponent(ec - 1, 1); }
    // (painterly look) rim colour by side, a lacquer-red cast on foes, glowing slit eyes on the forms and on foes
    { const file = String(gltf.userData.file ?? ''), hero = !!o.mark || HERO_FILES.has(file), foe = !!o.xray;
      u.uFoe = { value: PAINT && foe ? 1 : 0 }; u.uSlit = { value: PAINT && file !== 'human' && (hero || foe) ? 1 : 0 };
      if (PAINT) { (u.uRimCol.value as THREE.Color).set(foe ? '#8dff3a' : hero ? '#ff2d6a' : '#a9c4cf'); if (foe) (u.uIris.value as THREE.Color).set('#ff3a2a'); } }
    const vis = common(u); this.u.uVis = vis.uVis;
    const tex = gltf.userData.tex as PbrTex | undefined;
    this.pbr = !!tex;
    const mat = tex ? pbrMat(tex, u) : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp() });
    if (tex && o.albedo !== undefined) (mat as THREE.MeshStandardMaterial).color.setScalar(o.albedo);
    if (!tex) mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
        .replace('#include <emissivemap_fragment>', FRAG_ALBEDO + '#include <emissivemap_fragment>\n' + FRAG_EMIT)
        .replace('#include <opaque_fragment>', FRAG_LIGHT + '#include <opaque_fragment>');
    };
    if (!tex) mat.customProgramCacheKey = () => 'junoskin';
    if (o.mark) markStencil(mat);
    this.mesh = new THREE.SkinnedMesh(geo, mat); this.mesh.name = sm.name;
    this.mesh.bind(skel, sm.bindMatrix);
    this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    // (step 5b) skirt panels hang on extra bones (skirt<k>a/b/c) that are not game joints: they swing here, once per
    // drawn frame, just before the body is drawn (the clock is uTime, which the game and the reveal already advance)
    this.skirt = Skirt.from(this.bones, this.rest, joints, lift);
    if (this.skirt) { const k = this.skirt, m = this.mesh; m.onBeforeRender = () => k.step(this.u.uTime.value as number, m.skeleton); }
    // the shadow follows the same vertex code (a hidden shield casts no shadow)
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    dm.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, vis); sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY); };
    dm.customProgramCacheKey = () => 'junoskindepth';
    this.mesh.customDepthMaterial = dm;
    sm.parent!.add(this.mesh); sm.removeFromParent();
    // ink line: an inverted hull pushed out along smoothed normals, about the same width on screen at any range;
    // (step 3) tapered like a brush stroke: thin on the side facing the key light, heavy on the shadow side
    const og = outlineGeometry(geo);
    const om = new THREE.MeshBasicMaterial({ color: o.outline, side: THREE.BackSide });
    const ow = { value: PAINT && tex ? o.outlineW * 0.5 : o.outlineW };
    om.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, vis, { uOW: ow });
      sh.vertexShader = VERT_HEAD + 'uniform float uOW;\nattribute vec3 sNormal;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY)
        .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n vec3 sn = (skinMatrix * vec4(sNormal, 0.0)).xyz;')
        .replace('#include <project_vertex>', '{ vec4 mv0 = modelViewMatrix * vec4(transformed, 1.0); float kk = clamp(-mv0.z / 7.0, 0.8, 3.0); vec3 vn = normalize(normalMatrix * sn); float shd = clamp(0.5 - 0.5 * dot(vn, normalize(vec3(-0.45, 0.75, 0.5))), 0.0, 1.0); transformed += normalize(sn) * uOW * kk * mix(0.45, 1.55, shd); }\n#include <project_vertex>');
    };
    om.customProgramCacheKey = () => 'junoink';
    if (o.mark) markStencil(om);
    this.outline = new THREE.SkinnedMesh(og, om); this.outline.bind(skel, sm.bindMatrix); this.outline.frustumCulled = false;
    this.mesh.parent!.add(this.outline);
    // (step 5) realistic models have no ink line
    // (painterly look) they get a thin dark line on the silhouette back
    if (tex) this.outline.visible = PAINT;
    if (tex && PAINT) om.color.set('#040605');
    // (step 3 style) an energy aura: a wider additive hull, bright at the silhouette and flickering upward like heat;
    // hidden (no draw) unless aura() turns it on: transformations, supers, full Spark
    const am = new THREE.ShaderMaterial({
      uniforms: { ...vis, uTime: u.uTime, uAK: this.auraK, uAC: this.auraC, uAW: { value: o.outlineW * 9 } },
      vertexShader: VERT_HEAD + `uniform float uAW; uniform float uAK; attribute vec3 sNormal; varying float vF; varying float vY;
        #include <common>
        #include <skinning_pars_vertex>
        void main() {
          vec3 transformed = position;
          ${VERT_BODY}
          #include <skinbase_vertex>
          vec3 objectNormal = normal;
          #include <skinnormal_vertex>
          vec3 sn = (skinMatrix * vec4(sNormal, 0.0)).xyz; if (dot(sn, sn) < 1e-12) sn = vec3(0.0, 1.0, 0.0);
          #include <skinning_vertex>
          float fl = 0.7 + 0.3 * sin(uTime * 13.0 + position.y * 18.0 + position.x * 7.0);
          transformed += normalize(sn) * uAW * fl * (0.6 + 0.6 * uAK);
          vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
          vec3 vn = normalize(normalMatrix * sn);
          vF = clamp(1.0 - abs(dot(vn, normalize(-mv.xyz))), 0.0, 1.0); vY = position.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uAC; uniform float uAK; uniform float uTime; varying float vF; varying float vY;
        void main() { float a = pow(max(vF, 0.0), 2.2) * uAK * (0.75 + 0.25 * sin(uTime * 9.0 - vY * 10.0)); gl_FragColor = vec4(uAC * a * 2.4, a); }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.aura = new THREE.SkinnedMesh(og, am); this.aura.bind(skel, sm.bindMatrix); this.aura.frustumCulled = false; this.aura.visible = false; this.aura.renderOrder = 4;
    this.mesh.parent!.add(this.aura);
    if (o.xray && !CALM) {
      const xm = xrayMat(o.xray, vis);
      this.xray = new THREE.SkinnedMesh(geo, xm); this.xray.bind(skel, sm.bindMatrix); this.xray.frustumCulled = false; this.xray.renderOrder = 20;
      this.mesh.parent!.add(this.xray);
    }
  }
  ch(tag: string): number { return this.channels[tag.replace(/[LR]$/, '')] ?? -1; }
  glow(tag: string, k: number, color?: string) { const c = this.ch(tag); if (c < 0) return; this.u.uGlowK.value[c] = k; if (color) (this.u.uGlowCol.value[c] as THREE.Color).set(color); }
  vis(tag: string, on: boolean) { const c = this.ch(tag); if (c >= 0) this.u.uVis.value[c] = on ? 1 : 0; }
  /** energy aura strength 0..~2 (0 hides it: no draw) and colour */
  setAura(k: number, color?: string) { this.auraK.value = k; this.aura.visible = k > 0.01; if (color) this.auraC.value.set(color); }
  /** (face rig) 0 none, 1 whole face, 2 jaw only (masked) */
  hasFace = 0;
  /** jaw 0..1 (open), brow -1..1 (knit .. raised), lids 0..1 (held shut on top of the automatic blink) */
  /** wide -1..1 (lips rounded .. corners spread), lip 0..1 (lips parted over the teeth, no jaw) */
  /** (eyes) where the eyes point past where the head points: right and up, radians (about 0.6 is as far as an eye turns); pupil 0.6 (bright light) .. 1.5 (dark, fear) */
  setGaze(x: number, y: number, pupil = 1) { const e = this.u.uEye.value as THREE.Vector4; e.x = Math.tan(Math.max(-0.6, Math.min(0.6, x))); e.y = Math.tan(Math.max(-0.45, Math.min(0.45, y))); e.z = pupil; }
  setFace(jaw: number, brow = 0, lids = 0, wide = 0, lip = 0) { (this.u.uFaceA.value as THREE.Vector3).set(jaw * this.jawGain, lids, brow); (this.u.uFaceV.value as THREE.Vector2).set(wide, lip); }
  jawGain = 1;
  /** a lacquered statue has no living face */
  faceOff() { (this.u.uFaceR.value as THREE.Vector4).w = 0; this.hasFace = 0; }
  flash(k: number, color = '#ffffff') { this.u.uFlash.value = k; (this.u.uFlashCol.value as THREE.Color).set(color); }
  /** an extra bone (fan, tail chain, antennae) posed on top of its rest rotation (radians, XYZ) */
  pose(name: string, x: number, y: number, z: number) {
    const b = this.bones.get(name); if (!b) return;
    b.quaternion.copy(this.rest.get(name)!).multiply(tq.setFromEuler(te.set(x, y, z, 'XYZ')));
  }
}
const tq = new THREE.Quaternion(), te = new THREE.Euler();

/** (step 5b) secondary motion for long coats (AIRMAIL, the Varnisher). Each skirt panel is a chain of three view-only
 * bones from the GLB (skirt<k>a on the hips, b half way down, c at the hem). The rig's 18 joints are never touched.
 * Per frame, b and c are point masses (Verlet): inertia from the body's own motion, a spring back to where the panel
 * hangs at rest (carried partly by the nearer thigh, so the cloth over a leg goes with it), a little gravity, fixed
 * lengths, and the legs as capsules the hem may not enter (the radius is the panel's own distance from each leg at bind
 * pose, so it never starts inside). Then the a and b bones are turned to point along the solved chain. */
class Skirt {
  private ch: { a: THREE.Bone; b: THREE.Bone; c: THREE.Bone; l: THREE.Vector3[]; p: THREE.Vector3[]; q: THREE.Vector3[]; L: number[]; r: number[][]; w: number[] }[] = [];
  private hips: THREE.Object3D; private legs: THREE.Object3D[][]; private rel: THREE.Quaternion[];
  private rest: Map<string, THREE.Quaternion>;
  private lastT = -1; private stale = true; private live = false; private lastHip = new THREE.Vector3();
  static from(bones: Map<string, THREE.Bone>, rest: Map<string, THREE.Quaternion>, joints: Record<JointName, THREE.Object3D>, lift: THREE.Object3D): Skirt | null {
    const names = [...bones.keys()].filter((n) => /^skirt\d+a$/.test(n));
    if (!names.length) return null;
    return new Skirt(names.map((n) => n.slice(0, -1)), bones, rest, joints, lift);
  }
  private constructor(keys: string[], bones: Map<string, THREE.Bone>, rest: Map<string, THREE.Quaternion>, joints: Record<JointName, THREE.Object3D>, lift: THREE.Object3D) {
    this.rest = rest;
    lift.updateWorldMatrix(true, true);
    this.hips = joints.hips;
    this.legs = [[joints.thighL, joints.shinL, joints.footL], [joints.thighR, joints.shinR, joints.footR]];
    const hq = this.hips.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.rel = this.legs.map((l) => hq.clone().multiply(l[0].getWorldQuaternion(new THREE.Quaternion())));
    const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const legP = this.legs.map((l) => l.map(wp));
    for (const k of keys) {
      const a = bones.get(k + 'a'), b = bones.get(k + 'b'), c = bones.get(k + 'c');
      if (!a || !b || !c) continue;
      const P = [wp(a), wp(b), wp(c)];
      const l = P.map((x) => this.hips.worldToLocal(x.clone()));
      // capsule radius per point (b, c) per leg segment (thigh, shin): a little inside its bind distance, capped
      const r = [1, 2].map((i) => legP.flatMap((lp) => [segDist(P[i], lp[0], lp[1]), segDist(P[i], lp[1], lp[2])].map((d) => Math.min(d * 0.9, 0.3))));
      // the nearer thigh carries the panel (inverse-square share, at most ~0.6 of the motion)
      const d = legP.map((lp) => segDist(P[1], lp[0], lp[1])), d0 = P[0].distanceTo(P[2]) * 0.8;
      const iw = d.map((x) => 1 / (x * x)), tot = iw[0] + iw[1] + 1 / (d0 * d0);
      this.ch.push({ a, b, c, l, p: P.map((x) => x.clone()), q: P.map((x) => x.clone()), L: [P[0].distanceTo(P[1]), P[1].distanceTo(P[2])], r, w: iw.map((x) => 0.6 * x / tot) });
    }
  }
  step(t: number, skel: THREE.Skeleton) {
    if (!this.ch.length) return;
    let dt = this.lastT < 0 ? 0 : t - this.lastT; this.lastT = t;
    this.hips.getWorldPosition(sv0);
    const jump = this.live && sv0.distanceTo(this.lastHip) > 1.5; this.lastHip.copy(sv0);
    if (!this.live || jump || dt > 0.25) { this.reset(); this.live = true; this.stale = false; skel.update(); return; }
    if (dt <= 0) { this.stale = true; return; }   // paused or the same frame drawn again: the panels keep their pose
    if (this.stale) { for (const c of this.ch) for (let i = 0; i < 3; i++) { [c.a, c.b, c.c][i].getWorldPosition(c.p[i]); c.q[i].copy(c.p[i]); } this.stale = false; }
    dt = Math.min(dt, 1 / 30);
    // each thigh's swing relative to the hips, about the hip joint
    const hq = this.hips.getWorldQuaternion(sq0);
    const lq = this.legs.map((l, i) => l[0].getWorldQuaternion(new THREE.Quaternion()).multiply(sq1.copy(hq).multiply(this.rel[i]).invert()));
    const lp = this.legs.map((l) => l.map((o) => o.getWorldPosition(new THREE.Vector3())));
    const damp = Math.pow(0.9, dt * 60), K = [0, 260, 110], g = 3.5 * dt * dt;
    for (const c of this.ch) {
      c.p[0].copy(c.l[0]); this.hips.localToWorld(c.p[0]); c.q[0].copy(c.p[0]);
      // the model may be scaled after bind (growth, reveal): lengths and radii follow the current scale
      const ks = sv1.copy(c.l[1]).sub(c.l[0]).applyMatrix3(sm3.setFromMatrix4(this.hips.matrixWorld)).length() / c.L[0];
      for (let i = 1; i < 3; i++) {
        const T = sv1.copy(c.l[i]); this.hips.localToWorld(T);
        sv3.set(0, 0, 0);
        for (let s = 0; s < 2; s++) { sv2.copy(T).sub(lp[s][0]).applyQuaternion(lq[s]).add(lp[s][0]).sub(T); sv3.addScaledVector(sv2, c.w[s]); }
        T.add(sv3);
        // cloth hangs: the target leans toward straight down from the point above (most visible when the body tilts)
        sv2.set(0, -c.L[i - 1] * ks, 0).add(c.p[i - 1]); T.lerp(sv2, 0.3);
        const p = c.p[i], q = c.q[i];
        sv2.copy(p).sub(q).multiplyScalar(damp); q.copy(p);
        p.add(sv2).addScaledVector(T.sub(p), Math.min(0.5, K[i] * dt * dt)); p.y -= g;
      }
      for (let it = 0; it < 2; it++) {
        for (let i = 1; i < 3; i++) {
          const p = c.p[i];
          // fixed length from the point above
          sv2.copy(p).sub(c.p[i - 1]); const len = sv2.length() || 1; p.copy(c.p[i - 1]).addScaledVector(sv2, c.L[i - 1] * ks / len);
          // keep out of the legs (thigh and shin capsules)
          for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) pushOut(p, lp[s][k], lp[s][k + 1], c.r[i - 1][s * 2 + k] * ks);
        }
      }
      this.aim(c.a, c.b, c.p[0], c.p[1]); this.aim(c.b, c.c, c.p[1], c.p[2]);
    }
    skel.update();
  }
  /** turn bone (from its rest pose) so that its child's head goes from 'from' toward 'to' */
  private aim(bone: THREE.Bone, child: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3) {
    bone.quaternion.copy(this.rest.get(bone.name)!); bone.updateMatrixWorld(true);
    child.getWorldPosition(sv1).sub(from).normalize(); sv2.copy(to).sub(from).normalize();
    sq0.setFromUnitVectors(sv1, sv2);
    bone.getWorldQuaternion(sq1); sq1.premultiply(sq0);
    bone.parent!.getWorldQuaternion(sq2).invert();
    bone.quaternion.copy(sq2.multiply(sq1)); bone.updateMatrixWorld(true);
  }
  private reset() {
    for (const c of this.ch) {
      for (const b of [c.a, c.b]) b.quaternion.copy(this.rest.get(b.name)!);
      c.a.updateMatrixWorld(true);
      for (let i = 0; i < 3; i++) { [c.a, c.b, c.c][i].getWorldPosition(c.p[i]); c.q[i].copy(c.p[i]); }
    }
  }
}
const sv0 = new THREE.Vector3(), sv1 = new THREE.Vector3(), sv2 = new THREE.Vector3(), sv3 = new THREE.Vector3();
const sq0 = new THREE.Quaternion(), sq1 = new THREE.Quaternion(), sq2 = new THREE.Quaternion();
const sc0 = new THREE.Vector3(), sc1 = new THREE.Vector3(); const sm3 = new THREE.Matrix3();
function segDist(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  sc0.copy(b).sub(a); const t = Math.max(0, Math.min(1, sc1.copy(p).sub(a).dot(sc0) / (sc0.lengthSq() || 1)));
  return sc1.copy(a).addScaledVector(sc0, t).distanceTo(p);
}
function pushOut(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  sc0.copy(b).sub(a); const t = Math.max(0, Math.min(1, sc1.copy(p).sub(a).dot(sc0) / (sc0.lengthSq() || 1)));
  sc1.copy(a).addScaledVector(sc0, t); sc0.copy(p).sub(sc1); const d = sc0.length();
  if (d < r && d > 1e-6) p.copy(sc1).addScaledVector(sc0, r / d);
}

/** smoothed normals for the ink hull (split edges would open gaps in the line) */
const ogCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function outlineGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = ogCache.get(g); if (c) return c;
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const acc = new Map<string, THREE.Vector3>(); const keys: string[] = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
    const k = `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`; keys.push(k);
    const a = acc.get(k); if (a) a.add(n); else acc.set(k, n.clone());
  }
  const sn = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const a = acc.get(keys[i])!.clone().normalize(); sn[i * 3] = a.x; sn[i * 3 + 1] = a.y; sn[i * 3 + 2] = a.z; }
  const og = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'skinIndex', 'skinWeight', 'aGlow', 'aPat']) og.setAttribute(name, g.getAttribute(name));
  og.setAttribute('sNormal', new THREE.BufferAttribute(sn, 3));
  og.setIndex(g.getIndex());
  ogCache.set(g, og);
  return og;
}
export function markStencil(m: THREE.Material) { m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp; }
/** a foe behind the player's body shows through it: a bright flat fill with a hatch, only where the player covers it */
function xrayMat(color: string, vis: object) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, depthFunc: THREE.GreaterDepth, toneMapped: false });
  m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.EqualStencilFunc; m.stencilFail = THREE.KeepStencilOp; m.stencilZFail = THREE.KeepStencilOp; m.stencilZPass = THREE.KeepStencilOp;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, vis);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float hatch = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 7.0));\n outgoingLight *= 0.75 + 0.45 * hatch;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'junoxray';
  return m;
}

/** (step 5) the realistic material: three's physically based shading with the baked maps (base colour + cut-out alpha,
 * tangent normal, AO/roughness/metal), the glow map (RGBA = glow channels 1..4, coloured and driven by the game), a soft
 * back/rim light so a dark figure separates from a dark ground, the hit flash and the silhouette switch. No toon ramp. */
function pbrMat(t: PbrTex, u: Record<string, THREE.IUniform>) {
  const m = new THREE.MeshStandardMaterial({ map: t.col, normalMap: t.nrm, aoMap: t.orm, aoMapIntensity: 1.0, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, alphaTest: 0.5, envMapIntensity: 1.0 });
  m.normalScale.set(1, 1);
  const gu = { uGlowMap: { value: t.glow }, uCalmK: u.uCalmK };
  m.userData.glow = t.glow; // (so the warm-up finds it: it is not one of the material's own maps)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, gu);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
    sh.fragmentShader = `#define EYE_DBG ${EYE_DBG ? 'true' : 'false'}
uniform sampler2D uGlowMap; uniform vec3 uGlowCol[${NCH}]; uniform float uGlowK[${NCH}];
uniform vec3 uRimCol; uniform float uRimK; uniform float uFlash; uniform vec3 uFlashCol; uniform float uSil; uniform float uFace; uniform vec4 uCalmK;
uniform vec4 uFaceM; uniform vec4 uFaceR; uniform vec4 uEye; uniform vec3 uIris; uniform vec3 uWhite; uniform float uTime; uniform vec4 uEyeM;
uniform float uFoe; uniform float uSlit;
varying float vCh; varying float vGs; varying float vPat; varying float vPv; varying vec3 vObjP; varying vec3 vObjN;
` + VERT_HEAD.slice(VERT_HEAD.indexOf('// (eyes)')) + sh.fragmentShader
      // (eyes) the eyeballs were one glowing disc each: blank, so every face read dead whatever the lids did. The ball is
      // painted here instead, from where the fragment sits on it in the bind pose: a white that darkens under the lids, an
      // iris with fibres and a dark rim, a pupil, and the lamp's reflection riding the cornea. The disc follows the gaze.
      .replace('#include <map_fragment>', `#include <map_fragment>
  float eyeK = 0.0, eyeIris = 0.0, eyeSpot = 0.0; vec3 eyeDbg = vec3(-1.0);
  if (uFaceR.w > 0.5 && uFaceR.y < 1.5 && vPv > 0.5) {
    vec3 es = vObjP - uFaceM.xyz; es.x = es.x - sign(es.x) * uFaceM.w;
    float er = length(es) / uFaceR.x;
    es.z += 0.2 * uFaceR.x; // (the eye meshes are the front of a ball: the centre measured from them sits a fifth of a radius ahead of the ball's)
    // which fragments are eyeball: the texels that glow on the model's eye channel (uEyeM picks it; exact, the lids and the
    // skin round the eye are never painted), or, for a model whose eyes do not glow, the ball's own sphere
    float em = dot(uEyeM, vec4(1.0)) > 0.5 ? step(0.25, dot(texture2D(uGlowMap, vMapUv), uEyeM)) * step(er, 1.5) : step(er, 0.99); // (from 1.08: the lid skin round her eyes sits between 1.0 and 1.1 radii and was painted white)
    if (EYE_DBG && er < 3.0) eyeDbg = vec3(em, step(-0.25 * uFaceR.x, es.z), 0.0);
    if (em > 0.5 && es.z > -0.25 * uFaceR.x) {
      vec3 en = es / max(1e-5, length(es));
      vec3 eg = normalize(vec3(junoGaze(), 1.0));
      float ea = acos(clamp(dot(en, eg), -1.0, 1.0));
      float pup = 0.21 * uEye.z, iri = 0.6;
      float fib = 0.5 + 0.5 * sin(atan(en.y - eg.y, en.x - eg.x) * 23.0 + sin(ea * 40.0) * 1.5);
      vec3 ic = uIris * (0.55 + 0.5 * fib) * mix(1.25, 0.6, smoothstep(pup, iri, ea));
      ic = mix(ic, uIris * 0.12, smoothstep(iri - 0.07, iri, ea));          // the dark ring round the iris
      vec3 wc = uWhite * (0.5 + 0.5 * smoothstep(1.35, 0.5, ea)) * (0.72 + 0.28 * smoothstep(-0.9, 0.2, en.y)); // shaded by the lids
      vec3 ec = mix(ic, wc, smoothstep(iri - 0.015, iri + 0.03, ea));
      ec = mix(vec3(0.012), ec, smoothstep(pup - 0.02, pup + 0.025, ea));
      eyeK = 1.0; eyeIris = (1.0 - smoothstep(iri - 0.05, iri, ea)) * smoothstep(pup, pup + 0.04, ea);
      eyeSpot = smoothstep(0.9935, 0.9975, dot(en, normalize(eg + vec3(0.2, 0.3, 0.0)))) + 0.4 * smoothstep(0.9975, 0.9992, dot(en, normalize(eg + vec3(-0.17, -0.2, 0.0))));
      if (EYE_DBG) eyeDbg.z = 1.0;
      if (${PAINT ? 'true' : 'false'}) {
        // (painterly look) eyes as hard shapes: a glowing slit with its outer corner raised (forms, foes), or for people a
        // flat iris disc with a hard edge, one sharp highlight and an ink line under the upper lid
        vec2 dd = en.xy - eg.xy; float side = sign(vObjP.x - uFaceM.x);
        if (uSlit > 0.5) {
          float hh = 0.22 * (1.0 - pow(clamp(abs(dd.x) / 0.7, 0.0, 1.0), 2.0)); float yy = dd.y - 0.3 * side * dd.x;
          float slit = step(abs(yy), hh);
          ec = mix(vec3(0.008, 0.01, 0.009), uIris * 0.5, slit); eyeIris = slit * 2.2; eyeSpot = 0.0;
        } else {
          ec = mix(uIris * 0.45, uWhite * 0.78, step(0.52, ea)); ec = mix(vec3(0.01), ec, step(0.19 * uEye.z, ea));
          ec = mix(ec, vec3(0.006), step(0.4, en.y));
          eyeIris = 0.0; eyeSpot = step(0.9965, dot(en, normalize(eg + vec3(0.2, 0.3, 0.0))));
        }
      }
      diffuseColor.rgb = ec; diffuseColor.a = 1.0; // (an eyeball that was never baked has alpha 0: the cut-out test threw it away and left a hole into the head)
    }
  }
  if (${PAINT ? 'true' : 'false'}) {
    // (painterly look) brows as hard angled planes of ink over the brow, rising outward from the nose; foes take a lacquer-red cast
    if (uFaceR.w > 0.5 && uFaceR.y < 1.5 && vPv > 0.5 && eyeK < 0.5 && uSlit < 0.5) {
      vec3 bq = vObjP - uFaceM.xyz; float R = uFaceR.x, bx = abs(bq.x) - uFaceM.w;
      float t = clamp((bx + 1.4 * R) / (3.3 * R), 0.0, 1.0);
      float yc = R * (1.7 + 0.6 * t), th = R * (0.5 - 0.32 * t);
      float onB = step(abs(bq.y - yc), th) * step(-1.4 * R, bx) * step(bx, 1.9 * R) * step(-0.6 * R, bq.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.013, 0.012), onB);
    }
    if (uFoe > 0.5 && eyeK < 0.5) { float fl = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(diffuseColor.rgb, fl * vec3(2.1, 0.32, 0.38), 0.6); }
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.24, eyeK);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  metalnessFactor *= 1.0 - eyeK;`)
      // (GPU look: Sevh's eyes stayed black holes under the paint. Her eyeballs were never baked: no colour, no alpha, and a
      // normal map texel of zero, which is a normal pointing into the head.) An eye takes the ball's own
      // normal, and keeps a floor of its own colour so it is never a hole in a dark shot.
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize(mix(normal, nonPerturbedNormal, eyeK));`)
      // The painted eyeball takes no baked occlusion: it is the wettest, most lit thing in a face. (Tried for Sevh's dark eyes
      // on the GPU: it did not change them, so their cause is elsewhere; this stays because an eye should not be shadowed by its socket's bake.)
      .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace('* aoMapIntensity + 1.0;', '* aoMapIntensity + 1.0;\n\tambientOcclusion = mix(ambientOcclusion, 1.0, eyeK);'))
      // (step 6) a roughness floor: under the brighter step-6 light, near-mirror spots (lacquer, hair, glass) made pinpoint
      // highlights far above the bloom threshold, so they bloomed into white stars. Still glossy, just broader and dimmer.
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = max(roughnessFactor, 0.3);
  // (quality reset 2) skin on the head: a face is not one matte surface. Warm, mid-bright texels there (not hair, not
  // eyes) get skin's sheen: a little oilier down the nose and forehead, drier on the cheeks, broken up a little
  float skinK = 0.0;
  if (${CALM ? 'true' : 'false'} && vPv > 0.5 && eyeK < 0.5) {
    vec3 c = diffuseColor.rgb; float lum = dot(c, vec3(0.299, 0.587, 0.114));
    skinK = smoothstep(0.03, 0.08, lum) * smoothstep(1.02, 1.12, c.r / max(c.g, 1e-3)) * step(c.b, c.g * 1.05);
    float zone = smoothstep(0.35, 0.0, abs(vObjP.x) / max(uFaceR.x * 6.0, 1e-3));
    float br = 0.5 + 0.5 * sin(vObjP.x * 310.0 + sin(vObjP.y * 270.0) * 2.0) * sin(vObjP.y * 290.0 + vObjP.z * 230.0);
    roughnessFactor = mix(roughnessFactor, 0.5 - 0.1 * zone + 0.08 * br, skinK);
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { vec4 gm = texture2D(uGlowMap, vMapUv) * (1.0 - eyeK);
    totalEmissiveRadiance += uIris * eyeIris * uEye.w + vec3(0.9, 0.95, 1.0) * eyeSpot * (0.35 + 0.65 * uFace) + diffuseColor.rgb * 0.07 * eyeK;
    totalEmissiveRadiance += (gm.r * uGlowCol[1] * uGlowK[1] * uCalmK.x + gm.g * uGlowCol[2] * uGlowK[2] * uCalmK.y + gm.b * uGlowCol[3] * uGlowK[3] * uCalmK.z + gm.a * uGlowCol[4] * uGlowK[4] * uCalmK.w) * 1.5;
    // (review of the 1-3 clip) a hit used to turn the whole body into a flat white shape that the bloom spread over the frame,
    // once per hit: the flash is now a light on the body's edges (strong at grazing angles), the middle keeps its surface
    float flR = 1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
    totalEmissiveRadiance += uFlashCol * uFlash * (0.16 + 0.84 * flR * flR); }`)
      .replace('#include <opaque_fragment>', `{
    vec3 nv = normalize(normal); vec3 vv = normalize(vViewPosition);
    float f = 1.0 - max(dot(nv, vv), 0.0);
    // a soft back light from behind the figure: strongest where the surface turns away from the key
    float away = 0.45 + 0.55 * clamp(-dot(nv, normalize(vec3(-0.45, 0.75, 0.5))) + 0.35, 0.0, 1.0);
    // (step 5b) the rim stays nearly white: a green rim tinted whole bodies (green belongs to glows, eyes and the device)
    vec3 rimC = mix(vec3(dot(uRimCol, vec3(0.299, 0.587, 0.114))), uRimCol, 0.3);
    outgoingLight += rimC * pow(f, 3.2) * uRimK * away * ${PAINT ? '0.0' : CALM ? '0.12' : '1.1'}; // (quality reset) a faint sky edge, not a drawn line
    // (painterly look) a thin bright rim line, strongest on the side away from the key, in the side's colour (no grey mix)
    if (${PAINT ? 'true' : 'false'}) outgoingLight += uRimCol * smoothstep(0.72, 0.8, f) * (0.3 + 0.7 * away) * 1.4;
    // (step 5b) a soft fill from the camera side so dark materials keep their mid-tones; stronger on the head (vPv = 1
    // there, set at export), so a face reads in play without a light rig per shot
    float facing = max(dot(nv, vv), 0.0);
    outgoingLight += diffuseColor.rgb * uFace * (0.08 + 0.22 * vPv * (1.0 - 0.6 * skinK)) * facing * facing;
    // (quality reset 2) light that went into skin comes out warm and red near the silhouette (ears, nose wings, jaw edge):
    // the cue that tells skin from painted plastic
    outgoingLight += diffuseColor.rgb * vec3(0.55, 0.16, 0.08) * skinK * pow(f, 2.0) * (0.25 + uFace * 0.35);
    outgoingLight = mix(outgoingLight, vec3(0.012, 0.012, 0.016), uSil);
    if (EYE_DBG && eyeDbg.x >= 0.0) outgoingLight = eyeDbg;
  }
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'junopbr';
  return m;
}
