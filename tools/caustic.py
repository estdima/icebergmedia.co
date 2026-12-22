"""The light that moving water throws on things (assets/img/caustic.webp).

Sunlight is bent by two tiling, wavy surfaces and counted where it lands; one pattern goes in the red channel, one in
the green. The scenes slide the two over each other (waterlight() in assets/js/gl/core.js).

    pip install numpy scipy pillow
    python tools/caustic.py
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

OUT = Path(__file__).resolve().parent.parent / 'assets/img/caustic.webp'
SIZE = 512  # the pattern is worked out at this size and saved at 320
RAYS = 2560  # light rays along each side


def pattern(seed, depth, waves, falloff, count=60):
    """Where the light lands under one surface: `count` waves of up to `waves` crests across, that tile."""
    rng = np.random.default_rng(seed)
    u = (np.arange(RAYS) + 0.5) / RAYS
    x, y = np.meshgrid(u, u)
    slope_x = np.zeros((RAYS, RAYS), np.float32)
    slope_y = np.zeros((RAYS, RAYS), np.float32)
    made = 0
    while made < count:
        k = rng.integers(-waves, waves + 1, 2)
        length = np.hypot(*k)
        if length < 1.5 or length > waves + 0.5:
            continue
        height = 1.0 / length**falloff
        phase = rng.random() * 2 * np.pi
        made += 1
        s = -np.sin(2 * np.pi * (k[0] * x + k[1] * y) + phase).astype(np.float32) * height * 2 * np.pi
        slope_x += s * k[0]
        slope_y += s * k[1]
    px = ((x + depth * slope_x) % 1 * SIZE).astype(np.int32).ravel()
    py = ((y + depth * slope_y) % 1 * SIZE).astype(np.int32).ravel()
    light = np.bincount(py * SIZE + px, minlength=SIZE * SIZE).reshape(SIZE, SIZE).astype(np.float32)
    light = gaussian_filter(light / light.mean(), 1.0, mode='wrap')
    return (np.clip((light - 0.45) / 5.0, 0, 1) ** 0.6 * 255).astype(np.uint8)


red = pattern(12, 0.0030, 8, 1.9)
green = pattern(9, 0.0026, 7, 1.9)
picture = Image.merge('RGB', [Image.fromarray(red), Image.fromarray(green), Image.new('L', (SIZE, SIZE))])
picture.resize((320, 320), Image.LANCZOS).save(OUT, quality=78, method=6)
print(OUT, OUT.stat().st_size)
