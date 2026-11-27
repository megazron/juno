"""Draws the pose contact sheet from tools/pose_test.ts --sheet (front view and side view per pose), to check poses by eye.
python3 tools/pose_sheet.py sheet.json out_prefix [form]"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

data = json.load(open(sys.argv[1])); prefix = sys.argv[2]; only = sys.argv[3] if len(sys.argv) > 3 else None
font = ImageFont.load_default()
forms = sorted(set(d['form'] for d in data)) if not only else [only]
for form in forms:
    items = [d for d in data if d['form'] == form]
    cell = 200; cols = 8; rows = (len(items) + cols - 1) // cols
    img = Image.new('RGB', (cols * cell * 2 // 2 * 2, rows * cell), (235, 228, 214))
    dr = ImageDraw.Draw(img)
    for i, d in enumerate(items):
        ox, oy = (i % cols) * cell, (i // cols) * cell
        s = cell * 0.42 / max(1.0, d['h'])
        dr.rectangle([ox, oy, ox + cell - 1, oy + cell - 1], outline=(180, 170, 150))
        for view, cx in (('front', ox + cell * 0.27), ('side', ox + cell * 0.73)):
            gy = oy + cell - 18
            dr.line([cx - 40, gy, cx + 40, gy], fill=(150, 140, 120))
            def P(v):
                # front: x to the screen left is the character's left (we look at its face); side: z to the right
                return (cx - v[0] * s, gy - v[1] * s) if view == 'front' else (cx + v[2] * s, gy - v[1] * s)
            depth = (lambda c: (c['a'][2] + c['b'][2])) if view == 'front' else (lambda c: (c['a'][0] + c['b'][0]))
            for c in sorted(d['caps'], key=depth):
                a, b = P(c['a']), P(c['b']); w = max(1, int(c['r'] * s * 2))
                col = c['col']; rgb = tuple(int(col[k:k + 2], 16) for k in (1, 3, 5))
                dr.line([a, b], fill=(20, 20, 30), width=w + 2)
                for q in (a, b): dr.ellipse([q[0] - w / 2 - 1, q[1] - w / 2 - 1, q[0] + w / 2 + 1, q[1] + w / 2 + 1], fill=(20, 20, 30))
                dr.line([a, b], fill=rgb, width=w)
                for q in (a, b): dr.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=rgb)
        dr.text((ox + 4, oy + 3), d['label'], fill=(30, 30, 40), font=font)
    out = f'{prefix}_{form}.png'; img.save(out); print(out, len(items))
