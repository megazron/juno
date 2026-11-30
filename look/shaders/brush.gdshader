// Dry brush for the brush-lettered title: streaks of bare paper where the paint runs out, ragged edges,
// and the diagonal cut (each half keeps its own side of the cut line).
shader_type canvas_item;
uniform float side = 1.0;
uniform vec2 cut_c = vec2(960.0, 480.0);
uniform vec2 cut_u = vec2(1.0, 0.0);
uniform float sep = 0.0;
uniform float wipe_x = 4000.0;
uniform float alpha = 1.0;
uniform float flash = 0.0;
varying vec2 v_pos;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y); }
void vertex() {
	v_pos = VERTEX;   // the Control covers the screen at the origin: local = screen pixels
}
void fragment() {
	vec2 uv = UV;
	float a = COLOR.a * alpha;
	if (uv.x > 0.0 || uv.y > 0.0) {
		// bristle grooves run the length of the stroke; they open into bare paper as the brush runs dry
		float dry = smoothstep(0.35, 1.0, uv.x) + smoothstep(0.08, 0.0, uv.x) * 0.15;
		float groove = vnoise(vec2(uv.y * 34.0 + 3.1, uv.x * 1.2)) * 0.7 + vnoise(vec2(uv.y * 90.0, uv.x * 3.0)) * 0.3;
		a *= 1.0 - step(groove, dry * 0.7);
		// value inside the paint: pooled and darker where it landed, lighter along the grooves
		float pool = smoothstep(0.14, 0.0, uv.x);
		COLOR.rgb *= mix(0.78, 1.08, groove) * (1.0 - pool * 0.18);
		float edge = abs(uv.y - 0.5) * 2.0;
		float rag = vnoise(vec2(uv.x * 55.0, uv.y * 3.0 + 7.0));
		a *= 1.0 - smoothstep(0.86 + rag * 0.12, 0.98 + rag * 0.02, edge);
	}
	vec2 fc = v_pos;
	vec2 nrm = vec2(-cut_u.y, cut_u.x);
	float sd = dot(fc - cut_c - (cut_u * sep * side + nrm * side * sep * 0.15), nrm) * side;
	if (sd < 0.0) a = 0.0;
	if (fc.x > wipe_x) a = 0.0;
	COLOR = vec4(COLOR.rgb, a);
}
