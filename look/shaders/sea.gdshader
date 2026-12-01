// Faceted storm sea: vertex swell, flat facets from screen derivatives, painted strokes, wet sheen bands, pale crests.
shader_type spatial;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
render_mode cull_disabled, unshaded;
#else
render_mode cull_disabled;
#endif
#include "res://look/shaders/paint_common.gdshaderinc"
uniform vec3 deep : source_color = vec3(0.01, 0.045, 0.045);
uniform vec3 crest : source_color = vec3(0.12, 0.3, 0.27);
varying vec3 v_w;
float wave(vec2 p, float t) {
	return sin(p.x * 0.21 + t * 0.9) * 0.55 + sin(p.y * 0.17 - t * 0.7 + p.x * 0.05) * 0.45
		+ sin((p.x + p.y) * 0.53 + t * 1.6) * 0.18 + sin((p.x - p.y * 0.4) * 1.1 - t * 2.1) * 0.06;
}
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	VERTEX.y += wave(w.xz, TIME) * 0.9;
	v_w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_sn = (MODELVIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
}
void fragment() {
	vec3 n = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
	if (dot(n, VIEW) < 0.0) n = -n;
	NORMAL = n;
	float s = strokes(v_w.xz * 0.6);
	v_stroke = s;
	v_sheen_n = n;
	v_edge = 0.0;
	v_camd = length(VERTEX);
	float c = smoothstep(0.5, 1.1, v_w.y) * smoothstep(0.4, 0.8, s);
	ALBEDO = paint_albedo(mix(lin_col(deep), lin_col(crest), c), s);
	ROUGHNESS = 1.0;
	SPECULAR = 0.0;
	EMISSION = vec3(0.0);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	float band_c;
	ALBEDO = compat_haze(compat_shade(ALBEDO, NORMAL, VIEW, VIEW_MATRIX, INV_VIEW_MATRIX, VERTEX, band_c), (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, INV_VIEW_MATRIX[3].xyz, length(VERTEX), TIME);
	if (shade_debug == 8) { ALBEDO = mat_tag; }
#else
	if (shade_debug == 8) { ALBEDO = vec3(0.0); EMISSION = mat_tag; }
#endif
	if (ink_amount > 0.5) { ALBEDO = vec3(0.0); }
}
