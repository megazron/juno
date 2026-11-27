# Builds the JUNO character models in Blender and exports skinned glTF (then tools/art/pack.sh compresses them).
#   ~/bin/heavy ~/tools/blender/blender-4.5.3-linux-x64/blender -b --factory-startup -P tools/art/build.py -- OUTDIR [name ...]
# Every model is made here from code (no third-party assets). The skeleton is the rig's joints from rigs.json, so the
# game's pose library drives these meshes directly.
import sys, os, math, json
import math
sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector as V
from blib import Model, reset, hexcol
import chars_a, chars_b, sapient

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp'
WANT = argv[1:]
BUILDERS = {}
def builder(f): BUILDERS[f.__name__] = f; return f

def L2R(n): return n[:-1] + 'R' if n.endswith('L') else n

def both(m, fn):
    """call fn(side, sx, J-name suffix) for the left (+X) and right (-X)"""
    for side, sx in (('L', 1), ('R', -1)): fn(side, sx)


# ====================================================================== RUSH HOUR
@builder
def rush():
    # v3 (step 3): a sprinter of dark amber goo (lit from inside, pattern 'goo') under hard pale-honey glass armour.
    # The silhouette is a forward wedge: broad swept shoulders, narrow waist, big sprinter thighs, thin ankles,
    # and every hard part points BACK (helmet crest, shoulder spikes, forearm and heel fins), so it looks fast standing still.
    m = Model('rush'); J = m.J
    GLASS, GLASS2, GOO, GOO2, CORE, INK, ORANGE = '#ffe3a6', '#f6c979', '#a8420c', '#7a2a06', '#ff6a10', '#20120a', '#ff7a14'
    G = dict(pat='goo', pv=0.0)                     # goo: translucent, wobbles when slow
    C = dict(pat='crackle', pv=1.0)                   # glass: crackle lines that glow at speed
    h, sp, ch, nk, hd = J['hips'], J['spine'], J['chest'], J['neck'], J['head']
    # the goo body: V-taper, a thin waist, a deep chest
    core = m.metaballs([(h + V((0, 0.0, -0.01)), 0.16, (1.0, 0.8, 0.85)), (sp + V((0, 0.06, 0.0)), 0.19, (0.95, 1, 0.8)),
                        (ch + V((0, 0.14, 0.01)), 0.25, (1.25, 0.95, 0.85)), (ch + V((0, 0.27, -0.02)), 0.21, (1.45, 0.6, 0.8))], res=0.022)
    m.add(core, GOO, ['hips', 'spine', 'chest'], **G)
    # the glass yoke: a hard plate over the chest and shoulders, cut away at the belly so the goo and the core show
    yoke = m.metaballs([(ch + V((0, 0.25, 0.06)), 0.2, (1.55, 0.55, 0.8)), (ch + V((0, 0.16, 0.13)), 0.13, (1.1, 0.7, 0.45))], res=0.018)
    m.add(yoke, GLASS, ['spine', 'chest'], **C)
    # shoulder spikes swept back and up: the wedge from the front and the side
    def spike(s_, sx):
        # the idle leans the chest ~28 deg forward and the sprint ~50: at rest the spikes slope DOWN-back so they read swept, not upright
        SP = [(0.1, 0.0), (0.06, 0.1), (-0.12, 0.1), (-0.52, -0.12), (-0.2, -0.04), (-0.05, -0.08)]
        f = m.extrude(SP, 0.05, at=ch + V((sx * 0.27, 0.3, 0.0)), rot=(0, -90, sx * 14), bevel=0.012)
        m.add(f, GLASS2, 'chest', hard=True, **C)
        m.add(m.extrude([(-0.3, -0.02), (-0.52, -0.12), (-0.34, -0.07)], 0.056, at=ch + V((sx * 0.27, 0.3, 0.0)), rot=(0, -90, sx * 14)), ORANGE, 'chest', ch=2, gs=0.9)
        # speed chevrons on the chest (channel 2)
        for k in range(2):
            m.add(m.box(ch + V((sx * 0.07, 0.08 - k * 0.07, 0.205 - k * 0.012)), (0.13, 0.03, 0.02), rot=(-15, 0, sx * -35), bevel=0.005), '#5a1c04', ['spine', 'chest'], ch=2, gs=1.0)
    both(m, spike)
    # the core: an orange sun in the goo, ringed in ink (channel 1)
    m.add(m.sphere(ch + V((0, 0.14, 0.2)), 0.07, 16, 10, scale=(1, 1, 0.6)), CORE, 'chest', ch=1, gs=1.0)
    m.add(m.tube([ch + V((math.cos(t) * 0.09, 0.14 + math.sin(t) * 0.09, 0.2)) for t in [i / 16 * 2 * math.pi for i in range(17)]], [0.014] * 17, 6), INK, 'chest')
    # a glass hip girdle, small, and goo drips hanging off it
    m.add(m.metaballs([(h + V((0, -0.02, 0.04)), 0.13, (1.25, 0.6, 0.9))], res=0.018), GLASS2, 'hips', **C)
    # the helmet: a glass teardrop that runs back into a long crest; an ink visor with a glowing slit (channel 3)
    helm = m.metaballs([(hd + V((0, 0.09, 0.05)), 0.14, (0.85, 0.9, 1.05)), (hd + V((0, 0.12, -0.1)), 0.1, (0.7, 0.75, 1.3)),
                        (hd + V((0, 0.15, -0.24)), 0.06, (0.5, 0.5, 1.5))], res=0.014)
    m.add(helm, GLASS, 'head', **C)
    m.add(m.extrude([(0.08, 0.0), (0.0, 0.07), (-0.46, 0.12), (-0.3, 0.0)], 0.034, at=hd + V((0, 0.2, 0.0)), rot=(0, -90, 0), bevel=0.008), ORANGE, 'head', hard=True)
    m.add(m.metaballs([(hd + V((0, 0.06, 0.15)), 0.1, (1.15, 0.45, 0.6))], res=0.012), INK, 'head', ch=3, gs=0.35)
    m.add(m.box(hd + V((0, 0.07, 0.2)), (0.17, 0.022, 0.03), rot=(-8, 0, 0), bevel=0.006), '#ff9a40', 'head', ch=3, gs=1.0)
    m.add(m.metaballs([(hd + V((0, -0.02, 0.1)), 0.07, (0.9, 0.6, 1.0))], res=0.012), GOO, 'head', **G)  # goo chin under the visor
    m.add(m.capsule(nk + V((0, -0.06, -0.01)), nk + V((0, 0.08, 0.02)), 0.075), GOO2, ['chest', 'neck', 'head'], **G)
    def limb(side, sx):
        a, f, hn = J['arm' + side], J['fore' + side], J['hand' + side]
        m.add(m.sphere(a + V((sx * 0.02, 0.01, 0)), 0.1, 14, 10, scale=(1.1, 0.9, 1.0)), GLASS, ['chest', 'arm' + side], **C)  # pauldron
        m.add(m.capsule(a, f, 0.078, r2=0.066), GOO, ['chest', 'arm' + side, 'fore' + side], **G)
        m.add(m.capsule(f, hn + V((0, 0.04, 0)), 0.074, r2=0.06), GLASS2, ['fore' + side, 'hand' + side], **C)
        # forearm fin: trails back off the elbow
        m.add(m.extrude([(0.03, 0.04), (-0.05, 0.06), (-0.3, -0.02), (-0.12, -0.12), (0.0, -0.2)], 0.026, at=f + V((sx * 0.03, 0.0, -0.03)), rot=(0, -90, sx * 10), bevel=0.006), ORANGE, 'fore' + side, hard=True)
        m.add(m.sphere(hn + V((0, -0.05, 0.01)), 0.078, 12, 8, scale=(0.85, 1.05, 1)), GLASS2, 'hand' + side, **G)
        t, s_, ft = J['thigh' + side], J['shin' + side], J['foot' + side]
        # sprinter thighs: big goo, a glass plate on the front
        m.add(m.metaballs([(t + V((0, -0.12, 0.01)), 0.13, (0.85, 1.45, 0.95)), (t + V((0, -0.3, 0.0)), 0.1, (0.8, 1.2, 0.85))], res=0.018), GOO, ['hips', 'thigh' + side, 'shin' + side], **G)
        m.add(m.metaballs([(t + V((sx * 0.015, -0.17, 0.07)), 0.1, (0.85, 1.6, 0.6))], res=0.016), GLASS, 'thigh' + side, **C)
        m.add(m.box(t + V((sx * 0.02, -0.2, 0.135)), (0.06, 0.12, 0.02), rot=(-8, 0, 0), bevel=0.005), '#5a1c04', 'thigh' + side, ch=2, gs=1.0)
        m.add(m.sphere(s_ + V((0, 0.0, 0.06)), 0.06, 12, 8, scale=(1, 0.8, 0.6)), ORANGE, 'shin' + side, **C)  # knee
        # thin goo shin inside a glass greave; a big heel fin swept back
        m.add(m.capsule(s_, ft + V((0, 0.06, 0)), 0.075, r2=0.05), GOO2, ['shin' + side, 'foot' + side], **G)
        m.add(m.capsule(s_ + V((0, -0.06, 0.035)), ft + V((0, 0.14, 0.035)), 0.08, r2=0.06), GLASS2, ['shin' + side, 'foot' + side], **C)
        m.add(m.extrude([(0.0, 0.0), (0.02, 0.18), (-0.06, 0.2), (-0.26, 0.02), (-0.08, -0.02)], 0.03, at=ft + V((sx * 0.0, 0.06, -0.04)), rot=(0, -90, sx * 6), bevel=0.006), ORANGE, ['shin' + side, 'foot' + side], hard=True)
        # long pointed glass feet, like spikes
        fo = m.metaballs([(ft + V((0, 0.045, 0.02)), 0.07, (0.85, 0.65, 1.2)), (ft + V((0, 0.03, 0.16)), 0.05, (0.7, 0.45, 1.6))], res=0.014)
        m.add(fo, GLASS, 'foot' + side, **C)
    both(m, limb)
    tl = J['tail']
    m.bone('tail2', 'tail', tl + V((0, 0.04, -0.16)), tl + V((0, 0.08, -0.32)))
    m.bone('tail3', 'tail2', tl + V((0, 0.08, -0.32)), tl + V((0, 0.12, -0.5)))
    m.add(m.sphere(tl + V((0, 0.0, -0.06)), 0.085), GOO, ['hips', 'tail'], **G)
    m.add(m.sphere(tl + V((0, 0.05, -0.22)), 0.062, scale=(0.9, 0.9, 1.4)), GOO, ['tail', 'tail2'], **G)
    m.add(m.sphere(tl + V((0, 0.1, -0.38)), 0.045, scale=(0.8, 0.8, 1.6)), GOO2, ['tail2', 'tail3'], **G)
    m.add(m.sphere(tl + V((0, 0.13, -0.5)), 0.03, scale=(0.8, 0.8, 1.8)), ORANGE, ['tail3'], ch=2, gs=0.8)
    return m


for _f in (chars_a.human, chars_a.brawn, chars_a.onetwo, chars_b.hound, chars_b.varnisher, chars_b.shell, chars_b.uturn, chars_b.hangtime, chars_b.airmail): BUILDERS[_f.__name__] = _f
# (step 4) the sapient redesign replaces the step-2/3 builders of the same name
for _f in (sapient.brawn, sapient.onetwo, sapient.rush, sapient.uturn, sapient.hangtime, sapient.airmail): BUILDERS[_f.__name__] = _f


if __name__ == '__main__':
    report = {}
    for name in (WANT or list(BUILDERS)):
        reset()
        m = BUILDERS[name]()
        m.build(OUT, report)
    json.dump(report, open(os.path.join(OUT, 'report_' + '_'.join(WANT or ['all']) + '.json'), 'w'), indent=1)
