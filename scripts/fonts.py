"""Make the two embedded web fonts (Phase 4b). Run once when the fonts or the character set change; the results are kept
in src/ui/theme/fonts/ and the build puts them into the single HTML file (no network at run time).

  python scripts/fonts.py [Cairo-VariableFont_slnt,wght.ttf] [DMMono-Regular.ttf] [DMMono-Medium.ttf]

Default inputs: the copies installed for this user on Windows (%LOCALAPPDATA%\\Microsoft\\Windows\\Fonts), from Google
Fonts. Both families are under the SIL Open Font License 1.1 (src/ui/theme/fonts/OFL.txt); subsetting is allowed by it,
and the subsets keep the original names because neither family declares a Reserved Font Name.
  - Cairo (D2 skin, both skins' Arabic on paper): variable font cut to upright (slnt 0) and weights 400-700, Arabic and
    Latin characters the app uses.
  - DM Mono Regular and Medium (D1 skin numbers): Latin, digits and the symbols around numbers.
Needs fontTools and brotli (pip install fonttools brotli).
"""
import io
import os
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'ui', 'theme', 'fonts')
WIN = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Microsoft', 'Windows', 'Fonts')

LATIN = [(0x20, 0x7E), (0xA0, 0xFF), (0x2010, 0x2027), (0x2030, 0x203A), (0x2122, 0x2122), (0x2190, 0x2193),
         (0x2212, 0x2212), (0x2248, 0x2248), (0x2260, 0x2260), (0x2264, 0x2265), (0x25B2, 0x25BC), (0x2713, 0x2713),
         (0x2717, 0x2717)]
ARABIC = [(0x0600, 0x06FF), (0x200C, 0x200F), (0x2066, 0x2069), (0xFD3E, 0xFD3F)]


def codepoints(ranges):
    return [c for a, b in ranges for c in range(a, b + 1)]


def cut(font, ranges, out):
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']           # Arabic joining forms, ligatures, tabular figures
    opts.name_IDs = ['*']                  # keep copyright and licence records
    opts.name_languages = ['*']
    opts.notdef_outline = True
    opts.hinting = False
    s = subset.Subsetter(opts)
    s.populate(unicodes=codepoints(ranges))
    s.subset(font)
    font.flavor = 'woff2'
    font.save(out)
    print(os.path.relpath(out, ROOT), os.path.getsize(out), 'bytes')


def main():
    a = sys.argv[1:]
    cairo = a[0] if len(a) > 0 else os.path.join(WIN, 'Cairo-VariableFont_slnt,wght.ttf')
    mono_r = a[1] if len(a) > 1 else os.path.join(WIN, 'DMMono-Regular.ttf')
    mono_m = a[2] if len(a) > 2 else os.path.join(WIN, 'DMMono-Medium.ttf')
    os.makedirs(OUT, exist_ok=True)
    f = TTFont(cairo)
    f = instancer.instantiateVariableFont(f, {'slnt': 0, 'wght': (400, 700)})
    buf = io.BytesIO(); f.save(buf); buf.seek(0); f = TTFont(buf)  # a clean copy for the subsetter
    cut(f, ARABIC + LATIN, os.path.join(OUT, 'cairo.woff2'))
    cut(TTFont(mono_r), LATIN, os.path.join(OUT, 'dmmono-400.woff2'))
    cut(TTFont(mono_m), LATIN, os.path.join(OUT, 'dmmono-500.woff2'))


if __name__ == '__main__':
    main()
