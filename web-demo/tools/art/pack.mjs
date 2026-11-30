// Compresses the raw Blender exports for the web: dedup, weld, then meshopt (EXT_meshopt_compression) with
// quantized normals, texcoords, colours and weights. Positions stay float: the shader's surface patterns read them.
//   node tools/art/pack.mjs IN.raw.glb OUT.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, prune, reorder, quantize } from '@gltf-transform/functions';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const [inp, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
await doc.transform(dedup(), weld(), prune(), reorder({ encoder: MeshoptEncoder, level: 'high' }), quantize({ pattern: /^(COLOR_\d|JOINTS_\d|WEIGHTS_\d)$/, quantizeColor: 8, quantizeWeight: 8 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(out, doc);
console.log(`[pack] ${out}: ${(statSync(inp).size / 1024).toFixed(0)} KB -> ${(statSync(out).size / 1024).toFixed(0)} KB`);
