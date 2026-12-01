## Faceted meshes for the painterly look. Every triangle is its own flat facet with its own colour.
## Vertex data the shaders expect (look/shaders/facet.gdshader):
##   COLOR.rgb  facet colour (linear), COLOR.a glow (0 = none)
##   UV         stroke coordinates on the facet plane, in metres, along a per-facet brush direction
##   UV2        barycentric corner (1,0) (0,1) (0,0): the lit-edge highlight
##   CUSTOM1    crease flags of the edges opposite corners a, b, c (1 = a convex crease that takes the highlight);
##              .a = highlight weight (1 crystal, low for stone / steel / cloth)
##   CUSTOM0    rounded normal (ellipsoid around the shape's centre): the rim reads it, so the rim stays a thin line
class_name Facets
extends RefCounted

const PHI := 1.618033988749895

var st := SurfaceTool.new()
var rng := RandomNumberGenerator.new()
var count := 0

func _init(seed_value: int = 1) -> void:
	rng.seed = seed_value
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_custom_format(0, SurfaceTool.CUSTOM_RGBA_FLOAT)
	st.set_custom_format(1, SurfaceTool.CUSTOM_RGBA8_UNORM)

func commit() -> ArrayMesh:
	if count == 0:
		return null
	return st.commit()

## pick a colour near one of the palette entries (sRGB in, linear out), with a little hue/value drift per facet
func facet_colour(pal: Array, drift: float = 0.06) -> Color:
	var c: Color = pal[rng.randi() % pal.size()]
	var h := c.h + rng.randf_range(-drift, drift) * 0.25
	var s := clampf(c.s + rng.randf_range(-drift, drift), 0.0, 1.0)
	var v := clampf(c.v * (1.0 + rng.randf_range(-drift, drift) * 2.0), 0.0, 1.0)
	return Color.from_hsv(fposmod(h, 1.0), s, v).srgb_to_linear()

## add triangles (flat list, 3 points each, local to the shape) with a transform, palette and glow.
## centre/radii describe the ellipsoid used for the rounded rim normal.
## Triangles that share an edge and lie in one plane are ONE facet (one colour, one brush direction, no line between
## them). Only convex creases between facets carry the lit-edge highlight (CUSTOM1 = flags for the edges opposite
## corners a, b, c), so a box face is one clean plane and a rock shows its ridges, never its triangulation.
func add_tris(pts: PackedVector3Array, xf: Transform3D, pal: Array, glow: float = 0.0, radii: Vector3 = Vector3.ONE, glow_pal: Array = [], glow_chance: float = 0.0) -> void:
	var tris: Array = []        # [a, b, c] local, wound for Godot, with world normal
	var i := 0
	while i + 2 < pts.size():
		var a := pts[i]; var b := pts[i + 1]; var c := pts[i + 2]
		i += 3
		var cen := (a + b + c) / 3.0
		var n := (b - a).cross(c - a)
		if n.length_squared() < 1e-12:
			continue
		# Godot draws clockwise faces as front: make (b-a)x(c-a) point inward
		if n.dot(cen) > 0.0:
			var t := b; b = c; c = t
			n = -n
		tris.append({"p": [a, b, c], "n": (-n).normalized(), "cen": cen})
	if tris.is_empty():
		return
	# edge adjacency (local space; shapes share exact corner positions)
	var edges := {}
	for ti in tris.size():
		var p: Array = tris[ti]["p"]
		for k in 3:
			var key := _ekey(p[(k + 1) % 3], p[(k + 2) % 3])
			if not edges.has(key):
				edges[key] = []
			(edges[key] as Array).append(ti)
	# coplanar groups (union-find) and crease flags
	var parent := []
	for ti in tris.size():
		parent.append(ti)
	var flags := []
	for ti in tris.size():
		var p: Array = tris[ti]["p"]
		var n: Vector3 = tris[ti]["n"]
		var fl := [0.0, 0.0, 0.0]
		for k in 3:
			var others: Array = edges[_ekey(p[(k + 1) % 3], p[(k + 2) % 3])]
			var nb := -1
			for o in others:
				if o != ti:
					nb = o
			if nb < 0:
				fl[k] = 1.0
				continue
			var n2: Vector3 = tris[nb]["n"]
			if n.dot(n2) > 0.995:
				_union(parent, ti, nb)
			elif n.dot(n2) < 0.9 and n.dot((tris[nb]["cen"] as Vector3) - (tris[ti]["cen"] as Vector3)) < 0.0:
				fl[k] = 1.0                   # convex crease: the neighbour falls away behind this plane
		flags.append(fl)
	# the sharp lit-edge highlight belongs to crystal (saturated green palettes); stone, steel and cloth keep a faint one
	var sat := 0.0
	var hue := 0.0
	var val := 0.0
	for pc in pal:
		sat += (pc as Color).s
		hue += (pc as Color).h
		val += (pc as Color).v
	var np := maxf(1.0, float(pal.size()))
	var crystal := sat / np > 0.45 and hue / np > 0.3 and hue / np < 0.55
	var edge_w := 1.0 if crystal else 0.08
	# dark cloth, hair and lacquer: no edge line at all (on a near-black surface even the faint one drew every facet
	# like a wireframe in close shots)
	if not crystal and val / np < 0.19:
		edge_w = 0.0
	var group_col := {}
	var group_dir := {}
	for ti in tris.size():
		var g := _find(parent, ti)
		var p: Array = tris[ti]["p"]
		var a: Vector3 = p[0]; var b: Vector3 = p[1]; var c: Vector3 = p[2]
		var nw := (xf.basis * (tris[ti]["n"] as Vector3)).normalized()
		var wa := xf * a; var wb := xf * b; var wc := xf * c
		if not group_col.has(g):
			var col := facet_colour(pal)
			var gl := glow
			if glow_pal.size() > 0 and rng.randf() < glow_chance:
				col = facet_colour(glow_pal)
				gl = 0.35 + rng.randf() * 0.4
			col.a = gl
			group_col[g] = col
			var tdir0 := (wb - wa).normalized().rotated(nw, rng.randf_range(-0.6, 0.6))
			group_dir[g] = [tdir0, Vector2(rng.randf() * 10.0, rng.randf() * 10.0)]
		var col2: Color = group_col[g]
		var tdir: Vector3 = group_dir[g][0]
		tdir = (tdir - nw * tdir.dot(nw)).normalized()
		var bdir := nw.cross(tdir)
		var off: Vector2 = group_dir[g][1]
		var fl: Array = flags[ti]
		var fc := Color(fl[0], fl[1], fl[2], edge_w)
		var corners := [[a, wa, Vector2(1, 0)], [b, wb, Vector2(0, 1)], [c, wc, Vector2(0, 0)]]
		for k in corners:
			var lp: Vector3 = k[0]
			var wp: Vector3 = k[1]
			var rn := (xf.basis * (lp / (radii * radii))).normalized()
			st.set_color(col2)
			st.set_normal(nw)
			st.set_uv(Vector2(wp.dot(tdir), wp.dot(bdir)) + off)
			st.set_uv2(k[2])
			st.set_custom(0, Color(rn.x, rn.y, rn.z, 0.0))
			st.set_custom(1, fc)
			st.add_vertex(wp)
		count += 1

static func _ekey(p: Vector3, q: Vector3) -> String:
	var a := "%.4f,%.4f,%.4f" % [p.x, p.y, p.z]
	var b := "%.4f,%.4f,%.4f" % [q.x, q.y, q.z]
	return a + "|" + b if a < b else b + "|" + a

static func _find(parent: Array, x: int) -> int:
	while parent[x] != x:
		parent[x] = parent[parent[x]]
		x = parent[x]
	return x

static func _union(parent: Array, a: int, b: int) -> void:
	var ra := _find(parent, a)
	var rb := _find(parent, b)
	if ra != rb:
		parent[rb] = ra

# ---------------------------------------------------------------- shapes (triangle soups around the origin)

static func _ico_base() -> Array:
	var v := [
		Vector3(-1, PHI, 0), Vector3(1, PHI, 0), Vector3(-1, -PHI, 0), Vector3(1, -PHI, 0),
		Vector3(0, -1, PHI), Vector3(0, 1, PHI), Vector3(0, -1, -PHI), Vector3(0, 1, -PHI),
		Vector3(PHI, 0, -1), Vector3(PHI, 0, 1), Vector3(-PHI, 0, -1), Vector3(-PHI, 0, 1)]
	var f := [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
		[3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
	for i in v.size():
		v[i] = (v[i] as Vector3).normalized()
	return [v, f]

## a rock / stone chunk: a jittered icosahedron (level 0: 20 facets, level 1: 80), scaled to radii,
## optionally flattened on top/bottom (flat = 0..1) for strata beds
func ico(radii: Vector3, jitter: float = 0.18, level: int = 0, flat: float = 0.0) -> PackedVector3Array:
	var base := _ico_base()
	var verts: Array = base[0]
	var faces: Array = base[1]
	for _l in level:
		var cache := {}
		var nf := []
		for f in faces:
			var m := []
			for e in [[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]]:
				var key := str(mini(e[0], e[1])) + "_" + str(maxi(e[0], e[1]))
				if not cache.has(key):
					verts.append(((verts[e[0]] as Vector3) + (verts[e[1]] as Vector3)).normalized())
					cache[key] = verts.size() - 1
				m.append(cache[key])
			nf.append([f[0], m[0], m[2]]); nf.append([f[1], m[1], m[0]]); nf.append([f[2], m[2], m[1]]); nf.append([m[0], m[1], m[2]])
		faces = nf
	var p := []
	for v in verts:
		var q: Vector3 = v * (1.0 + rng.randf_range(-jitter, jitter))
		if flat > 0.0:
			q.y = clampf(q.y, -1.0 + flat, 1.0 - flat)
		p.append(q * radii)
	var out := PackedVector3Array()
	for f in faces:
		out.append(p[f[0]]); out.append(p[f[1]]); out.append(p[f[2]])
	return out

## a crystal shard: a bipyramid along +y (sides 4..7), long top point, short bottom point
func shard(radius: float, up: float, down: float, sides: int = 5, jitter: float = 0.2) -> PackedVector3Array:
	var ring := []
	var a0 := rng.randf() * TAU
	for i in sides:
		var a := a0 + TAU * float(i) / sides + rng.randf_range(-0.25, 0.25)
		var r := radius * (1.0 + rng.randf_range(-jitter, jitter))
		ring.append(Vector3(cos(a) * r, rng.randf_range(-0.1, 0.1) * radius, sin(a) * r))
	var top := Vector3(rng.randf_range(-0.12, 0.12) * radius, up, rng.randf_range(-0.12, 0.12) * radius)
	var bot := Vector3(0, -down, 0)
	var out := PackedVector3Array()
	for i in sides:
		var p0: Vector3 = ring[i]
		var p1: Vector3 = ring[(i + 1) % sides]
		out.append(top); out.append(p0); out.append(p1)
		out.append(bot); out.append(p1); out.append(p0)
	return out

## the convex hull of a point cloud as triangles (brute force: fine for the few dozen points of a sculpted head).
## The points get a tiny jitter so no four are coplanar; add_tris merges the near-coplanar triangles into one facet.
func hull(points: Array) -> PackedVector3Array:
	var p: Array = []
	for q in points:
		p.append((q as Vector3) + Vector3(rng.randf_range(-1, 1), rng.randf_range(-1, 1), rng.randf_range(-1, 1)) * 1e-4)
	var out := PackedVector3Array()
	var n := p.size()
	for a in n:
		for b in range(a + 1, n):
			for c in range(b + 1, n):
				var pa: Vector3 = p[a]
				var nr: Vector3 = ((p[b] as Vector3) - pa).cross((p[c] as Vector3) - pa)
				if nr.length_squared() < 1e-14:
					continue
				var pos := 0
				var neg := 0
				for d in n:
					if d == a or d == b or d == c:
						continue
					var sd := nr.dot((p[d] as Vector3) - pa)
					if sd > 1e-12:
						pos += 1
					elif sd < -1e-12:
						neg += 1
					if pos > 0 and neg > 0:
						break
				if pos == 0 or neg == 0:
					out.append(p[a]); out.append(p[b]); out.append(p[c])
	return out

## a box (12 facets), optionally tapered at the top (taper < 1) and with jittered corners
func box(size: Vector3, jitter: float = 0.0, taper: float = 1.0) -> PackedVector3Array:
	var h := size * 0.5
	var c := []
	for i in 8:
		var x := (1.0 if i & 1 else -1.0); var y := (1.0 if i & 2 else -1.0); var z := (1.0 if i & 4 else -1.0)
		var t := taper if y > 0.0 else 1.0
		var j := Vector3(rng.randf_range(-jitter, jitter), rng.randf_range(-jitter, jitter), rng.randf_range(-jitter, jitter))
		c.append(Vector3(x * h.x * t, y * h.y, z * h.z * t) + j * size)
	var quads := [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
	var out := PackedVector3Array()
	for q in quads:
		out.append(c[q[0]]); out.append(c[q[1]]); out.append(c[q[2]])
		out.append(c[q[0]]); out.append(c[q[2]]); out.append(c[q[3]])
	return out

## a hewn block: a box with its edges and corners chamfered at random depths and a few random cuts, so it reads as
## cut stone with a handful of LARGE flat planes (not a jittered pebble). chamfer/corner are fractions of the smallest
## half-size; skew tilts the top face a little (strata never lie quite level). The origin stays inside.
func hewn(size: Vector3, chamfer: float = 0.35, corner: float = 0.5, cuts: int = 2, skew: float = 0.08, taper: float = 1.0) -> PackedVector3Array:
	var h := size * 0.5
	var m := minf(h.x, minf(h.y, h.z))
	var cs: Array = []
	var tilt := [Vector2(rng.randf_range(-skew, skew), rng.randf_range(-skew, skew)), Vector2(rng.randf_range(-skew, skew), rng.randf_range(-skew, skew))]
	for i in 8:
		var x := (1.0 if i & 1 else -1.0); var y := (1.0 if i & 2 else -1.0); var z := (1.0 if i & 4 else -1.0)
		var t := taper if y > 0.0 else 1.0
		var tl: Vector2 = tilt[1 if y > 0.0 else 0]
		var yy := y * h.y + (x * h.x * t * tl.x + z * h.z * t * tl.y)
		cs.append(Vector3(x * h.x * t, yy, z * h.z * t))
	var faces: Array = []
	for q in [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]:
		faces.append([cs[q[0]], cs[q[1]], cs[q[2]], cs[q[3]]])
	var planes: Array = []
	# the 12 edges
	for ax in 3:
		for sa in [-1.0, 1.0]:
			for sb in [-1.0, 1.0]:
				var n := Vector3.ZERO
				n[(ax + 1) % 3] = sa / maxf(h[(ax + 1) % 3], 1e-4)
				n[(ax + 2) % 3] = sb / maxf(h[(ax + 2) % 3], 1e-4)
				n += Vector3(rng.randf_range(-0.3, 0.3), rng.randf_range(-0.3, 0.3), rng.randf_range(-0.3, 0.3)) * n.length() * 0.4
				planes.append([n.normalized(), m * chamfer * rng.randf_range(0.3, 1.3)])
	# the 8 corners
	for i in 8:
		var n := Vector3((1.0 if i & 1 else -1.0) / h.x, (1.0 if i & 2 else -1.0) / h.y, (1.0 if i & 4 else -1.0) / h.z)
		planes.append([n.normalized(), m * corner * rng.randf_range(0.4, 1.4)])
	# random cuts
	for i in cuts:
		var n := Vector3(rng.randf_range(-1, 1), rng.randf_range(-0.6, 0.6), rng.randf_range(-1, 1)).normalized()
		planes.append([n, m * rng.randf_range(0.2, 0.5)])
	for pl in planes:
		var n: Vector3 = pl[0]
		var support := -1e9
		for f in faces:
			for p in f:
				support = maxf(support, n.dot(p))
		faces = _clip_faces(faces, n, support - (pl[1] as float))
	var out := PackedVector3Array()
	for f in faces:
		for k in range(1, (f as Array).size() - 1):
			out.append(f[0]); out.append(f[k]); out.append(f[k + 1])
	return out

## cut a convex polyhedron (faces = convex polygons) with the half-space n.p <= d, capping the cut
static func _clip_faces(faces: Array, n: Vector3, d: float) -> Array:
	var out: Array = []
	var cap: Array = []
	for f in faces:
		var poly: Array = f
		var np: Array = []
		for i in poly.size():
			var a: Vector3 = poly[i]
			var b: Vector3 = poly[(i + 1) % poly.size()]
			var da := n.dot(a) - d
			var db := n.dot(b) - d
			if da <= 0.0:
				np.append(a)
			if (da <= 0.0) != (db <= 0.0):
				var p := a.lerp(b, da / (da - db))
				np.append(p)
				cap.append(p)
		if np.size() >= 3:
			out.append(np)
	var uniq: Array = []
	for p in cap:
		var dup := false
		for q in uniq:
			if (q as Vector3).distance_squared_to(p) < 1e-10:
				dup = true
				break
		if not dup:
			uniq.append(p)
	if uniq.size() >= 3:
		var cen := Vector3.ZERO
		for p in uniq:
			cen += p
		cen /= float(uniq.size())
		var u: Vector3 = ((uniq[0] as Vector3) - cen).normalized()
		var v: Vector3 = n.cross(u)
		uniq.sort_custom(func(p: Vector3, q: Vector3) -> bool: return atan2(v.dot(p - cen), u.dot(p - cen)) < atan2(v.dot(q - cen), u.dot(q - cen)))
		out.append(uniq)
	return out

## a prism / low cylinder along +y (bollards, funnels, the cord)
func prism(radius: float, height: float, sides: int = 7, top_scale: float = 1.0) -> PackedVector3Array:
	var out := PackedVector3Array()
	var hb := -height * 0.5; var ht := height * 0.5
	for i in sides:
		var a0 := TAU * float(i) / sides; var a1 := TAU * float(i + 1) / sides
		var b0 := Vector3(cos(a0) * radius, hb, sin(a0) * radius); var b1 := Vector3(cos(a1) * radius, hb, sin(a1) * radius)
		var t0 := Vector3(cos(a0) * radius * top_scale, ht, sin(a0) * radius * top_scale); var t1 := Vector3(cos(a1) * radius * top_scale, ht, sin(a1) * radius * top_scale)
		out.append(b0); out.append(t0); out.append(t1)
		out.append(b0); out.append(t1); out.append(b1)
		out.append(Vector3(0, ht, 0)); out.append(t1); out.append(t0)
		out.append(Vector3(0, hb, 0)); out.append(b0); out.append(b1)
	return out

static func xf(pos: Vector3, rot_deg: Vector3 = Vector3.ZERO, scl: Vector3 = Vector3.ONE) -> Transform3D:
	return Transform3D(Basis.from_euler(rot_deg * (PI / 180.0)) * Basis.from_scale(scl), pos)
