// Faceted painterly surface. Mesh attributes come from look/facets.gd:
// COLOR.rgb = the facet's own colour (linear), COLOR.a = glow; UV = stroke coordinates on the facet plane (metres);
// UV2 = barycentric corner (edge highlight); CUSTOM0.xyz = rounded normal (rim).
shader_type spatial;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
render_mode cull_back, unshaded;
#else
render_mode cull_back;
#endif

#include "res://look/shaders/paint_common.gdshaderinc"

uniform float crack = 0.0;                         // glowing lacquer cracks (Gloss Hound)
uniform vec3 crack_color : source_color = vec3(0.85, 0.04, 0.07);
uniform float pulse = 0.0;                         // extra glow (thread light during the pull)
uniform float near_fade = 0.0;                     // 1 = the whole body dithered out (the lens is inside it)
uniform float near_px = 0.0;                       // pixels nearer the lens than this (metres) dither out

varying vec4 v_crease;
varying vec3 v_obj;

void vertex() {
	v_crease = CUSTOM1;
	v_obj = VERTEX;
	// the rounded normal (CUSTOM0); if a renderer hands back an empty attribute, the facet normal (never a NaN)
	vec3 rn = CUSTOM0.xyz;
	if (dot(rn, rn) < 1e-6) {
		rn = NORMAL;
	}
	v_sn = (MODELVIEW_MATRIX * vec4(rn, 0.0)).xyz;
}

void fragment() {
	// near fade: a body passing through the lens dissolves in a fine dither instead of the camera jumping round it
	float keep = 1.0 - near_fade;
	if (near_px > 0.0) {
		keep = min(keep, smoothstep(near_px * 0.35, near_px, length(VERTEX)));
	}
	if (keep < 0.999) {
		float ign = fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(0.06711056, 0.00583715))));
		if (keep <= ign) {
			discard;
		}
	}
	float s = strokes(UV * stroke_scale);
	v_stroke = s;
	v_sheen_n = normalize(v_sn);
	v_camd = length(VERTEX);
	vec3 base = COLOR.rgb;
	ALBEDO = paint_albedo(base, s);
	ROUGHNESS = 1.0;
	SPECULAR = 0.0;
	vec3 b = vec3(UV2.x, UV2.y, 1.0 - UV2.x - UV2.y);
	// only convex creases between facets (v_crease), never the triangulation inside a facet
	vec3 bb = mix(vec3(1.0), b, step(vec3(0.5), v_crease.xyz));
	float e = min(bb.x, min(bb.y, bb.z));
	float fw = max(fwidth(e), 1e-5);
	v_edge = (1.0 - smoothstep(fw * 0.4, fw * 1.2, e)) * v_crease.w;
	vec3 em = lin_col(rim_color) * rim_mask(normalize(v_sn), VIEW, VIEW_MATRIX, NORMAL) * rim_strength;
	em += base * COLOR.a * glow_strength * (1.0 + pulse);
	if (crack > 0.0) {
		// a few long branching cracks in the part's own space (continuous across facets, not a dash per facet),
		// anti-aliased to at least a pixel and faded out where they would be thinner than a pixel (no speckle at range)
		vec3 q3 = v_obj * 2.0;
		float r1 = abs(vnoise(q3.xz + vec2(q3.y * 0.71, -q3.y * 0.53)) - 0.5);
		float r2 = abs(vnoise(q3.zy * 1.37 + vec2(q3.x * 0.6, 9.1)) - 0.5);
		float w1 = max(fwidth(r1), 1e-4), w2 = max(fwidth(r2), 1e-4);
		float c1 = 1.0 - smoothstep(0.008, 0.008 + w1 * 1.5, r1);
		float c2 = 1.0 - smoothstep(0.006, 0.006 + w2 * 1.5, r2);
		float px = length(fwidth(q3));
		float near_k = 1.0 - smoothstep(0.05, 0.16, px);
		float c = max(c1, c2 * 0.6) * smoothstep(0.45, 0.65, vnoise(q3.xy * 0.5 + 3.0)) * near_k;
		em += lin_col(crack_color) * c * crack;
	}
	EMISSION = (calib & 2) != 0 ? vec3(0.0) : em;
	if (shade_debug == 1) {
		EMISSION = COLOR.rgb;          // the vertex colour as it arrives
		ALBEDO = vec3(0.0);
	}
	if (shade_debug == 2) {
		EMISSION = normalize(v_sn) * 0.5 + 0.5;   // the rounded normal as it arrives
		ALBEDO = vec3(0.0);
	}
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	float band_c;
	vec3 shaded = compat_shade(ALBEDO, NORMAL, VIEW, VIEW_MATRIX, INV_VIEW_MATRIX, VERTEX, band_c) + EMISSION;
	ALBEDO = compat_haze(shaded, (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, INV_VIEW_MATRIX[3].xyz, length(VERTEX), TIME);
	if (ink_amount > 0.5) {
		ALBEDO = ink_subject ? vec3(1.0, band_c, step(0.05, COLOR.a)) : vec3(0.0);
	}
	if (shade_debug == 8) {
		ALBEDO = mat_tag;
	}
#else
	if (shade_debug == 8) {
		ALBEDO = vec3(0.0);
		EMISSION = mat_tag;
	}
	if (ink_amount > 0.5) {
		// ID buffer for the ink frame: subject R = 1, light band in G (from light()), glow in B; everything else black
		ALBEDO = ink_subject ? vec3(0.0, 1.0, 0.0) : vec3(0.0);
		EMISSION = ink_subject ? vec3(1.0, 0.0, step(0.05, COLOR.a)) : vec3(0.0);
	}
#endif
}
