#!/usr/bin/env python3
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
BUILD.mkdir(exist_ok=True)
SIZE = 1024
SCALE = 2
W = SIZE * SCALE

img = Image.new("RGBA", (W, W), (0, 0, 0, 0))

# Orange gradient masked to a rounded macOS app tile.
gradient = Image.new("RGBA", (W, W))
top = (255, 178, 139)
bottom = (235, 77, 35)
pixels = gradient.load()
for y in range(W):
    t = y / (W - 1)
    color = tuple(round(top[i] * (1 - t) + bottom[i] * t) for i in range(3)) + (255,)
    for x in range(W):
        pixels[x, y] = color

mask = Image.new("L", (W, W), 0)
mask_draw = ImageDraw.Draw(mask)
mask_draw.rounded_rectangle((64 * SCALE, 64 * SCALE, 960 * SCALE, 960 * SCALE), radius=220 * SCALE, fill=255)
img.alpha_composite(gradient)
img.putalpha(mask)

draw = ImageDraw.Draw(img)
# Shield silhouette from the apiwolf mark.
shield = [
    (256 * SCALE, 326 * SCALE), (384 * SCALE, 416 * SCALE), (640 * SCALE, 416 * SCALE),
    (768 * SCALE, 326 * SCALE), (768 * SCALE, 518 * SCALE), (512 * SCALE, 829 * SCALE),
    (256 * SCALE, 518 * SCALE),
]
draw.polygon(shield, fill=(17, 18, 22, 255))

# Eyes and smile.
draw.polygon([(371 * SCALE, 493 * SCALE), (461 * SCALE, 544 * SCALE), (371 * SCALE, 598 * SCALE)], fill=(255, 147, 108, 255))
draw.polygon([(653 * SCALE, 493 * SCALE), (563 * SCALE, 544 * SCALE), (653 * SCALE, 598 * SCALE)], fill=(255, 147, 108, 255))
draw.line([(454 * SCALE, 682 * SCALE), (512 * SCALE, 727 * SCALE), (570 * SCALE, 682 * SCALE)], fill=(255, 147, 108, 255), width=38 * SCALE, joint="curve")

# Subtle top highlight.
highlight = Image.new("RGBA", (W, W), (0, 0, 0, 0))
hdraw = ImageDraw.Draw(highlight)
hdraw.rounded_rectangle((96 * SCALE, 84 * SCALE, 928 * SCALE, 310 * SCALE), radius=170 * SCALE, fill=(255, 255, 255, 18))
img.alpha_composite(highlight)

final = img.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
final.save(BUILD / "icon.png", "PNG")

iconset = BUILD / "icon.iconset"
iconset.mkdir(exist_ok=True)
for points in (16, 32, 128, 256, 512):
    final.resize((points, points), Image.Resampling.LANCZOS).save(iconset / f"icon_{points}x{points}.png")
    final.resize((points * 2, points * 2), Image.Resampling.LANCZOS).save(iconset / f"icon_{points}x{points}@2x.png")

final.save(BUILD / "icon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(f"wrote {BUILD / 'icon.png'}")
