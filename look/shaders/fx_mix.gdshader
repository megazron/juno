// Alpha-blended effect cards (dust, grit, ink spark strokes, rings). Painted: each card is a ragged dab, not a soft blob.
// Drawn after the post pass, like the glow strands; hidden during ink impact frames.
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y); }
void fragment() {
	// UV2.x: 0 = a strip (edges along UV.y), 1 = a round dab (radial from the centre)
	float d = UV2.x > 0.5 ? length(UV - 0.5) * 2.0 : abs(UV.y - 0.5) * 2.0;
	float rag = vnoise(UV * vec2(9.0, 5.0) + UV2.y * 17.0) * 0.45;
	float a = 1.0 - step(0.98 - rag, d);
	// the card colours are written as sRGB; the desktop renderer takes a vertex colour as linear light, which turned the
	// near-black spray (0.055) into flat grey cut-outs over the characters. The browser renderer keeps sRGB as is.
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	ALBEDO = COLOR.rgb;
#else
	vec3 c = max(COLOR.rgb, vec3(0.0));
	ALBEDO = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
#endif
	ALPHA = COLOR.a * a;
}
