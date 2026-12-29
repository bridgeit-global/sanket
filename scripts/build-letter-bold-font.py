"""Build the bold weight of the letter font.

Sakal Marathi only ships in one weight. Chromium's own synthetic bold is not
usable in the PDF export (it does not keep native text), so the regular
outlines are thickened into a real font file. Shaping rules, glyph order and
advance widths are untouched, so bold text shapes exactly like regular text.

"Sakal Marathi" is a Reserved Font Name, so the derived font is renamed.

Usage: pip install fonttools freetype-py && python scripts/build-letter-bold-font.py
"""
import ctypes
from pathlib import Path

import freetype
from fontTools.ttLib import TTFont

FONTS = Path(__file__).resolve().parent.parent / 'public' / 'fonts'
SOURCE = FONTS / 'SakalMarathi-Regular.ttf'
TARGET = FONTS / 'EOfficeMarathi-Bold.ttf'
FAMILY = 'eOffice Marathi'
# Extra stem weight in font units (2048 per em); matches Word's own bold, which
# draws a 0.32pt outline around 10pt text.
STRENGTH = 66

font = TTFont(SOURCE)
units = font['head'].unitsPerEm
face = freetype.Face(str(SOURCE))
face.set_char_size(units * 64, units * 64, 72, 72)  # One pixel per font unit.

glyf = font['glyf']
for index, name in enumerate(font.getGlyphOrder()):
    glyph = glyf[name]
    if glyph.numberOfContours == 0:
        continue
    face.load_glyph(index, freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_NO_BITMAP)
    outline = face.glyph.outline
    error = freetype.FT_Outline_EmboldenXY(
        ctypes.byref(outline._FT_Outline), STRENGTH * 64, STRENGTH * 64
    )
    if error:
        raise SystemExit(f'Could not embolden {name}: {error}')
    from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
    from fontTools.ttLib.tables.ttProgram import Program
    from array import array

    bold = Glyph()
    bold.numberOfContours = len(outline.contours)
    bold.endPtsOfContours = list(outline.contours)
    # FreeType grows shapes up and to the right; centre them again.
    bold.coordinates = GlyphCoordinates(
        [
            (round(x / 64 - STRENGTH / 2), round(y / 64 - STRENGTH / 2))
            for x, y in outline.points
        ]
    )
    bold.flags = array('B', [tag & 1 for tag in outline.tags])
    bold.program = Program()
    bold.program.fromBytecode(b'')
    glyf[name] = bold
    bold.recalcBounds(glyf)
    advance, _ = font['hmtx'][name]
    font['hmtx'][name] = (advance, bold.xMin)

# Hinting and device metrics describe the regular outlines.
for tag in ('fpgm', 'prep', 'cvt ', 'hdmx', 'LTSH', 'VDMX', 'gasp'):
    if tag in font:
        del font[tag]

font['OS/2'].usWeightClass = 700
font['OS/2'].fsSelection = (font['OS/2'].fsSelection & ~0x40) | 0x20
font['head'].macStyle |= 1
names = {1: FAMILY, 2: 'Bold', 3: f'{FAMILY} Bold', 4: f'{FAMILY} Bold', 6: 'eOfficeMarathi-Bold'}
for record in font['name'].names:
    if record.nameID in names:
        record.string = names[record.nameID]
font.save(TARGET)
print(TARGET, TARGET.stat().st_size)
