## The autopilot: plays the slice through the same input frames a player gives (no teleports, no sim shortcuts).
## Used by the cheat jumps (fast-forward to a checkpoint), the tests (every checkpoint is reachable) and the recorded
## playthrough. With `showcase` it shows each thing once: perfect dodges and the thread as Juno, every BRAWNSTONE power,
## the rotten hatch giving way under BRAWNSTONE before the right answer.
class_name Pilot
extends RefCounted

var showcase := true
var skip_cuts := false
var used := {}
var t := 0
var hold_fortress := 0
var walk_f := 0
var last_beat := -1
var beat_t := 0
var bait_f := 0

func _init(show: bool = true, skip: bool = false) -> void:
	showcase = show
	skip_cuts = skip

static func blank() -> Dictionary:
	return {"move": Vector2.ZERO, "light": false, "heavy": false, "special": false, "hurl": false, "charge": false,
		"dodge": false, "skip": false, "fortress": false, "form": -1}

func toward(sim: SliceSim, p: Vector3) -> Vector2:
	var d := sim.via_door(sim.pl["pos"], p) - (sim.pl["pos"] as Vector3)
	var v := Vector2(d.x, d.z)
	return v.normalized() if v.length() > 0.05 else Vector2.ZERO

func nearest(sim: SliceSim) -> Dictionary:
	var best: Dictionary = {}
	var bd := 1e9
	for f in sim.live_foes():
		if f["state"] == "wait":
			continue
		var d := (f["pos"] as Vector3).distance_to(sim.pl["pos"])
		if d < bd:
			bd = d; best = f
	return best

func next(sim: SliceSim) -> Dictionary:
	t += 1
	var i := blank()
	if sim.beat != last_beat:
		last_beat = sim.beat
		beat_t = 0
	beat_t += 1
	if sim.cut != "":
		i["skip"] = skip_cuts and sim.cut_f > 2
		return i
	if sim.hitstop > 0:
		return i
	match sim.beat_name():
		"juno_fight":
			_juno_fight(sim, i)
		"transform":
			if beat_t > 40:
				i["form"] = 1
			else:
				_juno_fight(sim, i)
		"brawn_fight", "alpha":
			_brawn_fight(sim, i)
		"puzzle":
			_puzzle(sim, i)
	return i

## Juno's fight shows his whole kit once (he cannot hurt a hound, so it is all evasion and thread tricks): a dodge
## chain through the first lunge, a kick string on the recovering hound, Spindle Shield against the next lunge,
## Thread Pull to trip it, the shoulder barge and Trip Line while it is down, then perfect dodges to fill the thread.
var chain_left := 0
func _juno_fight(sim: SliceSim, i: Dictionary) -> void:
	var f := nearest(sim)
	if f.is_empty():
		return
	var pos: Vector3 = sim.pl["pos"]
	var fp: Vector3 = f["pos"]
	var d := pos.distance_to(fp)
	var away := (pos - fp).normalized()
	var side := Vector2(-away.z, away.x)
	var mv: String = sim.pl["move"]
	if hold_fortress > 0:
		hold_fortress -= 1
		i["fortress"] = true
		return
	# the dodge chain: a second dodge pressed while the first is still sliding (the buffer carries it)
	if chain_left > 0 and int(sim.pl["dodge_f"]) > 0 and int(sim.pl["dodge_f"]) < 6:
		chain_left -= 1
		i["dodge"] = true
		i["move"] = Vector2(away.x, away.z) * 0.6 + side * 0.8
		return
	if f["state"] == "windup" and int(f["sf"]) > 18 and d < 4.0 and showcase and not used.has("h_P2") and used.has("h_L3"):
		used["h_P2"] = true
		hold_fortress = 30
		i["fortress"] = true
		i["move"] = toward(sim, fp) * 0.05
		return
	if f["state"] == "lunge" and int(f["sf"]) < 14 and d < 2.6 and not f["hit"]:
		i["dodge"] = true
		i["move"] = side
		if showcase and not used.has("chain"):
			used["chain"] = true
			chain_left = 1
		return
	if mv == "h_L3":
		used["h_L3"] = true
	if mv != "" or int(sim.pl["dodge_f"]) > 0:
		# keep the kick string going: snap, back, spin
		if mv in ["h_L1", "h_L2"] and showcase:
			i["light"] = t % 3 == 0
		return
	# the kick string on the recovering hound (it only pushes it: Juno cannot wound a hound)
	if showcase and not used.has("h_L3") and used.has("chain") and f["state"] in ["recover", "stagger"]:
		if d < 1.45:
			i["move"] = toward(sim, fp) * 0.05
			i["light"] = true
		else:
			i["move"] = toward(sim, fp)
		return
	if f["state"] == "down" and showcase and d < 2.2:
		if not used.has("h_H"):
			used["h_H"] = true
			i["move"] = toward(sim, fp) * 0.1
			i["heavy"] = true
			return
		if not used.has("h_P3"):
			used["h_P3"] = true
			i["move"] = toward(sim, fp) * 0.1
			i["hurl"] = true
			return
	if f["state"] == "down" and showcase and d >= 2.2 and (not used.has("h_H") or not used.has("h_P3")):
		i["move"] = toward(sim, fp)
		return
	if f["state"] in ["recover", "stagger", "prowl"] and d < 4.3 and d > 1.4 and not used.has("h_S") and (used.has("h_P2") or sim.dodges >= 3 or not showcase):
		used["h_S"] = true
		i["move"] = toward(sim, fp) * 0.2
		i["special"] = true
		return
	if f["state"] in ["recover", "stagger"] and d < 1.6:
		i["light"] = t % 6 == 0
		return
	# keep a lunge's length away, circling
	var want := 3.2
	var mv2 := Vector2(away.x, away.z) * clampf(want - d, -1.0, 1.0) + side * 0.45
	i["move"] = mv2.limit_length(1.0)

func _brawn_fight(sim: SliceSim, i: Dictionary) -> void:
	var f := nearest(sim)
	if sim.beat_name() == "alpha" and f.is_empty():
		return
	if f.is_empty():
		return
	var pos: Vector3 = sim.pl["pos"]
	var fp: Vector3 = f["pos"]
	var d := Vector2(fp.x - pos.x, fp.z - pos.z).length()
	var mv := sim.pl["move"] as String
	# Fortress: hold through a lunge (Set in Stone if it was raised in time), then let go for the burst
	if hold_fortress > 0:
		hold_fortress -= 1
		i["fortress"] = true
		return
	if mv != "" and mv != "b_P3":
		# keep a light string going
		if mv in ["b_L1", "b_L2"] and int(f["coat"]) == 0:
			i["light"] = t % 4 == 0
		return
	if int(sim.pl["stun"]) > 0:
		return
	var spark := float(sim.pl["spark"])
	var cool: Dictionary = sim.pl["cool"]
	var aim := toward(sim, fp)
	# the showcase waits out a hound's wind-up once, so the lunge meets Fortress raised in time (Set in Stone)
	if showcase and not used.has("K") and f["state"] == "windup" and d < 5.5 and sim.beat_name() == "brawn_fight":
		i["move"] = aim * 0.05
		return
	if f["state"] == "lunge" and int(f["sf"]) <= 3 and d < 5.0 and (not used.has("K") or sim.beat_name() == "alpha"):
		used["K"] = true
		hold_fortress = 40
		i["fortress"] = true
		return
	if f["kind"] == "alpha":
		var st: String = f["state"]
		if st == "rear":
			# the first slam is met with Set in Stone (Fortress raised just before it lands); later ones, back off
			if not used.has("K_slam") and int(f["sf"]) >= SliceSim.ALPHA_REAR_F - 12:
				used["K_slam"] = true
				used["K"] = true
				hold_fortress = 34
				i["fortress"] = true
				i["move"] = aim * 0.05
				return
			if used.has("K_slam"):
				i["move"] = -aim
				return
			return
		if st == "scrape":
			used["bait"] = true
			# its rush runs in a straight line: Fault Slam into its face (the spikes break the tell)
			if spark >= 1.0 and int(cool.get("b_S", 0)) == 0 and d < 9.0:
				used["b_S_rush"] = true
				i["move"] = aim * 0.1
				i["special"] = true
				return
			if d > 4.0:
				i["move"] = Vector2(aim.y, -aim.x)
				return
		if st == "rush" and d < 6.0:
			i["dodge"] = true
			i["move"] = Vector2(aim.y, -aim.x)
			return
		if st == "slam" and d < 4.0:
			i["move"] = -aim
			return
		# bait the rush once: walk back down the deck to a long distance
		if showcase and not used.has("bait") and used.has("K_slam") and int(f["coat"]) <= 4:
			bait_f += 1
			if bait_f > 240:
				used["bait"] = true
			elif d < 8.0:
				i["move"] = -aim
				return
			else:
				return
	if f["state"] == "sweep" and int(f["sf"]) < 20 and d < 3.6:
		i["dodge"] = true
		i["move"] = -aim
		return
	if d > 4.5 and d < 10.0 and spark >= 0.0 and int(cool.get("b_P2", 0)) == 0 and (not used.has("b_P2") or t % 3 == 0):
		used["b_P2"] = true
		i["move"] = aim * 0.1
		i["hurl"] = true
		return
	if d > 2.2 and d < 6.5 and spark >= 1.0 and int(cool.get("b_S", 0)) == 0 and (not used.has("b_S") or (int(f["coat"]) > 0 and t % 2 == 0)):
		used["b_S"] = true
		i["move"] = aim * 0.1
		i["special"] = true
		return
	if d > 2.6 and d < 6.0 and spark >= 1.0 and int(cool.get("b_P4", 0)) == 0 and (not used.has("b_P4") or t % 5 == 0):
		used["b_P4"] = true
		i["move"] = aim * 0.1
		i["charge"] = true
		return
	if d > 2.0:
		i["move"] = aim
		return
	if int(f["coat"]) > 0:
		i["heavy"] = true
	else:
		i["light"] = true

func _puzzle(sim: SliceSim, i: Dictionary) -> void:
	var pos: Vector3 = sim.pl["pos"]
	var form: String = sim.pl["form"]
	if sim.pl["move"] != "" or int(sim.pl["stun"]) > 0 or sim.form_cool > 0:
		return
	if sim.door_broken:
		if form != "brawn":
			i["form"] = 1
			return
		i["move"] = toward(sim, Vector3(15.0, 0, 0))
		return
	if not sim.lever_pulled:
		if form == "brawn" and showcase and sim.hatch_holes == 0:
			i["move"] = toward(sim, Vector3(8.0, 0, 0.5))
			return
		if form == "brawn":
			i["form"] = 0
			return
		var spot := Vector3(7.2, 0, 1.7)
		if pos.distance_to(spot) > 0.3:
			i["move"] = toward(sim, spot)
			walk_f = 0
			return
		walk_f += 1
		if walk_f < 8:
			i["move"] = toward(sim, SliceSim.LEVER) * 0.05
			return
		i["special"] = true
		return
	if form != "brawn":
		i["form"] = 1
		return
	if walk_f > 1000:
		walk_f = 0                     # the charge ended without breaking the door: back up and run again
	var start := Vector3(7.0, 0, 0.0)
	if pos.distance_to(start) > 0.35:
		i["move"] = toward(sim, start)
		walk_f = 0
		return
	walk_f += 1
	if absf(wrapf(float(sim.pl["yaw"]) - PI * 0.5, -PI, PI)) > 0.08:
		i["move"] = Vector2(1, 0) * 0.08
		return
	i["charge"] = true
	walk_f = 1001

## a cheat jump: start the slice fresh and let the autopilot play it to checkpoint `cp` (a beat name, or
## "cut:first_transform"). Cutscenes on the way are skipped the way a player skips them; a target cutscene is kept.
## Returns the sim standing at the checkpoint, or null if it was not reached within max_f frames.
static func jump_to(cp: String, data: JunoData = null, max_f: int = 60 * 60 * 8) -> SliceSim:
	var sim := SliceSim.new(data)
	var p := Pilot.new(false, true)
	var want_cut := cp.substr(4) if cp.begins_with("cut:") else ""
	if cp in ["cold_open", "start"]:
		return sim
	for k in max_f:
		if sim.cut != "" and sim.cut == want_cut:
			return sim
		if want_cut == "" and sim.beat >= SliceSim.BEATS.find(cp) and sim.BEATS.find(cp) >= 0:
			# a cutscene beat stops at its cutscene; any other beat stops once its cutscene (if any) is over
			if SliceSim.BEATS[sim.beat] == cp and (sim.cut == "" or cp in ["alpha_intro", "end"]):
				return sim
		var inp := p.next(sim)
		if sim.cut != "" and sim.cut != want_cut:
			inp["skip"] = true
		sim.step(inp)
	return null
