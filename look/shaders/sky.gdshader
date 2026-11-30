// Storm sky: near-black, painted cloud strokes, a blood-red glow low on one side, lightning lifts the clouds.
shader_type sky;
uniform vec3 top_col : source_color = vec3(0.01, 0.025, 0.025);
uniform vec3 low_col : source_color = vec3(0.03, 0.09, 0.08);
uniform vec3 red_col : source_color = vec3(0.45, 0.03, 0.04);
uniform vec3 red_dir = vec3(-0.8, 0.12, -0.6);
uniform float flash = 0.0;
global uniform float ink_amount;
// The Compatibility renderer (browser build) hands colour uniforms over as written (sRGB); the desktop renderer
// converts them to linear first. lin_col() does that conversion there, so the colours match.
vec3 lin_col(vec3 c) {
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	c = max(c, vec3(0.0));
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
#else
	return c;
#endif
}

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y); }

void sky() {
	vec3 d = EYEDIR;
	float h = clamp(d.y, -0.2, 1.0);
	vec3 c = mix(lin_col(low_col), lin_col(top_col), smoothstep(0.0, 0.45, h));
	vec2 p = d.xz / max(d.y + 0.25, 0.08);
	float cl = vnoise(p * vec2(0.8, 3.0) + TIME * 0.01) * 0.55 + vnoise(p * vec2(2.0, 9.0) + 4.0) * 0.3 + vnoise(p * 6.0) * 0.15;
	float strokes = smoothstep(0.35, 0.75, cl);
	float rd = max(dot(normalize(d), normalize(red_dir)), 0.0);
	vec3 red = lin_col(red_col) * (pow(rd, 6.0) * 1.4 + pow(rd, 30.0) * 2.0) * (0.45 + strokes * 0.8);
	c = mix(c, c * 2.4 + vec3(0.0, 0.03, 0.02), strokes * 0.6);
	c += red;
	c += vec3(0.25, 0.45, 0.42) * flash * (0.3 + strokes);
	COLOR = c * (1.0 - step(0.5, ink_amount));
}
