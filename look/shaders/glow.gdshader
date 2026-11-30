// Additive glow strands and sparks (thread light, embers). Drawn after the post pass.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform vec4 col : source_color = vec4(0.2, 1.0, 0.55, 1.0);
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
uniform float energy = 3.0;
void fragment() {
	float edge = 1.0 - abs(UV.y - 0.5) * 2.0;
	ALBEDO = lin_col(col.rgb) * energy * COLOR.rgb;
	ALPHA = col.a * smoothstep(0.0, 0.6, edge) * COLOR.a;
}
