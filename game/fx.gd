## The slice's effects, driven by the sim's events. Every BRAWNSTONE power has its own look:
##   Fault Slam: a green crack races out along the deck, crystal spikes erupt along it in order, a stone wall rises
##     course by course at its end (and stands as long as the sim's wall).
##   Masonry Hurl: a crater torn out of the deck, a tumbling block with a dust trail, a shatter of chunks and grit.
##   Fortress: stone plates slam up in an arc in front, mortar light runs in the joints; letting go blasts them out
##     with a grit ring.
##   Gate Charge: a dust bow wave and brick chips off the shoulder, speed streaks behind; the door bursts apart.
##   Set in Stone: a stone palm with a white mortar flash, stones close round the hound's legs.
## Plus ink-spark hits, red lacquer chips when a coat cracks, a glint when light hits slide off, the thread.
## Chunks freeze while the sim is in hit-stop (dt = 0), like the frozen shards of the Gate A finisher.
class_name Fx
extends Node3D

var glow_im := ImmediateMesh.new()
var mix_im := ImmediateMesh.new()
var glow_mi: MeshInstance3D
var mix_mi: MeshInstance3D
var cam: Camera3D
var items: Array = []        # cards: {kind, t, life, ...}
var chunks: Array = []       # flying meshes: {mi, p, v, spin, t, life, g}
var props: Array = []        # timed meshes: spikes, walls, plates, palms: {mi, kind, t, life, ...}
var stone_mat: ShaderMaterial
var lac_mat: ShaderMaterial
var plank_mat: ShaderMaterial
var meshes: Dictionary = {}  # kind -> Array of variants
var rng := RandomNumberGenerator.new()
var hidden := false

func _init() -> void:
	name = "Fx"
	rng.seed = 99
	stone_mat = Characters.char_material(Color(1.0, 0.1, 0.36), 0.0, 0.0, 0.4, 2.0, 0.4)
	stone_mat.set_shader_parameter("rim_strength", 1.4)
	lac_mat = Characters.char_material(Color(0.15, 1.0, 0.72), 0.8, 1.0, 0.2, 3.0, 0.3)
	plank_mat = Characters.material(Color(0, 0, 0), 0.0, 0.0, 0.3)
	plank_mat.set_shader_parameter("rim_strength", 0.0)
	var gm := ShaderMaterial.new()
	gm.shader = load("res://look/shaders/glow.gdshader")
	gm.render_priority = 110
	glow_mi = _layer(glow_im, gm)
	var mm := ShaderMaterial.new()
	mm.shader = load("res://look/shaders/fx_mix.gdshader")
	mm.render_priority = 108
	mix_mi = _layer(mix_im, mm)
	_build_meshes()

func _layer(im: ImmediateMesh, m: ShaderMaterial) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = im
	mi.material_override = m
	mi.custom_aabb = AABB(Vector3(-1e3, -1e3, -1e3), Vector3(2e3, 2e3, 2e3))
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi

func _build_meshes() -> void:
	var defs := {"stone": 6, "shard": 5, "lacquer": 5, "plank": 4, "spike": 6, "block": 1, "plate": 3, "palm": 1, "ringstone": 3, "wall": 2}
	for k in defs:
		var arr: Array = []
		for v in int(defs[k]):
			var f := Facets.new(4000 + v * 7 + k.length() * 101)
			match k:
				"stone":
					var r := Vector3(f.rng.randf_range(0.14, 0.34), f.rng.randf_range(0.1, 0.24), f.rng.randf_range(0.14, 0.3))
					f.add_tris(f.hewn(r, 0.45, 0.6, 2, 0.1), Transform3D.IDENTITY, Characters.SLATE + World.DECK, 0.0, r * 0.5)
				"shard":
					var up := f.rng.randf_range(0.15, 0.4)
					f.add_tris(f.shard(f.rng.randf_range(0.05, 0.1), up, up * 0.4, 5), Transform3D.IDENTITY, Characters.CRYSTAL, 0.0, Vector3(0.1, up, 0.1), Characters.CRYSTAL_GLOW, 0.4)
				"lacquer":
					var up := f.rng.randf_range(0.06, 0.16)
					f.add_tris(f.shard(f.rng.randf_range(0.04, 0.08), up, up * 0.6, 4), Transform3D.IDENTITY, Characters.LACQUER, 0.0, Vector3(0.06, up, 0.06), Characters.RED_GLOW, 0.3)
				"plank":
					var ln := f.rng.randf_range(0.4, 1.1)
					f.add_tris(f.box(Vector3(ln, 0.06, 0.32), 0.04), Transform3D.IDENTITY, [Color("#3a2c22"), Color("#2f251e")], 0.0, Vector3(ln * 0.5, 0.03, 0.16))
				"spike":
					var h := f.rng.randf_range(0.8, 1.9)
					f.add_tris(f.shard(f.rng.randf_range(0.13, 0.24), h, 0.3, 5), Transform3D.IDENTITY, Characters.CRYSTAL, 0.0, Vector3(0.2, h, 0.2), Characters.CRYSTAL_GLOW, 0.25)
				"block":
					Characters.strata(f, Vector3(0.9, 0.8, 0.9), Vector3.ZERO, Vector3.ZERO, 2, [0])
				"plate":
					Characters.stone(f, Vector3(0.9, 1.6, 0.26), Vector3(0, 0.8, 0), Vector3(0, 0, f.rng.randf_range(-4, 4)), Characters.SLATE, 0.3)
				"palm":
					# a stone palm: a broad slab with four finger blocks, set upright
					Characters.stone(f, Vector3(1.1, 1.0, 0.3), Vector3(0, 0.6, 0), Vector3.ZERO, Characters.SLATE_WARM, 0.3)
					for i in 4:
						Characters.stone(f, Vector3(0.22, 0.55, 0.26), Vector3(-0.39 + 0.26 * i, 1.35, 0.02), Vector3(0, 0, (i - 1.5) * -5.0), Characters.SLATE, 0.3, 1.0, 0)
					Characters.stone(f, Vector3(0.24, 0.45, 0.26), Vector3(0.66, 0.6, 0.05), Vector3(0, 0, -40), Characters.SLATE, 0.3, 1.0, 0)
				"ringstone":
					Characters.stone(f, Vector3(0.36, 0.7, 0.3), Vector3(0, 0.35, 0), Vector3(0, 0, f.rng.randf_range(-8, 8)), Characters.SLATE, 0.35)
				"wall":
					for c in 3:
						Characters.strata(f, Vector3(0.8, 0.75, 2.8 - c * 0.35), Vector3(0, 0.38 + c * 0.75, 0), Vector3(0, 0, f.rng.randf_range(-3, 3)), 2, [0])
			arr.append(f.commit())
		meshes[k] = arr

func _mesh_mi(kind: String, mat: ShaderMaterial) -> MeshInstance3D:
	var arr: Array = meshes[kind]
	var mi := MeshInstance3D.new()
	mi.mesh = arr[rng.randi() % arr.size()]
	mi.material_override = mat
	add_child(mi)
	return mi

# ------------------------------------------------------------------------------------------------ spawners
func chunk(kind: String, p: Vector3, v: Vector3, life: float = 2.5) -> void:
	var mat := stone_mat
	if kind == "lacquer":
		mat = lac_mat
	elif kind == "plank":
		mat = plank_mat
	var mi := _mesh_mi(kind, mat)
	mi.position = p
	chunks.append({"mi": mi, "p": p, "v": v, "spin": Vector3(rng.randf_range(-12, 12), rng.randf_range(-12, 12), rng.randf_range(-12, 12)), "t": 0.0, "life": life, "rot": Vector3.ZERO})

func burst_chunks(kind: String, p: Vector3, n: int, speed: float, up: float, life: float = 2.5) -> void:
	for i in n:
		var a := rng.randf() * TAU
		var v := Vector3(cos(a), 0, sin(a)) * rng.randf_range(0.3, 1.0) * speed + Vector3(0, rng.randf_range(0.5, 1.0) * up, 0)
		chunk(kind, p + Vector3(rng.randf_range(-0.2, 0.2), rng.randf_range(0.0, 0.3), rng.randf_range(-0.2, 0.2)), v, life)

func card(kind: String, d: Dictionary) -> void:
	d["kind"] = kind
	d["t"] = 0.0
	items.append(d)

func dust(p: Vector3, n: int, spread: float, size: float, col: Color, life: float, v: Vector3 = Vector3.ZERO) -> void:
	for i in n:
		var a := rng.randf() * TAU
		var dir := Vector3(cos(a), rng.randf_range(0.1, 0.6), sin(a))
		card("dust", {"p": p + Vector3(cos(a), 0, sin(a)) * rng.randf() * spread * 0.3, "v": dir * spread + v, "size": size * rng.randf_range(0.6, 1.3), "col": col, "life": life * rng.randf_range(0.7, 1.2), "seed": rng.randf()})

func ring(p: Vector3, r0: float, r1: float, col: Color, life: float, glow: bool, width: float = 0.25) -> void:
	card("ring", {"p": p, "r0": r0, "r1": r1, "col": col, "life": life, "glow": glow, "w": width})

func spark(p: Vector3, n: int, length: float, col: Color, life: float, glow: bool = false) -> void:
	for i in n:
		var a := rng.randf() * TAU
		var e := rng.randf_range(-0.9, 0.9)
		var dir := Vector3(cos(a) * cos(e), sin(e), sin(a) * cos(e))
		card("streak", {"p": p, "dir": dir, "len": length * rng.randf_range(0.5, 1.2), "col": col, "life": life, "glow": glow, "w": 0.03 + rng.randf() * 0.04})

func line(a: Vector3, b: Vector3, col: Color, life: float, width: float, grow: float = 0.0, glow: bool = true) -> void:
	card("line", {"a": a, "b": b, "col": col, "life": life, "w": width, "grow": grow, "glow": glow})

func prop(kind: String, mi: MeshInstance3D, d: Dictionary) -> void:
	d["kind"] = kind
	d["mi"] = mi
	d["t"] = 0.0
	props.append(d)

# ------------------------------------------------------------------------------------------------ the sim's events
const GREEN := Color(0.3, 1.0, 0.6, 1.0)
const DUST := Color(0.055, 0.07, 0.065, 0.8)          # dark spray: the frame stays near-black
const GRIT := Color(0.12, 0.14, 0.13, 0.85)
const INKC := Color(0.02, 0.025, 0.02, 1.0)
const PAPER := Color(0.92, 0.95, 0.9, 1.0)
const RED := Color(1.0, 0.12, 0.18, 1.0)

func on_event(e: Dictionary, sim: SliceSim) -> void:
	var p: Vector3 = e.get("pos", Vector3.ZERO)
	match str(e["type"]):
		"hit":
			var heavy: bool = e.get("heavy", false)
			spark(p, 10 if heavy else 6, 0.9 if heavy else 0.55, INKC, 0.16)
			spark(p, 6 if heavy else 3, 0.7 if heavy else 0.4, PAPER, 0.12)
			if heavy:
				ring(p - Vector3(0, p.y - 0.05, 0), 0.3, 1.6, GRIT, 0.3, false, 0.18)
		"coat_crack":
			burst_chunks("lacquer", p + Vector3(0, 0.6, 0), 7, 4.0, 4.0, 1.6)
			spark(p + Vector3(0, 0.6, 0), 8, 0.8, RED, 0.2, true)
		"slide":
			line(p + Vector3(-0.3, 1.1, -0.2), p + Vector3(0.4, 0.5, 0.3), Color(0.9, 1.0, 0.95, 1.0), 0.12, 0.03, 0.0, true)
		"ko":
			burst_chunks("lacquer", p + Vector3(0, 0.6, 0), 14, 5.0, 5.0, 2.2)
			spark(p + Vector3(0, 0.6, 0), 14, 1.4, RED, 0.3, true)
		"dead":
			dust(p, 6, 1.2, 0.5, DUST, 0.8)
		"fault":
			var a: Vector3 = e["from"]
			var b: Vector3 = e["to"]
			line(a + Vector3(0, 0.03, 0), b + Vector3(0, 0.03, 0), GREEN, 1.6, 0.09, 0.15)
			line(a + Vector3(0, 0.03, 0), b + Vector3(0, 0.03, 0), Color(0.8, 1.0, 0.9, 1.0), 0.35, 0.035, 0.15)
			var n := int(a.distance_to(b) / 0.5)
			for i in n:
				var u := (i + 0.5) / maxf(1.0, float(n))
				var q := a.lerp(b, u) + Vector3(rng.randf_range(-0.35, 0.35), 0, rng.randf_range(-0.35, 0.35))
				var mi := _mesh_mi("spike", stone_mat)
				mi.position = q + Vector3(0, -2.0, 0)
				mi.rotation_degrees = Vector3(rng.randf_range(-25, 25), rng.randf_range(0, 360), rng.randf_range(-25, 25))
				prop("spike", mi, {"base": q, "t0": u * 0.15, "life": 1.3})
				if i % 2 == 0:
					dust(q, 2, 1.0, 0.45, DUST, 0.7)
			ring(a, 0.2, 2.2, GRIT, 0.35, false, 0.3)
		"wall":
			var mi := _mesh_mi("wall", stone_mat)
			var wp: Vector3 = e["pos"]
			mi.position = wp + Vector3(0, -2.4, 0)
			mi.rotation = Vector3(0, float(e["yaw"]) + PI * 0.5, 0)
			prop("wall", mi, {"base": wp, "life": 8.0})
			dust(wp, 10, 2.0, 0.7, DUST, 1.1)
		"hurl":
			var hp: Vector3 = e["from"]
			ring(hp, 0.2, 1.3, INKC, 0.5, false, 0.25)
			burst_chunks("stone", hp, 6, 2.0, 5.0, 1.4)
			dust(hp, 6, 1.2, 0.5, DUST, 0.9)
		"shatter":
			burst_chunks("stone", p, 12, 6.0, 5.0, 2.0)
			burst_chunks("shard", p, 4, 5.0, 6.0, 1.5)
			dust(p, 10, 2.5, 0.7, GRIT, 0.9)
			spark(p, 8, 1.2, PAPER, 0.15)
		"fortress_up":
			var y: float = sim.pl["yaw"]
			for i in 5:
				var a := y + (i - 2) * 0.42
				var mi := _mesh_mi("plate", stone_mat)
				prop("plate", mi, {"ang": a - y, "i": i, "life": 99.0, "out": -1.0})
			dust(p + SliceSim.fwd(y) * 1.2, 6, 1.0, 0.5, DUST, 0.6)
		"fortress_burst":
			for pr in props:
				if pr["kind"] == "plate" and float(pr["out"]) < 0.0:
					pr["out"] = 0.0
			ring(p, 0.5, 3.2, GRIT, 0.45, false, 0.4)
			ring(p, 0.5, 2.8, GREEN, 0.3, true, 0.12)
			dust(p, 12, 3.0, 0.6, GRIT, 0.8)
		"block":
			spark(p, 10, 0.7, Color(0.95, 1.0, 0.9, 1.0), 0.14, true)
			line(p + Vector3(0, -0.6, 0), p + Vector3(0, 0.6, 0), GREEN, 0.12, 0.05, 0.0, true)
		"set_in_stone":
			var y: float = sim.pl["yaw"]
			var mi := _mesh_mi("palm", stone_mat)
			prop("palm", mi, {"yaw": y, "life": 0.9})
			spark((sim.pl["pos"] as Vector3) + SliceSim.fwd(y) * 1.2 + Vector3(0, 1.5, 0), 14, 1.5, PAPER, 0.25, true)
			for k in 6:
				var a := k * TAU / 6.0
				var ms := _mesh_mi("ringstone", stone_mat)
				prop("ringstone", ms, {"centre": p, "a": a, "life": 1.9})
			ring(p, 1.4, 0.4, GRIT, 0.4, false, 0.3)
		"charge_dust":
			var y: float = e["yaw"]
			var f3 := SliceSim.fwd(y)
			var side := Vector3(f3.z, 0, -f3.x)
			for s in [1.0, -1.0]:
				dust(p + f3 * 0.9 + side * s * 0.6, 2, 0.5, 0.55, DUST, 0.6, side * s * 3.5 + f3 * 2.0)
				chunk("stone", p + f3 * 0.8 + side * s * 0.5 + Vector3(0, 1.6, 0), side * s * rng.randf_range(2.0, 4.0) + Vector3(0, 3.0, 0) + f3 * 2.0, 1.2)
			line(p + Vector3(0, 2.2, 0) - f3 * 0.6, p + Vector3(0, 2.4, 0) - f3 * 2.6, Color(0.7, 1.0, 0.85, 1.0), 0.18, 0.04, 0.0, true)
		"door_break":
			burst_chunks("stone", p, 10, 6.0, 5.0, 2.5)
			dust(p, 14, 3.0, 0.6, GRIT, 1.1, Vector3(3.0, 0, 0))
			spark(p, 16, 2.0, PAPER, 0.2, true)
		"door_clang":
			spark(p, 8, 0.6, Color(1.0, 0.9, 0.7, 1.0), 0.12, true)
		"thread":
			var a: Vector3 = (e["from"] as Vector3) + Vector3(0, 1.1, 0)
			line(a, e["to"], GREEN, 0.35, 0.03, 0.08, true)
			line(a, e["to"], Color(0.8, 1.0, 0.9, 1.0), 0.2, 0.012, 0.08, true)
		"trip":
			ring(p + Vector3(0, 0.3, 0), 0.7, 0.2, GREEN, 0.4, true, 0.05)
		"hatch_fall":
			burst_chunks("plank", p + Vector3(0, 0.1, 0), 10, 3.0, 4.0, 2.0)
			dust(p, 16, 2.0, 0.8, DUST, 1.4)
		"cover":
			pass
		"perfect_dodge":
			ring(p + Vector3(0, 0.9, 0), 0.2, 1.4, GREEN, 0.3, true, 0.05)
		"form":
			if not e.get("first", false):
				for k in 3:
					ring(p + Vector3(0, 0.5 + k * 0.9, 0), 1.4, 0.2, GREEN, 0.35 + k * 0.05, true, 0.06)
				spark(p + Vector3(0, 1.2, 0), 12, 1.4, GREEN, 0.25, true)
				dust(p, 8, 1.6, 0.6, DUST, 0.7)
		"windup":
			pass
		"sweep":
			ring(p, 0.6, 2.9, Color(0.15, 1.0, 0.72, 1.0), 0.3, true, 0.08)
			dust(p, 8, 2.5, 0.5, DUST, 0.6)
		"land":
			dust(p, 4, 0.8, 0.4, DUST, 0.5)
		# ---- the Gloss Alpha: each attack its own look
		"rear":
			# the tell: a red flare off the plates and a hiss of steam off the lacquer
			spark(p + Vector3(0, 2.2, 0), 10, 1.2, RED, 0.5, true)
			dust(p + Vector3(0, 1.6, 0), 6, 0.8, 0.6, Color(0.5, 0.12, 0.14, 0.5), 0.9, Vector3(0, 1.2, 0))
		"alpha_slam":
			# the slam: a red shock ring racing out across the deck, a ring of torn planks and lacquer, a dark grit wave
			ring(p + Vector3(0, 0.06, 0), 0.4, SliceSim.ALPHA_SLAM_R + 0.4, RED, 0.38, true, 0.12)
			ring(p + Vector3(0, 0.04, 0), 0.2, SliceSim.ALPHA_SLAM_R, INKC, 0.5, false, 0.5)
			ring(p + Vector3(0, 0.05, 0), 0.6, SliceSim.ALPHA_SLAM_R * 1.25, GRIT, 0.7, false, 0.3)
			for k in 10:
				var a := TAU * k / 10.0 + rng.randf() * 0.3
				var q := p + Vector3(cos(a), 0, sin(a)) * rng.randf_range(0.8, 2.2)
				chunk("plank", q + Vector3(0, 0.1, 0), Vector3(cos(a) * 2.0, rng.randf_range(3.0, 6.0), sin(a) * 2.0), 1.6)
			burst_chunks("lacquer", p + Vector3(0, 0.4, 0), 8, 3.0, 5.0, 1.4)
			dust(p, 8, 2.6, 0.5, DUST, 0.9)
		"scrape":
			spark(p + Vector3(0, 1.4, 0), 6, 0.9, RED, 0.4, true)
		"scrape_dust":
			# claws rake the deck: three red scores and a spray of splinters
			for k in 3:
				var o := Vector3(0, 0.03, -0.12 + 0.12 * k)
				line(p + o, p + o + Vector3(rng.randf_range(-0.9, -0.5), 0, rng.randf_range(-0.2, 0.2)), RED, 0.6, 0.03, 0.05, true)
			burst_chunks("plank", p + Vector3(0, 0.1, 0), 3, 2.0, 2.5, 0.9)
			dust(p, 3, 0.8, 0.4, DUST, 0.5)
		"rush":
			ring(p + Vector3(0, 0.05, 0), 0.4, 2.0, INKC, 0.3, false, 0.35)
			dust(p, 10, 2.2, 0.7, DUST, 0.9)
		"rush_stop":
			dust(p, 8, 1.6, 0.6, DUST, 0.8)
		"wall_crash":
			# head first into the stone: chunks of wall and lacquer, a white impact star
			burst_chunks("stone", p, 12, 4.5, 4.0, 2.0)
			burst_chunks("lacquer", p, 8, 4.0, 3.0, 1.6)
			spark(p, 16, 1.6, PAPER, 0.25)
			spark(p, 10, 1.2, RED, 0.3, true)
			ring(p - Vector3(0, p.y - 0.05, 0), 0.3, 2.4, GRIT, 0.5, false, 0.3)
		# ---- Juno: no power of his own yet, only footwork and the thread
		"move":
			var mn: String = e.get("move", "")
			var pp: Vector3 = e.get("pos", Vector3.ZERO)
			var y: float = e.get("yaw", 0.0)
			var fw := Vector3(sin(y), 0, cos(y))
			var rt := Vector3(cos(y), 0, -sin(y))
			match mn:
				"h_L1", "h_L2", "h_L3":
					# a kick: a thin ink arc where the foot travels (a full ring for the spin kick)
					var span := TAU * 0.9 if mn == "h_L3" else PI * 0.6
					var hgt := 0.95 if mn == "h_L3" else 1.15
					var sgn := -1.0 if mn == "h_L2" else 1.0
					var n := 9
					for k in n:
						var a0 := -span * 0.5 + span * k / n
						var a1 := -span * 0.5 + span * (k + 1) / n
						var q0 := pp + (fw * cos(a0) + rt * sin(a0) * sgn) * 0.85 + Vector3(0, hgt, 0)
						var q1 := pp + (fw * cos(a1) + rt * sin(a1) * sgn) * 0.85 + Vector3(0, hgt, 0)
						line(q0, q1, PAPER if k > n / 2 else INKC, 0.14 + 0.012 * k, 0.025 + 0.004 * k, 0.0, false)
				"h_H":
					# the shoulder barge: speed streaks behind him and a grit puff
					for k in 5:
						var o := rt * rng.randf_range(-0.3, 0.3) + Vector3(0, rng.randf_range(0.6, 1.5), 0)
						line(pp + o - fw * 0.2, pp + o - fw * 1.4, PAPER, 0.25, 0.02, 0.0, false)
					dust(pp, 4, 1.0, 0.4, DUST, 0.5)
				"h_P2":
					# Spindle Shield: the thread wound into a spinning disc on his forearm
					for k in 3:
						ring(pp + fw * 0.45 + Vector3(0, 1.15, 0), 0.15 + k * 0.12, 0.55 + k * 0.08, GREEN, 0.6, true, 0.03)
				"h_P3":
					# Trip Line: the thread snapped taut along the deck in front of him
					line(pp + fw * 0.4 - rt * 1.4 + Vector3(0, 0.15, 0), pp + fw * 0.6 + rt * 1.4 + Vector3(0, 0.15, 0), GREEN, 0.5, 0.025, 0.1, true)
					line(pp + fw * 0.4 - rt * 1.4 + Vector3(0, 0.15, 0), pp + fw * 0.6 + rt * 1.4 + Vector3(0, 0.15, 0), Color(0.8, 1.0, 0.9, 1.0), 0.3, 0.01, 0.1, true)

# ------------------------------------------------------------------------------------------------ per frame
func update(dt: float, sim: SliceSim, brawn: Rig) -> void:
	var cp := cam.global_position
	for c in chunks:
		var mi: MeshInstance3D = c["mi"]
		c["t"] = float(c["t"]) + dt
		var v: Vector3 = c["v"]
		var p: Vector3 = c["p"]
		v.y -= 14.0 * dt
		p += v * dt
		if p.y < 0.05 and v.y < 0.0:
			p.y = 0.05
			v = Vector3(v.x * 0.4, -v.y * 0.25, v.z * 0.4)
			c["spin"] = (c["spin"] as Vector3) * 0.4
		c["v"] = v; c["p"] = p
		c["rot"] = (c["rot"] as Vector3) + (c["spin"] as Vector3) * dt
		mi.position = p
		mi.rotation = c["rot"]
		var k := 1.0 - clampf((float(c["t"]) - float(c["life"]) + 0.3) / 0.3, 0.0, 1.0)
		mi.scale = Vector3.ONE * maxf(k, 0.01)
	_expire(chunks)
	for pr in props:
		pr["t"] = float(pr["t"]) + dt
		_prop(pr, sim, brawn)
	_expire(props)
	glow_im.clear_surfaces()
	mix_im.clear_surfaces()
	var gl := []
	var mx := []
	for it in items:
		it["t"] = float(it["t"]) + dt
		var u: float = float(it["t"]) / maxf(float(it["life"]), 1e-3)
		var glow: bool = it.get("glow", false)
		var col: Color = it["col"] if it.has("col") else DUST
		match str(it["kind"]):
			"dust":
				var v: Vector3 = it["v"]
				it["p"] = (it["p"] as Vector3) + v * dt
				it["v"] = v * pow(0.08, dt) + Vector3(0, 0.3, 0) * dt
				var s: float = float(it["size"]) * (0.6 + u * 0.9)
				var c2 := col
				# no dust in the lens: cards fade out as they near the camera
				c2.a *= (1.0 - u * u) * smoothstep(1.0, 3.0, (it["p"] as Vector3).distance_to(cp) - s)
				mx.append(["dab", it["p"], s, c2, float(it["seed"])])
			"ring":
				var r := lerpf(float(it["r0"]), float(it["r1"]), 1.0 - pow(1.0 - u, 2.0))
				var c2 := col
				c2.a *= 1.0 - u
				(gl if glow else mx).append(["ring", it["p"], r, c2, float(it["w"]) * (1.0 - u * 0.6)])
			"streak":
				var p0: Vector3 = it["p"]
				var dir: Vector3 = it["dir"]
				var a := p0 + dir * float(it["len"]) * u * 0.6
				var b := p0 + dir * float(it["len"]) * (0.25 + u)
				var c2 := col
				c2.a *= 1.0 - u
				(gl if glow else mx).append(["line", a, b, c2, float(it["w"]) * (1.0 - u)])
			"line":
				var g := clampf(float(it["t"]) / maxf(float(it["grow"]), 1e-3), 0.0, 1.0) if float(it["grow"]) > 0.0 else 1.0
				var a: Vector3 = it["a"]
				var b: Vector3 = a.lerp(it["b"], g)
				var c2 := col
				c2.a *= 1.0 - smoothstep(0.5, 1.0, u)
				(gl if glow else mx).append(["line", a, b, c2, float(it["w"])])
	items = items.filter(func(it): return float(it["t"]) < float(it["life"]))
	glow_mi.visible = not hidden
	mix_mi.visible = not hidden
	_draw(glow_im, gl, cp)
	_draw(mix_im, mx, cp)

func _expire(arr: Array) -> void:
	var i := arr.size() - 1
	while i >= 0:
		var d: Dictionary = arr[i]
		if float(d["t"]) >= float(d["life"]):
			(d["mi"] as MeshInstance3D).queue_free()
			arr.remove_at(i)
		i -= 1

func _prop(pr: Dictionary, sim: SliceSim, brawn: Rig) -> void:
	var mi: MeshInstance3D = pr["mi"]
	var t: float = pr["t"]
	match str(pr["kind"]):
		"spike":
			var u := clampf((t - float(pr["t0"])) / 0.1, 0.0, 1.0)
			var sink := clampf((t - 0.9) / 0.4, 0.0, 1.0)
			mi.visible = u > 0.0
			mi.position = (pr["base"] as Vector3) + Vector3(0, -1.9 * (1.0 - Rig.ease_k(u, "out")) - 2.0 * sink * sink, 0)
		"wall":
			# course by course: each 0.75 m bed in turn
			var u := clampf(t / 0.3, 0.0, 1.0)
			var steps := floorf(u * 3.0 + 0.999) / 3.0
			var sink := clampf((t - float(pr["life"]) + 0.6) / 0.6, 0.0, 1.0)
			mi.position = (pr["base"] as Vector3) + Vector3(0, -2.4 * (1.0 - steps) - 2.4 * sink, 0)
		"plate":
			var y: float = sim.pl["yaw"]
			var bp: Vector3 = sim.pl["pos"]
			var a := y + float(pr["ang"])
			var out := float(pr["out"])
			if out < 0.0 and sim.pl["move"] != "b_P3":
				pr["out"] = 0.0
				out = 0.0
			var u := clampf(t / 0.1, 0.0, 1.0)
			var rad := 1.35
			if out >= 0.0:
				out += 1.0 / 60.0
				pr["out"] = out
				rad += out * 9.0
				if out > 0.5:
					pr["life"] = 0.0
			mi.position = bp + SliceSim.fwd(a) * rad + Vector3(0, -1.7 * (1.0 - u) + (out * 3.0 - out * out * 6.0 if out >= 0.0 else 0.0), 0)
			mi.rotation = Vector3(-0.15 - out * 4.0, a, 0)
		"palm":
			var y: float = pr["yaw"]
			var bp: Vector3 = sim.pl["pos"]
			var u := clampf(t / 0.08, 0.0, 1.0)
			var sink := clampf((t - 0.6) / 0.3, 0.0, 1.0)
			mi.position = bp + SliceSim.fwd(y) * 1.5 + Vector3(0, -1.6 * (1.0 - u) - 2.0 * sink, 0)
			mi.rotation = Vector3(-0.25, y, 0)
		"ringstone":
			var c: Vector3 = pr["centre"]
			var u := clampf(t / 0.12, 0.0, 1.0)
			var sink := clampf((t - 1.5) / 0.4, 0.0, 1.0)
			var a: float = pr["a"]
			mi.position = c + Vector3(cos(a), 0, sin(a)) * lerpf(0.9, 0.5, u) + Vector3(0, -0.8 * (1.0 - u) - 0.9 * sink, 0)
			mi.rotation = Vector3(0, -a, (0.3 if u >= 1.0 else 0.0))

## camera-facing strips and dabs, flat rings on the deck
func _draw(im: ImmediateMesh, list: Array, cp: Vector3) -> void:
	if list.is_empty():
		return
	im.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for d in list:
		match str(d[0]):
			"line":
				_strip(im, d[1], d[2], d[4], d[3], cp)
			"dab":
				var p: Vector3 = d[1]
				var s: float = d[2]
				var view := (cp - p).normalized()
				var r := view.cross(Vector3.UP).normalized() * s
				var u := r.cross(view).normalized() * s
				_quad(im, p - r - u, p + r - u, p + r + u, p - r + u, d[3], 1.0, float(d[4]))
			"ring":
				var c: Vector3 = d[1]
				var rr: float = d[2]
				var w: float = d[4]
				var n := 28
				for i in n:
					var a0 := TAU * i / n
					var a1 := TAU * (i + 1) / n
					var o0 := Vector3(cos(a0), 0, sin(a0)); var o1 := Vector3(cos(a1), 0, sin(a1))
					_quad(im, c + o0 * (rr - w), c + o1 * (rr - w), c + o1 * (rr + w), c + o0 * (rr + w), d[3], 0.0, float(i) * 0.37)
	im.surface_end()

func _strip(im: ImmediateMesh, a: Vector3, b: Vector3, w: float, col: Color, cp: Vector3) -> void:
	var dir := (b - a)
	if dir.length() < 1e-4:
		# a line that has not grown yet: a degenerate quad, so the surface is never left without vertices
		_quad(im, a, a, a, a, Color(col, 0.0), 0.0, 0.0)
		return
	var side := dir.normalized().cross((cp - a).normalized()).normalized() * w
	_quad(im, a - side, b - side, b + side, a + side, col, 0.0, a.x * 0.13)

func _quad(im: ImmediateMesh, a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color, rnd: float, seed_v: float) -> void:
	var uvs := [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]
	var ps := [a, b, c, d]
	for k in [0, 1, 2, 0, 2, 3]:
		im.surface_set_color(col)
		im.surface_set_uv(uvs[k])
		im.surface_set_uv2(Vector2(rnd, seed_v))
		im.surface_add_vertex(ps[k])
