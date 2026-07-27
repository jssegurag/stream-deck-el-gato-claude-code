#!/usr/bin/env python3
"""
statusLine de Claude Code -> escribe métricas para el Stream Deck.

Lee el JSON de sesión por stdin, lo normaliza y lo guarda (atómico) en
~/.claude/streamdeck/metrics.json para que el plugin del Stream Deck lo pinte.
Además imprime una línea compacta on-brand en la terminal.

Silenciar la línea de terminal:  export CLAUDE_STREAMDECK_SILENT=1
"""
import sys, os, json, time, tempfile

STATE_DIR = os.path.expanduser("~/.claude/streamdeck")
METRICS = os.path.join(STATE_DIR, "metrics.json")

def num(x):
    try: return float(x)
    except (TypeError, ValueError): return None

def main():
    raw = sys.stdin.read()
    try:
        d = json.loads(raw)
    except Exception:
        d = {}

    cw = d.get("context_window") or {}
    cost = d.get("cost") or {}
    rl = d.get("rate_limits") or {}
    rl5 = (rl.get("five_hour") or {})
    rl7 = (rl.get("seven_day") or {})
    cu = cw.get("current_usage") or {}
    # % de aciertos de caché de la última llamada (caché es más barata que entrada fresca)
    cr = num(cu.get("cache_read_input_tokens")) or 0
    cwr = num(cu.get("cache_creation_input_tokens")) or 0
    inp = num(cu.get("input_tokens")) or 0
    cache_base = cr + cwr + inp
    cache_hit = (cr / cache_base * 100.0) if cache_base > 0 else None
    model = (d.get("model") or {}).get("display_name") or "Claude"
    # nombre corto para la tecla: quita paréntesis tipo "(1M context)"
    model = model.split(" (")[0].strip() or "Claude"
    effort = (d.get("effort") or {}).get("level")

    m = {
        "updated_at": time.time(),
        "session_id": d.get("session_id"),
        "model": model,
        "context_pct": num(cw.get("used_percentage")),
        "cost_usd": num(cost.get("total_cost_usd")) or 0.0,
        "duration_ms": num(cost.get("total_duration_ms")) or 0,
        "lines_added": int(num(cost.get("total_lines_added")) or 0),
        "lines_removed": int(num(cost.get("total_lines_removed")) or 0),
        "rl5h_pct": num(rl5.get("used_percentage")),
        "rl7d_pct": num(rl7.get("used_percentage")),
        "rl5h_reset": num(rl5.get("resets_at")),
        "rl7d_reset": num(rl7.get("resets_at")),
        "cache_hit_pct": cache_hit,
        "effort": effort,
    }

    os.makedirs(STATE_DIR, exist_ok=True)
    # escritura atómica: temp + replace
    fd, tmp = tempfile.mkstemp(dir=STATE_DIR, prefix=".metrics-", suffix=".json")
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(m, f)
        os.replace(tmp, METRICS)
    except Exception:
        try: os.unlink(tmp)
        except OSError: pass

    # línea compacta on-brand para la terminal (silenciable)
    if os.environ.get("CLAUDE_STREAMDECK_SILENT") == "1":
        return
    CORAL = "\033[38;5;173m"; DIM = "\033[38;5;244m"; R = "\033[0m"
    pct = m["context_pct"]
    pct_s = f"{int(pct)}%" if pct is not None else "—"
    dur = int(m["duration_ms"] // 1000)
    dur_s = f"{dur//60}m" if dur < 3600 else f"{dur//3600}h{(dur%3600)//60:02d}m"
    print(f"{CORAL}✳ {model}{R} {DIM}·{R} ctx {pct_s} {DIM}·{R} "
          f"${m['cost_usd']:.2f} {DIM}·{R} {dur_s} {DIM}·{R} 🖥️ deck", end="")

if __name__ == "__main__":
    main()
