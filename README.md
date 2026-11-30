# JUNO: Destroyer of the Universe

A free, original action game I'm making as a fan of the transforming-hero genre. Juno is a 15-year-old boy who pulls glowing threads from a clay Spindle on his wrist and knits himself into alien forms, each one a people with its own strengths and weaknesses.

> **Disclaimer.** JUNO: Destroyer of the Universe is a free, non-commercial game. It is an original work. It is not affiliated with, endorsed by, sponsored by or connected to any studio, network, publisher, toy company or other rights holder of any existing show, game or franchise. It costs nothing, has no ads and no purchases, and makes no money. See [web-demo/docs/LEGAL.md](web-demo/docs/LEGAL.md).

## Where it is

**Work in progress.** I haven't signed anything off as good.

The game is moving to **Godot 4.7** (MIT licence, no account needed). This repo's root is the Godot project: a painterly
look (faceted stone and lacquer, light in big shapes, ink impact frames, brush-lettered move names) and the first
playable slice of level 1-1: the storm on the ferry, a fight as Juno, the first transformation into BRAWNSTONE, the
rotten-hatch puzzle, and the Gloss Alpha's first phase.

The earlier browser game (three.js) lives on in [`web-demo/`](web-demo/) and is built into `/web-demo/` on the site.

## Run it

```
godot --path . res://scenes/slice.tscn            # play the slice (Forward+)
godot --path . res://scenes/slice.tscn -- --auto  # watch the autopilot play it
godot --headless --path . -s res://tests/run_tests.gd
godot --headless --path . -s res://tests/run_slice_tests.gd
godot --headless --path . res://scenes/slice.tscn -- --auto --check --quit   # per-frame glitch checks
```

The browser build takes `?auto=1&perf=1` in the page address (the autopilot plays and the frame times are reported).
The site is deployed only by a manual run of the Pages workflow: it downloads Godot 4.7.2 and its export templates,
checks their SHA-512, exports the slice for the browser (single-threaded, Compatibility renderer, no special headers),
and builds the web demo into `/web-demo/`.

## Controls (the slice)

Keyboard and mouse: WASD move, mouse camera, left click light, right click heavy, E Thread Pull (Juno) or Fault Slam
(BRAWNSTONE), Q Trip Line or Masonry Hurl, hold R Spindle Shield or Fortress, F Gate Charge, Shift dodge, 1 BRAWNSTONE,
0 Juno, Esc pause, Enter skip a cutscene. Gamepad: left stick move, right stick camera, X light, Y heavy, B special,
RB hurl, hold LB guard, RT Gate Charge, A dodge, D-pad up BRAWNSTONE, D-pad down Juno, Start pause.

## Credits and licences

Assets and their licences: [docs/ASSETS.md](docs/ASSETS.md) (Godot project; the HUD font is Barlow under the SIL Open
Font License, `look/fonts/OFL.txt`) and [web-demo/docs/ASSET_SOURCES.md](web-demo/docs/ASSET_SOURCES.md) (web demo).
The game's code, story, characters and names are mine. All rights reserved unless a file says otherwise.
