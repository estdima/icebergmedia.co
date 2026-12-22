"""The two faces of the coin (assets/img/coin-512.webp, -768 and -1024), as reliefs.

Each face is drawn as heights and turned into slopes, which assets/js/gl/coin.js lights. A file is a tall grey picture of
six squares: slope across, slope up and frosted parts of the front, then the same three of the back. A square covers the
middle of the coin, 0.9 of its radius each way.

    pip install numpy scipy pillow
    python tools/coin-relief.py <folder with SpecialGothic[wdth,wght].ttf and SpecialGothicCondensedOne-Regular.ttf> [folder to save in]
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter

FONTS = Path(sys.argv[1])
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent / 'assets/img'
TEXT, NARROW = 'SpecialGothic[wdth,wght].ttf', 'SpecialGothicCondensedOne-Regular.ttf'
N = 2048  # drawn at this size, saved at half of it
RADIUS = N / 2 / 0.90  # the coin's radius in pixels
CAPITALS = 0.71  # height of a capital letter, as a part of the font size

yy, xx = np.mgrid[0:N, 0:N]
X, Y = (xx + 0.5 - N / 2) / RADIUS, -(yy + 0.5 - N / 2) / RADIUS
FROM_MIDDLE, ANGLE = np.hypot(X, Y), np.arctan2(Y, X)
rng = np.random.default_rng(4)


# ---------- drawing, in coin radii from the middle (y up)
def empty(size=N):
    return Image.new('L', (size, size), 0)


def pixel(x, y):
    return N / 2 + x * RADIUS, N / 2 - y * RADIUS


def font(name, size, wide=None, weight=None):
    f = ImageFont.truetype(str(FONTS / name), round(size))
    if wide:
        f.set_variation_by_axes([weight, wide])
    return f


def line(text, y, height, name, spacing=0, wide=None, weight=None):
    """a centred line of text, its capitals `height` high"""
    im = empty()
    draw = ImageDraw.Draw(im)
    f = font(name, height * RADIUS / CAPITALS, wide, weight)
    widths = [f.getlength(c) for c in text]
    x, base = pixel(0, y)
    x -= (sum(widths) + spacing * RADIUS * (len(text) - 1)) / 2
    for c, w in zip(text, widths):
        draw.text((x, base), c, font=f, fill=255, anchor='ls')
        x += w + spacing * RADIUS
    return np.asarray(im) / 255


def ring_of_text(text, r, height):
    """letters all the way round, upright towards the edge, clockwise from nine o'clock"""
    im = empty()
    size = height * RADIUS / CAPITALS
    f = font(TEXT, size, 112, 640)
    widths = [f.getlength(c) for c in text]
    gap = (2 * math.pi * r * RADIUS - sum(widths)) / len(text)
    at = 0
    for c, w in zip(text, widths):
        a = math.pi - (at + w / 2) / (r * RADIUS)
        at += w + gap
        if c == ' ':
            continue
        box = int(size * 1.6)
        letter = empty(box)
        draw = ImageDraw.Draw(letter)
        if c == '•':
            draw.ellipse([box / 2 - size * 0.10, box / 2 - size * 0.10, box / 2 + size * 0.10, box / 2 + size * 0.10], fill=255)
        else:
            draw.text((box / 2, box / 2 + height * RADIUS / 2), c, font=f, fill=255, anchor='ms')
        letter = letter.rotate(math.degrees(a) - 90, resample=Image.BICUBIC, center=(box / 2, box / 2))
        x, y = pixel((r + height / 2) * math.cos(a), (r + height / 2) * math.sin(a))
        im.paste(255, (round(x - box / 2), round(y - box / 2)), letter)
    return np.asarray(im) / 255


def raised(shape, shoulder, height):
    """a flat top `height` high, with rounded edges `shoulder` wide"""
    inside = distance_transform_edt(shape > 0.5) / RADIUS
    return height * np.sin(np.clip(inside / shoulder, 0, 1) * math.pi / 2)


# ---------- what both faces have: beads, the words round the edge and a thin ring
def border(words):
    count, r, size = 132, 0.853, 0.0135
    turn = ANGLE / (2 * math.pi) * count
    d = np.hypot((turn - np.round(turn)) / count * 2 * math.pi * r, FROM_MIDDLE - r)
    heights = np.sqrt(np.clip(1 - (d / size) ** 2, 0, 1)) * size * 0.9
    frost = (d < size) * 0.55
    letters = ring_of_text(words, 0.700, 0.082)
    ring = (np.abs(FROM_MIDDLE - 0.640) < 0.003).astype(float)
    heights = np.maximum.reduce([heights, raised(letters, 0.010, 0.020), raised(ring, 0.003, 0.006)])
    frost = np.maximum.reduce([frost, (letters > 0.5) * 1.0, ring * 0.6])
    return heights, frost


def slopes(heights, frost, streaks=0):
    heights = gaussian_filter(heights, 1.1)
    down, across = np.gradient(heights * RADIUS)
    nx, ny = streaks - across, down
    length = np.sqrt(nx * nx + ny * ny + 1)

    def half(a):
        return a.reshape(N // 2, 2, N // 2, 2).mean((1, 3))

    def grey(a, scale, middle):
        return np.clip(np.round(half(a) * scale + middle), 0, 255).astype(np.uint8)

    return [grey(nx / length, 127.5, 127.5), grey(ny / length, 127.5, 127.5), grey(gaussian_filter(frost, 0.8), 255, 0)]


# ---------- the front: the 3, cut to a ridge like a prism, and MONTHS under it
heights, frost = border('RESULTS GUARANTEE • RESULTS GUARANTEE • ')
three = line('3', -0.165, 0.620, NARROW)
inside = distance_transform_edt(three > 0.5) / RADIUS
ridge = np.minimum(np.where(inside > 0, 0.010 + 0.62 * np.minimum(inside, inside.max() * 0.98), 0), 0.060)
months = line('MONTHS', -0.395, 0.108, TEXT, 0.022, 118, 650)
heights = np.maximum.reduce([heights, ridge, raised(months, 0.012, 0.020)])
frost = np.maximum.reduce([frost, (three > 0.5) * 1.0, (months > 0.5) * 1.0])
front = slopes(heights, frost)

# ---------- the back: the iceberg of the logo cut into facets, on the water. Points are in the logo's own units, with a height
rng.standard_normal((2, N, N))  # keeps the streaks below the same as in the files on the site
heights, frost = border('ICEBERG MEDIA • ICEBERG MEDIA • ')
SCALE, MIDDLE, WATER = 0.0118, (60, 52), 69
POINTS = {
    'a': (36, 66, 0), 'b': (50, 42, 0), 'c': (56, 48, 0.08), 't': (62, 10, 0), 'd': (74, 38, 0), 'e': (84, 66, 0),
    'm': (61, 30, 0.24), 'n': (58.5, 57, 0.42), 'o': (50, 57, 0.27), 'q': (69, 56, 0.33), 'f': (61, 66, 0.14), 'g': (46, 66, 0.07), 'h': (75, 66, 0.07),
    '1': (66.5, 28, 0.15), '2': (68.5, 43, 0.33), '3': (76.5, 54, 0.15), '4': (62, 46, 0.40), '5': (53, 51, 0.20), '6': (43.5, 57, 0.14),
    'u': (40, 72, 0), 'v': (80, 72, 0), 'w': (73, 87, 0), 'x': (60, 93, 0), 'y': (47, 87, 0),
    'r': (54, 79, 0.26), 's': (66, 76, 0.30), 'z': (59, 72, 0.12), '7': (62, 85, 0.20),
}
ABOVE = 'bc5 b5o b6a b6o 6ag 6go c4n c5n 5no tcm cm4 tm1 t1d m41 142 12d d23 d3e 2q3 4nq 4q2 qh3 3he nqf qfh nfo ofg'
BELOW = 'uyr uzr zrs zvs vws r7s 7ws 7xw 7xy 7yr'


def on_coin(x, y):
    return (x - MIDDLE[0]) * SCALE, -(y - MIDDLE[1]) * SCALE


facets, ice = np.zeros((N, N)), np.zeros((N, N), bool)
for facet in f'{ABOVE} {BELOW}'.split():
    corners = [on_coin(*POINTS[c][:2]) for c in facet]
    im = empty()
    ImageDraw.Draw(im).polygon([pixel(*p) for p in corners], fill=255)
    here = np.asarray(im) > 0
    a, b, c = np.linalg.solve([[x, y, 1] for x, y in corners], [POINTS[c][2] * 0.16 for c in facet])
    facets[here] = (a * X + b * Y + c)[here]
    ice |= here
water = on_coin(0, WATER)[1]
dry = Y > water
heights = np.maximum(heights, np.where(ice, facets + 0.016 * np.clip(distance_transform_edt(ice) / RADIUS / 0.008, 0, 1), 0))
frost = np.maximum(frost, np.where(dry, 1.0, 0.62) * ice)
streaks = gaussian_filter(rng.standard_normal((N, N)), (14, 1.2))  # fine lines running down the ice
streaks *= 0.045 / streaks.std() * ice * dry
# the water line, and under it fine level lines as an engraver cuts them, lighter over the ice
level = Y - water - 0.0040 * np.sin(X * 30) - 0.0026 * np.sin(X * 67 + 1)
field = np.clip((0.628 - FROM_MIDDLE) / 0.006, 0, 1)
surface = np.exp(-(level / 0.0045) ** 2) * field * np.clip(1 - 2.6 * gaussian_filter(np.where(dry, ice, False).astype(float), 5), 0, 1)
STEP = 0.0215
lines = (level + 0.0016 * np.sin(X * 52 + Y * 90)) / STEP
lines = np.exp(-((lines - np.round(lines)) * STEP / 0.0030) ** 2) * (level < -0.012) * field
lines *= np.clip(1 - (-level - 0.02) / 0.62, 0.25, 1) * (1 - 0.78 * np.clip(gaussian_filter(ice.astype(float), 3), 0, 1))
back = slopes(heights + surface * 0.010 + lines * 0.0052, np.maximum.reduce([frost, surface * 0.95, lines * 0.55]), streaks)

sheet = Image.fromarray(np.vstack(front + back))
for size, quality in ((512, 68), (768, 65), (1024, 62)):
    name = OUT / f'coin-{size}.webp'
    sheet.resize((size, size * 6), Image.LANCZOS).save(name, quality=quality, method=6)
    print(name, name.stat().st_size)
