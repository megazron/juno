// Rain streaks (a MultiMesh of thin quads) wrapped in a box that follows the camera. Drawn after the post pass.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform vec3 box = vec3(26.0, 14.0, 26.0);
uniform vec3 cam_pos = vec3(0.0);
uniform vec3 wind = vec3(1.6, -16.0, 0.6);
uniform vec4 tint : source_color = vec4(0.55, 0.75, 0.7, 0.16);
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
uniform float hide = 0.0;
uniform float freeze_t = -1.0;
varying float v_a;
void vertex() {
	vec3 seed = INSTANCE_CUSTOM.xyz;          // 0..1
	float t = freeze_t >= 0.0 ? freeze_t : TIME;
	vec3 p = seed * box + wind * t * (0.8 + INSTANCE_CUSTOM.w * 0.4);
	p = mod(p - cam_pos + box * 0.5, box) + cam_pos - box * 0.5;
	vec3 dir = normalize(wind);
	vec3 side = normalize(cross(dir, (INV_VIEW_MATRIX * vec4(0.0, 0.0, 1.0, 0.0)).xyz));
	vec3 v = p + dir * VERTEX.y * 0.55 + side * VERTEX.x * 0.012;
	VERTEX = (inverse(MODEL_MATRIX) * vec4(v, 1.0)).xyz;
	float dcam = length(v - cam_pos);
	v_a = smoothstep(0.6, 2.0, dcam) * (1.0 - smoothstep(8.0, 13.0, dcam));
}
void fragment() {
	ALBEDO = lin_col(tint.rgb);
	ALPHA = tint.a * v_a * (1.0 - hide);
}
