"""Recolour เป็ดหัวหม้อ's pot for the pot shop. Writes play/pots.webp and play/wai-<skin>.webp.

pots.webp keeps the ducks.webp layout: one 256px row per skin, three poses across.
Masks are hand-fitted to the pot in each drawing, with a soft edge.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

play = Path(__file__).resolve().parents[1] / "play"

# name: (base colour, contrast, shine). Silver is the original drawing.
SKINS = {
    "silver": None,
    "copper": ((214, 120, 66), 1.15, .55),
    "clay": ((150, 82, 50), .65, .04),
    "gold": ((240, 188, 60), 1.2, .65),
    "jade": ((70, 178, 138), 1.05, .45),
    "sakura": ((244, 142, 178), 1.0, .5),
    "royal": ((58, 92, 210), 1.15, .55),
}


def mask_pose(size, pose):
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    if pose == 0:
        d.ellipse((68, 118, 188, 238), fill=255)
    elif pose == 1:
        d.ellipse((58, 116, 194, 154), fill=255)
        d.polygon([(58, 135), (194, 135), (188, 188), (164, 198), (92, 198), (64, 188)], fill=255)
    else:
        d.ellipse((62, 94, 194, 130), fill=255)
        d.polygon([(62, 112), (194, 112), (190, 170), (162, 183), (94, 183), (66, 170)], fill=255)
    return m.filter(ImageFilter.GaussianBlur(1.2))


def mask_wai(size):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon([(166, 62), (196, 32), (440, 28), (470, 52), (464, 164), (430, 182),
                               (330, 194), (230, 202), (172, 198), (164, 180)], fill=255)
    return m.filter(ImageFilter.GaussianBlur(1.5))


def recolour(rgba, mask, skin):
    if skin is None:
        return rgba
    colour, contrast, shine = skin
    a = np.asarray(rgba).astype(float)
    lum = a[..., :3].mean(axis=2) / 255
    shade = np.clip(.5 + (lum - .55) * contrast, 0, 1)[..., None]
    base = np.array(colour, float)
    tinted = base * (.35 + 1.05 * shade)
    # Bright metal highlights stay near white so the pot still looks glossy.
    glint = np.clip((lum - .72) / .25, 0, 1)[..., None] * shine
    tinted = tinted * (1 - glint) + 255 * glint
    k = (np.asarray(mask).astype(float) / 255)[..., None]
    out = a.copy()
    out[..., :3] = a[..., :3] * (1 - k) + np.clip(tinted, 0, 255) * k
    return Image.fromarray(out.astype(np.uint8), "RGBA")


atlas = Image.open(play / "ducks.webp").convert("RGBA")
sheet = Image.new("RGBA", (768, 256 * len(SKINS)))
for row, (name, skin) in enumerate(SKINS.items()):
    for pose in range(3):
        cell = atlas.crop((pose * 256, 256, pose * 256 + 256, 512))
        sheet.paste(recolour(cell, mask_pose(256, pose), skin), (pose * 256, row * 256))
sheet.save(play / "pots.webp", quality=86, method=6)

wai = Image.open(play / "pot-duck-wai.webp").convert("RGBA")
for name, skin in SKINS.items():
    if skin is None:
        continue
    recolour(wai, mask_wai(wai.size), skin).resize((400, 400), Image.LANCZOS).save(
        play / f"wai-{name}.webp", quality=84, method=6)
