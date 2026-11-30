// (step 3, neutral grade since step 6) The look's post chain, for a darker, high-contrast manhwa style:
// HDR render -> bloom on what glows (emissives, auras, energy) -> a grade (deep blacks, cool desaturated shadows,
// a slight warm lift in the highlights, vignette) -> ACES tone mapping and sRGB in the output pass.
// Quality: 'mobile' blooms at half resolution with fewer mips and no MSAA; 'low' skips bloom.
import * as THREE from 'three';
import { CALM, PAINT } from '../ui/look.ts';
import { PaintPass } from './paint.ts';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.18 }, uSat: { value: 0.95 }, uFlash: { value: 0 }, uInvert: { value: 0 }, uPunch: { value: 0 }, uPunchC: { value: new THREE.Vector2(0.5, 0.5) }, uAsp: { value: 1.78 }, uCalm: { value: CALM && !PAINT ? 1 : 0 }, uTime: { value: 0 }, uPaint: { value: PAINT ? 1 : 0 }, uInk: { value: 0 }, uInkPar: { value: 0 }, uSpeed: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uVig; uniform float uSat; uniform float uFlash; uniform float uInvert; uniform float uPunch; uniform vec2 uPunchC; uniform float uAsp; uniform float uCalm; uniform float uTime; uniform float uPaint; uniform float uInk; uniform float uInkPar; uniform float uSpeed; varying vec2 vUv;
    float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb; if (!(c.r == c.r && c.g == c.g && c.b == c.b)) c = vec3(0.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // (step 6) a neutral grade: the step-5 look was far too dark and green over everything. No green
      // tint in the shadows and no black crush any more; only a gentle saturation trim in deep shadow (glows keep their
      // colour) and a lift so dark materials keep their mid-tones. Green lives in the glows, the device and the UI.
      float sh = 1.0 - smoothstep(0.0, 0.35, l);
      c = mix(vec3(l), c, mix(1.0, uSat, sh));
      c += vec3(0.006) * sh;
      // (quality reset, LOOK.md) a film grade for the storm: shadows a little cooler and lower in saturation, highlights a
      // little warm (the sodium lamps), an overall saturation trim so nothing reads as candy, and a fine grain so flat
      // shaded areas break up like film rather than banding. Applied before the filmic tone curve (scene-linear).
      if (uCalm > 0.5) {
        float lo = 1.0 - smoothstep(0.0, 0.25, l), hi = smoothstep(0.35, 1.6, l);
        c = mix(vec3(l), c, 0.82 - 0.12 * lo);
        c *= mix(vec3(1.0), vec3(0.93, 0.99, 1.06), lo) * mix(vec3(1.0), vec3(1.05, 1.0, 0.92), hi);
        float g = fract(sin(dot(vUv * 1024.0 + fract(uTime * 7.13) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c += c * g * 0.06 + g * 0.0025;
      }
      // (look test, ?look=paint) a painterly grade: a little more colour, the deep shade green-black. The ink treatment
      // (two tones, screentone dots, splatter, radial lines, the frame flipping black and white) plays only on impact
      // frames (uInk), and thin radial speed lines at the frame's edge on lunges (uSpeed)
      if (uPaint > 0.5) {
        c = max(mix(vec3(l), c, 1.16), vec3(0.0));
        float lo = 1.0 - smoothstep(0.0, 0.18, l);
        c *= mix(vec3(1.0), vec3(0.8, 1.05, 0.93), lo);
        vec2 q = vUv - uPunchC; q.x *= uAsp; float r = length(q); float ang = atan(q.y, q.x);
        if (uSpeed > 0.0) {
          float cell = ang * 30.0 + floor(uTime * 20.0) * 0.37; float id = floor(cell);
          float on = step(0.6, h21(vec2(id, 3.0))) * (1.0 - smoothstep(0.0, 0.18 + 0.2 * h21(vec2(id, 7.0)), abs(fract(cell) - 0.5)));
          float sl = on * smoothstep(0.42 + 0.25 * h21(vec2(id, 9.0)), 0.95, length((vUv - 0.5) * vec2(uAsp, 1.0)));
          c = mix(c, vec3(0.004, 0.006, 0.005), sl * uSpeed);
        }
        if (uInk > 0.0) {
          float tl = l / (l + 0.55);
          vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / 6.0; vec2 gc = fract(g) - 0.5;
          float dotv = step(length(gc), sqrt(clamp((0.5 - tl) / 0.38, 0.0, 1.0)) * 0.6);
          vec3 ink = vec3(0.004, 0.004, 0.005), paper = vec3(1.35, 1.32, 1.22), blood = vec3(1.5, 0.04, 0.08);
          vec3 k = tl < 0.11 ? ink : tl < 0.5 ? mix(paper, ink, dotv) : paper;
          k = mix(k, blood, smoothstep(0.82, 0.9, tl) * (1.0 - uInkPar));
          float cell = ang * 44.0; float id = floor(cell);
          float st = step(0.55, h21(vec2(id, 1.0))) * step(abs(fract(cell) - 0.5), 0.12 + 0.2 * h21(vec2(id, 2.0))) * smoothstep(0.12 + 0.2 * h21(vec2(id, 4.0)), 0.6, r);
          k = mix(k, ink, st);
          float sp = vn(gl_FragCoord.xy / 9.0 + uInkPar * 17.0) * 0.6 + vn(gl_FragCoord.xy / 3.0) * 0.4;
          float edge = smoothstep(0.32, 0.75, length((vUv - 0.5) * vec2(uAsp, 1.0)));
          k = mix(k, ink, step(0.82 - 0.22 * edge, sp));
          k *= 0.9 + 0.1 * h21(gl_FragCoord.xy + floor(uTime * 12.0));
          if (uInkPar > 0.5) k = max(vec3(1.36) - k, vec3(0.0));
          c = mix(c, k, uInk);
        }
      }
      // vignette
      vec2 d = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      // impact frame: a hard 2-tone frame for 2-3 frames on the big hits and the transformation burst.
      // (step 5) white on black, not a negative: the bright burst and lit edges go white, everything else black
      // (the negative turned the burst into a dark disc on white)
      if (uInvert > 0.0) { float k = step(0.3, l); c = mix(c, mix(vec3(0.004, 0.006, 0.005), vec3(1.7, 1.75, 1.7), k), uInvert); }
      // the cinematic impact (impactStyle 'cine'): the exposure drops round the hit for a few frames, what glows keeps its
      // light, a warm bloom sits on the point of contact, the frame's edges fall away. No two-tone frame, no drawn lines
      if (uPunch > 0.0) {
        vec2 q = vUv - uPunchC; q.x *= uAsp; float r = length(q);
        vec3 k = c * mix(0.2, 1.0, smoothstep(0.2, 1.3, l));
        k *= 1.0 - 0.6 * smoothstep(0.12, 0.8, r);
        // (GPU look, Corr's fight: with the hit's own bloom the warm spot grew into a white sun over a black frame) small and dim
        k += vec3(1.0, 0.8, 0.55) * 0.2 * exp(-r * r * 70.0);
        c = mix(c, k, uPunch);
      }
      c += uFlash;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** (powers) before bloom: a NaN or infinite pixel becomes black and very bright HDR is capped, so one bad pixel cannot spread
 *  through the bloom mips into a whole black frame (the step-7 clips had 1-3 such frames, on launch and burst hits) */
const SANITIZE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); if (!(c.r == c.r && c.g == c.g && c.b == c.b) || max(c.r, max(c.g, c.b)) > 60000.0) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(min(c.rgb, vec3(64.0)), c.a); }',
};
/** (vfx) screen-space distortion before bloom: up to 4 expanding shockwave ripples (heat-haze bend of the image), a
 *  radial zoom blur for supers and a chromatic split on the heaviest impacts. Cheap: one pass, 6 taps at most. */
const DISTORT = {
  uniforms: { tDiffuse: { value: null }, uR: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uAsp: { value: 1.78 }, uZoom: { value: 0 }, uZoomC: { value: new THREE.Vector2(0.5, 0.5) }, uChroma: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec4 uR[4]; uniform float uAsp; uniform float uZoom; uniform vec2 uZoomC; uniform float uChroma; varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      for (int i = 0; i < 4; i++) {
        vec4 r = uR[i]; if (r.w <= 0.0) continue;           // xy centre, z radius, w strength
        vec2 d = uv - r.xy; d.x *= uAsp; float l = length(d);
        float band = 1.0 - smoothstep(0.0, 0.06, abs(l - r.z));
        uv -= (l > 1e-4 ? d / l : vec2(0.0)) * vec2(1.0 / uAsp, 1.0) * band * r.w * 0.035;
      }
      vec3 c;
      if (uZoom > 0.0) { vec2 dz = (uv - uZoomC) * uZoom * 0.06; c = (texture2D(tDiffuse, uv).rgb + texture2D(tDiffuse, uv - dz).rgb + texture2D(tDiffuse, uv - dz * 2.0).rgb) / 3.0; }
      else c = texture2D(tDiffuse, uv).rgb;
      if (uChroma > 0.0) { vec2 o = (uv - 0.5) * uChroma * 0.012; c.r = texture2D(tDiffuse, uv + o).r; c.b = texture2D(tDiffuse, uv - o).b; }
      gl_FragColor = vec4(c, 1.0);
    }`,
};
export class Post {
  distort: ShaderPass | null = null;
  private ripples: { x: number; y: number; t: number; life: number; r1: number; k: number }[] = [];
  private zoomT = 0; private zoomK = 0; private chromaT = 0;
  /** a shockwave ripple at screen point (0..1, 0..1; y up), growing to radius r1 (in screen heights) over life seconds */
  ripple(x: number, y: number, k = 1, r1 = 0.35, life = 0.45) { if (CALM) return; if (this.ripples.length >= 4) this.ripples.shift(); this.ripples.push({ x, y, t: 0, life, r1, k }); }
  /** a radial zoom blur towards a screen point for `secs` (supers, finishers) */
  zoom(secs: number, k = 1, x = 0.5, y = 0.5) { if (CALM) return; this.zoomT = Math.max(this.zoomT, secs); this.zoomK = k; this.distort?.uniforms.uZoomC.value.set(x, y); }
  chroma(secs: number) { if (CALM) return; this.chromaT = Math.max(this.chromaT, secs); }
  composer: EffectComposer | null = null;
  paint: PaintPass | null = null;
  private inkT = 0; private inkN = 0; private speedT = 0;
  /** (painterly look) where the camera focuses: the distance to the hero */
  focus(d: number) { if (this.paint) this.paint.focus = d; }
  /** (painterly look) an ink impact frame: `frames` frames of two tones and screentone, flipping black/white each frame */
  ink(frames: number, x = 0.5, y = 0.5) { if (!PAINT) return; this.inkT = Math.max(this.inkT, frames); this.inkN = 0; this.grade?.uniforms.uPunchC.value.set(x, y); }
  /** (painterly look) thin radial speed lines at the frame's edge */
  speed(secs: number) { if (PAINT) this.speedT = Math.max(this.speedT, secs); }
  bloom: UnrealBloomPass | null = null;
  grade: ShaderPass | null = null; fxaa: ShaderPass | null = null;
  private renderer: THREE.WebGLRenderer; private scene: THREE.Scene; private camera: THREE.Camera;
  private invertT = 0;
  /** how a finisher or a super lands: 'ink' = the two-tone frame with speed lines, 'cine' = an exposure drop round the hit,
   *  a zoom blur and a colour split (`?impact=cine`) */
  style: 'ink' | 'cine' = 'ink';
  private punchT = 0; private punchK = 0; private clock = 0; private lastPunch = -1;
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality: string) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    if (quality === 'low') return;
    const mobile = quality === 'mobile';
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // the stencil buffer must survive: the x-ray silhouette of a foe behind the hero uses it
    const ultra = quality === 'ultra';
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: ultra ? 4 : 0 });
    // (painterly look) depth of field and haze read the scene's depth
    if (PAINT) { const dt = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedInt248Type); dt.format = THREE.DepthStencilFormat; rt.depthTexture = dt; }
    // MSAA on the half-float target cost the A500 more than half its frame rate (step-3 capture: 24 fps); FXAA after the output instead
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    if (PAINT && camera instanceof THREE.PerspectiveCamera) { this.paint = new PaintPass(camera); this.composer.addPass(this.paint); }
    else this.composer.addPass(new ShaderPass(SANITIZE));
    if (!mobile || true) { this.distort = new ShaderPass(DISTORT); this.composer.addPass(this.distort); }
    // bloom is soft by nature: half resolution looks the same and costs a quarter (step-3 capture: 23 fps at full res)
    // (quality reset) restrained bloom: only real light sources (lamps, lightning, the thread) are bright enough to reach it
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / (ultra ? 1 : 2), size.y / (ultra ? 1 : 2)), PAINT ? 0.32 : CALM ? 0.22 : mobile ? 0.42 : 0.5, PAINT ? 0.5 : CALM ? 0.65 : 0.45, PAINT ? 1.5 : CALM ? 1.6 : 1.0);
    if (mobile) (this.bloom as any).nMips = 3;
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GRADE); this.composer.addPass(this.grade); if (CALM) this.grade.uniforms.uVig.value = PAINT ? 0.4 : 0.32;
    this.composer.addPass(new OutputPass());
    if (!ultra) { this.fxaa = new ShaderPass(FXAAShader); this.composer.addPass(this.fxaa); this.setSize(size.x / renderer.getPixelRatio(), size.y / renderer.getPixelRatio()); }
  }
  setSize(w: number, h: number) { this.composer?.setSize(w, h); this.paint?.setSize(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio()); const pr = this.renderer.getPixelRatio(); this.fxaa?.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr)); }
  /** frames of the hard negative impact frame (2-3 is the anime beat) */
  impact(frames: number, x = 0.5, y = 0.5) {
    if (CALM) return;
    if (this.style === 'ink') { this.invertT = Math.max(this.invertT, frames); return; }
    // (q3a on the GPU: Cloudburst's rain of hits kept the exposure down for its whole second: a near-black frame) one punch,
    // then a rest of 0.45 s before the next can land
    if (this.lastPunch >= 0 && this.clock - this.lastPunch < 0.45) return; this.lastPunch = this.clock;
    this.punchT = Math.max(this.punchT, frames + 3); this.grade?.uniforms.uPunchC.value.set(x, y); this.zoom(0.3, 0.9, x, y); this.chroma(0.16);
  }
  render(dt: number) {
    this.clock += dt;
    if (!this.composer) { this.renderer.render(this.scene, this.camera); return; }
    if (this.grade) {
      this.grade.uniforms.uInvert.value = this.invertT > 0 ? 1 : 0;
      this.punchT = Math.max(0, this.punchT - dt * 60); this.punchK = this.punchT > 0 ? 1 : this.punchK * Math.exp(-dt * 9);
      this.grade.uniforms.uPunch.value = this.punchK < 0.01 ? 0 : this.punchK;
      const sz = this.renderer.getSize(new THREE.Vector2()); this.grade.uniforms.uAsp.value = sz.x / Math.max(1, sz.y); this.grade.uniforms.uTime.value = this.clock;
    }
    if (this.distort) {
      const u = this.distort.uniforms; const sz = this.renderer.getSize(new THREE.Vector2()); u.uAsp.value = sz.x / Math.max(1, sz.y);
      this.ripples = this.ripples.filter((r) => (r.t += dt) < r.life);
      for (let i = 0; i < 4; i++) { const r = this.ripples[i], v = u.uR.value[i] as THREE.Vector4; if (!r) { v.w = 0; continue; } const k = r.t / r.life; v.set(r.x, r.y, r.r1 * Math.sqrt(k), r.k * (1 - k)); }
      this.zoomT = Math.max(0, this.zoomT - dt); u.uZoom.value = this.zoomT > 0 ? this.zoomK * Math.min(1, this.zoomT * 3) : 0;
      this.chromaT = Math.max(0, this.chromaT - dt); u.uChroma.value = this.chromaT > 0 ? Math.min(1, this.chromaT * 6) : 0;
      this.distort.enabled = this.ripples.length > 0 || this.zoomT > 0 || this.chromaT > 0;
    }
    this.invertT = Math.max(0, this.invertT - dt * 60);
    if (this.grade && PAINT) {
      const g = this.grade.uniforms;
      g.uInk.value = this.inkT > 0 ? 1 : 0; g.uInkPar.value = this.inkN % 2; if (this.inkT > 0) { this.inkN++; this.inkT -= 1; }
      this.speedT = Math.max(0, this.speedT - dt); g.uSpeed.value = Math.min(1, this.speedT * 5) * 0.85;
    }
    this.composer.render(dt);
  }
}
