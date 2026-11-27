"""(step 5) Procedural PBR materials for baking. Every material exposes the same channels, each wired to its own
Material Output so the baker can switch passes: col (base colour), rgh (roughness), met (metal), nrm (a Principled BSDF
whose normal carries the procedural bump), glow (RGB = game glow channels 1..3), g4 (channel 4), alpha.
Nothing here is an image from anywhere else: MakeHuman's CC0 skin/eye textures are the only bitmaps used."""
import bpy, os

PASSES = ('col', 'rgh', 'met', 'nrm', 'glow', 'g4', 'alpha')


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple([x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0])


class N:
    """a tiny node-graph writer"""
    def __init__(s, name):
        s.mat = bpy.data.materials.new(name); s.mat.use_nodes = True
        s.nt = s.mat.node_tree; s.nt.nodes.clear(); s.x = 0
        s.tc = s.node('ShaderNodeTexCoord')
        s.geo = s.node('ShaderNodeNewGeometry')

    def node(s, kind, **kw):
        n = s.nt.nodes.new(kind); n.location = (s.x, 0); s.x += 40
        for k, v in kw.items():
            if hasattr(n, k): setattr(n, k, v)
        return n

    def link(s, a, b): s.nt.links.new(a, b)

    def val(s, x):
        if isinstance(x, (int, float)):
            n = s.node('ShaderNodeValue'); n.outputs[0].default_value = float(x); return n.outputs[0]
        return x

    def rgb(s, c):
        if isinstance(c, str): c = srgb(c)
        if isinstance(c, tuple):
            n = s.node('ShaderNodeRGB'); n.outputs[0].default_value = c if len(c) == 4 else c + (1,); return n.outputs[0]
        return c

    def m(s, op, a, b=None, c=None, clamp=False):
        n = s.node('ShaderNodeMath', operation=op); n.use_clamp = clamp
        for i, x in enumerate((a, b, c)):
            if x is None: continue
            if isinstance(x, (int, float)): n.inputs[i].default_value = float(x)
            else: s.link(x, n.inputs[i])
        return n.outputs[0]

    def mix(s, f, a, b):
        """colour mix a -> b by f"""
        n = s.node('ShaderNodeMix', data_type='RGBA')
        s._in(n.inputs[0], f); s._in(n.inputs[6], s.rgb(a)); s._in(n.inputs[7], s.rgb(b))
        return n.outputs[2]

    def mixf(s, f, a, b):
        n = s.node('ShaderNodeMix', data_type='FLOAT')
        s._in(n.inputs[0], f); s._in(n.inputs[2], a); s._in(n.inputs[3], b)
        return n.outputs[0]

    def _in(s, inp, x):
        if isinstance(x, (int, float)): inp.default_value = float(x)
        elif isinstance(x, tuple): inp.default_value = x
        else: s.link(x, inp)

    def vec(s, which='Object'):
        return s.tc.outputs[which]

    def mapping(s, v, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0)):
        n = s.node('ShaderNodeMapping'); s.link(v, n.inputs[0])
        n.inputs['Scale'].default_value = scale; n.inputs['Location'].default_value = loc; n.inputs['Rotation'].default_value = rot
        return n.outputs[0]

    def noise(s, v, scale, detail=4.0, rough=0.55, dist=0.0, out='Fac', dims='3D'):
        n = s.node('ShaderNodeTexNoise'); n.noise_dimensions = dims
        s.link(v, n.inputs['Vector']); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist
        return n.outputs[out]

    def voronoi(s, v, scale, feature='F1', metric='EUCLIDEAN', out='Distance', rnd=1.0):
        n = s.node('ShaderNodeTexVoronoi'); n.feature = feature; n.distance = metric
        s.link(v, n.inputs['Vector']); n.inputs['Scale'].default_value = scale; n.inputs['Randomness'].default_value = rnd
        return n.outputs[out]

    def wave(s, v, scale, kind='BANDS', axis='Z', distortion=0.0, profile='SIN', detail=2.0):
        n = s.node('ShaderNodeTexWave'); n.wave_type = kind; n.bands_direction = axis; n.wave_profile = profile
        s.link(v, n.inputs['Vector']); n.inputs['Scale'].default_value = scale; n.inputs['Distortion'].default_value = distortion
        n.inputs['Detail'].default_value = detail
        return n.outputs['Fac']

    def ramp(s, f, a, b):
        """smoothstep-like ramp of f from a to b (map range)"""
        n = s.node('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'
        s._in(n.inputs[0], f); n.inputs[1].default_value = a; n.inputs[2].default_value = b
        n.inputs[3].default_value = 0; n.inputs[4].default_value = 1
        return n.outputs[0]

    def attr(s, name, out='Fac'):
        n = s.node('ShaderNodeAttribute'); n.attribute_name = name; return n.outputs[out]

    def image(s, path, uv='src', noncolor=False, out='Color'):
        n = s.node('ShaderNodeTexImage'); n.image = bpy.data.images.load(path, check_existing=True)
        if noncolor: n.image.colorspace_settings.name = 'Non-Color'
        u = s.node('ShaderNodeUVMap'); u.uv_map = uv; s.link(u.outputs[0], n.inputs[0])
        return n.outputs[out]

    def finish(s, col, rgh, met=0.0, height=None, bump=1.0, bdist=0.002, glow=(0, 0, 0, 1), g4=0.0, alpha=1.0, normal=None, pv_alpha=False):
        """wire the channels to one Material Output per pass"""
        outs = {}
        def emit(x, name):
            e = s.node('ShaderNodeEmission'); s._in(e.inputs[0], x if not isinstance(x, (int, float)) else (x, x, x, 1.0))
            e.inputs[1].default_value = 1.0
            o = s.node('ShaderNodeOutputMaterial'); o.name = 'o_' + name; o.target = 'CYCLES'
            s.link(e.outputs[0], o.inputs[0]); outs[name] = o
        emit(s.rgb(col), 'col')
        emit(s._grey(rgh), 'rgh'); emit(s._grey(met), 'met'); emit(s.rgb(glow) if isinstance(glow, (str, tuple)) else glow, 'glow')
        emit(s._grey(g4), 'g4'); emit(s._grey(alpha), 'alpha')
        p = s.node('ShaderNodeBsdfPrincipled')
        nrm_in = normal
        if height is not None:
            bn = s.node('ShaderNodeBump'); bn.inputs['Strength'].default_value = bump; bn.inputs['Distance'].default_value = bdist
            s.link(height, bn.inputs['Height'])
            if normal is not None: s.link(normal, bn.inputs['Normal'])
            nrm_in = bn.outputs[0]
        if nrm_in is not None: s.link(nrm_in, p.inputs['Normal'])
        o = s.node('ShaderNodeOutputMaterial'); o.name = 'o_nrm'; o.target = 'CYCLES'; s.link(p.outputs[0], o.inputs[0]); outs['nrm'] = o
        # preview output (EEVEE/Cycles look): a real principled with the same channels
        pv = s.node('ShaderNodeBsdfPrincipled')
        s._in(pv.inputs['Base Color'], s.rgb(col)); s._in(pv.inputs['Roughness'], s._f(rgh)); s._in(pv.inputs['Metallic'], s._f(met))
        if nrm_in is not None: s.link(nrm_in, pv.inputs['Normal'])
        if pv_alpha: s._in(pv.inputs['Alpha'], s._f(alpha))  # (step 5b) hair-card cut-outs show in previews
        o = s.node('ShaderNodeOutputMaterial'); o.name = 'o_pv'; o.target = 'ALL'; s.link(pv.outputs[0], o.inputs[0]); outs['pv'] = o
        # glow preview: add emission
        if not (isinstance(glow, tuple) and glow[:3] == (0, 0, 0)) or not isinstance(g4, (int, float)) or g4:
            ad = s.node('ShaderNodeAddShader'); em = s.node('ShaderNodeEmission')
            gsum = s.mix(s._f(g4), s.rgb(glow) if isinstance(glow, (str, tuple)) else glow, (0.3, 1.0, 0.55, 1))
            s.link(gsum, em.inputs[0]); em.inputs[1].default_value = 6.0
            s.link(pv.outputs[0], ad.inputs[0]); s.link(em.outputs[0], ad.inputs[1]); s.link(ad.outputs[0], o.inputs[0])
        s.mat['outs'] = list(outs)
        s.outs = outs
        set_pass(s.mat, 'pv')
        return s.mat

    def _f(s, x):
        return x if not isinstance(x, (int, float)) else float(x)

    def _grey(s, x):
        if isinstance(x, (int, float)): return (float(x), float(x), float(x), 1.0)
        return x


def set_pass(mat, name):
    for n in mat.node_tree.nodes:
        if n.type == 'OUTPUT_MATERIAL':
            n.is_active_output = (n.name == 'o_' + name)


# ---------------------------------------------------------------------------------------------- the material library
def skin(name, tex_a, tex_b=None, k=0.5, tint='#ffffff', rough=0.48, glow_k=0.0):
    """MakeHuman CC0 photo skin (optionally a blend of two), tinted; fine pore bump"""
    n = N(name)
    a = n.image(tex_a)
    c = n.mix(k, a, n.image(tex_b)) if tex_b else a
    col = n.node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); col.inputs[0].default_value = 1.0
    n.link(c, col.inputs[6]); col.inputs[7].default_value = n_rgb(tint)
    o = n.vec('Object')
    pores = n.voronoi(n.mapping(o, (1, 1, 1)), 900.0, out='Distance')
    fine = n.noise(o, 240.0, 3.0, 0.6)
    h = n.m('ADD', n.m('MULTIPLY', pores, 0.6), n.m('MULTIPLY', fine, 0.4))
    rg = n.m('ADD', rough, n.m('MULTIPLY', n.m('SUBTRACT', fine, 0.5), 0.15))
    return n.finish(col.outputs[2], rg, 0.0, h, bump=0.25, bdist=0.0008)


def n_rgb(h): return srgb(h) if isinstance(h, str) else h


def cloth(name, base, weave=420.0, rough=0.86, fold=0.0, worn='#2a2f2d', glow=None):
    """woven fabric: a twill weave bump, a slight colour noise, worn lighter on raised folds"""
    n = N(name)
    o = n.vec('Object')
    tw = n.wave(n.mapping(o, (1, 1, 1), rot=(0.0, 0.0, 0.785)), weave, 'BANDS', 'X', 0.0)
    tw2 = n.wave(n.mapping(o, (1, 1, 1), rot=(0.0, 0.785, 0.0)), weave * 0.9, 'BANDS', 'Y', 0.0)
    nz = n.noise(o, 18.0, 6.0, 0.6)
    big = n.noise(o, 3.5, 3.0, 0.5)
    h = n.m('ADD', n.m('MULTIPLY', n.m('ADD', tw, tw2), 0.25), n.m('MULTIPLY', big, 0.35))
    col = n.mix(n.m('MULTIPLY', n.ramp(nz, 0.45, 0.7), 0.18), base, worn)
    rg = n.m('ADD', rough, n.m('MULTIPLY', n.m('SUBTRACT', nz, 0.5), 0.1))
    return n.finish(col, rg, 0.0, h, bump=0.35, bdist=0.0015, glow=glow or (0, 0, 0, 1))


def leather(name, base, rough=0.55, hi='#3a3634'):
    n = N(name)
    o = n.vec('Object')
    grain = n.voronoi(o, 380.0, out='Distance')
    cr = n.voronoi(o, 60.0, feature='DISTANCE_TO_EDGE')
    crease = n.m('SUBTRACT', 1.0, n.ramp(cr, 0.0, 0.05))
    nz = n.noise(o, 9.0, 5.0, 0.6)
    h = n.m('SUBTRACT', n.m('MULTIPLY', grain, 0.5), n.m('MULTIPLY', crease, 0.35))
    col = n.mix(n.m('MULTIPLY', n.ramp(nz, 0.45, 0.8), 0.6), base, hi)
    col = n.mix(n.m('MULTIPLY', crease, 0.4), col, '#050505')
    rg = n.m('ADD', rough, n.m('MULTIPLY', n.m('SUBTRACT', nz, 0.5), 0.25))
    return n.finish(col, rg, 0.0, h, bump=0.4, bdist=0.001)


def metal(name, base, rough=0.38, met=1.0, scratch=0.5, edge='#8a8f8c'):
    n = N(name)
    o = n.vec('Object')
    sc = n.noise(n.mapping(o, (1, 1, 30)), 60.0, 2.0, 0.5)
    scr = n.m('MULTIPLY', n.ramp(sc, 0.62, 0.7), scratch)
    nz = n.noise(o, 12.0, 6.0, 0.6)
    # worn edges: the geometry's pointiness (Cycles) brightens convex edges
    pt = n.ramp(n.geo.outputs['Pointiness'], 0.52, 0.6)
    col = n.mix(n.m('ADD', n.m('MULTIPLY', pt, 0.7), scr), base, edge)
    rg = n.m('ADD', n.m('ADD', rough, n.m('MULTIPLY', n.m('SUBTRACT', nz, 0.5), 0.3)), n.m('MULTIPLY', scr, -0.2))
    h = n.m('ADD', n.m('MULTIPLY', nz, 0.3), n.m('MULTIPLY', scr, -0.4))
    return n.finish(col, rg, met, h, bump=0.2, bdist=0.0008)


def clay(name, base='#4a2f22', groove_glow=True):
    """the Spindle: fired clay with a matte, pitted surface"""
    n = N(name)
    o = n.vec('Object')
    pit = n.voronoi(o, 300.0, out='Distance')
    nz = n.noise(o, 40.0, 4.0, 0.6)
    col = n.mix(n.m('MULTIPLY', nz, 0.5), base, '#6b4632')
    return n.finish(col, 0.85, 0.0, n.m('ADD', pit, nz), bump=0.3, bdist=0.0005)


def emissive(name, base, ch=1, k=1.0, rough=0.35):
    """a part that glows on a game channel (1..3 RGB, 4 = g4)"""
    n = N(name)
    g = [0.0, 0.0, 0.0, 1.0]; g4 = 0.0
    if ch == 4: g4 = k
    else: g[ch - 1] = k
    return n.finish(base, rough, 0.0, None, glow=tuple(g), g4=g4)


def plain(name, base, rough=0.6, met=0.0):
    n = N(name)
    return n.finish(base, rough, met)


def alien_skin(name, base, hi, vein_ch=2, vein_k=1.0, rough=0.5, scale=1.0):
    """dark alien skin: fine scales/pores, a sheen, and branching energy veins that glow on a game channel"""
    n = N(name)
    o = n.vec('Object')
    sc = n.voronoi(o, 420.0 * scale, out='Distance')
    nz = n.noise(o, 14.0 * scale, 5.0, 0.6)
    v1 = n.voronoi(n.mapping(o, (1, 1.6, 1)), 7.0 * scale, feature='DISTANCE_TO_EDGE')
    v2 = n.voronoi(n.mapping(o, (1, 1.6, 1)), 17.0 * scale, feature='DISTANCE_TO_EDGE')
    vein = n.m('MAXIMUM', n.m('SUBTRACT', 1.0, n.ramp(v1, 0.0, 0.025)), n.m('MULTIPLY', n.m('SUBTRACT', 1.0, n.ramp(v2, 0.0, 0.018)), 0.6))
    gate = n.ramp(n.noise(o, 3.0 * scale, 2.0, 0.5), 0.42, 0.6)
    vein = n.m('MULTIPLY', vein, gate)
    col = n.mix(n.m('MULTIPLY', nz, 0.6), base, hi)
    col = n.mix(n.m('MULTIPLY', vein, 0.7), col, '#0b2a1a')
    h = n.m('ADD', n.m('MULTIPLY', sc, 0.3), n.m('MULTIPLY', vein, 0.5))
    g = [0, 0, 0, 1]
    glow = n.node('ShaderNodeCombineColor')
    for i in range(3):
        glow.inputs[i].default_value = 0.0
    if vein_ch and vein_ch <= 3: n.link(n.m('MULTIPLY', vein, vein_k), glow.inputs[vein_ch - 1])
    g4 = n.m('MULTIPLY', vein, vein_k) if vein_ch == 4 else 0.0
    return n.finish(col, rough, 0.0, h, bump=0.35, bdist=0.002, glow=glow.outputs[0], g4=g4)


def chitin(name, base, hi, rough=0.3, ridges=22.0, glow_ch=0, glow_k=0.0, edge=0.8):
    """layered chitin: growth ridges, a lacquer-like clear sheen (low roughness), darker grooves, lighter worn edges"""
    n = N(name)
    o = n.vec('Object')
    rid = n.wave(n.mapping(o, (1, 1, 1)), ridges, 'BANDS', 'Z', 3.0, 'SAW')
    nz = n.noise(o, 30.0, 6.0, 0.6)
    pt = n.ramp(n.geo.outputs['Pointiness'], 0.5, 0.58)
    groove = n.ramp(rid, 0.0, 0.12)
    col = n.mix(n.m('MULTIPLY', nz, 0.5), base, hi)
    col = n.mix(n.m('MULTIPLY', pt, edge), col, hi)
    col = n.mix(n.m('MULTIPLY', n.m('SUBTRACT', 1.0, groove), 0.45), col, '#0e1216')
    h = n.m('ADD', n.m('MULTIPLY', rid, 0.4), n.m('MULTIPLY', nz, 0.2))
    rg = n.m('ADD', rough, n.m('MULTIPLY', n.m('SUBTRACT', nz, 0.5), 0.2))
    glow = (0, 0, 0, 1); g4 = 0.0
    if glow_ch:
        gl = n.m('MULTIPLY', n.m('SUBTRACT', 1.0, groove), glow_k)
        if glow_ch == 4: g4 = gl
        else:
            cc = n.node('ShaderNodeCombineColor')
            for i in range(3): cc.inputs[i].default_value = 0.0
            n.link(gl, cc.inputs[glow_ch - 1]); glow = cc.outputs[0]
    return n.finish(col, rg, 0.0, h, bump=0.35, bdist=0.003, glow=glow, g4=g4)
