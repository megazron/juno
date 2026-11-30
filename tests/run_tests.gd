## Headless test runner: godot --headless --path . -s res://tests/run_tests.gd
## Data layer (typed tables) and the look scene's timing rules (story time, on twos, ink frames, frozen debris, smears).
## These show the scene WORKS. Whether it looks right is decided only by watching it on the real GPU.
extends SceneTree

var fails := 0
var passes := 0

func check(ok: bool, what: String) -> void:
	if ok:
		passes += 1
	else:
		fails += 1
		printerr("FAIL: ", what)

var ran := false

func _initialize() -> void:
	test_data()

## the look scene builds itself in _ready, which only runs once the root is in the tree (first frame), so the scene
## tests run from the first _process call
func _process(_delta: float) -> bool:
	if ran:
		return false
	ran = true
	test_look()
	print("tests: %d passed, %d failed" % [passes, fails])
	quit(1 if fails > 0 else 0)
	return false

func test_data() -> void:
	var d := JunoData.load_all()
	check(d.errors.is_empty(), "data loads without errors: " + ", ".join(d.errors))
	var want := {"DT_Powers": 315, "DT_Forms": 16, "DT_Moves": 149, "DT_Hits": 123, "DT_Levels": 19, "DT_LevelBeats": 76,
		"DT_Puzzles": 26, "DT_Dialogue": 37, "DT_Cutscenes": 22, "DT_Barks": 120, "DT_BossPhases": 9, "DT_Speakers": 11}
	for t in want:
		check(d.rows(t).size() == want[t], "%s has %d rows (got %d)" % [t, want[t], d.rows(t).size()])
	# 15 forms x 21 powers, slots unique per form
	var per := {}
	for p in d.powers():
		check(p is JunoTypes.RowPowers, "power rows are typed")
		var k: String = p.form + "/" + p.slot
		check(not per.has(k), "power slot unique: " + k)
		per[k] = true
	for f in d.forms():
		if f.name == "human":
			continue
		check(d.powers_of(f.name).size() == 21, "form %s has 21 powers" % f.name)
	check(typeof(d.power("brawn", "C1").startup_f) == TYPE_INT, "frame data is int")
	check(d.power("brawn", "C1").power_name == "Fault Slam", "BRAWNSTONE C1 is Fault Slam")
	# moves and hits
	var moves := d.by_name("DT_Moves")
	for m in d.moves():
		check(m.startup_f > 0 and m.active_f > 0 and m.recovery_f >= 0, "move frames sane: " + m.name)
		for nx in [m.next_l, m.next_h]:
			check(nx == "" or moves.has(nx), "follow-up exists: %s -> %s" % [m.name, nx])
	for h in d.hits():
		check(moves.has(h.move), "hit's move exists: " + h.name)
	var human = d.by_name("DT_Forms").get("human")
	check(human != null and human.built, "human form is built")

func test_look() -> void:
	var LT = load("res://look/look_test.gd")
	# story time and holds
	check(is_equal_approx(LT.story(5.0), 5.0), "story time = real time before the first hold")
	check(is_equal_approx(LT.story(8.95), 8.92), "first hit-stop holds story time")
	check(is_equal_approx(LT.story(12.2), 11.92), "finisher hold holds story time")
	check(is_equal_approx(LT.story(14.0), 14.0 - 0.53), "story time resumes after both holds")
	# ink frames: 2-4 frames at 60 fps
	var ink := 0
	for f in int(LT.END * 60.0):
		if LT.ink_frame(f / 60.0) >= 0:
			ink += 1
	check(ink >= 2 and ink <= 4, "ink impact frame lasts 2-4 frames (got %d)" % ink)
	check(absf(BrushTitle.SLANT) >= deg_to_rad(25.0) and absf(BrushTitle.SLANT) <= deg_to_rad(40.0), "title slant 25-40 degrees")

	# the hewn stone primitive: a closed block of a few big planes, inside its box
	for seed_i in 6:
		var hf := Facets.new(40 + seed_i)
		var hv := hf.hewn(Vector3(1.0, 0.5, 0.8))
		check(hv.size() >= 60 and hv.size() % 3 == 0, "hewn block has its cut planes (%d verts)" % hv.size())
		var inside := true
		for p in hv:
			if absf(p.x) > 0.501 or absf(p.z) > 0.401 or absf(p.y) > 0.4:
				inside = false
		check(inside, "hewn block stays inside its box")
		var ec := {}
		for i in range(0, hv.size(), 3):
			for k in 3:
				var key := Facets._ekey(hv[i + k], hv[i + (k + 1) % 3])
				ec[key] = int(ec.get(key, 0)) + 1
		var open_e := 0
		for k in ec:
			if int(ec[k]) != 2:
				open_e += 1
		check(open_e <= ec.size() / 10, "hewn block is closed (%d of %d edges open)" % [open_e, ec.size()])
		hf.add_tris(hv, Transform3D.IDENTITY, Characters.SLATE)
		check(hf.count > 0, "hewn block becomes facets")
	var b := Characters.brawnstone(Color.RED)
	check(b.parts.size() >= 15, "BRAWNSTONE has its parts (%d)" % b.parts.size())
	var tri := 0
	for mi in b.parts:
		if mi.mesh:
			tri += (mi.mesh as ArrayMesh).surface_get_array_len(0) / 3
	check(tri > 1500 and tri < 20000, "BRAWNSTONE triangle budget (%d)" % tri)
	b.free()

	var scene = load("res://scenes/look_test.tscn").instantiate()
	root.add_child(scene)
	check(scene.brawn != null and scene.cam != null, "look scene built itself in _ready")
	if scene.brawn == null:
		return
	var brawn: Rig = scene.brawn
	var hound: Rig = scene.hound
	# on twos: in one second of the fight, BRAWNSTONE's pose changes at most 12-13 times; the camera moves every frame
	var pose_changes := 0
	var cam_changes := 0
	var last_rot := Vector3.INF
	var last_cam := Vector3.INF
	for f in 60:
		var r := 7.95 + f / 60.0
		scene.apply(r)
		var rot: Vector3 = (brawn.joints["sh_r"] as Node3D).rotation
		if rot != last_rot: pose_changes += 1
		if scene.cam.global_position != last_cam: cam_changes += 1
		last_rot = rot
		last_cam = scene.cam.global_position
	check(pose_changes <= 13 and pose_changes >= 6, "characters on twos (%d pose changes in 1 s)" % pose_changes)
	check(cam_changes >= 58, "camera every frame (%d changes in 60 frames)" % cam_changes)
	# frozen shards during the finisher hold
	scene.apply(12.1)
	var d0: Vector3 = (scene.debris[0]["mi"] as Node3D).position
	var vis: bool = (scene.debris[0]["mi"] as Node3D).visible
	scene.apply(12.4)
	var d1: Vector3 = (scene.debris[0]["mi"] as Node3D).position
	scene.apply(12.7)
	var d2: Vector3 = (scene.debris[0]["mi"] as Node3D).position
	check(vis and d0 == d1, "debris frozen mid-air during the hold")
	check(d1 != d2, "debris flies on after the hold")
	check(d0.y > 0.3, "debris is mid-air during the hold (y=%.2f)" % d0.y)
	# smears on the swat and on the slam
	var smear_swat := false
	var smear_slam := false
	var r2 := 8.3
	while r2 < 12.05:
		scene.apply(r2)
		var any := false
		for k in scene.ghosts:
			for e in scene.ghosts[k]["ghosts"]:
				if (e[0] as Node3D).visible: any = true
		if any and r2 < 9.1: smear_swat = true
		if any and r2 > 11.5: smear_slam = true
		r2 += 1.0 / 60.0
	check(smear_swat, "smear frames on the swat")
	check(smear_slam, "smear frames on the slam")
	# the whole shot runs; the hound never sinks through the deck; nothing NaN
	var r3 := 0.0
	var ok := true
	while r3 < LT.END:
		scene.apply(r3)
		var hp: Vector3 = hound.global_position
		if hp.y < -0.01 or is_nan(hp.x): ok = false
		r3 += 1.0 / 30.0
	check(ok, "hound stays on or above the deck for the whole shot")
	# the camera never goes through the bulwarks (inner face at |z| = 4.53) or under the deck
	var cam_ok := true
	r3 = 0.0
	while r3 < LT.END:
		scene.apply(r3)
		var cp: Vector3 = scene.cam.global_position
		if absf(cp.z) > 4.4 or cp.y < 0.12: cam_ok = false
		r3 += 1.0 / 30.0
	check(cam_ok, "camera stays on the deck, inside the bulwarks")
	# budgets (the plan: hero 40-60k tris, BRAWNSTONE 60-80k, foes 20-30k: here far fewer, flat facets are cheap)
	for rig in [scene.juno, brawn, hound]:
		var tris := 0
		for mi in (rig as Rig).parts:
			if mi.mesh:
				tris += (mi.mesh as ArrayMesh).surface_get_array_len(0) / 3
		print("  %s: %d facets" % [rig.name, tris])
		check(tris > 100 and tris < 80000, "%s facet count in budget (%d)" % [rig.name, tris])
	scene.queue_free()

