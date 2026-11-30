## Gate A, the look proof: one ferry-deck shot in the storm. Juno pulls the Spindle's thread and becomes BRAWNSTONE;
## a Gloss Hound attacks; a swat; then the finisher (Fault Slam) with the ink impact frame, frozen shards, a low tilted
## camera and the brush-lettered name. About 19 s.
##
## Time: `t` is real time (camera, rain, light, the ink frame and the title run on it, every frame). Characters run on
## STORY time sampled ON TWOS: pose time = story(floor(t * 12) / 12). Story time stops during hit-stops (HOLDS).
## Everything is a pure function of t, so any frame can be seeked (stills) and the movie writer gets exact frames.
##
## Command line (after --): --stills=DIR --times=a,b,c   save PNGs at those times and quit
##                          --perf                       real time, log fps and frame times, quit at the end
##                          --quit                       quit at the end (use with --write-movie)
##                          --twos=0                     characters every frame (comparison)
extends Node3D

const END := 19.2
const TWOS_HZ := 12.0
const HOLDS := [[8.92, 0.08], [11.92, 0.45]]   # [story time, real seconds frozen]
const SLAM_REAL := 12.0                         # the finisher's impact, real time
const INK_FRAMES := 4
const TITLE_AT := 12.02
const FLASHES := [[2.2, 1.0], [6.32, 1.4], [15.2, 1.1]]
const HERO_RIM := Color(1.0, 0.1, 0.36)
const FOE_RIM := Color(0.15, 1.0, 0.72)
const KEY_DIR := Vector3(0.42, 0.78, 0.62)

var t := 0.0
var twos := true
var mode := "play"
var quit_at_end := false
var debug_view := 0
var nodepth := false
var cam_attr: CameraAttributesPractical
var cam: Camera3D
var post_mat: ShaderMaterial
var key: DirectionalLight3D
var key_energy := 2.3
var sky_mat: ShaderMaterial
var env: Environment
var world: World
var juno: Rig
var brawn: Rig
var hound: Rig
var rain_mat: ShaderMaterial
var thread_mesh: ImmediateMesh
var title: BrushTitle
var debris: Array = []
var spikes: Array = []
var ghosts: Dictionary = {}
var assembly: Array = []
var players: Dictionary = {}
var cues: Array = []
var cue_i := 0
var perf_dt: Array = []
var perf_next := 1.0
var noise := FastNoiseLite.new()
var dist_table: Array = []

# ------------------------------------------------------------------------------------------------ story time
static func story(r: float) -> float:
	var acc := 0.0
	for h in HOLDS:
		var s0: float = h[0] + acc
		if r < s0:
			return r - acc
		if r < s0 + h[1]:
			return h[0]
		acc += h[1]
	return r - acc

static func pose_time(r: float, on_twos: bool = true) -> float:
	if not on_twos:
		return story(r)
	return story(floor(r * TWOS_HZ + 1e-4) / TWOS_HZ)

static func ink_frame(r: float) -> int:
	var f := int(floor((r - SLAM_REAL) * 60.0 + 1e-4))
	return f if f >= 0 and f < INK_FRAMES else -1

# ------------------------------------------------------------------------------------------------ setup
func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	var stills_dir := ""
	var times: Array = []
	for s in a:
		if s.begins_with("--stills="):
			stills_dir = s.substr(9)
			mode = "stills"
		elif s.begins_with("--times="):
			for x in s.substr(8).split(","):
				times.append(float(x))
		elif s == "--perf":
			mode = "perf"
			quit_at_end = true
		elif s == "--quit":
			quit_at_end = true
		elif s == "--twos=0":
			twos = false
		elif s == "--nodepth":
			nodepth = true
		elif s.begins_with("--debug="):
			debug_view = int(s.substr(8))
	noise.seed = 7
	noise.frequency = 0.9
	RenderingServer.global_shader_parameter_set("key_dir", KEY_DIR.normalized())
	RenderingServer.global_shader_parameter_set("ink_amount", 0.0)
	_build()
	if nodepth:
		_depth_fallback()
	print("[look] adapter: %s | %s | renderer %s | api %s" % [RenderingServer.get_video_adapter_name(), RenderingServer.get_video_adapter_vendor(),
		ProjectSettings.get_setting("rendering/renderer/rendering_method"), RenderingServer.get_video_adapter_api_version()])
	if mode == "stills":
		_stills(stills_dir, times)

func _build() -> void:
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = load("res://look/shaders/sky.gdshader")
	sky.sky_material = sky_mat
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.07, 0.15, 0.14)
	env.ambient_light_energy = 1.0
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.05
	env.tonemap_white = 6.0
	env.glow_enabled = true
	env.glow_intensity = 0.7
	env.glow_bloom = 0.0
	env.glow_hdr_threshold = 1.15
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	env.set_glow_level(0, 0.0); env.set_glow_level(1, 0.6); env.set_glow_level(2, 0.8); env.set_glow_level(3, 0.6); env.set_glow_level(4, 0.3)
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	key = DirectionalLight3D.new()
	key.light_color = Color(0.8, 0.92, 0.9)
	key.light_energy = key_energy
	key.shadow_enabled = true
	key.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	key.directional_shadow_max_distance = 36.0
	key.shadow_blur = 1.5
	add_child(key)
	key.look_at_from_position(KEY_DIR.normalized() * 20.0, Vector3.ZERO, Vector3.UP)
	# coloured fills: blood red from the storm side behind, toxic teal from the bow; deck lamps
	_omni(Vector3(-7.0, 3.5, -5.0), Color(1.0, 0.12, 0.15), 2.2, 14.0)
	_omni(Vector3(9.0, 2.8, 3.5), Color(0.2, 1.0, 0.75), 1.2, 12.0)
	_omni(Vector3(-8.5, 4.5, 3.5), Color(0.75, 1.0, 0.9), 0.8, 10.0)

	world = World.new()
	add_child(world)
	juno = Characters.juno(HERO_RIM)
	brawn = Characters.brawnstone(HERO_RIM)
	hound = Characters.hound(FOE_RIM)
	for r in [juno, brawn, hound]:
		add_child(r)
	_build_assembly()
	_build_debris()
	_build_ghosts()

	cam = Camera3D.new()
	cam.near = 0.05
	cam.far = 600.0
	add_child(cam)
	cam.make_current()
	var q := MeshInstance3D.new()
	var qm := QuadMesh.new()
	qm.size = Vector2(2, 2)
	q.mesh = qm
	post_mat = ShaderMaterial.new()
	post_mat.shader = load("res://look/shaders/post.gdshader")
	post_mat.render_priority = 100
	post_mat.set_shader_parameter("debug_view", debug_view)
	q.material_override = post_mat
	q.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))
	q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	q.position = Vector3(0, 0, -1)
	cam.add_child(q)

	# rain
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	var rq := QuadMesh.new()
	mm.mesh = rq
	mm.instance_count = 2600
	var rng := RandomNumberGenerator.new()
	rng.seed = 3
	for i in mm.instance_count:
		mm.set_instance_transform(i, Transform3D.IDENTITY)
		mm.set_instance_custom_data(i, Color(rng.randf(), rng.randf(), rng.randf(), rng.randf()))
	var rmi := MultiMeshInstance3D.new()
	rmi.multimesh = mm
	rain_mat = ShaderMaterial.new()
	rain_mat.shader = load("res://look/shaders/rain.gdshader")
	rain_mat.render_priority = 110
	rmi.material_override = rain_mat
	rmi.custom_aabb = AABB(Vector3(-1e4, -1e4, -1e4), Vector3(2e4, 2e4, 2e4))
	rmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(rmi)

	# thread light
	thread_mesh = ImmediateMesh.new()
	var tmi := MeshInstance3D.new()
	tmi.mesh = thread_mesh
	var gm := ShaderMaterial.new()
	gm.shader = load("res://look/shaders/glow.gdshader")
	gm.render_priority = 110
	tmi.material_override = gm
	tmi.custom_aabb = AABB(Vector3(-1e3, -1e3, -1e3), Vector3(2e3, 2e3, 2e3))
	tmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(tmi)

	var cl := CanvasLayer.new()
	cl.layer = 10
	add_child(cl)
	title = BrushTitle.new()
	cl.add_child(title)

	_build_audio()
	_build_dist_table()

func _omni(p: Vector3, c: Color, e: float, r: float) -> void:
	var o := OmniLight3D.new()
	o.position = p
	o.light_color = c
	o.light_energy = e
	o.omni_range = r
	o.omni_attenuation = 1.2
	add_child(o)

# ------------------------------------------------------------------------------------------------ choreography
const J_STANCE := {"spine": Vector3(4, 0, 0), "chest": Vector3(2, -6, 0), "head": Vector3(-4, 6, 0), "sh_l": Vector3(6, 0, 8), "el_l": Vector3(-12, 0, 0),
	"sh_r": Vector3(6, 0, -8), "el_r": Vector3(-14, 0, 0), "hip_l": Vector3(-4, 0, 4), "kn_l": Vector3(6, 0, 0), "an_l": Vector3(-2, 0, 0),
	"hip_r": Vector3(2, 0, -6), "kn_r": Vector3(4, 0, 0), "tail": Vector3(6, 0, 0)}
const B_IDLE := {"hips@": Vector3(0, -0.14, 0), "spine": Vector3(10, 0, 0), "chest": Vector3(10, 0, 0), "neck": Vector3(-6, 0, 0), "head": Vector3(-12, 0, 0),
	"sh_l": Vector3(-12, 0, 14), "el_l": Vector3(-28, 0, 0), "sh_r": Vector3(-12, 0, -14), "el_r": Vector3(-28, 0, 0),
	"hip_l": Vector3(-22, 0, 8), "kn_l": Vector3(34, 0, 0), "an_l": Vector3(-12, 0, 0), "hip_r": Vector3(-22, 0, -8), "kn_r": Vector3(34, 0, 0), "an_r": Vector3(-12, 0, 0)}

var juno_clip: Array
var brawn_clip: Array
var hound_clip: Array
var hound_path: Array

func _clips() -> void:
	var raise := Rig.add_pose(J_STANCE, {"sh_l": Vector3(-61, 0, 4), "el_l": Vector3(-88, 30, 0), "head": Vector3(12, 14, 0), "chest": Vector3(0, -6, 0)})
	var grip := Rig.add_pose(raise, {"sh_r": Vector3(-66, 0, 33), "el_r": Vector3(-66, 0, 0)})
	var pull := Rig.add_pose(J_STANCE, {"sh_l": Vector3(-66, 0, 0), "el_l": Vector3(-83, 20, 0), "sh_r": Vector3(-41, 0, -67), "el_r": Vector3(-1, 0, 0),
		"chest": Vector3(0, 21, 0), "head": Vector3(-6, -16, 0), "hip_l": Vector3(-6, 0, 4)})
	var brace := Rig.add_pose(pull, {"head": Vector3(-14, 10, 0), "sh_r": Vector3(16, 0, -18), "chest": Vector3(-6, 0, 0), "hips@": Vector3(0, -0.04, 0)})
	juno_clip = [[0.0, J_STANCE], [3.9, J_STANCE], [4.4, raise, "out"], [4.75, grip], [5.0, grip], [5.45, pull, "in"], [5.75, brace, "out"], [6.4, brace]]

	var wind := Rig.add_pose(B_IDLE, {"chest": Vector3(-2, -28, 0), "spine": Vector3(2, -10, 0), "sh_r": Vector3(-18, 0, -66), "el_r": Vector3(-42, 0, 0), "head": Vector3(-2, 10, 0)})
	var swat := Rig.add_pose(B_IDLE, {"chest": Vector3(2, 34, 0), "spine": Vector3(2, 12, 0), "sh_r": Vector3(-76, 0, 8), "el_r": Vector3(18, 0, 0), "hip_r": Vector3(-8, 0, -2)})
	var follow := Rig.add_pose(B_IDLE, {"chest": Vector3(4, 40, 0), "sh_r": Vector3(-58, 0, 34), "el_r": Vector3(8, 0, 0)})
	var fwind := {"hips@": Vector3(0, 0.06, 0), "spine": Vector3(-12, 0, 0), "chest": Vector3(-14, 0, 0), "neck": Vector3(-6, 0, 0), "head": Vector3(-6, 0, 0),
		"sh_l": Vector3(-170, 0, 12), "sh_r": Vector3(-170, 0, -12), "el_l": Vector3(-25, 0, 0), "el_r": Vector3(-25, 0, 0),
		"hip_l": Vector3(-10, 0, 8), "kn_l": Vector3(14, 0, 0), "hip_r": Vector3(-10, 0, -8), "kn_r": Vector3(14, 0, 0)}
	var slam := {"hips@": Vector3(0, -0.42, 0), "spine": Vector3(34, 0, 0), "chest": Vector3(30, 0, 0), "neck": Vector3(-10, 0, 0), "head": Vector3(-30, 0, 0),
		"sh_l": Vector3(-62, 0, 10), "sh_r": Vector3(-62, 0, -10), "el_l": Vector3(-8, 0, 0), "el_r": Vector3(-8, 0, 0),
		"hip_l": Vector3(-48, 0, 12), "kn_l": Vector3(72, 0, 0), "an_l": Vector3(-24, 0, 0), "hip_r": Vector3(-48, 0, -12), "kn_r": Vector3(72, 0, 0), "an_r": Vector3(-24, 0, 0)}
	var settle := Rig.add_pose(slam, {"spine": Vector3(3, 0, 0), "head": Vector3(6, 0, 0)})
	var look := Rig.add_pose(B_IDLE, {"head": Vector3(-2, -28, 0), "neck": Vector3(0, -8, 0)})
	brawn_clip = [[0.0, B_IDLE], [8.45, B_IDLE], [8.7, wind, "out"], [8.92, swat, "in"], [9.2, follow, "out"], [9.9, B_IDLE],
		[11.2, B_IDLE], [11.68, fwind, "out"], [11.92, slam, "in"], [12.5, settle, "out"], [13.4, B_IDLE], [15.0, B_IDLE], [15.6, look], [19.0, look]]

	var prowl := {"gait": Vector3(1, 0, 0), "neck": Vector3(26, 0, 0), "head": Vector3(-12, 0, 0), "tail1": Vector3(-6, 0, 0)}
	var crouch := {"body@": Vector3(0, -0.16, 0), "chest": Vector3(10, 0, 0), "neck": Vector3(18, 0, 0), "head": Vector3(-24, 0, 0), "jaw": Vector3(20, 0, 0),
		"fs_l": Vector3(-24, 0, 0), "fs_r": Vector3(-24, 0, 0), "fe_l": Vector3(34, 0, 0), "fe_r": Vector3(34, 0, 0), "bs_l": Vector3(-24, 0, 0), "bs_r": Vector3(-24, 0, 0),
		"be_l": Vector3(26, 0, 0), "be_r": Vector3(26, 0, 0), "tail1": Vector3(22, 0, 0), "tail2": Vector3(-10, 0, 0)}
	var recoil := Rig.add_pose(crouch, {"head": Vector3(-20, 0, 0), "body@": Vector3(0, -0.06, -0.1), "jaw": Vector3(10, 0, 0)})
	var run := {"gait": Vector3(1, 0, 0), "neck": Vector3(12, 0, 0), "head": Vector3(-8, 0, 0), "jaw": Vector3(8, 0, 0), "tail1": Vector3(10, 0, 0)}
	var leap := {"body": Vector3(-22, 0, 0), "fs_l": Vector3(-72, 0, 0), "fs_r": Vector3(-66, 0, 0), "fe_l": Vector3(-24, 0, 0), "fe_r": Vector3(-18, 0, 0),
		"bs_l": Vector3(54, 0, 0), "bs_r": Vector3(48, 0, 0), "be_l": Vector3(12, 0, 0), "be_r": Vector3(16, 0, 0), "jaw": Vector3(36, 0, 0), "neck": Vector3(-8, 0, 0),
		"head": Vector3(-6, 0, 0), "tail1": Vector3(12, 0, 0)}
	var flail := {"fs_l": Vector3(-40, 0, 20), "fs_r": Vector3(30, 0, -10), "bs_l": Vector3(40, 0, 10), "bs_r": Vector3(-20, 0, 0), "jaw": Vector3(24, 0, 0), "neck": Vector3(-30, 0, 0)}
	var lying := {"body@": Vector3(0, -0.6, 0), "fs_l": Vector3(-30, 0, 0), "fs_r": Vector3(-10, 0, 0), "fe_l": Vector3(20, 0, 0), "bs_l": Vector3(20, 0, 0), "bs_r": Vector3(40, 0, 0),
		"neck": Vector3(-10, 0, 0), "head": Vector3(10, 0, 0), "jaw": Vector3(10, 0, 0), "tail1": Vector3(-10, 0, 0)}
	var stir := Rig.add_pose(lying, {"neck": Vector3(-18, 0, 0), "head": Vector3(-12, 0, 0), "fs_l": Vector3(-20, 0, 0)})
	hound_clip = [[0.0, prowl], [5.7, prowl], [6.0, crouch], [6.3, crouch], [6.45, recoil, "out"], [7.3, crouch], [7.7, run], [8.5, run], [8.62, leap, "out"],
		[8.92, leap], [9.15, flail, "out"], [9.6, flail], [9.75, lying, "out"], [10.1, lying], [10.55, crouch, "out"], [10.75, run], [11.4, run], [11.52, leap, "out"],
		[11.92, leap], [12.3, flail, "out"], [13.1, flail], [13.25, lying, "out"], [14.6, lying], [15.4, stir], [16.4, lying], [19.0, lying]]
	hound_path = [[0.0, Vector3(11.5, 0, -1.6), -100.0], [3.6, Vector3(8.6, 0, -1.1), -98.0, "lin"], [5.7, Vector3(6.9, 0, -0.7), -95.0, "lin"],
		[6.3, Vector3(6.9, 0, -0.7), -95.0], [6.5, Vector3(7.3, 0, -0.85), -100.0, "out"], [7.7, Vector3(7.3, 0, -0.85), -100.0],
		[8.5, Vector3(3.7, 0, 0.05), -92.0, "in"], [8.92, Vector3(2.25, 1.25, 0.1), -90.0, "out"],
		[9.25, Vector3(5.3, 1.3, 2.0), -80.0, "out"], [9.6, Vector3(6.4, 0, 2.6), -70.0, "in"], [10.1, Vector3(6.9, 0, 2.85), -60.0, "out"],
		[10.6, Vector3(6.9, 0, 2.85), -110.0], [11.4, Vector3(3.7, 0, 0.45), -105.0, "in"], [11.92, Vector3(2.35, 1.55, 0.2), -95.0, "out"],
		[12.3, Vector3(1.0, 4.4, -0.4), -95.0, "out"], [12.75, Vector3(-2.4, 3.4, -1.2), -95.0, "lin"], [13.1, Vector3(-4.2, 0.0, -1.8), -95.0, "in"],
		[13.4, Vector3(-4.6, 0.0, -1.9), -90.0, "out"], [19.0, Vector3(-4.6, 0.0, -1.9), -90.0]]

## the hound's extra spins (tumbles) kept out of the pose keys so the angles never unwind backwards
static func hound_spin(st: float) -> Vector3:
	var z := 0.0
	var x := 0.0
	if st >= 8.92:
		z = -450.0 * Rig.ease_k(clampf((st - 8.92) / 0.78, 0.0, 1.0), "out")
	if st >= 10.1:
		z = lerpf(-450.0, -360.0, Rig.ease_k(clampf((st - 10.1) / 0.45, 0.0, 1.0), "smooth"))
	if st >= 11.92:
		x = 720.0 * clampf((st - 11.92) / 1.2, 0.0, 1.0)
		z = -360.0 - 90.0 * Rig.ease_k(clampf((st - 12.95) / 0.3, 0.0, 1.0), "smooth")
	return Vector3(x, 0, z)

func _build_dist_table() -> void:
	_clips()
	dist_table.clear()
	var d := 0.0
	var prev: Vector3 = Rig.sample_path(hound_path, 0.0)[0]
	var s := 0.0
	while s <= END + 0.05:
		var p: Vector3 = Rig.sample_path(hound_path, s)[0]
		d += Vector2(p.x - prev.x, p.z - prev.z).length()
		dist_table.append(d)
		prev = p
		s += 0.02

func hound_gait(st: float) -> Dictionary:
	var i := clampi(int(st / 0.02), 1, dist_table.size() - 1)
	var dist: float = dist_table[i]
	var v: float = (dist_table[i] - dist_table[i - 1]) / 0.02
	if v < 0.15:
		return {}
	var gallop := v > 3.0
	var stride := 2.3 if gallop else 1.05
	var ph := dist / stride
	var amp := clampf(v / (6.0 if gallop else 2.0), 0.35, 1.0)
	var offs := {"_l": [0.0, 0.5], "_r": [0.08, 0.58]} if gallop else {"_l": [0.0, 0.75], "_r": [0.5, 0.25]}
	var p := {}
	for L in offs:
		var fo: float = offs[L][0]
		var bo: float = offs[L][1]
		var sf := sin(TAU * (ph + fo)); var cf := cos(TAU * (ph + fo))
		var sb := sin(TAU * (ph + bo)); var cb := cos(TAU * (ph + bo))
		p["fs" + L] = Vector3(-sf * 38.0 * amp, 0, 0)
		p["fe" + L] = Vector3(maxf(0.0, cf) * 50.0 * amp, 0, 0)
		p["bs" + L] = Vector3(sb * 32.0 * amp, 0, 0)
		p["be" + L] = Vector3(-maxf(0.0, cb) * 44.0 * amp, 0, 0)
	p["body@"] = Vector3(0, absf(sin(TAU * ph * 2.0)) * 0.05 * amp, 0)
	p["chest"] = Vector3(sin(TAU * ph) * (7.0 if gallop else 2.0) * amp, 0, 0)
	p["tail2"] = Vector3(sin(TAU * ph + 1.0) * 10.0, sin(TAU * ph) * 8.0, 0)
	return p

func _pose_all(pt: float) -> void:
	# Juno
	var jp := Rig.sample(juno_clip, pt)
	jp = Rig.add_pose(jp, {"chest": Vector3(sin(pt * 2.2) * 1.5, 0, 0), "tail": Vector3(sin(pt * 8.5) * 5.0, 0, sin(pt * 6.1) * 3.0)})
	juno.apply_pose(jp)
	juno.position = Vector3.ZERO
	juno.rotation_degrees = Vector3(0, 90, 0)
	juno.visible = pt < 6.32
	# BRAWNSTONE
	var bp := Rig.sample(brawn_clip, pt)
	bp = Rig.add_pose(bp, {"chest": Vector3(sin(pt * 1.6) * 2.0, 0, 0), "sh_l": Vector3(0, 0, sin(pt * 1.6) * 1.5), "sh_r": Vector3(0, 0, -sin(pt * 1.6) * 1.5)})
	brawn.apply_pose(bp)
	brawn.position = Vector3.ZERO
	brawn.rotation_degrees = Vector3(0, 90, 0)
	brawn.visible = pt >= 6.3
	_assemble(pt)
	# Gloss Hound
	var hp := Rig.sample(hound_clip, pt)
	var gw: float = (hp.get("gait", Vector3.ZERO) as Vector3).x
	if gw > 0.0:
		hp = Rig.add_pose(hp, hound_gait(pt), gw)
	hp["body"] = (hp.get("body", Vector3.ZERO) as Vector3) + hound_spin(pt)
	hound.apply_pose(hp)
	var hpath := Rig.sample_path(hound_path, pt)
	hound.position = hpath[0]
	hound.rotation_degrees = Vector3(0, hpath[1], 0)

func _build_assembly() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 21
	for mi in brawn.parts:
		var rest: Transform3D = brawn.part_rest[mi]
		var dir := Vector3(rng.randf_range(-1, 1), rng.randf_range(-0.2, 1), rng.randf_range(-1, 1)).normalized()
		var from := Transform3D(Basis.from_euler(Vector3(rng.randf_range(-2, 2), rng.randf_range(-2, 2), rng.randf_range(-2, 2))), rest.origin + dir * rng.randf_range(1.2, 2.4))
		assembly.append({"mi": mi, "rest": rest, "from": from, "delay": 0.0})
	# feet first, head last
	for a in assembly:
		var n: Node = (a["mi"] as Node).get_parent()
		var name_s := String(n.name)
		var order := 0.5
		if name_s.begins_with("an") or name_s.begins_with("kn"): order = 0.0
		elif name_s.begins_with("hip"): order = 0.15
		elif name_s == "spine": order = 0.3
		elif name_s == "chest": order = 0.45
		elif name_s.begins_with("sh") or name_s.begins_with("el"): order = 0.55
		elif name_s.begins_with("wr"): order = 0.65
		elif name_s == "head" or name_s == "neck": order = 0.75
		a["delay"] = order * 0.6 + rng.randf() * 0.06

func _assemble(pt: float) -> void:
	var mat := brawn.mat
	for a in assembly:
		var u := clampf((pt - 6.32 - (a["delay"] as float)) / 0.3, 0.0, 1.0)
		var e := Rig.ease_k(u, "out")
		var mi: MeshInstance3D = a["mi"]
		mi.transform = (a["from"] as Transform3D).interpolate_with(a["rest"], e)
		mi.visible = u > 0.0
	mat.set_shader_parameter("pulse", -1.0 + clampf((pt - 6.95) / 0.3, 0.0, 1.0) + maxf(0.0, 1.0 - absf(pt - 7.25) / 0.25) * 1.5)

# ------------------------------------------------------------------------------------------------ debris, fault spikes, smears
func _build_debris() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 77
	var dm := Characters.material(HERO_RIM, 0.0, 0.0, 0.3)
	dm.set_shader_parameter("rim_strength", 1.4)
	dm.set_shader_parameter("ink_subject", true)
	dm.set_shader_parameter("band_round", 0.4)
	for i in 30:
		var f := Facets.new(900 + i)
		var crystal := i % 3 == 0
		if crystal:
			var up := rng.randf_range(0.15, 0.45)
			f.add_tris(f.shard(rng.randf_range(0.05, 0.11), up, up * 0.4, 5), Transform3D.IDENTITY, Characters.CRYSTAL, 0.0, Vector3(0.1, up, 0.1), Characters.CRYSTAL_GLOW, 0.3)
		else:
			var r := Vector3(rng.randf_range(0.16, 0.5), rng.randf_range(0.12, 0.34), rng.randf_range(0.16, 0.46))
			f.add_tris(f.hewn(r, 0.45, 0.6, 2, 0.1), Transform3D.IDENTITY, Characters.SLATE + World.DECK, 0.0, r * 0.5)
		var mi := MeshInstance3D.new()
		mi.mesh = f.commit()
		mi.material_override = dm
		add_child(mi)
		var a := rng.randf() * TAU
		var v := Vector3(cos(a) * rng.randf_range(1.5, 5.5), rng.randf_range(4.0, 9.0), sin(a) * rng.randf_range(1.5, 5.5))
		debris.append({"mi": mi, "p0": Vector3(1.4, 0.1, 0.0), "v": v, "spin": Vector3(rng.randf_range(-9, 9), rng.randf_range(-9, 9), rng.randf_range(-9, 9))})
	# the fault line: crystal spikes erupting toward the bow, a stone wall rising at its end
	for i in 16:
		var f := Facets.new(1000 + i)
		var h := rng.randf_range(0.7, 1.9) * (1.0 - i * 0.025)
		f.add_tris(f.shard(rng.randf_range(0.12, 0.24), h, 0.3, 5), Transform3D.IDENTITY, Characters.CRYSTAL, 0.0, Vector3(0.2, h, 0.2), Characters.CRYSTAL_GLOW, 0.25)
		var mi := MeshInstance3D.new()
		mi.mesh = f.commit()
		mi.material_override = dm
		add_child(mi)
		var x := 1.9 + i * 0.38
		var base := Vector3(x, 0.0, rng.randf_range(-0.55, 0.55))
		var rot := Vector3(rng.randf_range(-25, 25), rng.randf_range(0, 360), rng.randf_range(-30, 30))
		spikes.append({"mi": mi, "base": base, "h": h, "rot": rot, "t0": 11.92 + i * 0.022})
	var wf := Facets.new(1100)
	# the wall rises course by course: stone beds with crystal veins in the seams
	for k in 3:
		Characters.strata(wf, Vector3(0.7, 0.8, 2.6 - k * 0.4), Vector3(0, 0.4 + k * 0.8, 0), Vector3(0, 0, rng.randf_range(-3, 3)), 2, [0])
	var wmi := MeshInstance3D.new()
	wmi.mesh = wf.commit()
	wmi.material_override = dm
	add_child(wmi)
	spikes.append({"mi": wmi, "base": Vector3(8.3, 0, 0.1), "h": 2.4, "rot": Vector3(0, 0, 4), "t0": 12.3})

func _debris(pt: float) -> void:
	for d in debris:
		var mi: MeshInstance3D = d["mi"]
		if pt < 11.92:
			mi.visible = false
			continue
		mi.visible = true
		var tau := pt - 11.92 + 0.09                   # the burst is already out when the hold freezes it
		var p: Vector3 = d["p0"] + (d["v"] as Vector3) * tau + Vector3(0, -12.0, 0) * tau * tau * 0.5
		var spin: Vector3 = d["spin"]
		if p.y < 0.05:
			# landed: find when, and stay there
			var vy: float = (d["v"] as Vector3).y
			var tl := (vy + sqrt(vy * vy + 2.0 * 12.0 * 0.05)) / 12.0
			p = d["p0"] + (d["v"] as Vector3) * tl + Vector3(0, -12.0, 0) * tl * tl * 0.5
			p.y = 0.05
			tau = tl
		mi.position = p
		mi.rotation = spin * tau
	for s in spikes:
		var mi: MeshInstance3D = s["mi"]
		var u := clampf((pt - (s["t0"] as float)) / 0.12, 0.0, 1.0)
		mi.visible = u > 0.0
		var h: float = s["h"]
		mi.position = s["base"] + Vector3(0, -h * (1.0 - Rig.ease_k(u, "out")), 0)
		mi.rotation_degrees = s["rot"]

func _build_ghosts() -> void:
	# smear multiples for BRAWNSTONE's fists and the hound's chest
	for src in [["wr_l", brawn], ["wr_r", brawn], ["chest", hound]]:
		var rig: Rig = src[1]
		var j: Node3D = rig.joints[src[0]]
		var srcs: Array = []
		for c in j.get_children():
			if c is MeshInstance3D:
				srcs.append(c)
		var gl: Array = []
		for k in 3:
			for m in srcs:
				var g := MeshInstance3D.new()
				g.mesh = (m as MeshInstance3D).mesh
				g.material_override = rig.mat
				g.visible = false
				g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				add_child(g)
				gl.append([g, m, k])
		ghosts[str(src[0]) + "_" + str(rig.name)] = {"joint": j, "ghosts": gl, "rig": rig, "thr": 0.45 if rig == brawn else 0.6}

func _smears(prev_xf: Dictionary) -> void:
	for key_s in ghosts:
		var gd: Dictionary = ghosts[key_s]
		var j: Node3D = gd["joint"]
		var rig: Rig = gd["rig"]
		var now := j.global_transform
		var before: Transform3D = prev_xf.get(key_s, now)
		var moved := now.origin.distance_to(before.origin)
		var on := rig.visible and moved > (gd["thr"] as float)
		for e in gd["ghosts"]:
			var g: MeshInstance3D = e[0]
			var m: MeshInstance3D = e[1]
			var k: int = e[2]
			g.visible = on
			if on:
				var u := 0.22 + 0.24 * k
				var mid := before.interpolate_with(now, u)
				g.global_transform = mid * m.transform

# ------------------------------------------------------------------------------------------------ the thread light
func _ribbon(pts: PackedVector3Array, width: float, col: Color) -> void:
	if pts.size() < 2:
		return
	var cp := cam.global_position
	for i in pts.size() - 1:
		var a := pts[i]; var b := pts[i + 1]
		var tdir := (b - a).normalized()
		var side := tdir.cross((cp - a).normalized()).normalized() * width
		var fa := float(i) / (pts.size() - 1); var fb := float(i + 1) / (pts.size() - 1)
		var ca := col; ca.a *= sin(fa * PI) * 0.7 + 0.3
		var cb := col; cb.a *= sin(fb * PI) * 0.7 + 0.3
		thread_mesh.surface_set_color(ca); thread_mesh.surface_set_uv(Vector2(fa, 0)); thread_mesh.surface_add_vertex(a - side)
		thread_mesh.surface_set_color(cb); thread_mesh.surface_set_uv(Vector2(fb, 0)); thread_mesh.surface_add_vertex(b - side)
		thread_mesh.surface_set_color(cb); thread_mesh.surface_set_uv(Vector2(fb, 1)); thread_mesh.surface_add_vertex(b + side)
		thread_mesh.surface_set_color(ca); thread_mesh.surface_set_uv(Vector2(fa, 0)); thread_mesh.surface_add_vertex(a - side)
		thread_mesh.surface_set_color(cb); thread_mesh.surface_set_uv(Vector2(fb, 1)); thread_mesh.surface_add_vertex(b + side)
		thread_mesh.surface_set_color(ca); thread_mesh.surface_set_uv(Vector2(fa, 1)); thread_mesh.surface_add_vertex(a + side)

func _thread(st: float, rt: float) -> void:
	thread_mesh.clear_surfaces()
	var any := false
	var strands: Array = []
	if st > 4.55 and st < 6.32:
		var bead: Vector3 = (juno.joints["el_l"] as Node3D).global_transform * Vector3(0.05, -0.15, 0.0)
		var hand: Vector3 = (juno.joints["wr_r"] as Node3D).global_transform * Vector3(0, -0.06, 0)
		var k := clampf((st - 4.55) / 0.3, 0.0, 1.0)
		var bright := 0.5 + clampf((st - 5.0) / 0.5, 0.0, 1.0) * 1.5
		for sidx in 3:
			var pts := PackedVector3Array()
			for i in 13:
				var u := float(i) / 12.0
				var p := bead.lerp(hand, u * k)
				var wob := sin(u * 9.0 + rt * 14.0 + sidx * 2.1) * 0.025 * sin(u * PI) * float(sidx)
				p += Vector3(0, wob - sin(u * PI) * 0.03, wob)
				pts.append(p)
			strands.append([pts, 0.012 if sidx == 0 else 0.006, Color(0.3, 1.0, 0.6, bright)])
	if st >= 5.95 and st < 7.3:
		var u0 := clampf((st - 5.95) / 0.4, 0.0, 1.0)
		var grow := clampf((st - 6.3) / 0.5, 0.0, 1.0)
		var fade := 1.0 - clampf((st - 6.85) / 0.45, 0.0, 1.0)
		for sidx in 4:
			var pts := PackedVector3Array()
			for i in 40:
				var u := float(i) / 39.0
				var hgt := u * lerpf(1.9, 3.6, grow) * u0
				var rad := lerpf(0.45, 1.5, grow) * (1.0 - u * 0.35) + sin(u * 7.0 + rt * 5.0) * 0.05
				var ang := u * 9.0 + rt * (6.0 + sidx) + sidx * TAU / 4.0
				pts.append(Vector3(cos(ang) * rad, hgt, sin(ang) * rad))
			strands.append([pts, 0.02, Color(0.25, 1.0, 0.55, 1.6 * fade)])
	for s in strands:
		if not any:
			thread_mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
			any = true
		_ribbon(s[0], s[1], s[2])
	if any:
		thread_mesh.surface_end()

# ------------------------------------------------------------------------------------------------ camera
# [t0, t1, from, to, look_from, look_to, fov, roll_deg, focus]  (cameras stay inside the bulwarks: |z| < 4.3)
const SHOTS := [
	[0.0, 3.6, Vector3(-6.5, 0.55, 3.9), Vector3(-4.2, 0.75, 3.3), Vector3(0, 1.0, 0), Vector3(0.4, 1.15, 0), 42.0, 0.0, "juno"],
	[3.6, 6.05, Vector3(1.25, 1.35, -1.95), Vector3(0.95, 1.4, -1.5), Vector3(0, 1.25, 0), Vector3(0, 1.4, 0), 38.0, 0.0, "juno"],
	[6.05, 7.7, Vector3(3.0, 0.45, 3.6), Vector3(3.9, 0.38, 4.05), Vector3(0, 1.3, 0), Vector3(0.2, 1.9, 0), 46.0, 0.0, "brawn"],
	[7.7, 10.5, Vector3(6.2, 0.8, 3.9), Vector3(5.3, 0.65, 4.1), Vector3(2.0, 1.5, 0.2), Vector3(2.6, 1.3, 0.6), 44.0, 0.0, "mid"],
	[10.5, 12.0, Vector3(-3.9, 3.7, 2.9), Vector3(-3.4, 3.3, 2.6), Vector3(5.0, 1.0, 0.6), Vector3(3.2, 1.2, 0.3), 46.0, 0.0, "hound"],
	[12.0, 13.45, Vector3(2.6, 0.2, 3.0), Vector3(3.0, 0.28, 3.5), Vector3(1.6, 1.5, 0), Vector3(1.4, 1.9, -0.3), 52.0, 16.0, "brawn"],
	[13.45, END + 1.0, Vector3(4.4, 0.42, 3.6), Vector3(3.5, 0.5, 4.1), Vector3(0.4, 1.9, 0), Vector3(0.2, 1.8, -0.2), 40.0, 0.0, "brawn"],
]

func _camera(r: float) -> void:
	var sh: Array = SHOTS[0]
	for s in SHOTS:
		if r >= s[0]:
			sh = s
	var u := clampf((r - (sh[0] as float)) / ((sh[1] as float) - (sh[0] as float)), 0.0, 1.0)
	u = u * u * (3.0 - 2.0 * u) * 0.6 + u * 0.4
	var pos: Vector3 = (sh[2] as Vector3).lerp(sh[3], u)
	var look: Vector3 = (sh[4] as Vector3).lerp(sh[5], u)
	# handheld drift + impact shakes (full rate)
	var amp := 0.012
	for imp in [[8.92, 0.07, 0.35], [12.0, 0.16, 0.7]]:
		var dt: float = r - (imp[0] as float)
		if dt >= 0.0 and dt < (imp[2] as float):
			amp += (imp[1] as float) * pow(1.0 - dt / (imp[2] as float), 2.0)
	pos += Vector3(noise.get_noise_2d(r * 1.7, 0.0), noise.get_noise_2d(r * 1.7, 50.0), noise.get_noise_2d(r * 1.7, 90.0)) * amp * 2.0
	look += Vector3(noise.get_noise_2d(r * 1.3, 10.0), noise.get_noise_2d(r * 1.3, 30.0), 0.0) * amp
	pos.y = maxf(pos.y, 0.15)                       # shakes never push the lens through the deck or the bulwarks
	pos.z = clampf(pos.z, -4.3, 4.3)
	cam.global_position = pos
	cam.look_at(look, Vector3.UP)
	cam.rotate_object_local(Vector3(0, 0, 1), deg_to_rad(sh[7] as float))
	cam.fov = sh[6]
	var fp := Vector3.ZERO
	match sh[8]:
		"juno": fp = (juno.joints["chest"] as Node3D).global_position
		"brawn": fp = (brawn.joints["chest"] as Node3D).global_position
		"hound": fp = (hound.joints["body"] as Node3D).global_position
		_: fp = ((brawn.joints["chest"] as Node3D).global_position + (hound.joints["body"] as Node3D).global_position) * 0.5
	post_mat.set_shader_parameter("focus", pos.distance_to(fp))
	if cam_attr:
		cam_attr.dof_blur_far_distance = pos.distance_to(fp) + 1.5
	rain_mat.set_shader_parameter("cam_pos", pos)

# ------------------------------------------------------------------------------------------------ frame
func apply(r: float) -> void:
	t = r
	var st := story(r)
	var pt := pose_time(r, twos)
	var ppt := pose_time(r - 1.0 / TWOS_HZ, twos) if twos else story(r - 1.0 / 60.0)
	# smears compare this pose step with the one before
	_pose_all(ppt)
	var prev := {}
	for key_s in ghosts:
		prev[key_s] = (ghosts[key_s]["joint"] as Node3D).global_transform
	_pose_all(pt)
	_smears(prev)
	_debris(pt)
	_camera(r)
	_thread(st, r)
	# light: lightning flickers, the transformation flash
	var fl := 0.0
	for f in FLASHES:
		var d: float = r - (f[0] as float)
		if d >= 0.0 and d < 0.45:
			fl = maxf(fl, (f[1] as float) * (exp(-d * 9.0) + 0.6 * exp(-absf(d - 0.16) * 30.0)))
	key.light_energy = key_energy * (1.0 + fl * 1.6)
	sky_mat.set_shader_parameter("flash", fl)
	post_mat.set_shader_parameter("flash", fl * 0.35)
	var fade := 1.0 - clampf(r / 0.6, 0.0, 1.0)
	fade = maxf(fade, clampf((r - (END - 0.8)) / 0.8, 0.0, 1.0))
	post_mat.set_shader_parameter("fade", fade)
	# the ink impact frame (real frames, 60 fps)
	var inkf := ink_frame(r)
	RenderingServer.global_shader_parameter_set("ink_amount", 1.0 if inkf >= 0 else 0.0)
	post_mat.set_shader_parameter("ink_mode", 1 if inkf in [2, 3] else 0)
	post_mat.set_shader_parameter("ink_seed", float(maxi(inkf, 0)) * 1.7)
	if inkf >= 0:
		var hp := cam.unproject_position(Vector3(1.4, 0.3, 0.0)) / get_viewport().get_visible_rect().size
		post_mat.set_shader_parameter("hit_uv", hp)
	rain_mat.set_shader_parameter("hide", 1.0 if inkf >= 0 else 0.0)
	# the brush title
	var tt := r - TITLE_AT
	if tt >= 0.0 and tt < BrushTitle.DURATION:
		if title.t < 0.0 or absf(title.t - tt) > 0.2:
			title.show_title("FAULT SLAM", Color("#a8ff3e"), Vector2(0.52, 0.42))
		title.t = tt
		title.step(0.0)
	elif title.t >= 0.0:
		title.t = -1.0
		title.step(0.0)
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(1.0 - fade, 0.001)) if r > 1.0 else 0.0)

func _process(delta: float) -> void:
	if mode == "stills":
		return
	if mode == "perf":
		perf_dt.append(delta)
	var r := t
	apply(r)
	_audio_cues(r)
	t = r + delta
	if mode == "perf" and t >= perf_next:
		perf_next += 1.0
		print("[perf] t=%.1f fps=%d draws=%d prims=%d vram=%.0fMB" % [t, Engine.get_frames_per_second(),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED) / 1048576.0])
	if t >= END and quit_at_end:
		if mode == "perf":
			_perf_report()
		get_tree().quit()

func _perf_report() -> void:
	var a: Array = perf_dt.slice(30)
	a.sort()
	if a.is_empty():
		return
	var med: float = a[a.size() / 2]
	var p99: float = a[int(a.size() * 0.99)]
	print("[perf] frames=%d median=%.2fms (%.0f fps) 1%%low=%.2fms (%.0f fps) worst=%.2fms" % [a.size(), med * 1000.0, 1.0 / med, p99 * 1000.0, 1.0 / p99, (a[a.size() - 1] as float) * 1000.0])

## Does the post pass get a real depth texture on this machine? Render one frame in the depth view and look for the
## sky colour (pure red) over the whole frame; the stage scripts read the printed verdict and pass --nodepth on.
func _depth_selftest() -> bool:
	post_mat.set_shader_parameter("debug_view", 2)
	apply(8.95)
	for k in 4:
		await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	var red := 0
	var n := 0
	for y in range(40, img.get_height() - 40, 40):
		for x in range(40, img.get_width() - 40, 40):
			var c := img.get_pixel(x, y)
			n += 1
			if c.r > 0.5 and c.g < 0.2 and c.b < 0.2:
				red += 1
	post_mat.set_shader_parameter("debug_view", debug_view)
	var ok := float(red) / maxf(1.0, float(n)) < 0.9
	print("[look] depth texture: %s (sky-red %.0f%% of samples)" % ["ok" if ok else "broken", 100.0 * red / maxf(1.0, float(n))])
	return ok

## no usable depth texture: haze from the built-in fog, background blur from the built-in DOF, no ink lines
func _depth_fallback() -> void:
	nodepth = true
	post_mat.set_shader_parameter("depth_ok", false)
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	env.fog_light_color = Color(0.05, 0.11, 0.1)
	env.fog_density = 0.02
	env.fog_sky_affect = 0.25
	env.fog_height = 0.3
	env.fog_height_density = 0.12
	cam_attr = CameraAttributesPractical.new()
	cam_attr.dof_blur_far_enabled = true
	cam_attr.dof_blur_far_transition = 6.0
	cam_attr.dof_blur_amount = 0.07
	cam.attributes = cam_attr
	print("[look] depth fallback: built-in fog and DOF, no ink silhouettes")

func _stills(dir: String, times: Array) -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	if not nodepth:
		var dok: bool = await _depth_selftest()
		if not dok:
			_depth_fallback()
	for x in times:
		apply(x)
		for k in 4:
			await RenderingServer.frame_post_draw
		apply(x)
		await RenderingServer.frame_post_draw
		var img := get_viewport().get_texture().get_image()
		var p := dir.path_join(("still_%05.2f" % x) + ("_d%d" % debug_view if debug_view > 0 else "") + ".png")
		img.save_png(p)
		print("[stills] ", p)
	get_tree().quit()

# ------------------------------------------------------------------------------------------------ sound
func _build_audio() -> void:
	var defs := {"rain": "res://audio/rain.wav", "sea": "res://audio/sea.wav", "thunder": "res://audio/thunder.wav", "hum": "res://audio/hum.wav",
		"whoosh": "res://audio/whoosh.wav", "form": "res://audio/form.wav", "snarl": "res://audio/snarl.wav", "impact": "res://audio/impact.wav",
		"slam": "res://audio/slam.wav", "crack": "res://audio/crack.wav", "swish": "res://audio/swish.wav",
		"drum": "res://audio/vsco/bdrum_fff_1.ogg", "drone": "res://audio/vsco/trem_E1_v2_1.ogg"}
	for k in defs:
		if not ResourceLoader.exists(defs[k]):
			push_warning("missing sound " + defs[k])
			continue
		var p := AudioStreamPlayer.new()
		p.stream = load(defs[k])
		if k == "drone" and p.stream is AudioStreamOggVorbis:
			(p.stream as AudioStreamOggVorbis).loop = true
		add_child(p)
		players[k] = p
	cues = [[0.0, "rain", -5.0], [0.0, "sea", -7.0], [0.3, "drone", -16.0], [2.55, "thunder", -3.0], [3.0, "snarl", -14.0], [4.6, "hum", -9.0],
		[5.0, "whoosh", -6.0], [6.0, "form", -2.0], [6.4, "thunder", -7.0], [7.25, "snarl", -5.0], [8.55, "whoosh", -4.0], [8.92, "impact", -2.0],
		[9.65, "impact", -12.0], [11.3, "whoosh", -3.0], [11.97, "slam", 0.0], [12.0, "drum", -1.0], [12.03, "swish", -7.0],
		[12.46, "crack", -3.0], [13.7, "impact", -9.0], [15.55, "thunder", -2.0]]

func _audio_cues(r: float) -> void:
	while cue_i < cues.size() and r >= (cues[cue_i][0] as float):
		var c: Array = cues[cue_i]
		cue_i += 1
		if players.has(c[1]):
			var p: AudioStreamPlayer = players[c[1]]
			p.volume_db = c[2]
			p.play()
