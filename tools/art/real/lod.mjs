// Phone LODs: a reduced copy of each packed model (public/models/NAME.glb -> public/models/NAME_lod.glb). Skinning,
// UVs, tangents and the glow/pattern attributes are kept; only triangles go (meshoptimizer's simplifier, which keeps UV
// seams). The runtime picks the _lod file on quality=mobile (src/view/skin.ts). Re-runnable on any model at any time.
//   node tools/art/real/lod.mjs [name ...]      (no names: every NAME.glb in public/models)
//   LOD_RATIO=0.3 (target share of triangles), LOD_ERROR=0.012 (max error, relative to the model's size), LOD_DRY=1 (count only)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { weld, simplify, prune, reorder, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'public', 'models');
const ratio = +(process.env.LOD_RATIO || 0.3), error = +(process.env.LOD_ERROR || 0.012);
let names = process.argv.slice(2);
if (!names.length) names = readdirSync(dir).filter((f) => f.endsWith('.glb') && !f.endsWith('_lod.glb')).map((f) => f.slice(0, -4));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);
for (const n of names) {
  const inp = join(dir, n + '.glb'), out = join(dir, n + '_lod.glb');
  const doc = await io.read(inp);
  const t0 = tris(doc);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error, lockBorder: false }), prune(),
    reorder({ encoder: MeshoptEncoder, level: 'high' }), quantize({ pattern: /^(COLOR_\d|JOINTS_\d|WEIGHTS_\d)$/, quantizeColor: 8, quantizeWeight: 8 }));
  const t1 = tris(doc);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  if (!process.env.LOD_DRY) await io.write(out, doc);
  console.log(`[lod] ${n}: ${t0} -> ${t1} tris (${(100 * t1 / t0).toFixed(0)}%), ${(statSync(inp).size / 1024).toFixed(0)} KB -> ${(statSync(out).size / 1024).toFixed(0)} KB`);
}
