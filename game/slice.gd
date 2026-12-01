## Gate B, the first playable slice: level 1-1's storm cold open on the ferry, a short fight as Juno, the first
## transformation, BRAWNSTONE against the Gloss Hounds, the rotten-hatch puzzle, the Gloss Alpha's phase 1.
## The game logic is SliceSim (60 Hz, deterministic); this node draws it in the Gate A look (same shaders, post pass,
## rain, brush titles), poses the rigs ON TWOS (12 Hz) while the camera, light and effects run every frame.
##
## Command line (after --): --auto            the autopilot plays (showcase: every power once), cutscenes play out
##                          --quit            quit when the slice ends
##                          --perf            log frame times; print median and 1% low at the end
##                          --jump=<cp>       start at a checkpoint (the autopilot plays there first, like the cheat menu)
##                          --stills=DIR --at=f1,f2  save PNGs at those sim frames (with --auto), then quit
##                          --nodepth         no depth texture: built-in fog and DOF instead
##                          --check           glitch checks every frame (camera inside the set or a body, camera
##                                            pops, HUD text off screen or overlapping, feet off the deck); prints
##                                            [check] lines and a summary, then quits at the end (use with --auto)
extends Node3D

const HERO_RIM := Color(1.0, 0.1, 0.36)
const FOE_RIM := Color(0.15, 1.0, 0.72)
const KEY_DIR := Vector3(0.42, 0.78, 0.62)

var data: JunoData
var sim: SliceSim
var pilot: Pilot
var ctl := Controls.new()
var auto := false
var quit_at_end := false
var perf := false
var fixed_step := false
var stills_dir := ""
var still_frames: Array = []
var nodepth := false
var paused := false
var acc := 0.0
var t := 0.0
var end_t := -1.0
var perf_dt: Array = []
## wall-clock time between frames: the engine's delta is smoothed, which spreads one late frame over the next
## seven as 18 ms frames, so stats on delta counted every OS hiccup eight times (the run-to-run variance)
var perf_wall: Array = []
var perf_last_us := 0
var perf_info: Array = []           # [sim frame, beat, cut] per rendered frame (hitch report)
var check := false
var checks: Dictionary = {}         # kind -> count
var check_log: Array = []
var checks_by: Dictionary = {}
var last_cam_pos := Vector3.ZERO
var last_cam_fwd := Vector3.ZERO
var last_shot := ""
var shot := ""                      # the current camera shot id (a change is a cut, not a pop)
var cam_focus_s := Vector3.INF      # smoothed fight framing
var cam_dist_s := 6.0
var cam_free_s := 1.0
var cam_up_s := 0.0
var cam_fov_s := 0.0                # the fight camera's lens angle (widens, eased, when the set holds it close)
var cam_p := Vector3.INF            # the lens (after the follow)
var cam_pv := Vector3.ZERO
var cam_l := Vector3.INF            # the aim point (after the follow)
var cam_lv := Vector3.ZERO
var last_aim := Vector3.ZERO
var cam_lock_id := -1               # the fight camera's locked foe
var cam_lock_hold := 0.0
var cam_tgt_s := Vector3.INF        # the locked foe's position, smoothed
var cam_lockw := 0.0                # 0 nothing to frame .. 1 framing the player and the locked foe
var cam_side := 1.0                 # which side of the fight line the lens stands on
var cam_side_s := 1.0
var cam_side_hold := 0.0
var cam_lift := 0.0                 # extra crane height (radians of pitch) when the wanted spot is walled in
var cam_extra := 0.0                # extra swing off the fight line when the wanted spot is walled in
var cam_prev_shot := ""
var cam_cut_n := 0                  # the fight camera's own cuts (a change of side)
var cam_cut_cool := 0.0
var alpha_rig: Rig
var prewarm_f := 0
var warm: Array = []
var end_card_t := -1.0
var web_report := false              # the browser build tells the page when it is up and when the run is over
var frames_drawn := 0
var finished := false
var boot_t := {}                       # how long each part of the start took (ms since the engine started)
var no_glow := false                  # --no-glow: environment glow off (renderer diagnosis)
var key_noshadow := false             # --key-noshadow: the key light casts no shadow (renderer diagnosis)
var no_sky := false                   # --no-sky: a plain background (renderer diagnosis)
var compat_lum_over := -1.0            # --compat-lum=X: override the browser post pass's frame scale (diagnosis)
var compat_decode := 1                # --compat-decode=N: the browser post pass's frame decode (diagnosis)
var post_debug := 0                   # --post-debug=N: the post pass's debug view (1 = the scene before the post pass)
var fast := false                     # --fast (with --stills): frames away from a still are simulated, not drawn
var light_only := ""                  # --light=key|amb|lamps|none: only that light (calibration renders)
var omnis: Array = []
var web_stills: Array = []            # browser build ?stills=f1,f2: hold at those sim frames until the page has its picture
var web_hold := -1
var perf_log := ""                    # --perf-log=FILE: one CSV line per drawn frame (cause of run-to-run variance)
var perf_rows: PackedStringArray = []
var perf_t_us := 0
var perf_pipe := 0.0
var compat := false                   # the browser renderer (Compatibility)
var compat_mats: Array = []
var door_gone := false

var env: Environment
var key: DirectionalLight3D
var key_energy := 2.3
var sky_mat: ShaderMaterial
var post_mat: ShaderMaterial
var rain_mat: ShaderMaterial
var cam: Camera3D
var cam_attr: CameraAttributesPractical
var world: SliceWorld
var fx: Fx
var hud: Hud
var title: BrushTitle
var juno: Rig
var brawn: Rig
var cut_hound: Rig
var foe_rigs: Dictionary = {}       # foe id -> Rig
var foe_dist: Dictionary = {}       # foe id -> distance walked (gait phase)
var rig_pool: Array = []            # prebuilt hound rigs (building one takes ~100 ms)
var held_block: MeshInstance3D
var thread_mesh: ImmediateMesh
var players: Dictionary = {}
var noise := FastNoiseLite.new()

var cam_yaw := PI * 0.5
var cam_pitch := 0.24
var cam_manual := Vector2.ZERO
var cam_manual_t := 0.0
var shake := 0.0
var flash := 0.0
var ink_left := 0
var pending_title: Array = []
var ink_drawn := false                # this frame is an ink impact frame (the name waits for the first plain frame)
var ink_uv := Vector2(0.5, 0.5)
var pose_tick := -1
var cut_tick := -1
var omni_n := 0
var plant_cache: Dictionary = {}       # cold-open hound: pose name -> solved leg angles and lift
var pl_dist := 0.0
var last_pl_pos := Vector3.ZERO
var fall_t := -1.0
var cover_t := -1.0
var door_t := -1.0
var lever_t := -1.0
var form_t := -1.0
var last_src := ""
var last_power := ""
var assembly: Array = []

# ------------------------------------------------------------------------------------------------ setup
func _ready() -> void:
	var jump := ""
	for s in OS.get_cmdline_user_args():
		if s == "--auto": auto = true
		elif s == "--quit": quit_at_end = true
		elif s == "--perf": perf = true
		elif s == "--nodepth": nodepth = true
		elif s == "--check":
			check = true; fixed_step = true
		elif s.begins_with("--jump="): jump = s.substr(7)
		elif s.begins_with("--stills="):
			stills_dir = s.substr(9); fixed_step = true
		elif s.begins_with("--post-debug="): post_debug = int(s.substr(13))
		elif s == "--no-post": post_debug = -1
		elif s == "--no-sky": no_sky = true
		elif s == "--key-noshadow": key_noshadow = true
		elif s == "--no-glow": no_glow = true
		elif s.begins_with("--compat-decode="): compat_decode = int(s.substr(16))
		elif s.begins_with("--compat-lum="): compat_lum_over = float(s.substr(13))
		elif s == "--fast": fast = true
		elif s.begins_with("--perf-log="): perf_log = s.substr(11)
		elif s.begins_with("--light="): light_only = s.substr(8)
		elif s.begins_with("--calib="): RenderingServer.global_shader_parameter_set("calib", int(s.substr(8)))
		elif s.begins_with("--shade-debug="): RenderingServer.global_shader_parameter_set("shade_debug", int(s.substr(14)))
		elif s.begins_with("--at="):
			for x in s.substr(5).split(","):
				still_frames.append(x)
	if OS.has_feature("web"):
		# the browser build takes its switches from the page address: ?auto=1&perf=1
		var q = JavaScriptBridge.eval("window.location.search", true)
		var qs := str(q) if q != null else ""
		if qs.contains("auto=1"):
			auto = true
			web_report = true
		if qs.contains("perf=1"):
			perf = true
		var si := qs.find("stills=")
		if si >= 0:
			for x in qs.substr(si + 7).split("&")[0].split(","):
				if x.is_valid_int():
					web_stills.append(int(x))
			fixed_step = true
	if OS.has_feature("movie") or Engine.get_write_movie_path() != "":
		fixed_step = true
	boot_mark("engine")
	Controls.setup()
	noise.seed = 7
	noise.frequency = 0.9
	RenderingServer.global_shader_parameter_set("key_dir", KEY_DIR.normalized())
	RenderingServer.global_shader_parameter_set("ink_amount", 0.0)
	data = JunoData.load_all()
	boot_mark("data")
	if jump != "":
		sim = Pilot.jump_to(jump, data)
		if sim == null:
			push_error("jump to %s failed" % jump)
			sim = SliceSim.new(data)
	else:
		sim = SliceSim.new(data)
	if auto:
		pilot = Pilot.new(true, false)
	# still frames: absolute sim frames, or +N after the start (after a --jump)
	var sf: Array = []
	for x in still_frames:
		sf.append(sim.frame + int(str(x).substr(1)) if str(x).begins_with("+") else int(x))
	still_frames = sf
	if jump != "":
		print("[jump] %s reached at sim frame %d" % [jump, sim.frame])
	boot_mark("sim")
	_build()
	boot_mark("build")
	if nodepth:
		_depth_fallback()
	print("[slice] adapter: %s | %s | renderer %s" % [RenderingServer.get_video_adapter_name(), RenderingServer.get_video_adapter_vendor(),
		ProjectSettings.get_setting("rendering/renderer/rendering_method")])
	if not auto and stills_dir == "":
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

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
	var al := env.ambient_light_color.srgb_to_linear()
	RenderingServer.global_shader_parameter_set("amb_col", Vector3(al.r, al.g, al.b))
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.05
	env.tonemap_white = 6.0
	env.glow_enabled = not no_glow
	env.glow_intensity = 0.7
	env.glow_hdr_threshold = 1.15
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	env.set_glow_level(0, 0.0); env.set_glow_level(1, 0.6); env.set_glow_level(2, 0.8); env.set_glow_level(3, 0.6); env.set_glow_level(4, 0.3)
	if no_sky:
		env.background_mode = Environment.BG_COLOR
		env.background_color = Color(0.2, 0.0, 0.2)
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	key = DirectionalLight3D.new()
	key.light_color = Color(0.8, 0.92, 0.9)
	key.light_energy = key_energy
	# the browser renderer (Compatibility) shades nearly every surface as if in the key light's shadow (its shadow
	# lookup came back near zero everywhere, the light bands went dark and only the facet edges showed): there the
	# key light casts no shadow, so the bands come back
	key.shadow_enabled = not key_noshadow and RenderingServer.get_current_rendering_method() != "gl_compatibility"
	key.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	key.directional_shadow_max_distance = 40.0
	key.shadow_blur = 1.5
	add_child(key)
	key.look_at_from_position(KEY_DIR.normalized() * 20.0, Vector3.ZERO, Vector3.UP)
	if light_only != "":
		key.visible = light_only == "key"
		if light_only != "amb":
			env.ambient_light_energy = 0.0
			RenderingServer.global_shader_parameter_set("amb_col", Vector3.ZERO)
	_omni(Vector3(-7.0, 3.5, -5.0), Color(1.0, 0.12, 0.15), 2.2, 14.0)
	_omni(Vector3(9.0, 2.8, 3.5), Color(0.2, 1.0, 0.75), 1.2, 12.0)
	_omni(Vector3(-8.5, 4.5, 3.5), Color(0.75, 1.0, 0.9), 0.8, 10.0)
	_omni(Vector3(20.0, 4.0, -3.0), Color(1.0, 0.12, 0.15), 2.0, 16.0)
	_omni(Vector3(24.0, 3.0, 3.5), Color(0.2, 1.0, 0.75), 1.1, 12.0)
	world = SliceWorld.new()
	add_child(world)
	boot_mark("set")
	juno = Characters.juno(HERO_RIM)
	brawn = Characters.brawnstone(HERO_RIM)
	cut_hound = Characters.hound(FOE_RIM)
	for r in [juno, brawn, cut_hound]:
		add_child(r)
	cut_hound.visible = false
	for k in 4:
		var hr := Characters.hound(FOE_RIM)
		hr.visible = false
		add_child(hr)
		rig_pool.append(hr)
	alpha_rig = Characters.alpha(FOE_RIM)
	alpha_rig.visible = false
	add_child(alpha_rig)
	boot_mark("rigs")
	_build_assembly()
	for pr in [[brawn, B_IDLE], [juno, J_IDLE], [alpha_rig, A_IDLE]]:
		(pr[0] as Rig).apply_pose(pr[1])
		(pr[0] as Rig).lift = (pr[0] as Rig).lowest()
	var f := Facets.new(77)
	Characters.strata(f, Vector3(0.8, 0.7, 0.8), Vector3.ZERO, Vector3.ZERO, 2, [0])
	held_block = MeshInstance3D.new()
	held_block.mesh = f.commit()
	held_block.material_override = brawn.mat
	held_block.visible = false
	add_child(held_block)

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
	post_mat.set_shader_parameter("debug_view", maxi(post_debug, 0))
	q.visible = post_debug >= 0
	if RenderingServer.get_current_rendering_method() == "gl_compatibility":
		post_mat.set_shader_parameter("compat_lum", compat_lum_over if compat_lum_over > 0.0 else 1.0)
		post_mat.set_shader_parameter("compat_exposure", env.tonemap_exposure)
		post_mat.set_shader_parameter("compat_decode", compat_decode)
		# the surfaces haze themselves there (look/shaders/paint_common.gdshaderinc), so the post pass does not; the
		# depth is still read for the silhouette ink and the depth of field
		post_mat.set_shader_parameter("post_haze", false)
	q.material_override = post_mat
	q.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))
	q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	q.position = Vector3(0, 0, -1)
	cam.add_child(q)
	fx = Fx.new()
	fx.cam = cam
	add_child(fx)

	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = QuadMesh.new()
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
	var cl2 := CanvasLayer.new()
	cl2.layer = 11
	add_child(cl2)
	hud = Hud.new()
	if check and (DisplayServer.get_name() == "headless" or get_viewport().get_visible_rect().size.x < 640.0):
		hud.virtual_size = Vector2(1920, 1080)
	hud.sim = sim
	hud.ctl = ctl
	cl2.add_child(hud)
	_build_audio()
	_compat_materials()

## the browser build's own shading, per material: [key gain, ambient gain, lamp gain, facet-edge gain], fitted against
## the desktop renderer over many frame pairs (look/shaders/paint_common.gdshaderinc); and each material's flat tag
## colour for the calibration's masks (--shade-debug=8)
const COMPAT_GAIN := {
	"deck": [5.453, 8.204, 17.83, 0.3], "set": [2.96, 10.279, 6.116, 0.3], "far": [6.792, 21.964, 73.688, 0.3], "sea": [66.578, 11.953, 24.634, 0.3],
	"juno": [0.849, 20.369, 23.195, 0.15], "brawn": [1.108, 15.021, 12.574, 0.15], "hound": [11.106, 2.33, 8.413, 0.15], "alpha": [12.412, 2.604, 9.403, 0.15],
	"fx": [1.329, 0.947, 4.301, 0.3],
}
const MAT_TAG := {
	"deck": Color(1, 0, 0), "set": Color(0, 1, 0), "far": Color(0, 0, 1), "sea": Color(1, 1, 0), "juno": Color(1, 0, 1),
	"brawn": Color(0, 1, 1), "hound": Color(1, 1, 1), "alpha": Color(0.25, 0, 0), "fx": Color(0, 0.25, 0),
}
func _compat_materials() -> void:
	var by := {"deck": [world.deck_mat], "set": [world.set_mat, world.door_mat], "far": [world.far_mat], "sea": [world.sea_mat],
		"juno": [juno.mat], "brawn": [brawn.mat], "hound": [cut_hound.mat], "alpha": [alpha_rig.mat],
		"fx": [fx.stone_mat, fx.lac_mat, fx.plank_mat]}
	for r in rig_pool:
		by["hound"].append((r as Rig).mat)
	compat = RenderingServer.get_current_rendering_method() == "gl_compatibility"
	var mins := PackedVector4Array()
	var maxs := PackedVector4Array()
	for b in SHADOW_BOXES:
		mins.append(Vector4(b[0].x, b[0].y, b[0].z, 0.0)); maxs.append(Vector4(b[1].x, b[1].y, b[1].z, 0.0))
	for k in by:
		var g: Array = COMPAT_GAIN[k]
		var tg: Color = MAT_TAG[k]
		for m in by[k]:
			var sm := m as ShaderMaterial
			sm.set_shader_parameter("compat_gain", Vector3(g[0], g[1], g[2]))
			sm.set_shader_parameter("compat_edge", g[3])
			sm.set_shader_parameter("mat_tag", Vector3(tg.r, tg.g, tg.b))
			if compat:
				sm.set_shader_parameter("sh_min", mins)
				sm.set_shader_parameter("sh_max", maxs)
				sm.set_shader_parameter("sh_n", SHADOW_BOXES.size())
			compat_mats.append(sm)

## the browser build's cast shadows (paint_common.gdshaderinc compat_shadow): the set's big blocks (the last one is the
## cargo door, dropped from the list once it is broken) and, every frame, the characters as capsules
const SHADOW_BOXES := [
	[Vector3(-8.2, 0.0, -4.35), Vector3(-2.2, 5.2, -1.95)], [Vector3(-4.0, 0.0, -4.4), Vector3(2.0, 2.57, -2.0)],
	[Vector3(10.1, 0.0, 2.85), Vector3(11.4, 1.6, 4.35)], [Vector3(11.8, 0.0, -4.6), Vector3(12.1, 4.0, -1.3)],
	[Vector3(11.8, 0.0, 1.3), Vector3(12.1, 4.0, 4.6)], [Vector3(11.8, 3.4, -1.3), Vector3(12.1, 4.0, 1.3)],
	[Vector3(-11.0, 0.0, 4.53), Vector3(28.0, 1.15, 4.71)], [Vector3(-11.0, 0.0, -4.71), Vector3(28.0, 1.15, -4.53)],
	[Vector3(-15.4, 0.0, -4.8), Vector3(-11.0, 7.0, 4.8)], [Vector3(24.28, 0.0, -3.62), Vector3(24.72, 9.0, -3.18)],
	[Vector3(11.8, 0.0, -1.3), Vector3(12.1, 3.4, 1.3)],
]
func _compat_shadows() -> void:
	if not compat:
		return
	if sim.door_broken != door_gone:
		door_gone = sim.door_broken
		for m in compat_mats:
			(m as ShaderMaterial).set_shader_parameter("sh_n", SHADOW_BOXES.size() - (1 if door_gone else 0))
	var caps := PackedVector4Array()
	var caph := PackedVector4Array()
	var rigs: Array = [juno, brawn, cut_hound, alpha_rig]
	for id in foe_rigs:
		if not rigs.has(foe_rigs[id]):
			rigs.append(foe_rigs[id])
	for r in rigs:
		var rg: Rig = r
		if not rg.visible or caps.size() >= 6:
			continue
		var bb := _rig_box(rg)
		var c := bb.get_center()
		caps.append(Vector4(c.x, maxf(bb.position.y, 0.0), c.z, maxf(0.18, 0.36 * maxf(bb.size.x, bb.size.z))))
		caph.append(Vector4(bb.size.y, 0.85, 0.0, 0.0))
	var n := caps.size()
	while caps.size() < 6:
		caps.append(Vector4(0, -100, 0, 0.1)); caph.append(Vector4.ZERO)
	for m in [world.deck_mat, world.set_mat, world.door_mat, fx.plank_mat]:
		(m as ShaderMaterial).set_shader_parameter("sh_cap", caps)
		(m as ShaderMaterial).set_shader_parameter("sh_caph", caph)
		(m as ShaderMaterial).set_shader_parameter("sh_cn", n)

func _omni(p: Vector3, c: Color, e: float, r: float) -> void:
	var o := OmniLight3D.new()
	o.position = p
	o.light_color = c
	o.light_energy = e
	o.omni_range = r
	o.omni_attenuation = 1.2
	add_child(o)
	omnis.append(o)
	# the same lamp for the browser build's own shading (look/shaders/paint_common.gdshaderinc)
	var lc := c.srgb_to_linear()
	if light_only != "" and light_only != "lamps":
		o.visible = false
		lc = Color(0, 0, 0)
	RenderingServer.global_shader_parameter_set("omni_p%d" % omni_n, Vector4(p.x, p.y, p.z, r))
	RenderingServer.global_shader_parameter_set("omni_c%d" % omni_n, Vector3(lc.r, lc.g, lc.b) * e)
	omni_n += 1

func _depth_fallback() -> void:
	post_mat.set_shader_parameter("depth_ok", false)
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	env.fog_light_color = Color(0.05, 0.11, 0.1)
	env.fog_density = 0.02
	cam_attr = CameraAttributesPractical.new()
	cam_attr.dof_blur_far_enabled = true
	cam_attr.dof_blur_far_transition = 6.0
	cam_attr.dof_blur_amount = 0.07
	cam.attributes = cam_attr

func _build_assembly() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 21
	for mi in brawn.parts:
		var rest: Transform3D = brawn.part_rest[mi]
		var dir := Vector3(rng.randf_range(-1, 1), rng.randf_range(-0.2, 1), rng.randf_range(-1, 1)).normalized()
		var from := Transform3D(Basis.from_euler(Vector3(rng.randf_range(-2, 2), rng.randf_range(-2, 2), rng.randf_range(-2, 2))), rest.origin + dir * rng.randf_range(1.2, 2.4))
		var n := String((mi as Node).get_parent().name)
		var order := 0.5
		if n.begins_with("an") or n.begins_with("kn"): order = 0.0
		elif n.begins_with("hip"): order = 0.15
		elif n == "spine": order = 0.3
		elif n == "chest": order = 0.45
		elif n.begins_with("sh") or n.begins_with("el"): order = 0.55
		elif n.begins_with("wr"): order = 0.65
		elif n == "head" or n == "neck": order = 0.75
		assembly.append({"mi": mi, "rest": rest, "from": from, "delay": order * 0.6 + rng.randf() * 0.06})

# ------------------------------------------------------------------------------------------------ frame
func _unhandled_input(e: InputEvent) -> void:
	ctl.note_event(e)
	if hud.menu_kind != "":
		var id := hud.menu_input(e)
		if id != "":
			_menu_action(id)
		return
	if e.is_action_pressed("pause") and sim.cut == "":
		paused = true
		hud.open_menu("pause")
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	elif e is InputEventMouseButton and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED and not auto:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _menu_action(id: String) -> void:
	if id == "resume":
		paused = false
		hud.close_menu()
		if not auto:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif id == "restart":
		_reset(SliceSim.new(data))
	elif id == "quit":
		get_tree().quit()
	elif id.begins_with("jump:"):
		var s := Pilot.jump_to(id.substr(5), data)
		if s != null:
			_reset(s)

func _reset(s: SliceSim) -> void:
	sim = s
	hud.sim = s
	for id in foe_rigs:
		_release_rig(foe_rigs[id])
	foe_rigs.clear()
	foe_dist.clear()
	paused = false
	hud.close_menu()
	hud.end_card = false
	end_t = -1.0
	pose_tick = -1
	if pilot:
		pilot = Pilot.new(true, false)
	if not auto:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _process(delta: float) -> void:
	if web_hold >= 0:
		# a still for the side-by-side: the same picture stays up until the page says it has it
		var rs = JavaScriptBridge.eval("window.__juno.resume || 0", true)
		if int(rs) != web_hold:
			return
		web_hold = -1
	if fast and stills_dir != "":
		# only the frames just before a still are drawn (the camera and the effects still run every frame)
		var near := false
		for f in still_frames:
			if int(f) - sim.frame >= 0 and int(f) - sim.frame <= 3:
				near = true
		RenderingServer.render_loop_enabled = near or frames_drawn < 4
	if perf:
		perf_dt.append(delta)
		var now_us := Time.get_ticks_usec()
		perf_wall.append(float(now_us - perf_last_us) / 1e6 if perf_last_us > 0 else delta)
		perf_last_us = now_us
		perf_info.append([sim.frame, sim.beat_name(), sim.cut])
		if perf_log != "":
			if perf_rows.is_empty():
				RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)
				perf_rows.append("i,dt_ms,wall_ms,sim_frame,beat,cut,script_prev_us,render_cpu_ms,render_gpu_ms,draw_calls,objects,pipeline_compiles,static_mem_mb,video_mem_mb")
			# new pipeline (shader variant) compilations since the last frame: a compile is the usual first-use hitch
			var pc := 0.0
			for mon in [Performance.PIPELINE_COMPILATIONS_CANVAS, Performance.PIPELINE_COMPILATIONS_MESH, Performance.PIPELINE_COMPILATIONS_SURFACE,
					Performance.PIPELINE_COMPILATIONS_DRAW, Performance.PIPELINE_COMPILATIONS_SPECIALIZATION]:
				pc += Performance.get_monitor(mon)
			var vr := get_viewport().get_viewport_rid()
			perf_rows.append("%d,%.3f,%.3f,%d,%s,%s,%d,%.3f,%.3f,%d,%d,%d,%.1f,%.1f" % [perf_rows.size() - 1, delta * 1000.0, float(perf_wall[perf_wall.size() - 1]) * 1000.0, sim.frame, sim.beat_name(), sim.cut,
				perf_t_us, RenderingServer.viewport_get_measured_render_time_cpu(vr), RenderingServer.viewport_get_measured_render_time_gpu(vr),
				Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME),
				int(pc - perf_pipe), Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0, Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0])
			perf_pipe = pc
	var t_in := Time.get_ticks_usec()
	_prewarm()
	frames_drawn += 1
	if frames_drawn == 3:
		boot_mark("frame3")
	if frames_drawn == 3 and OS.has_feature("web"):
		JavaScriptBridge.eval("window.__juno = window.__juno || {}; window.__juno.ready = true; window.__juno.t_ready = performance.now(); window.__juno.boot = '%s';" % JSON.stringify(boot_t).replace("'", ""), true)
	ctl.poll_presses()
	if hud.menu_kind == "" and Input.is_action_just_pressed("pause") and sim.cut != "":
		ctl.pressed["skip"] = true
	var steps := 0
	if not paused:
		if fixed_step:
			steps = 1
		else:
			acc = minf(acc + delta, 0.25)
			while acc >= SliceSim.DT:
				acc -= SliceSim.DT
				steps += 1
	var dt_vis := delta if not fixed_step else SliceSim.DT
	for k in steps:
		var inp: Dictionary
		if pilot:
			inp = pilot.next(sim)
		else:
			inp = ctl.frame(cam_yaw + cam_manual.x)
		sim.step(inp)
		for e in sim.events:
			_on_event(e)
		if sim.cut != "":
			_cut_step()
	t += dt_vis
	var frozen := sim.hitstop > 0 or paused
	_pose()
	_compat_shadows()
	_camera(dt_vis)
	fx.hidden = ink_left > 0
	fx.update(0.0 if frozen else dt_vis, sim, brawn)
	world.update(sim, cover_t, door_t, lever_t)
	for v in ["cover_t", "door_t", "lever_t", "fall_t", "form_t"]:
		var x: float = get(v)
		if x >= 0.0 and not frozen:
			set(v, x + dt_vis)
	_thread()
	_light(dt_vis)
	_title_flush()
	title.step(dt_vis)
	hud.update(dt_vis)
	if check:
		_check_frame()
	if stills_dir != "" and still_frames.has(sim.frame):
		_save_still()
	if web_stills.has(sim.frame) and web_hold < 0:
		web_hold = sim.frame
		JavaScriptBridge.eval("window.__juno.still = %d;" % sim.frame, true)
		if sim.frame >= int(web_stills.max()):
			JavaScriptBridge.eval("window.__juno.stills_done = true;", true)
	if end_t >= 0.0:
		end_t += dt_vis
		if end_t > 2.2 and not hud.end_card:
			hud.end_card = true
			title.show_title("JUNO", Color("#a8ff3e"), Vector2(0.5, 0.3), 1.05, false)
		if end_t > 8.0 and (quit_at_end or stills_dir != "" or check or web_report) and not finished:
			_finish()
	elif stills_dir != "" and not still_frames.is_empty() and sim.frame > int(still_frames.max()):
		_finish()
	perf_t_us = Time.get_ticks_usec() - t_in

func _finish() -> void:
	finished = true
	if perf:
		var sm: Array = perf_dt.slice(60)
		sm.sort()
		if not sm.is_empty():
			print("[perf] engine delta (smoothed): median=%.2fms 1%%low=%.2fms worst=%.2fms" % [float(sm[sm.size() / 2]) * 1000.0, float(sm[int(sm.size() * 0.99)]) * 1000.0, float(sm[sm.size() - 1]) * 1000.0])
		# the headline numbers are wall-clock frame intervals
		var a: Array = perf_wall.slice(60)
		a.sort()
		if not a.is_empty():
			var med: float = a[a.size() / 2]
			var p99: float = a[int(a.size() * 0.99)]
			print("[perf] frames=%d median=%.2fms (%.0f fps) 1%%low=%.2fms (%.0f fps) worst=%.2fms" % [a.size(), med * 1000.0, 1.0 / med, p99 * 1000.0, 1.0 / p99, (a[a.size() - 1] as float) * 1000.0])
			# every hitch (a frame over 25 ms) with where it happened, so a spike can be traced to its cause
			var n_h := 0
			for i in range(60, perf_wall.size()):
				var dtf: float = perf_wall[i]
				if dtf > 0.025:
					n_h += 1
					if n_h <= 40:
						print("[hitch] %.1fms render_frame=%d sim_frame=%d beat=%s cut=%s" % [dtf * 1000.0, i, perf_info[i][0], perf_info[i][1], perf_info[i][2]])
			print("[perf] hitches over 25 ms: %d" % n_h)
			var hl: Array = []
			for i in range(60, perf_wall.size()):
				if float(perf_wall[i]) > 0.025 and hl.size() < 60:
					hl.append("%.0f@%d/%s/%s" % [float(perf_wall[i]) * 1000.0, perf_info[i][0], perf_info[i][1], perf_info[i][2]])
			if OS.has_feature("web"):
				JavaScriptBridge.eval("window.__juno.hitches = '%s';" % " ".join(hl), true)
			if OS.has_feature("web"):
				JavaScriptBridge.eval("window.__juno.perf = '%s';" % ("frames=%d median=%.2fms 1%%low=%.2fms worst=%.2fms hitches=%d" % [a.size(), med * 1000.0, p99 * 1000.0, (a[a.size() - 1] as float) * 1000.0, n_h]), true)
	if perf_log != "":
		var fh := FileAccess.open(perf_log, FileAccess.WRITE)
		if fh:
			fh.store_string("\n".join(perf_rows) + "\n")
			fh.close()
			print("[perf] per-frame log: %s (%d rows)" % [perf_log, perf_rows.size() - 1])
	if check:
		_check_summary()
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.__juno.done = true;", true)
		return
	get_tree().quit()

func _save_still() -> void:
	DirAccess.make_dir_recursive_absolute(stills_dir)
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	var p := stills_dir.path_join("slice_%05d.png" % sim.frame)
	img.save_png(p)
	print("[stills] ", p)

# ------------------------------------------------------------------------------------------------ events
func _on_event(e: Dictionary) -> void:
	fx.on_event(e, sim)
	var ty: String = e["type"]
	var p: Vector3 = e.get("pos", Vector3.ZERO)
	match ty:
		"hit":
			last_src = e.get("src", "")
			if last_src in ["b_S", "b_P2", "b_P4", "K", "b_H", "b_H2", "b_L3", "b_LLH", "b_P3"]:
				last_power = last_src
			shake = maxf(shake, 0.12 if e.get("heavy", false) else 0.05)
			_sfx("impact", -3.0 if e.get("heavy", false) else -10.0)
		"coat_crack": _sfx("crack", -4.0)
		"ko":
			_sfx("crack", -2.0)
			shake = maxf(shake, 0.2)
			if sim.beat_name() == "brawn_fight" and sim.live_foes().size() <= 1:
				_ink(p, 4)
				_title(last_power if last_power != "" else last_src, 1.0)
		"fault":
			shake = maxf(shake, 0.25)
			_sfx("slam", -2.0)
		"wall": _sfx("drum", -4.0)
		"hurl": _sfx("whoosh", -4.0)
		"shatter":
			_sfx("impact", -2.0)
			shake = maxf(shake, 0.12)
		"fortress_up": _sfx("drum", -8.0)
		"fortress_burst":
			_sfx("slam", -5.0)
			shake = maxf(shake, 0.15)
		"block": _sfx("impact", -6.0)
		"set_in_stone":
			_sfx("drum", -2.0); _sfx("crack", -5.0)
			_title("K", 0.5)
			shake = maxf(shake, 0.18)
		"door_break":
			door_t = 0.0
			_sfx("slam", 0.0); _sfx("crack", -2.0)
			shake = maxf(shake, 0.35)
			_ink(p, 2)
			_title("b_P4", 0.8)
		"door_clang": _sfx("impact", -7.0)
		"thread": _sfx("hum", -9.0)
		"perfect_dodge": _sfx("swish", -6.0)
		"dodge": _sfx("swish", -12.0)
		"windup": _sfx("snarl", -14.0)
		"lunge": _sfx("snarl", -9.0)
		"hatch_fall":
			fall_t = 0.0
			_sfx("crack", -1.0); _sfx("impact", -4.0)
			shake = maxf(shake, 0.3)
		"lever": lever_t = 0.0
		"cover":
			cover_t = 0.0
			_sfx("slam", -6.0)
		"form":
			form_t = 0.0
			if not e.get("first", false):
				_sfx("form", -6.0)
		"move":
			var mn: String = e["move"]
			if mn in ["b_S", "b_P2", "b_P3", "b_P4"]:
				_title(mn, 0.42)
			if mn == "b_P4":
				_sfx("whoosh", -3.0)
		"hurt":
			shake = maxf(shake, 0.1)
			_sfx("impact", -8.0)
		"phase_end":
			_sfx("slam", 0.0); _sfx("drum", 0.0)
		"cut":
			_on_cut(e["id"])
		"beat":
			print("[beat] %s frame=%d t=%.3f" % [e["beat"], sim.frame, t])
		"slice_end":
			end_t = 0.0
		"sweep": _sfx("whoosh", -5.0)

const TITLE_NAMES := {"K": "SET IN STONE", "b_S": "FAULT SLAM", "b_P2": "MASONRY HURL", "b_P3": "FORTRESS", "b_P4": "GATE CHARGE",
		"b_H": "HAYMAKER", "b_H2": "FRESH-BRICK HAYMAKER", "b_L3": "OVERHEAD CLAP", "b_LLH": "GROUND SCOOP", "b_P2_burst": "MASONRY HURL"}

func _title_spec(src: String, scale_k: float) -> Array:
	var text: String = TITLE_NAMES.get(src, "")
	if text == "":
		var r := sim.move_row(src)
		text = r.move_name.to_upper() if r else ""
	var at := Vector2(0.52, 0.42) if scale_k >= 0.8 else Vector2(0.74, 0.3)
	return [text, at]

func _title(src: String, scale_k: float) -> void:
	var sp := _title_spec(src, scale_k)
	var text: String = sp[0]
	var at: Vector2 = sp[1]
	if text == "":
		return
	# the ink impact frames come first and alone: the name is painted on after them (it used to wipe in during them,
	# so the boldest frames showed half a name)
	pending_title = [text, at, scale_k]
	_title_flush()

func _title_flush() -> void:
	if pending_title.is_empty() or ink_left > 0 or ink_drawn:
		return
	title.show_title(pending_title[0], Color("#a8ff3e"), pending_title[1], pending_title[2])
	pending_title = []

func _ink(world_p: Vector3, frames: int) -> void:
	ink_left = frames
	ink_uv = cam.unproject_position(world_p) / get_viewport().get_visible_rect().size

func _on_cut(id: String) -> void:
	match id:
		"cold_open": pass
		"first_transform": _sfx("hum", -6.0)
		"alpha_intro": _sfx("thunder", -3.0)
		"alpha_down":
			_ink(_foe_pos("alpha") + Vector3(0, 1.2, 0), 4)
			_title(last_power if last_power != "" else "b_S", 1.0)

func _foe_pos(kind: String) -> Vector3:
	for f in sim.foes:
		if f["kind"] == kind:
			return f["pos"]
	return Vector3(22, 0, 0)

# ------------------------------------------------------------------------------------------------ light, ink, thread
func _light(dt: float) -> void:
	# lightning: a few strikes through the slice, plus the transformation and the cold open's
	var fl := 0.0
	var ct := float(sim.cut_f) / 60.0
	if sim.cut == "cold_open":
		for s in [0.9, 5.3]:
			var d: float = ct - s
			if d >= 0.0 and d < 0.45:
				fl = maxf(fl, exp(-d * 9.0) + 0.6 * exp(-absf(d - 0.16) * 30.0))
	elif sim.cut == "first_transform":
		var d := ct - 1.58
		if d >= 0.0 and d < 0.5:
			fl = 1.4 * exp(-d * 8.0)
	elif sim.cut == "alpha_intro":
		var d := ct - 1.6
		if d >= 0.0 and d < 0.45:
			fl = exp(-d * 9.0)
	var storm := fmod(t, 23.0) - 14.0
	if storm >= 0.0 and storm < 0.45:
		fl = maxf(fl, 0.8 * (exp(-storm * 9.0) + 0.6 * exp(-absf(storm - 0.16) * 30.0)))
	flash = fl
	key.light_energy = key_energy * (1.0 + fl * 1.6)
	var kl := key.light_color.srgb_to_linear()
	RenderingServer.global_shader_parameter_set("key_col", Vector3(kl.r, kl.g, kl.b) * key.light_energy * (1.0 if key.visible else 0.0))
	sky_mat.set_shader_parameter("flash", fl)
	post_mat.set_shader_parameter("flash", fl * 0.35)
	var fade := 0.0
	if sim.cut == "cold_open":
		fade = 1.0 - clampf(ct / 0.8, 0.0, 1.0)
	if end_t >= 0.0:
		fade = clampf((end_t - 0.4) / 1.6, 0.0, 1.0)
	post_mat.set_shader_parameter("fade", fade)
	# the ink impact frame: whole rendered frames, held through the hit-stop's first frames
	var ink_on := ink_left > 0
	ink_drawn = ink_on
	RenderingServer.global_shader_parameter_set("ink_amount", 1.0 if ink_on else 0.0)
	post_mat.set_shader_parameter("ink_mode", 1 if ink_left <= 2 else 0)
	post_mat.set_shader_parameter("ink_seed", float(ink_left) * 1.7)
	post_mat.set_shader_parameter("hit_uv", ink_uv)
	rain_mat.set_shader_parameter("hide", 1.0 if ink_on else 0.0)
	if ink_left > 0:
		ink_left -= 1
	shake = maxf(0.0, shake - dt * 0.9)

func _ribbon(pts: PackedVector3Array, width: float, col: Color) -> void:
	var cp := cam.global_position
	for i in pts.size() - 1:
		var a := pts[i]; var b := pts[i + 1]
		var side := (b - a).normalized().cross((cp - a).normalized()).normalized() * width
		var fa := float(i) / (pts.size() - 1); var fb := float(i + 1) / (pts.size() - 1)
		var ca := col; ca.a *= sin(fa * PI) * 0.7 + 0.3
		var cb := col; cb.a *= sin(fb * PI) * 0.7 + 0.3
		for v in [[ca, Vector2(fa, 0), a - side], [cb, Vector2(fb, 0), b - side], [cb, Vector2(fb, 1), b + side], [ca, Vector2(fa, 0), a - side], [cb, Vector2(fb, 1), b + side], [ca, Vector2(fa, 1), a + side]]:
			thread_mesh.surface_set_color(v[0]); thread_mesh.surface_set_uv(v[1]); thread_mesh.surface_add_vertex(v[2])

## the transformation's thread: wrist to hand while Juno pulls, then the spiral that builds BRAWNSTONE
func _thread() -> void:
	thread_mesh.clear_surfaces()
	if sim.cut != "first_transform":
		return
	var ct := float(sim.cut_f) / 60.0
	var strands: Array = []
	if ct > 0.55 and ct < 1.6:
		var bead: Vector3 = (juno.joints["el_l"] as Node3D).global_transform * Vector3(0.05, -0.15, 0.0)
		var hand: Vector3 = (juno.joints["wr_r"] as Node3D).global_transform * Vector3(0, -0.06, 0)
		var k := clampf((ct - 0.55) / 0.3, 0.0, 1.0)
		var bright := 0.5 + clampf((ct - 0.9) / 0.5, 0.0, 1.0) * 1.5
		for s in 3:
			var pts := PackedVector3Array()
			for i in 13:
				var u := float(i) / 12.0
				var p := bead.lerp(hand, u * k)
				var wob := sin(u * 9.0 + t * 14.0 + s * 2.1) * 0.025 * sin(u * PI) * float(s)
				pts.append(p + Vector3(0, wob - sin(u * PI) * 0.03, wob))
			strands.append([pts, 0.012 if s == 0 else 0.006, Color(0.3, 1.0, 0.6, bright)])
	if ct >= 1.3 and ct < 3.0:
		var c: Vector3 = sim.pl["pos"]
		var u0 := clampf((ct - 1.3) / 0.4, 0.0, 1.0)
		var grow := clampf((ct - 1.6) / 0.5, 0.0, 1.0)
		var fade := 1.0 - clampf((ct - 2.4) / 0.6, 0.0, 1.0)
		for s in 4:
			var pts := PackedVector3Array()
			for i in 40:
				var u := float(i) / 39.0
				var hgt := u * lerpf(1.9, 3.6, grow) * u0
				var rad := lerpf(0.45, 1.5, grow) * (1.0 - u * 0.35) + sin(u * 7.0 + t * 5.0) * 0.05
				var ang := u * 9.0 + t * (6.0 + s) + s * TAU / 4.0
				pts.append(c + Vector3(cos(ang) * rad, hgt, sin(ang) * rad))
			strands.append([pts, 0.02, Color(0.25, 1.0, 0.55, 1.6 * fade)])
	if strands.is_empty():
		return
	thread_mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for s in strands:
		_ribbon(s[0], s[1], s[2])
	thread_mesh.surface_end()

# ------------------------------------------------------------------------------------------------ posing (on twos)
const J_IDLE := {"spine": Vector3(4, 0, 0), "chest": Vector3(2, -6, 0), "head": Vector3(-4, 6, 0), "sh_l": Vector3(6, 0, 8), "el_l": Vector3(-12, 0, 0),
	"sh_r": Vector3(6, 0, -8), "el_r": Vector3(-14, 0, 0), "hip_l": Vector3(-4, 0, 4), "kn_l": Vector3(6, 0, 0), "an_l": Vector3(-2, 0, 0),
	"hip_r": Vector3(2, 0, -6), "kn_r": Vector3(4, 0, 0), "tail": Vector3(6, 0, 0)}
const B_IDLE := {"hips@": Vector3(0, -0.14, 0), "spine": Vector3(10, 0, 0), "chest": Vector3(10, 0, 0), "neck": Vector3(-6, 0, 0), "head": Vector3(-12, 0, 0),
	"sh_l": Vector3(-12, 0, 14), "el_l": Vector3(-28, 0, 0), "sh_r": Vector3(-12, 0, -14), "el_r": Vector3(-28, 0, 0),
	"hip_l": Vector3(-22, 0, 8), "kn_l": Vector3(34, 0, 0), "an_l": Vector3(-12, 0, 0), "hip_r": Vector3(-22, 0, -8), "kn_r": Vector3(34, 0, 0), "an_r": Vector3(-12, 0, 0)}
## [windup, strike] for each move, added onto the idle
const MOVE_POSES := {
	"h_L1": [{"hip_r": Vector3(25, 0, 0), "kn_r": Vector3(70, 0, 0), "chest": Vector3(0, 12, 0)}, {"hip_r": Vector3(-88, 0, 0), "kn_r": Vector3(-4, 0, 0), "spine": Vector3(-12, 0, 0), "sh_l": Vector3(-40, 0, 24), "sh_r": Vector3(24, 0, -20)}],
	"h_L2": [{"hip_l": Vector3(25, 0, 0), "kn_l": Vector3(70, 0, 0), "chest": Vector3(0, -14, 0)}, {"hip_l": Vector3(-84, 0, 6), "kn_l": Vector3(-4, 0, 0), "spine": Vector3(-10, 0, 0), "sh_r": Vector3(-40, 0, -24), "sh_l": Vector3(24, 0, 20)}],
	"h_L3": [{"chest": Vector3(0, -40, 0), "kn_r": Vector3(50, 0, 0), "hips@": Vector3(0, -0.06, 0)}, {"hip_r": Vector3(-95, 0, -30), "chest": Vector3(0, 45, 0), "sh_l": Vector3(-70, 0, 60), "sh_r": Vector3(-70, 0, -60), "spine": Vector3(-14, 0, 0)}],
	"h_H": [{"chest": Vector3(0, 28, 0), "spine": Vector3(6, 0, 0), "hips@": Vector3(0, -0.06, 0), "kn_l": Vector3(30, 0, 0)}, {"spine": Vector3(26, 0, 0), "chest": Vector3(10, -36, 0), "sh_l": Vector3(-24, 0, 44), "hip_l": Vector3(-44, 0, 0), "kn_l": Vector3(34, 0, 0), "hip_r": Vector3(24, 0, 0)}],
	"h_S": [{"sh_l": Vector3(-61, 0, 4), "el_l": Vector3(-88, 30, 0), "sh_r": Vector3(-66, 0, 33), "el_r": Vector3(-66, 0, 0), "head": Vector3(12, 14, 0)}, {"sh_l": Vector3(-66, 0, 0), "el_l": Vector3(-83, 20, 0), "sh_r": Vector3(-41, 0, -67), "el_r": Vector3(-1, 0, 0), "chest": Vector3(0, 21, 0), "head": Vector3(-6, -16, 0)}],
	"h_P2": [{"sh_l": Vector3(-80, 0, 0), "el_l": Vector3(-60, 0, 0)}, {"sh_l": Vector3(-85, 0, -10), "el_l": Vector3(-70, 0, 0), "chest": Vector3(0, 20, 0)}],
	"h_P3": [{"hips@": Vector3(0, -0.2, 0), "kn_l": Vector3(70, 0, 0), "kn_r": Vector3(70, 0, 0), "hip_l": Vector3(-50, 0, 0), "hip_r": Vector3(-50, 0, 0)}, {"hips@": Vector3(0, -0.32, 0), "kn_l": Vector3(95, 0, 0), "kn_r": Vector3(80, 0, 0), "hip_l": Vector3(-70, 0, 0), "hip_r": Vector3(-30, 0, -30), "sh_r": Vector3(-30, 0, -80), "chest": Vector3(0, -30, 0)}],
	"b_L1": [{"chest": Vector3(0, 26, 0), "sh_r": Vector3(-20, 0, -30), "el_r": Vector3(-90, 0, 0)}, {"chest": Vector3(0, -26, 0), "sh_r": Vector3(-92, 0, 10), "el_r": Vector3(-4, 0, 0), "spine": Vector3(8, 0, 0)}],
	"b_L2": [{"chest": Vector3(0, -26, 0), "sh_l": Vector3(-20, 0, 30), "el_l": Vector3(-90, 0, 0)}, {"chest": Vector3(0, 26, 0), "sh_l": Vector3(-92, 0, -10), "el_l": Vector3(-4, 0, 0), "spine": Vector3(8, 0, 0)}],
	"b_L3": [{"spine": Vector3(-22, 0, 0), "chest": Vector3(-24, 0, 0), "sh_l": Vector3(-158, 0, 12), "sh_r": Vector3(-158, 0, -12), "el_l": Vector3(3, 0, 0), "el_r": Vector3(3, 0, 0)}, {"spine": Vector3(24, 0, 0), "chest": Vector3(20, 0, 0), "sh_l": Vector3(-82, 0, 16), "sh_r": Vector3(-82, 0, -16), "el_l": Vector3(20, 0, 0), "el_r": Vector3(20, 0, 0), "hips@": Vector3(0, -0.2, 0)}],
	"b_H": [{"chest": Vector3(-2, -28, 0), "spine": Vector3(2, -10, 0), "sh_r": Vector3(-18, 0, -66), "el_r": Vector3(-42, 0, 0), "head": Vector3(-2, 10, 0)}, {"chest": Vector3(2, 34, 0), "spine": Vector3(2, 12, 0), "sh_r": Vector3(-76, 0, 8), "el_r": Vector3(46, 0, 0), "hip_r": Vector3(-8, 0, -2)}],
	"b_H2": [{"chest": Vector3(-2, -34, 0), "sh_r": Vector3(-18, 0, -76), "el_r": Vector3(-50, 0, 0)}, {"chest": Vector3(6, 40, 0), "spine": Vector3(8, 14, 0), "sh_r": Vector3(-84, 0, 10), "el_r": Vector3(46, 0, 0)}],
	"b_LLH": [{"spine": Vector3(30, 0, 0), "sh_l": Vector3(-30, 0, 10), "sh_r": Vector3(-30, 0, -10), "hips@": Vector3(0, -0.3, 0)}, {"spine": Vector3(-14, 0, 0), "sh_l": Vector3(-150, 0, 10), "sh_r": Vector3(-150, 0, -10), "el_l": Vector3(30, 0, 0), "el_r": Vector3(30, 0, 0)}],
	"b_S": [{"hips@": Vector3(0, 0.2, 0), "spine": Vector3(-22, 0, 0), "chest": Vector3(-24, 0, 0), "neck": Vector3(-6, 0, 0), "head": Vector3(6, 0, 0), "sh_l": Vector3(-158, 0, 12), "sh_r": Vector3(-158, 0, -12), "el_l": Vector3(3, 0, 0), "el_r": Vector3(3, 0, 0), "hip_l": Vector3(12, 0, 0), "kn_l": Vector3(-20, 0, 0), "hip_r": Vector3(12, 0, 0), "kn_r": Vector3(-20, 0, 0)},
		{"hips@": Vector3(0, -0.28, 0), "spine": Vector3(24, 0, 0), "chest": Vector3(20, 0, 0), "neck": Vector3(-4, 0, 0), "head": Vector3(-18, 0, 0), "sh_l": Vector3(-50, 0, -4), "sh_r": Vector3(-50, 0, 4), "el_l": Vector3(20, 0, 0), "el_r": Vector3(20, 0, 0), "hip_l": Vector3(-26, 0, 4), "kn_l": Vector3(38, 0, 0), "an_l": Vector3(-12, 0, 0), "hip_r": Vector3(-26, 0, -4), "kn_r": Vector3(38, 0, 0), "an_r": Vector3(-12, 0, 0)}],
	"b_P2": [{"spine": Vector3(30, 0, 0), "chest": Vector3(18, 0, 0), "sh_l": Vector3(-38, 0, 12), "sh_r": Vector3(-38, 0, -12), "el_l": Vector3(-20, 0, 0), "el_r": Vector3(-20, 0, 0), "hips@": Vector3(0, -0.3, 0), "hip_l": Vector3(-34, 0, 0), "hip_r": Vector3(-34, 0, 0), "kn_l": Vector3(40, 0, 0), "kn_r": Vector3(40, 0, 0)},
		{"spine": Vector3(-6, 0, 0), "chest": Vector3(-10, -22, 0), "sh_r": Vector3(-150, 0, -12), "sh_l": Vector3(-110, 0, 22), "el_r": Vector3(-10, 0, 0), "hip_l": Vector3(-30, 0, 0)}],
	"b_P3": [{"sh_l": Vector3(-60, 0, -30), "sh_r": Vector3(-60, 0, 30), "hips@": Vector3(0, -0.15, 0)}, {"sh_l": Vector3(-74, 0, -46), "sh_r": Vector3(-74, 0, 46), "el_l": Vector3(-46, 0, 0), "el_r": Vector3(-46, 0, 0), "hips@": Vector3(0, -0.3, 0), "hip_l": Vector3(-20, 0, 12), "hip_r": Vector3(-20, 0, -12), "kn_l": Vector3(32, 0, 0), "kn_r": Vector3(32, 0, 0), "chest": Vector3(6, 0, 0), "head": Vector3(-6, 0, 0)}],
	"b_P4": [{"spine": Vector3(14, 0, 0), "chest": Vector3(12, -30, 0), "sh_l": Vector3(-24, 0, 30), "sh_r": Vector3(14, 0, -10), "hips@": Vector3(0, -0.15, 0)}, {"spine": Vector3(26, 0, 0), "chest": Vector3(14, -38, 0), "sh_l": Vector3(-30, 0, 38), "el_l": Vector3(-60, 0, 0), "sh_r": Vector3(24, 0, -14), "head": Vector3(-14, 10, 0)}],
}
const H_CROUCH := {"body@": Vector3(0, -0.16, 0), "chest": Vector3(10, 0, 0), "neck": Vector3(18, 0, 0), "head": Vector3(-24, 0, 0), "jaw": Vector3(20, 0, 0),
	"fs_l": Vector3(-26, 0, 0), "fs_r": Vector3(-26, 0, 0), "fe_l": Vector3(50, 0, 0), "fe_r": Vector3(50, 0, 0), "fp_l": Vector3(-18, 0, 0), "fp_r": Vector3(-18, 0, 0),
	"bs_l": Vector3(-30, 0, 0), "bs_r": Vector3(-30, 0, 0), "be_l": Vector3(46, 0, 0), "be_r": Vector3(46, 0, 0), "bp_l": Vector3(-16, 0, 0), "bp_r": Vector3(-16, 0, 0),
	"tail1": Vector3(22, 0, 0), "tail2": Vector3(-10, 0, 0)}
const H_LEAP := {"body": Vector3(-14, 0, 0), "fs_l": Vector3(-72, 0, 0), "fs_r": Vector3(-66, 0, 0), "fe_l": Vector3(-24, 0, 0), "fe_r": Vector3(-18, 0, 0),
	"bs_l": Vector3(54, 0, 0), "bs_r": Vector3(48, 0, 0), "be_l": Vector3(12, 0, 0), "be_r": Vector3(16, 0, 0), "jaw": Vector3(36, 0, 0), "neck": Vector3(-8, 0, 0), "head": Vector3(-6, 0, 0), "tail1": Vector3(12, 0, 0)}
const H_FLAIL := {"fs_l": Vector3(-40, 0, 20), "fs_r": Vector3(30, 0, -10), "bs_l": Vector3(40, 0, 10), "bs_r": Vector3(-20, 0, 0), "jaw": Vector3(24, 0, 0), "neck": Vector3(-30, 0, 0)}
const H_LYING := {"body@": Vector3(0, -0.62, 0), "body": Vector3(0, 0, -80), "fs_l": Vector3(-30, 0, 0), "fs_r": Vector3(-10, 0, 0), "fe_l": Vector3(20, 0, 0), "bs_l": Vector3(20, 0, 0), "bs_r": Vector3(40, 0, 0),
	"neck": Vector3(-10, 0, 0), "head": Vector3(10, 0, 0), "jaw": Vector3(10, 0, 0), "tail1": Vector3(-10, 0, 0)}
const H_RECOIL := {"head": Vector3(-30, 0, 0), "neck": Vector3(-14, 0, 0), "body@": Vector3(0, -0.06, 0), "chest": Vector3(-12, 0, 0), "jaw": Vector3(26, 0, 0)}

static func phase_pose(m: String, mf: int, r: JunoTypes.RowMoves, base: Dictionary) -> Dictionary:
	var pp: Array = MOVE_POSES.get(m, [{}, {}])
	var w: Dictionary = pp[0]
	var s: Dictionary = pp[1]
	var a := r.startup_f
	var act := r.active_f if m != "b_P3" else 10000
	if mf < a:
		return Rig.add_pose(base, w, Rig.ease_k(float(mf) / maxf(1.0, a), "out"))
	if mf < a + act:
		return Rig.add_pose(base, s)
	var u := clampf(float(mf - a - act) / maxf(1.0, r.recovery_f), 0.0, 1.0)
	return Rig.add_pose(base, s, 1.0 - Rig.ease_k(u, "smooth"))

static func run_pose(ph: float, amp: float, big: bool) -> Dictionary:
	var s := sin(ph * TAU); var c := cos(ph * TAU)
	var leg := 34.0 if not big else 26.0
	var p := {
		"hip_l": Vector3(-s * leg * amp, 0, 0), "hip_r": Vector3(s * leg * amp, 0, 0),
		"kn_l": Vector3(maxf(0.0, c) * 55.0 * amp, 0, 0), "kn_r": Vector3(maxf(0.0, -c) * 55.0 * amp, 0, 0),
		"sh_l": Vector3(s * 28.0 * amp, 0, 0), "sh_r": Vector3(-s * 28.0 * amp, 0, 0),
		"el_l": Vector3(-30.0 * amp, 0, 0), "el_r": Vector3(-30.0 * amp, 0, 0),
		"spine": Vector3(8.0 * amp, 0, 0), "chest": Vector3(0, s * 8.0 * amp, 0),
		"hips@": Vector3(0, absf(s) * (0.05 if not big else 0.08) * amp, 0)}
	return p

func _pose() -> void:
	var tick := int(floor(t * 12.0 + 1e-4))
	var pl: Dictionary = sim.pl
	var ppos: Vector3 = pl["pos"]
	pl_dist += Vector2(ppos.x - last_pl_pos.x, ppos.z - last_pl_pos.z).length()
	last_pl_pos = ppos
	# the roots move every frame; the poses step on twos
	var form: String = pl["form"]
	var rig := brawn if form == "brawn" else juno
	var other := juno if form == "brawn" else brawn
	if sim.cut == "first_transform":
		_pose_transform()
		return
	rig.visible = true
	other.visible = false
	rig.position = ppos - Vector3(0, rig.lift, 0)
	rig.rotation = Vector3(0, float(pl["yaw"]), 0)
	if fall_t >= 0.0 and fall_t < 1.2 and form == "brawn":
		# into the hold and climbing back out
		var u := fall_t / 1.2
		rig.position.y = -2.4 * sin(minf(u * 2.2, 1.0) * PI * 0.5) * (1.0 - smoothstep(0.55, 1.0, u))
	for a in assembly:
		var mi: MeshInstance3D = a["mi"]
		mi.transform = a["rest"]
		mi.visible = true
	brawn.mat.set_shader_parameter("pulse", 0.0)
	_pose_foes(tick)
	_cut_hound()
	held_block.visible = false
	if form == "brawn" and pl["move"] == "b_P2" and int(pl["mf"]) > 8 and int(pl["mf"]) < (sim.move_row("b_P2").startup_f):
		var l: Vector3 = (brawn.joints["wr_l"] as Node3D).global_position
		var r: Vector3 = (brawn.joints["wr_r"] as Node3D).global_position
		held_block.visible = true
		held_block.global_position = (l + r) * 0.5 + Vector3(0, -0.3, 0)
	if tick == pose_tick:
		return
	pose_tick = tick
	var base: Dictionary = B_IDLE if form == "brawn" else J_IDLE
	var p: Dictionary = base.duplicate()
	var mv: String = pl["move"]
	var speed := (pl["vel"] as Vector3).length() if mv == "" else 0.0
	if mv != "":
		var r := sim.move_row(mv)
		if r:
			p = phase_pose(mv, int(pl["mf"]), r, base)
			if mv == "b_P4" and int(pl["mf"]) >= r.startup_f:
				p = Rig.add_pose(p, run_pose(pl_dist / 2.6, 1.0, true))
	elif int(pl["dodge_f"]) > 0:
		p = Rig.add_pose(base, {"spine": Vector3(30, 0, 0), "hips@": Vector3(0, -0.25 if form == "human" else -0.15, 0), "kn_l": Vector3(60, 0, 0), "kn_r": Vector3(60, 0, 0), "hip_l": Vector3(-50, 0, 0), "hip_r": Vector3(-30, 0, 0)})
	elif int(pl["stun"]) > 0:
		p = Rig.add_pose(base, {"chest": Vector3(-16, 0, 0), "head": Vector3(-22, 0, 0), "sh_l": Vector3(20, 0, 24), "sh_r": Vector3(20, 0, -24), "spine": Vector3(-8, 0, 0)})
	elif speed > 0.3:
		p = Rig.add_pose(base, run_pose(pl_dist / (2.4 if form == "brawn" else 1.5), clampf(speed / 5.0, 0.3, 1.0), form == "brawn"))
	if form == "human":
		p = Rig.add_pose(p, {"tail": Vector3(sin(t * 8.5) * 5.0 + speed * 6.0, 0, sin(t * 6.1) * 3.0)})
	else:
		p = Rig.add_pose(p, {"chest": Vector3(sin(t * 1.6) * 2.0, 0, 0)})
	rig.apply_pose(p)
	# feet on the deck: shift the root by the lowest foot of the new pose (no floating, no sinking)
	var was := rig.lift
	rig.lift = rig.lowest()
	rig.position.y += was - rig.lift

func _pose_foes(tick: int) -> void:
	var seen := {}
	for f in sim.foes:
		var id: int = f["id"]
		seen[id] = true
		var is_alpha: bool = f["kind"] == "alpha"
		if not foe_rigs.has(id):
			var r: Rig = null
			if is_alpha:
				r = alpha_rig
			else:
				for c in rig_pool:
					if not (c as Rig).has_meta("used"):
						r = c
						break
				if r == null:
					r = Characters.hound(FOE_RIM)
					add_child(r)
					rig_pool.append(r)
			r.set_meta("used", true)
			foe_rigs[id] = r
			foe_dist[id] = 0.0
		var rig: Rig = foe_rigs[id]
		var st: String = f["state"]
		rig.visible = st != "wait" and not (st == "dead" and int(f["sf"]) > 40)
		var pos: Vector3 = f["pos"]
		var before := rig.position
		rig.position = pos + Vector3(0, float(f["y"]), 0)
		rig.rotation = Vector3(0, float(f["yaw"]), 0)
		foe_dist[id] = float(foe_dist[id]) + Vector2(pos.x - before.x, pos.z - before.z).length()
		if is_alpha:
			_alpha_coat(rig, f)
		if tick != pose_tick:
			var sf: int = f["sf"]
			var p: Dictionary = _alpha_pose(f, sf) if is_alpha else _hound_pose(f, st, sf, float(foe_dist[id]))
			rig.apply_pose(p)
			# feet on the deck (a body lying down rests on its lowest part); airborne foes keep the sim's height
			if st in ["air", "dying", "buried"]:
				rig.lift = 0.0          # airborne, or sunk into the stone of Set in Stone
			else:
				rig.lift = rig.lowest(st in ["down", "dead"] or (is_alpha and sim.cut == "alpha_down"))
		if not (st in ["air", "dying", "buried"]):
			rig.position.y -= rig.lift
		if st == "dead":
			rig.position.y -= clampf((int(f["sf"]) - 10) / 30.0, 0.0, 1.0) * 0.5
	for id in foe_rigs.keys():
		if not seen.has(id):
			_release_rig(foe_rigs[id])
			foe_rigs.erase(id)

func _hound_pose(f: Dictionary, st: String, sf: int, dist: float) -> Dictionary:
	var p: Dictionary = {}
	match st:
		"prowl":
			p = _gait(dist, 0.8, false)
			p = Rig.add_pose(p, {"neck": Vector3(20, 0, 0), "head": Vector3(-10, 0, 0)})
		"windup":
			p = Rig.add_pose(H_CROUCH, {"jaw": Vector3(sin(sf * 0.8) * 8.0, 0, 0)})
		"lunge":
			p = H_LEAP.duplicate()
			if sf > 14:
				p = Rig.lerp_pose(H_LEAP, H_CROUCH, clampf((sf - 14) / 8.0, 0.0, 1.0))
		"recover":
			p = Rig.lerp_pose(H_CROUCH, {}, clampf(sf / 30.0, 0.0, 1.0))
		"stagger":
			p = H_RECOIL.duplicate()
		"buried":
			p = Rig.add_pose(H_CROUCH, {"body@": Vector3(0, -0.4, 0), "head": Vector3(-10, 0, 0), "jaw": Vector3(30, 0, 0)})
		"down", "dead":
			p = H_LYING.duplicate()
		"air", "dying":
			p = Rig.add_pose(H_FLAIL, {"body": Vector3(sf * 9.0, 0, sf * 5.0)})
	return p

# ---- the Gloss Alpha's own poses (its joints match the hound's names, but not its build or its moves)
const A_IDLE := {"body": Vector3(6, 0, 0), "neck": Vector3(12, 0, 0), "head": Vector3(-10, 0, 0), "fs_l": Vector3(-4, 0, 8), "fs_r": Vector3(-4, 0, -8),
	"fe_l": Vector3(6, 0, 0), "fe_r": Vector3(6, 0, 0), "bs_l": Vector3(-6, 0, 4), "bs_r": Vector3(-6, 0, -4), "tail1": Vector3(14, 0, 0), "tail2": Vector3(-8, 0, 0)}
const A_REAR := {"body@": Vector3(0, 0.22, -0.3), "body": Vector3(-36, 0, 0), "bs_l": Vector3(30, 0, 6), "bs_r": Vector3(30, 0, -6), "be_l": Vector3(14, 0, 0), "be_r": Vector3(14, 0, 0),
	"fs_l": Vector3(-56, 0, 16), "fs_r": Vector3(-64, 0, -16), "fe_l": Vector3(44, 0, 0), "fe_r": Vector3(36, 0, 0), "neck": Vector3(-6, 0, 0), "head": Vector3(24, 0, 0),
	"jaw": Vector3(26, 0, 0), "tail1": Vector3(-24, 0, 0), "tail2": Vector3(-10, 0, 0)}
const A_SLAM := {"body@": Vector3(0, -0.3, 0.3), "body": Vector3(14, 0, 0), "fs_l": Vector3(-30, 0, 22), "fs_r": Vector3(-30, 0, -22), "fe_l": Vector3(8, 0, 0), "fe_r": Vector3(8, 0, 0),
	"neck": Vector3(22, 0, 0), "head": Vector3(-14, 0, 0), "jaw": Vector3(40, 0, 0), "bs_l": Vector3(-16, 0, 0), "bs_r": Vector3(-16, 0, 0), "be_l": Vector3(12, 0, 0), "be_r": Vector3(12, 0, 0), "tail1": Vector3(30, 0, 0)}
const A_CROUCH := {"body@": Vector3(0, -0.26, 0), "body": Vector3(8, 0, 0), "chest": Vector3(6, 0, 0), "neck": Vector3(20, 0, 0), "head": Vector3(-20, 0, 0), "jaw": Vector3(16, 0, 0),
	"fs_l": Vector3(-24, 0, 10), "fs_r": Vector3(-24, 0, -10), "fe_l": Vector3(48, 0, 0), "fe_r": Vector3(48, 0, 0), "fp_l": Vector3(-18, 0, 0), "fp_r": Vector3(-18, 0, 0),
	"bs_l": Vector3(-30, 0, 0), "bs_r": Vector3(-30, 0, 0), "be_l": Vector3(46, 0, 0), "be_r": Vector3(46, 0, 0), "bp_l": Vector3(-14, 0, 0), "bp_r": Vector3(-14, 0, 0), "tail1": Vector3(22, 0, 0)}
const A_LEAP := {"body": Vector3(-12, 0, 0), "fs_l": Vector3(-64, 0, 6), "fs_r": Vector3(-58, 0, -6), "fe_l": Vector3(-16, 0, 0), "fe_r": Vector3(-12, 0, 0),
	"bs_l": Vector3(44, 0, 0), "bs_r": Vector3(40, 0, 0), "be_l": Vector3(10, 0, 0), "be_r": Vector3(14, 0, 0), "jaw": Vector3(40, 0, 0), "neck": Vector3(4, 0, 0), "head": Vector3(-8, 0, 0), "tail1": Vector3(6, 0, 0)}
const A_HURT := {"head": Vector3(-30, 0, 0), "neck": Vector3(-16, 0, 0), "body@": Vector3(0, -0.12, -0.1), "chest": Vector3(-12, 0, 0), "jaw": Vector3(30, 0, 0), "fs_l": Vector3(-14, 0, 14), "fs_r": Vector3(-8, 0, -12)}
const A_ROAR := {"body": Vector3(-12, 0, 0), "neck": Vector3(-26, 0, 0), "head": Vector3(-22, 0, 0), "jaw": Vector3(50, 0, 0), "fs_l": Vector3(-10, 0, 16), "fs_r": Vector3(-10, 0, -16),
	"bs_l": Vector3(10, 0, 4), "bs_r": Vector3(10, 0, -4), "tail1": Vector3(30, 0, 0), "tail2": Vector3(12, 0, 0)}
const A_LYING := {"body@": Vector3(0, -0.5, 0), "body": Vector3(4, 0, -74), "fs_l": Vector3(-36, 0, 10), "fs_r": Vector3(-6, 0, -30), "fe_l": Vector3(30, 0, 0), "bs_l": Vector3(26, 0, 8), "bs_r": Vector3(44, 0, -10),
	"neck": Vector3(10, 0, -10), "head": Vector3(14, 0, 6), "jaw": Vector3(18, 0, 0), "tail1": Vector3(-6, 6, 0), "tail2": Vector3(0, 20, 0)}
const A_FLARE := {"cp0": Vector3(-30, 0, 16), "cp1": Vector3(-30, 0, -16), "cp2": Vector3(-26, 0, 22), "cp3": Vector3(-26, 0, -22), "cp4": Vector3(-20, 0, 26), "cp5": Vector3(-20, 0, -26)}
const SHED_ORDER := [2, 4, 3, 5, 0, 1]

func _alpha_pose(f: Dictionary, sf: int) -> Dictionary:
	var st: String = f["state"]
	var p: Dictionary = A_IDLE
	if sim.cut == "alpha_intro":
		return _alpha_intro_pose(float(sim.cut_f) / 60.0)
	if sim.cut == "alpha_down":
		var u := clampf((float(sim.cut_f) / 60.0 - 0.5) / 1.1, 0.0, 1.0)
		return Rig.lerp_pose(A_HURT, A_LYING, Rig.ease_k(u, "in"))
	match st:
		"prowl":
			p = Rig.add_pose(_gait(float(foe_dist.get(f["id"], 0.0)) * 0.6, 0.7, false), A_IDLE)
		"windup":
			p = Rig.add_pose(A_CROUCH, {"jaw": Vector3(sin(sf * 0.8) * 10.0, 0, 0)})
			p = Rig.add_pose(p, A_FLARE, 0.35)
		"lunge":
			p = A_LEAP.duplicate() if sf <= 14 else Rig.lerp_pose(A_LEAP, A_CROUCH, clampf((sf - 14) / 8.0, 0.0, 1.0))
		"rear":
			var u := clampf(float(sf) / float(SliceSim.ALPHA_REAR_F), 0.0, 1.0)
			p = Rig.lerp_pose(A_IDLE, A_REAR, Rig.ease_k(minf(1.0, u * 1.6), "out"))
			p = Rig.add_pose(p, A_FLARE, minf(1.0, u * 2.0))
		"slam":
			p = Rig.lerp_pose(A_SLAM, A_IDLE, clampf((sf - 16) / 30.0, 0.0, 1.0))
			p = Rig.add_pose(p, A_FLARE, clampf(1.0 - sf / 10.0, 0.0, 1.0))
		"scrape":
			p = Rig.add_pose(A_CROUCH, {"fs_l": Vector3(-24.0 + 34.0 * absf(sin(sf * 0.23)), 0, 0), "neck": Vector3(10, 0, 0), "head": Vector3(-6, 0, 0)})
			p = Rig.add_pose(p, A_FLARE, minf(1.0, sf / 12.0))
		"rush":
			p = Rig.add_pose(_gait(float(foe_dist.get(f["id"], 0.0)) * 0.55, 1.0, true), {"neck": Vector3(30, 0, 0), "head": Vector3(-16, 0, 0), "body@": Vector3(0, -0.12, 0), "jaw": Vector3(24, 0, 0)})
			p = Rig.add_pose(p, A_FLARE, 0.6)
		"sweep":
			var u2 := clampf(sf / 26.0, 0.0, 1.0)
			p = Rig.add_pose(A_CROUCH, {"body": Vector3(0, -40.0 * u2 + (360.0 * clampf((sf - 26) / 10.0, 0.0, 1.0)), 0), "tail1": Vector3(0, 60.0 * u2, 0), "tail2": Vector3(0, 30.0 * u2, 0)})
		"recover":
			p = Rig.lerp_pose(A_CROUCH, A_IDLE, clampf(sf / 30.0, 0.0, 1.0))
		"stagger":
			p = A_HURT.duplicate()
		"buried":
			p = Rig.add_pose(A_CROUCH, {"body@": Vector3(0, -0.5, 0), "head": Vector3(-14, 0, 0), "jaw": Vector3(34, 0, 0)})
		"down", "dead":
			p = A_LYING.duplicate()
	return p

## the entrance: crouched in the dark, the eyes light, it rises with the plates flared, roars, and slams the deck
func _alpha_intro_pose(ct: float) -> Dictionary:
	var clip := [[0.0, A_CROUCH], [1.9, A_CROUCH], [2.6, Rig.add_pose(A_REAR, A_FLARE), "out"], [3.2, Rig.add_pose(A_REAR, A_FLARE)],
		[3.5, Rig.add_pose(A_SLAM, A_FLARE), "in"], [4.0, Rig.add_pose(A_ROAR, A_FLARE, 0.6), "out"], [4.8, A_ROAR], [5.5, Rig.add_pose(A_IDLE, {"neck": Vector3(10, 0, 0)})]]
	return Rig.sample(clip, ct)

## the coat: shed plates hidden, the cracks brighter as it loses them, the eyes and seams pulse through a tell
func _alpha_coat(rig: Rig, f: Dictionary) -> void:
	var coat: Array = rig.get_meta("coat")
	var shed := int(SliceSim.FOE["alpha"]["coat"]) - int(f["coat"])
	if sim.cut == "alpha_down":
		for k in 3:
			if sim.cut_f >= 50 + k * 22:
				shed += 1
		shed = mini(shed, coat.size())
	for k in coat.size():
		(coat[k] as MeshInstance3D).visible = not (k in SHED_ORDER.slice(0, shed))
	rig.mat.set_shader_parameter("crack", 1.2 + shed * 0.4)
	var st: String = f["state"]
	var pulse := 0.0
	if st in ["rear", "scrape", "windup"]:
		pulse = 1.2 + 0.8 * sin(float(f["sf"]) * 0.5)
	if sim.cut == "alpha_intro":
		var ct := float(sim.cut_f) / 60.0
		pulse = -1.0 + clampf((ct - 1.6) / 0.6, 0.0, 1.0) * 1.0 + maxf(0.0, 1.0 - absf(ct - 2.4) / 0.4) * 2.5
	rig.mat.set_shader_parameter("pulse", pulse)

func _release_rig(r: Rig) -> void:
	r.remove_meta("used")
	r.visible = false

static func _gait(dist: float, amp: float, gallop: bool) -> Dictionary:
	var stride := 2.0 if gallop else 1.15
	var ph := dist / stride
	var offs := {"_l": [0.0, 0.5], "_r": [0.08, 0.58]} if gallop else {"_l": [0.0, 0.75], "_r": [0.5, 0.25]}
	var p := {}
	for L in offs:
		var fo: float = offs[L][0]
		var bo: float = offs[L][1]
		p["fs" + L] = Vector3(-sin(TAU * (ph + fo)) * 36.0 * amp, 0, 0)
		p["fe" + L] = Vector3(maxf(0.0, cos(TAU * (ph + fo))) * 48.0 * amp, 0, 0)
		p["bs" + L] = Vector3(sin(TAU * (ph + bo)) * 30.0 * amp, 0, 0)
		p["be" + L] = Vector3(-maxf(0.0, cos(TAU * (ph + bo))) * 42.0 * amp, 0, 0)
	p["body@"] = Vector3(0, absf(sin(TAU * ph * 2.0)) * 0.04 * amp, 0)
	p["tail2"] = Vector3(sin(TAU * ph + 1.0) * 10.0, sin(TAU * ph) * 8.0, 0)
	return p

## the cold open's hound: falls out of the storm (5.4 s), lands where the fight starts (5.9 s), crouches low and
## turns its head to Juno. Low and coiled, never standing tall: it is about to spring.
const HOUND_LEGS := [["fs_l", "fe_l", "fp_l"], ["fs_r", "fe_r", "fp_r"], ["bs_l", "be_l", "bp_l"], ["bs_r", "be_r", "bp_r"]]
const CO_FALL := 5.4
const CO_LAND := 5.9
func _cut_hound() -> void:
	if prewarm_f <= 4:
		return          # (drawn once in front of the lens during the black start: its first draw used to be a hitch)
	cut_hound.visible = false
	if sim.cut != "cold_open":
		return
	var ct := float(sim.cut_f) / 60.0
	if ct < CO_FALL:
		return
	cut_hound.visible = true
	var land := Vector3(-1.0, 0, -0.4)
	var u := clampf((ct - CO_FALL) / (CO_LAND - CO_FALL), 0.0, 1.0)
	cut_hound.position = land + Vector3(-3.0, 14.0, -2.0) * (1.0 - u * u)
	cut_hound.rotation = Vector3(0, -PI * 0.5 + 0.5 * clampf((ct - 7.6) / 0.8, 0.0, 1.0), 0)
	var tick := int(floor(t * 12.0))
	# its own tick: the shared pose tick was often already taken this tick by the player's pose, so the landed
	# hound kept its mid-air leap pose (legs stretched out) for seconds
	if tick != cut_tick:
		cut_tick = tick
		var low := Rig.add_pose(H_CROUCH, {"fs_l": Vector3(-14, 0, 12), "fs_r": Vector3(-14, 0, -12), "fe_l": Vector3(26, 0, 0), "fe_r": Vector3(26, 0, 0), "fp_l": Vector3(-12, 0, 0), "fp_r": Vector3(-12, 0, 0),
			"bs_l": Vector3(-14, 0, 8), "bs_r": Vector3(-14, 0, -8), "be_l": Vector3(26, 0, 0), "be_r": Vector3(26, 0, 0), "bp_l": Vector3(-12, 0, 0), "bp_r": Vector3(-12, 0, 0), "jaw": Vector3(sin(ct * 9.0) * 10.0, 0, 0), "head": Vector3(-8.0 * clampf(ct - 7.8, 0.0, 1.0), 0, 0)})
		# landed: the body is set low (a stalking crouch, chest down) and every paw is planted by folding its leg; the
		# old lift from the lowest paw left the hind paws floating and the legs long
		low["body@"] = Vector3(0, -0.42, 0)
		low["body"] = Vector3(4, 0, 0)
		var impact := Rig.add_pose(low, {"body@": Vector3(0, -0.05, 0), "neck": Vector3(16, 0, 0)})
		var which := "leap" if u < 1.0 else ("impact" if ct < CO_LAND + 0.25 else "low")
		cut_hound.apply_pose(H_LEAP if which == "leap" else (impact if which == "impact" else low))
		if u >= 1.0 and plant_cache.has(which):
			# the legs of a pose are solved once (the search is slow in the browser build); later ticks reuse them
			var pc: Array = plant_cache[which]
			for k in HOUND_LEGS.size():
				(cut_hound.joints[HOUND_LEGS[k][0]] as Node3D).rotation.x = pc[k][0]
				(cut_hound.joints[HOUND_LEGS[k][1]] as Node3D).rotation.x = pc[k][1]
			cut_hound.lift = float(pc[HOUND_LEGS.size()])
		elif u >= 1.0:
			cut_hound.lift = 0.0
			# a leg that cannot reach even straightened: the whole body comes down by that much and every leg is set again
			var short := cut_hound.plant_feet(0.0, HOUND_LEGS)
			if short > 0.005:
				cut_hound.lift = short
				cut_hound.position.y -= short
				cut_hound.plant_feet(0.0, HOUND_LEGS)
				cut_hound.position.y += short          # (the lift is applied below, every frame)
			var sol: Array = []
			for lg in HOUND_LEGS:
				sol.append([(cut_hound.joints[lg[0]] as Node3D).rotation.x, (cut_hound.joints[lg[1]] as Node3D).rotation.x])
			sol.append(cut_hound.lift)
			plant_cache[which] = sol
			if check:
				var lows: Array = []
				cut_hound.position.y -= cut_hound.lift
				for lg in HOUND_LEGS:
					lows.append("%.3f" % cut_hound.joint_low(lg[2]))
				cut_hound.position.y += cut_hound.lift
				print("[houndplant] ct=%.2f tick=%d short=%.3f paws=%s" % [ct, tick, short, str(lows)])
	if u >= 1.0:
		cut_hound.position.y -= cut_hound.lift

func _pose_transform() -> void:
	var ct := float(sim.cut_f) / 60.0
	var ppos: Vector3 = sim.pl["pos"]
	juno.position = ppos - Vector3(0, juno.lift, 0)
	juno.rotation = Vector3(0, float(sim.pl["yaw"]), 0)
	brawn.position = ppos - Vector3(0, brawn.lift, 0)
	brawn.rotation = juno.rotation
	juno.visible = ct < 1.62
	brawn.visible = ct >= 1.6
	var tick := int(floor(t * 12.0 + 1e-4))
	_pose_foes(tick)
	if tick != pose_tick:
		pose_tick = tick
		var raise := Rig.add_pose(J_IDLE, {"sh_l": Vector3(-61, 0, 4), "el_l": Vector3(-88, 30, 0), "head": Vector3(12, 14, 0), "chest": Vector3(0, -6, 0)})
		var grip := Rig.add_pose(raise, {"sh_r": Vector3(-66, 0, 33), "el_r": Vector3(-66, 0, 0)})
		var pull := Rig.add_pose(J_IDLE, {"sh_l": Vector3(-66, 0, 0), "el_l": Vector3(-83, 20, 0), "sh_r": Vector3(-41, 0, -67), "el_r": Vector3(-1, 0, 0), "chest": Vector3(0, 21, 0), "head": Vector3(-6, -16, 0)})
		var brace := Rig.add_pose(pull, {"head": Vector3(-14, 10, 0), "sh_r": Vector3(16, 0, -18), "chest": Vector3(-6, 0, 0), "hips@": Vector3(0, -0.04, 0)})
		var clip := [[0.0, J_IDLE], [0.2, J_IDLE], [0.6, raise, "out"], [0.85, grip], [1.0, grip], [1.25, pull, "in"], [1.45, brace, "out"], [2.0, brace]]
		juno.apply_pose(Rig.sample(clip, ct))
		var roar := Rig.add_pose(B_IDLE, {"chest": Vector3(-16, 0, 0), "head": Vector3(-24, 0, 0), "sh_l": Vector3(-40, 0, 50), "sh_r": Vector3(-40, 0, -50), "el_l": Vector3(-60, 0, 0), "el_r": Vector3(-60, 0, 0)})
		var bclip := [[0.0, B_IDLE], [2.6, B_IDLE], [2.85, roar, "out"], [3.6, roar], [4.2, B_IDLE]]
		brawn.apply_pose(Rig.sample(bclip, ct))
		var wj := juno.lift
		juno.lift = juno.lowest()
		juno.position.y += wj - juno.lift
		if ct > 2.1:
			var wb := brawn.lift
			brawn.lift = brawn.lowest()
			brawn.position.y += wb - brawn.lift
	for a in assembly:
		var u := clampf((ct - 1.62 - float(a["delay"])) / 0.3, 0.0, 1.0)
		var mi: MeshInstance3D = a["mi"]
		mi.transform = (a["from"] as Transform3D).interpolate_with(a["rest"], Rig.ease_k(u, "out"))
		mi.visible = u > 0.0
	brawn.mat.set_shader_parameter("pulse", -1.0 + clampf((ct - 2.25) / 0.3, 0.0, 1.0) + maxf(0.0, 1.0 - absf(ct - 2.55) / 0.25) * 1.5)
	if sim.cut_f == 160:
		_ink(ppos + Vector3(0, 2.0, 0), 4)
		shake = 0.3
		_sfx("slam", 0.0); _sfx("drum", -2.0)
	if sim.cut_f == 164:
		title.show_title("BRAWNSTONE", Color("#a8ff3e"), Vector2(0.5, 0.42), 1.0)
	if sim.cut_f == 96:
		_sfx("form", -2.0)

# ------------------------------------------------------------------------------------------------ camera
func _camera(dt: float) -> void:
	var pos: Vector3
	var look: Vector3
	var fov := 50.0
	var roll := 0.0
	var focus_d := 6.0
	var focus_band := 1.0
	var omega_p := 14.0
	var omega_l := 16.0
	if sim.cut != "":
		var r := _cut_camera()
		pos = r[0]; look = r[1]; fov = r[2]; roll = r[3]
		shot = sim.cut + ":" + str(r[4])
		if check and sim.cut_f % 15 == 0 and sim.cut in ["alpha_down", "alpha_intro"]:
			print("[cutcam] %s f=%d want=%s look=%s alpha=%s player=%s" % [shot, sim.cut_f, str(pos.snapped(Vector3.ONE * 0.1)), str(look.snapped(Vector3.ONE * 0.1)),
				str(_foe_pos("alpha").snapped(Vector3.ONE * 0.1)), str((sim.pl["pos"] as Vector3).snapped(Vector3.ONE * 0.1))])
		pos = _cam_clear(look, pos, dt, shot != cam_prev_shot)
		pos = _cam_unbody(pos)
		focus_d = pos.distance_to(look)
	else:
		var rr := _fight_camera(dt)
		pos = rr[0]; look = rr[1]; fov = rr[2]; focus_d = rr[3]; focus_band = rr[4]
		shot = "play" if cam_cut_n == 0 else "play%d" % cam_cut_n
		omega_p = 6.5
		omega_l = 8.0
	# the lens itself never jumps inside a shot: a critically damped follow on position and aim, with a speed limit
	# (a change of shot is a cut and starts clean)
	var fresh := shot != cam_prev_shot or cam_p == Vector3.INF
	if fresh:
		cam_p = pos; cam_pv = Vector3.ZERO; cam_l = look; cam_lv = Vector3.ZERO
	else:
		var sp := _spring(cam_p, cam_pv, pos, omega_p, dt)
		var lim_p := 0.32 * dt * 60.0
		var step: Vector3 = (sp[0] as Vector3) - cam_p
		if step.length() > lim_p:
			step = step.normalized() * lim_p
		cam_p += step
		cam_pv = sp[1]
		var sl := _spring(cam_l, cam_lv, look, omega_l, dt)
		cam_l = sl[0]; cam_lv = sl[1]
		# aim: never more than a few degrees a frame
		var f_old := last_aim
		var f_new := (cam_l - cam_p).normalized()
		var lim_a := deg_to_rad(5.5) * dt * 60.0
		if f_old != Vector3.ZERO and f_old.angle_to(f_new) > lim_a:
			var ax := f_old.cross(f_new)
			if ax.length() > 1e-5:
				f_new = f_old.rotated(ax.normalized(), lim_a)
				cam_l = cam_p + f_new * cam_p.distance_to(cam_l)
	cam_p = _cam_push_out(cam_p)
	pos = cam_p
	look = cam_l
	last_aim = (look - pos).normalized()
	var amp := 0.012 + shake
	pos += Vector3(noise.get_noise_2d(t * 1.7, 0.0), noise.get_noise_2d(t * 1.7, 50.0), noise.get_noise_2d(t * 1.7, 90.0)) * amp * 2.0
	look += Vector3(noise.get_noise_2d(t * 1.3, 10.0), noise.get_noise_2d(t * 1.3, 30.0), 0.0) * amp
	pos.y = maxf(pos.y, 0.15)
	cam.global_position = pos
	if pos.distance_to(look) > 0.01:
		cam.look_at(look, Vector3.UP)
	cam.rotate_object_local(Vector3(0, 0, 1), deg_to_rad(roll))
	cam.fov = fov
	cam_prev_shot = shot
	_near_fade(pos)
	post_mat.set_shader_parameter("focus", focus_d)
	post_mat.set_shader_parameter("focus_band", focus_band)
	if cam_attr:
		cam_attr.dof_blur_far_distance = focus_d + 1.5
	rain_mat.set_shader_parameter("cam_pos", pos)

func boot_mark(k: String) -> void:
	boot_t[k] = Time.get_ticks_msec()
	print("[boot] %s at %d ms" % [k, boot_t[k]])

## critically damped spring step (implicit, stable at any dt): [new x, new velocity]
static func _spring(x: Vector3, v: Vector3, target: Vector3, omega: float, dt: float) -> Array:
	var f := 1.0 + 2.0 * dt * omega
	var hoo := dt * omega * omega
	var hhoo := dt * hoo
	var det := 1.0 / (f + hhoo)
	return [(x * f + v * dt + target * hhoo) * det, (v + (target - x) * hoo) * det]

const BODY_R := {"human": 0.45, "brawn": 1.25, "hound": 0.75, "alpha": 1.9}
const BODY_H := {"human": 1.75, "brawn": 3.3, "hound": 1.0, "alpha": 2.4}

## the fight camera: locks on to one foe (kept until it falls or another is clearly closer), frames the player and
## that foe together from three-quarter behind the player, on the side of the fight line with more room, far enough
## back that both bodies fit; dollies in front of the set (eased, then a hard limit) and never steps round bodies
## (a foe that passes the lens fades out instead). Returns [pos, look, fov, focus distance] before the follow.
func _fight_camera(dt: float) -> Array:
	var form: String = sim.pl["form"]
	var ppos: Vector3 = sim.pl["pos"]
	var turn := ctl.cam_turn(dt) if not auto else Vector2.ZERO
	if turn.length() > 0.0001:
		cam_manual += Vector2(-turn.x, turn.y)
		cam_manual_t = 2.0
	cam_manual_t -= dt
	if cam_manual_t <= 0.0:
		cam_manual = cam_manual.lerp(Vector2.ZERO, 1.0 - exp(-dt * 1.2))
	var playing := cam_prev_shot.begins_with("play") and cam_tgt_s != Vector3.INF
	# lock-on
	var cur = null
	var best = null
	var bs := 1e9
	for f in sim.live_foes():
		if str(f["state"]) in ["wait", "buried"]:
			continue
		var fp: Vector3 = f["pos"]
		var d := Vector2(fp.x - ppos.x, fp.z - ppos.z).length()
		if d > (30.0 if f["kind"] == "alpha" else 16.0):
			continue
		var sc := d - (6.0 if f["kind"] == "alpha" else 0.0)
		if int(f["id"]) == cam_lock_id:
			cur = f
			sc -= 2.5      # the locked foe keeps the lock unless another is clearly closer
		if sc < bs:
			bs = sc; best = f
	cam_lock_hold -= dt
	if best != null and (cur == null or (best != cur and cam_lock_hold <= 0.0)):
		cam_lock_id = int(best["id"])
		cam_lock_hold = 1.2
		cur = best
	elif cur == null:
		cam_lock_id = -1
	var has_t := cur != null
	var tkind: String = str(cur["kind"]) if has_t else "hound"
	var tp: Vector3 = (cur["pos"] as Vector3) if has_t else ppos
	tp.y = clampf(tp.y, 0.0, 2.5)
	cam_lockw = move_toward(cam_lockw, 1.0 if has_t else 0.0, dt * 1.5) if playing else (1.0 if has_t else 0.0)
	if has_t:
		cam_tgt_s = tp if not playing else cam_tgt_s.lerp(tp, 1.0 - exp(-dt * 3.0))
	elif not playing:
		cam_tgt_s = ppos
	# the fight line (or the way on when there is nothing to fight)
	var line := cam_tgt_s - ppos
	line.y = 0.0
	var sep := line.length() * cam_lockw
	var obj := SliceSim.fwd(_objective_yaw(ppos))
	var dir_l := obj
	if line.length() > 0.4:
		dir_l = obj.slerp(line.normalized(), cam_lockw).normalized() if obj.dot(line.normalized()) > -0.99 else line.normalized()
	var base_yaw := atan2(dir_l.x, dir_l.z)
	cam_yaw = base_yaw if not playing else lerp_angle(cam_yaw, base_yaw, 1.0 - exp(-dt * 3.0))
	dir_l = SliceSim.fwd(cam_yaw)
	var r_p: float = BODY_R[form]
	var r_t: float = float(BODY_R[tkind]) * cam_lockw
	var h_p: float = BODY_H[form]
	var h_t: float = float(BODY_H[tkind])
	var centre := ppos + Vector3(dir_l.x, 0, dir_l.z) * sep * 0.45
	var look_h := lerpf(h_p * 0.62, maxf(h_p, h_t) * 0.5, cam_lockw * 0.5)
	# three-quarter: the lens swings off the fight line to the side with more room (held, then eased across)
	var theta := deg_to_rad(lerpf(22.0, 40.0, cam_lockw))
	var d_min := 4.6 if form == "human" else 8.4
	var lateral := maxf(sep * 0.45 * sin(theta) + r_p, sep * 0.55 * sin(theta) + r_t)
	var fit_d := sep * 0.45 * cos(theta) + r_p + lateral / (0.83 * 0.72)
	fit_d = maxf(fit_d, maxf(h_p, h_t) * 0.62 / 0.47 + sep * 0.45 * cos(theta) * 0.5)
	var dist := clampf(maxf(d_min, fit_d), d_min, 14.0)
	var pitch := clampf(cam_pitch + (0.06 if form == "brawn" else 0.0) + cam_manual.y, -0.1, 0.9)
	var aim := centre + Vector3(0, look_h, 0)
	# the lens looks for room: the wanted three-quarter angle first, then wider angles, on either side; it keeps
	# its side and angle unless another is clearly freer (a wall or the bulkhead behind the player)
	var best_sc := -1e9
	var best_side := cam_side
	var best_extra := 0.0
	var best_lift := 0.0
	for sd in [cam_side, -cam_side]:
		for extra in [0.0, 0.35, 0.7, 1.05, 1.4]:
			for lift in [0.0, 0.45, 0.8]:
				# (a higher crane looks over a container or the bulkhead instead of being pulled in to the player's back)
				var pt: float = pitch + float(lift)
				var bk := (-dir_l).rotated(Vector3.UP, (theta + extra) * float(sd) + cam_manual.x)
				var raw := aim + bk * dist * cos(pt) + Vector3(0, dist * sin(pt), 0)
				var cp := _cam_room(raw)
				# a spot past the bow or far out over the sea gets clamped back in: count that like a wall
				var fr := minf(_cam_free(aim, cp, 1.1, 12), 1.0 - clampf(Vector2(raw.x - cp.x, raw.z - cp.z).length() / dist, 0.0, 1.0))
				var sc: float = fr - extra * 0.12 - lift * 0.25 - (0.12 if float(sd) != cam_side else 0.0) - absf(extra - cam_extra) * 0.08 - absf(lift - cam_lift) * 0.08
				if sc > best_sc:
					best_sc = sc; best_side = sd; best_extra = extra; best_lift = lift
	if best_side != cam_side:
		cam_side_hold += dt
	else:
		cam_side_hold = maxf(cam_side_hold - dt * 2.0, 0.0)
	var bk_now := (-dir_l).rotated(Vector3.UP, (theta + cam_extra) * cam_side + cam_manual.x)
	var f_now := _cam_free(aim, _cam_room(aim + bk_now * dist * cos(pitch + cam_lift) + Vector3(0, dist * sin(pitch + cam_lift), 0)), 1.1, 12)
	cam_cut_cool -= dt
	var side_cut := false
	if cam_side_hold > (0.12 if f_now < 0.55 else 0.5) or not playing:
		# changing sides is a cut, never a swing round behind the player: the swing passed right over his head
		# (pinned between him and a container or the mast it collapsed to a look straight down)
		if playing and best_side != cam_side:
			if cam_cut_cool <= 0.0 or f_now < 0.55:
				side_cut = true
				cam_cut_n += 1
				cam_cut_cool = 2.0
				cam_side = best_side
				cam_side_hold = 0.0
		else:
			cam_side = best_side
			cam_side_hold = 0.0
	# the free spot is far round from a blocked one (backed against a container, the free room is out to the side):
	# cut to it. Swinging there passed through the blocked arc, where the follow pulled the lens into his back.
	if playing and not side_cut and best_side == cam_side and f_now < 0.55 and cam_cut_cool <= 0.0 \
			and (absf(best_extra - cam_extra) > 0.45 or absf(best_lift - cam_lift) > 0.3) and best_sc > f_now + 0.2:
		side_cut = true
		cam_cut_n += 1
		cam_cut_cool = 2.0
		cam_side_hold = 0.0
	# the player ran in under the lens (a charge to the rail where the lens cannot back off, or the follow lagging):
	# cut to the best spot rather than hang over his head
	if playing and not side_cut and cam_p != Vector3.INF and cam_cut_cool <= 1.5:
		if Vector2(cam_p.x - ppos.x, cam_p.z - ppos.z).length() < r_p + 0.9:
			side_cut = true
			cam_cut_n += 1
			cam_cut_cool = 2.0
			cam_side = best_side
			cam_side_hold = 0.0
	if side_cut:
		cam_extra = best_extra; cam_lift = best_lift; cam_side_s = cam_side
	cam_extra = best_extra if not playing else move_toward(cam_extra, best_extra if best_side == cam_side else cam_extra, dt * 0.9)
	# (backed against a container the crane rises over its top quickly, before the follow pulls the lens into his back)
	cam_lift = best_lift if not playing else move_toward(cam_lift, best_lift, dt * (1.4 if f_now < 0.55 else 0.6))
	cam_side_s = cam_side if not playing else move_toward(cam_side_s, cam_side, dt * 1.1)
	pitch += cam_lift
	var back := (-dir_l).rotated(Vector3.UP, (theta + cam_extra) * cam_side_s + cam_manual.x)
	# crossing over behind the player: rise so he does not block the view of the foe on the way
	var cross := 1.0 - absf(cam_side_s)
	var pos := aim + back * dist * cos(pitch) + Vector3(0, dist * sin(pitch) + cross * 1.2 * cam_lockw, 0)
	pos = _cam_room(pos)
	pos = _cam_clear(aim, pos, dt, not playing or side_cut)
	# pulled in close behind a big body: rise and look down over the shoulder instead of sitting in his back
	var hd := Vector2(pos.x - ppos.x, pos.z - ppos.z).length()
	var want_up := 0.0
	if hd < r_p + 2.2:
		want_up = maxf(0.0, ppos.y + h_p + lerpf(1.9, 0.4, clampf((hd - r_p) / 2.2, 0.0, 1.0)) - pos.y)
	cam_up_s = want_up if not playing or side_cut else move_toward(cam_up_s, want_up, dt * 2.0)
	pos.y += cam_up_s
	var fov := 52.0 if form == "brawn" else 54.0
	# held in close by the set: a wider lens keeps the whole body in the frame (at most ~60% of its height)
	var d_body := pos.distance_to(ppos + Vector3(0, h_p * 0.5, 0))
	fov = clampf(maxf(fov, rad_to_deg(2.0 * atan(h_p / (1.2 * maxf(d_body, 0.5))))), fov, 76.0)
	cam_fov_s = fov if not playing or side_cut or cam_fov_s <= 0.0 else move_toward(cam_fov_s, fov, dt * 30.0)
	fov = cam_fov_s
	if check and sim.frame % 30 == 0:
		print("[cam] f=%d lock=%s sep=%.1f side=%.2f extra=%.2f dist=%.1f want=%s got=%s hd=%.1f up=%.2f pl=%s f_now=%.2f best=%d/%.2f/%.2f sc=%.2f" % [sim.frame, tkind if has_t else "-", sep, cam_side_s, cam_extra, dist,
			str((aim + back * dist * cos(pitch)).snapped(Vector3.ONE * 0.1)), str(pos.snapped(Vector3.ONE * 0.1)), hd, cam_up_s, str(ppos.snapped(Vector3.ONE * 0.1)), f_now, best_side, best_extra, best_lift, best_sc])
	# focus on the player (he was in the near blur when the focus sat between him and the foe); sharp out to the foe
	var fd_p := pos.distance_to(ppos + Vector3(0, h_p * 0.6, 0))
	var fd_t := pos.distance_to(cam_tgt_s + Vector3(0, h_t * 0.5, 0)) if has_t else fd_p
	return [pos, aim, fov, fd_p, maxf(fd_t - fd_p, 0.0) + 1.0]

## keep a camera spot over the ship: inboard of the bulwarks, or out over the sea but high enough to see over them
## (the deck is narrow; the room outboard lets the lens stand off a fight on the rail side). Smooth, so it never pops.
func _cam_room(p: Vector3) -> Vector3:
	p.x = clampf(p.x, -10.3, SliceSim.X_MAX + 1.5)
	p.z = clampf(p.z, -5.4, 5.4)
	var out_k := smoothstep(3.7, 4.7, absf(p.z))
	p.y = maxf(p.y, lerpf(0.45, 3.0, out_k))
	return p

## near fade: a body the lens passes through (a foe flung past, a lunge at the camera) dithers out instead of the
## camera jumping round it; set per rig from the distance of the lens to the rig's posed box
func _near_fade(cp: Vector3) -> void:
	var rigs: Array = [juno, brawn, cut_hound, alpha_rig]
	for id in foe_rigs:
		if not rigs.has(foe_rigs[id]):
			rigs.append(foe_rigs[id])
	for r in rigs:
		var rg: Rig = r
		if not rg.visible:
			continue
		var gap := _rig_gap(rg, cp)
		var k := 1.0 - smoothstep(0.02, 0.3, gap)
		rg.near_fade = k
		rg.mat.set_shader_parameter("near_fade", k)

## is this point inside the set (containers, winch, bulkhead, superstructure, bulwarks)?
func _cam_solid(p: Vector3, m: float = 0.25) -> bool:
	var heights := [5.25, 2.65, 1.6]
	for i in SliceSim.OBST.size():
		var r: Rect2 = SliceSim.OBST[i]
		if r.grow(m).has_point(Vector2(p.x, p.z)) and p.y < float(heights[i]) + m * 0.8:
			return true
	if p.x > SliceSim.BULKHEAD_X - m - 0.05 and p.x < SliceSim.BULKHEAD_X + SliceSim.BULKHEAD_T + m + 0.05 and p.y < 4.1:
		if not (sim.door_broken and absf(p.z) < SliceSim.DOOR_Z - 0.2 and p.y < 3.1):
			return true
	if p.x < -10.8 and p.y < 7.2:
		return true
	if Vector2(p.x - 24.5, p.z + 3.4).length() < 0.6 and p.y < 9.0:     # deck B's mast
		return true
	if Vector2(p.x - 25.5, p.z - 3.3).length() < 0.8 and p.y < 1.0:     # the capstan
		return true
	return absf(p.z) > 4.35 and p.y < 1.3

## the follow may cut a corner round the set: the lens is pushed back out to the surface of whatever it would enter
## (round the mast and capstan, out of a container through its nearest side or over its top, out of the bulkhead).
## The set does not move, so the push is as smooth as the path into it.
func _cam_push_out(p: Vector3) -> Vector3:
	var m := 0.32
	for c in [[Vector2(24.5, -3.4), 0.6, 9.0], [Vector2(25.5, 3.3), 0.8, 1.0]]:
		var d := Vector2(p.x, p.z) - (c[0] as Vector2)
		var rr: float = float(c[1]) + m
		if d.length() < rr and p.y < float(c[2]) + m:
			var n := d.normalized() if d.length() > 1e-4 else Vector2(1, 0)
			var q: Vector2 = (c[0] as Vector2) + n * rr
			p.x = q.x; p.z = q.y
	var heights := [5.25, 2.65, 1.6]
	for i in SliceSim.OBST.size():
		var r: Rect2 = (SliceSim.OBST[i] as Rect2).grow(m)
		var top: float = float(heights[i]) + m * 0.8
		if r.has_point(Vector2(p.x, p.z)) and p.y < top:
			var opts := [[p.x - r.position.x, Vector3(r.position.x, p.y, p.z)], [r.end.x - p.x, Vector3(r.end.x, p.y, p.z)],
				[p.z - r.position.y, Vector3(p.x, p.y, r.position.y)], [r.end.y - p.z, Vector3(p.x, p.y, r.end.y)], [top - p.y, Vector3(p.x, top, p.z)]]
			var bd := 1e9
			var best := p
			for o in opts:
				if float(o[0]) < bd:
					bd = float(o[0]); best = o[1]
			p = best
	var x0 := SliceSim.BULKHEAD_X - m - 0.05
	var x1 := SliceSim.BULKHEAD_X + SliceSim.BULKHEAD_T + m + 0.05
	if p.x > x0 and p.x < x1 and p.y < 4.1 and not (sim.door_broken and absf(p.z) < SliceSim.DOOR_Z - 0.2 and p.y < 3.1):
		p.x = x0 if p.x - x0 < x1 - p.x else x1
	return p

## the rigs the camera must stay out of
func _cam_rigs(every: bool = false) -> Array:
	var out: Array = []
	for r in [juno, brawn, cut_hound]:
		# (BRAWNSTONE mid-assembly is a cloud of flying stones, not a body yet)
		if (r as Rig).visible and (every or not (r == brawn and sim.cut == "first_transform" and sim.cut_f < 190)):
			out.append(r)
	for f in sim.foes:
		var id: int = f["id"]
		# a foe flung through the air passes the lens in a few frames: dodging it would jerk the camera
		if foe_rigs.has(id) and (foe_rigs[id] as Rig).visible and (every or not (str(f["state"]) in ["air", "dying", "dead"])):
			out.append(foe_rigs[id])
	return out

## how far the lens is from the nearest of a rig's parts (each part's own box, in its own frame; 0 = inside one)
static func _rig_gap(r: Rig, cp: Vector3) -> float:
	var g := 1e9
	for mi in r.parts:
		if not mi.visible:
			continue
		var xf := mi.global_transform
		var sc := xf.basis.get_scale()
		var lp: Vector3 = xf.affine_inverse() * cp
		var bb := mi.get_aabb()
		var q := lp.clamp(bb.position, bb.end)
		g = minf(g, ((lp - q) * sc).length())
	return g

## world box round a rig as posed right now (all visible parts)
static func _rig_box(r: Rig) -> AABB:
	var bb := AABB()
	var first := true
	for mi in r.parts:
		if not mi.visible:
			continue
		var b := mi.global_transform * mi.get_aabb()
		bb = b if first else bb.merge(b)
		first = false
	return bb

## never inside a body: if the lens is inside a character's box (plus a margin), step it out through the nearest side
## or over the top, whichever is the shortest way
func _cam_unbody(p: Vector3) -> Vector3:
	for r in _cam_rigs():
		var bb := _rig_box(r).grow(0.6)
		if not bb.has_point(p):
			continue
		var outs := [[bb.position.x - p.x, Vector3(bb.position.x - 0.01, p.y, p.z)], [bb.end.x - p.x, Vector3(bb.end.x + 0.01, p.y, p.z)],
			[bb.position.z - p.z, Vector3(p.x, p.y, bb.position.z - 0.01)], [bb.end.z - p.z, Vector3(p.x, p.y, bb.end.z + 0.01)],
			[(bb.end.y - p.y) * 1.5, Vector3(p.x, bb.end.y + 0.01, p.z)]]
		var best: Vector3 = p
		var bd := 1e9
		for o in outs:
			var q: Vector3 = o[1]
			if absf(float(o[0])) < bd and not _cam_solid(q):
				bd = absf(float(o[0])); best = q
		p = best
	return p

## how far along focus -> pos the line stays clear (1 = all the way), with a margin round the set
func _cam_free(focus: Vector3, pos: Vector3, m: float, steps: int = 24) -> float:
	# (a player standing against the mast or a container has the aim point inside the margin: the line counts as
	# blocked only once it has left that and meets the set again, or the lens collapsed onto his head)
	# (but a line that never leaves that margin and runs on into the set itself is blocked: it scored a spot behind a
	# container as free when the player stood within a metre of it, and the hard limit then pulled the lens overhead)
	var outside := not _cam_solid(focus, m)
	# (only when the aim point itself is clear of the set: aimed into the bulkhead from beside it, every line counted
	# as blocked and the lens was pulled in over his head)
	var tight := m > 0.3 and not _cam_solid(focus, 0.25)
	for i in range(1, steps + 1):
		var u := float(i) / float(steps)
		var q := focus.lerp(pos, u)
		var sol := _cam_solid(q, m)
		if not sol:
			outside = true
		elif outside or (tight and _cam_solid(q, 0.25)):
			return float(i - 1) / float(steps)
	return 1.0

## pull the camera in front of whatever stands between it and the player. A wide margin starts the pull early and
## eases it (no pop); the tight margin is a hard limit applied at once, so the lens never ends up inside the set.
func _cam_clear(focus: Vector3, pos: Vector3, dt: float = 0.0, snap: bool = true) -> Vector3:
	var hard := _cam_free(focus, pos, 0.25)
	var soft := _cam_free(focus, pos, 1.1)
	if snap or dt <= 0.0:
		cam_free_s = soft
	else:
		cam_free_s = move_toward(cam_free_s, soft, dt * (2.2 if soft < cam_free_s else 0.7))
	var free := minf(cam_free_s, hard)
	if free >= 1.0:
		return pos
	var p := focus.lerp(pos, maxf(free - 0.04, 0.12))
	p.y += (1.0 - free) * 1.2
	return p

func _objective_yaw(ppos: Vector3) -> float:
	var goal := Vector3(SliceSim.BULKHEAD_X + 3.0, 0, 0)
	if sim.beat_name() == "puzzle" and not sim.door_broken:
		goal = Vector3(SliceSim.BULKHEAD_X, 0, 0)
	if sim.beat_name() in ["alpha", "alpha_intro"]:
		goal = _foe_pos("alpha")
	return atan2(goal.x - ppos.x, goal.z - ppos.z)

## the cutscenes' cameras: [pos, look, fov, roll, shot id]. Each cutscene is a few shots; a shot change is a cut.
func _cut_camera() -> Array:
	var ct := float(sim.cut_f) / 60.0
	var ppos: Vector3 = sim.pl["pos"]
	var fw := SliceSim.fwd(float(sim.pl["yaw"]))
	var sd := Vector3(fw.z, 0, -fw.x)
	match sim.cut:
		"cold_open":
			if ct < 2.4:
				# the ferry in the storm, from off her side
				var u0 := ct / 2.4
				return [Vector3(9.0, 2.6, 9.5).lerp(Vector3(7.6, 2.3, 8.6), u0), Vector3(-5.0, 2.2, 0.0), 46.0, 0.0, "co_wide"]
			if ct < 4.4:
				var u1 := (ct - 2.4) / 2.0
				return [Vector3(-1.5, 9.0, 4.0).lerp(Vector3(-3.5, 5.0, 3.6), u1), ppos + Vector3(0, 1.0, 0), 44.0, 0.0, "co_crane"]
			if ct < 5.75:
				var u2 := (ct - 4.4) / 1.35
				return [ppos + Vector3(-1.3, 0.45, 0.8).lerp(Vector3(-1.1, 0.35, 0.65), u2), ppos + Vector3(4.0, 5.0, -1.5), 54.0, 0.0, "co_sky"]
			if ct < 7.4:
				var u3 := (ct - 5.75) / 1.65
				return [Vector3(3.2, 1.7, 3.7).lerp(Vector3(2.7, 1.45, 3.4), u3), Vector3(-1.0, 0.7, -0.4), 46.0, -4.0 if ct < 6.2 else 0.0, "co_land"]
			var u4 := clampf((ct - 7.4) / 2.6, 0.0, 1.0)
			return [Vector3(-4.6, 0.95, 1.9).lerp(Vector3(-4.0, 0.85, 1.5), u4), Vector3(-1.0, 0.5, -0.4), 40.0, 0.0, "co_hound"]
		"first_transform":
			if ct < 0.55:
				return [ppos + fw * 2.1 + sd * 0.7 + Vector3(0, 1.25, 0), ppos + Vector3(0, 1.35, 0), 36.0, 0.0, "tf_face"]
			if ct < 1.6:
				return [ppos + Vector3(1.25, 1.35, -1.95).lerp(Vector3(0.95, 1.4, -1.5), (ct - 0.55) / 1.05), ppos + Vector3(0, 1.3, 0), 38.0, 0.0, "tf_wrist"]
			if ct < 2.9:
				var u := clampf((ct - 1.6) / 1.3, 0.0, 1.0)
				var roll := 14.0 if sim.cut_f >= 160 and sim.cut_f < 200 else 0.0
				return [ppos + Vector3(4.6, 0.6, 4.9).lerp(Vector3(5.1, 0.55, 5.3), u), ppos + Vector3(0, 1.5, 0).lerp(Vector3(0.2, 1.9, 0), u), 44.0, roll, "tf_wide"]
			var u5 := clampf((ct - 2.9) / 1.3, 0.0, 1.0)
			return [ppos + fw * lerpf(6.0, 5.4, u5) + sd * 1.6 + Vector3(0, 1.1, 0), ppos + Vector3(0, 2.3, 0), 46.0, 0.0, "tf_roar"]
		"alpha_intro":
			var a := _foe_pos("alpha")
			var to_a := a - ppos
			to_a.y = 0.0
			to_a = to_a.normalized() if to_a.length() > 0.1 else Vector3(1, 0, 0)
			var sa := Vector3(to_a.z, 0, -to_a.x)
			var afw := SliceSim.fwd(_foe_yaw("alpha"))
			var asd := Vector3(afw.z, 0, -afw.x)
			if ct < 1.6:
				return [ppos - to_a * 4.6 + sa * 2.5 + Vector3(0, 3.9, 0), a + Vector3(0, 1.1, 0), 40.0, 0.0, "ai_ots"]
			if ct < 2.9:
				var hp: Vector3 = (alpha_rig.joints["head"] as Node3D).global_position
				var u6 := (ct - 1.6) / 1.3
				return [hp + afw * lerpf(1.9, 1.5, u6) + asd * 1.3 + Vector3(0, 0.15, 0), hp + Vector3(0, 0.05, 0), 36.0, 0.0, "ai_eyes"]
			if ct < 4.2:
				var u7 := (ct - 2.9) / 1.3
				var roll2 := 8.0 if ct > 3.45 and ct < 3.9 else 0.0
				return [a + afw * lerpf(6.2, 5.6, u7) + asd * 3.0 + Vector3(0, 0.55, 0), a + Vector3(0, 1.9, 0), 48.0, roll2, "ai_rise"]
			var u8 := (ct - 4.2) / 1.3
			return [ppos - to_a * lerpf(3.4, 3.0, u8) - sa * 2.3 + Vector3(0, 4.0, 0), a + Vector3(0, 1.5, 0), 40.0, 0.0, "ai_face"]
		"alpha_down":
			var a := _foe_pos("alpha")
			var away: Vector3 = (a - ppos)
			away.y = 0.0
			away = away.normalized() if away.length() > 0.1 else Vector3(1, 0, 0)
			var side := Vector3(-away.z, 0, away.x)
			# the side with the deck in it (deck B runs bow-ward from the bulkhead; the other way is a wall)
			var room_side := 0.0
			for sg in [1.0, -1.0]:
				var q: Vector3 = a + side * sg * 5.0
				var r_s := minf(q.x - (SliceSim.BULKHEAD_X + 0.8), SliceSim.X_MAX - 0.5 - q.x)
				if r_s > room_side or sg == 1.0:
					if sg == 1.0:
						room_side = r_s
					else:
						side = -side
			# every shot is picked from a ring round the fallen Alpha: the first free spot nearest the wanted direction
			# (deck B is narrow and the mast and capstan stand on it; spots out over the rail are allowed when high)
			var mid := (a + ppos) * 0.5
			if ct < 0.7:
				# the blow: side-on to the fight line, both of them in frame, rolled for the first half second
				return [_free_orbit(mid, side, 7.0, 1.3), mid + Vector3(0, 1.3, 0), 48.0, 14.0 * (1.0 - smoothstep(18.0, 40.0, float(sim.cut_f))), "ad_hit"]
			if ct < 2.4:
				# the fall: high over the Alpha, a slow drift round it, so its whole length on the deck reads
				var dir := (side + away * 0.4).normalized().rotated(Vector3.UP, lerpf(0.0, 0.4, (ct - 0.7) / 1.7))
				return [_free_orbit(a, dir, 6.2, 3.8, false), a + Vector3(0, 0.45, 0), 44.0, 0.0, "ad_orbit"]
			# the last shot, kept simple: low and wide, looking into the red storm glow, so BRAWNSTONE standing and the
			# Alpha lying read as two clean silhouettes against the sky instead of two dark masses over each other
			var red := Vector3(-0.8, 0.0, -0.6).normalized()
			var want := (-red + side * 0.35).normalized()
			return [_free_orbit(mid, want, 9.0, 2.4, false), mid + Vector3(0, 1.2, 0), 40.0, 0.0, "ad_stand"]
	return [ppos + Vector3(-4, 2, 0), ppos, 50.0, 0.0, "none"]

## a camera spot round `c`: the free spot (on the deck, not in the set, not in a body, a clear line to `c`) whose
## direction is nearest `want`; tried at 16 bearings and three distances
func _free_orbit(c: Vector3, want: Vector3, dist: float, h: float, _hold: bool = true) -> Vector3:
	var best := c + want * dist + Vector3(0, h + 2.5, 0)
	var bs := -1e9
	var rigs := _cam_rigs()
	var boxes: Array = []
	for r in rigs:
		boxes.append(_rig_box(r).grow(1.0))
	for di in [1.0, 0.8, 1.25]:
		for k in 16:
			var dir := want.rotated(Vector3.UP, TAU * k / 16.0)
			var cp: Vector3 = c + dir * dist * float(di) + Vector3(0, h, 0)
			if absf(cp.z) > 6.2 or (absf(cp.z) > 4.1 and cp.y < 2.3) or cp.x < SliceSim.BULKHEAD_X + 0.7 or cp.x > SliceSim.X_MAX + 1.0 or (cp.x > SliceSim.X_MAX - 0.3 and cp.y < 2.3) or _cam_solid(cp, 0.4):
				continue
			var inside := false
			for bb in boxes:
				if (bb as AABB).has_point(cp):
					inside = true
			if inside or _cam_free(c + Vector3(0, h, 0), cp, 0.25) < 1.0:
				continue
			var sc: float = dir.dot(want) - absf(float(di) - 1.0) * 0.3
			if sc > bs:
				bs = sc; best = cp
		if bs > 0.3:
			break
	return best

func _deck_clamp(cp: Vector3) -> Vector3:
	cp.z = clampf(cp.z, -4.2, 4.2)
	cp.x = clampf(cp.x, SliceSim.BULKHEAD_X + 0.8, SliceSim.X_MAX - 0.3)
	return cp

func _foe_yaw(kind: String) -> float:
	for f in sim.foes:
		if f["kind"] == kind:
			return float(f["yaw"])
	return -PI * 0.5

## things that happen at set frames inside a cutscene (called once per sim step, so no frame is skipped)
func _cut_step() -> void:
	var cf := sim.cut_f
	match sim.cut:
		"cold_open":
			if cf == 12: _caption("c1", 3.0)
			if cf == 266: _caption("c2", 2.8)
			if cf == int(CO_LAND * 60.0):
				var land := Vector3(-1.0, 0, -0.4)
				fx.burst_chunks("plank", land + Vector3(0, 0.1, 0), 6, 2.5, 3.5, 1.6)
				fx.dust(land, 7, 1.5, 0.45, Fx.DUST, 0.9)
				fx.ring(land + Vector3(0, 0.05, 0), 0.3, 2.2, Fx.INKC, 0.35, false, 0.12)
				shake = maxf(shake, 0.35)
				_sfx("impact", 0.0); _sfx("crack", -3.0)
			if cf == int(CO_LAND * 60.0) + 40: _sfx("snarl", -6.0)
		"first_transform":
			if cf == 3: _caption("t2", 1.9)
		"alpha_intro":
			if cf == 10: _caption("a1", 2.9)
			if cf == 150: _sfx("snarl", -4.0)
			if cf == 210:
				var a := _foe_pos("alpha")
				fx.on_event({"type": "alpha_slam", "pos": a + SliceSim.fwd(_foe_yaw("alpha")) * 1.3}, sim)
				shake = maxf(shake, 0.4)
				_sfx("slam", 0.0); _sfx("drum", -3.0)
			if cf == 236: _caption("a2", 1.55)
		"alpha_down":
			var a := _foe_pos("alpha")
			for k in 3:
				if cf == 50 + k * 22:
					fx.on_event({"type": "coat_crack", "pos": a + Vector3(0, 0.4 + k * 0.2, 0)}, sim)
					_sfx("crack", -6.0 - k * 2.0)
			if cf == 100:
				fx.dust(a, 12, 2.0, 0.7, Fx.DUST, 1.2)
				_sfx("impact", -2.0)
			if cf == 150: _caption("a3", 2.4)

func _caption(line: String, secs: float) -> void:
	var rows := data.by_name("DT_Dialogue")
	if not rows.has(line):
		return
	var r = rows[line]
	hud.set_caption(r.speaker_name, r.text, secs)

# ------------------------------------------------------------------------------------------------ warm-up, glitch checks
## the first frames are black (the cold open fades in): show every effect mesh and both foe builds right in front
## of the camera for three frames, so their pipelines are compiled before they are first needed mid-fight
func _prewarm() -> void:
	if prewarm_f > 4 or fx == null:
		return
	prewarm_f += 1
	if prewarm_f == 1:
		var k := 0
		for kind in fx.meshes:
			for m in fx.meshes[kind]:
				for mat in [fx.stone_mat, fx.lac_mat]:
					var mi := MeshInstance3D.new()
					mi.mesh = m
					mi.material_override = mat
					cam.add_child(mi)
					mi.position = Vector3((k % 9 - 4) * 0.5, (k / 9 % 5 - 2) * 0.4, -4.0)
					warm.append(mi)
					k += 1
		alpha_rig.visible = true
		alpha_rig.global_position = cam.global_position + cam.global_transform.basis * Vector3(1.5, -1.0, -6.0)
		hud.begin_warm()
		# one of each effect card, tiny and see-through: their shaders are compiled now, not at the first hit
		var pc := cam.global_position + cam.global_transform.basis * Vector3(0, 0, -5)
		var faint := Color(0.2, 1.0, 0.5, 0.01)
		fx.card("dust", {"p": pc, "v": Vector3.ZERO, "size": 0.05, "col": faint, "life": 0.08, "seed": 0.0})
		fx.card("ring", {"p": pc, "r0": 0.01, "r1": 0.02, "col": faint, "life": 0.08, "glow": 1.0, "w": 0.002})
		fx.card("streak", {"p": pc, "dir": Vector3.RIGHT, "len": 0.02, "col": faint, "life": 0.08, "glow": 1.0, "w": 0.002})
		fx.card("line", {"a": pc, "b": pc + Vector3(0.02, 0, 0), "col": faint, "life": 0.08, "w": 0.002, "grow": 0.0, "glow": 1.0})
		cut_hound.visible = true
		cut_hound.global_position = cam.global_position + cam.global_transform.basis * Vector3(-1.5, -1.0, -6.0)
	elif prewarm_f == 2:
		# every move name the slice can paint, built now (in the browser build a title built mid-fight was a hitch)
		var specs: Array = [["b_S", 0.42], ["b_P2", 0.42], ["b_P3", 0.42], ["b_P4", 0.42], ["K", 0.5], ["b_P4", 0.8]]
		for k in TITLE_NAMES:
			specs.append([k, 1.0])
		for sp in specs:
			var ts := _title_spec(sp[0], sp[1])
			if str(ts[0]) != "":
				title.prebuild(ts[0], Color("#a8ff3e"), ts[1], sp[1])
		title.prebuild("BRAWNSTONE", Color("#a8ff3e"), Vector2(0.5, 0.42), 1.0)
		title.prebuild("JUNO", Color("#a8ff3e"), Vector2(0.5, 0.3), 1.05, false)
		boot_mark("titles")
		# and drawn once, nearly invisible, so the lettering's shader is compiled now
		title.modulate.a = 0.01
		title.show_title("FAULT SLAM", Color("#a8ff3e"), Vector2(0.52, 0.42), 1.0)
	elif prewarm_f == 4:
		title.t = -1.0
		title.modulate.a = 1.0
		hud.end_warm()
		for mi in warm:
			(mi as Node).queue_free()
		warm.clear()
		alpha_rig.visible = false

## character volumes for the camera checks: [centre, half extents, yaw] boxes in world space
func _bodies() -> Array:
	var out: Array = []
	var form: String = sim.pl["form"]
	var pr := brawn if form == "brawn" else juno
	if pr.visible:
		var he := Vector3(0.95, 1.6, 0.6) if form == "brawn" else Vector3(0.28, 0.85, 0.22)
		out.append(["player", pr.global_position + Vector3(0, he.y, 0), he, pr.rotation.y, pr])
	for id in foe_rigs:
		var r: Rig = foe_rigs[id]
		if not r.visible:
			continue
		var is_a := r == alpha_rig
		var he2 := Vector3(0.75, 1.15, 1.5) if is_a else Vector3(0.28, 0.5, 0.75)
		out.append(["alpha" if is_a else "hound", r.global_position + Vector3(0, he2.y, 0), he2, r.rotation.y, r])
	if cut_hound.visible:
		out.append(["hound", cut_hound.global_position + Vector3(0, 0.5, 0), Vector3(0.28, 0.5, 0.75), cut_hound.rotation.y, cut_hound])
	return out

func _flag(kind: String, detail: String) -> void:
	checks[kind] = int(checks.get(kind, 0)) + 1
	var key := kind + ":" + detail.get_slice(" ", 0)
	checks_by[key] = int(checks_by.get(key, 0)) + 1
	if int(checks_by[key]) <= 40:
		var line := "[check] %s frame=%d t=%.2f beat=%s cut=%s shot=%s %s" % [kind, sim.frame, t, sim.beat_name(), sim.cut, shot, detail]
		print(line)
		check_log.append(line)

## per-frame glitch checks (run with --auto --check): the camera inside the set or inside a body (or grazing one, so
## the near plane cuts it open), a camera pop (a jump or a snap turn that is not a shot change), HUD text running off
## screen or over other text, feet off the deck
func _check_frame() -> void:
	if prewarm_f <= 4:
		return
	var cp := cam.global_position
	var cf := -cam.global_transform.basis.z
	if _cam_solid(cp):
		_flag("cam_in_set", "pos=%s" % str(cp.snapped(Vector3.ONE * 0.01)))
	for r in _cam_rigs(true):
		if (r as Rig).near_fade > 0.95:
			continue
		for mi in (r as Rig).parts:
			if not mi.visible:
				continue
			var lp: Vector3 = mi.global_transform.affine_inverse() * cp
			if mi.get_aabb().grow(0.05).has_point(lp):
				_flag("cam_in_part", "%s/%s" % [(r as Rig).name, mi.get_parent().name])
				break
	for b in _bodies():
		var local: Vector3 = (cp - (b[1] as Vector3)).rotated(Vector3.UP, -float(b[3]))
		var he: Vector3 = b[2]
		var out := (local.abs() - he).max(Vector3.ZERO).length()
		var faded := (b[4] as Rig).near_fade > 0.95
		if out <= 0.0:
			# a body the lens passes through is allowed only while it is faded out (counted, not a glitch)
			if faded:
				_flag("near_fade_pass", "%s" % b[0])
			else:
				_flag("cam_in_body", "%s pos=%s" % [b[0], str(cp.snapped(Vector3.ONE * 0.01))])
		elif out < 0.12 and not faded:
			_flag("cam_grazing_body", "%s gap=%.2f" % [b[0], out])
	var prr := brawn if str(sim.pl["form"]) == "brawn" else juno
	if prr.visible and prr.near_fade > 0.3:
		_flag("player_faded", "%.2f" % prr.near_fade)
	# in play: the lens right over the player's head (looking down on him), or the player filling the frame
	if sim.cut == "" and prr.visible:
		var pp: Vector3 = sim.pl["pos"]
		var hd := Vector2(cp.x - pp.x, cp.z - pp.z).length()
		if hd < 1.6 and cp.y > pp.y + prr.height:
			_flag("cam_overhead", "hd=%.2f h=%.2f" % [hd, cp.y - pp.y])
		# (each posed part's own box: one world box round the whole rig swells under perspective and overstated it)
		var y0 := 1e9
		var y1 := -1e9
		var behind := false
		for mi in prr.parts:
			if not mi.visible:
				continue
			var ab: AABB = mi.get_aabb()
			for k in 8:
				var c: Vector3 = mi.global_transform * ab.get_endpoint(k)
				if cam.is_position_behind(c):
					behind = true
					break
				var y := cam.unproject_position(c).y
				y0 = minf(y0, y); y1 = maxf(y1, y)
		if not behind and y1 > y0:
			var vh := maxf(get_viewport().get_visible_rect().size.y, 1.0)
			var fill: float = (minf(y1, vh) - maxf(y0, 0.0)) / vh
			if fill > 0.62:
				_flag("player_fills_frame", "%.2f" % fill)
	if shot == last_shot and last_cam_fwd != Vector3.ZERO:
		var jump := cp.distance_to(last_cam_pos)
		var turn := rad_to_deg(cf.angle_to(last_cam_fwd))
		var lim := 0.5 + shake * 2.0
		if jump > lim:
			_flag("cam_pop", "moved %.2f m in one frame" % jump)
		if turn > 9.0 + shake * 40.0:
			_flag("cam_snap_turn", "turned %.1f deg in one frame" % turn)
	last_cam_pos = cp
	last_cam_fwd = cf
	last_shot = shot
	# HUD text
	var vs := hud.vsize()
	var rects: Array = []
	for l in hud.text_labels():
		var lb: Label = l
		if not lb.visible or lb.text == "":
			continue
		var rc: Rect2 = lb.get_meta("rect", Rect2(lb.position, lb.size))
		if rc.position.x < 0 or rc.position.y < 0 or rc.end.x > vs.x or rc.end.y > vs.y:
			_flag("text_off_screen", "%s rect=%s view=%s '%s'" % [lb.name, str(rc), str(vs), lb.text.left(40)])
		for o in rects:
			if (o[1] as Rect2).grow(-2.0).intersects(rc.grow(-2.0)):
				_flag("text_overlap", "%s over %s (%s / %s)" % [lb.name, o[0], str(rc), str(o[1])])
		rects.append([lb.name, rc])
	# the cold-open hound's paws on the deck once it has landed
	if cut_hound.visible and sim.cut == "cold_open" and float(sim.cut_f) / 60.0 > CO_LAND + 0.3:
		for leg in HOUND_LEGS:
			var lo2 := cut_hound.joint_low(leg[2])
			if absf(lo2) > 0.05:
				_flag("hound_paw_off_deck", "%s %.2f m" % [leg[2], lo2])
	# feet on the deck (the player, standing or walking; not in the hold, not mid-transformation)
	var form: String = sim.pl["form"]
	var pr := brawn if form == "brawn" else juno
	if sim.cut == "" and fall_t < 0.0 or (fall_t > 1.3):
		if pr.visible:
			var lo := pr.lowest() + pr.global_position.y
			if lo > 0.06:
				_flag("feet_floating", "%s %.2f m" % [form, lo])
			elif lo < -0.08:
				_flag("feet_sunk", "%s %.2f m" % [form, lo])

func _check_summary() -> void:
	var total := 0
	for k in checks:
		total += int(checks[k])
	print("[check] by label: %s" % str(checks_by))
	print("[check] summary frames=%d %s total=%d" % [sim.frame, str(checks), total])

# ------------------------------------------------------------------------------------------------ sound
func _build_audio() -> void:
	var defs := {"rain": "res://audio/rain.wav", "sea": "res://audio/sea.wav", "thunder": "res://audio/thunder.wav", "hum": "res://audio/hum.wav",
		"whoosh": "res://audio/whoosh.wav", "form": "res://audio/form.wav", "snarl": "res://audio/snarl.wav", "impact": "res://audio/impact.wav",
		"slam": "res://audio/slam.wav", "crack": "res://audio/crack.wav", "swish": "res://audio/swish.wav",
		"drum": "res://audio/vsco/bdrum_fff_1.ogg", "drone": "res://audio/vsco/trem_E1_v2_1.ogg"}
	for k in defs:
		if not ResourceLoader.exists(defs[k]):
			continue
		var st: AudioStream = load(defs[k])
		var ambient: bool = k in ["drone", "rain", "sea"]
		if st is AudioStreamOggVorbis and ambient:
			(st as AudioStreamOggVorbis).loop = true
		if st is AudioStreamWAV and ambient:
			# the beds are made seamless (tools/synth_audio.py); loop them in place, so there is no gap at the wrap
			var wv := st as AudioStreamWAV
			wv.loop_mode = AudioStreamWAV.LOOP_FORWARD
			wv.loop_begin = 0
			wv.loop_end = int(wv.get_length() * wv.mix_rate)
		# each one-shot gets three voices of its own: a new hit never changes the volume of one still ringing
		# (that jump is an audible click) and never cuts it off
		var voices: Array = []
		for v in (1 if ambient else 3):
			var p := AudioStreamPlayer.new()
			p.stream = st
			add_child(p)
			if ambient and not (st is AudioStreamOggVorbis or (st is AudioStreamWAV and (st as AudioStreamWAV).loop_mode != AudioStreamWAV.LOOP_DISABLED)):
				p.finished.connect(p.play)          # fallback if the import did not loop it
			voices.append(p)
		players[k] = {"voices": voices, "next": 0}
	for amb in [["rain", -6.0], ["sea", -8.0], ["drone", -17.0]]:
		if players.has(amb[0]):
			var p: AudioStreamPlayer = players[amb[0]]["voices"][0]
			p.volume_db = amb[1]
			p.play()

func _sfx(k: String, db: float) -> void:
	if not players.has(k):
		return
	var e: Dictionary = players[k]
	var voices: Array = e["voices"]
	var p: AudioStreamPlayer = voices[int(e["next"]) % voices.size()]
	e["next"] = int(e["next"]) + 1
	p.volume_db = db
	p.play()
