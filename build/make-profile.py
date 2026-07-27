#!/usr/bin/env python3
"""Genera un perfil .streamDeckProfile pre-armado con las 8 teclas de Claude Code."""
import os, json, uuid, zipfile, shutil, tempfile

DIST = os.path.join(os.path.dirname(__file__), "..", "dist")
os.makedirs(DIST, exist_ok=True)

DEVICE = {"Model": "20GBD9901", "UUID": "@(1)[4057/132/A00WA5451JTUDX]"}  # Stream Deck +
NAME = "Claude Code"

# Página 1 — sesión actual
PAGE1 = {
    "0,0": ("brand",   "Modelo"),
    "1,0": ("context", "Contexto"),
    "2,0": ("cost",    "Costo"),
    "3,0": ("session", "Sesión"),
    "0,1": ("rate5h",  "Límite 5h"),
    "1,1": ("rate7d",  "Límite 7d"),
    "2,1": ("lines",   "Líneas"),
    "3,1": ("status",  "Estado"),
}
# Página 2 — GEEK: telemetría nerd + launchers de proyectos VSCode (dinámicos)
PAGE2 = {
    "0,0": ("tel_cache",   "Caché %"),
    "1,0": ("tel_costhr",  "Coste/hora"),
    "2,0": ("tel_reset5h", "Reset 5h"),
    "3,0": ("tel_reset7d", "Reset 7d"),
    "0,1": ("proj1",       "Proyecto 1"),
    "1,1": ("proj2",       "Proyecto 2"),
    "2,1": ("proj3",       "Proyecto 3"),
    "3,1": ("proj4",       "Proyecto 4"),
}

def action(short, name):
    return {
        "ActionID": str(uuid.uuid4()),
        "Name": name,
        "Settings": {},
        "State": 0,
        "States": [{}],
        "UUID": f"com.claudecat.claudecode.{short}",
    }

# Diales + pantalla táctil (iguales en ambas páginas → tira siempre visible)
ENCODERS = {
    "0,0": ("enc_context", "Contexto"),
    "1,0": ("enc_cost",    "Sesión $"),
    "2,0": ("enc_today",   "Hoy $"),
    "3,0": ("enc_month",   "Mes $"),
}

def page_manifest(layout):
    return {
        "Controllers": [
            {"Type": "Keypad", "Actions": {c: action(s, n) for c, (s, n) in layout.items()}},
            {"Type": "Encoder", "Actions": {c: action(s, n) for c, (s, n) in ENCODERS.items()}},
        ]
    }

p1_uuid = str(uuid.uuid4())
p2_uuid = str(uuid.uuid4())

top_manifest = {
    "Device": DEVICE,
    "Name": NAME,
    "Pages": {"Current": p1_uuid, "Default": p1_uuid, "Pages": [p1_uuid, p2_uuid]},
    "Version": "3.0",
}

# construir estructura en tmp
tmp = tempfile.mkdtemp()
prof = os.path.join(tmp, f"{NAME}.sdProfile")
os.makedirs(os.path.join(prof, "Profiles", p1_uuid))
os.makedirs(os.path.join(prof, "Profiles", p2_uuid))
with open(os.path.join(prof, "manifest.json"), "w") as f:
    json.dump(top_manifest, f, indent=2, ensure_ascii=False)
with open(os.path.join(prof, "Profiles", p1_uuid, "manifest.json"), "w") as f:
    json.dump(page_manifest(PAGE1), f, indent=2, ensure_ascii=False)
with open(os.path.join(prof, "Profiles", p2_uuid, "manifest.json"), "w") as f:
    json.dump(page_manifest(PAGE2), f, indent=2, ensure_ascii=False)

out = os.path.join(DIST, f"{NAME}.streamDeckProfile")
if os.path.exists(out):
    os.remove(out)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for root, _, files in os.walk(prof):
        for fn in files:
            full = os.path.join(root, fn)
            arc = os.path.relpath(full, tmp)
            z.write(full, arc)
shutil.rmtree(tmp)
print("Perfil ->", out)
print("Página 1 (sesión):", ", ".join(s for _, (s, _) in PAGE1.items()))
print("Página 2 (consumo):", ", ".join(s for _, (s, _) in PAGE2.items()))
