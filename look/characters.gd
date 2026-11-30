## The three Gate A characters, built from faceted parts around their joints. Original designs for this game:
## BRAWNSTONE: a person of layered stone beds with crystal seams breaking through (shoulders, back, forearms),
##   a sunk head under a heavy angled brow, two glowing slit eyes; the thread light only at the right wrist.
## GLOSS HOUND: a lean working animal in cracked dark lacquer, blood-red slit eyes, hard brow ridges, swept ears.
## JUNO: a teenager in a charcoal high-collar jacket with a long split tail, spiky ink-black hair, and the Spindle:
##   a clay bead on a braided cord, its axis along the left forearm.
class_name Characters
extends RefCounted

const SLATE := [Color("#2c3438"), Color("#38444a"), Color("#465357"), Color("#252c2f"), Color("#4f5c5a"), Color("#3c4340")]
const SLATE_WARM := [Color("#4a4440"), Color("#3e3a37"), Color("#57504a")]
const CRYSTAL := [Color("#1c7a63"), Color("#2bb488"), Color("#5fe0b0"), Color("#145a4a"), Color("#3fcf9c")]
const CRYSTAL_GLOW := [Color("#3cff9a"), Color("#7dffc9")]
const LACQUER := [Color("#0d0f11"), Color("#14171a"), Color("#1b1f23"), Color("#101214")]
const BONE := [Color("#5e5a50"), Color("#4c4942")]          # dark teeth and claws: no white specks at range
const RED_GLOW := [Color("#ff1e34")]
const GREEN_GLOW := [Color("#39ff88")]
const JACKET := [Color("#1d2225"), Color("#252b2e"), Color("#181c1e"), Color("#2b3234")]
const TROUSERS := [Color("#15181a"), Color("#1c2022"), Color("#111315")]
const SKIN := [Color("#8e5c40"), Color("#a26c4a"), Color("#77503a"), Color("#b07a56")]
const HAIR := [Color("#0a0c0d"), Color("#0f1b19"), Color("#0c1312")]
const CLAY := [Color("#8e4b2d"), Color("#a85c36"), Color("#7a3f26")]
const SHOE := [Color("#16191b"), Color("#22272a")]

static func material(rim: Color, sheen: float = 0.0, crack: float = 0.0, stroke: float = 0.32) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://look/shaders/facet.gdshader")
	m.set_shader_parameter("rim_color", rim)
	m.set_shader_parameter("sheen", sheen)
	m.set_shader_parameter("crack", crack)
	m.set_shader_parameter("stroke_amt", stroke)
	return m

## a character material: bands follow the body (big light shapes), bigger painted strokes, drawn as the ink subject
static func char_material(rim: Color, sheen: float, crack: float, stroke: float, stroke_scale: float, band_round: float) -> ShaderMaterial:
	var m := material(rim, sheen, crack, stroke)
	m.set_shader_parameter("stroke_scale", stroke_scale)
	m.set_shader_parameter("band_round", band_round)
	m.set_shader_parameter("ink_subject", true)
	m.set_shader_parameter("near_px", 0.9)
	return m

## one hewn stone block
static func stone(f: Facets, size: Vector3, pos: Vector3, rot: Vector3 = Vector3.ZERO, pal: Array = SLATE, chamfer: float = 0.35, taper: float = 1.0, cuts: int = 2) -> void:
	f.add_tris(f.hewn(size, chamfer, 0.5, cuts, 0.06, taper), Facets.xf(pos, rot), pal, 0.0, size * 0.5)

## a mass built from stone beds stacked along its local y (strata), each bed a little wider or narrower and tilted,
## with a thin glowing crystal vein in some of the seams (the vein sits a hair proud of the chamfered beds, so only a
## line of it shows)
static func strata(f: Facets, size: Vector3, pos: Vector3, rot: Vector3, beds: int, veins: Array = [], taper: float = 1.0) -> void:
	var basis := Basis.from_euler(rot * (PI / 180.0))
	var hb := size.y / beds
	for i in beds:
		var u := (i + 0.5) / beds
		var w := lerpf(1.0, taper, u) * f.rng.randf_range(0.9, 1.06)
		var bs := Vector3(size.x * w, hb * f.rng.randf_range(1.1, 1.18), size.z * w * f.rng.randf_range(0.94, 1.04))
		var off := Vector3(f.rng.randf_range(-0.04, 0.04) * size.x, -size.y * 0.5 + hb * (i + 0.5), f.rng.randf_range(-0.04, 0.04) * size.z)
		var br := Vector3(f.rng.randf_range(-4, 4), f.rng.randf_range(-6, 6), f.rng.randf_range(-4, 4))
		var pal: Array = SLATE if i % 2 == 0 else SLATE_WARM
		f.add_tris(f.hewn(bs, 0.2, 0.3, 1, 0.04), Transform3D(basis * Basis.from_euler(br * (PI / 180.0)), pos + basis * off), pal, 0.0, bs * 0.5)
		if i < beds - 1 and i in veins:
			var vs := Vector3(bs.x * 0.93, hb * 0.12, bs.z * 0.93)
			var vo := off + Vector3(0, hb * 0.5, 0)
			f.add_tris(f.hewn(vs, 0.3, 0.5, 0, 0.0), Transform3D(basis, pos + basis * vo), CRYSTAL, 0.55, vs * 0.5)

## a crystal growth: a few big shards from one root, fanned
static func growth(f: Facets, root: Vector3, dir: Vector3, n: int, size: float, spread: float = 26.0) -> void:
	for i in n:
		var up := size * f.rng.randf_range(0.6, 1.0) * (1.0 - 0.15 * i)
		var r := size * f.rng.randf_range(0.16, 0.24)
		var rot := dir + Vector3(f.rng.randf_range(-spread, spread), f.rng.randf_range(-40, 40), f.rng.randf_range(-spread, spread))
		var p := root + Vector3(f.rng.randf_range(-1, 1), 0, f.rng.randf_range(-1, 1)) * size * 0.18
		f.add_tris(f.shard(r, up, up * 0.25, 5, 0.15), Facets.xf(p, rot), CRYSTAL, 0.0, Vector3(r, up, r), CRYSTAL_GLOW, 0.18)

# ------------------------------------------------------------------------------------------------ BRAWNSTONE
## A walking fortress of stone beds: big readable masses (sunk head, deep chest, huge shoulders, forearms bigger than
## the upper arms, fists bigger than the head), each mass cut from strata with crystal veins in the seams, a few big
## crystal growths (back, shoulders, forearm ridges), a wide planted stance on slab feet.
static func brawnstone(rim: Color) -> Rig:
	var r := Rig.new(char_material(rim, 0.0, 0.0, 0.5, 1.7, 0.6))
	r.name = "Brawnstone"
	r.height = 3.3
	r.joint("hips", "", Vector3(0, 1.3, 0))
	r.joint("spine", "hips", Vector3(0, 0.35, 0))
	r.joint("chest", "spine", Vector3(0, 0.5, 0))
	r.joint("neck", "chest", Vector3(0, 0.5, 0.26))
	r.joint("head", "neck", Vector3(0, 0.14, 0.12))
	for s in [1, -1]:
		var L := "_l" if s == 1 else "_r"
		r.joint("sh" + L, "chest", Vector3(0.86 * s, 0.4, -0.02))
		r.joint("el" + L, "sh" + L, Vector3(0.12 * s, -0.86, 0))
		r.joint("wr" + L, "el" + L, Vector3(0, -0.84, 0.05))
		r.joint("hip" + L, "hips", Vector3(0.48 * s, -0.12, 0))
		r.joint("kn" + L, "hip" + L, Vector3(0, -0.6, 0.06))
		r.joint("an" + L, "kn" + L, Vector3(0, -0.58, -0.06))
	var sd := 100
	r.part("hips", sd, func(f: Facets):
		# the pelvis: one heavy mass, a stone apron in front and a plate hanging over each thigh top, so the legs read
		# as growing out of the body instead of being stacked under it
		stone(f, Vector3(1.12, 0.5, 0.74), Vector3(0, -0.06, 0), Vector3(0, 0, 2), SLATE, 0.3, 1.08, 2)
		f.add_tris(f.hewn(Vector3(1.0, 0.05, 0.66), 0.3, 0.5, 0, 0.0), Facets.xf(Vector3(0, 0.17, 0)), CRYSTAL, 0.55, Vector3(0.5, 0.03, 0.33))
		stone(f, Vector3(0.56, 0.5, 0.16), Vector3(0, -0.34, 0.36), Vector3(8, 0, 0), SLATE_WARM, 0.3, 1.2, 1)
		for s2 in [1.0, -1.0]:
			stone(f, Vector3(0.36, 0.46, 0.6), Vector3(0.52 * s2, -0.28, 0.0), Vector3(0, 0, 10 * s2), SLATE_WARM, 0.3, 1.15, 1)
	)
	r.part("spine", sd + 1, func(f: Facets):
		strata(f, Vector3(0.9, 0.44, 0.62), Vector3(0, 0.12, 0.02), Vector3(0, 0, -3), 2, [0])
	)
	r.part("chest", sd + 2, func(f: Facets):
		# three beds, widest at the shoulders, the top one a yoke that buries the neck
		strata(f, Vector3(1.24, 0.34, 0.76), Vector3(0, 0.02, 0), Vector3(2, 0, -2), 1, [])
		strata(f, Vector3(1.56, 0.36, 0.84), Vector3(0, 0.36, -0.02), Vector3(-3, 0, 2), 1, [])
		strata(f, Vector3(1.3, 0.34, 0.74), Vector3(0, 0.68, -0.06), Vector3(-8, 0, -1), 1, [])
		for y in [0.19, 0.53]:
			var vs := Vector3(1.32 if y < 0.3 else 1.36, 0.05, 0.7)
			f.add_tris(f.hewn(vs, 0.3, 0.5, 0, 0.0), Facets.xf(Vector3(0, y, -0.01)), CRYSTAL, 0.55, vs * 0.5)
		# pectoral plates: a clear chest
		for s2 in [1.0, -1.0]:
			stone(f, Vector3(0.6, 0.46, 0.2), Vector3(0.3 * s2, 0.3, 0.38), Vector3(-6, 10 * s2, -4 * s2), SLATE_WARM, 0.3)
			stone(f, Vector3(0.36, 0.3, 0.3), Vector3(0.36 * s2, 0.66, -0.36), Vector3(14, 0, 8 * s2), SLATE)   # shoulder blades
		# a spine ridge and the big crystal growth on the upper back
		for i in 3:
			stone(f, Vector3(0.2, 0.18, 0.22), Vector3(0, 0.2 + 0.24 * i, -0.4 - 0.03 * i), Vector3(20, 45, 0), SLATE_WARM, 0.25)
		growth(f, Vector3(0.24, 0.72, -0.38), Vector3(-38, 0, -16), 3, 1.0)
		growth(f, Vector3(-0.28, 0.66, -0.36), Vector3(-34, 0, 20), 2, 0.8)
	)
	r.part("neck", sd + 4, func(f: Facets):
		stone(f, Vector3(0.52, 0.3, 0.46), Vector3(0, 0.0, -0.04), Vector3(-10, 0, 0), SLATE)
	)
	r.part("head", sd + 3, func(f: Facets):
		stone(f, Vector3(0.46, 0.42, 0.46), Vector3(0, 0.04, -0.02), Vector3.ZERO, SLATE, 0.4)
		# the brow: two hard slabs meeting in a V over the eyes, overhanging
		for s2 in [1.0, -1.0]:
			stone(f, Vector3(0.28, 0.12, 0.24), Vector3(0.12 * s2, 0.15, 0.17), Vector3(-12, -8 * s2, -15 * s2), SLATE_WARM, 0.25)
			# big glowing slit eyes, angled, under the brow
			f.add_tris(f.box(Vector3(0.17, 0.042, 0.03)), Facets.xf(Vector3(0.105 * s2, 0.07, 0.235), Vector3(0, -10 * s2, -13 * s2)), GREEN_GLOW, 1.0, Vector3(0.085, 0.021, 0.015))
			stone(f, Vector3(0.15, 0.13, 0.16), Vector3(0.17 * s2, -0.04, 0.15), Vector3(0, 12 * s2, 0), SLATE)    # cheekbones
		stone(f, Vector3(0.46, 0.18, 0.38), Vector3(0, -0.17, 0.08), Vector3(8, 0, 0), SLATE_WARM, 0.3)            # the jaw
		f.add_tris(f.shard(0.05, 0.14, 0.06, 4), Facets.xf(Vector3(0, 0.02, 0.25), Vector3(95, 0, 0)), SLATE, 0.0, Vector3(0.05, 0.14, 0.05))
		growth(f, Vector3(0, 0.22, -0.14), Vector3(-50, 0, 0), 3, 0.32, 18.0)
	)
	for s in [1, -1]:
		var L := "_l" if s == 1 else "_r"
		var fs := float(s)
		r.part("sh" + L, sd + 10 + s, func(f: Facets):
			# the pauldron: two beds and a crystal growth on the outer top
			strata(f, Vector3(0.78, 0.6, 0.76), Vector3(0.1 * fs, 0.16, 0), Vector3(0, 0, -14 * fs), 2, [0], 0.8)
			growth(f, Vector3(0.26 * fs, 0.44, -0.06), Vector3(-10, 0, -fs * 34), 3, 0.62)
			stone(f, Vector3(0.44, 0.72, 0.44), Vector3(0.06 * fs, -0.44, 0), Vector3(0, 0, 4 * fs), SLATE)
		)
		r.part("el" + L, sd + 30 + s, func(f: Facets):
			# the forearm: heavier than the upper arm, a vein band and a crystal ridge on the outside
			strata(f, Vector3(0.58, 0.8, 0.58), Vector3(0, -0.42, 0.02), Vector3.ZERO, 3, [1], 1.0 / 0.82)
			for i in 3:
				var up := 0.22 + f.rng.randf() * 0.16
				f.add_tris(f.shard(0.07, up, 0.08, 5), Facets.xf(Vector3(0.27 * fs, -0.2 - 0.2 * i, -0.08), Vector3(-30, 0, -fs * 68)), CRYSTAL, 0.0, Vector3(0.07, up, 0.07), CRYSTAL_GLOW, 0.25)
		)
		r.part("wr" + L, sd + 40 + s, func(f: Facets):
			# the fist: one big block with a course of knuckle stones, bigger than the head
			stone(f, Vector3(0.64, 0.52, 0.6), Vector3(0, -0.28, 0.04), Vector3.ZERO, SLATE, 0.3)
			for i in 4:
				stone(f, Vector3(0.15, 0.17, 0.2), Vector3(-0.22 + 0.147 * i, -0.5, 0.2), Vector3(14, 0, (i - 1.5) * 4.0), SLATE_WARM, 0.25, 1.0, 0)
			stone(f, Vector3(0.16, 0.26, 0.18), Vector3(-0.3 * fs, -0.36, 0.22), Vector3(0, 0, 20 * fs), SLATE_WARM, 0.3)
			if s == -1:
				# the thread light: a thin vein round the right wrist
				for i in 7:
					var a := TAU * i / 7.0
					f.add_tris(f.box(Vector3(0.13, 0.026, 0.03)), Facets.xf(Vector3(cos(a) * 0.31, 0.0, sin(a) * 0.31), Vector3(0, -a * 180.0 / PI + 90, 0)), GREEN_GLOW, 1.0, Vector3(0.065, 0.013, 0.015))
		)
		r.part("hip" + L, sd + 50 + s, func(f: Facets):
			# the thigh: ONE hewn mass, widest where it sinks into the pelvis, narrowing to the knee, with a single
			# crystal seam running down its outer face (a mass with a seam, not a stack of stones)
			stone(f, Vector3(0.7, 0.96, 0.68), Vector3(0.02 * fs, -0.32, 0.0), Vector3(0, 0, 3 * fs), SLATE, 0.28, 1.22, 3)
			var vs := Vector3(0.05, 0.7, 0.08)
			f.add_tris(f.hewn(vs, 0.3, 0.5, 0, 0.0), Facets.xf(Vector3(0.345 * fs, -0.34, 0.05), Vector3(0, 0, 6 * fs)), CRYSTAL, 0.55, vs * 0.5)
		)
		r.part("kn" + L, sd + 60 + s, func(f: Facets):
			# the shin: one column flaring to a heavy base, and a big angular knee boulder that bridges the joint
			stone(f, Vector3(0.6, 0.78, 0.64), Vector3(0, -0.3, 0.0), Vector3.ZERO, SLATE_WARM, 0.26, 0.8, 3)
			stone(f, Vector3(0.52, 0.44, 0.4), Vector3(0, 0.02, 0.2), Vector3(-14, 0, 0), SLATE, 0.32, 0.85, 2)
			f.add_tris(f.shard(0.07, 0.24, 0.07, 4), Facets.xf(Vector3(0.22 * fs, -0.1, 0.1), Vector3(50, 0, -fs * 55)), CRYSTAL, 0.0, Vector3(0.07, 0.24, 0.07), CRYSTAL_GLOW, 0.25)
		)
		r.part("an" + L, sd + 70 + s, func(f: Facets):
			# the foot: one slab and one wedge of toe, planted
			stone(f, Vector3(0.74, 0.3, 0.84), Vector3(0, -0.06, 0.12), Vector3.ZERO, SLATE_WARM, 0.3, 0.9, 2)
			stone(f, Vector3(0.66, 0.2, 0.34), Vector3(0, -0.11, 0.6), Vector3(8, 0, 0), SLATE, 0.35, 0.7, 1)
		)
	return r

# ------------------------------------------------------------------------------------------------ GLOSS HOUND
## A lean hunting animal in cracked black lacquer: a deep keel chest, a waist you could close a hand round, long legs,
## a long wedge head with big red slit eyes under hard brow ridges, ears and a few spines swept back, a whip tail.
static func hound(rim: Color) -> Rig:
	var r := Rig.new(char_material(rim, 0.35, 1.0, 0.24, 2.6, 0.5))
	r.mat.set_shader_parameter("edge_strength", 0.4)
	r.name = "GlossHound"
	r.height = 1.1
	r.joint("body", "", Vector3(0, 0.84, 0))
	r.joint("chest", "body", Vector3(0, 0.05, 0.46))
	r.joint("neck", "chest", Vector3(0, 0.14, 0.26))
	r.joint("head", "neck", Vector3(0, 0.14, 0.3))
	r.joint("jaw", "head", Vector3(0, -0.06, 0.04))
	r.joint("hips", "body", Vector3(0, 0.03, -0.48))
	r.joint("tail1", "hips", Vector3(0, 0.06, -0.2))
	r.joint("tail2", "tail1", Vector3(0, 0, -0.32))
	r.joint("tail3", "tail2", Vector3(0, 0, -0.3))
	for s in [1, -1]:
		var L := "_l" if s == 1 else "_r"
		r.joint("fs" + L, "chest", Vector3(0.15 * s, -0.12, 0.04))
		r.joint("fe" + L, "fs" + L, Vector3(0, -0.36, -0.04))
		r.joint("fp" + L, "fe" + L, Vector3(0, -0.34, 0.02))
		r.joint("bs" + L, "hips", Vector3(0.14 * s, -0.06, 0))
		r.joint("be" + L, "bs" + L, Vector3(0, -0.36, 0.12))
		r.joint("bp" + L, "be" + L, Vector3(0, -0.34, -0.14))
	var sd := 300
	r.part("chest", sd, func(f: Facets):
		stone(f, Vector3(0.32, 0.46, 0.5), Vector3(0, -0.06, 0), Vector3(-8, 0, 0), LACQUER, 0.45, 0.82)
		for s2 in [1.0, -1.0]:
			stone(f, Vector3(0.1, 0.26, 0.3), Vector3(0.15 * s2, 0.02, 0.02), Vector3(-10, 0, 8 * s2), LACQUER, 0.4)
	)
	r.part("body", sd + 1, func(f: Facets):
		stone(f, Vector3(0.2, 0.22, 0.6), Vector3(0, 0.05, 0), Vector3(4, 0, 0), LACQUER, 0.5, 0.9)
	)
	r.part("hips", sd + 2, func(f: Facets):
		stone(f, Vector3(0.26, 0.3, 0.34), Vector3(0, 0.0, -0.02), Vector3(10, 0, 0), LACQUER, 0.45, 0.85)
	)
	r.part("neck", sd + 3, func(f: Facets):
		stone(f, Vector3(0.15, 0.18, 0.38), Vector3(0, 0.03, 0.12), Vector3(-34, 0, 0), LACQUER, 0.45)
		for i in 3:
			f.add_tris(f.shard(0.03, 0.24 - 0.04 * i, 0.03, 4), Facets.xf(Vector3(0, 0.12, 0.2 - 0.12 * i), Vector3(-68, 0, 0)), LACQUER, 0.0, Vector3(0.03, 0.2, 0.03))
	)
	r.part("head", sd + 4, func(f: Facets):
		stone(f, Vector3(0.22, 0.16, 0.3), Vector3(0, 0.02, 0.06), Vector3.ZERO, LACQUER, 0.4, 0.85)
		stone(f, Vector3(0.13, 0.1, 0.32), Vector3(0, -0.01, 0.32), Vector3(5, 0, 0), LACQUER, 0.4, 0.8)
		for s2 in [1.0, -1.0]:
			# hard brow ridges, big angled slit eyes, long swept ears
			f.add_tris(f.shard(0.03, 0.2, 0.02, 4), Facets.xf(Vector3(0.065 * s2, 0.09, 0.24), Vector3(-82, -s2 * 12, s2 * 22)), LACQUER, 0.0, Vector3(0.03, 0.2, 0.03))
			f.add_tris(f.box(Vector3(0.115, 0.03, 0.03)), Facets.xf(Vector3(0.074 * s2, 0.052, 0.2), Vector3(0, s2 * 30, s2 * 20)), RED_GLOW, 1.0, Vector3(0.058, 0.015, 0.015))
			f.add_tris(f.shard(0.045, 0.34, 0.04, 4), Facets.xf(Vector3(0.08 * s2, 0.08, -0.04), Vector3(-66, 0, -s2 * 18)), LACQUER, 0.0, Vector3(0.045, 0.34, 0.045))
	)
	r.part("jaw", sd + 5, func(f: Facets):
		stone(f, Vector3(0.11, 0.05, 0.3), Vector3(0, -0.04, 0.22), Vector3.ZERO, LACQUER, 0.3, 0.8, 0)
		for i in 7:
			var s2 := -1.0 if i % 2 else 1.0
			f.add_tris(f.shard(0.012, 0.05, 0.01, 3), Facets.xf(Vector3(0.036 * s2, -0.01, 0.12 + 0.035 * i)), BONE, 0.0, Vector3(0.012, 0.05, 0.012))
	)
	for i in 3:
		var tj := "tail" + str(i + 1)
		r.part(tj, sd + 10 + i, func(f: Facets):
			stone(f, Vector3(0.08 - 0.02 * i, 0.08 - 0.02 * i, 0.34), Vector3(0, 0, -0.15), Vector3.ZERO, LACQUER, 0.45, 0.8, 0)
			if i == 2:
				f.add_tris(f.shard(0.04, 0.3, 0.03, 4), Facets.xf(Vector3(0, 0, -0.3), Vector3(-90, 0, 0)), LACQUER, 0.0, Vector3(0.04, 0.3, 0.04))
		)
	for s in [1, -1]:
		var L := "_l" if s == 1 else "_r"
		r.part("fs" + L, sd + 20 + s, func(f: Facets):
			stone(f, Vector3(0.11, 0.42, 0.15), Vector3(0, -0.19, 0), Vector3.ZERO, LACQUER, 0.4, 0.7)
		)
		r.part("fe" + L, sd + 30 + s, func(f: Facets):
			stone(f, Vector3(0.085, 0.36, 0.095), Vector3(0, -0.17, 0), Vector3.ZERO, LACQUER, 0.4, 1.1, 0)
		)
		r.part("fp" + L, sd + 40 + s, func(f: Facets):
			stone(f, Vector3(0.09, 0.05, 0.15), Vector3(0, -0.01, 0.04), Vector3.ZERO, LACQUER, 0.4, 0.8, 0)
			for c in 3:
				f.add_tris(f.shard(0.01, 0.06, 0.01, 3), Facets.xf(Vector3(-0.03 + 0.03 * c, -0.02, 0.11), Vector3(100, 0, 0)), BONE, 0.0, Vector3(0.01, 0.06, 0.01))
		)
		r.part("bs" + L, sd + 50 + s, func(f: Facets):
			stone(f, Vector3(0.14, 0.46, 0.2), Vector3(0, -0.19, 0.05), Vector3(-15, 0, 0), LACQUER, 0.4, 0.7)
		)
		r.part("be" + L, sd + 60 + s, func(f: Facets):
			stone(f, Vector3(0.08, 0.38, 0.09), Vector3(0, -0.17, -0.06), Vector3(20, 0, 0), LACQUER, 0.4, 1.1, 0)
		)
		r.part("bp" + L, sd + 70 + s, func(f: Facets):
			stone(f, Vector3(0.09, 0.05, 0.15), Vector3(0, -0.01, 0.04), Vector3.ZERO, LACQUER, 0.4, 0.8, 0)
		)
	return r

# ------------------------------------------------------------------------------------------------ GLOSS ALPHA
## The pack's alpha: not a bigger hound but a different animal built for war. Front-heavy and hunched: a huge chest
## and shoulders on long thick forelegs, a short sloping back, low haunches; a broad flat head carried low with a
## forward blade crest, two pairs of red eyes and lacquer tusks; a heavy tail ending in a blade. Its COAT is six
## big lacquer plates (two over the shoulders, two along the back, two over the haunches) on their own joints:
## they flare up as a tell before its big attacks and are shed one by one as heavies crack them.
static func alpha(rim: Color) -> Rig:
	var r := Rig.new(char_material(rim, 0.4, 1.0, 0.22, 1.8, 0.55))
	r.mat.set_shader_parameter("edge_strength", 0.45)
	r.name = "GlossAlpha"
	r.height = 2.4
	r.joint("body", "", Vector3(0, 1.42, 0))
	r.joint("chest", "body", Vector3(0, 0.12, 0.7))
	r.joint("neck", "chest", Vector3(0, 0.0, 0.62))
	r.joint("head", "neck", Vector3(0, -0.1, 0.42))
	r.joint("jaw", "head", Vector3(0, -0.14, 0.02))
	r.joint("hips", "body", Vector3(0, -0.14, -0.66))
	r.joint("tail1", "hips", Vector3(0, 0.04, -0.4))
	r.joint("tail2", "tail1", Vector3(0, 0, -0.62))
	r.joint("tail3", "tail2", Vector3(0, 0, -0.56))
	for s in [1, -1]:
		var L := "_l" if s == 1 else "_r"
		r.joint("fs" + L, "chest", Vector3(0.5 * s, -0.12, 0.08))
		r.joint("fe" + L, "fs" + L, Vector3(0.04 * s, -0.66, -0.06))
		r.joint("fp" + L, "fe" + L, Vector3(0, -0.6, 0.04))
		r.joint("bs" + L, "hips", Vector3(0.36 * s, -0.08, 0))
		r.joint("be" + L, "bs" + L, Vector3(0, -0.5, 0.2))
		r.joint("bp" + L, "be" + L, Vector3(0, -0.5, -0.2))
	# the coat plates' joints: on the shoulders, along the back, over the haunches
	var plates := [["chest", Vector3(0.42, 0.42, 0.05), Vector3(-20, 0, -34)], ["chest", Vector3(-0.42, 0.42, 0.05), Vector3(-20, 0, 34)],
		["body", Vector3(0.2, 0.34, 0.12), Vector3(-6, 0, -16)], ["body", Vector3(-0.2, 0.34, 0.12), Vector3(-6, 0, 16)],
		["hips", Vector3(0.3, 0.24, -0.08), Vector3(10, 0, -26)], ["hips", Vector3(-0.3, 0.24, -0.08), Vector3(10, 0, 26)]]
	for k in plates.size():
		r.joint("cp%d" % k, plates[k][0], plates[k][1])
	var sd := 700
	r.part("chest", sd, func(f: Facets):
		# the war chest: a deep keel, a hump of muscle behind the head, flanks cut in big planes
		stone(f, Vector3(0.96, 0.9, 1.0), Vector3(0, -0.06, 0), Vector3(-10, 0, 0), LACQUER, 0.4, 0.86, 3)
		stone(f, Vector3(0.7, 0.5, 0.6), Vector3(0, 0.36, -0.12), Vector3(-18, 0, 0), LACQUER, 0.45, 0.7, 2)
		stone(f, Vector3(0.5, 0.42, 0.5), Vector3(0, -0.44, 0.22), Vector3(20, 0, 0), LACQUER, 0.45, 0.8, 1)
	)
	r.part("body", sd + 1, func(f: Facets):
		stone(f, Vector3(0.74, 0.7, 1.0), Vector3(0, 0.04, 0.02), Vector3(6, 0, 0), LACQUER, 0.4, 0.86, 2)
		# the mane: a row of tall lacquer spines rising between the plates
		for i in 5:
			var up := 0.62 - 0.08 * absf(i - 1.5)
			f.add_tris(f.shard(0.07, up, 0.06, 4, 0.1), Facets.xf(Vector3(0, 0.3, 0.6 - 0.32 * i), Vector3(-58, 0, 0)), LACQUER, 0.0, Vector3(0.07, up, 0.07))
	)
	r.part("hips", sd + 2, func(f: Facets):
		stone(f, Vector3(0.64, 0.56, 0.6), Vector3(0, -0.02, -0.04), Vector3(14, 0, 0), LACQUER, 0.4, 0.84, 2)
	)
	r.part("neck", sd + 3, func(f: Facets):
		stone(f, Vector3(0.5, 0.5, 0.66), Vector3(0, 0.0, 0.18), Vector3(-6, 0, 0), LACQUER, 0.4, 0.8, 2)
		for i in 3:
			f.add_tris(f.shard(0.06, 0.5 - 0.08 * i, 0.05, 4), Facets.xf(Vector3(0, 0.22, 0.36 - 0.2 * i), Vector3(-62, 0, 0)), LACQUER, 0.0, Vector3(0.06, 0.4, 0.06))
	)
	r.part("head", sd + 4, func(f: Facets):
		# a broad flat skull and a blunt muzzle, carried low: nothing like the hound's long wedge
		stone(f, Vector3(0.62, 0.3, 0.5), Vector3(0, 0.02, 0.06), Vector3(4, 0, 0), LACQUER, 0.4, 0.82, 2)
		stone(f, Vector3(0.42, 0.24, 0.42), Vector3(0, -0.02, 0.42), Vector3(8, 0, 0), LACQUER, 0.4, 0.78, 1)
		# the blade crest: one forward-swept blade from the brow
		f.add_tris(f.shard(0.07, 0.62, 0.08, 4, 0.05), Facets.xf(Vector3(0, 0.16, 0.02), Vector3(-118, 0, 0), Vector3(0.5, 1.0, 1.0)), LACQUER, 0.0, Vector3(0.07, 0.6, 0.07))
		for s2 in [1.0, -1.0]:
			# cheek plates flaring back, two pairs of eyes: a big upper slit, a small lower one
			stone(f, Vector3(0.1, 0.26, 0.4), Vector3(0.33 * s2, 0.0, -0.06), Vector3(0, -20 * s2, -18 * s2), LACQUER, 0.45, 0.7, 0)
			f.add_tris(f.box(Vector3(0.15, 0.024, 0.03)), Facets.xf(Vector3(0.15 * s2, 0.09, 0.3), Vector3(0, s2 * 26, s2 * 18)), RED_GLOW, 0.7, Vector3(0.075, 0.012, 0.015))
			f.add_tris(f.box(Vector3(0.07, 0.018, 0.03)), Facets.xf(Vector3(0.16 * s2, 0.025, 0.32), Vector3(0, s2 * 26, s2 * 8)), RED_GLOW, 0.6, Vector3(0.035, 0.009, 0.015))
			f.add_tris(f.shard(0.05, 0.3, 0.05, 4), Facets.xf(Vector3(0.2 * s2, 0.14, -0.1), Vector3(-75, 0, -s2 * 30)), LACQUER, 0.0, Vector3(0.05, 0.3, 0.05))
	)
	r.part("jaw", sd + 5, func(f: Facets):
		stone(f, Vector3(0.4, 0.12, 0.5), Vector3(0, -0.06, 0.32), Vector3.ZERO, LACQUER, 0.35, 0.86, 0)
		for s2 in [1.0, -1.0]:
			# lacquer tusks curving up out of the underbite
			f.add_tris(f.shard(0.035, 0.22, 0.03, 4), Facets.xf(Vector3(0.16 * s2, 0.0, 0.5), Vector3(-20, 0, -s2 * 14)), LACQUER, 0.0, Vector3(0.035, 0.22, 0.035), RED_GLOW, 0.0)
			for i in 3:
				f.add_tris(f.shard(0.016, 0.07, 0.01, 3), Facets.xf(Vector3(0.1 * s2, 0.0, 0.26 + 0.07 * i)), BONE, 0.0, Vector3(0.016, 0.07, 0.016))
	)
	for i in 3:
		var tj := "tail" + str(i + 1)
		r.part(tj, sd + 10 + i, func(f: Facets):
			var w := 0.3 - 0.07 * i
			stone(f, Vector3(w, w * 0.9, 0.66), Vector3(0, 0, -0.28), Vector3.ZERO, LACQUER, 0.4, 0.82, 1)
			if i == 2:
				# the tail blade: a wide flat lacquer blade, the sweep's edge
				f.add_tris(f.hewn(Vector3(0.7, 0.07, 0.6), 0.5, 0.8, 2, 0.04, 0.4), Facets.xf(Vector3(0, 0, -0.75), Vector3(0, 0, 0)), LACQUER, 0.0, Vector3(0.35, 0.04, 0.3))
		)
	for s in [1, -1]:
		var L := "_l" if s == 1 else "_r"
		var fs := float(s)
		r.part("fs" + L, sd + 20 + s, func(f: Facets):
			stone(f, Vector3(0.34, 0.78, 0.42), Vector3(0.02 * fs, -0.3, 0), Vector3(0, 0, 4 * fs), LACQUER, 0.4, 1.2, 2)
		)
		r.part("fe" + L, sd + 30 + s, func(f: Facets):
			stone(f, Vector3(0.24, 0.68, 0.28), Vector3(0, -0.3, 0), Vector3.ZERO, LACQUER, 0.4, 1.15, 1)
			f.add_tris(f.shard(0.05, 0.3, 0.04, 4), Facets.xf(Vector3(0, -0.1, -0.16), Vector3(-150, 0, 0)), LACQUER, 0.0, Vector3(0.05, 0.3, 0.05))
		)
		r.part("fp" + L, sd + 40 + s, func(f: Facets):
			stone(f, Vector3(0.34, 0.16, 0.42), Vector3(0, -0.06, 0.08), Vector3.ZERO, LACQUER, 0.4, 0.8, 0)
			for c in 3:
				f.add_tris(f.shard(0.03, 0.18, 0.02, 3), Facets.xf(Vector3(-0.11 + 0.11 * c, -0.1, 0.3), Vector3(100, 0, 0)), LACQUER, 0.0, Vector3(0.03, 0.18, 0.03), RED_GLOW, 0.0)
		)
		r.part("bs" + L, sd + 50 + s, func(f: Facets):
			stone(f, Vector3(0.34, 0.6, 0.46), Vector3(0, -0.2, 0.06), Vector3(-15, 0, 0), LACQUER, 0.4, 1.2, 1)
		)
		r.part("be" + L, sd + 60 + s, func(f: Facets):
			stone(f, Vector3(0.2, 0.56, 0.22), Vector3(0, -0.24, -0.08), Vector3(20, 0, 0), LACQUER, 0.4, 1.1, 0)
		)
		r.part("bp" + L, sd + 70 + s, func(f: Facets):
			stone(f, Vector3(0.28, 0.14, 0.36), Vector3(0, -0.06, 0.06), Vector3.ZERO, LACQUER, 0.4, 0.8, 0)
		)
	var coat: Array = []
	for k in plates.size():
		var big := 1.0 if k < 2 else (0.86 if k < 4 else 0.8)
		var mi := r.part("cp%d" % k, sd + 80 + k, func(f: Facets):
			# one big curved lacquer plate: three overlapping slabs fanned like a shell, a red seam along the edge
			for j in 3:
				var w := (0.72 - 0.12 * j) * big
				stone(f, Vector3(w, 0.09, (0.62 - 0.1 * j) * big), Vector3(0, 0.05 * j, -0.12 * j), Vector3(-8 * j, 0, 0), LACQUER, 0.6, 0.8, 1)
			f.add_tris(f.box(Vector3(0.66 * big, 0.02, 0.03)), Facets.xf(Vector3(0, -0.02, 0.3 * big)), RED_GLOW, 0.8, Vector3(0.33, 0.01, 0.015))
		)
		mi.rotation_degrees = plates[k][2]
		r.part_rest[mi] = mi.transform
		coat.append(mi)
	r.set_meta("coat", coat)
	return r

# ------------------------------------------------------------------------------------------------ JUNO
# the head's planes as points (x mirrored): crown, forehead, temples and back of the skull, brow ridge, cheekbones,
# nose, mouth, jaw and chin; head joint space minus the 0.1 m lift
const JUNO_HEAD_HALF := [Vector3(0.0, 0.1, -0.005), Vector3(0.045, 0.094, 0.02), Vector3(0.045, 0.092, -0.05), Vector3(0.0, 0.088, -0.085),
	Vector3(0.0, 0.062, 0.09), Vector3(0.053, 0.06, 0.07), Vector3(0.073, 0.045, 0.028), Vector3(0.077, 0.015, -0.03),
	Vector3(0.069, 0.055, -0.075), Vector3(0.0, 0.035, -0.103), Vector3(0.05, -0.02, -0.085), Vector3(0.0, 0.032, 0.097),
	Vector3(0.046, 0.03, 0.089), Vector3(0.069, -0.016, 0.06), Vector3(0.0, -0.024, 0.111), Vector3(0.009, -0.038, 0.1),
	Vector3(0.0, -0.054, 0.095), Vector3(0.027, -0.058, 0.084), Vector3(0.062, -0.058, 0.004), Vector3(0.057, -0.036, -0.05),
	Vector3(0.0, -0.1, 0.068), Vector3(0.02, -0.096, 0.062), Vector3(0.044, -0.083, 0.04), Vector3(0.0, -0.058, -0.07),
	Vector3(0.04, -0.066, -0.04)]
# the hair's mass over the skull (the spikes grow from it): a hairline across the top of the forehead, over the
# ears, down to the nape
const JUNO_HAIR_HALF := [Vector3(0.0, 0.066, 0.1), Vector3(0.038, 0.06, 0.092), Vector3(0.066, 0.042, 0.064), Vector3(0.086, 0.026, 0.0),
	Vector3(0.082, -0.004, -0.05), Vector3(0.06, -0.044, -0.092), Vector3(0.0, -0.054, -0.104), Vector3(0.0, 0.122, 0.0),
	Vector3(0.052, 0.112, -0.03), Vector3(0.0, 0.104, -0.085), Vector3(0.058, 0.096, 0.045), Vector3(0.077, 0.07, -0.06),
	Vector3(0.04, 0.03, -0.108)]


## the random stream's state after the first-version head's parts (built on a throwaway), so the hair stays the same
static func _juno_old_head_rng(seed_value: int) -> int:
	var f := Facets.new(seed_value)
	f.add_tris(f.ico(Vector3(0.088, 0.112, 0.1), 0.05, 1), Facets.xf(Vector3(0, 0.1, 0)), SKIN, 0.0, Vector3(0.088, 0.112, 0.1))
	f.add_tris(f.box(Vector3(0.11, 0.05, 0.09), 0.01, 0.65), Facets.xf(Vector3(0, 0.02, 0.04), Vector3(12, 0, 0)), SKIN, 0.0, Vector3(0.055, 0.025, 0.045))
	f.add_tris(f.shard(0.014, 0.035, 0.005, 3), Facets.xf(Vector3(0, 0.09, 0.1), Vector3(100, 0, 0)), SKIN, 0.0, Vector3(0.014, 0.035, 0.014))
	for s in [1.0, -1.0]:
		f.add_tris(f.box(Vector3(0.05, 0.009, 0.012)), Facets.xf(Vector3(0.036 * s, 0.135, 0.093), Vector3(0, s * 12, -s * 14)), HAIR, 0.0, Vector3(0.025, 0.0045, 0.006))
		f.add_tris(f.box(Vector3(0.03, 0.009, 0.006)), Facets.xf(Vector3(0.034 * s, 0.112, 0.094), Vector3(0, s * 12, -s * 6)), [Color("#0b0d0d")], 0.0, Vector3(0.015, 0.0045, 0.003))
		f.add_tris(f.box(Vector3(0.01, 0.009, 0.005)), Facets.xf(Vector3(0.032 * s, 0.111, 0.097)), GREEN_GLOW, 0.5, Vector3(0.005, 0.0045, 0.0025))
		f.add_tris(f.box(Vector3(0.014, 0.034, 0.024), 0.003), Facets.xf(Vector3(0.088 * s, 0.1, 0.0)), SKIN, 0.0, Vector3(0.007, 0.017, 0.012))
	return f.rng.state

static func _mirror_x(half: Array) -> Array:
	var out: Array = []
	for q in half:
		var v: Vector3 = q
		out.append(v)
		if absf(v.x) > 1e-4:
			out.append(Vector3(-v.x, v.y, v.z))
	return out

static func juno(rim: Color) -> Rig:
	var r := Rig.new(char_material(rim, 0.0, 0.0, 0.4, 4.0, 0.55))
	r.name = "Juno"
	r.height = 1.72
	r.joint("hips", "", Vector3(0, 0.92, 0))
	r.joint("spine", "hips", Vector3(0, 0.12, 0))
	r.joint("chest", "spine", Vector3(0, 0.22, 0))
	r.joint("neck", "chest", Vector3(0, 0.18, 0.01))
	r.joint("head", "neck", Vector3(0, 0.07, 0.015))
	r.joint("tail", "hips", Vector3(0, 0.02, -0.12))
	for s in [1, -1]:
		var L := "_l" if s == 1 else "_r"
		r.joint("sh" + L, "chest", Vector3(0.175 * s, 0.13, -0.01))
		r.joint("el" + L, "sh" + L, Vector3(0.02 * s, -0.28, 0))
		r.joint("wr" + L, "el" + L, Vector3(0, -0.25, 0.02))
		r.joint("hip" + L, "hips", Vector3(0.095 * s, -0.05, 0))
		r.joint("kn" + L, "hip" + L, Vector3(0, -0.42, 0.01))
		r.joint("an" + L, "kn" + L, Vector3(0, -0.41, -0.02))
	var sd := 500
	r.part("hips", sd, func(f: Facets):
		f.add_tris(f.ico(Vector3(0.15, 0.1, 0.1), 0.1), Facets.xf(Vector3(0, -0.02, 0)), TROUSERS, 0.0, Vector3(0.15, 0.1, 0.1))
		f.add_tris(f.box(Vector3(0.31, 0.04, 0.2), 0.01), Facets.xf(Vector3(0, 0.07, 0)), JACKET, 0.0, Vector3(0.15, 0.02, 0.1))
	)
	r.part("spine", sd + 1, func(f: Facets):
		f.add_tris(f.ico(Vector3(0.15, 0.13, 0.1), 0.08), Facets.xf(Vector3(0, 0.07, 0)), JACKET, 0.0, Vector3(0.15, 0.13, 0.1))
	)
	r.part("chest", sd + 2, func(f: Facets):
		f.add_tris(f.ico(Vector3(0.19, 0.17, 0.115), 0.07, 1), Facets.xf(Vector3(0, 0.06, 0)), JACKET, 0.0, Vector3(0.19, 0.17, 0.115))
		for s in [1.0, -1.0]:
			f.add_tris(f.box(Vector3(0.13, 0.035, 0.15), 0.01, 0.8), Facets.xf(Vector3(0.15 * s, 0.17, -0.01), Vector3(0, 0, -s * 18)), JACKET, 0.0, Vector3(0.065, 0.018, 0.075))
			# the jacket's front edge, piped in green
			f.add_tris(f.box(Vector3(0.008, 0.26, 0.008)), Facets.xf(Vector3(0.028 * s, 0.03, 0.118), Vector3(0, 0, s * 5)), GREEN_GLOW, 0.7, Vector3(0.004, 0.13, 0.004))
		# the high collar: plates standing round the neck
		for i in 7:
			var a := PI * (0.15 + 0.7 * i / 6.0) + PI
			var p := Vector3(cos(a) * 0.09, 0.21, -sin(a) * 0.075 - 0.005)
			f.add_tris(f.box(Vector3(0.06, 0.13, 0.012), 0.005, 0.9), Facets.xf(p, Vector3(-14 * -sin(a), -a * 180.0 / PI + 90, 0)), JACKET, 0.0, Vector3(0.03, 0.065, 0.006))
		f.add_tris(f.box(Vector3(0.006, 0.13, 0.006)), Facets.xf(Vector3(0.05, 0.22, 0.05), Vector3(0, 0, 8)), GREEN_GLOW, 0.6, Vector3(0.003, 0.065, 0.003))
		f.add_tris(f.box(Vector3(0.006, 0.13, 0.006)), Facets.xf(Vector3(-0.05, 0.22, 0.05), Vector3(0, 0, -8)), GREEN_GLOW, 0.6, Vector3(0.003, 0.065, 0.003))
	)
	r.part("tail", sd + 3, func(f: Facets):
		# the long split tail of the jacket
		for s in [1.0, -1.0]:
			f.add_tris(f.box(Vector3(0.12, 0.52, 0.014), 0.004, 0.75), Facets.xf(Vector3(0.065 * s, -0.25, 0), Vector3(6, 0, s * 3)), JACKET, 0.0, Vector3(0.06, 0.26, 0.007))
	)
	r.part("neck", sd + 4, func(f: Facets):
		f.add_tris(f.prism(0.045, 0.1, 6), Facets.xf(Vector3(0, 0.03, 0)), SKIN, 0.0, Vector3(0.045, 0.05, 0.045))
	)
	r.part("head", sd + 5, func(f: Facets):
		# a sculpted head in big planes (the same face, made properly): high forehead, a brow ridge, cheekbones, a
		# straight nose, a narrow jaw to a firm chin; the eyes are narrow dark slits under hard angled brows
		f.add_tris(f.hull(_mirror_x(JUNO_HEAD_HALF)), Facets.xf(Vector3(0, 0.1, 0)), SKIN, 0.0, Vector3(0.075, 0.11, 0.1))
		f.add_tris(f.hull(_mirror_x(JUNO_HAIR_HALF)), Facets.xf(Vector3(0, 0.1, 0)), HAIR, 0.0, Vector3(0.085, 0.12, 0.105))
		for s in [1.0, -1.0]:
			# brows: hard, angled down to the nose
			f.add_tris(f.box(Vector3(0.046, 0.011, 0.014)), Facets.xf(Vector3(0.033 * s, 0.137, 0.097), Vector3(0, s * 14, -s * 16)), HAIR, 0.0, Vector3(0.023, 0.0055, 0.007))
			# eye: a narrow dark slit with a green glint, set in the plane under the brow
			f.add_tris(f.box(Vector3(0.032, 0.0075, 0.006)), Facets.xf(Vector3(0.032 * s, 0.116, 0.093), Vector3(0, s * 14, -s * 7)), [Color("#070909")], 0.0, Vector3(0.016, 0.004, 0.003))
			f.add_tris(f.box(Vector3(0.009, 0.0075, 0.004)), Facets.xf(Vector3(0.028 * s, 0.116, 0.0965), Vector3(0, s * 14, 0)), GREEN_GLOW, 0.55, Vector3(0.0045, 0.004, 0.002))
			# ears
			f.add_tris(f.box(Vector3(0.014, 0.034, 0.024), 0.003), Facets.xf(Vector3(0.079 * s, 0.1, -0.012)), SKIN, 0.0, Vector3(0.007, 0.017, 0.012))
		# the mouth: one dark line, set straight (serious)
		f.add_tris(f.box(Vector3(0.03, 0.004, 0.004)), Facets.xf(Vector3(0, 0.041, 0.1)), [Color("#2a1712")], 0.0, Vector3(0.015, 0.002, 0.002))
		# spiky ink-black hair swept back and up: exactly the hair it had (the random stream is put back where the old
		# head left it, so not one spike moves)
		f.rng.state = _juno_old_head_rng(sd + 5)
		for i in 22:
			var a := f.rng.randf_range(-1.3, 1.3)
			var el := f.rng.randf_range(0.1, 1.0)
			var p := Vector3(sin(a) * 0.08 * (1.0 - el * 0.3), 0.13 + el * 0.08, cos(a) * 0.05 - 0.02 - el * 0.03)
			var up := 0.09 + f.rng.randf() * 0.11
			f.add_tris(f.shard(0.022 + f.rng.randf() * 0.012, up, 0.02, 4), Facets.xf(p, Vector3(-40 - el * 50, 0, -a * 35)), HAIR, 0.0, Vector3(0.025, up, 0.025))
	)
	for s in [1, -1]:
		var L := "_l" if s == 1 else "_r"
		var fs := float(s)
		r.part("sh" + L, sd + 10 + s, func(f: Facets):
			f.add_tris(f.ico(Vector3(0.06, 0.15, 0.065), 0.08), Facets.xf(Vector3(0.01 * fs, -0.13, 0)), JACKET, 0.0, Vector3(0.06, 0.15, 0.065))
		)
		r.part("el" + L, sd + 20 + s, func(f: Facets):
			f.add_tris(f.ico(Vector3(0.052, 0.135, 0.056), 0.08), Facets.xf(Vector3(0, -0.12, 0)), JACKET, 0.0, Vector3(0.052, 0.135, 0.056))
			if s == 1:
				# the Spindle: a clay bead on a braided cord, its axis along the forearm, on the outer side
				f.add_tris(f.shard(0.036, 0.05, 0.05, 8, 0.05), Facets.xf(Vector3(0.05, -0.15, 0.0)), CLAY, 0.0, Vector3(0.036, 0.05, 0.036))
				for k in 2:
					f.add_tris(f.prism(0.058, 0.01, 8), Facets.xf(Vector3(0.0, -0.09 - 0.12 * k, 0.0)), [Color("#2a2420"), Color("#3a2f27")], 0.0, Vector3(0.058, 0.005, 0.058))
				f.add_tris(f.prism(0.012, 0.11, 5), Facets.xf(Vector3(0.05, -0.15, 0.0)), GREEN_GLOW, 0.9, Vector3(0.012, 0.055, 0.012))
		)
		r.part("wr" + L, sd + 30 + s, func(f: Facets):
			f.add_tris(f.ico(Vector3(0.04, 0.055, 0.025), 0.1), Facets.xf(Vector3(0, -0.055, 0.005)), SKIN, 0.0, Vector3(0.04, 0.055, 0.025))
		)
		r.part("hip" + L, sd + 40 + s, func(f: Facets):
			f.add_tris(f.ico(Vector3(0.075, 0.22, 0.08), 0.08), Facets.xf(Vector3(0, -0.21, 0)), TROUSERS, 0.0, Vector3(0.075, 0.22, 0.08))
		)
		r.part("kn" + L, sd + 50 + s, func(f: Facets):
			f.add_tris(f.ico(Vector3(0.06, 0.21, 0.065), 0.08), Facets.xf(Vector3(0, -0.2, 0)), TROUSERS, 0.0, Vector3(0.06, 0.21, 0.065))
		)
		r.part("an" + L, sd + 60 + s, func(f: Facets):
			f.add_tris(f.box(Vector3(0.1, 0.075, 0.26), 0.01, 0.85), Facets.xf(Vector3(0, -0.035, 0.05)), SHOE, 0.0, Vector3(0.05, 0.04, 0.13))
			f.add_tris(f.box(Vector3(0.104, 0.018, 0.265)), Facets.xf(Vector3(0, -0.075, 0.05)), [Color("#c9cfc8")], 0.0, Vector3(0.05, 0.009, 0.13))
		)
	return r
