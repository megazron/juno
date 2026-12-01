## The Gate B slice (level 1-1, the storm on the ferry) as pure logic: fixed 60 Hz steps, no nodes, no rendering, no
## clocks, one seeded RNG. The scene (game/slice.gd) draws it, the tests and the cheat jumps step it headless, and the
## autopilot (game/pilot.gd) plays it through the same input frames a player gives.
##
## Beats (the cheat menu's checkpoints): cold open, the fight as Juno, the first transformation, BRAWNSTONE against
## the Gloss Hounds, the rotten-hatch puzzle, the Gloss Alpha's entrance, Gloss Alpha phase 1, the end card.
## Frame data and hit data come from the exported tables (DT_Moves, DT_Hits via HitsJson, DT_Forms, DT_BossPhases).
class_name SliceSim
extends RefCounted

const HZ := 60
const DT := 1.0 / 60.0
const GRAV := 22.0

const BEATS := ["cold_open", "juno_fight", "transform", "brawn_fight", "puzzle", "alpha_intro", "alpha", "end"]
const BEAT_LABEL := {"cold_open": "Cold open", "juno_fight": "Fight as Juno", "transform": "First transformation",
	"brawn_fight": "BRAWNSTONE vs the Gloss Hounds", "puzzle": "Puzzle: the rotten hatch", "alpha_intro": "Cutscene: the Gloss Alpha",
	"alpha": "Boss: Gloss Alpha, phase 1 (THE COAT)", "end": "End of the slice"}
const CUT_LEN := {"cold_open": 600, "first_transform": 252, "alpha_intro": 330, "alpha_down": 240}

# ---- the set (metres): x runs to the bow, z across the ship, the deck at y = 0. Rects are (x, z, size x, size z).
const X_MIN := -10.6
const Z_MAX := 4.3
const BULKHEAD_X := 11.8          # the bulkhead across the deck; the cargo door is in it
const BULKHEAD_T := 0.3
const DOOR_Z := 1.3               # the door spans |z| < DOOR_Z
const X_MAX := 27.4               # the bow of deck B
const HATCH := Rect2(7.4, -4.4, 2.2, 8.8)       # the rotten hold hatch, the full width of deck A
const LEVER := Vector3(10.75, 0.0, 3.35)         # the winch lever that drops the steel cover
const OBST := [Rect2(-8.2, -4.4, 6.0, 2.5), Rect2(-4.0, -4.4, 6.0, 2.4), Rect2(10.1, 2.85, 1.3, 1.5)]
## round posts on deck B: the mast and the capstan [centre x/z, radius] (bodies walked through them)
const POSTS := [[Vector2(24.5, -3.4), 0.22], [Vector2(25.5, 3.3), 0.5]]
const CHARGE_BREAK := 2.4
const ALPHA_REAR_F := 40          # the rear-up tell before the slam (frames)
const ALPHA_SLAM_R := 3.0         # the slam's ring on the deck (metres)
const ALPHA_SCRAPE_F := 46        # the scrape tell before the rush         # metres of Gate Charge it takes to break the jammed door
const THREAD_REACH := 4.5
const DODGES_TO_THREAD := 5     # perfect dodges that fill the thread (a few lunges: room for his whole kit)

const FORM := {
	"human": {"run": 6.5, "radius": 0.32, "hp": 60.0, "turn": 16.0, "prefix": "h"},
	"brawn": {"run": 5.0, "radius": 0.85, "hp": 170.0, "turn": 8.0, "prefix": "b"},
}
const FOE := {
	"hound": {"radius": 0.45, "hp": 60.0, "coat": 2, "lunge_v": 11.0, "dmg": 9.0, "windup": 30, "scale": 1.0},
	"alpha": {"radius": 0.95, "hp": 420.0, "coat": 6, "lunge_v": 12.5, "dmg": 15.0, "windup": 26, "scale": 1.7},
}

var moves: Dictionary = {}        # name -> {row, hits: Array}
var frame := 0
var beat := 0
var beat_f := 0
var cut := ""
var cut_f := 0
var hitstop := 0
var rng := RandomNumberGenerator.new()
var events: Array = []            # this step's events, for the scene and the tests
var objective := ""
var hint := ""
var hint_f := 0
var pl: Dictionary = {}
var foes: Array = []
var shots: Array = []             # Masonry Hurl blocks in flight
var walls: Array = []             # Fault Slam walls: {pos, dir, f}
var cover_down := false
var lever_pulled := false
var door_broken := false
var hatch_holes := 0
var dodges := 0
var thread := 0.0                 # Juno's thread meter before the first transformation
var transformed := false
var phase_done := false
var next_id := 1
var form_cool := 0
var log_hits: Array = []          # [frame, attacker, target, dmg] for the timing tests

func _init(data: JunoData = null, seed_value: int = 1234) -> void:
	rng.seed = seed_value
	if data == null:
		data = JunoData.load_all()
	for m in data.moves():
		var hits = JSON.parse_string(m.hits_json) if m.hits_json != "" else []
		moves[m.name] = {"row": m, "hits": hits if hits is Array else []}
	_new_player("human", Vector3(-7.0, 0, 1.2), PI * 0.5)
	_enter_beat(0)

# ------------------------------------------------------------------------------------------------ helpers
static func fwd(yaw: float) -> Vector3:
	return Vector3(sin(yaw), 0.0, cos(yaw))

static func yaw_to(from: Vector3, to: Vector3) -> float:
	return atan2(to.x - from.x, to.z - from.z)

func ev(type: String, d: Dictionary = {}) -> void:
	var e := d.duplicate()
	e["type"] = type
	e["f"] = frame
	events.append(e)

func say_hint(t: String, f: int = 300) -> void:
	if hint != t:
		ev("hint", {"text": t})
	hint = t
	hint_f = f

func beat_name() -> String:
	return BEATS[beat]

func move_row(n: String) -> JunoTypes.RowMoves:
	return moves[n]["row"] if moves.has(n) else null

func _new_player(form: String, pos: Vector3, yaw: float) -> void:
	pl = {"pos": pos, "yaw": yaw, "form": form, "hp": FORM[form]["hp"], "hp_max": FORM[form]["hp"], "move": "", "mf": 0,
		"hit_ids": [], "buf": "", "buf_f": 0, "iframes": 0, "dodge_f": 0, "dodge_dir": Vector3.ZERO, "stun": 0,
		"charge_d": 0.0, "kb": Vector3.ZERO, "spark": 3.0, "cool": {}, "vel": Vector3.ZERO, "held": false, "hold_f": 0}

func spawn(kind: String, pos: Vector3, delay: int = 0) -> Dictionary:
	var d: Dictionary = FOE[kind]
	var f := {"id": next_id, "kind": kind, "pos": pos, "yaw": yaw_to(pos, pl["pos"]), "hp": d["hp"], "hp_max": d["hp"], "coat": d["coat"],
		"state": "wait" if delay > 0 else "prowl", "sf": 0, "delay": delay, "kb": Vector3.ZERO, "y": 0.0, "vy": 0.0, "dir": Vector3.ZERO,
		"hit": false, "cool": 40 + rng.randi_range(0, 50), "circle": 1.0 if rng.randf() < 0.5 else -1.0, "phase": 1}
	next_id += 1
	foes.append(f)
	ev("spawn", {"id": f["id"], "kind": kind})
	return f

func live_foes() -> Array:
	return foes.filter(func(f): return f["state"] != "dead")

# ------------------------------------------------------------------------------------------------ beats
func _enter_beat(i: int) -> void:
	beat = i
	beat_f = 0
	var b: String = BEATS[i]
	ev("beat", {"beat": b})
	match b:
		"cold_open":
			_start_cut("cold_open")
			objective = ""
		"juno_fight":
			objective = "Get the passengers away from the hound"
			say_hint("Dodge (Shift / A) its lunges. You cannot hurt it as Juno: kicks only push it back.")
			if live_foes().is_empty():
				spawn("hound", Vector3(-1.0, 0, -0.4))
		"transform":
			objective = "Pull the thread"
			say_hint("Press 1 (D-pad up): pull the thread", 100000)
		"brawn_fight":
			objective = "Break the hounds' lacquer"
			say_hint("Heavy attacks (RMB / Y) crack the lacquer coat. Fault Slam (E / B), Masonry Hurl (Q / RB), Fortress (hold R / LB), Gate Charge (F / RT).", 420)
			if live_foes().is_empty():
				spawn("hound", Vector3(1.5, 0, -1.0))
			spawn("hound", Vector3(5.5, 0, 2.6), 90)
		"puzzle":
			objective = "Get through the cargo door at the bow"
			say_hint("The cargo door is jammed shut.")
		"alpha_intro":
			_start_cut("alpha_intro")
			spawn("alpha", Vector3(22.0, 0, 0.0))
			objective = ""
		"alpha":
			objective = "Bring down the Gloss Alpha"
			say_hint("Light hits slide off its coat: heavies, Gate Charge and Fault Slam crack it.", 420)
		"end":
			_start_cut("alpha_down")
			objective = ""

func _next_beat() -> void:
	if beat < BEATS.size() - 1:
		_enter_beat(beat + 1)

func _start_cut(id: String) -> void:
	cut = id
	cut_f = 0
	ev("cut", {"id": id})

func _end_cut() -> void:
	var id := cut
	cut = ""
	ev("cut_end", {"id": id})
	match id:
		"cold_open":
			_next_beat()
		"first_transform":
			_set_form("brawn", true)
			transformed = true
			# the forming throws the hound clear
			for f in live_foes():
				var d: Vector3 = f["pos"] - pl["pos"]
				if d.length() < 5.0:
					f["state"] = "air"; f["sf"] = 0; f["vy"] = 7.0
					f["kb"] = d.normalized() * 6.0
			_next_beat()
		"alpha_intro":
			_next_beat()
		"alpha_down":
			ev("slice_end")

## restart the beat after Juno or BRAWNSTONE goes down (no game over in the slice)
func _restart_beat() -> void:
	ev("restart", {"beat": beat_name()})
	foes = foes.filter(func(f): return f["state"] != "dead")
	for f in foes:
		f["hp"] = f["hp_max"]; f["coat"] = FOE[f["kind"]]["coat"]; f["state"] = "prowl"; f["sf"] = 0; f["kb"] = Vector3.ZERO; f["y"] = 0.0
	pl["hp"] = pl["hp_max"]
	pl["move"] = ""; pl["stun"] = 0; pl["iframes"] = 90

# ------------------------------------------------------------------------------------------------ step
## inp: {move: Vector2 (world x, z), light, heavy, special, hurl, charge, dodge, skip: bool (pressed this frame),
##       fortress: bool (held), form: int (-1, 0 Juno, 1 BRAWNSTONE)}
func step(inp: Dictionary) -> void:
	events.clear()
	frame += 1
	if hint_f > 0:
		hint_f -= 1
		if hint_f == 0:
			hint = ""
	if cut != "":
		cut_f += 1
		if inp.get("skip", false) or cut_f >= int(CUT_LEN.get(cut, 200)):
			_end_cut()
		return
	if hitstop > 0:
		hitstop -= 1
		return
	if beat_name() == "end":
		return                    # the end card: the deck holds still
	beat_f += 1
	_player(inp)
	_foes()
	_shots()
	for w in walls:
		w["f"] = int(w["f"]) + 1
	walls = walls.filter(func(w): return int(w["f"]) < 480)
	_beat_logic(inp)

func _beat_logic(inp: Dictionary) -> void:
	match beat_name():
		"juno_fight":
			thread = minf(1.0, thread + 1.0 / 1500.0)
			if thread >= 1.0 or dodges >= DODGES_TO_THREAD:
				thread = 1.0
				_next_beat()
		"transform":
			if int(inp.get("form", -1)) == 1:
				_start_cut("first_transform")
				pl["move"] = ""
		"brawn_fight":
			if beat_f > 100 and live_foes().is_empty():
				_next_beat()
		"puzzle":
			if door_broken and (pl["pos"] as Vector3).x > BULKHEAD_X + 1.2:
				_next_beat()
		"alpha":
			for f in foes:
				if f["kind"] == "alpha" and float(f["hp"]) <= float(f["hp_max"]) * 0.5 and not phase_done:
					phase_done = true
					f["state"] = "down"; f["sf"] = 0
					ev("phase_end", {"id": f["id"]})
					hitstop = 14
			if phase_done and beat_f > 0:
				_enter_beat(BEATS.find("end"))

# ------------------------------------------------------------------------------------------------ the player
func _set_form(form: String, first: bool = false) -> void:
	var keep_frac: float = float(pl["hp"]) / float(pl["hp_max"])
	pl["form"] = form
	pl["hp_max"] = FORM[form]["hp"]
	pl["hp"] = maxf(1.0, float(pl["hp_max"]) * (1.0 if first else keep_frac))
	pl["move"] = ""
	pl["stun"] = 0
	form_cool = 60
	ev("form", {"form": form, "first": first, "pos": pl["pos"]})
	if form == "brawn":
		_check_hatch()

func _player(inp: Dictionary) -> void:
	var form: String = pl["form"]
	var pos: Vector3 = pl["pos"]
	var yaw: float = pl["yaw"]
	if form_cool > 0:
		form_cool -= 1
	for k in (pl["cool"] as Dictionary).keys():
		pl["cool"][k] = maxi(0, int(pl["cool"][k]) - 1)
	pl["spark"] = minf(3.0, float(pl["spark"]) + 1.0 / 240.0)
	if int(pl["iframes"]) > 0:
		pl["iframes"] = int(pl["iframes"]) - 1
	# form switch (after the first transformation)
	var want := int(inp.get("form", -1))
	if transformed and want >= 0 and form_cool == 0 and pl["move"] == "" and int(pl["stun"]) == 0:
		var nf := "brawn" if want == 1 else "human"
		if nf != form:
			_set_form(nf)
			return
	# buffer presses (10 frames)
	for k in ["light", "heavy", "special", "hurl", "charge", "dodge"]:
		if inp.get(k, false):
			pl["buf"] = k
			pl["buf_f"] = 10
	if int(pl["buf_f"]) > 0:
		pl["buf_f"] = int(pl["buf_f"]) - 1
	else:
		pl["buf"] = ""
	var mv: Vector2 = inp.get("move", Vector2.ZERO)
	if mv.length() > 1.0:
		mv = mv.normalized()
	var kb: Vector3 = pl["kb"]
	pos += kb * DT
	pl["kb"] = kb.move_toward(Vector3.ZERO, 30.0 * DT)
	if int(pl["stun"]) > 0:
		pl["stun"] = int(pl["stun"]) - 1
		pl["pos"] = _collide(pos, FORM[form]["radius"], true)
		return
	# dodge
	if int(pl["dodge_f"]) > 0:
		pl["dodge_f"] = int(pl["dodge_f"]) - 1
		var sp := 9.5 if form == "human" else 6.5
		pos += (pl["dodge_dir"] as Vector3) * sp * DT
		pl["pos"] = _collide(pos, FORM[form]["radius"], true)
		return
	if pl["move"] != "":
		_run_move(inp)
		return
	var b: String = pl["buf"]
	if b == "dodge":
		var dd := Vector3(mv.x, 0, mv.y)
		if dd.length() < 0.2:
			dd = -fwd(yaw)
		pl["dodge_dir"] = dd.normalized()
		pl["dodge_f"] = 18 if form == "human" else 14
		pl["iframes"] = 16 if form == "human" else 10
		pl["buf"] = ""
		ev("dodge", {"form": form})
		return
	if b != "":
		var mn := _move_for(b, "")
		if mn != "":
			pl["buf"] = ""
			_start_move(mn)
			_run_move(inp)             # the press frame is the move's frame 0
			return
	if inp.get("fortress", false):
		var fm := "b_P3" if form == "brawn" else "h_P2"
		_start_move(fm)
		_run_move(inp)
		return
	# walk / run
	var speed: float = FORM[form]["run"]
	var v := Vector3(mv.x, 0, mv.y) * speed
	pl["vel"] = v
	if v.length() > 0.1:
		var ty := atan2(v.x, v.z)
		yaw = _turn(yaw, ty, float(FORM[form]["turn"]) * DT)
	pos += v * DT
	pl["yaw"] = yaw
	pl["pos"] = _collide(pos, FORM[form]["radius"], true)
	_check_hatch()

static func _turn(a: float, b: float, step_r: float) -> float:
	var d := wrapf(b - a, -PI, PI)
	return a + clampf(d, -step_r, step_r)

## which move a press starts (chain = the move it follows from, "" from neutral)
func _move_for(press: String, chain: String) -> String:
	var form: String = pl["form"]
	if chain != "":
		var r := move_row(chain)
		if r == null:
			return ""
		if press == "light" and r.next_l != "":
			return r.next_l
		if press == "heavy" and r.next_h != "":
			return r.next_h
		return ""
	if form == "human":
		match press:
			"light": return "h_L1"
			"heavy": return "h_H"
			"special": return "h_S"
			"hurl": return "h_P3"
	else:
		match press:
			"light": return "b_L1"
			"heavy": return "b_H"
			"special": return "b_S" if _can_pay("b_S") else ""
			"hurl": return "b_P2" if _can_pay("b_P2") else ""
			"charge": return "b_P4" if _can_pay("b_P4") else ""
	return ""

const COOL := {"b_S": 120, "b_P2": 150, "b_P4": 150, "h_S": 30}

func _can_pay(mn: String) -> bool:
	var r := move_row(mn)
	if int((pl["cool"] as Dictionary).get(mn, 0)) > 0:
		return false
	return float(pl["spark"]) >= float(r.cost) if r else false

func _start_move(mn: String) -> void:
	var r := move_row(mn)
	if r == null:
		return
	pl["move"] = mn
	pl["mf"] = 0
	pl["hit_ids"] = []
	pl["charge_d"] = 0.0
	pl["held"] = true
	pl["hold_f"] = 0
	pl["spark"] = float(pl["spark"]) - float(r.cost)
	if COOL.has(mn):
		pl["cool"][mn] = COOL[mn]
	# soft lock: face the nearest foe ahead (or the lever, for the thread)
	var pos: Vector3 = pl["pos"]
	var best := 99.0
	var by: float = pl["yaw"]
	var reach := (9.0 if mn == "b_S" else 5.5) if pl["form"] == "brawn" else 4.6
	for f in live_foes():
		if f["state"] == "wait":
			continue
		var d: Vector3 = f["pos"] - pos
		var ang := absf(wrapf(atan2(d.x, d.z) - float(pl["yaw"]), -PI, PI))
		if d.length() < reach and ang < 1.9 and d.length() < best:
			best = d.length(); by = atan2(d.x, d.z)
	if mn == "h_S" and not lever_pulled and pos.distance_to(LEVER) < THREAD_REACH and pos.distance_to(LEVER) < best:
		by = yaw_to(pos, LEVER)
	pl["yaw"] = by
	ev("move", {"move": mn, "name": r.move_name, "form": pl["form"], "pos": pl["pos"], "yaw": by})

## frames of a move: startup [0, s), active [s, s + a), recovery [s + a, s + a + r). Fortress holds its active window
## while the button is held (up to 3 s).
func move_phase(mn: String, mf: int) -> String:
	var r := move_row(mn)
	if mf < r.startup_f:
		return "startup"
	var act := r.active_f
	if mn == "b_P3":
		act = int(pl.get("hold_f", act)) if not pl.get("held", false) else 100000
	if mf < r.startup_f + act:
		return "active"
	if mf < r.startup_f + act + r.recovery_f:
		return "recovery"
	return "done"

func _run_move(inp: Dictionary) -> void:
	var mn: String = pl["move"]
	var r := move_row(mn)
	var mf: int = pl["mf"]
	var pos: Vector3 = pl["pos"]
	var yaw: float = pl["yaw"]
	var form: String = pl["form"]
	var ph := move_phase(mn, mf)
	# Fortress: held
	if mn == "b_P3" or mn == "h_P2":
		if pl["held"] and not inp.get("fortress", false) and mf >= r.startup_f:
			pl["held"] = false
			pl["hold_f"] = mf - r.startup_f + 1
			if mn == "b_P3" and int(pl["hold_f"]) >= 20:
				_ring(pos, 2.6, 10.0, 4.5)
				ev("fortress_burst", {"pos": pos})
		if mn == "b_P3" and pl["held"] and mf - r.startup_f > 180:
			pl["held"] = false
			pl["hold_f"] = 181
		if mn == "h_P2" and pl["held"] and mf - r.startup_f >= r.active_f:
			pl["held"] = false
			pl["hold_f"] = r.active_f
		if mn == "b_P3" and mf == r.startup_f:
			ev("fortress_up", {"pos": pos})
		# Bulwark Step is not in the slice: Fortress stands still
	# lunge: spread over startup + active
	if r.lunge > 0.0 and (ph == "startup" or ph == "active") and mn != "b_P4":
		pos += fwd(yaw) * (r.lunge / float(r.startup_f + r.active_f))
	# Gate Charge: a run that builds speed over its first 8 active frames
	if mn == "b_P4" and ph == "active":
		var k := mf - r.startup_f
		var sp := lerpf(6.0, 14.0, clampf(k / 8.0, 0.0, 1.0))
		var before := pos
		pos += fwd(yaw) * sp * DT
		pos = _collide(pos, FORM[form]["radius"], true)
		pl["charge_d"] = float(pl["charge_d"]) + before.distance_to(pos)
		if k % 3 == 0:
			ev("charge_dust", {"pos": pos, "yaw": yaw})
		_door_contact(pos, true)
	if ph == "active":
		_hits(mn, r, mf - r.startup_f)
	pl["pos"] = _collide(pos, FORM[form]["radius"], true)
	_check_hatch()
	# chains: the next press is taken from the end of the active window on
	var chain_from := r.startup_f + (r.active_f if mn != "b_P3" else 0)
	if mf >= chain_from and pl["buf"] in ["light", "heavy"] and mn != "b_P3":
		var nx := _move_for(pl["buf"], mn)
		if nx != "":
			pl["buf"] = ""
			_start_move(nx)
			_run_move(inp)
			return
	pl["mf"] = mf + 1
	if move_phase(mn, mf + 1) == "done":
		pl["move"] = ""
		ev("move_end", {"move": mn})

## the move's hits, on the active frame `af`
func _hits(mn: String, r: JunoTypes.RowMoves, af: int) -> void:
	var pos: Vector3 = pl["pos"]
	var yaw: float = pl["yaw"]
	var f3 := fwd(yaw)
	var form: String = pl["form"]
	match mn:
		"b_S":
			if af == 0:
				_fault_slam(pos, yaw)
			return
		"b_P2":
			if af == 0:
				var at := pos + f3 * 1.2 + Vector3(0, 2.0, 0)
				shots.append({"pos": at, "vel": f3 * 17.0 + Vector3(0, 1.5, 0), "f": 0})
				ev("hurl", {"from": pos + f3 * 0.9, "pos": at})
			return
		"b_P3", "h_P2":
			return
		"h_S":
			if af == 0:
				_thread_pull(pos, yaw)
			return
	var hl: Array = moves[mn]["hits"]
	for h in hl:
		var hd: Dictionary = h
		var reach := float(hd.get("reach", 1.0))
		var rad := float(hd.get("radius", 0.6))
		var centre := pos + f3 * reach
		for f in live_foes():
			if f["state"] == "wait" or (pl["hit_ids"] as Array).has(f["id"]):
				continue
			var fr: float = FOE[f["kind"]]["radius"]
			var fp: Vector3 = f["pos"]
			var hit := fp.distance_to(centre) <= rad + fr
			if mn == "b_P4":
				hit = fp.distance_to(pos) <= float(FORM["brawn"]["radius"]) + fr + 0.35
			if hit:
				(pl["hit_ids"] as Array).append(f["id"])
				var dmg := float(hd.get("dmg", 0))
				if form == "human":
					dmg = 0.0               # "you cannot hurt it as Juno": kicks push and stagger, never wound
				_damage(f, dmg, str(hd.get("kind", "light")), (fp - pos).normalized(), float(hd.get("push", 1.0)),
					int(hd.get("stagger", 6)), bool(hd.get("launch", false)), mn)
		# the jammed door and the lever answer to hits too
		if (pl["hit_ids"] as Array).has(-1) == false:
			if mn != "b_P4" and centre.distance_to(Vector3(BULKHEAD_X, 0, clampf(centre.z, -DOOR_Z, DOOR_Z))) < rad + 0.2 and not door_broken:
				(pl["hit_ids"] as Array).append(-1)
				ev("door_clang", {"pos": centre})
				say_hint("The door is jammed. It needs something heavy moving fast.", 240)
			if form == "human" and not lever_pulled and centre.distance_to(LEVER) < rad + 0.5:
				(pl["hit_ids"] as Array).append(-1)
				_pull_lever()

func _damage(f: Dictionary, dmg: float, kind: String, dir: Vector3, push: float, stagger: int, launch: bool, src: String) -> void:
	var heavy := kind in ["heavy", "launcher", "spike", "super", "finisher", "power"]
	var coat := int(f["coat"])
	if coat > 0:
		if heavy:
			f["coat"] = coat - 1
			dmg *= 0.6
			ev("coat_crack", {"id": f["id"], "pos": f["pos"], "left": coat - 1})
		else:
			dmg *= 0.0 if f["kind"] == "alpha" else 0.25
			ev("slide", {"id": f["id"], "pos": f["pos"]})
	f["hp"] = float(f["hp"]) - dmg
	log_hits.append([frame, src, f["id"], dmg])
	var scale: float = FOE[f["kind"]]["scale"]
	f["kb"] = dir * push * 2.2 / scale
	var stop := 4
	if heavy:
		stop = 7
	if launch and f["kind"] != "alpha":
		f["state"] = "air"; f["sf"] = 0; f["vy"] = 8.0
	elif f["state"] != "air" and f["state"] != "buried":
		f["state"] = "stagger"; f["sf"] = 0; f["stun"] = int(stagger * (1.6 if f["kind"] == "hound" else 0.8))
	if float(f["hp"]) <= 0.0 and f["kind"] != "alpha":
		f["hp"] = 0.0
		f["state"] = "air" if f["state"] == "air" else "dying"
		f["sf"] = 0
		f["vy"] = maxf(float(f["vy"]), 5.0)
		f["kb"] = dir * 7.0
		stop = 11
		ev("ko", {"id": f["id"], "pos": f["pos"], "src": src})
	hitstop = maxi(hitstop, stop)
	ev("hit", {"id": f["id"], "pos": f["pos"] + Vector3(0, 0.7 * scale, 0), "dmg": dmg, "kind": kind, "src": src, "heavy": heavy})

func _fault_slam(pos: Vector3, yaw: float) -> void:
	var f3 := fwd(yaw)
	var a := pos + f3 * 1.0
	var length := 8.0
	# the line stops at a bulwark, the bulkhead, or a container
	var end_d := length
	for i in 32:
		var d := 1.0 + i * 0.25
		var p := pos + f3 * d
		if _blocked(p, 0.3):
			end_d = d - 1.0
			break
	var b := pos + f3 * (1.0 + end_d)
	ev("fault", {"from": a, "to": b, "yaw": yaw})
	for f in live_foes():
		if f["state"] == "wait":
			continue
		var fp: Vector3 = f["pos"]
		var t := clampf((fp - a).dot(f3), 0.0, end_d)
		if fp.distance_to(a + f3 * t) < 0.9 + float(FOE[f["kind"]]["radius"]):
			_damage(f, 12.0, "power", f3, 3.2, 20, true, "b_S")
			if f["kind"] == "alpha":
				f["state"] = "stagger"; f["sf"] = 0; f["stun"] = 40
	walls.append({"pos": b, "dir": f3, "f": 0})
	ev("wall", {"pos": b, "yaw": yaw})
	if _door_near(b, 1.0):
		say_hint("The wall holds the door shut harder. It needs a charge.", 200)

func _ring(pos: Vector3, rad: float, dmg: float, push: float) -> void:
	for f in live_foes():
		if f["state"] == "wait":
			continue
		var d: Vector3 = (f["pos"] as Vector3) - pos
		if d.length() < rad + float(FOE[f["kind"]]["radius"]):
			_damage(f, dmg, "heavy", d.normalized(), push, 14, false, "b_P3")

func _thread_pull(pos: Vector3, yaw: float) -> void:
	var f3 := fwd(yaw)
	var best: Dictionary = {}
	var bd := THREAD_REACH
	for f in live_foes():
		if f["state"] == "wait":
			continue
		var d: Vector3 = (f["pos"] as Vector3) - pos
		if d.length() < bd and f3.dot(d.normalized()) > 0.5:
			bd = d.length(); best = f
	var lever_d := pos.distance_to(LEVER)
	if not lever_pulled and lever_d < THREAD_REACH and lever_d <= bd + 0.01 and f3.dot((LEVER - pos).normalized()) > 0.5:
		ev("thread", {"from": pos, "to": LEVER + Vector3(0, 1.1, 0)})
		_pull_lever()
		return
	if best.is_empty():
		ev("thread", {"from": pos, "to": pos + f3 * THREAD_REACH + Vector3(0, 1.0, 0), "miss": true})
		return
	var fp: Vector3 = best["pos"]
	ev("thread", {"from": pos, "to": fp + Vector3(0, 0.6, 0)})
	best["kb"] = (pos - fp).normalized() * 6.0
	best["state"] = "down"; best["sf"] = 0
	best["stun"] = 70 if best["kind"] == "hound" else 30
	ev("trip", {"id": best["id"], "pos": fp})
	hitstop = maxi(hitstop, 6)

func _pull_lever() -> void:
	lever_pulled = true
	cover_down = true
	ev("lever", {"pos": LEVER})
	ev("cover", {})
	say_hint("The steel cover is down over the hatch. Now the door: Gate Charge (F / RT) needs a run-up.", 360)

# ------------------------------------------------------------------------------------------------ the rotten hatch, the door
func on_hatch(p: Vector3) -> bool:
	return HATCH.has_point(Vector2(p.x, p.z))

func _check_hatch() -> void:
	if pl["form"] != "brawn" or cover_down:
		return
	var p: Vector3 = pl["pos"]
	if on_hatch(p):
		hatch_holes += 1
		ev("hatch_fall", {"pos": p})
		pl["hp"] = maxf(1.0, float(pl["hp"]) - 12.0)
		pl["pos"] = Vector3(HATCH.position.x - 1.1, 0, clampf(p.z, -3.0, 3.0))
		pl["move"] = ""
		pl["stun"] = 70
		pl["kb"] = Vector3.ZERO
		say_hint("The hold hatch is rotten: BRAWNSTONE is too heavy for it. Juno is light (0 / D-pad down).", 420)

func _door_near(p: Vector3, r: float) -> bool:
	return absf(p.x - BULKHEAD_X) < r and absf(p.z) < DOOR_Z + 0.3

func _door_contact(p: Vector3, charging: bool) -> void:
	if door_broken:
		return
	var rad: float = FORM[pl["form"]]["radius"]
	if p.x + rad >= BULKHEAD_X - 0.05 and absf(p.z) < DOOR_Z:
		if charging and float(pl["charge_d"]) >= CHARGE_BREAK:
			door_broken = true
			ev("door_break", {"pos": Vector3(BULKHEAD_X, 1.5, 0)})
			hitstop = 12
			say_hint("", 1)
		elif charging and not (pl["hit_ids"] as Array).has(-2):
			(pl["hit_ids"] as Array).append(-2)
			ev("door_clang", {"pos": Vector3(BULKHEAD_X, 1.2, p.z), "charge": pl["charge_d"]})
			if cover_down:
				say_hint("Not enough run-up. Start the charge further back.", 300)
			else:
				say_hint("Not enough run-up, and the rotten hatch is in the way.", 300)
			pl["move"] = ""
			pl["stun"] = 24
			pl["kb"] = Vector3(-4, 0, 0)

## the way to a point on the other side of the bulkhead once the door is open: first to the front of the door on this
## side, then through it (a straight line pinned the Alpha and the player against the wall either side of it)
func via_door(from: Vector3, to: Vector3) -> Vector3:
	if not door_broken:
		return to
	var mid := BULKHEAD_X + BULKHEAD_T * 0.5
	var a := from.x < mid
	if a == (to.x < mid):
		return to
	var side := -1.0 if a else 1.0
	var dz := clampf(from.z, -DOOR_Z + 0.45, DOOR_Z - 0.45)
	if absf(from.z) < DOOR_Z - 0.3 and absf(from.x - mid) < 1.4:
		return Vector3(mid - side * 1.8, from.y, dz)
	return Vector3(mid + side * 1.3, from.y, dz)

# ------------------------------------------------------------------------------------------------ collision
func _rects() -> Array:
	var out: Array = OBST.duplicate()
	out.append(Rect2(BULKHEAD_X, -4.6, BULKHEAD_T, 4.6 - DOOR_Z))
	out.append(Rect2(BULKHEAD_X, DOOR_Z, BULKHEAD_T, 4.6 - DOOR_Z))
	if not door_broken:
		out.append(Rect2(BULKHEAD_X, -DOOR_Z, BULKHEAD_T, DOOR_Z * 2.0))
	return out

func _blocked(p: Vector3, r: float) -> bool:
	if absf(p.z) > Z_MAX - r or p.x < X_MIN + r or p.x > X_MAX - r:
		return true
	for rc in _rects():
		var q := Vector2(clampf(p.x, (rc as Rect2).position.x, (rc as Rect2).end.x), clampf(p.z, (rc as Rect2).position.y, (rc as Rect2).end.y))
		if q.distance_to(Vector2(p.x, p.z)) < r:
			return true
	for po in POSTS:
		if Vector2(p.x, p.z).distance_to(po[0]) < r + float(po[1]):
			return true
	return false

func _collide(p: Vector3, r: float, with_walls: bool) -> Vector3:
	p.x = clampf(p.x, X_MIN + r, X_MAX - r)
	p.z = clampf(p.z, -Z_MAX + r, Z_MAX - r)
	for rc in _rects():
		var R: Rect2 = rc
		var q := Vector2(clampf(p.x, R.position.x, R.end.x), clampf(p.z, R.position.y, R.end.y))
		var d := Vector2(p.x, p.z) - q
		if d.length() < r:
			if d.length() < 1e-5:
				# centre inside: push out the shortest way along x
				var lx := p.x - R.position.x
				var rx := R.end.x - p.x
				p.x = R.position.x - r if lx < rx else R.end.x + r
			else:
				var n := d.normalized() * (r - d.length())
				p.x += n.x; p.z += n.y
	for po in POSTS:
		var c: Vector2 = po[0]
		var dp := Vector2(p.x, p.z) - c
		var rr: float = r + float(po[1])
		if dp.length() < rr:
			var nn := dp.normalized() if dp.length() > 1e-4 else Vector2(-1, 0)
			p.x = c.x + nn.x * rr; p.z = c.y + nn.y * rr
	if with_walls:
		for w in walls:
			var wp: Vector3 = w["pos"]
			var d2 := Vector2(p.x - wp.x, p.z - wp.z)
			if d2.length() < r + 1.0 and d2.length() > 1e-4:
				var n2 := d2.normalized() * (r + 1.0 - d2.length())
				p.x += n2.x; p.z += n2.y
	return p

# ------------------------------------------------------------------------------------------------ foes
func _foes() -> void:
	var ppos: Vector3 = pl["pos"]
	for f in foes:
		var st: String = f["state"]
		if st == "dead":
			continue
		var kind: String = f["kind"]
		var fd: Dictionary = FOE[kind]
		var pos: Vector3 = f["pos"]
		var kb: Vector3 = f["kb"]
		pos += kb * DT
		f["kb"] = kb.move_toward(Vector3.ZERO, 18.0 * DT)
		f["sf"] = int(f["sf"]) + 1
		var sf: int = f["sf"]
		var way := via_door(pos, ppos)
		var to_p := way - pos
		var dist := Vector2(to_p.x, to_p.z).length()
		if way != ppos:
			dist += Vector2(ppos.x - way.x, ppos.z - way.z).length()     # the path through the door, not through the wall
		match st:
			"wait":
				if sf >= int(f["delay"]):
					f["state"] = "prowl"; f["sf"] = 0
					ev("hound_in", {"id": f["id"]})
			"prowl":
				f["yaw"] = _turn(float(f["yaw"]), atan2(to_p.x, to_p.z), 6.0 * DT)
				var want := 3.6 if kind == "hound" else 4.2
				var radial := to_p.normalized() * clampf(dist - want, -1.0, 1.0)
				var tang := Vector3(-to_p.z, 0, to_p.x).normalized() * float(f["circle"]) * 0.55
				pos += (radial + tang).normalized() * (3.2 if kind == "hound" else 3.0) * DT * minf(1.0, (radial + tang).length())
				f["cool"] = int(f["cool"]) - 1
				if kind == "alpha" and int(f["cool"]) <= 0 and dist >= 6.0 and dist < 12.0 and cut == "":
					# far away: it scrapes the deck, head down, plates flared, then rushes in a straight line
					f["state"] = "scrape"; f["sf"] = 0; f["hit"] = false
					ev("scrape", {"id": f["id"], "pos": pos})
				elif int(f["cool"]) <= 0 and dist < 6.5 and cut == "":
					# alpha: a tail sweep when the player is close and beside or behind it
					var side := absf(wrapf(atan2(to_p.x, to_p.z) - float(f["yaw"]), -PI, PI))
					if kind == "alpha" and dist < 3.4 and side > 1.2:
						f["state"] = "sweep"; f["sf"] = 0; f["hit"] = false
						ev("sweep_windup", {"id": f["id"]})
					elif kind == "alpha" and dist < 3.6 and int(f.get("n_slam", 0)) <= int(f.get("n_lunge", 0)):
						# THE COAT's tells: it rears up with its plates flared, then crashes down (a ring on the deck)
						f["state"] = "rear"; f["sf"] = 0; f["hit"] = false
						f["n_slam"] = int(f.get("n_slam", 0)) + 1
						ev("rear", {"id": f["id"], "pos": pos})
					else:
						f["state"] = "windup"; f["sf"] = 0
						ev("windup", {"id": f["id"]})
			"windup":
				f["yaw"] = _turn(float(f["yaw"]), atan2(to_p.x, to_p.z), 9.0 * DT)
				if sf >= int(fd["windup"]):
					f["state"] = "lunge"; f["sf"] = 0; f["hit"] = false
					f["dir"] = fwd(float(f["yaw"]))
					f["n_lunge"] = int(f.get("n_lunge", 0)) + 1
					ev("lunge", {"id": f["id"]})
			"rear":
				f["yaw"] = _turn(float(f["yaw"]), atan2(to_p.x, to_p.z), 3.0 * DT)
				if sf >= ALPHA_REAR_F:
					f["state"] = "slam"; f["sf"] = 0
			"slam":
				if sf == 2 and not f["hit"]:
					f["hit"] = true
					var at: Vector3 = pos + fwd(float(f["yaw"])) * 1.3
					ev("alpha_slam", {"id": f["id"], "pos": at})
					var dp := Vector2(ppos.x - at.x, ppos.z - at.z).length()
					if dp < ALPHA_SLAM_R + float(FORM[pl["form"]]["radius"]):
						_hurt_player(18.0, f)
				if sf >= 46:
					f["state"] = "prowl"; f["sf"] = 0; f["cool"] = 50
			"scrape":
				f["yaw"] = _turn(float(f["yaw"]), atan2(to_p.x, to_p.z), 4.0 * DT)
				if sf % 14 == 7:
					ev("scrape_dust", {"id": f["id"], "pos": pos + fwd(float(f["yaw"])) * 1.2})
				if sf >= ALPHA_SCRAPE_F:
					f["state"] = "rush"; f["sf"] = 0; f["hit"] = false
					f["dir"] = fwd(float(f["yaw"]))
					ev("rush", {"id": f["id"], "pos": pos})
			"rush":
				pos += (f["dir"] as Vector3) * 13.0 * DT
				if not f["hit"]:
					var rr: float = float(fd["radius"]) + float(FORM[pl["form"]]["radius"]) + 0.2
					if Vector2(ppos.x - pos.x, ppos.z - pos.z).length() < rr:
						f["hit"] = true
						_hurt_player(16.0, f)
				# a Fault Slam wall in its path: it runs head first into the stone and is stunned (its strength,
				# straight-line speed, turned against it)
				for w in walls:
					var wp: Vector3 = w["pos"]
					if Vector2(pos.x - wp.x, pos.z - wp.z).length() < float(fd["radius"]) + 1.15:
						f["state"] = "stagger"; f["sf"] = 0; f["stun"] = 90
						f["kb"] = -(f["dir"] as Vector3) * 4.0
						ev("wall_crash", {"id": f["id"], "pos": (pos + wp) * 0.5 + Vector3(0, 1.2, 0)})
						hitstop = maxi(hitstop, 10)
						break
				if f["state"] == "rush" and (sf >= 34 or _blocked(pos + (f["dir"] as Vector3) * 0.6, float(fd["radius"]))):
					f["state"] = "recover"; f["sf"] = 0
					ev("rush_stop", {"id": f["id"], "pos": pos})
			"lunge":
				pos += (f["dir"] as Vector3) * float(fd["lunge_v"]) * DT * (1.0 if sf < 16 else 0.3)
				if sf >= 2 and sf <= 14 and not f["hit"]:
					var reach_r: float = float(fd["radius"]) + float(FORM[pl["form"]]["radius"]) + 0.25
					var dd := Vector2(ppos.x - pos.x, ppos.z - pos.z).length()
					if dd < reach_r:
						f["hit"] = true
						_hurt_player(float(fd["dmg"]), f)
					elif dd < reach_r + 0.9 and int(pl["dodge_f"]) > 0:
						# a near miss inside the dodge: as good as dodging through it
						f["hit"] = true
						if beat_name() == "juno_fight":
							dodges += 1
							thread = minf(1.0, thread + 1.0 / DODGES_TO_THREAD)
						ev("perfect_dodge", {"pos": ppos, "id": f["id"]})
				if sf >= 22:
					f["state"] = "recover"; f["sf"] = 0
			"sweep":
				if sf == 26 and not f["hit"]:
					f["hit"] = true
					ev("sweep", {"id": f["id"], "pos": pos})
					if dist < 2.9 + float(FORM[pl["form"]]["radius"]):
						_hurt_player(14.0, f)
				if sf >= 50:
					f["state"] = "prowl"; f["sf"] = 0; f["cool"] = 60
			"recover":
				if sf >= (40 if kind == "hound" else 34):
					f["state"] = "prowl"; f["sf"] = 0
					f["cool"] = int((50 + rng.randi_range(0, 70)) / (1.4 if kind == "alpha" else 1.0))
					if rng.randf() < 0.35:
						f["circle"] = -float(f["circle"])
			"stagger", "down", "buried":
				if sf >= int(f.get("stun", 20)):
					f["state"] = "prowl"; f["sf"] = 0; f["cool"] = 30 + rng.randi_range(0, 40)
			"air", "dying":
				f["vy"] = float(f["vy"]) - GRAV * DT
				f["y"] = float(f["y"]) + float(f["vy"]) * DT
				if float(f["y"]) <= 0.0 and sf > 2:
					f["y"] = 0.0
					ev("land", {"id": f["id"], "pos": pos})
					if float(f["hp"]) <= 0.0:
						f["state"] = "dead"; f["sf"] = 0
						ev("dead", {"id": f["id"], "pos": pos})
					else:
						f["state"] = "down"; f["sf"] = 0; f["stun"] = 40
		if f["state"] != "dead":
			f["pos"] = _collide(pos, float(fd["radius"]), true)
	# foes keep apart from each other and from the player
	for i in foes.size():
		for j in range(i + 1, foes.size()):
			var a: Dictionary = foes[i]
			var b: Dictionary = foes[j]
			if a["state"] in ["dead", "wait"] or b["state"] in ["dead", "wait"]:
				continue
			var d: Vector3 = (b["pos"] as Vector3) - (a["pos"] as Vector3)
			var rr: float = float(FOE[a["kind"]]["radius"]) + float(FOE[b["kind"]]["radius"])
			if d.length() < rr and d.length() > 1e-4:
				var push := d.normalized() * (rr - d.length()) * 0.5
				a["pos"] = (a["pos"] as Vector3) - push
				b["pos"] = (b["pos"] as Vector3) + push
	for f in live_foes():
		if f["state"] in ["wait", "air", "dying"]:
			continue
		var d: Vector3 = (pl["pos"] as Vector3) - (f["pos"] as Vector3)
		var rr: float = float(FOE[f["kind"]]["radius"]) + float(FORM[pl["form"]]["radius"])
		if d.length() < rr and d.length() > 1e-4:
			f["pos"] = (f["pos"] as Vector3) - d.normalized() * (rr - d.length())

func _hurt_player(dmg: float, f: Dictionary) -> void:
	var ppos: Vector3 = pl["pos"]
	var from: Vector3 = f["pos"]
	if int(pl["iframes"]) > 0:
		if int(pl["dodge_f"]) > 0:
			dodges += 1 if beat_name() == "juno_fight" else 0
			thread = minf(1.0, thread + (1.0 / DODGES_TO_THREAD if beat_name() == "juno_fight" else 0.0))
			ev("perfect_dodge", {"pos": ppos, "id": f["id"]})
		return
	var mn: String = pl["move"]
	var to_f := (from - ppos).normalized()
	var front := fwd(float(pl["yaw"])).dot(to_f) > 0.2
	if (mn == "b_P3" or mn == "h_P2") and front and move_phase(mn, int(pl["mf"])) != "recovery":
		var r := move_row(mn)
		# Set in Stone: the guard was raised within 8 frames of the hit
		if mn == "b_P3" and int(pl["mf"]) <= r.startup_f + 8:
			f["state"] = "buried"; f["sf"] = 0; f["stun"] = 110
			f["kb"] = Vector3.ZERO
			ev("set_in_stone", {"id": f["id"], "pos": from})
			_damage(f, 10.0, "heavy", -to_f, 0.0, 0, false, "K")
			f["state"] = "buried"; f["sf"] = 0; f["stun"] = 110
			hitstop = maxi(hitstop, 10)
		else:
			f["state"] = "stagger"; f["sf"] = 0; f["stun"] = 36
			f["kb"] = -to_f * 5.0
			ev("block", {"pos": ppos + to_f * 0.9 + Vector3(0, 1.4, 0), "form": pl["form"]})
			hitstop = maxi(hitstop, 5)
		return
	pl["hp"] = float(pl["hp"]) - dmg
	var armour: bool = pl["form"] == "brawn" and mn in ["b_P4", "b_L3", "b_H", "b_H2", "b_S"]
	if not armour:
		pl["move"] = ""
		pl["stun"] = 20 if pl["form"] == "human" else 14
		pl["kb"] = -to_f * (6.0 if pl["form"] == "human" else 2.5)
	hitstop = maxi(hitstop, 6)
	ev("hurt", {"pos": ppos + Vector3(0, 1.0, 0), "dmg": dmg})
	if float(pl["hp"]) <= 0.0:
		_restart_beat()

# ------------------------------------------------------------------------------------------------ Masonry Hurl blocks
func _shots() -> void:
	var keep: Array = []
	for s in shots:
		var p: Vector3 = s["pos"]
		var v: Vector3 = s["vel"]
		v.y -= 7.0 * DT
		p += v * DT
		s["pos"] = p; s["vel"] = v
		s["f"] = int(s["f"]) + 1
		var burst := false
		for f in live_foes():
			if f["state"] == "wait":
				continue
			var fp: Vector3 = f["pos"]
			var sc: float = FOE[f["kind"]]["scale"]
			if Vector2(fp.x - p.x, fp.z - p.z).length() < float(FOE[f["kind"]]["radius"]) + 0.55 and p.y < 1.6 * sc + 0.5:
				_damage(f, 16.0, "power", v.normalized(), 4.0, 18, false, "b_P2")
				burst = true
				break
		if p.y <= 0.3 or _blocked(Vector3(p.x, 0, p.z), 0.2) or int(s["f"]) > 90:
			burst = true
		if burst:
			ev("shatter", {"pos": p})
			for f in live_foes():
				var d: Vector3 = (f["pos"] as Vector3) - Vector3(p.x, 0, p.z)
				if d.length() < 1.8 and f["state"] != "wait":
					_damage(f, 6.0, "light", d.normalized(), 2.0, 8, false, "b_P2_burst")
		else:
			keep.append(s)
	shots = keep

# ------------------------------------------------------------------------------------------------ checkpoints, hashing
func reached(cp: String) -> bool:
	var i := BEATS.find(cp)
	if cp == "cut:first_transform":
		return cut == "first_transform" or beat > BEATS.find("transform")
	return i >= 0 and beat >= i

func state_hash() -> String:
	var s := "%d|%d|%s|%.3f,%.3f|%.1f" % [frame, beat, pl["form"], (pl["pos"] as Vector3).x, (pl["pos"] as Vector3).z, float(pl["hp"])]
	for f in foes:
		s += "|%s:%s:%.2f,%.2f:%.1f" % [f["kind"], f["state"], (f["pos"] as Vector3).x, (f["pos"] as Vector3).z, float(f["hp"])]
	return s.md5_text()
