"""The iceberg cut out of the hero photo (assets/img/iceberg-tip-*.webp), so the headline can stand behind it.

    pip install opencv-python-headless numpy pillow
    python tools/iceberg-tip.py <the dive photo, 4096 x 4096> [folder to save in]
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent / 'assets/img'
PHOTO = 4096
AREA = (1950, 940, 1500, 860)  # left, top, width and height of the part that is worked on, in the photo
TIP = (1999, 986, 1388, 776)  # the part that is saved: .dive-tip in site.css lays it back exactly there
# by hand, in the area's pixels: roughly the ice above the water, and the part of it that is ice for sure
ROUGH = [(40, 790), (150, 560), (290, 350), (340, 380), (470, 300), (540, 330), (600, 250), (660, 120), (760, 40), (840, 150),
         (900, 120), (980, 260), (1100, 240), (1220, 420), (1300, 640), (1360, 650), (1440, 790)]
SURE = [(150, 780), (330, 500), (620, 420), (770, 150), (860, 300), (1000, 380), (1130, 380), (1250, 650), (1380, 780)]

photo = cv2.imread(sys.argv[1])
assert photo.shape[:2] == (PHOTO, PHOTO), 'the positions above are for the 4096 x 4096 photo'
x, y, w, h = AREA
photo = photo[y:y + h, x:x + w]

# where the ice ends: OpenCV's GrabCut, looking only near the rough outline
guess = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
cv2.fillPoly(guess, [np.array(ROUGH, np.int32)], cv2.GC_PR_FGD)
cv2.fillPoly(guess, [np.array(SURE, np.int32)], cv2.GC_FGD)
guess[:30] = cv2.GC_BGD
near = cv2.dilate((guess != cv2.GC_PR_BGD).astype(np.uint8), np.ones((61, 61), np.uint8))
guess[near == 0] = cv2.GC_BGD
cv2.setRNGSeed(0)
cv2.grabCut(photo, guess, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
ice = np.isin(guess, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8) * 255

# one piece without holes, a touch smaller, with a soft edge
outlines, _ = cv2.findContours(ice, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
ice = cv2.drawContours(np.zeros_like(ice), [max(outlines, key=cv2.contourArea)], -1, 255, -1)
ice = cv2.erode(cv2.morphologyEx(ice, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), np.ones((3, 3), np.uint8))
edge = cv2.GaussianBlur(ice, (0, 0), 1.3)

cut = Image.fromarray(np.dstack([photo[:, :, ::-1], edge]))
left, top = TIP[0] - x, TIP[1] - y
cut = cut.crop((left, top, left + TIP[2], top + TIP[3]))
for size in (1600, 2400, 3200):  # the photo's own sizes
    part = (round(TIP[2] * size / PHOTO), round(TIP[3] * size / PHOTO))
    name = OUT / f'iceberg-tip-{size}.webp'
    cut.resize(part, Image.LANCZOS).save(name, quality=75, alpha_quality=90, method=6)
    print(name, part, name.stat().st_size)
