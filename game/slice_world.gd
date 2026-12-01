## The slice's set, built in code like the Gate A deck (look/world.gd) and in the same materials: deck A (the open car
## deck: containers, the superstructure astern), the rotten hold hatch across its full width, the winch with its lever,
## a derrick holding the steel cover over the hatch, the bulkhead with the jammed cargo door, and deck B (the
## forecastle) where the Gloss Alpha waits. Layout constants come from SliceSim so the art and the logic agree.
class_name SliceWorld
extends Node3D

var set_mat: ShaderMaterial
var far_mat: ShaderMaterial
var deck_mat: ShaderMaterial
var door_mat: ShaderMaterial
var sea_mat: ShaderMaterial
var hatch_whole: MeshInstance3D
var hatch_broken: MeshInstance3D
var cover: MeshInstance3D
var lever: Node3D
var door: MeshInstance3D
var door_bits: Array = []

func _init() -> void:
	name = "SliceWorld"
	set_mat = Characters.material(Color(0, 0, 0), 0.0, 0.0, 0.38)
	set_mat.set_shader_parameter("rim_strength", 0.0)
	set_mat.set_shader_parameter("edge_strength", 0.25)
	set_mat.set_shader_parameter("stroke_scale", 1.4)
	far_mat = Characters.material(Color(0, 0, 0), 0.0, 0.0, 0.2)
	far_mat.set_shader_parameter("rim_strength", 0.0)
	far_mat.set_shader_parameter("edge_strength", 0.0)
	far_mat.set_shader_parameter("stroke_scale", 0.3)
	deck_mat = set_mat.duplicate() as ShaderMaterial
	deck_mat.set_shader_parameter("sheen", 0.9)
	deck_mat.set_shader_parameter("sheen_graze", 1.0)
	deck_mat.set_shader_parameter("stroke_scale", 0.9)
	build()

func _mesh(f: Facets, m: ShaderMaterial, n: String, parent: Node3D = null) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = f.commit()
	mi.material_override = m
	mi.name = n
	(parent if parent else self).add_child(mi)
	return mi

func build() -> void:
	var hx0 := SliceSim.HATCH.position.x
	var hx1 := SliceSim.HATCH.end.x
	var bx := SliceSim.BULKHEAD_X
	# decks (plates; the hatch opening left out of deck A)
	var f := Facets.new(11)
	var x := -11.0
	while x < SliceSim.X_MAX + 0.4:
		for iz in 6:
			var z := -4.5 + iz * 1.5 + 0.75
			var cx := x + 1.0
			if cx > hx0 - 1.0 and cx < hx1 + 1.0:
				continue
			var pal := World.DECK
			if absf(absf(z) - 3.0) < 0.5:
				pal = World.RED_PAINT
			f.add_tris(f.box(Vector3(1.98, 0.2, 1.48)), Facets.xf(Vector3(cx, -0.1 + f.rng.randf_range(-0.004, 0.004), z)), pal, 0.0, Vector3(1, 0.1, 0.75))
		x += 2.0
	# the deck either side of the hatch opening, cut to its edges
	for span in [[hx0 - 0.6, hx0], [hx1, hx1 + 1.4]]:
		var w: float = span[1] - span[0]
		for iz in 6:
			var z := -4.5 + iz * 1.5 + 0.75
			f.add_tris(f.box(Vector3(w - 0.02, 0.2, 1.48)), Facets.xf(Vector3((span[0] + span[1]) * 0.5, -0.1, z)), World.DECK, 0.0, Vector3(w * 0.5, 0.1, 0.75))
	_mesh(f, deck_mat, "Decks")
	f = Facets.new(12)
	var length := SliceSim.X_MAX - (-11.0) + 0.6
	var mid := (SliceSim.X_MAX - 11.0) * 0.5
	for s in [1.0, -1.0]:
		f.add_tris(f.box(Vector3(length, 1.15, 0.18)), Facets.xf(Vector3(mid, 0.57, 4.62 * s)), World.STEEL, 0.0, Vector3(length * 0.5, 0.6, 0.1))
		f.add_tris(f.box(Vector3(length, 0.08, 0.34)), Facets.xf(Vector3(mid, 1.18, 4.6 * s)), World.TEAL_PAINT, 0.0, Vector3(length * 0.5, 0.04, 0.17))
		for i in int(length / 1.5):
			f.add_tris(f.box(Vector3(0.12, 1.1, 0.22)), Facets.xf(Vector3(-10.5 + i * 1.5, 0.55, 4.45 * s)), World.STEEL, 0.0, Vector3(0.06, 0.55, 0.11))
		f.add_tris(f.box(Vector3(length + 2.0, 3.4, 0.3)), Facets.xf(Vector3(mid, -1.7, 4.75 * s)), World.RED_PAINT, 0.0, Vector3(length * 0.5, 1.7, 0.15))
	f.add_tris(f.box(Vector3(0.3, 3.4, 9.8)), Facets.xf(Vector3(SliceSim.X_MAX + 0.8, -1.7, 0)), World.RED_PAINT, 0.0, Vector3(0.15, 1.7, 4.9))
	# the hold below the hatch: a dark well
	f.add_tris(f.box(Vector3(hx1 - hx0, 0.1, 8.8)), Facets.xf(Vector3((hx0 + hx1) * 0.5, -2.6, 0)), [Color("#050707")], 0.0, Vector3(1.1, 0.05, 4.4))
	for s in [1.0, -1.0]:
		f.add_tris(f.box(Vector3(0.12, 2.6, 8.8)), Facets.xf(Vector3(hx0 + 0.06 if s > 0 else hx1 - 0.06, -1.3, 0)), World.STEEL, 0.0, Vector3(0.06, 1.3, 4.4))
	# hatch coaming
	for s in [1.0, -1.0]:
		f.add_tris(f.box(Vector3(0.16, 0.22, 8.8)), Facets.xf(Vector3(hx0 - 0.08 if s > 0 else hx1 + 0.08, 0.05, 0)), World.TEAL_PAINT, 0.0, Vector3(0.08, 0.11, 4.4))
	# bow rail on deck B
	for i in 9:
		f.add_tris(f.prism(0.035, 1.1, 5), Facets.xf(Vector3(SliceSim.X_MAX + 0.4, 0.55, -4.0 + i)), World.STEEL, 0.0, Vector3(0.035, 0.55, 0.035))
	for h in [0.5, 1.05]:
		f.add_tris(f.box(Vector3(0.06, 0.06, 9.2)), Facets.xf(Vector3(SliceSim.X_MAX + 0.4, h, 0)), World.TEAL_PAINT, 0.0, Vector3(0.03, 0.03, 4.6))
	# containers (deck A), as the sim's obstacles
	for c in [[Vector3(-5.2, 1.3, -3.15), World.RUST], [Vector3(-5.2, 3.9, -3.15), World.TEAL_PAINT], [Vector3(-1.0, 1.3, -3.2), World.TEAL_PAINT]]:
		var p: Vector3 = c[0]
		f.add_tris(f.box(Vector3(6.0, 2.55, 2.4)), Facets.xf(p), c[1], 0.0, Vector3(3, 1.3, 1.2))
		for i in 13:
			f.add_tris(f.box(Vector3(0.06, 2.4, 0.04)), Facets.xf(p + Vector3(-2.8 + i * 0.47, 0, 1.22)), c[1], 0.0, Vector3(0.03, 1.2, 0.02))
	# the winch (its lever is its own node)
	var wr: Rect2 = SliceSim.OBST[2]
	var wc := Vector3(wr.get_center().x, 0, wr.get_center().y)
	f.add_tris(f.box(Vector3(wr.size.x, 0.9, wr.size.y)), Facets.xf(wc + Vector3(0, 0.45, 0)), World.RED_PAINT, 0.0, Vector3(wr.size.x * 0.5, 0.45, wr.size.y * 0.5))
	f.add_tris(f.prism(0.4, 1.4, 9), Facets.xf(wc + Vector3(0, 1.05, 0), Vector3(90, 0, 0)), World.STEEL, 0.0, Vector3(0.4, 0.7, 0.4))
	# the derrick over the hatch: a post on the winch side and a boom across, with the cover's chains
	f.add_tris(f.prism(0.16, 6.0, 7), Facets.xf(Vector3((hx0 + hx1) * 0.5, 3.0, 4.15)), World.STEEL, 0.0, Vector3(0.16, 3.0, 0.16))
	f.add_tris(f.box(Vector3(0.22, 0.26, 8.4)), Facets.xf(Vector3((hx0 + hx1) * 0.5, 5.9, 0.0)), World.TEAL_PAINT, 0.0, Vector3(0.11, 0.13, 4.2))
	# the bulkhead with the cargo door's frame
	var bt := SliceSim.BULKHEAD_T
	var dz := SliceSim.DOOR_Z
	for s in [1.0, -1.0]:
		var w := 4.6 - dz
		f.add_tris(f.box(Vector3(bt, 4.0, w)), Facets.xf(Vector3(bx + bt * 0.5, 2.0, s * (dz + w * 0.5))), World.STEEL, 0.0, Vector3(bt * 0.5, 2.0, w * 0.5))
		f.add_tris(f.box(Vector3(bt + 0.16, 3.4, 0.2)), Facets.xf(Vector3(bx + bt * 0.5, 1.7, s * (dz + 0.1))), World.TEAL_PAINT, 0.0, Vector3(0.2, 1.7, 0.1))
	f.add_tris(f.box(Vector3(bt, 0.6, dz * 2.0)), Facets.xf(Vector3(bx + bt * 0.5, 3.7, 0)), World.STEEL, 0.0, Vector3(bt * 0.5, 0.3, dz))
	f.add_tris(f.box(Vector3(bt + 0.16, 0.2, dz * 2.0 + 0.4)), Facets.xf(Vector3(bx + bt * 0.5, 3.4, 0)), World.TEAL_PAINT, 0.0, Vector3(0.2, 0.1, dz + 0.2))
	# superstructure astern with its windows, a funnel
	f.add_tris(f.box(Vector3(4.4, 7.0, 9.6)), Facets.xf(Vector3(-13.2, 3.5, 0)), World.STEEL, 0.0, Vector3(2.2, 3.5, 4.8))
	f.add_tris(f.box(Vector3(3.6, 2.2, 7.6)), Facets.xf(Vector3(-13.6, 8.1, 0)), World.STEEL, 0.0, Vector3(1.8, 1.1, 3.8))
	f.add_tris(f.prism(0.9, 4.0, 8, 0.85), Facets.xf(Vector3(-14.2, 10.8, 0)), World.RED_PAINT, 0.0, Vector3(0.9, 2.0, 0.9))
	# deck B: a mast and a capstan
	f.add_tris(f.prism(0.22, 9.0, 8), Facets.xf(Vector3(24.5, 4.5, -3.4)), World.STEEL, 0.0, Vector3(0.22, 4.5, 0.22))
	f.add_tris(f.prism(0.5, 0.7, 9, 0.8), Facets.xf(Vector3(25.5, 0.35, 3.3)), World.STEEL, 0.0, Vector3(0.5, 0.35, 0.5))
	_mesh(f, set_mat, "Set")
	f = Facets.new(13)
	for row in 3:
		for i in 7:
			if f.rng.randf() < 0.3:
				continue
			f.add_tris(f.box(Vector3(0.05, 0.55, 0.8)), Facets.xf(Vector3(-10.98, 1.6 + row * 1.9, -3.6 + i * 1.2)), World.WINDOW, 0.3, Vector3(0.03, 0.28, 0.4))
	_mesh(f, set_mat, "Windows")

	# the rotten hatch: warped planks over the hold, and its broken state (a ragged hole)
	var rot_pal := [Color("#3a2c22"), Color("#2f251e"), Color("#45342a"), Color("#261e19")]
	for broken in [false, true]:
		f = Facets.new(20)
		var n := int((SliceSim.HATCH.size.y) / 0.44)
		for i in n:
			var z := SliceSim.HATCH.position.y + 0.22 + i * 0.44
			if broken and absf(z) < 2.2 and f.rng.randf() < 0.8:
				# splintered stubs at the hole's edges
				for s in [1.0, -1.0]:
					var ln := f.rng.randf_range(0.15, 0.5)
					f.add_tris(f.box(Vector3(ln, 0.07, 0.4)), Facets.xf(Vector3((hx0 if s > 0 else hx1) + s * ln * 0.5, -0.03, z), Vector3(0, 0, s * f.rng.randf_range(-25, -8))), rot_pal, 0.0, Vector3(ln * 0.5, 0.035, 0.2))
				continue
			f.add_tris(f.box(Vector3(hx1 - hx0, 0.07, 0.4)), Facets.xf(Vector3((hx0 + hx1) * 0.5, -0.04 + f.rng.randf_range(-0.02, 0.01), z), Vector3(f.rng.randf_range(-1.5, 1.5), 0, f.rng.randf_range(-1.2, 1.2))), rot_pal, 0.0, Vector3((hx1 - hx0) * 0.5, 0.035, 0.2))
		var mi := _mesh(f, set_mat, "HatchBroken" if broken else "Hatch")
		if broken:
			hatch_broken = mi
			mi.visible = false
		else:
			hatch_whole = mi
	# the steel cover, up on the derrick until the lever drops it
	f = Facets.new(21)
	f.add_tris(f.box(Vector3(hx1 - hx0 + 0.5, 0.12, 8.9)), Facets.xf(Vector3.ZERO), World.STEEL, 0.0, Vector3((hx1 - hx0) * 0.5 + 0.25, 0.06, 4.45))
	for i in 5:
		f.add_tris(f.box(Vector3(hx1 - hx0 + 0.5, 0.06, 0.12)), Facets.xf(Vector3(0, 0.08, -3.6 + i * 1.8)), World.TEAL_PAINT, 0.0, Vector3((hx1 - hx0) * 0.5, 0.03, 0.06))
	cover = _mesh(f, set_mat, "Cover")
	cover.position = Vector3((hx0 + hx1) * 0.5, 5.4, 0)
	# the lever on the winch
	lever = Node3D.new()
	lever.position = SliceSim.LEVER + Vector3(0, 0.9, 0)
	add_child(lever)
	f = Facets.new(22)
	f.add_tris(f.box(Vector3(0.08, 1.0, 0.08)), Facets.xf(Vector3(0, 0.5, 0)), World.STEEL, 0.0, Vector3(0.04, 0.5, 0.04))
	f.add_tris(f.box(Vector3(0.14, 0.14, 0.14)), Facets.xf(Vector3(0, 1.0, 0)), [Color("#c9ff3a")], 0.6, Vector3(0.07, 0.07, 0.07))
	_mesh(f, set_mat, "Lever", lever)
	lever.rotation_degrees = Vector3(0, 0, 35)
	# the cargo door: four plates, so it can come apart
	var dmat := set_mat.duplicate() as ShaderMaterial
	dmat.set_shader_parameter("ink_subject", true)
	door_mat = dmat
	for k in 4:
		f = Facets.new(30 + k)
		var hz := dz * 0.5
		var hy := 1.6
		var oz := -dz * 0.5 + (k % 2) * dz
		var oy := 0.8 + (k / 2) * 1.6
		f.add_tris(f.box(Vector3(0.14, hy - 0.02, hz * 2.0 - 0.02)), Facets.xf(Vector3.ZERO), World.RED_PAINT, 0.0, Vector3(0.07, hy * 0.5, hz))
		f.add_tris(f.box(Vector3(0.18, 0.1, hz * 2.0 - 0.1)), Facets.xf(Vector3(0, 0.3, 0)), World.STEEL, 0.0, Vector3(0.09, 0.05, hz))
		var mi := _mesh(f, dmat, "Door%d" % k)
		mi.position = Vector3(bx + 0.1, oy, oz)
		door_bits.append({"mi": mi, "rest": mi.position, "v": Vector3(6.0 + k, 3.0 + 1.5 * (k / 2), (k % 2 - 0.5) * 6.0), "spin": Vector3(4 - k, 6, k * 2 - 3)})

	# the far harbour and the sea (as Gate A)
	f = Facets.new(14)
	for i in 26:
		var dist := 60.0 + (i % 3) * 40.0 + f.rng.randf() * 20.0
		var ang := deg_to_rad(-150.0 + i * 11.0 + f.rng.randf() * 5.0)
		var p := Vector3(cos(ang) * dist, 0.0, sin(ang) * dist)
		var h := 4.0 + f.rng.randf() * 14.0
		f.add_tris(f.box(Vector3(6.0 + f.rng.randf() * 10.0, h, 6.0)), Facets.xf(p + Vector3(0, h * 0.5 - 2.0, 0), Vector3(0, f.rng.randf() * 90.0, 0)), World.FAR, 0.0, Vector3(5, h * 0.5, 3))
	for i in 9:
		var ang := deg_to_rad(-170.0 + i * 40.0)
		f.add_tris(f.ico(Vector3(70, 26, 40), 0.25, 0, 0.3), Facets.xf(Vector3(cos(ang) * 230.0, -6.0, sin(ang) * 230.0)), World.FAR, 0.0, Vector3(70, 26, 40))
	_mesh(f, far_mat, "Harbour")
	f = Facets.new(15)
	for i in 40:
		var dist := 60.0 + f.rng.randf() * 90.0
		var ang := deg_to_rad(-150.0 + f.rng.randf() * 300.0)
		f.add_tris(f.box(Vector3(0.5, 0.35, 0.5)), Facets.xf(Vector3(cos(ang) * dist, f.rng.randf() * 10.0, sin(ang) * dist)), [Color("#ffd49a"), Color("#b8ffd8"), Color("#ff3a3a")], 0.9, Vector3(0.25, 0.18, 0.25))
	_mesh(f, far_mat, "HarbourLights")
	var sea := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(440, 440)
	pm.subdivide_width = 150
	pm.subdivide_depth = 150
	sea.mesh = pm
	var sm := ShaderMaterial.new()
	sm.shader = load("res://look/shaders/sea.gdshader")
	sm.set_shader_parameter("sheen", 0.8)
	sm.set_shader_parameter("rim_strength", 0.0)
	# the sea mirrors the key light only at a low angle too: seen from the high fight camera, its mirror spots were
	# white blotches over the rail
	sm.set_shader_parameter("sheen_graze", 1.0)
	sea.material_override = sm
	sea_mat = sm
	sea.position = Vector3(8, -2.6, 0)
	sea.extra_cull_margin = 4.0
	add_child(sea)

## the set's moving parts, from the sim's state (t = seconds since the event, or -1)
func update(sim: SliceSim, cover_t: float, door_t: float, lever_t: float) -> void:
	hatch_broken.visible = sim.hatch_holes > 0 and not sim.cover_down
	hatch_whole.visible = not hatch_broken.visible
	var hxm := (SliceSim.HATCH.position.x + SliceSim.HATCH.end.x) * 0.5
	if sim.cover_down:
		var u := clampf(cover_t / 0.45, 0.0, 1.0) if cover_t >= 0.0 else 1.0
		cover.position = Vector3(hxm, lerpf(5.4, 0.06, u * u), 0)
		cover.rotation_degrees = Vector3(0, 0, sin(u * PI) * 4.0)
	else:
		cover.position = Vector3(hxm, 5.4, 0)
	var lu := clampf(lever_t / 0.2, 0.0, 1.0) if lever_t >= 0.0 else (1.0 if sim.lever_pulled else 0.0)
	lever.rotation_degrees = Vector3(0, 0, lerpf(35.0, -40.0, lu))
	for b in door_bits:
		var mi: MeshInstance3D = b["mi"]
		if not sim.door_broken:
			mi.position = b["rest"]
			mi.rotation = Vector3.ZERO
			mi.visible = true
			continue
		var tt := maxf(door_t, 0.0) if door_t >= 0.0 else 3.0
		var p: Vector3 = (b["rest"] as Vector3) + (b["v"] as Vector3) * tt + Vector3(0, -11.0, 0) * tt * tt * 0.5
		if p.y < 0.1:
			p.y = 0.1
			mi.rotation = Vector3(0, (b["spin"] as Vector3).y * 0.3, PI * 0.5)
		else:
			mi.rotation = (b["spin"] as Vector3) * tt
		mi.position = p
