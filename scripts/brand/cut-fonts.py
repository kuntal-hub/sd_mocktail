"""Cuts the font files of the site (src/fonts) out of the original fonts (D-240, D-247).

Not part of the build: the results are in the repository. To repeat it (Python 3.11+):
  pip install fonttools brotli
  python scripts/brand/cut-fonts.py "AnekBangla[wdth,wght].ttf"     (github.com/google/fonts, ofl/anekbangla)
Tiro Bangla is read from scripts/brand/fonts. Afterwards run compare-fonts.py. The ranges stand in src/lib/fonts.ts too.

What goes: weights that the design does not use (100-399 and 601-800) and the width axis of Anek.
What stays: every Bengali glyph, every joining and mark rule, and tabular digits.
Basic Latin (letters, digits, usual signs and the rupee sign) is a file of its own, because every page needs it and
hardly any page needs the rest. It is not put into the Bengali file: the two scripts together need 30 KB more there,
for the spacing of pairs of one Bengali and one Latin letter.
"""
import io
import pathlib
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = pathlib.Path(__file__).resolve().parents[2]
DEST = ROOT / "src" / "fonts"
# Tiro uses some of these for Bengali conjuncts too, so every file keeps them.
RULES = "calt ccmp dist dnom frac kern liga lnum mark mkmk numr rclt rvrn tnum".split()
SCRIPTS = {
    "basic": (
        "U+0020-007E,U+00A0,U+00A9,U+00B7,U+00D7,U+2013-2014,U+2018-2019,U+201C-201D,U+2022,U+2026,U+20B9,U+2212",
        RULES,
    ),
    # With the space, the plain letters and the marks, because many accented letters are put together from them.
    "latin": (
        "U+0020,U+0041-005A,U+0061-007A,U+0300-036F,"
        "U+00A1-00A8,U+00AA-00B6,U+00B8-00D6,U+00D8-02FF,U+1D00-1DBF,U+1E00-1EFF,U+2000-200B,"
        "U+2010-2012,U+2015-2017,U+201A-201B,U+201E-2021,U+2023-2025,U+2027-206F,U+20A0-20B8,U+20BA-20C4,U+2113,U+2122,"
        "U+2191,U+2193,U+2215,U+2C60-2C7F,U+A720-A7FF,U+FEFF,U+FFFD",
        RULES,
    ),
    "bengali": (
        "U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0-1CF7,U+200C-200D,U+25CC,U+A8F1,U+11DF0-11DF1",
        "abvm abvs akhn blwf blwm blws cjct half haln init nukt pres pstf psts rphf vatu".split() + RULES,
    ),
}


def in_memory(font):
    data = io.BytesIO()
    font.save(data)
    data.seek(0)
    return TTFont(data)


def anek(weight):
    return lambda: in_memory(instancer.instantiateVariableFont(TTFont(sys.argv[1]), {"wdth": 100, "wght": weight}))


SOURCES = {
    "tiro-bangla-{}": lambda: TTFont(ROOT / "scripts" / "brand" / "fonts" / "TiroBangla-Regular.ttf"),
    "anek-bangla-{}-400-500": anek((400, 500)),
    "anek-bangla-{}-600": anek(600),
}
for name, load in SOURCES.items():
    for script, (ranges, rules) in SCRIPTS.items():
        font = load()
        options = subset.Options(layout_features=rules, hinting=False, name_IDs=["*"], notdef_outline=True)
        cutter = subset.Subsetter(options)
        cutter.populate(unicodes=subset.parse_unicodes(ranges))
        cutter.subset(font)
        font.flavor = "woff2"
        path = DEST / f"{name.format(script)}.woff2"
        font.save(path)
        print(path.name, path.stat().st_size)
