"""Tile frames into a labelled contact sheet (Pillow; Remotion's ffmpeg has no tile filter).

  python scripts/contact_sheet.py OUT.jpg COLS TILE_WIDTH frame1.jpg frame2.jpg ...
Each tile is labelled with its timestamp, taken from the tNN.N.jpg filename.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

out, cols, tw, *files = sys.argv[1:]
cols, tw = int(cols), int(tw)
ims = [Image.open(f).convert("RGB") for f in files]
th = round(tw * ims[0].height / ims[0].width)
pad, label_h = 8, 26
rows = -(-len(ims) // cols)
sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + label_h + pad) + pad), "#080E19")
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 17)
except OSError:
    font = ImageFont.load_default()
for i, (im, f) in enumerate(zip(ims, files)):
    x = pad + (i % cols) * (tw + pad)
    y = pad + (i // cols) * (th + label_h + pad)
    sheet.paste(im.resize((tw, th), Image.LANCZOS), (x, y + label_h))
    stamp = Path(f).stem.lstrip("t")
    m, s = divmod(float(stamp), 60)
    draw.text((x + 2, y + 3), f"{int(m)}:{s:04.1f}", fill="#D6B477", font=font)
sheet.save(out, quality=86)
print(out, sheet.size)
