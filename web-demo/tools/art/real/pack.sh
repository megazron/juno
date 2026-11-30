#!/bin/bash
# (step 5) compress the realistic models' raw exports and convert their baked textures (one heavy step)
#   tools/art/real/pack.sh name [name ...]
cd ~/juno && for n in "$@"; do node tools/art/pack.mjs ~/juno-art/real/$n.raw.glb public/models/$n.glb 2>&1 | grep pack; done
~/.venvs/ehd/bin/python tools/art/real/tex.py ~/juno-art/real "$@"
# phone LODs (public/models/NAME_lod.glb, ~30% of the triangles; the mobile preset loads them). Re-run alone any time:
#   node tools/art/real/lod.mjs [name ...]   (no names: every model)
node tools/art/real/lod.mjs "$@" 2>&1 | grep '\[lod'
