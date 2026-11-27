// Builds every level in Node with a stub canvas (no WebGL) and prints build time, object count and triangle count.
// A quick check that no level throws or hangs: node --experimental-strip-types tools/env/levels_check.ts
export {};
const ctx2d = new Proxy({}, { get: (_t, k) => k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {} , set: () => true });
const el = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d, addEventListener() {}, removeEventListener() {}, setAttribute() {} });
(globalThis as any).document = { createElement: el, createElementNS: el };
(globalThis as any).location = { search: '' };
(globalThis as any).self = globalThis;
(globalThis as any).Request = class { constructor() {} };
(globalThis as any).fetch = () => new Promise(() => {});
const THREE = await import('three');
const { Ctx } = await import('../../src/view/env/common.ts');
const { Sim } = await import('../../src/sim/sim.ts');
for (const lv of ['kilnworks', 'ferry', 'lantern', 'saltflats']) {
  const mod = await import(`../../src/view/env/${lv}.ts`);
  const scene = new THREE.Scene(); const t0 = Date.now();
  const w = mod[lv](new Ctx(scene, new Sim(1), 'web'));
  w.update(0.016, { x: 0, y: 0, z: 0 });
  let meshes = 0, tris = 0; scene.traverse((o: any) => { if (o.isMesh || o.isPoints || o.isLineSegments) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.count ?? 1); } });
  console.log(lv, 'ms', Date.now() - t0, 'objects', meshes, 'tris', Math.round(tris));
}
