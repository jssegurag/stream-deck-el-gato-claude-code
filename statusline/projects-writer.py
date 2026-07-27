#!/usr/bin/env python3
"""
Lee los proyectos VSCode recientes (carpeta workspaceStorage) y escribe
~/.claude/streamdeck/projects.json para los launchers dinámicos del Stream Deck.
El plugin lo refresca periódicamente, así los botones se actualizan solos.
"""
import os, json, glob, urllib.parse, tempfile

CODE = os.path.expanduser("~/Library/Application Support/Code")
WS = os.path.join(CODE, "User", "workspaceStorage")
STATE_DIR = os.path.expanduser("~/.claude/streamdeck")
OUT = os.path.join(STATE_DIR, "projects.json")
TOP = 8

def clean_name(path, is_ws):
    base = os.path.basename(path.rstrip("/"))
    if is_ws and base.endswith(".code-workspace"):
        base = base[: -len(".code-workspace")]
    # worktrees: "repo.worktrees/rama" -> mostrar la rama
    return base or path

rows = []
seen = set()
for d in glob.glob(os.path.join(WS, "*")):
    wj = os.path.join(d, "workspace.json")
    if not os.path.isfile(wj):
        continue
    try:
        j = json.load(open(wj))
    except Exception:
        continue
    uri = j.get("folder") or j.get("workspace")
    if not uri:
        continue
    is_ws = "workspace" in j
    path = urllib.parse.unquote(uri.replace("file://", ""))
    if path in seen or not os.path.exists(path):
        continue
    seen.add(path)
    try:
        mt = os.path.getmtime(d)
    except OSError:
        mt = 0
    rows.append((mt, {"name": clean_name(path, is_ws), "path": path, "ws": is_ws}))

rows.sort(key=lambda r: -r[0])
projects = [r[1] for r in rows[:TOP]]

# timestamp sin depender de Date (para consistencia con los otros writers)
import time
out = {"updated_at": time.time(), "count": len(rows), "projects": projects}

os.makedirs(STATE_DIR, exist_ok=True)
fd, tmp = tempfile.mkstemp(dir=STATE_DIR, prefix=".projects-", suffix=".json")
with os.fdopen(fd, "w") as f:
    json.dump(out, f)
os.replace(tmp, OUT)
print("projects.json ->", OUT, f"({len(projects)} de {len(rows)})")
for p in projects:
    print("  ", p["name"], "->", p["path"])
