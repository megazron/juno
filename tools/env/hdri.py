"""Turn a Poly Haven sky HDRI into the two files a level ships (I wrote this for JUNO's environments):
  env.hdr  a small flat RGBE equirect (512x256) for scene.environment (three's HDRLoader, PMREM on the GPU)
  sky.jpg  the upper part of the sky (zenith to a few degrees below the horizon), sRGB, scaled so the bright sky fits;
           the game multiplies it back by `scale` so the dome stays HDR-ish under ACES.
Also prints a JSON line with the horizon/zenith colours and the sun direction, which I copy into the level file.
Run: ~/.venvs/ehd/bin/python -I tools/env/hdri.py IN_1k.hdr IN_4k.hdr OUTDIR [sky_width] [rot_deg]
rot_deg turns the sky about the vertical axis (I bake it, so the sun lands where the level wants it)."""
import sys, json, os, re
import numpy as np
from PIL import Image

def read_hdr(path):
    with open(path, 'rb') as f: data = f.read()
    i = 0; head = []
    while True:
        j = data.index(b'\n', i); line = data[i:j].decode('latin1'); i = j + 1
        if line == '': break
        head.append(line)
    j = data.index(b'\n', i); res = data[i:j].decode('latin1'); i = j + 1
    m = re.match(r'-Y (\d+) \+X (\d+)', res); H, W = int(m.group(1)), int(m.group(2))
    buf = np.frombuffer(data, dtype=np.uint8, offset=i); out = np.zeros((H, W, 4), np.uint8); p = 0
    for y in range(H):
        if buf[p] == 2 and buf[p + 1] == 2 and (int(buf[p + 2]) << 8 | int(buf[p + 3])) == W:
            p += 4
            for c in range(4):
                x = 0; row = out[y, :, c]
                while x < W:
                    n = int(buf[p]); p += 1
                    if n > 128:
                        n -= 128; row[x:x + n] = buf[p]; p += 1
                    else:
                        row[x:x + n] = buf[p:p + n]; p += n
                    x += n
        else:
            out[y] = buf[p:p + W * 4].reshape(W, 4); p += W * 4
    e = out[..., 3].astype(np.int32)
    f = np.where(e > 0, np.ldexp(1.0, e - 136), 0.0).astype(np.float32)
    return out[..., :3].astype(np.float32) * f[..., None]

def write_hdr(path, img):
    H, W, _ = img.shape
    mx = img.max(axis=2); e = np.zeros_like(mx, dtype=np.int32); m, ex = np.frexp(mx)
    ok = mx > 1e-32
    scale = np.where(ok, m * 256.0 / np.maximum(mx, 1e-32), 0)
    rgbe = np.zeros((H, W, 4), np.uint8)
    rgbe[..., :3] = np.clip(img * scale[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(ok, ex + 128, 0).astype(np.uint8)
    with open(path, 'wb') as f:
        f.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n')
        f.write(f'-Y {H} +X {W}\n'.encode())
        f.write(rgbe.tobytes())

def resize(img, W, H):
    chans = [np.asarray(Image.fromarray(img[..., c]).resize((W, H), Image.BOX)) for c in range(3)]
    return np.stack(chans, axis=2)

def main():
    a1, a4, out = sys.argv[1], sys.argv[2], sys.argv[3]
    sw = int(sys.argv[4]) if len(sys.argv) > 4 else 4096
    rot = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0
    os.makedirs(out, exist_ok=True)
    def roll(im):
        return np.roll(im, int(round(rot / 360.0 * im.shape[1])), axis=1)
    lo = roll(read_hdr(a1)); hi = roll(read_hdr(a4))
    # the game draws the sun as its own shadowed key light, so I clip the sun out of the image-based light
    # (otherwise every rough surface gets a second, blown-out sun in its reflections)
    small = resize(lo, 512, 256); ll = small @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    cap = float(np.percentile(ll[: small.shape[0] // 2], 98.5)) * 1.5
    k = np.minimum(1.0, cap / np.maximum(ll, 1e-6))
    write_hdr(os.path.join(out, 'env.hdr'), small * k[..., None])
    H, W, _ = hi.shape
    # zenith (row 0) to 8 degrees below the horizon
    rows = int(H * (98.0 / 180.0))
    sky = hi[:rows]
    lum = sky @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    scale = float(np.percentile(lum, 99.3)) * 1.25
    srgb = np.clip(sky / scale, 0, 1)
    srgb = np.where(srgb <= 0.0031308, srgb * 12.92, 1.055 * np.power(srgb, 1 / 2.4) - 0.055)
    im = Image.fromarray((srgb * 255 + 0.5).astype(np.uint8))
    sh = int(round(rows * sw / W))
    im.resize((sw, sh), Image.LANCZOS).save(os.path.join(out, 'sky.jpg'), quality=82, optimize=True)
    im.resize((sw // 2, sh // 2), Image.LANCZOS).save(os.path.join(out, 'sky_lo.jpg'), quality=80, optimize=True)
    # stats: horizon band (0..4 deg up), zenith, sun (brightest 1k pixel) as a direction in three's frame
    h0 = int(H * (86.0 / 180.0)); h1 = int(H * 0.5)
    hor = hi[h0:h1].reshape(-1, 3).mean(0); zen = hi[: int(H * 0.08)].reshape(-1, 3).mean(0)
    up = lo[: lo.shape[0] // 2]; k = np.unravel_index(np.argmax(up.sum(2)), up.shape[:2])
    v = (k[0] + 0.5) / lo.shape[0]; u = (k[1] + 0.5) / lo.shape[1]
    phi = (u - 0.5) * 2 * np.pi; theta = v * np.pi
    # three's equirect lookup (equirectUv): u = atan(z, x) / 2pi + 0.5, row 0 = straight up
    el = np.pi / 2 - theta
    d = [float(np.cos(el) * np.cos(phi)), float(np.sin(el)), float(np.cos(el) * np.sin(phi))]
    print(json.dumps({'scale': round(scale, 4), 'horizon': [round(float(x), 4) for x in hor], 'zenith': [round(float(x), 4) for x in zen],
                      'sunPix': [int(k[0]), int(k[1])], 'sunElevDeg': round(90 - theta * 180 / np.pi, 1), 'sunU': round(float(u), 4), 'sunDirGuess': [round(x, 3) for x in d],
                      'sunPeak': [round(float(x), 1) for x in up[k]]}))

main()
