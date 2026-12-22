"""The site's fonts (assets/fonts/special-gothic-*.woff2) from the originals: only the characters and widths it uses.

Special Gothic, by Alistair McCready, under the SIL Open Font License: https://github.com/google/fonts/tree/main/ofl
(folders specialgothic, specialgothiccondensedone and specialgothicexpandedone).

    pip install fonttools brotli
    python tools/fonts.py <folder with the three .ttf files>
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SOURCE = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'assets/fonts'
LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
LATIN_EXT = 'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C4'
FEATURES = ['kern', 'liga', 'mark', 'mkmk', 'ccmp', 'locl', 'calt', 'lnum', 'tnum', 'case']


def characters(ranges):
    out = []
    for part in ranges.split(','):
        ends = part[2:].split('-')
        out += range(int(ends[0], 16), int(ends[-1], 16) + 1)
    return out


def cut_down(font, ranges):
    options = subset.Options()
    options.layout_features = FEATURES
    options.notdef_outline = True
    options.hinting = False
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=characters(ranges))
    cutter.subset(font)
    return font


def save(font, name):
    font.flavor = 'woff2'
    font.save(OUT / name)
    print(name, (OUT / name).stat().st_size)


def find(start):
    return next(p for p in sorted(SOURCE.glob('*.ttf')) if p.name.startswith(start))


# the text cut keeps its weights from 400 to 600, at normal width
for ranges, name in ((LATIN, 'special-gothic-latin.woff2'), (LATIN_EXT, 'special-gothic-latin-ext.woff2')):
    font = cut_down(TTFont(find('SpecialGothic[')), ranges)
    for glyph in font.getGlyphOrder():
        font['gvar'].variations.setdefault(glyph, [])  # characters with no variations (such as line breaks)
    save(instancer.instantiateVariableFont(font, {'wdth': 100, 'wght': (400, 600)}), name)
save(cut_down(TTFont(find('SpecialGothicCondensedOne')), LATIN), 'special-gothic-condensed-latin.woff2')
save(cut_down(TTFont(find('SpecialGothicExpandedOne')), LATIN), 'special-gothic-expanded-latin.woff2')
