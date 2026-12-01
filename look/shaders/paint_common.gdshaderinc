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
uniform float sheen_graze = 0.0;      // 1 = a wet floor: the sheen only at grazing angles and away from the lens
uniform vec3 lit_tint : source_color = vec3(1.0, 0.97, 0.9);
uniform float fill_k = 0.5;
uniform float band_round = 0.0;       // 0 = bands follow each facet; >0 bands follow the rounded body (big light shapes)
uniform bool ink_subject = false;     // characters, debris, shards: drawn as the subject in the ink impact frame

global uniform vec3 key_dir;          // world direction TO the key light
global uniform float ink_amount;      // 0..1 during an ink impact frame
global uniform vec3 key_col;          // the key light's colour times its energy (set every frame by the director)
global uniform vec3 amb_col;          // the ambient light colour
// the deck lamps for the browser build's own shading: position + range, colour times energy (linear)
global uniform vec4 omni_p0; global uniform vec4 omni_p1; global uniform vec4 omni_p2; global uniform vec4 omni_p3; global uniform vec4 omni_p4;
global uniform vec3 omni_c0; global uniform vec3 omni_c1; global uniform vec3 omni_c2; global uniform vec3 omni_c3; global uniform vec3 omni_c4;
global uniform int shade_debug;       // renderer diagnosis (0 = off): 3 flat 1, 4 band value, 5 light colour, 6 attenuation, 7 no key, 8 material tag
global uniform int calib;             // calibration renders (bits): 1 no per-surface haze (browser build), 2 no emission, 4 no browser cast shadows
// the browser build's own shading: gains on the key light, the ambient and the lamps, and on the facet edges, fitted
// per material against the desktop renderer over many frame pairs (tools/calib_fit.py); set from look/characters.gd
uniform vec3 compat_gain = vec3(1.6, 2.0, 4.0);
uniform float compat_edge = 0.3;
uniform vec3 mat_tag = vec3(0.0);     // a flat colour per material for the calibration's material masks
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

varying float v_stroke;
varying float v_edge;
varying vec3 v_sn;                     // smooth (rounded) normal in view space, for the rim
varying vec3 v_sheen_n;                // the rounded normal handed to light(): the wet/lacquer streak runs across facets
varying float v_camd;                  // distance from the lens (metres), for the wet-floor sheen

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
	}
	// a wet deck mirrors the key light only at a low angle and some way off; seen from above, right under the lens,
	// the mirror spot of the key light (and the lamps) made bright white blotches near the camera
	float sk = sheen;
	if (sheen_graze > 0.0) {
		float graze = smoothstep(0.72, 0.9, 1.0 - max(dot(NORMAL, VIEW), 0.0));
		sk *= mix(1.0, graze * smoothstep(4.0, 9.0, v_camd), sheen_graze);
	}
	if (shade_debug >= 3) {
		if (LIGHT_IS_DIRECTIONAL) {
			if (shade_debug == 3) DIFFUSE_LIGHT += vec3(1.0);
			if (shade_debug == 4) DIFFUSE_LIGHT += vec3(v);
			if (shade_debug == 5) DIFFUSE_LIGHT += LIGHT_COLOR * 0.3;
			if (shade_debug == 6) DIFFUSE_LIGHT += vec3(ATTENUATION);
		} else if (shade_debug == 7) {
			DIFFUSE_LIGHT += LIGHT_COLOR / PI * ATTENUATION * smoothstep(-0.1, 0.6, dot(NORMAL, LIGHT)) * fill_k;
		}
	} else if (ink_amount > 0.5) {
	} else if (LIGHT_IS_DIRECTIONAL) {
		DIFFUSE_LIGHT += LIGHT_COLOR / PI * v * lit_tint;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
		// the browser renderer adds the shadowed key light in its own pass and the facet edges came out much
		// stronger there (white wire lines over dark bodies): they are held back to match the desktop look
		SPECULAR_LIGHT += LIGHT_COLOR / PI * v_edge * b1 * edge_strength * 0.4;
#else
		SPECULAR_LIGHT += LIGHT_COLOR / PI * v_edge * b1 * edge_strength;
#endif
		if (sk > 0.0) {
			vec3 h = normalize(LIGHT + VIEW);
			float sp = dot(normalize(v_sheen_n), h) + (v_stroke - 0.5) * 0.04;
			SPECULAR_LIGHT += LIGHT_COLOR / PI * smoothstep(0.992, 0.996, sp) * sk * sh;
		}
	} else {
		DIFFUSE_LIGHT += LIGHT_COLOR / PI * ATTENUATION * smoothstep(-0.1, 0.6, dot(NORMAL, LIGHT)) * fill_k;
		if (sk > 0.0) {
			vec3 h = normalize(LIGHT + VIEW);
			SPECULAR_LIGHT += LIGHT_COLOR / PI * ATTENUATION * smoothstep(0.992, 0.996, dot(normalize(v_sheen_n), h)) * sk * 0.5;
		}
	}
}

#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
// The browser build (Compatibility renderer) shades these surfaces itself, unshaded, from the one key light: its
// light passes left the bands near black with only the facet edges lit (and every light pass is another shader to
// compile and another draw). Same bands, edges, rim and glow as light() above; no cast shadow, the lamps left out.
// one lamp as a soft fill, the same falloff as the engine's omni light (range window, inverse power decay 1.2)
vec3 compat_omni(vec4 lp, vec3 lc, vec3 wp, vec3 wn) {
	vec3 d = lp.xyz - wp;
	float dist = length(d);
	float nd = dist / lp.w;
	nd *= nd; nd *= nd;
	nd = max(1.0 - nd, 0.0);
	nd *= nd;
	float att = nd * pow(max(dist, 0.0001), -1.2);
	return lc * att * smoothstep(-0.1, 0.6, dot(wn, d / max(dist, 1e-4))) * fill_k;
}
// cast shadows for the browser build (it has no shadow map there): the set's big blocks as boxes (containers, winch,
// bulkhead, bulwarks), the characters as upright capsules from their posed boxes; each a ray test toward the key
// light, softened by how deep the ray runs through the block, plus a contact darkening right under each character
uniform vec4 sh_min[12];
uniform vec4 sh_max[12];
uniform int sh_n = 0;
uniform vec4 sh_cap[6];               // xyz = foot of the body, w = radius
uniform vec4 sh_caph[6];              // x = height, y = strength
uniform int sh_cn = 0;
vec2 compat_shadow(vec3 wp, vec3 L) {
	float sh = 0.0;
	vec3 o = wp + L * 0.03;
	vec3 inv = 1.0 / (L + vec3(1e-5));
	for (int i = 0; i < 12; i++) {
		if (i >= sh_n) break;
		vec3 t0 = (sh_min[i].xyz - o) * inv;
		vec3 t1 = (sh_max[i].xyz - o) * inv;
		vec3 tn = min(t0, t1), tf = max(t0, t1);
		float a = max(max(tn.x, tn.y), max(tn.z, 0.0));
		float b = min(tf.x, min(tf.y, tf.z));
		sh = max(sh, smoothstep(0.0, 0.3, b - a));
	}
	float ao = 1.0;
	vec2 kxz = L.xz / max(L.y, 0.05);
	for (int i = 0; i < 6; i++) {
		if (i >= sh_cn) break;
		vec3 f = sh_cap[i].xyz;
		float r = sh_cap[i].w;
		float y0 = max(wp.y, f.y), y1 = f.y + sh_caph[i].x;
		if (y1 > y0) {
			vec2 q0 = wp.xz + kxz * (y0 - wp.y), q1 = wp.xz + kxz * (y1 - wp.y);
			vec2 sg = q1 - q0;
			float u = clamp(dot(f.xz - q0, sg) / max(dot(sg, sg), 1e-5), 0.0, 1.0);
			float d = length(q0 + sg * u - f.xz);
			sh = max(sh, (1.0 - smoothstep(r * 0.55, r * 1.25, d)) * sh_caph[i].y);
		}
		float near = (1.0 - smoothstep(0.0, r * 1.6, length(wp.xz - f.xz))) * (1.0 - smoothstep(0.0, 0.35, wp.y - f.y));
		ao = min(ao, 1.0 - near * 0.55);
	}
	return vec2(1.0 - sh, ao);
}
// the post pass's layered haze, done per surface in the browser build (its depth read is not to be trusted there)
vec3 compat_haze(vec3 c, vec3 wp, vec3 cam, float dist, float t) {
	if ((calib & 1) != 0) {
		return c;
	}
	float drift = vnoise(wp.xz * 0.06 + vec2(t * 0.05, t * 0.02)) * 0.6 + vnoise(wp.xz * 0.21 - t * 0.08) * 0.4;
	float h_near = smoothstep(7.0, 22.0, dist) * 0.24;
	float h_mid = smoothstep(18.0, 60.0, dist) * 0.24;
	float h_far = smoothstep(35.0, 110.0, dist) * 0.55;
	float mist = (1.0 - smoothstep(-1.0, 2.2, wp.y)) * smoothstep(4.0, 30.0, dist) * 0.35;
	float haze = clamp((h_near + h_mid + h_far + mist) * (0.75 + 0.5 * drift), 0.0, 0.86);
	haze *= 1.0 - smoothstep(1.2, 4.0, dot(c, vec3(0.2126, 0.7152, 0.0722))) * 0.8;
	vec3 hc = mix(lin_col(vec3(0.035, 0.085, 0.078)), lin_col(vec3(0.11, 0.19, 0.18)), smoothstep(10.0, 120.0, dist));
	vec3 ray = normalize(wp - cam);
	float redk = pow(max(dot(ray, normalize(vec3(-0.8, 0.12, -0.6))), 0.0), 3.0) * smoothstep(20.0, 120.0, dist);
	hc = mix(hc, lin_col(vec3(0.32, 0.035, 0.045)), redk * 0.55);
	return mix(c, hc, haze);
}
vec3 compat_shade(vec3 albedo, vec3 n, vec3 view, mat4 view_m, mat4 inv_view_m, vec3 vtx, out float band) {
	vec3 L = normalize((view_m * vec4(key_dir, 0.0)).xyz);
	vec3 bn = normalize(mix(n, normalize(v_sheen_n), band_round));
	float ndl = dot(bn, L);
	float e = (v_stroke - 0.5) * 0.22;
	vec3 wp = (inv_view_m * vec4(vtx, 1.0)).xyz;
	vec3 wn = normalize((inv_view_m * vec4(n, 0.0)).xyz);
	vec2 so = (calib & 4) != 0 ? vec2(1.0) : compat_shadow(wp, key_dir);
	float b1 = smoothstep(-0.08 + e - band_soft, -0.08 + e + band_soft, ndl);
	float b2 = smoothstep(0.42 + e - band_soft, 0.42 + e + band_soft, ndl);
	band = clamp(mix(mix(0.0, mid_value, b1), 1.0, b2) + v_edge * b1 * 0.6, 0.0, 1.0);
	b1 *= so.x; b2 *= so.x;                       // the shadow joins the dark band, as on the desktop
	float v = mix(mix(0.0, mid_value, b1), 1.0, b2);
	vec3 fill = compat_omni(omni_p0, omni_c0, wp, wn) + compat_omni(omni_p1, omni_c1, wp, wn) + compat_omni(omni_p2, omni_c2, wp, wn)
		+ compat_omni(omni_p3, omni_c3, wp, wn) + compat_omni(omni_p4, omni_c4, wp, wn);
	vec3 c = albedo * (key_col * v * lin_col(lit_tint) * compat_gain.x + (amb_col * compat_gain.y + fill * compat_gain.z) * so.y);
	c += key_col * v_edge * b1 * edge_strength * compat_edge;
	if (sheen > 0.0) {
		vec3 h = normalize(L + view);
		float sk = sheen;
		if (sheen_graze > 0.0) {
			sk *= mix(1.0, smoothstep(0.72, 0.9, 1.0 - max(dot(n, view), 0.0)) * smoothstep(4.0, 9.0, v_camd), sheen_graze);
		}
		c += key_col * smoothstep(0.992, 0.996, dot(normalize(v_sheen_n), h) + (v_stroke - 0.5) * 0.04) * sk * so.x;
	}
	return c;
}
#endif
