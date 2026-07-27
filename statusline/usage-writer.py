#!/usr/bin/env python3
"""
Agrega el consumo de TODAS las sesiones de Claude Code (transcripts locales)
y escribe ~/.claude/streamdeck/usage.json para que el plugin del Stream Deck
lo muestre en la página "Consumo total".

Costo = ESTIMACIÓN (tokens × precios de API). En suscripción es teórico.
Pensado para correr en segundo plano vía launchd cada ~5 min.
"""
import os, json, glob, tempfile
from datetime import datetime, timedelta, timezone

PROJ = os.path.expanduser("~/.claude/projects")
STATE_DIR = os.path.expanduser("~/.claude/streamdeck")
OUT = os.path.join(STATE_DIR, "usage.json")
TZ = timezone(timedelta(hours=-5))  # America/Bogota

def price(model):
    m = (model or "").lower()
    if "fable" in m or "mythos" in m: return (10.0, 50.0)
    if "opus" in m:   return (5.0, 25.0)
    if "sonnet" in m: return (3.0, 15.0)
    if "haiku" in m:  return (1.0, 5.0)
    return (5.0, 25.0)

def cost_of(u, model):
    pin, pout = price(model)
    inp = u.get("input_tokens") or 0
    out = u.get("output_tokens") or 0
    cw  = u.get("cache_creation_input_tokens") or 0
    cr  = u.get("cache_read_input_tokens") or 0
    return (inp*pin + out*pout + cw*pin*1.25 + cr*pin*0.10) / 1_000_000, inp+out+cw+cr

def daykey(ts):
    try:
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(TZ)
        return dt.strftime("%Y-%m-%d"), dt.strftime("%Y-%m")
    except Exception:
        return None, None

by_day, by_month, by_model = {}, {}, {}
total = [0.0, 0]
seen = set()

for path in glob.glob(os.path.join(PROJ, "**", "*.jsonl"), recursive=True):
    try:
        with open(path, "r", errors="ignore") as f:
            for line in f:
                if '"usage"' not in line:
                    continue
                try: d = json.loads(line)
                except Exception: continue
                if d.get("type") != "assistant":
                    continue
                uid = d.get("uuid")
                if uid:
                    if uid in seen: continue
                    seen.add(uid)
                msg = d.get("message") or {}
                u = msg.get("usage")
                if not u: continue
                model = msg.get("model")
                c, tk = cost_of(u, model)
                dk, mk = daykey(d.get("timestamp"))
                if dk:
                    a = by_day.setdefault(dk, [0.0, 0]); a[0]+=c; a[1]+=tk
                    b = by_month.setdefault(mk, [0.0, 0]); b[0]+=c; b[1]+=tk
                m = by_model.setdefault(model or "?", [0.0, 0]); m[0]+=c; m[1]+=tk
                total[0]+=c; total[1]+=tk
    except Exception:
        continue

now = datetime.now(TZ)
today = now.strftime("%Y-%m-%d")
month = now.strftime("%Y-%m")
cutoff = (now - timedelta(days=30)).replace(hour=0, minute=0, second=0, microsecond=0)

sum30 = [0.0, 0]
for dk, v in by_day.items():
    try:
        if datetime.strptime(dk, "%Y-%m-%d").replace(tzinfo=TZ) >= cutoff:
            sum30[0]+=v[0]; sum30[1]+=v[1]
    except Exception: pass

def pack(v): return {"cost": round(v[0], 2), "tokens": int(v[1])}

models = sorted(
    ({"model": k, "cost": round(v[0], 2), "tokens": int(v[1])} for k, v in by_model.items() if v[1] > 0),
    key=lambda x: -x["cost"],
)

out = {
    "updated_at": now.timestamp(),
    "sessions": len(seen),
    "today": pack(by_day.get(today, [0, 0])),
    "month": pack(by_month.get(month, [0, 0])),
    "d30": pack(sum30),
    "total": pack(total),
    "models": models[:5],
}

os.makedirs(STATE_DIR, exist_ok=True)
fd, tmp = tempfile.mkstemp(dir=STATE_DIR, prefix=".usage-", suffix=".json")
with os.fdopen(fd, "w") as f:
    json.dump(out, f)
os.replace(tmp, OUT)
print("usage.json ->", OUT)
print(json.dumps(out, indent=2, ensure_ascii=False))
