## The Gate A set: 24 m of a ferry's open car deck at night in a storm. Faceted steel plates with painted strokes,
## bulwarks with ribs, a bow rail, a superstructure with lit windows and a funnel, container stacks, bollards, a winch,
## a lifeboat; the faceted sea all round; a distant harbour in haze planes. Everything is code, nothing imported.
class_name World
extends Node3D

const DECK := [Color("#1d2725"), Color("#232e2b"), Color("#283330"), Color("#1a2220")]
const STEEL := [Color("#222a29"), Color("#2b3432"), Color("#1c2322"), Color("#30393a")]
const RUST := [Color("#3a2620"), Color("#4a2c22"), Color("#2e2220")]
const RED_PAINT := [Color("#5c1518"), Color("#6e1b1d"), Color("#4d1214")]
const TEAL_PAINT := [Color("#122a28"), Color("#163432"), Color("#0e2522")]
const WINDOW := [Color("#7fd8b0"), Color("#62c49a")]
const FAR := [Color("#0e1716"), Color("#121d1b"), Color("#0b1312")]

var set_mat: ShaderMaterial
var far_mat: ShaderMaterial

func _init() -> void:
	name = "World"
	set_mat = Characters.material(Color(0, 0, 0), 0.0, 0.0, 0.38)
	set_mat.set_shader_parameter("rim_strength", 0.0)
	set_mat.set_shader_parameter("edge_strength", 0.25)
	set_mat.set_shader_parameter("stroke_scale", 1.4)
	far_mat = Characters.material(Color(0, 0, 0), 0.0, 0.0, 0.2)
	far_mat.set_shader_parameter("rim_strength", 0.0)
	far_mat.set_shader_parameter("edge_strength", 0.0)
	far_mat.set_shader_parameter("stroke_scale", 0.3)
	build()

func _mesh(f: Facets, m: ShaderMaterial, n: String) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = f.commit()
	mi.material_override = m
	mi.name = n
	add_child(mi)
	return mi

func build() -> void:
	# deck plates (the wet sheen is on its own material)
	var deck_mat := set_mat.duplicate() as ShaderMaterial
	deck_mat.set_shader_parameter("sheen", 0.9)
	deck_mat.set_shader_parameter("stroke_scale", 0.9)
	var f := Facets.new(11)
	for ix in 12:
		for iz in 6:
			var x := -11.0 + ix * 2.0 + 1.0
			var z := -4.5 + iz * 1.5 + 0.75
			var pal := DECK
			if absf(absf(z) - 3.0) < 0.5:
				pal = RED_PAINT
			f.add_tris(f.box(Vector3(1.98, 0.2, 1.48)), Facets.xf(Vector3(x, -0.1 + f.rng.randf_range(-0.004, 0.004), z)), pal, 0.0, Vector3(1, 0.1, 0.75))
	_mesh(f, deck_mat, "Deck")
	f = Facets.new(12)
	# bulwarks with ribs
	for s in [1.0, -1.0]:
		f.add_tris(f.box(Vector3(24.0, 1.15, 0.18)), Facets.xf(Vector3(1.0, 0.57, 4.62 * s)), STEEL, 0.0, Vector3(12, 0.6, 0.1))
		f.add_tris(f.box(Vector3(24.0, 0.08, 0.34)), Facets.xf(Vector3(1.0, 1.18, 4.6 * s)), TEAL_PAINT, 0.0, Vector3(12, 0.04, 0.17))
		for i in 16:
			f.add_tris(f.box(Vector3(0.12, 1.1, 0.22)), Facets.xf(Vector3(-10.5 + i * 1.5, 0.55, 4.45 * s)), STEEL, 0.0, Vector3(0.06, 0.55, 0.11))
	# the hull below the deck edge, so the deck never floats over the sea
	for s in [1.0, -1.0]:
		f.add_tris(f.box(Vector3(26.0, 3.4, 0.3)), Facets.xf(Vector3(0.0, -1.7, 4.75 * s)), RED_PAINT, 0.0, Vector3(13, 1.7, 0.15))
	f.add_tris(f.box(Vector3(0.3, 3.4, 9.8)), Facets.xf(Vector3(13.1, -1.7, 0)), RED_PAINT, 0.0, Vector3(0.15, 1.7, 4.9))
	# bow rail
	for i in 9:
		f.add_tris(f.prism(0.035, 1.1, 5), Facets.xf(Vector3(13.0, 0.55, -4.0 + i)), STEEL, 0.0, Vector3(0.035, 0.55, 0.035))
	for h in [0.5, 1.05]:
		f.add_tris(f.box(Vector3(0.06, 0.06, 9.2)), Facets.xf(Vector3(13.0, h, 0)), TEAL_PAINT, 0.0, Vector3(0.03, 0.03, 4.6))
	# bollards and a winch
	for s in [1.0, -1.0]:
		for k in 2:
			f.add_tris(f.prism(0.18, 0.55, 7), Facets.xf(Vector3(8.5 + k * 0.6, 0.27, 3.7 * s)), STEEL, 0.0, Vector3(0.18, 0.27, 0.18))
			f.add_tris(f.prism(0.24, 0.06, 7), Facets.xf(Vector3(8.5 + k * 0.6, 0.57, 3.7 * s)), STEEL, 0.0, Vector3(0.24, 0.03, 0.24))
	f.add_tris(f.box(Vector3(1.6, 0.9, 1.1)), Facets.xf(Vector3(10.4, 0.45, 2.4)), RED_PAINT, 0.0, Vector3(0.8, 0.45, 0.55))
	f.add_tris(f.prism(0.42, 1.5, 9), Facets.xf(Vector3(10.4, 1.05, 2.4), Vector3(90, 0, 0)), STEEL, 0.0, Vector3(0.42, 0.75, 0.42))
	# containers
	for c in [[Vector3(-5.2, 1.3, -3.1), RUST], [Vector3(-5.2, 3.9, -3.1), TEAL_PAINT], [Vector3(-1.0, 1.3, -3.2), TEAL_PAINT]]:
		var p: Vector3 = c[0]
		f.add_tris(f.box(Vector3(6.0, 2.55, 2.4)), Facets.xf(p), c[1], 0.0, Vector3(3, 1.3, 1.2))
		for i in 13:
			f.add_tris(f.box(Vector3(0.06, 2.4, 0.04)), Facets.xf(p + Vector3(-2.8 + i * 0.47, 0, 1.22)), c[1], 0.0, Vector3(0.03, 1.2, 0.02))
	# superstructure, its windows, a funnel, a lifeboat on davits
	f.add_tris(f.box(Vector3(4.4, 7.0, 9.6)), Facets.xf(Vector3(-13.2, 3.5, 0)), STEEL, 0.0, Vector3(2.2, 3.5, 4.8))
	f.add_tris(f.box(Vector3(3.6, 2.2, 7.6)), Facets.xf(Vector3(-13.6, 8.1, 0)), STEEL, 0.0, Vector3(1.8, 1.1, 3.8))
	f.add_tris(f.prism(0.9, 4.0, 8, 0.85), Facets.xf(Vector3(-14.2, 10.8, 0)), RED_PAINT, 0.0, Vector3(0.9, 2.0, 0.9))
	f.add_tris(f.ico(Vector3(2.6, 0.55, 0.75), 0.08, 1), Facets.xf(Vector3(-6.0, 3.6, 5.4)), [Color("#5a1a18"), Color("#6a2220")], 0.0, Vector3(2.6, 0.55, 0.75))
	for s in [-1.0, 1.0]:
		f.add_tris(f.box(Vector3(0.1, 3.2, 0.1)), Facets.xf(Vector3(-6.0 + 2.0 * s, 2.3, 4.9), Vector3(-18, 0, 0)), STEEL, 0.0, Vector3(0.05, 1.6, 0.05))
	_mesh(f, set_mat, "Set")
	f = Facets.new(13)
	for row in 3:
		for i in 7:
			if f.rng.randf() < 0.3:
				continue
			f.add_tris(f.box(Vector3(0.05, 0.55, 0.8)), Facets.xf(Vector3(-10.98, 1.6 + row * 1.9, -3.6 + i * 1.2)), WINDOW, 0.3, Vector3(0.03, 0.28, 0.4))
	_mesh(f, set_mat, "Windows")
	# the far harbour: blocks, cranes, a breakwater, hills, in three haze planes
	f = Facets.new(14)
	for i in 26:
		var dist := 55.0 + (i % 3) * 40.0 + f.rng.randf() * 20.0
		var ang := deg_to_rad(-150.0 + i * 11.0 + f.rng.randf() * 5.0)
		var p := Vector3(cos(ang) * dist, 0.0, sin(ang) * dist)
		var h := 4.0 + f.rng.randf() * 14.0
		f.add_tris(f.box(Vector3(6.0 + f.rng.randf() * 10.0, h, 6.0)), Facets.xf(p + Vector3(0, h * 0.5 - 2.0, 0), Vector3(0, f.rng.randf() * 90.0, 0)), FAR, 0.0, Vector3(5, h * 0.5, 3))
		if f.rng.randf() < 0.35:
			f.add_tris(f.box(Vector3(0.6, 18.0, 0.6)), Facets.xf(p + Vector3(3, 7.0, 0)), FAR, 0.0, Vector3(0.3, 9, 0.3))
			f.add_tris(f.box(Vector3(14.0, 0.6, 0.6)), Facets.xf(p + Vector3(6, 15.5, 0), Vector3(0, 30, 0)), FAR, 0.0, Vector3(7, 0.3, 0.3))
	for i in 9:
		var ang := deg_to_rad(-170.0 + i * 40.0)
		f.add_tris(f.ico(Vector3(70, 26, 40), 0.25, 0, 0.3), Facets.xf(Vector3(cos(ang) * 230.0, -6.0, sin(ang) * 230.0)), FAR, 0.0, Vector3(70, 26, 40))
	_mesh(f, far_mat, "Harbour")
	f = Facets.new(15)
	for i in 40:
		var dist := 60.0 + f.rng.randf() * 90.0
		var ang := deg_to_rad(-150.0 + f.rng.randf() * 300.0)
		f.add_tris(f.box(Vector3(0.5, 0.35, 0.5)), Facets.xf(Vector3(cos(ang) * dist, f.rng.randf() * 10.0, sin(ang) * dist)), [Color("#ffd49a"), Color("#b8ffd8"), Color("#ff3a3a")], 0.9, Vector3(0.25, 0.18, 0.25))
	_mesh(f, far_mat, "HarbourLights")
	# the sea
	var sea := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(420, 420)
	pm.subdivide_width = 150
	pm.subdivide_depth = 150
	sea.mesh = pm
	var sm := ShaderMaterial.new()
	sm.shader = load("res://look/shaders/sea.gdshader")
	sm.set_shader_parameter("sheen", 0.8)
	sm.set_shader_parameter("rim_strength", 0.0)
	sea.material_override = sm
	sea.position = Vector3(0, -2.6, 0)
	sea.name = "Sea"
	sea.extra_cull_margin = 4.0
	add_child(sea)
