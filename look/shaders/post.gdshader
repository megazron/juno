// Fullscreen pass on the opaque scene (a quad in front of the camera, drawn in the transparent pass):
// silhouette ink from depth jumps, layered haze (near / mid / far planes + low mist + drifting patches), depth of field
// on the focus distance, grade, and the manga ink impact frame. Rain and glow cards draw after it (higher priority).
shader_type spatial;
render_mode unshaded, depth_test_disabled, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled;

uniform sampler2D screen_tex : hint_screen_texture, filter_linear_mipmap, repeat_disable;
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest, repeat_disable;

uniform float focus = 6.0;           // metres
uniform float dof_far = 0.55;        // blur growth behind focus
uniform float dof_near = 0.3;
uniform float focus_band = 1.0;      // metres past the focus that stay sharp (the player to the foe he is locked on to)
uniform float dof_max = 3.4;         // max mip
uniform vec3 haze_near : source_color = vec3(0.035, 0.085, 0.078);
uniform vec3 haze_far : source_color = vec3(0.11, 0.19, 0.18);
uniform vec3 haze_red : source_color = vec3(0.32, 0.035, 0.045);
uniform vec3 red_dir = vec3(-0.8, 0.12, -0.6);   // world direction of the red storm glow (same as the sky)
uniform bool depth_ok = true;        // false: the depth texture came back empty (fallback: built-in fog + DOF, no ink)
uniform bool post_haze = true;       // false in the browser build: its surfaces haze themselves
uniform int debug_view = 0;          // 1 raw scene (no post), 2 linear depth (0-40 m ramp, sky red), 3 haze/ink/coc, 5 after DOF, 6 before grade
uniform float haze_k = 1.0;
uniform float ink_line = 1.7;        // silhouette ink width (px at 1080p)
uniform vec2 hit_uv = vec2(0.5, 0.5);
uniform int ink_mode = 0;            // 0 white paper, 1 negative, 2 red paper
uniform float ink_seed = 0.0;
uniform float flash = 0.0;           // lightning
uniform float fade = 0.0;            // to black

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
// The Compatibility renderer (the browser build): measured against the same frame drawn without this pass (raw
// view, llvmpipe, glow on and off), its screen copy holds the frame as plain linear light, unscaled. v3 read it as
// sRGB times 0.25 and decoded it: mid tones were crushed to black, edges and highlights over-saturated. Read as is;
// the output is handed back divided by the exposure the renderer applies again.
uniform float compat_lum = 1.0;
uniform float compat_exposure = 1.0;
uniform int compat_decode = 1;       // 1 linear as stored (measured); 0 the v3 sRGB decode, kept for diagnosis

vec3 srgb_to_lin(vec3 c) {
	c = max(c, vec3(0.0));
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
vec3 scr(vec2 uv, float lod) {
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	// (the browser renderer's screen copy has no mip levels: a read at any level above 0 of that incomplete chain
	// comes back black in WebGL, so the depth of field turned every out-of-focus surface black; level 0 only there)
	vec3 t = textureLod(screen_tex, uv, 0.0).rgb / compat_lum;
	return compat_decode == 1 ? t : srgb_to_lin(t);
#else
	return textureLod(screen_tex, uv, lod).rgb;
#endif
}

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
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

void vertex() {
	POSITION = vec4(VERTEX.xy, 1.0, 1.0);
}

float lin_depth(vec2 uv, mat4 inv_proj) {
	float d = textureLod(depth_tex, uv, 0.0).r;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	vec3 ndc = vec3(uv * 2.0 - 1.0, d * 2.0 - 1.0);
#else
	vec3 ndc = vec3(uv * 2.0 - 1.0, d);
#endif
	vec4 v = inv_proj * vec4(ndc, 1.0);
	return -v.z / v.w;
}

void fragment() {
	vec2 uv = SCREEN_UV;
	vec2 px = 1.0 / VIEWPORT_SIZE;
	float sc = VIEWPORT_SIZE.y / 1080.0;
	float z = lin_depth(uv, INV_PROJECTION_MATRIX);
	float d = textureLod(depth_tex, uv, 0.0).r;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	vec3 ndc = vec3(uv * 2.0 - 1.0, d * 2.0 - 1.0);
#else
	vec3 ndc = vec3(uv * 2.0 - 1.0, d);
#endif
	vec4 vp = INV_PROJECTION_MATRIX * vec4(ndc, 1.0);
	vp.xyz /= vp.w;
	vec3 wp = (INV_VIEW_MATRIX * vec4(vp.xyz, 1.0)).xyz;
	if (!depth_ok) { z = focus; }
	bool sky = z > 400.0;

	// debug views (no early return in a Godot fragment function: chosen at the end)
	vec3 dbg = vec3(0.0);
	if (debug_view == 1) dbg = scr(uv, 0.0);
	if (debug_view == 2) dbg = sky ? vec3(1.0, 0.0, 0.0) : vec3(fract(z), clamp(z / 40.0, 0.0, 1.0), 0.0);

	// depth of field: a small disk of taps at a mip that grows with the circle of confusion
	float zf = focus + focus_band;
	float coc = z > zf ? (z - zf) / max(z, 0.01) * dof_far * 6.0 : (z < focus ? (focus - z) / max(focus, 0.01) * dof_near * 6.0 : 0.0);
	coc = clamp(coc, 0.0, 1.0);
	float lod = coc * dof_max;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	// the browser renderer gives the screen copy no blurred mip levels: eight sharp taps far apart printed ghost
	// copies of every bright edge, so the blur stays small there
	lod = min(lod, 1.4);
#endif
	vec3 col = scr(uv, 0.0);
	if (lod > 0.3) {
		vec3 acc = vec3(0.0);
		float rad = exp2(lod) * 1.1;
		for (int i = 0; i < 8; i++) {
			float a = float(i) * 2.39996 + 0.5;
			float r = sqrt((float(i) + 0.5) / 8.0) * rad;
			acc += scr(uv + vec2(cos(a), sin(a)) * r * px, max(lod - 1.0, 0.0));
		}
		col = mix(col, acc / 8.0, smoothstep(0.3, 1.2, lod));
	}

	if (debug_view == 5) dbg = col;
	// silhouette ink: this pixel is IN FRONT of a depth jump (only silhouettes, never interior detail)
	float w = ink_line * sc * (1.0 + ink_amount * 1.6);
	float zmax = z;
	zmax = max(zmax, lin_depth(uv + vec2(w, 0.0) * px, INV_PROJECTION_MATRIX));
	zmax = max(zmax, lin_depth(uv - vec2(w, 0.0) * px, INV_PROJECTION_MATRIX));
	zmax = max(zmax, lin_depth(uv + vec2(0.0, w) * px, INV_PROJECTION_MATRIX));
	zmax = max(zmax, lin_depth(uv - vec2(0.0, w) * px, INV_PROJECTION_MATRIX));
	float jump = zmax - z;
	float ink = (depth_ok && !sky && z < 40.0) ? smoothstep(0.35, 0.9, jump / max(0.3, z * 0.1)) : 0.0;

	// layered haze: near plane from 7 m, mid from 18 m, far from 45 m; low mist; drifting patches; lights burn through
	float dist = sky ? 300.0 : length(vp.xyz);
	float drift = vnoise(wp.xz * 0.06 + vec2(TIME * 0.05, TIME * 0.02)) * 0.6 + vnoise(wp.xz * 0.21 - TIME * 0.08) * 0.4;
	float h_near = smoothstep(7.0, 22.0, dist) * 0.24;
	float h_mid = smoothstep(18.0, 60.0, dist) * 0.24;
	float h_far = smoothstep(35.0, 110.0, dist) * (sky ? 0.16 : 0.55);   // the sky paints its own depth
	float mist = sky ? 0.0 : (1.0 - smoothstep(-1.0, 2.2, wp.y)) * smoothstep(4.0, 30.0, dist) * 0.35;
	float haze = clamp((h_near + h_mid + h_far + mist) * (0.75 + 0.5 * drift) * haze_k, 0.0, 0.86);
	if (!depth_ok || !post_haze) haze = 0.0;
	haze *= 1.0 - smoothstep(1.2, 4.0, lum(col)) * 0.8;
	vec3 hc = mix(lin_col(haze_near), lin_col(haze_far), smoothstep(10.0, 120.0, dist));
	vec3 ray = normalize(wp - CAMERA_POSITION_WORLD);
	float redk = pow(max(dot(ray, normalize(red_dir)), 0.0), 3.0) * smoothstep(20.0, 120.0, dist);
	hc = mix(hc, lin_col(haze_red), redk * 0.55);
	hc *= 1.0 + flash * 2.5;
	col = mix(col, hc, haze);
	if (debug_view == 3) dbg = vec3(haze, ink, coc);
	if (debug_view == 4) dbg = vec3(d * 60.0, d * 600.0, 0.0);

	if (debug_view == 6) dbg = col;
	// grade: deep green-black shadows, crushed blacks, accents kept clean, vignette
	float L = lum(col);
	col = mix(col, col * vec3(0.82, 1.04, 0.98), 1.0 - smoothstep(0.0, 0.25, L));
	col = max(col - vec3(0.006), vec3(0.0)) * 1.04;
	float sat = 1.12;
	col = mix(vec3(lum(col)), col, sat);
	col = mix(col, vec3(0.004, 0.008, 0.007), ink * 0.94);
	float vig = smoothstep(0.95, 0.3, length((uv - 0.5) * vec2(1.25, 1.0)));
	col *= mix(0.55, 1.0, vig);
	col *= 1.0 - fade;

	// the ink impact frame. The characters (and the shards and debris) write an ID buffer during these frames
	// (facet.gdshader: R = subject, G = its light band, B = glow; everything else black), so the subject is a
	// bold black silhouette with its lit planes cut out in paper and screentone, on paper, with a paper halo
	// that keeps it apart from the speed lines. Binary only: black, paper, or screentone dots, never grey.
	if (ink_amount > 0.001) {
		vec3 id = scr(uv, 0.0);
		float is_subj = step(0.35, id.r);
		vec2 fc = FRAGCOORD.xy / sc;
		vec2 g = mat2(vec2(0.7071, 0.7071), vec2(-0.7071, 0.7071)) * fc / 5.0;
		float dotd = length(fract(g) - 0.5);
		float band = id.g;
		// subject: black body; the top light band is paper, the middle band a sparse screentone, glow is paper
		// a bold black body; its lit planes a light screentone (black dots on paper); glow (eyes, crystal) bare paper
		float k_subj = 1.0;
		if (band > 0.8) k_subj = step(dotd, 0.27);
		if (id.b > 0.5) k_subj = 0.0;
		// halo: a paper ring a few pixels wide round the subject
		float near_s = 0.0;
		for (int i = 0; i < 8; i++) {
			float a = float(i) * 0.7854;
			near_s = max(near_s, step(0.35, scr(uv + vec2(cos(a), sin(a)) * 6.0 * sc * px, 0.0).r));
		}
		float halo = near_s * (1.0 - is_subj);
		// background: paper cut by radial speed lines from the hit, the set's silhouettes in ink, splatter and spray
		vec2 dv = (uv - hit_uv) * vec2(VIEWPORT_SIZE.x / VIEWPORT_SIZE.y, 1.0);
		float ang = atan(dv.y, dv.x);
		float rl = vnoise(vec2(ang * 38.0 + ink_seed * 13.0, 0.5));
		float lines = step(0.64, rl) * smoothstep(0.12, 0.32, length(dv));
		float blob = vnoise(fc / 26.0 + ink_seed * 7.0) * 0.7 + vnoise(fc / 7.0 + ink_seed * 3.0) * 0.3;
		float near_hit = 1.0 - smoothstep(0.05, 0.55, length(dv));
		float splat = step(0.8 - near_hit * 0.18, blob) * step(0.2, length(dv));
		float spray = step(0.986 - near_hit * 0.03, hash12(floor(fc / 2.0) + ink_seed));
		float deck = (!sky && z < 30.0 && wp.y < 0.05) ? step(dotd, 0.18) : 0.0;     // the deck as a light screentone
		float k_bg = max(max(lines, max(splat, spray)), max(step(0.5, ink), deck));
		float k = mix(k_bg * (1.0 - halo), k_subj, is_subj);
		vec3 pc = vec3(0.93, 0.95, 0.9);
		vec3 kc = vec3(0.01, 0.012, 0.01);
		vec3 o;
		if (ink_mode == 1) o = mix(kc, pc, k);                     // negative: paper black, ink white
		else if (ink_mode == 2) o = mix(vec3(0.75, 0.03, 0.05), kc, k);   // blood-red paper
		else o = mix(pc, kc, k);
		col = mix(col, o, ink_amount);
	}
	ALBEDO = debug_view > 0 ? dbg : col;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	ALBEDO /= compat_exposure;
#endif
}
