"""Generate a seamless (tileable) oak grain-board texture, grain running vertically,
with randomly placed dark knots. Colours sampled from the user's reference photo."""
import numpy as np
from PIL import Image, ImageFilter
import sys

W, H = 1400, 2800          # tile size in image pixels (shown at half size in CSS for sharpness)
rng = np.random.default_rng(int(sys.argv[1]) if len(sys.argv) > 1 else 7)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def pnoise(sx, sy, seed_scale=1.0):
    """Periodic smooth noise: white noise low-passed in frequency space (wraps at edges)."""
    n = rng.standard_normal((H, W)).astype(np.float32)
    fy = np.fft.fftfreq(H)[:, None]; fx = np.fft.fftfreq(W)[None, :]
    g = np.exp(-2 * (np.pi ** 2) * ((fx * sx) ** 2 + (fy * sy) ** 2))
    out = np.real(np.fft.ifft2(np.fft.fft2(n) * g)).astype(np.float32)
    out -= out.mean(); out /= (out.std() + 1e-6)
    return out

def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
LIGHT, MID, DARK, STREAK = hexrgb('#DDAD72'), hexrgb('#CB955B'), hexrgb('#B87B44'), hexrgb('#9C6234')
KNOT_CORE, KNOT_MID, KNOT_HALO = hexrgb('#24150C'), hexrgb('#4B2A16'), hexrgb('#8E5128')

# ---- boards (vertical strips), widths sum to W so the tile wraps cleanly
widths = []
while sum(widths) < W:
    widths.append(int(rng.uniform(150, 300)))
widths = np.array(widths, np.float32) * (W / sum(widths))
edges = np.concatenate([[0], np.cumsum(widths)])
board = np.searchsorted(edges, xx, side='right') - 1
board = np.clip(board, 0, len(widths) - 1)
nb = len(widths)
tone = rng.uniform(-0.10, 0.10, nb)[board]          # per-board colour shift
period = rng.uniform(16, 30, nb)[board]              # grain spacing per board
phase = rng.uniform(0, 100, nb)[board]

# ---- grain coordinate with slow meander
u = xx + 30 * pnoise(70, 700) + 9 * pnoise(25, 220) + 1.2 * pnoise(6, 60)

# ---- knots: deflect grain around them, then paint them
knots = []
area = W * H
n_knots = rng.integers(6, 9)
for _ in range(n_knots):
    big = rng.random() < 0.55
    rx = rng.uniform(18, 36) if big else rng.uniform(7, 13)
    ry = rx * rng.uniform(1.4, 2.2)
    knots.append((rng.uniform(0, W), rng.uniform(0, H), rx, ry, big))

def tor(d, L): return (d + L / 2) % L - L / 2    # toroidal distance, keeps tile seamless

knot_ring = np.zeros((H, W), np.float32)
eyes = []
for cx, cy, rx, ry, big in knots:
    dx = tor(xx - cx, W); dy = tor(yy - cy, H)
    infl = np.exp(-((dx / (rx * 3.2)) ** 2 + (dy / (ry * 4.5)) ** 2))
    u += np.sign(dx) * infl * rx * 2.6                 # grain bows around the knot
    r = np.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
    knot_ring = np.maximum(knot_ring, np.exp(-((r - 1.7) / 1.0) ** 2) * (0.6 if big else 0.4))
    eyes.append((cx, cy, rx, ry))

# ---- grain lines: thin darker streaks that fade in and out along their length
t = (u + phase) / period + 0.18 * pnoise(5, 120)
eyew = np.zeros((H, W), np.float32)
for cx, cy, rx, ry in eyes:   # concentric 'eye' rings around each knot, blending into the grain
    dx = tor(xx - cx, W); dy = tor(yy - cy, H)
    r = np.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
    w = np.exp(-(r / 2.6) ** 2)
    eyew = np.maximum(eyew, np.exp(-(r / 3.4) ** 2))
    t = t + w * r * 0.9
f = t - np.floor(t)
lines = np.exp(-((f - 0.5) / 0.07) ** 2) + 0.5 * np.exp(-((f - 0.5) / 0.22) ** 2)
lines *= np.clip(0.6 + 0.5 * pnoise(8, 300), 0, 1.1)
t2 = (u * 1.0 + phase * 3) / (period * 0.24) + 0.3 * pnoise(3, 80)
f2 = t2 - np.floor(t2)
fine = np.exp(-((f2 - 0.5) / 0.12) ** 2) * np.clip(0.5 + 0.5 * pnoise(3, 120), 0, 1)
fine *= (1 - eyew)
pores = pnoise(1.2, 7)                               # short vertical pore flecks
cloud = pnoise(90, 500)                               # broad light/dark cloudiness

shade = 0.5 + 0.22 * cloud + tone
col = LIGHT[None, None] * (1 - shade[..., None]) + MID[None, None] * shade[..., None]
col = col * (1 - 0.42 * lines[..., None]) + STREAK[None, None] * 0.42 * lines[..., None]
col = col * (1 - 0.18 * fine[..., None]) + DARK[None, None] * 0.18 * fine[..., None]
col += (pores * 3.0)[..., None]
col = col * (1 - knot_ring[..., None] * 0.35) + KNOT_HALO[None, None] * knot_ring[..., None] * 0.35

# ---- paint knot bodies: dark halo, cracked near-black core with a ragged edge
edge_noise = pnoise(5, 5)
for cx, cy, rx, ry, big in knots:
    dx = tor(xx - cx, W); dy = tor(yy - cy, H)
    r = np.sqrt((dx / rx) ** 2 + (dy / ry) ** 2) + 0.12 * edge_noise
    halo = np.clip(1.55 - r, 0, 1) ** 1.3
    col = col * (1 - halo[..., None] * 0.55) + KNOT_HALO[None, None] * halo[..., None] * 0.55
    body = np.clip((1.0 - r) / 0.12, 0, 1)
    ang = np.arctan2(dy / ry, dx / rx)
    cracks = (np.abs(np.sin(ang * rng.integers(2, 5) + 1.5 * edge_noise)) > 0.95) & (r < 0.8) & big
    inner = KNOT_MID * (1 - np.clip(1 - r, 0, 1)[..., None]) + KNOT_CORE * np.clip(1 - r, 0, 1)[..., None]
    inner = np.where(cracks[..., None], KNOT_CORE * 0.6, inner)
    if big:  # concentric rings inside large knots
        rings = 0.5 + 0.5 * np.sin(r * 18 + edge_noise)
        inner = inner * (0.85 + 0.15 * rings[..., None])
    col = col * (1 - body[..., None]) + inner * body[..., None]

# ---- faint glue lines between boards
seam = np.zeros((H, W), np.float32)
for e in edges[1:-1]:
    seam = np.maximum(seam, np.exp(-((xx - e) / 0.9) ** 2))
col = col * (1 - 0.18 * seam[..., None])

img = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), 'RGB')
img = img.filter(ImageFilter.GaussianBlur(0.35))
out = sys.argv[2] if len(sys.argv) > 2 else 'wood.jpg'
img.save(out, quality=80, optimize=True, progressive=True)
print(out, img.size, f'{n_knots} knots', f'{nb} boards')
