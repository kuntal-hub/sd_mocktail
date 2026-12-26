"""Proves that the cut fonts join Bengali exactly like the complete ones (D-240).

  pip install fonttools brotli uharfbuzz
  python scripts/brand/compare-fonts.py "AnekBangla[wdth,wght].ttf"

Shapes every Bengali word of the app and every two-letter conjunct with every vowel sign, plus the usual
three-letter ones, with HarfBuzz (the engine of Chrome, Firefox and Android), and compares the outlines and
places of all glyphs. Weights are cut in whole units, so a point may move by up to 2 of 1000 units.
"""
import io
import itertools
import pathlib
import re
import sys

import uharfbuzz as hb
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
FONTS = ROOT / "src" / "fonts"
TIRO = ROOT / "scripts" / "brand" / "fonts" / "TiroBangla-Regular.ttf"
CHECKS = [("tiro-bangla-{}", None), ("anek-bangla-{}-400-500", 400), ("anek-bangla-{}-400-500", 450), ("anek-bangla-{}-400-500", 500), ("anek-bangla-{}-600", 600)]
HASANT = "\u09cd"

words = set()
for path in [*(ROOT / "messages" / "bn").glob("*.json"), *(ROOT / "src").rglob("*.ts*"), *(ROOT / "scripts").rglob("*.ts")]:
    words |= set(re.findall(r"[\u0980-\u09FF\u0964\u0965\u200c\u200d]+", path.read_text("utf8")))
in_app = len(words)
letters = [chr(c) for c in [*range(0x995, 0x9A9), *range(0x9AA, 0x9B1), 0x9B2, *range(0x9B6, 0x9BA), 0x9DC, 0x9DD, 0x9DF, 0x9F0, 0x9F1]]
signs = ["", *"\u09be\u09bf\u09c0\u09c1\u09c2\u09c3\u09c7\u09c8\u09cb\u09cc\u0981\u09cd"]
for a, b in itertools.product(letters, letters):
    words.update(a + HASANT + b + sign for sign in signs)
    words.add("\u09b0" + HASANT + a + HASANT + b)
    words.update(a + HASANT + b + HASANT + c for c in "\u09af\u09b0\u09ac\u09ae\u09a8\u09b2\u09a4\u09a5\u09a7")


REST = {chr(c) for c in range(0xA1, 0x180) if chr(c) not in "\u00a9\u00b7\u00d7"}
BASIC = "".join(map(chr, range(0x20, 0x7F))) + "\u00a0\u00a9\u00b7\u00d7\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20b9\u2212"
basic = {BASIC, "AVATAR To We fi fl ffi 1/2", "\u20b91,23,456.78", "0123456789"}


def shaper(path, axes):
    font = TTFont(path)
    font.flavor = None
    data = io.BytesIO()
    font.save(data)
    face = hb.Font(hb.Face(data.getvalue()))
    if axes:
        face.set_variations(axes)
    outlines = {}

    def outline(glyph):
        if glyph not in outlines:
            points = []
            draw = hb.DrawFuncs()
            draw.set_move_to_func(lambda x, y, _: points.append((x, y)))
            draw.set_line_to_func(lambda x, y, _: points.append((x, y)))
            draw.set_quadratic_to_func(lambda a, b, x, y, _: points.append((a, b, x, y)))
            draw.set_cubic_to_func(lambda a, b, c, d, x, y, _: points.append((a, b, c, d, x, y)))
            face.draw_glyph(glyph, draw, None)
            outlines[glyph] = points
        return outlines[glyph]

    def shape(word, rules=None):
        buffer = hb.Buffer()
        buffer.add_str(word)
        buffer.guess_segment_properties()
        hb.shape(face, buffer, rules)
        return [(outline(i.codepoint), i.codepoint == 0, (p.x_advance, p.x_offset, p.y_offset)) for i, p in zip(buffer.glyph_infos, buffer.glyph_positions)]

    return shape


def difference(one, two):
    """Largest distance between two shaped words, or infinity if they are drawn differently."""
    if len(one) != len(two):
        return float("inf")
    most = 0
    for (points, missing, place), (points2, missing2, place2) in zip(one, two):
        if missing != missing2 or [len(p) for p in points] != [len(p) for p in points2]:
            return float("inf")
        pairs = [*zip(points, points2), (place, place2)]
        most = max(most, *(abs(u - v) for p, q in pairs for u, v in zip(p, q)))
    return most


failed = False
for name, weight in CHECKS:
    whole = shaper(sys.argv[1] if weight else TIRO, {"wght": weight, "wdth": 100} if weight else None)
    axes = {"wght": weight} if name.endswith("500") else None
    for script, texts in (("bengali", words), ("basic", basic), ("latin", REST)):
        path = FONTS / f"{name.format(script)}.woff2"
        cut = shaper(path, axes)
        differences = {text: difference(whole(text), cut(text)) for text in texts}
        if weight and script == "basic":  # digits of one width, as prices use them
            differences["tnum"] = difference(whole("0123456789", {"tnum": True}), cut("0123456789", {"tnum": True}))
        bad = [text for text, size in differences.items() if size > 2.5]
        failed = failed or bool(bad)
        print(f"{path.name} at {weight or 400}: {len(texts)} texts, {len(bad)} different, largest rounding {max(differences.values()):.1f} units", ascii(bad[:5]))
print(f"{in_app} of the words are from the app")
sys.exit(1 if failed else 0)
