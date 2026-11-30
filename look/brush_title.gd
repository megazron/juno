## A finisher's name, brush-lettered across the frame. The letters are not a font: each glyph is an original skeleton of
## brush strokes (drawn for this game), painted as a loaded flat brush: a press where it lands, thick and thin with the
## stroke's direction, a taper at the end; the dry-brush streaks and ragged edges come from shaders/brush.gdshader.
## The lettering is slanted ~32 degrees, wiped in, then slashed along a line and the two halves slide apart.
class_name BrushTitle
extends Control

const GLYPHS := {
	"A": [0.7, "0.02,1 0.35,0; 0.35,0 0.68,1; 0.14,0.64 0.56,0.62"],
	"B": [0.6, "0.05,0 0.05,1; 0.05,0.02 0.38,0.02 0.52,0.1 0.53,0.24 0.45,0.4 0.3,0.47 0.05,0.48; 0.25,0.48 0.45,0.5 0.58,0.62 0.58,0.8 0.47,0.94 0.3,0.98 0.05,0.98"],
	"C": [0.62, "0.6,0.14 0.48,0.03 0.3,0.01 0.14,0.1 0.04,0.3 0.03,0.55 0.1,0.8 0.25,0.96 0.42,0.99 0.6,0.88"],
	"D": [0.64, "0.05,0 0.05,1; 0.05,0.02 0.3,0.02 0.5,0.12 0.61,0.32 0.62,0.6 0.54,0.82 0.36,0.96 0.05,0.98"],
	"E": [0.55, "0.06,0 0.06,1; 0.06,0.02 0.52,0.02; 0.06,0.49 0.42,0.49; 0.06,0.98 0.54,0.98"],
	"F": [0.54, "0.06,0 0.06,1; 0.06,0.02 0.52,0.02; 0.06,0.48 0.42,0.48"],
	"G": [0.66, "0.62,0.15 0.5,0.03 0.32,0.01 0.15,0.09 0.04,0.3 0.03,0.56 0.1,0.8 0.26,0.96 0.44,0.99 0.6,0.9 0.64,0.62; 0.36,0.6 0.66,0.6"],
	"H": [0.62, "0.05,0 0.05,1; 0.57,0 0.57,1; 0.05,0.49 0.57,0.49"],
	"I": [0.22, "0.1,0 0.1,1"],
	"J": [0.52, "0.12,0.02 0.5,0.02; 0.36,0.02 0.36,0.72 0.3,0.92 0.17,0.99 0.05,0.93 0.0,0.78"],
	"K": [0.62, "0.06,0 0.06,1; 0.56,0 0.06,0.6; 0.22,0.44 0.6,1"],
	"L": [0.52, "0.06,0 0.06,1; 0.06,0.98 0.5,0.98"],
	"M": [0.82, "0.04,1 0.08,0; 0.08,0 0.41,0.7; 0.41,0.7 0.74,0; 0.74,0 0.78,1"],
	"N": [0.64, "0.05,1 0.05,0; 0.05,0 0.59,1; 0.59,1 0.59,0"],
	"O": [0.7, "0.35,0.01 0.15,0.08 0.04,0.3 0.03,0.6 0.12,0.86 0.33,0.99 0.55,0.92 0.67,0.68 0.67,0.38 0.58,0.14 0.42,0.02 0.3,0.03"],
	"P": [0.58, "0.06,0 0.06,1; 0.06,0.02 0.36,0.02 0.52,0.1 0.56,0.26 0.5,0.42 0.34,0.5 0.06,0.51"],
	"Q": [0.72, "0.35,0.01 0.15,0.08 0.04,0.3 0.03,0.6 0.12,0.86 0.33,0.99 0.55,0.92 0.67,0.68 0.67,0.38 0.58,0.14 0.42,0.02 0.3,0.03; 0.4,0.72 0.7,1.02"],
	"R": [0.6, "0.06,0 0.06,1; 0.06,0.02 0.36,0.02 0.52,0.1 0.56,0.26 0.5,0.42 0.34,0.5 0.06,0.51; 0.3,0.5 0.58,1"],
	"S": [0.58, "0.54,0.12 0.42,0.02 0.24,0.01 0.08,0.1 0.05,0.27 0.17,0.42 0.4,0.53 0.53,0.68 0.53,0.86 0.4,0.98 0.2,0.99 0.04,0.88"],
	"T": [0.62, "0.01,0.03 0.61,0.01; 0.31,0.02 0.31,1"],
	"U": [0.62, "0.05,0 0.05,0.68 0.12,0.9 0.3,0.99 0.48,0.92 0.57,0.7 0.57,0"],
	"V": [0.66, "0.01,0 0.33,1; 0.33,1 0.65,0"],
	"W": [0.9, "0.01,0 0.2,1; 0.2,1 0.45,0.25; 0.45,0.25 0.68,1; 0.68,1 0.89,0"],
	"X": [0.64, "0.03,0 0.61,1; 0.6,0 0.04,1"],
	"Y": [0.64, "0.02,0 0.32,0.5; 0.62,0 0.32,0.5; 0.32,0.48 0.32,1"],
	"Z": [0.6, "0.03,0.02 0.57,0.02; 0.57,0.02 0.03,0.98; 0.03,0.98 0.58,0.98"],
	"0": [0.58, "0.29,0.01 0.12,0.1 0.03,0.35 0.03,0.65 0.12,0.9 0.29,0.99 0.46,0.9 0.55,0.65 0.55,0.35 0.46,0.1 0.26,0.02"],
	"1": [0.36, "0.06,0.18 0.24,0.01; 0.24,0.01 0.24,1"],
	"2": [0.58, "0.04,0.2 0.14,0.05 0.3,0.01 0.46,0.06 0.54,0.22 0.5,0.4 0.3,0.62 0.04,0.98; 0.04,0.98 0.56,0.98"],
	"3": [0.56, "0.04,0.1 0.2,0.01 0.38,0.02 0.5,0.13 0.5,0.3 0.38,0.44 0.2,0.48; 0.3,0.48 0.48,0.56 0.54,0.72 0.48,0.9 0.3,0.99 0.1,0.97 0.02,0.88"],
	"4": [0.6, "0.44,1 0.44,0; 0.44,0 0.02,0.7; 0.02,0.7 0.58,0.7"],
	"5": [0.56, "0.52,0.02 0.1,0.02; 0.1,0.02 0.07,0.44; 0.07,0.44 0.25,0.38 0.42,0.42 0.53,0.58 0.53,0.78 0.42,0.94 0.24,0.99 0.04,0.9"],
	"6": [0.56, "0.5,0.04 0.3,0.03 0.12,0.18 0.04,0.45 0.04,0.75 0.14,0.94 0.3,0.99 0.46,0.92 0.53,0.74 0.47,0.55 0.3,0.48 0.12,0.54 0.05,0.66"],
	"7": [0.56, "0.02,0.02 0.54,0.02; 0.54,0.02 0.2,1"],
	"8": [0.56, "0.28,0.48 0.1,0.38 0.07,0.18 0.18,0.04 0.28,0.01 0.4,0.04 0.5,0.18 0.46,0.38 0.28,0.48 0.08,0.6 0.04,0.8 0.14,0.95 0.28,0.99 0.44,0.95 0.53,0.8 0.48,0.6 0.28,0.48"],
	"9": [0.56, "0.5,0.34 0.42,0.47 0.26,0.52 0.1,0.45 0.04,0.28 0.1,0.08 0.26,0.01 0.44,0.07 0.52,0.26 0.5,0.6 0.4,0.86 0.24,0.99 0.06,0.95"],
	"(": [0.32, "0.26,-0.04 0.1,0.2 0.06,0.5 0.1,0.8 0.26,1.04"],
	")": [0.32, "0.04,-0.04 0.2,0.2 0.24,0.5 0.2,0.8 0.04,1.04"],
	"-": [0.44, "0.04,0.55 0.38,0.52"],
	"/": [0.44, "0.4,-0.02 0.02,1.02"],
	".": [0.2, "0.09,0.9 0.1,0.98"],
	",": [0.2, "0.1,0.88 0.05,1.06"],
	"!": [0.22, "0.1,0 0.1,0.66; 0.1,0.88 0.1,0.97"],
	"?": [0.52, "0.04,0.18 0.14,0.04 0.3,0.01 0.44,0.08 0.48,0.24 0.38,0.4 0.25,0.5 0.24,0.68; 0.24,0.88 0.24,0.97"],
	" ": [0.34, ""],
}
const SLANT := -0.56          # radians (about 32 degrees), rising to the right
const DURATION := 1.2

var strokes: Array = []        # each: {pts: PackedVector2Array, cols, uvs, ink: bool}
var t := -1.0
var fit_depth := 0
var gap_extra := 0.0
var hold := false          # the end card's title: no slash, it stays up
var cut_c := Vector2.ZERO
var cut_u := Vector2.RIGHT
var fs := 100.0
var halves: Array[Control] = []
var colour := Color("#a8ff3e")
var top_key := ""
var cache: Dictionary = {}          # built lettering by name/place/size: building it is slow in the browser build

func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	for side in [1.0, -1.0]:
		var h := Control.new()
		h.set_anchors_preset(Control.PRESET_FULL_RECT)
		h.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var m := ShaderMaterial.new()
		m.shader = load("res://look/shaders/brush.gdshader")
		m.set_shader_parameter("side", side)
		h.material = m
		h.draw.connect(_draw_half.bind(h, side))
		add_child(h)
		halves.append(h)

static func glyph(ch: String) -> Array:
	var g: Array = GLYPHS.get(ch, GLYPHS[" "])
	var out := []
	if g[1] == "":
		return [g[0], out]
	for s in (g[1] as String).split(";"):
		var pts := PackedVector2Array()
		for p in s.strip_edges().split(" ", false):
			var xy := p.split(",")
			pts.append(Vector2(float(xy[0]), float(xy[1])))
		out.append(pts)
	return [g[0], out]

## build the lettering for `text` in screen pixels
func show_title(text: String, col: Color, at: Vector2 = Vector2(0.5, 0.44), scale_k: float = 1.0, slash: bool = true) -> void:
	colour = col
	hold = not slash
	var vs := get_viewport_rect().size
	var ck := "%s|%s|%.3f|%s|%s" % [text, str(at), scale_k, str(slash), str(vs)]
	if fit_depth == 0 and gap_extra == 0.0 and cache.has(ck):
		var c: Dictionary = cache[ck]
		strokes = c["strokes"]; fs = c["fs"]; cut_c = c["cut_c"]; cut_u = c["cut_u"]
		t = 0.0
		for h in halves:
			h.queue_redraw()
		return
	if fit_depth == 0 and gap_extra == 0.0:
		top_key = ck
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(text)
	var chars := text.to_upper()
	var gap := 0.1
	# the slash goes through a gap (the word break nearest the middle, else the letter gap nearest the middle), which
	# is opened a little, so no letter is cut in two (a halved S read as a C)
	var cut_i := -1
	if slash and chars.length() > 1:
		var best := 1e9
		var mid := (chars.length() - 1) * 0.5
		for k in range(1, chars.length()):
			var d := absf(k - 0.5 - mid) - (100.0 if chars[k - 1] == " " or chars[k] == " " else 0.0)
			if d < best:
				best = d; cut_i = k
	# between words the gap is opened wide; inside one word only a hair, so the name still reads as one word
	var CUT_GAP := 0.0
	if cut_i > 0:
		CUT_GAP = (0.34 if (chars[cut_i - 1] == " " or chars[cut_i] == " ") else 0.12) + gap_extra
	var adv := -gap
	for ch in chars:
		adv += float(glyph(ch)[0]) + gap
	if cut_i > 0:
		adv += CUT_GAP
	fs = minf(vs.y * 0.17, vs.x * 0.78 / maxf(1.0, adv)) * scale_k
	var W := fs * 0.25
	var xf := Transform2D(SLANT, vs * at) * Transform2D(Vector2(1, 0), Vector2(-0.22, 1), Vector2.ZERO) * Transform2D(0.0, Vector2(-adv * fs * 0.5, -fs * 0.5))
	cut_c = vs * at
	cut_u = Vector2(cos(SLANT - 0.18), sin(SLANT - 0.18))
	if cut_i > 0:
		var xc := 0.0
		for k in cut_i:
			xc += float(glyph(chars[k])[0]) + gap
		xc += CUT_GAP * 0.5 - gap * 0.5
		cut_c = xf * Vector2(xc * fs, fs * 0.5)
		cut_u = xf.basis_xform(Vector2(-0.26, 1.0)).normalized()
	strokes = []
	for pass_ink in [true, false]:
		var x := 0.0
		var ci := 0
		rng.seed = hash(text) + 1
		for ch in chars:
			var g := glyph(ch)
			var ga: float = g[0]
			var dy := rng.randf_range(-0.03, 0.03) * fs
			var sc := rng.randf_range(0.95, 1.05)
			var rot := rng.randf_range(-0.03, 0.03)
			var gx := Transform2D(rot, Vector2(x + ga * fs * 0.5, fs * 0.5 + dy)) * Transform2D(0.0, Vector2(sc, sc), 0.0, Vector2(-ga * fs * 0.5, -fs * 0.5))
			if pass_ink:
				gx = Transform2D(0.0, Vector2(fs * 0.04, fs * 0.05)) * gx
			for sk in g[1]:
				var p := PackedVector2Array()
				for q in sk:
					p.append(xf * (gx * (q * fs)))
				strokes.append(_stroke(p, W * (1.25 if pass_ink else 1.0) * sc, rng, pass_ink))
			x += (ga + gap) * fs
			ci += 1
			if ci == cut_i:
				x += CUT_GAP * fs
	# no letter may straddle the cut: open the gap a little more until none does
	if cut_i > 0 and gap_extra < 0.4:
		var nrm := Vector2(-cut_u.y, cut_u.x)
		for st in strokes:
			var lo_d := 1e9
			var hi_d := -1e9
			for q in (st["left"] as PackedVector2Array) + (st["right"] as PackedVector2Array):
				var dd := (q - cut_c).dot(nrm)
				lo_d = minf(lo_d, dd); hi_d = maxf(hi_d, dd)
			if lo_d < 0.0 and hi_d > 0.0:
				gap_extra += 0.06
				show_title(text, col, at, scale_k, slash)
				gap_extra = 0.0
				return
	# keep the whole lettering on screen (a long name slanted at 32 degrees can run off the top or the side)
	var lo := Vector2(1e9, 1e9)
	var hi := Vector2(-1e9, -1e9)
	for st in strokes:
		for q in (st["left"] as PackedVector2Array) + (st["right"] as PackedVector2Array):
			lo = lo.min(q); hi = hi.max(q)
	var m := Vector2(vs.x * 0.04, vs.y * 0.11)          # clear of the cutscene letterbox too
	var k := 1.0
	if hi.x - lo.x > 0.0:
		k = minf(k, (vs.x - 2.0 * m.x) / (hi.x - lo.x))
		k = minf(k, (vs.y - 2.0 * m.y) / (hi.y - lo.y))
	if k < 0.999 and fit_depth < 3:
		fit_depth += 1
		show_title(text, col, at, scale_k * k * 0.98, slash)
		fit_depth -= 1
		return
	var shift := Vector2.ZERO
	if lo.x < m.x: shift.x = m.x - lo.x
	if hi.x > vs.x - m.x: shift.x = vs.x - m.x - hi.x
	if lo.y < m.y: shift.y = m.y - lo.y
	if hi.y > vs.y - m.y: shift.y = vs.y - m.y - hi.y
	if shift != Vector2.ZERO and fit_depth < 3:
		fit_depth += 1
		show_title(text, col, at + shift / vs, scale_k, slash)
		fit_depth -= 1
		return
	t = 0.0
	cache[top_key] = {"strokes": strokes.duplicate(), "fs": fs, "cut_c": cut_c, "cut_u": cut_u}
	print("[title] %s: %d strokes, viewport %s, fs %.0f" % [text, strokes.size(), str(vs), fs])
	for h in halves:
		h.queue_redraw()

## one stroke along a skeleton: a polygon with UV.x along the stroke and UV.y across it (for the dry-brush shader)
func _stroke(src: PackedVector2Array, W: float, rng: RandomNumberGenerator, ink: bool) -> Dictionary:
	var p := src
	if p.size() > 2:
		var q := PackedVector2Array([p[0]])
		for i in p.size() - 1:
			q.append(p[i].lerp(p[i + 1], 0.25)); q.append(p[i].lerp(p[i + 1], 0.75))
		q.append(p[p.size() - 1])
		p = q
	var seg := [0.0]
	for i in range(1, p.size()):
		seg.append(seg[i - 1] + p[i].distance_to(p[i - 1]))
	var total: float = maxf(seg[seg.size() - 1], 1.0)
	var n := maxi(6, int(ceil(total / maxf(1.0, W * 0.12))))
	var left := PackedVector2Array(); var right := PackedVector2Array()
	var press := rng.randf_range(0.85, 1.15)
	var nib := -0.65
	var j := 1
	for k in n + 1:
		var d := total * k / n
		while j < p.size() - 1 and seg[j] < d:
			j += 1
		var t0: float = seg[j - 1]; var t1: float = seg[j]
		var u := (d - t0) / (t1 - t0) if t1 > t0 else 0.0
		var c := p[j - 1].lerp(p[j], u)
		c += Vector2(-1, 1).normalized() * sin(d / maxf(W, 1.0) * 1.3 + press * 9.0) * W * 0.05
		var dirv := (p[j] - p[j - 1]).normalized() if p[j] != p[j - 1] else Vector2.RIGHT
		var a := dirv.angle()
		var tt := float(k) / n
		# a loaded brush: it lands with a swelling press, thins as the paint runs out, flicks off to a point
		var land := 1.0 + 0.3 * exp(-pow((tt - 0.06) / 0.06, 2.0))
		var prof := (0.6 + 0.4 * minf(1.0, tt / 0.05)) * land * (1.0 - 0.85 * pow(maxf(0.0, (tt - 0.55) / 0.45), 1.4))
		var w := W * press * prof * (0.42 + 0.58 * absf(sin(a - nib))) * rng.randf_range(0.9, 1.1)
		var nrm := Vector2(-dirv.y, dirv.x)
		left.append(c + nrm * w * 0.5); right.append(c - nrm * w * 0.5)
	var pts := PackedVector2Array(); var uvs := PackedVector2Array()
	for i in left.size():
		pts.append(left[i]); uvs.append(Vector2(float(i) / n, 0.0))
	for i in range(right.size() - 1, -1, -1):
		pts.append(right[i]); uvs.append(Vector2(float(i) / n, 1.0))
	var drops: Array = []
	if not ink and p.size() > 1:
		var d0 := (p[1] - p[0]).normalized()
		for k in rng.randi_range(1, 3):
			var at := p[0] - d0 * W * rng.randf_range(0.5, 1.4) + Vector2(-d0.y, d0.x) * W * rng.randf_range(-0.9, 0.9)
			var rr := W * rng.randf_range(0.05, 0.13)
			var dp := PackedVector2Array()
			for q in 9:
				var aa := TAU * q / 9.0
				dp.append(at + Vector2(cos(aa), sin(aa)) * rr * rng.randf_range(0.75, 1.2))
			drops.append(dp)
	return {"pts": pts, "uvs": uvs, "ink": ink, "drops": drops, "left": left, "right": right, "n": n}

func step(dt: float) -> void:
	if t < 0.0:
		for h in halves:
			h.queue_redraw()
		return
	t += dt
	if hold:
		t = minf(t, 0.6)
	if t > DURATION:
		t = -1.0
	for h in halves:
		var m := h.material as ShaderMaterial
		var wipe := minf(1.0, t / 0.12)
		var out := maxf(0.0, (t - (DURATION - 0.22)) / 0.22)
		var cutk := 0.0 if hold else clampf((t - 0.22) / 0.12, 0.0, 1.0)
		var sep := fs * 0.16 * (1.0 - pow(1.0 - cutk, 3.0))
		m.set_shader_parameter("cut_c", cut_c)
		m.set_shader_parameter("cut_u", cut_u)
		var vw := get_viewport_rect().size.x          # the Control may not have a size yet under a CanvasLayer
		m.set_shader_parameter("wipe_x", vw * (0.05 + 0.95 * wipe) + vw * 0.1)
		m.set_shader_parameter("alpha", (1.0 - out * out) if t >= 0.0 else 0.0)
		m.set_shader_parameter("sep", sep)
		m.set_shader_parameter("flash", clampf(1.0 - (t - 0.22) / 0.28, 0.0, 1.0) if t > 0.22 and not hold else 0.0)
		h.queue_redraw()

func _draw_half(h: Control, side: float) -> void:
	if t < 0.0:
		return
	var m := h.material as ShaderMaterial
	var sv = m.get_shader_parameter("sep")
	var sep: float = sv if sv != null else 0.0
	var nrm := Vector2(-cut_u.y, cut_u.x) * side
	var off := cut_u * sep * side + nrm * sep * 0.15
	for s in strokes:
		var c := Color(0.02, 0.025, 0.02) if s["ink"] else colour
		var src: PackedVector2Array = s["pts"]
		var pts := PackedVector2Array()
		for q in src:
			pts.append(q + off)
		var lf: PackedVector2Array = s["left"]
		var rt: PackedVector2Array = s["right"]
		var n: int = s["n"]
		var qc := PackedColorArray([c, c, c, c])
		for i in n:
			var u0 := float(i) / n
			var u1 := float(i + 1) / n
			h.draw_primitive(PackedVector2Array([lf[i] + off, lf[i + 1] + off, rt[i + 1] + off, rt[i] + off]), qc,
				PackedVector2Array([Vector2(u0, 0.0), Vector2(u1, 0.0), Vector2(u1, 1.0), Vector2(u0, 1.0)]))
		for dp in s.get("drops", []):
			var dq := PackedVector2Array()
			for q in dp:
				dq.append(q + off)
			var dc := PackedColorArray()
			dc.resize(dq.size())
			dc.fill(c)
			h.draw_polygon(dq, dc)
	# the cut itself: a thin bright line that flashes and thins away
	var fv = m.get_shader_parameter("flash")
	var fl: float = fv if fv != null else 0.0
	if fl > 0.0 and side > 0.0:
		var half := get_viewport_rect().size.x * 0.45
		h.draw_line(cut_c - cut_u * half, cut_c + cut_u * half, Color(0.94, 1.0, 0.95, fl), maxf(1.5, fs * 0.03 * fl))

## build a title ahead of time (during the load) so showing it later costs nothing
func prebuild(text: String, col: Color, at: Vector2, scale_k: float, slash: bool = true) -> void:
	show_title(text, col, at, scale_k, slash)
	t = -1.0
