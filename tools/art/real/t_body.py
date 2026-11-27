import sys, os
sys.path.insert(0, os.path.dirname(__file__))
os.environ.setdefault('MH_ROOT', os.path.expanduser('~/bs-mh'))
import bpy
import bl, body
bl.reset()
b = body.Body(dict(rig='human', years=15, macro=dict(gender=1.0, muscle=0.6, weight=0.4, proportions=0.9, race=(0.3, 0.5, 0.2))))
ob = bl.mesh('juno', b.BV, b.F, b.UV, b.FU)
mat = bpy.data.materials.new('skin'); mat.use_nodes = True
nt = mat.node_tree; bs = nt.nodes['Principled BSDF']
tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.expanduser('~/bs-mh/sys/skins/young_african_male/young_darkskinned_male_diffuse.png'))
nt.links.new(tx.outputs[0], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 0.5
ob.data.materials.append(mat)
bl.preview(os.path.expanduser('~/juno-art/real/pv/body'), yaws=(0, 90, 180), height=1.46)
