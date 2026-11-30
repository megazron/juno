#!/bin/bash
# Compress every raw Blender export in ~/juno-art/raw into public/models (one heavy step).
cd ~/juno && for f in ~/juno-art/raw/*.raw.glb; do n=$(basename $f .raw.glb); node tools/art/pack.mjs $f public/models/$n.glb 2>&1 | grep pack; done
