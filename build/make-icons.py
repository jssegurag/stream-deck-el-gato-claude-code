#!/usr/bin/env python3
"""Genera los iconos del plugin y las imagenes por defecto (state) de cada accion."""
import os
from PIL import Image, ImageDraw

SRC = os.path.expanduser("~/Downloads/stickers sin sombra")
PLUGIN = os.path.join(os.path.dirname(__file__), "..", "plugin",
                      "com.claudecat.claudecode.sdPlugin")
ICONS = os.path.join(PLUGIN, "icons")
STATES = os.path.join(PLUGIN, "states")
os.makedirs(ICONS, exist_ok=True)
os.makedirs(STATES, exist_ok=True)
BG = (38, 38, 36, 255)

MASCOT = {
    "brand":   "5-Clawd-shiny.png",
    "context": "3-Clawd-happy.png",
    "cost":    "11-clawd-heart.png",
    "session": "12-Clawd-Headphones.png",
    "rate5h":  "7-Clawd-Coffee.png",
    "rate7d":  "13-Clawd-Wand.png",
    "lines":   "16-Clawd-Skateboard.png",
    "status":  "12-Clawd-Headphones.png",
}

def trim(im):
    b = im.getbbox()
    return im.crop(b) if b else im

def mascot(fname, box):
    im = Image.open(os.path.join(SRC, fname)).convert("RGBA")
    im = trim(im); im.thumbnail((box, box), Image.LANCZOS)
    return im

def tile(fname, size, radius_frac=0.13, scale=0.72):
    """Mascota centrada sobre tile carbon redondeado."""
    t = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    d.rounded_rectangle([0, 0, size-1, size-1], radius=int(size*radius_frac), fill=BG)
    im = mascot(fname, int(size*scale))
    t.alpha_composite(im, ((size-im.width)//2, (size-im.height)//2))
    return t

def icon_transp(fname, size, scale=0.92):
    """Icono de lista de acciones: mascota recortada sobre transparente."""
    t = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    im = mascot(fname, int(size*scale))
    t.alpha_composite(im, ((size-im.width)//2, (size-im.height)//2))
    return t

for act, fname in MASCOT.items():
    # icono de accion (lista): 20 / 40
    icon_transp(fname, 20).save(f"{ICONS}/{act}.png")
    icon_transp(fname, 40).save(f"{ICONS}/{act}@2x.png")
    # imagen por defecto de la tecla (state): 72 / 144
    tile(fname, 72).save(f"{STATES}/{act}.png")
    tile(fname, 144).save(f"{STATES}/{act}@2x.png")

# icono del plugin/categoria (marca): 28 / 56
icon_transp("5-Clawd-shiny.png", 28).save(f"{ICONS}/plugin.png")
icon_transp("5-Clawd-shiny.png", 56).save(f"{ICONS}/plugin@2x.png")
icon_transp("1-Clawd.png", 28).save(f"{ICONS}/category.png")
icon_transp("1-Clawd.png", 56).save(f"{ICONS}/category@2x.png")

print("Iconos ->", ICONS)
print("States  ->", STATES)
print("Generados:", len(os.listdir(ICONS)), "iconos,", len(os.listdir(STATES)), "states")
