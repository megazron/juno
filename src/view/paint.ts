// (look test, ?look=paint) the painterly look. Two parts:
// 1. Shader chunk patches for every standard material, applied once before anything compiles: direct light falls into
//    2-3 bands with soft edges, the shade side leans green and the lit side warm, broad dull specular is dropped so only
//    sharp glints stay, and texture maps are read softer with a brush-stroke break-up so photo detail reads as paint.
// 2. PaintPass, right after the scene render: depth of field (the hero sharp, the world soft) and a green haze by depth.
// The ink treatment (two tones, screentone, splatter) is not here: it lives in the grade and only plays on impact frames.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { PAINT } from '../ui/look.ts';

export const HAZE = new THREE.Color('#1f3a2a');

let patched = false;
export function patchChunks() {
  if (patched || !PAINT) return; patched = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  // the bands: shade (0), half (0.5), lit (1), each edge a little soft, like a flat brush
  const before = [C.lights_physical_pars_fragment, C.lights_fragment_end];
  C.lights_physical_pars_fragment = C.lights_physical_pars_fragment
    .replace(/float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/,
      `float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	float bandNL = 0.5 * smoothstep( 0.02, 0.12, dotNL ) + 0.5 * smoothstep( 0.36, 0.5, dotNL );
	vec3 irradiance = bandNL * directLight.color * mix( vec3( 0.82, 1.0, 0.9 ), vec3( 1.06, 1.0, 0.94 ), bandNL );`)
    // only a glint: the highlight keeps its full strength where it is strong and is gone where it is broad and dull
    .replace('reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
      'specularBRDF *= smoothstep( 0.55, 0.9, max( specularBRDF.r, max( specularBRDF.g, specularBRDF.b ) ) ) * 1.3;\n\treflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;');
  // the light that fills the shade is green, like the haze that hangs over everything
  C.lights_fragment_end = C.lights_fragment_end.replace(
    'RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
    'RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n\treflectedLight.indirectDiffuse *= vec3( 0.74, 1.06, 0.86 );');
  if (before[0].length === C.lights_physical_pars_fragment.length || before[1] === C.lights_fragment_end) console.warn('[paint] a light chunk patch did not apply');
  // painted texture: a softer read of the map (fine photo grain gone), its values pulled into a few steps, and strokes:
  // long soft dabs across the surface that shift value and hue a little, in texture space so they stay on the surface
  C.map_fragment = `
#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#if defined( STANDARD )
	{
		vec4 soft = texture2D( map, vMapUv, 2.5 );
		sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, soft.rgb, 0.7 );
		vec2 sp = vMapUv * vec2( 9.0, 9.0 );
		vec2 sr = vec2( sp.x * 0.8 + sp.y * 0.6, -sp.x * 0.6 + sp.y * 0.8 ) * vec2( 1.0, 4.5 );
		vec2 ci = floor( sr ), cf = fract( sr ); cf = cf * cf * ( 3.0 - 2.0 * cf );
		float h00 = fract( sin( dot( ci, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ), h10 = fract( sin( dot( ci + vec2( 1.0, 0.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
		float h01 = fract( sin( dot( ci + vec2( 0.0, 1.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 ), h11 = fract( sin( dot( ci + vec2( 1.0, 1.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
		float stroke = mix( mix( h00, h10, cf.x ), mix( h01, h11, cf.x ), cf.y );
		float lum = dot( sampledDiffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
		float q = ( floor( lum * 7.0 ) + smoothstep( 0.3, 0.7, fract( lum * 7.0 ) ) ) / 7.0;
		sampledDiffuseColor.rgb *= mix( 1.0, q / max( lum, 1e-4 ), 0.55 );
		sampledDiffuseColor.rgb *= 0.86 + 0.28 * stroke;
		sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, sampledDiffuseColor.rgb * vec3( 0.92, 1.06, 1.0 ), stroke );
	}
	#endif
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif
`;
}
patchChunks();

/** sanitises the HDR frame (NaN/huge pixels), then depth of field and the green haze. Reads the scene depth from the
 *  composer's read buffer, so it must come straight after the RenderPass. */
export class PaintPass extends Pass {
  quad: FullScreenQuad; mat: THREE.ShaderMaterial; camera: THREE.PerspectiveCamera;
  focus = 6;
  constructor(camera: THREE.PerspectiveCamera) {
    super();
    this.camera = camera;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 500 }, uFocus: { value: 6 }, uRes: { value: new THREE.Vector2(1280, 720) }, uHaze: { value: HAZE.clone() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform float uNear; uniform float uFar; uniform float uFocus; uniform vec2 uRes; uniform vec3 uHaze; varying vec2 vUv;
        float lin(vec2 uv) { float d = texture2D(tDepth, uv).x; float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        vec3 fetch(vec2 uv) { vec3 c = texture2D(tDiffuse, uv).rgb; if (!(c.r == c.r && c.g == c.g && c.b == c.b)) c = vec3(0.0); return min(c, vec3(64.0)); }
        // circle of confusion in pixels: in focus round the hero, soft far behind, a little soft very close to the lens
        float coc(float z) { return 7.0 * smoothstep(uFocus * 1.35, uFocus * 3.2, z) + 4.0 * smoothstep(uFocus * 0.55, uFocus * 0.25, z); }
        void main() {
          float z = lin(vUv); float r = coc(z);
          vec3 c = fetch(vUv);
          if (r > 0.6) {
            vec3 acc = c; float wsum = 1.0;
            for (int i = 1; i < 17; i++) {
              float fi = float(i); float a = fi * 2.39996; float rr = sqrt(fi / 16.0) * r;
              vec2 o = vec2(cos(a), sin(a)) * rr / uRes;
              float zs = lin(vUv + o); float rs = coc(zs);
              // a sharp thing in front does not smear over its blurred background
              float w = zs < z - 0.5 ? smoothstep(0.0, 1.0, rs / max(rr, 0.5)) : 1.0;
              acc += fetch(vUv + o) * w; wsum += w;
            }
            c = acc / wsum;
          }
          // green haze by distance, thicker low in the frame; the sky takes it half way
          float sky = step(uFar * 0.98, z);
          float h = (1.0 - exp(-max(0.0, z - 3.0) * 0.022)) * (0.75 + 0.25 * (1.0 - vUv.y));
          h = mix(h, 0.45, sky);
          c = mix(c, uHaze, clamp(h, 0.0, 0.85));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSize(w: number, h: number) { (this.mat.uniforms.uRes.value as THREE.Vector2).set(w, h); }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms;
    u.tDiffuse.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture;
    u.uNear.value = this.camera.near; u.uFar.value = this.camera.far; u.uFocus.value = Math.max(1.5, this.focus);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}
