#!/bin/bash
# Pack downloaded artist-made glTF assets for the web: meshopt geometry + KTX2 textures (UASTC normals, ETC1S for colour and the other maps).
# usage: tools/assets/pack.sh SRC_DIR OUT_DIR [TEX_SIZE] NAME[:simplify_ratio] ...
# SRC_DIR/NAME/NAME.gltf (Poly Haven layout). Keeps node names (the kits are assembled from named pieces at run time).
# Run through ~/bin/heavy (one call per batch).
set -e
SRC=$1; OUT=$2; SIZE=${3:-1024}; shift 3
export PATH=$HOME/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/bin:$PATH
export LD_LIBRARY_PATH=$HOME/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/lib:$LD_LIBRARY_PATH
GT=${GT:-"npx --no-install gltf-transform"}  # needs @gltf-transform/cli 4 (in ~/juno/node_modules; run from there or set GT)
mkdir -p "$OUT"; T=$(mktemp -d)
for spec in "$@"; do
  n=${spec%%:*}; r=${spec#*:}; [ "$r" = "$spec" ] && r=""
  in="$SRC/$n/$n.gltf"
  $GT resize "$in" "$T/a.glb" --width $SIZE --height $SIZE >/dev/null
  $GT prune "$T/a.glb" "$T/a.glb" >/dev/null
  if [ -n "$r" ]; then $GT weld "$T/a.glb" "$T/a.glb" >/dev/null; $GT simplify "$T/a.glb" "$T/a.glb" --ratio $r --error 0.002 >/dev/null; fi
  $GT uastc "$T/a.glb" "$T/b.glb" --slots "{normalTexture}" --level 2 --rdo --zstd 18 >/dev/null
  $GT etc1s "$T/b.glb" "$T/c.glb" --slots "{baseColorTexture,emissiveTexture,occlusionTexture,metallicRoughnessTexture}" --quality 192 >/dev/null
  $GT meshopt "$T/c.glb" "$OUT/$n.glb" --level medium >/dev/null
  echo "$n $(du -k "$OUT/$n.glb" | cut -f1) KB"
done
rm -rf "$T"
