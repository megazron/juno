// Shared painterly lighting: one key light cut into 3 soft-edged bands, every other light a soft fill,
// a lit-edge highlight on facets, a thin constant-width rim on the side away from the key, painted stroke break-up.
// Used by facet.gdshader (characters, set pieces, debris) and sea.gdshader.

uniform float stroke_amt = 0.32;      // value swing of the painted strokes
uniform float stroke_scale = 3.0;     // strokes per metre
uniform float hue_shift = 0.12;       // warm highs / cool lows inside one material
uniform vec3 rim_color : source_color = vec3(1.0, 0.1, 0.32);
uniform float rim_px = 0.85;           // rim width in pixels (constant on screen)
uniform float rim_strength = 2.2;
uniform float edge_strength = 0.9;    // facet lit-edge highlight
uniform float glow_strength = 5.0;    // COLOR.a * this = emission (eyes, crystal veins, thread)
uniform float band_soft = 0.045;      // softness of the band edges (in N.L)
uniform float mid_value = 0.34;       // the middle band's value
uniform float sheen = 0.0;            // wet / lacquer highlight band
uniform vec3 lit_tint : source_color = vec3(1.0, 0.97, 0.9);
uniform float fill_k = 0.5;
uniform float band_round = 0.0;       // 0 = bands follow each facet; >0 bands follow the rounded body (big light shapes)
uniform bool ink_subject = false;     // characters, debris, shards: drawn as the subject in the ink impact frame

global uniform vec3 key_dir;          // world direction TO the key light
global uniform float ink_amount;      // 0..1 during an ink impact frame

varying float v_stroke;
varying float v_edge;
varying vec3 v_sn;                     // smooth (rounded) normal in view space, for the rim
varying vec3 v_sheen_n;                // the rounded normal handed to light(): the wet/lacquer streak runs across facets

float hash12(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * 0.1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
// brush strokes: overlapping flat-brush dabs (long along x = the facet's brush direction, narrow along y), each with
// its own value and ragged bristle edges, over a soft underpainting; the top dab wins, so strokes read as strokes
float strokes(vec2 uv) {
	float under = vnoise(uv * vec2(0.35, 2.2) + 7.3) * 0.6 + vnoise(uv * vec2(0.9, 6.5)) * 0.4;
	vec2 q = uv * vec2(1.0, 3.2);                  // cells: dabs are ~3x longer than wide
	vec2 g = floor(q);
	float best = -1.0;
	float val = under;
	for (int y = -1; y <= 1; y++) {
		for (int x = -1; x <= 1; x++) {
			vec2 c = g + vec2(float(x), float(y));
			float h1 = hash12(c), h2 = hash12(c + 17.1), h3 = hash12(c + 41.7), h4 = hash12(c + 73.3);
			vec2 d = q - (c + vec2(h1, h2));
			d.y /= 3.2;                            // back to stroke units
			float a = (h3 - 0.5) * 0.45;
			vec2 r = vec2(cos(a) * d.x + sin(a) * d.y, -sin(a) * d.x + cos(a) * d.y);
			vec2 sz = vec2(0.55 + h4 * 0.5, 0.11 + h1 * 0.07);
			float e = length(r / sz);
			float bristle = vnoise(vec2(r.x * 2.0 + h3 * 9.0, r.y * 90.0));
			float tail = smoothstep(0.2, 1.0, r.x / sz.x) * 0.35;   // dry end of the stroke
			float m = step(e + bristle * 0.22 + tail * bristle, 0.95);
			float pri = h4 * 0.6 + h2 * 0.4;
			if (m > 0.5 && pri > best) {
				best = pri;
				val = mix(under, hash12(c + 5.5), 0.75) + (bristle - 0.5) * 0.18;
			}
		}
	}
	return clamp(val, 0.0, 1.0);
}
vec3 paint_albedo(vec3 base, float s) {
	vec3 c = base * (1.0 + (s - 0.5) * 2.0 * stroke_amt);
	float hi = clamp((s - 0.5) * 2.0, 0.0, 1.0), lo = clamp((0.5 - s) * 2.0, 0.0, 1.0);
	c = mix(c, c * vec3(1.18, 1.02, 0.82), hi * hue_shift * 3.0);
	c = mix(c, c * vec3(0.78, 1.0, 1.2), lo * hue_shift * 3.0);
	return max(c, vec3(0.0));
}
// thin rim on the silhouette, away from the key light; width held in pixels with fwidth
float rim_mask(vec3 sn, vec3 view, mat4 view_m, vec3 fn) {
	float sv = dot(sn, view);
	float f = 1.0 - clamp(sv, 0.0, 1.0);
	float dpx = (1.0 - f) / max(fwidth(f), 1e-4);
	float rim = 1.0 - smoothstep(rim_px * 0.5, rim_px * 1.5, dpx);
	vec3 kv = (view_m * vec4(key_dir, 0.0)).xyz;
	vec2 away = -normalize(kv.xy + vec2(1e-4, 0.0));
	float side = smoothstep(-0.3, 0.3, dot(normalize(sn.xy + vec2(1e-5, 0.0)), away));
	// a low-poly facet can face the camera while its rounded normal already faces away: no rim there (no flooding)
	return rim * side * smoothstep(-0.12, 0.0, sv) * (1.0 - smoothstep(0.25, 0.55, dot(fn, view)));
}

void light() {
	vec3 bn = normalize(mix(NORMAL, normalize(v_sheen_n), band_round));
	float ndl = dot(bn, LIGHT);
	float e = (v_stroke - 0.5) * 0.22;                     // stroke-ragged band edges
	float sh = smoothstep(0.3, 0.7, ATTENUATION);           // shadow joins the dark band
	float b1 = smoothstep(-0.08 + e - band_soft, -0.08 + e + band_soft, ndl) * sh;
	float b2 = smoothstep(0.42 + e - band_soft, 0.42 + e + band_soft, ndl) * sh;
	float v = mix(mix(0.0, mid_value, b1), 1.0, b2);
	if (ink_amount > 0.5) {
		// the ink impact frame reads an ID buffer: subject pixels carry their light band in green (see post.gdshader)
		if (ink_subject && LIGHT_IS_DIRECTIONAL) {
			DIFFUSE_LIGHT += vec3(clamp(v + v_edge * b1 * 0.6, 0.0, 1.0));
		}
	} else if (LIGHT_IS_DIRECTIONAL) {
		DIFFUSE_LIGHT += LIGHT_COLOR / PI * v * lit_tint;
		SPECULAR_LIGHT += LIGHT_COLOR / PI * v_edge * b1 * edge_strength;
		if (sheen > 0.0) {
			vec3 h = normalize(LIGHT + VIEW);
			float sp = dot(normalize(v_sheen_n), h) + (v_stroke - 0.5) * 0.04;
			SPECULAR_LIGHT += LIGHT_COLOR / PI * smoothstep(0.992, 0.996, sp) * sheen * sh;
		}
	} else {
		DIFFUSE_LIGHT += LIGHT_COLOR / PI * ATTENUATION * smoothstep(-0.1, 0.6, dot(NORMAL, LIGHT)) * fill_k;
		if (sheen > 0.0) {
			vec3 h = normalize(LIGHT + VIEW);
			SPECULAR_LIGHT += LIGHT_COLOR / PI * ATTENUATION * smoothstep(0.992, 0.996, dot(normalize(v_sheen_n), h)) * sheen * 0.5;
		}
	}
}
