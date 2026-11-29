# LOOK: the art direction bible for JUNO

Written 2026-11-28 for the quality reset. This file rules every picture, sound and motion in the game. When a change
breaks a rule here, the change is wrong, not the rule. It is public: it names no other work and copies no other art.

## The one-line brief
A grounded, adult, cinematic night: a real ferry in a real storm, people who move like people, and one small green light
that does not belong to this world.

## 1. Tone
- Serious. The stakes are people being turned into lacquered statues. Nothing winks at the camera.
- Restraint over spectacle. A hit is a thud and a stagger, not a firework. A transformation is frightening and physical,
  not a light show.
- The aliens are peoples: thinking beings with bodies, crafts and histories. They are never drawn as monsters or mascots.

## 2. Palette
| Role | Colour (linear-ish sRGB) | Where |
|---|---|---|
| Wet steel | #2b3036 to #4a5058, roughness 0.25-0.45 wet, 0.6 dry | ferry deck, rails, bulkheads |
| Rust and old paint | #5a3a26, #6b4a35, chipped #8a8a80 | weld lines, rivet heads, bollards, hull streaks |
| Sodium lamp | #ffb35c, 1800-2200 K | the deck lamps: the warm key in the storm |
| Black water | #05080a with grey-green foam #6f7a74 | the sea, every wave crest |
| Storm sky | #1a2026 to #343c44, lightning a brief cold white | sky dome, fog |
| Skin | real skin albedo (no grey), lit warm by lamps, cool by the sky | every human |
| The thread light | #7dffb0 at small size only | the Spindle, the thread, Spark: and NOTHING else |

Green is precious. It appears only as the Spindle's thread light: the device on Juno's wrist, the thread when he pulls it,
the thin Spark bar. No green outlines, no green rims, no green seams glowing across a whole body, no green UI chrome.
A form may carry the thread light in one small place (where the thread entered it), never as a pattern over the body.

## 3. Shape and material
- No outlines, no ink hulls, no cel ramps. Every surface is PBR: albedo, normal, roughness, metalness, ambient occlusion.
- No toy shapes: no crenellations, no castle walls, no cartoon proportions, no candy plastic. If a shape reads as a toy
  from 10 m, it is wrong.
- Scale and wear tell the story: rust under every edge that water runs off, scuffed paint where boots go, salt bloom on
  the low steel, rope fibres, rain beading on oiled cloth.
- Reference: real photography and real materials only. Night ferry crossings in rain, sodium-lit docks, wet steel decks,
  sedimentary cliffs (stratified sandstone and slate), weathered basalt, lacquer and resin under raking light, working
  dogs in rain. Never another game's, film's or comic's art.

### The forms (the first one sets the standard)
- **BRAWNSTONE** is a person made of layered stone. His body is built of strata: thick horizontal beds of sandstone,
  slate and basalt that follow the muscles, as a cliff follows the land. Bedding lines run round the torso and limbs; the
  edges are weathered, rounded where wind would round them, sharp where a bed has broken. Lichen-dark in the creases,
  pale where rock is fresh. His face is a face: a heavy brow, deep-set eyes, a jaw that moves. No windows, no
  arrow-slits, no battlements, no gate in his chest. The thread light shows in one place only: a thin vein at the wrist
  where the Spindle pulled him through.
- **Humans** have real hair, real skin tone and texture, wet clothing that darkens in the rain. Nobody is a grey
  mannequin.
- **Gloss Hounds** are working animals of a lacquer-making people: lean, long-limbed, coated in a hard dark lacquer
  that cracks and flakes when hit. Their shine is wet resin under sodium light, not neon.

## 4. Light and rendering
- Filmic tonemapping (AgX or ACES), one exposure per scene set from a grey card, not by eye on a bright monitor.
- Real shadows from the key lamps; contact shadows under feet.
- Rain must read: streaks lit by the lamps, splashes on the deck, a wet sheen that reflects the lamps as long streaks.
- Fog has depth: lamps bloom softly in it, far geometry fades to the storm, the sea disappears into it.
- Bloom is restrained: only light sources and the thread light bloom, never a whole body or a hit.
- Target 60 fps on the RTX A500 at 1280x720 web quality.

## 5. Motion
- Human motion comes from motion capture, retargeted with foot locking and root motion: no foot sliding, no snapping.
- Every attack has weight: anticipation (a wind-up you can read), a fast strike, follow-through and recovery. A big body
  is slow to start and slow to stop.
- Faces live: visemes on every line, blinks, eye darts, eyes that look at what the character is thinking about.
- Hits move bodies: a stagger is a step back with the head and chest leading, not a pose swap.

## 6. Sound
- Recorded sound only for the world: rain on steel and canvas, sea against the hull, wind in rigging, thunder, the ship's
  engine and creaks. Footsteps change with the surface (steel deck, wet steel, grating, wood).
- Impacts are recorded hits layered for weight: a body thud, a cloth or lacquer layer, a low tail. Stone on lacquer for
  BRAWNSTONE.
- Creature voices are built from recorded animal layers, pitched and processed, never synthesized bleeps.
- The score stays, and ducks under action and dialogue.

## 7. Screen and UI
- The picture is the interface. No tutorial paragraphs over the action, no combo counters, no shouted move names, no
  "STAGGERED" or "x HITS" words.
- A thin health bar and a thin Spark bar, low and quiet. Subtitles in a plain face, bottom centre.
- A hint appears only when the player is stuck (no progress for a while), small, once, and goes away.

## 8. Sources (what may enter the game)
CC0 from Poly Haven and ambientCG; CC0/CC-BY from Sketchfab only after the licence and the design are checked; recorded
sound from the Sonniss GameAudioGDC bundles (royalty-free licence) and CC0 sounds from Freesound; CMU motion capture.
No AI-generated assets. Every asset is logged in docs/LEGAL.md before it ships.

## 9. Honest ceiling
This is a browser game on WebGL2. It will not match an offline-rendered film or a console engine with hours of artist
time per asset: no ray-traced reflections, limited real volumetrics, a few shadowed lights, small texture budgets. The
aim inside that ceiling is a picture that is grounded and consistent, where nothing looks like a toy.

## 10. Look test: the painterly look (`?look=paint`)
A switchable test, not the default: this bible's realistic rules (sections 2-4) still rule the game until a look is chosen.
The painterly look renders the same models, levels and motion as a painting: light in 2-3 bands with soft edges, the
shade pushed green, painted (softened, stepped, brush-broken) textures, a thin bright rim (red on Juno's forms, green on
the Lacquer's side), a thin dark line on character silhouettes only, green haze and depth of field, characters animated on
twos (12 poses a second, `twos=0` to turn it off) with smears on fast limbs. Ink is kept for impact frames: two tones,
screentone, splatter and radial lines for three frames on a finisher or a super, the move's name brush-lettered across the
frame, shards held in the air, a low tilted camera. Code: src/view/paint.ts, the PAINT branches in post.ts, skin.ts and main.ts.
