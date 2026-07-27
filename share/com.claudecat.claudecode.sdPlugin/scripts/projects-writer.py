#!/usr/bin/env python3
"""
Proyectos VSCode recientes -> ~/.claude/streamdeck/projects.json (cross-platform).
Lee la carpeta workspaceStorage de VSCode (macOS / Windows / Linux).
"""
import os, sys, json, glob, urllib.parse, tempfile, time

def vscode_base():
    if sys.platform == "darwin":
        root = os.path.expanduser("~/Library/Application Support")
    elif sys.platform.startswith("win"):
        root = os.environ.get("APPDATA", os.path.expanduser("~/AppData/Roaming"))
    else:
        root = os.path.expanduser("~/.config")
    for app in ("Code", "Code - Insiders", "VSCodium", "Cursor"):
        cand = os.path.join(root, app, "User", "workspaceStorage")
        if os.path.isdir(cand):
            return cand
    return os.path.join(root, "Code", "User", "workspaceStorage")

WS = vscode_base()
STATE_DIR = os.path.expanduser("~/.claude/streamdeck")
OUT = os.path.join(STATE_DIR, "projects.json")
TOP = 8

def clean_name(path, is_ws):
    base = os.path.basename(path.rstrip("/\\"))
    if is_ws and base.endswith(".code-workspace"):
        base = base[: -len(".code-workspace")]
    return base or path

def uri_to_path(uri):
    p = urllib.parse.unquote(uri.replace("file://", ""))
    # Windows: file:///C:/... -> quita la barra inicial
    if sys.platform.startswith("win") and len(p) > 2 and p[0] == "/" and p[2] == ":":
        p = p[1:]
    return p

rows, seen = [], set()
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
    path = uri_to_path(uri)
    if path in seen or not os.path.exists(path):
        continue
    seen.add(path)
    try:
        mt = os.path.getmtime(d)
    except OSError:
        mt = 0
    rows.append((mt, {"name": clean_name(path, is_ws), "path": path, "ws": is_ws}))

rows.sort(key=lambda r: -r[0])
out = {"updated_at": time.time(), "count": len(rows), "projects": [r[1] for r in rows[:TOP]]}

os.makedirs(STATE_DIR, exist_ok=True)
fd, tmp = tempfile.mkstemp(dir=STATE_DIR, prefix=".projects-", suffix=".json")
with os.fdopen(fd, "w") as f:
    json.dump(out, f)
os.replace(tmp, OUT)
print("projects.json ->", len(out["projects"]), "de", len(rows), "(VSCode:", WS, ")")
