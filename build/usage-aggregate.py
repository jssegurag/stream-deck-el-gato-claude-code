#!/usr/bin/env python3
"""
Agrega el consumo de TODAS las sesiones de Claude Code desde los transcripts
locales (~/.claude/projects/**/*.jsonl). Suma tokens y estima el costo (API)
por día/mes/histórico. El costo es una ESTIMACIÓN (tokens × precios de API);
en suscripción es teórico, no un cargo real.
"""
import os, json, glob, sys
from datetime import datetime, timedelta, timezone

PROJ = os.path.expanduser("~/.claude/projects")
TZ = timezone(timedelta(hours=-5))  # America/Bogota (sin DST) para "hoy"/"mes" locales

# precios USD por 1M tokens (input, output). cache_write=1.25×in, cache_read=0.1×in
def price(model):
    m = (model or "").lower()
    if "fable" in m or "mythos" in m: return (10.0, 50.0)
    if "opus" in m:   return (5.0, 25.0)
    if "sonnet" in m: return (3.0, 15.0)
    if "haiku" in m:  return (1.0, 5.0)
    return (5.0, 25.0)  # desconocido -> asume tier Opus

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

by_day = {}      # 'YYYY-MM-DD' -> [cost, tokens]
by_month = {}    # 'YYYY-MM'    -> [cost, tokens]
by_model = {}    # model        -> [cost, tokens]
total = [0.0, 0]
seen = set()
files = glob.glob(os.path.join(PROJ, "**", "*.jsonl"), recursive=True)

for path in files:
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
d30 = now - timedelta(days=30)

sum30 = [0.0, 0]
for dk, v in by_day.items():
    try:
        if datetime.strptime(dk, "%Y-%m-%d").replace(tzinfo=TZ) >= d30.replace(hour=0, minute=0, second=0, microsecond=0):
            sum30[0]+=v[0]; sum30[1]+=v[1]
    except Exception: pass

def fmt(v): return f"${v[0]:,.2f}  ({v[1]/1_000_000:.1f}M tokens)"

print("="*54)
print("CONSUMO DE CLAUDE CODE  (estimado, precios API — teórico en suscripción)")
print("="*54)
print(f"Sesiones (archivos): {len(files)}   |   Respuestas contabilizadas: {len(seen):,}")
print()
print(f"  HOY ({today}):          {fmt(by_day.get(today, [0,0]))}")
print(f"  ESTE MES ({month}):       {fmt(by_month.get(month, [0,0]))}")
print(f"  ÚLTIMOS 30 DÍAS:          {fmt(sum30)}")
print(f"  HISTÓRICO (todo):         {fmt(total)}")
print()
print("Por mes:")
for mk in sorted(by_month):
    print(f"   {mk}: {fmt(by_month[mk])}")
print()
print("Por modelo:")
for mdl, v in sorted(by_model.items(), key=lambda x:-x[1][0]):
    print(f"   {mdl:24s} {fmt(v)}")
