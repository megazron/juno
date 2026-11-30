## The test menu (cheat menu), as in the web version: type WEAVER on the title or in pause (or on a pad: LB, RB, LB,
## RB, View). It lists the slice's checkpoints; a jump starts the slice fresh and lets the autopilot PLAY to the
## checkpoint (Pilot.jump_to), so it lands in a state a player can reach. Not mentioned in the README.
class_name Cheats
extends RefCounted

const WORD := "WEAVER"
const PAD := [JOY_BUTTON_LEFT_SHOULDER, JOY_BUTTON_RIGHT_SHOULDER, JOY_BUTTON_LEFT_SHOULDER, JOY_BUTTON_RIGHT_SHOULDER, JOY_BUTTON_BACK]

static func typed(buffer: String) -> bool:
	return buffer.to_upper().ends_with(WORD)

static func pad_entered(seq: Array) -> bool:
	if seq.size() < PAD.size():
		return false
	return seq.slice(seq.size() - PAD.size()) == PAD

static func checkpoints() -> Array:
	var out: Array = []
	for b in SliceSim.BEATS:
		out.append([b, SliceSim.BEAT_LABEL[b]])
		if b == "transform":
			out.append(["cut:first_transform", "Cutscene: the first transformation"])
	return out
