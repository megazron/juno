## The slice's HUD, pause menu and test (cheat) menu. Kept sparse and hard-edged: thin bars, small capitals, the green
## of the thread on near-black. Cutscene captions sit low; the move names are brush-lettered by BrushTitle, not here.
class_name Hud
extends Control

const GREEN := Color("#3cff9a")
const RED := Color("#ff2a3c")
const DIM := Color(0.6, 0.7, 0.66, 0.9)
const INK := Color(0.02, 0.03, 0.03, 0.82)

var sim: SliceSim
var ctl: Controls
var objective: Label
var hint: Label
var caption: Label
var form_lbl: Label
var powers: Label
var center: Label
var menu: VBoxContainer
var menu_title: Label
var menu_kind := ""          # "", "pause", "cheat"
var menu_items: Array = []   # [label, id]
var menu_i := 0
var typed := ""
var pad_seq: Array = []
var caption_t := 0.0
var caption_name: Label
var end_card := false
var end_t := 0.0
var end_lbls: Array = []
var bars := 0.0              # cutscene letterbox, eased in and out
const FONT_HUD := "res://look/fonts/BarlowCondensed-SemiBold.ttf"
const FONT_CAP := "res://look/fonts/Barlow-Medium.ttf"
var f_cap: Font

func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	theme = Theme.new()
	theme.default_font = load(FONT_HUD)
	f_cap = load(FONT_CAP)
	objective = _label(24, Color(0.85, 0.95, 0.9), Vector2(0.5, 0.05))
	objective.name = "objective"
	hint = _label(24, Color(0.9, 1.0, 0.94), Vector2(0.5, 0.79), HORIZONTAL_ALIGNMENT_CENTER, 0.5)
	hint.name = "hint"
	caption_name = _label(22, GREEN, Vector2(0.5, 0.855))
	caption_name.name = "caption_name"
	caption = _label(32, Color(0.95, 0.97, 0.93), Vector2(0.5, 0.905), HORIZONTAL_ALIGNMENT_CENTER, 0.62)
	caption.name = "caption"
	caption.add_theme_font_override("font", f_cap)
	form_lbl = _label(30, GREEN, Vector2(0.03, 0.042), HORIZONTAL_ALIGNMENT_LEFT)
	form_lbl.name = "form"
	powers = _label(21, DIM, Vector2(0.97, 0.89), HORIZONTAL_ALIGNMENT_RIGHT)
	powers.name = "powers"
	center = _label(54, Color(0.92, 0.96, 0.92), Vector2(0.5, 0.42))
	center.name = "center"
	menu_title = _label(40, GREEN, Vector2(0.5, 0.2))
	menu_title.name = "menu_title"
	for spec in [["LEVEL 1-1   THE STORM ON THE FERRY", 38, Color(0.9, 0.95, 0.9), 0.56, FONT_HUD], ["A playable slice, made in Godot", 24, DIM, 0.62, FONT_CAP],
			["NEXT   GLOSS ALPHA, PHASE 2: SPENT THREAD", 24, GREEN, 0.74, FONT_HUD]]:
		var l := _label(spec[1], spec[2], Vector2(0.5, spec[3]))
		l.add_theme_font_override("font", load(spec[4]))
		l.add_theme_constant_override("outline_size", 0)
		l.text = spec[0]
		l.name = "end_%d" % end_lbls.size()
		end_lbls.append(l)
	menu = VBoxContainer.new()
	add_child(menu)

func _label(size: int, col: Color, at: Vector2, align: HorizontalAlignment = HORIZONTAL_ALIGNMENT_CENTER, wrap_w: float = 0.0) -> Label:
	var l := Label.new()
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.9))
	l.add_theme_constant_override("outline_size", 6)
	l.horizontal_alignment = align
	l.set_meta("at", at)
	l.set_meta("align", align)
	l.set_meta("wrap", wrap_w)
	if wrap_w > 0.0:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(l)
	return l

var virtual_size := Vector2.ZERO   # the glitch checks lay the HUD out for 1920x1080 even in a headless run

func vsize() -> Vector2:
	return virtual_size if virtual_size != Vector2.ZERO else get_viewport_rect().size

func text_labels() -> Array:
	return [objective, hint, caption_name, caption, form_lbl, powers, center] + end_lbls

func _place(l: Label) -> void:
	var vs := vsize()
	var at: Vector2 = l.get_meta("at")
	var ww: float = l.get_meta("wrap")
	var sz: Vector2
	if ww > 0.0:
		# a wrapped label: as wide as its text up to the wrap width, as tall as its lines (measured with the font
		# itself: a wrapped Label's own minimum size is not settled until it has been laid out once)
		var fnt: Font = l.get_theme_font("font")
		var fsz: int = l.get_theme_font_size("font_size")
		var one := fnt.get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, fsz)
		var w := minf(one.x + 8.0, vs.x * ww)
		var hh := fnt.get_multiline_string_size(l.text, HORIZONTAL_ALIGNMENT_CENTER, w, fsz).y if l.text != "" else 0.0
		sz = Vector2(w, hh + 4.0)
		l.custom_minimum_size = sz
	else:
		sz = l.get_minimum_size()
	var x := vs.x * at.x
	match int(l.get_meta("align")):
		HORIZONTAL_ALIGNMENT_CENTER: x -= sz.x * 0.5
		HORIZONTAL_ALIGNMENT_RIGHT: x -= sz.x
	l.position = Vector2(x, vs.y * at.y - sz.y * 0.5)
	l.size = sz
	# the box the text is laid out in (a wrapped Label reports a tall size for the frame its text changes on, before
	# it has shaped its lines at the new width; the glitch check measures this box, the one the text is drawn in)
	l.set_meta("rect", Rect2(l.position, sz))

func set_caption(speaker: String, text: String, secs: float = 3.6) -> void:
	caption_name.text = speaker
	caption.text = text
	caption_t = secs

## the first frames of a run: every label shows every character it may ever show, nearly transparent, so the glyphs
## are rasterised during the load and not the first time a caption or a name appears (a hitch in the browser build)
var warming := false
const WARM_CHARS := "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 .,:;!?'()-/+&%"

var warm_saved: Array = []

func begin_warm() -> void:
	warm_saved.clear()
	for l in text_labels() + [menu_title]:
		warm_saved.append([l, (l as Label).text, (l as Label).modulate.a])
	warming = true

func end_warm() -> void:
	warming = false
	for e in warm_saved:
		(e[0] as Label).text = e[1]
		(e[0] as Label).modulate.a = e[2]
	warm_saved.clear()

func update(dt: float) -> void:
	if warming:
		for l in text_labels() + [menu_title]:
			(l as Label).text = WARM_CHARS
			(l as Label).modulate.a = 0.01
		return
	caption_t -= dt
	if caption_t <= 0.0:
		caption.text = ""
		caption_name.text = ""
	var in_cut := sim.cut != ""
	bars = move_toward(bars, 1.0 if in_cut else 0.0, dt * 4.0)
	objective.text = "" if in_cut or end_card else sim.objective.to_upper()
	hint.text = "" if in_cut or caption.text != "" or end_card else sim.hint
	var form: String = sim.pl["form"]
	form_lbl.text = "" if in_cut or end_card else ("JUNO" if form == "human" else "BRAWNSTONE")
	form_lbl.add_theme_color_override("font_color", GREEN if form == "brawn" else Color(0.86, 0.95, 0.9))
	if in_cut or end_card:
		powers.text = ""
	elif not sim.transformed:
		powers.text = "%s KICK\n%s BARGE\n%s DODGE\n%s THREAD PULL" % [ctl.key("light"), ctl.key("heavy"), ctl.key("dodge"), ctl.key("special")]
	elif form == "brawn":
		var cool: Dictionary = sim.pl["cool"]
		var parts: Array = []
		for p in [["special", "b_S", "FAULT SLAM"], ["hurl", "b_P2", "MASONRY HURL"], ["fortress", "b_P3", "FORTRESS"], ["charge", "b_P4", "GATE CHARGE"]]:
			var c := int(cool.get(p[1], 0))
			parts.append("%s %s%s" % [ctl.key(p[0]), p[2], ("  %.1f" % (c / 60.0)) if c > 0 else ""])
		powers.text = "\n".join(parts) + "\n%s JUNO" % ctl.key("form_juno")
	else:
		powers.text = "%s THREAD PULL\n%s TRIP LINE\n%s SPINDLE SHIELD\n%s BRAWNSTONE" % [ctl.key("special"), ctl.key("hurl"), ctl.key("fortress"), ctl.key("form_brawn")]
	center.text = ""
	if end_card:
		end_t += dt
	for k in end_lbls.size():
		var l: Label = end_lbls[k]
		l.visible = end_card
		l.modulate.a = clampf((end_t - 0.9 - k * 0.35) / 0.6, 0.0, 1.0)
	for l in text_labels() + [menu_title]:
		_place(l)
	# the speaker's name sits just above however many lines the caption takes
	caption_name.position.y = caption.position.y - caption_name.size.y + 2.0
	queue_redraw()

func _draw() -> void:
	if sim == null:
		return
	var vs := vsize()
	# the cutscene letterbox, and a soft dark band behind the captions so they read over a lightning flash
	if bars > 0.0:
		var bh := vs.y * 0.085 * Rig.ease_k(bars, "smooth")
		draw_rect(Rect2(0, 0, vs.x, bh), Color(0, 0, 0))
		draw_rect(Rect2(0, vs.y - bh, vs.x, bh), Color(0, 0, 0))
	if caption.text != "":
		var r := Rect2(caption.position - Vector2(40, 34), caption.size + Vector2(80, 50))
		draw_rect(r, Color(0, 0.01, 0.008, 0.45))
	if end_card:
		# the end card: a thin green rule under the title, the level line, what comes next
		var a := clampf((end_t - 0.6) / 0.8, 0.0, 1.0)
		var w := vs.x * 0.3 * a
		draw_rect(Rect2(vs.x * 0.5 - w * 0.5, vs.y * 0.505, w, 2), Color(GREEN, 0.9 * a))
		draw_rect(Rect2(vs.x * 0.5 - w * 0.25, vs.y * 0.69, w * 0.5, 1), Color(GREEN, 0.5 * a))
		return
	if sim.cut != "":
		return
	# the player's bar under the form name; the thread meter (Juno, before the first transformation) or Spark pips
	var x0 := vs.x * 0.03
	var y0 := vs.y * 0.075
	var w := vs.x * 0.2
	var hp: float = float(sim.pl["hp"]) / float(sim.pl["hp_max"])
	draw_rect(Rect2(x0, y0, w, 7), INK)
	draw_rect(Rect2(x0, y0, w * clampf(hp, 0.0, 1.0), 7), GREEN if hp > 0.3 else RED)
	if not sim.transformed:
		draw_rect(Rect2(x0, y0 + 14, w * 0.7, 4), INK)
		draw_rect(Rect2(x0, y0 + 14, w * 0.7 * sim.thread, 4), Color(0.6, 1.0, 0.8))
	elif sim.pl["form"] == "brawn":
		for k in 3:
			var on := float(sim.pl["spark"]) >= k + 1.0
			var c := Vector2(x0 + 8 + k * 22, y0 + 22)
			var pts := PackedVector2Array([c + Vector2(0, -7), c + Vector2(6, 0), c + Vector2(0, 7), c + Vector2(-6, 0)])
			draw_colored_polygon(pts, GREEN if on else Color(0.15, 0.25, 0.2, 0.8))
	# the boss bar
	for f in sim.foes:
		if f["kind"] != "alpha" or f["state"] == "dead" or sim.beat_name() != "alpha":
			continue
		var bw := vs.x * 0.42
		var bx := (vs.x - bw) * 0.5
		var by := vs.y * 0.125
		draw_string(theme.default_font, Vector2(bx, by - 12), "GLOSS ALPHA", HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color(0.9, 0.95, 0.92))
		draw_string(theme.default_font, Vector2(bx + bw, by - 12), "PHASE 1   THE COAT", HORIZONTAL_ALIGNMENT_RIGHT, -1, 20, Color(1.0, 0.35, 0.4))
		draw_rect(Rect2(bx, by, bw, 8), INK)
		draw_rect(Rect2(bx, by, bw * float(f["hp"]) / float(f["hp_max"]), 8), RED)
		draw_line(Vector2(bx + bw * 0.5, by - 3), Vector2(bx + bw * 0.5, by + 11), Color(0.9, 0.95, 0.9, 0.8), 2.0)
		for k in int(SliceSim.FOE["alpha"]["coat"]):
			var c := Vector2(bx + bw + 16 + k * 16, by + 4)
			draw_rect(Rect2(c - Vector2(5, 5), Vector2(10, 10)), Color(0.08, 0.09, 0.1) if k < int(f["coat"]) else Color(0.5, 0.06, 0.08))
	if menu_kind != "":
		draw_rect(Rect2(Vector2.ZERO, vs), Color(0, 0.02, 0.015, 0.72))

# ------------------------------------------------------------------------------------------------ menus
func open_menu(kind: String) -> void:
	menu_kind = kind
	menu_i = 0
	for c in menu.get_children():
		c.queue_free()
	menu_items.clear()
	if kind == "pause":
		menu_title.text = "PAUSED"
		menu_items = [["Resume", "resume"], ["Restart the slice", "restart"], ["Quit", "quit"]]
	elif kind == "cheat":
		menu_title.text = "TEST JUMPS"
		for cp in Cheats.checkpoints():
			menu_items.append([cp[1], "jump:" + cp[0]])
		menu_items.append(["Back", "resume"])
	else:
		menu_title.text = ""
	for it in menu_items:
		var l := Label.new()
		l.text = it[0]
		l.add_theme_font_size_override("font_size", 26)
		menu.add_child(l)
	_menu_paint()

func _menu_paint() -> void:
	var vs := vsize()
	menu.position = Vector2(vs.x * 0.36, vs.y * 0.28)
	var i := 0
	for c in menu.get_children():
		(c as Label).add_theme_color_override("font_color", GREEN if i == menu_i else DIM)
		i += 1

## returns an action id when one is chosen ("resume", "restart", "quit", "jump:<checkpoint>")
func menu_input(e: InputEvent) -> String:
	if e is InputEventKey and (e as InputEventKey).pressed and not (e as InputEventKey).echo:
		var ch := char((e as InputEventKey).unicode) if (e as InputEventKey).unicode > 0 else ""
		if ch != "":
			typed = (typed + ch).right(12)
			if Cheats.typed(typed) and menu_kind == "pause":
				typed = ""
				open_menu("cheat")
				return ""
	if e is InputEventJoypadButton and (e as InputEventJoypadButton).pressed:
		pad_seq.append((e as InputEventJoypadButton).button_index)
		pad_seq = pad_seq.slice(maxi(0, pad_seq.size() - 8))
		if Cheats.pad_entered(pad_seq) and menu_kind == "pause":
			pad_seq.clear()
			open_menu("cheat")
			return ""
	if menu_kind == "" or menu_items.is_empty():
		return ""
	if e.is_action_pressed("mv_fwd"):
		menu_i = (menu_i - 1 + menu_items.size()) % menu_items.size()
	elif e.is_action_pressed("mv_back"):
		menu_i = (menu_i + 1) % menu_items.size()
	elif e.is_action_pressed("skip") or e.is_action_pressed("light") or (e is InputEventKey and (e as InputEventKey).pressed and (e as InputEventKey).keycode == KEY_SPACE):
		var id: String = menu_items[menu_i][1]
		return id
	elif e.is_action_pressed("pause"):
		return "resume"
	_menu_paint()
	return ""

func close_menu() -> void:
	open_menu("")
