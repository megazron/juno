## A character as a tree of joints carrying rigid faceted parts (stone beds, plates, shards: rigid parts suit the facets
## and never stretch). Poses are joint -> Euler degrees on top of the rest pose. Clips are keyed poses; the director
## samples them at 12 Hz (on twos) from story time, so every frame is a pure function of time and can be seeked.
class_name Rig
extends Node3D

var joints: Dictionary = {}      # name -> Node3D
var rest_pos: Dictionary = {}    # name -> Vector3
var parts: Array[MeshInstance3D] = []
var part_rest: Dictionary = {}   # MeshInstance3D -> Transform3D (for the assembly in the transformation)
var mat: ShaderMaterial
var height := 1.7
var feet: Array[MeshInstance3D] = []   # the parts that stand on the deck (grounding)
var near_fade := 0.0                   # 1 = the lens is inside this body: it is dithered out (set by the director)
var lift := 0.0                        # how far the lowest foot sits below the root (set by measure_lift)

const FOOT_JOINTS := ["an_l", "an_r", "fp_l", "fp_r", "bp_l", "bp_r"]

func _init(m: ShaderMaterial) -> void:
	mat = m

func joint(n: String, parent: String, pos: Vector3) -> Node3D:
	var j := Node3D.new()
	j.name = n
	if parent == "":
		add_child(j)
	else:
		(joints[parent] as Node3D).add_child(j)
	j.position = pos
	joints[n] = j
	rest_pos[n] = pos
	return j

## one part: a Facets builder filled by `fill`, hung on a joint
func part(on: String, seed_value: int, fill: Callable) -> MeshInstance3D:
	var f := Facets.new(seed_value)
	fill.call(f)
	var m := f.commit()
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = mat
	(joints[on] as Node3D).add_child(mi)
	parts.append(mi)
	part_rest[mi] = mi.transform
	if on in FOOT_JOINTS:
		feet.append(mi)
	return mi

## the lowest point of the feet (or of every part, for a body lying on the deck) below the rig's root, in metres
## of world space. The director shifts the root by this so feet rest on the deck instead of floating or sinking.
func lowest(all_parts: bool = false) -> float:
	var lo := 1e9
	var root_y := global_position.y
	for mi in (parts if all_parts else feet):
		if not mi.visible:
			continue
		var gx := mi.global_transform
		var bb := mi.get_aabb()
		for c in 8:
			var p := bb.position + Vector3(bb.size.x if c & 1 else 0.0, bb.size.y if c & 2 else 0.0, bb.size.z if c & 4 else 0.0)
			lo = minf(lo, (gx * p).y - root_y)
	return lo if lo < 1e8 else 0.0

func apply_pose(p: Dictionary) -> void:
	for n in joints:
		var j: Node3D = joints[n]
		var r: Vector3 = p.get(n, Vector3.ZERO)
		j.rotation = r * (PI / 180.0)
		j.position = rest_pos[n] + (p.get(n + "@", Vector3.ZERO) as Vector3)

static func add_pose(a: Dictionary, b: Dictionary, k: float = 1.0) -> Dictionary:
	var o := a.duplicate()
	for n in b:
		o[n] = (o.get(n, Vector3.ZERO) as Vector3) + (b[n] as Vector3) * k
	return o

static func lerp_pose(a: Dictionary, b: Dictionary, u: float) -> Dictionary:
	var o := {}
	for n in a:
		o[n] = a[n]
	for n in b:
		o[n] = (a.get(n, Vector3.ZERO) as Vector3).lerp(b[n], u)
	for n in a:
		if not b.has(n):
			o[n] = (a[n] as Vector3).lerp(Vector3.ZERO, u)
	return o

static func ease_k(u: float, kind: String) -> float:
	match kind:
		"in": return u * u * u                       # slow start, snap at the end (strikes)
		"out": return 1.0 - pow(1.0 - u, 3.0)          # fast start, settle
		"hold": return 0.0                             # stepped: keep the earlier key
		"lin": return u
	return u * u * (3.0 - 2.0 * u)

## clip: Array of [time, pose, ease_into_this_key]; returns the pose at time t
static func sample(clip: Array, t: float) -> Dictionary:
	if clip.is_empty():
		return {}
	if t <= clip[0][0]:
		return (clip[0][1] as Dictionary).duplicate()
	for i in range(1, clip.size()):
		if t < clip[i][0]:
			var t0: float = clip[i - 1][0]
			var t1: float = clip[i][0]
			var e: String = clip[i][2] if clip[i].size() > 2 else "smooth"
			return lerp_pose(clip[i - 1][1], clip[i][1], ease_k((t - t0) / maxf(t1 - t0, 1e-4), e))
	return (clip[clip.size() - 1][1] as Dictionary).duplicate()

## path: Array of [time, Vector3 position, yaw_degrees, ease]
static func sample_path(path: Array, t: float) -> Array:
	if t <= path[0][0]:
		return [path[0][1], path[0][2]]
	for i in range(1, path.size()):
		if t < path[i][0]:
			var t0: float = path[i - 1][0]
			var t1: float = path[i][0]
			var e: String = path[i][3] if path[i].size() > 3 else "smooth"
			var u := ease_k((t - t0) / maxf(t1 - t0, 1e-4), e)
			return [(path[i - 1][1] as Vector3).lerp(path[i][1], u), lerpf(path[i - 1][2], path[i][2], u)]
	var l: Array = path[path.size() - 1]
	return [l[1], l[2]]

## the lowest point of the parts hung on one joint, in world y
var _jparts: Dictionary = {}

func joint_low(jn: String) -> float:
	if not _jparts.has(jn):
		var arr: Array = []
		for m in parts:
			if m.get_parent().name == jn:
				arr.append(m)
		_jparts[jn] = arr
	var lo := 1e9
	for mi: MeshInstance3D in _jparts[jn]:
		if not mi.visible:
			continue
		var gx := mi.global_transform
		var bb := mi.get_aabb()
		for c in 8:
			var p := bb.position + Vector3(bb.size.x if c & 1 else 0.0, bb.size.y if c & 2 else 0.0, bb.size.z if c & 4 else 0.0)
			lo = minf(lo, (gx * p).y)
	return lo

## set each leg's paw on the deck (world height `ground`) by turning its upper and middle joints (a small pattern
## search: the paw's lowest point onto the deck, the paw kept near where the pose put it). Lets a body be lowered into
## a crouch with every foot planted, where a lift from the lowest foot left the other feet floating or sunk.
## legs: [[upper, middle, paw], ...]. Returns how far the worst paw is still above the deck.
func plant_feet(ground: float, legs: Array) -> float:
	var worst := 0.0
	for leg in legs:
		var up: Node3D = joints[leg[0]]
		var mid: Node3D = joints[leg[1]]
		var paw: Node3D = joints[leg[2]]
		var p0 := paw.global_position
		var u0 := up.rotation.x
		var m0 := mid.rotation.x
		var cost := func() -> float:
			var pp := paw.global_position
			return absf(joint_low(leg[2]) - ground) * 4.0 + Vector2(pp.x - p0.x, pp.z - p0.z).length() + absf(mid.rotation.x - m0) * 0.01
		var c: float = cost.call()
		var step := 0.4
		while step > 0.004:
			var moved := false
			for d in [Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1), Vector2(0, -1), Vector2(1, -1), Vector2(-1, 1)]:
				var nu := clampf(up.rotation.x + d.x * step, u0 - 1.4, u0 + 1.4)
				var nm := clampf(mid.rotation.x + d.y * step, m0 - 1.8, m0 + 1.8)
				var ou := up.rotation.x
				var om := mid.rotation.x
				up.rotation.x = nu; mid.rotation.x = nm
				var c2: float = cost.call()
				if c2 < c - 1e-5:
					c = c2; moved = true
				else:
					up.rotation.x = ou; mid.rotation.x = om
			if not moved:
				step *= 0.5
		worst = maxf(worst, joint_low(leg[2]) - ground)
	return worst
