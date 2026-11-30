## Keyboard + mouse and gamepad, set up in code (no editor input map needed). Builds the sim's input frame: the move
## stick turned into world space by the camera's yaw, presses as one-frame edges, Fortress as a hold.
##   Keyboard/mouse: WASD move, mouse camera, LMB light, RMB heavy, E Thread Pull / Fault Slam, Q Trip Line /
##     Masonry Hurl, hold R Spindle Shield / Fortress, F Gate Charge, Shift or Space dodge, 1 BRAWNSTONE, 0 Juno,
##     Esc pause, Enter skip a cutscene.
##   Gamepad: left stick move, right stick camera, X light, Y heavy, B special, RB hurl, hold LB guard, RT charge,
##     A dodge, D-pad up BRAWNSTONE, D-pad down Juno, Start pause (and skips a cutscene), A skips too.
class_name Controls
extends RefCounted

const ACTIONS := {
	"mv_left": [KEY_A, KEY_LEFT], "mv_right": [KEY_D, KEY_RIGHT], "mv_fwd": [KEY_W, KEY_UP], "mv_back": [KEY_S, KEY_DOWN],
	"light": [KEY_J], "heavy": [KEY_K], "special": [KEY_E], "hurl": [KEY_Q], "fortress": [KEY_R], "charge": [KEY_F],
	"dodge": [KEY_SHIFT, KEY_SPACE], "form_brawn": [KEY_1], "form_juno": [KEY_0], "pause": [KEY_ESCAPE], "skip": [KEY_ENTER],
}
const MOUSE := {"light": MOUSE_BUTTON_LEFT, "heavy": MOUSE_BUTTON_RIGHT}
const PAD := {"light": JOY_BUTTON_X, "heavy": JOY_BUTTON_Y, "special": JOY_BUTTON_B, "hurl": JOY_BUTTON_RIGHT_SHOULDER,
	"fortress": JOY_BUTTON_LEFT_SHOULDER, "dodge": JOY_BUTTON_A, "form_brawn": JOY_BUTTON_DPAD_UP, "form_juno": JOY_BUTTON_DPAD_DOWN,
	"pause": JOY_BUTTON_START, "skip": JOY_BUTTON_A}
const PAD_AXES := {"mv_left": [JOY_AXIS_LEFT_X, -1.0], "mv_right": [JOY_AXIS_LEFT_X, 1.0], "mv_fwd": [JOY_AXIS_LEFT_Y, -1.0],
	"mv_back": [JOY_AXIS_LEFT_Y, 1.0], "cam_left": [JOY_AXIS_RIGHT_X, -1.0], "cam_right": [JOY_AXIS_RIGHT_X, 1.0],
	"cam_up": [JOY_AXIS_RIGHT_Y, -1.0], "cam_down": [JOY_AXIS_RIGHT_Y, 1.0], "charge": [JOY_AXIS_TRIGGER_RIGHT, 1.0]}

var pad_used := false
var mouse_delta := Vector2.ZERO

static func setup() -> void:
	var names: Array = ACTIONS.keys() + PAD_AXES.keys()
	for a in names:
		if InputMap.has_action(a):
			InputMap.erase_action(a)
		InputMap.add_action(a, 0.25)
	for a in ACTIONS:
		for k in ACTIONS[a]:
			var e := InputEventKey.new()
			e.physical_keycode = k
			InputMap.action_add_event(a, e)
	for a in MOUSE:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE[a]
		InputMap.action_add_event(a, e)
	for a in PAD:
		var e := InputEventJoypadButton.new()
		e.button_index = PAD[a]
		InputMap.action_add_event(a, e)
	for a in PAD_AXES:
		var e := InputEventJoypadMotion.new()
		e.axis = PAD_AXES[a][0]
		e.axis_value = PAD_AXES[a][1]
		InputMap.action_add_event(a, e)

func note_event(e: InputEvent) -> void:
	if e is InputEventJoypadButton or (e is InputEventJoypadMotion and absf((e as InputEventJoypadMotion).axis_value) > 0.3):
		pad_used = true
	elif e is InputEventKey or e is InputEventMouseButton:
		pad_used = false
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		mouse_delta += (e as InputEventMouseMotion).relative

## the camera turn this frame (radians): mouse plus right stick
func cam_turn(dt: float) -> Vector2:
	var m := mouse_delta * 0.0035
	mouse_delta = Vector2.ZERO
	var s := Input.get_vector("cam_left", "cam_right", "cam_up", "cam_down")
	return m + s * 2.6 * dt

## presses accumulate between sim steps (a press is never lost when the render rate and the 60 Hz sim differ)
var pressed := {}

func poll_presses() -> void:
	for a in ["light", "heavy", "special", "hurl", "charge", "dodge", "skip"]:
		if Input.is_action_just_pressed(a):
			pressed[a] = true
	if Input.is_action_just_pressed("form_brawn"):
		pressed["form"] = 1
	if Input.is_action_just_pressed("form_juno"):
		pressed["form"] = 0

func frame(cam_yaw: float) -> Dictionary:
	var i := Pilot.blank()
	var v := Input.get_vector("mv_left", "mv_right", "mv_back", "mv_fwd")
	# camera forward = (sin yaw, cos yaw); right = (-cos yaw, sin yaw)
	var f := Vector2(sin(cam_yaw), cos(cam_yaw))
	var r := Vector2(-cos(cam_yaw), sin(cam_yaw))
	i["move"] = (f * v.y + r * v.x).limit_length(1.0)
	for k in pressed:
		i[k] = pressed[k]
	i["fortress"] = Input.is_action_pressed("fortress")
	pressed.clear()
	return i

## the key or button name for a prompt
func key(action: String) -> String:
	if pad_used:
		return {"light": "X", "heavy": "Y", "special": "B", "hurl": "RB", "fortress": "hold LB", "charge": "RT", "dodge": "A",
			"form_brawn": "D-pad up", "form_juno": "D-pad down", "pause": "Start"}.get(action, action)
	return {"light": "LMB", "heavy": "RMB", "special": "E", "hurl": "Q", "fortress": "hold R", "charge": "F", "dodge": "Shift",
		"form_brawn": "1", "form_juno": "0", "pause": "Esc"}.get(action, action)
