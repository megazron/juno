# Assets and licences

Everything in this project is made for it, in code, except the rows below. No AI-generated art or sound, no scans,
no downloaded models, nothing from any other game or show.

| What | Source | Author | Licence | Use |
|---|---|---|---|---|
| Godot Engine 4.7.2 (editor, export templates) | github.com/godotengine/godot/releases (SHA-512 checked against the release's SHA512-SUMS.txt) | Godot Engine contributors | MIT | the engine |
| Barlow Condensed SemiBold, Barlow Medium (`look/fonts/`) | github.com/jpt/barlow (via the Google Fonts release) | The Barlow Project Authors (Jeremy Tribby) | SIL Open Font License 1.1 (`look/fonts/OFL.txt`) | HUD, captions, end card (the move names stay hand-lettered) |
| VSCO 2 Community Edition: `bdrum_fff_1.ogg` (VSCO 1 percussion bass drum), `trem_E1_v2_1.ogg` (cello section tremolo) | github.com/sgossner/VSCO-2-CE, as trimmed and encoded for the web game's score | Versilian Studios | CC0 1.0 | the finisher's drum hit; the low drone under the shot |

Made here, in code:
- Characters, set, sea, sky, rain, debris, the thread light: faceted meshes built at run time by `look/facets.gd`,
  `look/characters.gd`, `look/world.gd`; all surfaces are shaders in `look/shaders/`.
- The brush lettering: original glyph skeletons in `look/brush_title.gd` (no font).
- All other sounds (`audio/*.wav`): synthesized by `tools/synth_audio.py` from noise and sines.
- Game data (`data/json/`): exported from the web game's own sources.
