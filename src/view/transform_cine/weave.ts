// The weave: a mask on a skinned model's own material that sets the body part by part. Each fragment gets a "when" value d
// (0 = first, about 1 = last) from where it is on the posed body: its distance from the growth origins (joints), shaped by
// the form's material (stone sets in courses of blocks from the feet, chitin in plates, copper in bands, glass flows out
// smoothly from the heart, glue runs ahead in strands, sail cloth flutters as it sweeps). The new body shows where d < p
// (p = the weave's progress); Juno's own body uses the same mask inverted, so it unweaves where the new body sets. A band
// just behind the front glows with woven green thread. The mask is in world space after skinning, so it follows the pose.
import * as THREE from 'three';
import type { CharView } from '../character.ts';
import type { JointName } from '../../anim/rigs.ts';
import type { WeaveMode, Origin } from './specs.ts';

const MODE: Record<WeaveMode, number> = { plain: 0, stone: 1, glass: 2, chitin: 3, copper: 4, glue: 5, sail: 6 };
export const MAXO = 6;

export class Weave {
  u = {
    uWP: { value: 2 }, uWInv: { value: 0 }, uWMode: { value: 0 }, uWCell: { value: 0.2 }, uWH: { value: 1.8 }, uWN: { value: 0 },
    uWBase: { value: new THREE.Vector3() }, uWO: { value: Array.from({ length: MAXO }, () => new THREE.Vector4()) },
    uWEdge: { value: new THREE.Color('#39ff88') }, uWCore: { value: new THREE.Color('#d8ffe6') }, uWT: { value: 0 }, uWGlow: { value: 0 }, uWBand: { value: 0.045 },
  };
  origins: Origin[] = [];
  view: CharView | null = null;
  ok = false;
  /** patch the view's material once; configure() sets the form's mask (a view can be woven for different forms) */
  constructor(v: CharView) {
    this.view = v;
    const u = this.u;
    const sk = v.skin; if (!sk) return;
    const m = sk.mesh.material as THREE.MeshStandardMaterial;
    const prev = m.onBeforeCompile.bind(m);
    m.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vWW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_MASK)
        .replace('#include <opaque_fragment>', FRAG_EMIT + '#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'junopbr_weave';
    m.needsUpdate = true;
    this.ok = true;
  }
  configure(mode: WeaveMode, origins: Origin[], cell: number, edge: string, core: string, inverse: boolean) {
    this.origins = origins.slice(0, MAXO);
    const u = this.u; u.uWMode.value = MODE[mode]; u.uWCell.value = cell; u.uWInv.value = inverse ? 1 : 0; u.uWN.value = this.origins.length;
    u.uWEdge.value.set(edge); u.uWCore.value.set(core);
    return this;
  }
  /** per frame: progress, the body's height now and the origins at the joints' world positions */
  update(p: number, h: number, t: number, glow = 0) {
    const v = this.view!, u = this.u;
    u.uWP.value = p; u.uWH.value = h; u.uWT.value = t; u.uWGlow.value = glow;
    v.root.updateMatrixWorld(true);
    v.root.getWorldPosition(u.uWBase.value);
    const tmp = new THREE.Vector3();
    this.origins.forEach((o, i) => { v.joints[o.j as JointName].getWorldPosition(tmp); u.uWO.value[i].set(tmp.x, tmp.y, tmp.z, o.delay); });
  }
}

const FRAG_HEAD = /* glsl */`
varying vec3 vWW;
uniform float uWP; uniform float uWInv; uniform float uWMode; uniform float uWCell; uniform float uWH; uniform float uWN; uniform float uWT; uniform float uWGlow; uniform float uWBand;
uniform vec3 uWBase; uniform vec4 uWO[${MAXO}]; uniform vec3 uWEdge; uniform vec3 uWCore;
float wHash(vec3 c) { return fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float wNear(vec3 p) {
  float m = 9.0;
  for (int i = 0; i < ${MAXO}; i++) { if (float(i) >= uWN) break; m = min(m, length(p - uWO[i].xyz) / max(uWH, 0.3) * 1.05 + uWO[i].w); }
  return m;
}
float wWhen(vec3 p) {
  vec3 q = p - uWBase; float c = uWCell * max(uWH, 0.3) / 1.8;
  if (uWMode < 0.5) return wNear(p);
  if (uWMode < 1.5) {                                   // stone: courses of blocks from the feet up, each block sets whole
    float row = floor(q.y / c); vec3 cl = vec3(floor(q.x / (c * 1.5) + mod(row, 2.0) * 0.5), row, floor(q.z / (c * 1.5) + mod(row, 2.0) * 0.5));
    return (row + 0.5) * c / max(uWH, 0.3) * 0.92 + wHash(cl) * 0.07;
  }
  if (uWMode < 2.5) return wNear(p) + 0.035 * sin(q.y * 26.0 - uWT * 4.0) * sin(q.x * 19.0 + uWT * 3.0);   // glass: a smooth, rippling flow
  if (uWMode < 3.5) { vec3 cl = floor(q / c); return wNear(uWBase + (cl + 0.5) * c) + wHash(cl) * 0.09; } // chitin: whole plates snap on
  if (uWMode < 4.5) { float d = wNear(p); return floor(d / 0.055) * 0.055 + wHash(vec3(floor(d / 0.055))) * 0.02; } // copper: bands
  if (uWMode < 5.5) { float s = sin(dot(q, vec3(61.0, 17.0, 43.0)) / max(uWH, 0.3) * 1.8); return wNear(p) - 0.12 * smoothstep(0.6, 1.0, s); } // glue: strands run ahead
  return wNear(p) + 0.05 * sin(q.x * 7.0 + q.y * 3.0 + uWT * 7.0);   // sail: cloth flutters across the sweep
}
float wEdgeK = 0.0;
`;
const FRAG_MASK = /* glsl */`
  { float d = wWhen(vWW);
    if (uWInv < 0.5) { if (d > uWP) discard; wEdgeK = 1.0 - smoothstep(0.0, uWBand, uWP - d); }
    else { if (d < uWP) discard; wEdgeK = 1.0 - smoothstep(0.0, uWBand * 0.8, d - uWP); }
    if (uWP > 1.6 && uWInv < 0.5) wEdgeK = 0.0; }
`;
const FRAG_EMIT = /* glsl */`
  { // the woven band: green thread crossing over and under, hottest at the front
    vec3 q = vWW - uWBase; float k = 70.0 / max(uWH, 0.3) * 1.8;
    float warp = smoothstep(0.55, 1.0, abs(sin((q.x + q.z) * k))), weft = smoothstep(0.55, 1.0, abs(sin(q.y * k)));
    float wv = max(warp, weft) * 0.75 + 0.25;
    outgoingLight += uWEdge * wEdgeK * wv * 1.3 + uWCore * pow(wEdgeK, 4.0) * 1.1;
    outgoingLight += uWEdge * uWGlow * 0.18;
  }
`;
