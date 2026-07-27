#!/usr/bin/env python3
"""Procesa los stickers de Clawd -> mascots.json (base64) + preview de las 8 teclas."""
import os, io, json, base64
from PIL import Image, ImageDraw, ImageFont

SRC = os.path.expanduser("~/Downloads/stickers sin sombra")
PLUGIN = os.path.join(os.path.dirname(__file__), "..", "plugin",
                      "com.claudecat.claudecode.sdPlugin")
SCRATCH = os.path.join(os.path.dirname(__file__), "..", "docs")
os.makedirs(PLUGIN, exist_ok=True)

TILE = 144                 # tamaño de tecla (px) que enviaremos por setImage
BG = (38, 38, 36)          # #262624 carbón
CORAL = (217, 119, 87)     # #D97757
AMBER = (224, 163, 67)     # #E0A343
RED = (191, 77, 67)        # #BF4D43
CREAM = (240, 238, 230)    # #F0EEE6
MUTED = (140, 138, 132)

# logical name -> archivo fuente
MAP = {
    "brand":         "5-Clawd-shiny.png",
    "ctx_ok":        "3-Clawd-happy.png",
    "ctx_mid":       "1-Clawd.png",
    "ctx_high":      "19-Clawd-Dizzy.png",
    "ctx_crit":      "17-Clawd-wave.png",
    "cost":          "11-clawd-heart.png",
    "session":       "12-Clawd-Headphones.png",
    "rl5h":          "7-Clawd-Coffee.png",
    "rl7d":          "13-Clawd-Wand.png",
    "lines":         "16-Clawd-Skateboard.png",
    "status_active": "12-Clawd-Headphones.png",
    "status_idle":   "7-Clawd-Coffee.png",
    "status_heavy":  "19-Clawd-Dizzy.png",
    "lightbulb":     "18-Clawd-Lightbulb.png",
    "magnifier":     "20-Clawd-Magnifier.png",
}

def trim(im):
    """Recorta el margen transparente."""
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im

def load_mascot(fname, box):
    im = Image.open(os.path.join(SRC, fname)).convert("RGBA")
    im = trim(im)
    im.thumbnail((box, box), Image.LANCZOS)
    return im

# --- 1) exportar base64 de cada mascota (recortada, tamaño ~box) ---
mascots = {}
for name, fname in MAP.items():
    im = load_mascot(fname, 128)
    buf = io.BytesIO(); im.save(buf, "PNG")
    mascots[name] = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
with open(os.path.join(PLUGIN, "mascots.json"), "w") as f:
    json.dump(mascots, f)
print("mascots.json ->", len(mascots), "poses,",
      os.path.getsize(os.path.join(PLUGIN, "mascots.json"))//1024, "KB")

# --- 2) preview: mock de las 8 teclas tal como se verán ---
def font(sz, bold=True):
    p = "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold \
        else "/System/Library/Fonts/Supplemental/Arial.ttf"
    return ImageFont.truetype(p, sz)

def rounded_tile():
    t = Image.new("RGBA", (TILE, TILE), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    d.rounded_rectangle([0, 0, TILE-1, TILE-1], radius=18, fill=BG+(255,))
    return t

def paste_mascot(tile, name, cx, cy, box):
    im = load_mascot(MAP[name], box)
    tile.alpha_composite(im, (int(cx-im.width/2), int(cy-im.height/2)))

def ctext(d, cx, y, s, fnt, fill):
    w = d.textlength(s, font=fnt)
    d.text((cx-w/2, y), s, font=fnt, fill=fill)

def bar(d, y, pct, color, x0=16, x1=TILE-16, h=12):
    d.rounded_rectangle([x0, y, x1, y+h], radius=6, fill=(70, 68, 64, 255))
    fillw = int((x1-x0) * max(0, min(100, pct)) / 100)
    if fillw > h:
        d.rounded_rectangle([x0, y, x0+fillw, y+h], radius=6, fill=color+(255,))

def col_for(pct):
    return CORAL if pct < 70 else AMBER if pct < 90 else RED

def key_metric(name, top_label, mascot, value, sub=None, pct=None, pctcolor=None):
    t = rounded_tile(); d = ImageDraw.Draw(t)
    ctext(d, TILE/2, 8, top_label, font(15), MUTED)
    paste_mascot(t, mascot, TILE/2, 62, 62)
    if pct is not None:
        bar(d, 104, pct, pctcolor or col_for(pct))
        ctext(d, TILE/2, 120, value, font(20), CREAM)
    else:
        ctext(d, TILE/2, 110, value, font(22), CREAM)
        if sub:
            ctext(d, TILE/2, 118, sub, font(14), MUTED)
    return t

# valores de ejemplo
keys = [
    key_metric("brand", "CLAUDE CODE", "brand", "Opus 4.8"),
    key_metric("ctx", "CONTEXTO", "ctx_ok", "28%", pct=28),
    key_metric("cost", "COSTO", "cost", "$0.42"),
    key_metric("session", "SESIÓN", "session", "12m 30s"),
    key_metric("rl5h", "LÍMITE 5h", "rl5h", "23%", pct=23),
    key_metric("rl7d", "LÍMITE 7d", "rl7d", "41%", pct=41),
    key_metric("lines", "LÍNEAS", "lines", "+156 -23"),
    key_metric("status", "ESTADO", "status_active", "xhigh"),
]

# también variantes dinámicas de la tecla contexto
ctx_variants = [
    key_metric("ctx", "CONTEXTO", "ctx_ok",   "45%", pct=45),
    key_metric("ctx", "CONTEXTO", "ctx_mid",  "78%", pct=78),
    key_metric("ctx", "CONTEXTO", "ctx_high", "92%", pct=92),
    key_metric("ctx", "CONTEXTO", "ctx_crit", "97%", pct=97),
]

def sheet(tiles, cols, pad=18, label=None):
    rows = (len(tiles)+cols-1)//cols
    W = cols*(TILE+pad)+pad
    H = rows*(TILE+pad)+pad + (24 if label else 0)
    s = Image.new("RGB", (W, H), (20, 20, 19))
    d = ImageDraw.Draw(s)
    y0 = 0
    if label:
        d.text((pad, 4), label, font=font(15), fill=CREAM); y0 = 24
    for i, t in enumerate(tiles):
        r, c = divmod(i, cols)
        s.paste(t, (pad+c*(TILE+pad), y0+pad+r*(TILE+pad)), t)
    return s

s1 = sheet(keys, 4, label="Las 8 teclas (fila 1: marca/contexto/costo/sesion | fila 2: 5h/7d/lineas/estado)")
s1.save(os.path.join(SCRATCH, "preview_keys.png"))
s2 = sheet(ctx_variants, 4, label="Tecla CONTEXTO segun % (feliz / neutral / mareado / alerta)")
s2.save(os.path.join(SCRATCH, "preview_context_states.png"))
print("preview_keys.png y preview_context_states.png OK")
