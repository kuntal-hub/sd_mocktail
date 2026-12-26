"""Cuts the two Anek Bangla files the site uses out of the original variable font (D-240).

Not part of the build: the results are in src/fonts. To repeat it (Python 3.11+):
  pip install fonttools brotli
  python scripts/brand/cut-anek.py "AnekBangla[wdth,wght].ttf"     (github.com/google/fonts, ofl/anekbangla)

What goes: weights that the design does not use (100-399 and 601-800) and the width axis.
What stays: every Bengali glyph, every joining and mark rule, and tabular digits. The result was compared
with the complete font over 32,825 words and conjuncts at 400, 450, 500 and 600: the same shapes in the same places.
"""
import io
import pathlib
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

DEST = pathlib.Path(__file__).resolve().parents[2] / "src" / "fonts"
RANGES = {
    "bengali": "U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,"
    "U+200C-200D,U+25CC,U+A8F1,U+11DF0-11DF1",
    # U+20B9 is the rupee sign: an English price must not need the Bengali file.
    "latin": "U+0000-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1EFF,U+2000-206F,U+20A0-20C4,U+2113,U+2122,U+2191,U+2193,"
    "U+2212,U+2215,U+2C60-2C7F,U+A720-A7FF,U+FEFF,U+FFFD",
}
FEATURES = {
    "bengali": "abvm abvs akhn blwf blwm blws cjct dist half haln init kern mark nukt pres pstf psts rphf rvrn vatu".split(),
    "latin": "ccmp dist dnom frac kern liga mark mkmk numr rvrn tnum".split(),
}


def keep_light_forms_light(font):
    """Five signs have another form in light weights only (feature rvrn). Cutting loses the empty rule that
    says "nothing changes elsewhere", and the light form would then appear at 500 too."""
    table = font["GSUB"].table
    for record in table.FeatureList.FeatureRecord:
        if record.FeatureTag == "rvrn":
            record.Feature.LookupListIndex = []
            record.Feature.LookupCount = 0
    variations = getattr(table, "FeatureVariations", None)
    for record in variations.FeatureVariationRecord if variations else []:
        if not (record.ConditionSet and record.ConditionSet.ConditionTable):
            for item in record.FeatureTableSubstitution.SubstitutionRecord:
                item.Feature.LookupListIndex = []
                item.Feature.LookupCount = 0


for label, weight in (("400-500", (400, 500)), ("600", 600)):
    for script, ranges in RANGES.items():
        font = TTFont(sys.argv[1])
        keep_light_forms_light(font)
        font = instancer.instantiateVariableFont(font, {"wdth": 100, "wght": weight})
        memory = io.BytesIO()
        font.save(memory)
        memory.seek(0)
        font = TTFont(memory)
        options = subset.Options(layout_features=FEATURES[script], hinting=False, name_IDs=["*"], notdef_outline=True)
        cutter = subset.Subsetter(options)
        cutter.populate(unicodes=subset.parse_unicodes(ranges))
        cutter.subset(font)
        keep_light_forms_light(font)
        font.flavor = "woff2"
        path = DEST / f"anek-bangla-{script}-{label}.woff2"
        font.save(path)
        print(path.name, path.stat().st_size)
