## Gate B slice tests: godot --headless --path . -s res://tests/run_slice_tests.gd
## Combat timing against the frame data, the rotten-hatch puzzle, the autopilot reaching every checkpoint, determinism,
## the cheat jumps. These show the slice WORKS; whether it plays and looks right is judged only by watching it.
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

func _process(_delta: float) -> bool:
	if ran:
		return false
	ran = true
	test_slice()
	print("slice tests: %d passed, %d failed" % [passes, fails])
	quit(1 if fails > 0 else 0)
	return false

# ------------------------------------------------------------------------------------------------ Gate B: the slice
var _data: JunoData

func lab(form: String, foe_at: Vector3 = Vector3(99, 0, 0)) -> SliceSim:
	## a bare test deck: no cutscene, no beat logic, one frozen hound (buried with a long stun) unless it is far away
	if _data == null:
		_data = JunoData.load_all()
	var sim := SliceSim.new(_data)
	sim.cut = ""
	sim.foes.clear()
	sim.transformed = true
	sim.beat = SliceSim.BEATS.find("puzzle")
	sim._set_form(form, true)
	sim.form_cool = 0
	sim.pl["pos"] = Vector3(0, 0, 0)
	sim.pl["yaw"] = PI * 0.5
	sim.pl["spark"] = 3.0
	if foe_at.x < 50.0:
		var f := sim.spawn("hound", foe_at)
		f["state"] = "buried"; f["stun"] = 100000
	sim.events.clear()
	return sim

func press(k: String) -> Dictionary:
	var i := Pilot.blank()
	i[k] = true
	return i

func run(sim: SliceSim, n: int, inp: Dictionary = {}) -> Array:
	var evs: Array = []
	for k in n:
		sim.step(inp if not inp.is_empty() else Pilot.blank())
		evs.append_array(sim.events)
	return evs

func first(evs: Array, type: String) -> Dictionary:
	for e in evs:
		if e["type"] == type:
			return e
	return {}

func test_slice() -> void:
	var t0 := Time.get_ticks_msec()
	# --- combat timing: frame data from DT_Moves
	var sim := lab("brawn", Vector3(1.6, 0, 0))
	var r := sim.move_row("b_H")
	sim.step(press("heavy"))
	var pf := sim.frame
	var evs := run(sim, 40)
	check(not sim.log_hits.is_empty(), "the haymaker lands on a hound in front")
	if not sim.log_hits.is_empty():
		check(int(sim.log_hits[0][0]) - pf == r.startup_f, "haymaker hits on its first active frame (startup %d, got %d)" % [r.startup_f, int(sim.log_hits[0][0]) - pf])
	var hit := first(evs, "hit")
	check(not hit.is_empty() and hit["heavy"], "a haymaker is a heavy hit")
	check(first(evs, "coat_crack").size() > 0, "a heavy hit cracks the hound's lacquer coat")

	sim = lab("brawn")
	sim.step(press("heavy"))
	pf = sim.frame
	evs = run(sim, 80)
	var me := first(evs, "move_end")
	check(not me.is_empty() and int(me["f"]) - pf + 1 == r.startup_f + r.active_f + r.recovery_f, "a whiffed haymaker occupies startup + active + recovery frames")

	# a light string: the next press is taken from the end of the active window
	sim = lab("brawn")
	var l1 := sim.move_row("b_L1")
	sim.step(press("light"))
	pf = sim.frame
	run(sim, 3)
	sim.step(press("light"))
	evs = run(sim, 30)
	var m2: Dictionary = {}
	for e in evs:
		if e["type"] == "move" and e["move"] == "b_L2":
			m2 = e
	check(not m2.is_empty() and int(m2["f"]) - pf == l1.startup_f + l1.active_f, "jab chains into the second jab at the end of its active frames")

	# hit-stop: a heavy hit freezes the sim for 7 frames
	sim = lab("brawn", Vector3(1.6, 0, 0))
	sim.step(press("heavy"))
	for k in 30:
		sim.step(Pilot.blank())
		if not sim.log_hits.is_empty():
			break
	check(sim.hitstop == 7, "heavy hit-stop is 7 frames (got %d)" % sim.hitstop)
	var pos_before: Vector3 = sim.pl["pos"]
	var mf_before: int = sim.pl["mf"]
	run(sim, 3)
	check(int(sim.pl["mf"]) == mf_before and (sim.pl["pos"] as Vector3) == pos_before, "nothing moves during hit-stop")

	# Juno cannot hurt a hound: kicks push and stagger it
	sim = lab("human", Vector3(1.0, 0, 0))
	var hp0: float = sim.foes[0]["hp"]
	sim.step(press("light"))
	run(sim, 20)
	check(not sim.log_hits.is_empty() and float(sim.foes[0]["hp"]) == hp0, "Juno's kick lands but does no damage to a hound")

	# Fortress raised just before a lunge: Set in Stone; raised long before: a plain block
	for early in [0, 60]:
		sim = lab("brawn")
		var f := sim.spawn("hound", Vector3(3.2, 0, 0))
		f["state"] = "windup"; f["sf"] = 30 - 1; f["yaw"] = -PI * 0.5
		var guard := Pilot.blank()
		guard["fortress"] = true
		var all: Array = []
		if early > 0:
			f["sf"] = -early
		var was_buried := false
		for k in 140:
			sim.step(guard)
			all.append_array(sim.events)
			was_buried = was_buried or f["state"] == "buried"
		if early == 0:
			check(first(all, "set_in_stone").size() > 0 and was_buried, "Fortress raised in time turns a lunge into Set in Stone")
		else:
			check(first(all, "set_in_stone").is_empty() and first(all, "block").size() > 0, "Fortress raised a second early only blocks")
		check(float(sim.pl["hp"]) == float(sim.pl["hp_max"]), "Fortress takes no damage from the front")

	# a dodge through a lunge: no damage, a perfect dodge
	sim = lab("human")
	var hf := sim.spawn("hound", Vector3(2.6, 0, 0))
	hf["state"] = "lunge"; hf["sf"] = 0; hf["dir"] = Vector3(-1, 0, 0)
	var dg := press("dodge")
	dg["move"] = Vector2(0, 1)
	sim.step(dg)
	evs = run(sim, 30)
	check(float(sim.pl["hp"]) == float(sim.pl["hp_max"]) and first(evs, "perfect_dodge").size() > 0, "Juno dodges through a lunge unhurt")

	# --- the rotten hatch (strength vs weakness)
	sim = lab("brawn")
	sim.pl["pos"] = Vector3(6.0, 0, 0)
	var walk := Pilot.blank()
	walk["move"] = Vector2(1, 0)
	evs = run(sim, 60, walk)
	check(first(evs, "hatch_fall").size() > 0 and (sim.pl["pos"] as Vector3).x < SliceSim.HATCH.position.x, "BRAWNSTONE is too heavy for the rotten hatch")
	sim = lab("human")
	sim.pl["pos"] = Vector3(6.0, 0, 0)
	evs = run(sim, 60, walk)
	check(first(evs, "hatch_fall").is_empty() and (sim.pl["pos"] as Vector3).x > 9.8, "Juno is light enough to cross the hatch")
	sim = lab("human")
	sim.pl["pos"] = Vector3(7.2, 0, 1.7)
	sim.pl["yaw"] = SliceSim.yaw_to(sim.pl["pos"], SliceSim.LEVER)
	sim.step(press("special"))
	run(sim, 40)
	check(sim.lever_pulled and sim.cover_down, "Juno's Thread Pull reaches the winch lever across the hatch and drops the cover")
	sim._set_form("brawn")
	sim.form_cool = 0
	sim.pl["pos"] = Vector3(6.0, 0, 0)
	evs = run(sim, 50, walk)
	check(first(evs, "hatch_fall").is_empty() and (sim.pl["pos"] as Vector3).x > 9.0, "the cover holds BRAWNSTONE")
	# Gate Charge: needs a run-up the hatch takes away
	sim.pl["pos"] = Vector3(10.4, 0, 0); sim.pl["yaw"] = PI * 0.5; sim.pl["spark"] = 3.0; sim.pl["stun"] = 0; sim.pl["move"] = ""
	sim.step(press("charge"))
	evs = run(sim, 60)
	check(not sim.door_broken and first(evs, "door_clang").size() > 0, "a short Gate Charge does not break the jammed door")
	sim.pl["pos"] = Vector3(7.0, 0, 0); sim.pl["yaw"] = PI * 0.5; sim.pl["spark"] = 3.0; sim.pl["stun"] = 0; sim.pl["move"] = ""; sim.pl["cool"] = {}
	sim.step(press("charge"))
	evs = run(sim, 60)
	check(sim.door_broken and first(evs, "door_break").size() > 0, "a Gate Charge with a run-up over the covered hatch breaks the door")
	sim = lab("brawn")
	sim.pl["pos"] = Vector3(5.6, 0, 0)
	sim.step(press("charge"))
	evs = run(sim, 60)
	check(not sim.door_broken and first(evs, "hatch_fall").size() > 0, "charging over the uncovered hatch drops BRAWNSTONE into the hold")
	sim = lab("human")
	sim.pl["pos"] = Vector3(11.2, 0, 0)
	for k in 4:
		sim.step(press("heavy"))
		run(sim, 40)
	check(not sim.door_broken, "Juno cannot break the cargo door")

	# --- the whole slice, played by the autopilot
	for skip in [true, false]:
		var s2 := SliceSim.new(_data)
		var p := Pilot.new(true, skip)
		var at := {}
		var hashes: Array = []
		for k in 60 * 60 * 6:
			if not at.has(s2.beat_name()):
				at[s2.beat_name()] = s2.frame
			if s2.beat_name() == "end" and s2.cut == "":
				break
			s2.step(p.next(s2))
			if k % 600 == 0:
				hashes.append(s2.state_hash())
		print("[slice] autopilot (skip cuts %s) beat frames: %s, powers used %s" % [skip, str(at), str(p.used.keys())])
		for b in SliceSim.BEATS:
			check(at.has(b), "the autopilot reaches '%s' (skip cuts %s)" % [b, skip])
		check(at.get("end", 1e9) < 60 * 60 * 5, "the slice plays through in under 5 minutes")
		if not skip:
			for pw in ["b_S", "b_P2", "b_P4", "K", "h_S"]:
				check(p.used.has(pw), "the showcase run uses " + pw)
			check(s2.hatch_holes > 0, "the showcase run shows the hatch giving way")
			# determinism: the same run again gives the same states
			var s3 := SliceSim.new(_data)
			var p3 := Pilot.new(true, false)
			var h3: Array = []
			for k in hashes.size() * 600 - 599:
				s3.step(p3.next(s3))
				if k % 600 == 0:
					h3.append(s3.state_hash())
			check(h3 == hashes.slice(0, h3.size()), "the slice is deterministic")
	# cheat jumps land on every checkpoint
	for cp in SliceSim.BEATS + ["cut:first_transform"]:
		var js := Pilot.jump_to(cp, _data)
		check(js != null and (js.cut == cp.substr(4) if cp.begins_with("cut:") else js.beat_name() == cp), "cheat jump reaches " + cp)
	check(Cheats.typed("xxweaver") and not Cheats.typed("weave"), "the cheat word opens the menu")
	test_alpha()
	test_models()
	test_titles()
	test_v3()
	print("[slice] tests took %d ms" % (Time.get_ticks_msec() - t0))

## the Gloss Alpha's own moves: the rear-up tell and the slam ring, Set in Stone against the slam, the scrape tell
## and the rush, the rush stopped dead by a Fault Slam wall
func alpha_lab(dist: float) -> SliceSim:
	var sim := lab("brawn")
	sim.beat = SliceSim.BEATS.find("alpha")
	var f := sim.spawn("alpha", Vector3(dist, 0, 0))
	f["yaw"] = -PI * 0.5
	f["cool"] = 0
	sim.events.clear()
	return sim

func test_alpha() -> void:
	# close and in front: it rears up (a tell of ALPHA_REAR_F frames), then slams; standing still in the ring hurts
	var sim := alpha_lab(2.9)
	var evs := run(sim, 3)
	check(first(evs, "rear").size() > 0, "close in front, the Alpha rears up first (its tell)")
	evs = run(sim, SliceSim.ALPHA_REAR_F + 6)
	check(first(evs, "alpha_slam").size() > 0 and first(evs, "hurt").size() > 0, "the slam lands after the tell and hurts inside its ring")
	# the same slam met with Fortress raised in time: Set in Stone, no damage
	sim = alpha_lab(2.9)
	run(sim, 3)
	var hp0: float = sim.pl["hp"]
	run(sim, SliceSim.ALPHA_REAR_F - 10)
	var hold := Pilot.blank(); hold["fortress"] = true
	evs = run(sim, 20, hold)
	check(first(evs, "set_in_stone").size() > 0 and float(sim.pl["hp"]) == hp0, "Fortress raised just before the slam turns it into Set in Stone")
	# far away: the scrape tell, then a straight rush
	sim = alpha_lab(8.0)
	evs = run(sim, 3)
	check(first(evs, "scrape").size() > 0, "far away, the Alpha scrapes the deck first (its tell)")
	evs = run(sim, SliceSim.ALPHA_SCRAPE_F + 30)
	check(first(evs, "rush").size() > 0 and first(evs, "hurt").size() > 0, "the rush follows the scrape and hits")
	# a Fault Slam wall in the rush's line stops it dead
	sim = alpha_lab(8.0)
	sim.walls.append({"pos": Vector3(3.0, 0, 0), "dir": Vector3(-1, 0, 0), "f": 0})
	evs = run(sim, SliceSim.ALPHA_SCRAPE_F + 40)
	check(first(evs, "wall_crash").size() > 0 and first(evs, "hurt").is_empty(), "a Fault Slam wall stops the rush before it reaches BRAWNSTONE")

## the models: the Alpha is its own animal (not a scaled hound), with six coat plates; feet rest on the deck
func test_models() -> void:
	var a := Characters.alpha(Color.WHITE)
	var h := Characters.hound(Color.WHITE)
	var b := Characters.brawnstone(Color.WHITE)
	root.add_child(a); root.add_child(h); root.add_child(b)
	check((a.get_meta("coat") as Array).size() == 6, "the Alpha wears six coat plates")
	check(a.parts.size() > h.parts.size(), "the Alpha is built from more parts than a hound")
	var hi_a := -a.lowest(true)
	var top_a := 0.0
	for mi in a.parts:
		var bb := (mi as MeshInstance3D).global_transform * (mi as MeshInstance3D).get_aabb()
		top_a = maxf(top_a, bb.end.y)
	var top_h := 0.0
	for mi in h.parts:
		var bb := (mi as MeshInstance3D).global_transform * (mi as MeshInstance3D).get_aabb()
		top_h = maxf(top_h, bb.end.y)
	print("[slice] alpha top %.2f m, hound top %.2f m, alpha feet %.2f m below its root" % [top_a, top_h, hi_a])
	check(top_a > top_h * 1.35, "the Alpha stands much taller than a hound")
	for r in [a, h, b]:
		check((r as Rig).feet.size() >= 2, "%s has feet to stand on" % (r as Rig).name)
	b.apply_pose(get_slice_const("B_IDLE"))
	var lo := b.lowest()
	check(absf(lo) < 0.5, "BRAWNSTONE's feet are found near his root (%.2f), so grounding only nudges him" % lo)
	for r in [a, h, b]:
		(r as Node).queue_free()

func get_slice_const(n: String) -> Dictionary:
	var sc: GDScript = load("res://game/slice.gd")
	return sc.get_script_constant_map()[n]

## the slash never cuts a letter in two: every stroke of every move name lies on one side of the cut
func test_titles() -> void:
	var bt := BrushTitle.new()
	root.add_child(bt)
	for ttl in ["FAULT SLAM", "BRAWNSTONE", "MASONRY HURL", "GATE CHARGE", "SET IN STONE", "OVERHEAD CLAP", "HAYMAKER"]:
		bt.show_title(ttl, Color.WHITE, Vector2(0.52, 0.42), 1.0)
		var nrm := Vector2(-bt.cut_u.y, bt.cut_u.x)
		var cut_letters := 0
		for st in bt.strokes:
			if st["ink"]:
				continue
			var lo := 1e9
			var hi := -1e9
			for q in (st["left"] as PackedVector2Array) + (st["right"] as PackedVector2Array):
				var d := (q - bt.cut_c).dot(nrm)
				lo = minf(lo, d); hi = maxf(hi, d)
			if lo < 0.0 and hi > 0.0:
				cut_letters += 1
		check(cut_letters == 0, "the slash cuts no letter of %s (%d strokes cut)" % [ttl, cut_letters])
	bt.queue_free()

## v3: the convex hull of a box is its 12 triangles; the cold-open hound's paws are planted by its legs after the body
## is lowered; a cached title comes back the same; the camera follow never jumps
func test_v3() -> void:
	var f := Facets.new(3)
	var pts: Array = []
	for i in 8:
		pts.append(Vector3(1.0 if i & 1 else -1.0, 1.0 if i & 2 else -1.0, 1.0 if i & 4 else -1.0) * 0.5)
	check(f.hull(pts).size() == 36, "the hull of a box has 12 triangles (%d points)" % f.hull(pts).size())
	var h := Characters.hound(Color.GREEN)
	root.add_child(h)
	var low: Dictionary = (get_slice_const("H_CROUCH") as Dictionary).duplicate()
	low["body@"] = Vector3(0, -0.42, 0)
	h.apply_pose(low)
	h.plant_feet(0.0, [["fs_l", "fe_l", "fp_l"], ["fs_r", "fe_r", "fp_r"], ["bs_l", "be_l", "bp_l"], ["bs_r", "be_r", "bp_r"]])
	for pw in ["fp_l", "fp_r", "bp_l", "bp_r"]:
		var lo := h.joint_low(pw)
		check(absf(lo) < 0.03, "the crouching hound's paw %s rests on the deck (%.3f m)" % [pw, lo])
	h.queue_free()
	var bt := BrushTitle.new()
	root.add_child(bt)
	bt.show_title("FAULT SLAM", Color.WHITE, Vector2(0.52, 0.42), 1.0)
	var n1 := bt.strokes.size()
	var c1 := bt.cut_c
	bt.show_title("GATE CHARGE", Color.WHITE, Vector2(0.52, 0.42), 1.0)
	bt.show_title("FAULT SLAM", Color.WHITE, Vector2(0.52, 0.42), 1.0)
	check(bt.strokes.size() == n1 and bt.cut_c == c1 and n1 > 0, "a cached title comes back the same")
	bt.queue_free()
	var sc: GDScript = load("res://game/slice.gd")
	var x := Vector3.ZERO
	var v := Vector3.ZERO
	var worst := 0.0
	for k in 120:
		var tgt := Vector3(0, 0, 0) if k < 10 else Vector3(6, 0, 0)
		var r: Array = sc.call("_spring", x, v, tgt, 6.5, 1.0 / 60.0)
		worst = maxf(worst, (r[0] as Vector3).distance_to(x))
		x = r[0]; v = r[1]
	check(worst < 0.32 and x.distance_to(Vector3(6, 0, 0)) < 0.05, "the camera follow eases a 6 m jump (worst step %.2f m) and settles" % worst)
