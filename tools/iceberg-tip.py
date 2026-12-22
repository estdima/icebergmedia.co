"""The iceberg cut out of each of the two photos, so that a headline can stand behind it: the hero's (assets/img/iceberg-tip-*.webp)
and Contact's (assets/img/iceberg-contact-tip-*.webp).

    pip install opencv-python-headless numpy pillow
    python tools/iceberg-tip.py dive <the dive photo, 4096 x 4096> [folder to save in]
    python tools/iceberg-tip.py contact assets/img/iceberg-contact-2560.jpg [folder to save in]
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

# area: left, top, width and height of the part of the photo that is worked on
# tip: the part that is saved: .dive-tip and .contact-front in site.css lay it back exactly there
# rough, sure: by hand, in the area's pixels: roughly the ice above the water, and the part of it that is ice for sure
# above: this many rows at the top are sky for sure
# near: how far from the rough outline (in both directions together) the edge may lie
# close, shrink, soft: how the edge is finished (closed gaps, taken in, blurred)
# sizes: the widths of the photo that the page has
PHOTOS = {
    'dive': dict(
        name='iceberg-tip', photo=(4096, 4096), area=(1950, 940, 1500, 860), tip=(1999, 986, 1388, 776),
        rough=[(40, 790), (150, 560), (290, 350), (340, 380), (470, 300), (540, 330), (600, 250), (660, 120), (760, 40), (840, 150),
               (900, 120), (980, 260), (1100, 240), (1220, 420), (1300, 640), (1360, 650), (1440, 790)],
        sure=[(150, 780), (330, 500), (620, 420), (770, 150), (860, 300), (1000, 380), (1130, 380), (1250, 650), (1380, 780)],
        above=30, near=61, close=5, shrink=3, soft=1.3, sizes=(1600, 2400, 3200)),
    'contact': dict(
        name='iceberg-contact-tip', photo=(2560, 2560), area=(280, 580, 940, 560), tip=(300, 600, 880, 500),
        rough=[(20, 515), (100, 350), (180, 215), (240, 270), (295, 210), (355, 250), (420, 85), (470, 25), (520, 95), (556, 78),
               (610, 230), (678, 155), (725, 210), (760, 290), (800, 425), (845, 425), (895, 515)],
        sure=[(60, 500), (190, 280), (300, 270), (380, 260), (450, 110), (490, 90), (560, 130), (600, 270), (680, 220), (740, 330),
              (790, 450), (860, 490), (840, 500), (400, 508)],
        above=20, near=45, close=3, shrink=2, soft=0.9, sizes=(1280, 1920, 2560)),
}

p = PHOTOS[sys.argv[1]]
OUT = Path(sys.argv[3]) if len(sys.argv) > 3 else Path(__file__).resolve().parent.parent / 'assets/img'
photo = cv2.imread(sys.argv[2])
assert photo.shape[1::-1] == p['photo'], 'the positions above are for a photo of %d x %d' % p['photo']
x, y, w, h = p['area']
photo = photo[y:y + h, x:x + w]


def square(n):
    return np.ones((n, n), np.uint8)


# where the ice ends: OpenCV's GrabCut, looking only near the rough outline
guess = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
cv2.fillPoly(guess, [np.array(p['rough'], np.int32)], cv2.GC_PR_FGD)
cv2.fillPoly(guess, [np.array(p['sure'], np.int32)], cv2.GC_FGD)
guess[:p['above']] = cv2.GC_BGD
near = cv2.dilate((guess != cv2.GC_PR_BGD).astype(np.uint8), square(p['near']))
guess[near == 0] = cv2.GC_BGD
cv2.setRNGSeed(0)
cv2.grabCut(photo, guess, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
ice = np.isin(guess, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8) * 255

# one piece without holes, a touch smaller, with a soft edge
outlines, _ = cv2.findContours(ice, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
ice = cv2.drawContours(np.zeros_like(ice), [max(outlines, key=cv2.contourArea)], -1, 255, -1)
ice = cv2.erode(cv2.morphologyEx(ice, cv2.MORPH_CLOSE, square(p['close'])), square(p['shrink']))
edge = cv2.GaussianBlur(ice, (0, 0), p['soft'])

cut = Image.fromarray(np.dstack([photo[:, :, ::-1], edge]))
left, top, width, height = p['tip'][0] - x, p['tip'][1] - y, *p['tip'][2:]
cut = cut.crop((left, top, left + width, top + height))
for size in p['sizes']:
    part = (round(width * size / p['photo'][0]), round(height * size / p['photo'][0]))
    name = OUT / f"{p['name']}-{size}.webp"
    cut.resize(part, Image.LANCZOS).save(name, quality=75, alpha_quality=90, method=6)
    print(name, part, name.stat().st_size)
