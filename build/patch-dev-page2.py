#!/usr/bin/env python3
"""
Reescribe la página 2 del perfil 'Dev' del Stream Deck + como página GEEK:
  fila 1: Caché% · Coste/hora · Reset 5h · (Timer Pomodoro preservado)
  fila 2: Proyecto 1..4 (launchers VSCode dinámicos)
Conserva los 4 encoders (pantalla táctil) y el Timer si existía.
⚠️ Ejecutar con Stream Deck CERRADO (si no, la app sobreescribe el cambio).
"""
import json, os, uuid

DEV = os.path.expanduser(
    "~/Library/Application Support/com.elgato.StreamDeck/ProfilesV3/"
    "CFA172F0-A67E-4124-81D9-6C1EC1386C18.sdProfile")

top = json.load(open(os.path.join(DEV, "manifest.json")))
p2 = top["Pages"]["Pages"][1]
pm_path = os.path.join(DEV, "Profiles", p2, "manifest.json")
d = json.load(open(pm_path))

def action(short, name):
    return {"ActionID": str(uuid.uuid4()), "Name": name, "Settings": {},
            "State": 0, "States": [{}], "UUID": f"com.claudecat.claudecode.{short}"}

for c in d["Controllers"]:
    if c["Type"] != "Keypad":
        continue
    old = c.get("Actions") or {}
    timer = old.get("3,0")
    keep_timer = bool(timer and "timer" in (timer.get("UUID", "").lower()))
    new = {
        "0,0": action("tel_cache",   "Caché %"),
        "1,0": action("tel_costhr",  "Coste/hora"),
        "2,0": action("tel_reset5h", "Reset 5h"),
        "0,1": action("proj1", "Proyecto 1"),
        "1,1": action("proj2", "Proyecto 2"),
        "2,1": action("proj3", "Proyecto 3"),
        "3,1": action("proj4", "Proyecto 4"),
    }
    new["3,0"] = timer if keep_timer else action("tel_reset7d", "Reset 7d")
    c["Actions"] = new
    print("Timer Pomodoro:", "conservado" if keep_timer else "no había, puse Reset 7d")

with open(pm_path, "w") as f:
    json.dump(d, f, indent=2, ensure_ascii=False)
print("Página 2 de 'Dev' reescrita:", pm_path)
