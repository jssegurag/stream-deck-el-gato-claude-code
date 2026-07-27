# Claude Code Dashboard — Stream Deck + (plugin)

Muestra en vivo, en un Stream Deck + (Elgato, modelo `20GBD9901`, 8 teclas 4×2
+ 4 diales + pantalla táctil), las métricas de una sesión de Claude Code, con la
mascota **Clawd** y la identidad visual de Claude Code.

## Arquitectura / flujo de datos

```
Claude Code (sesión activa)
   │  cada mensaje del asistente + timer (refreshInterval ≈ 2 s)
   ▼
statusLine script (statusline/claude-metrics.sh)
   │  - lee el JSON de stdin (modelo, contexto, costo, tiempo, rate limits, …)
   │  - escribe atómico a  ~/.claude/streamdeck/metrics.json  (+ updated_at)
   │  - imprime una línea compacta on-brand en la terminal (silenciable)
   ▼
Plugin Elgato (proceso Node 22, lanzado por Stream Deck)
   │  - conecta por WebSocket a la app (protocolo SDK v2)
   │  - hace polling del metrics.json cada 1 s (fs)
   │  - por cada tecla visible calcula un SVG (mascota + barra + texto + color)
   ▼
setImage() sobre las 8 teclas del Stream Deck +
```

- **Fuente de datos:** la `statusLine` de Claude Code es el único hook que entrega
  el JSON rico. No gasta tokens de API. Ver `references/statusline.md` de la doc.
- **Runtime:** `CodePath` apunta a un lanzador (`claude-metrics`, con bit +x) que
  localiza Node (prefiere v22 del sistema) y ejecuta `plugin.js`. Node 22 trae
  `WebSocket` global y `fs`, así que **no hay dependencias npm ni descargas**.
- **Convivencia:** es un plugin/perfil más; el resto del Stream Deck sigue igual.

## Mapa de las 8 teclas (4×2)

| # | pos | Tecla        | Sticker (base)                              | Dato en vivo                     |
|---|-----|--------------|---------------------------------------------|----------------------------------|
| 1 | 0,0 | Marca/Modelo | `5-Clawd-shiny`                             | `model.display_name`             |
| 2 | 1,0 | Contexto %   | dinámico: `3-happy`/`1`/`19-Dizzy`/`17-wave`| `context_window.used_percentage` |
| 3 | 2,0 | Costo $      | `11-clawd-heart`                            | `cost.total_cost_usd`            |
| 4 | 3,0 | Sesión       | `12-Headphones`                             | `cost.total_duration_ms`         |
| 5 | 0,1 | Límite 5h    | `7-Coffee`                                  | `rate_limits.five_hour`          |
| 6 | 1,1 | Límite 7d    | `13-Wand`                                   | `rate_limits.seven_day`          |
| 7 | 2,1 | Líneas ±     | `16-Skateboard`                             | `cost.total_lines_added/removed` |
| 8 | 3,1 | Estado       | dinámico: `12`/`7-Coffee`/`19-Dizzy`        | `effort.level` + actividad       |

### Estados dinámicos
- **Contexto (tecla 2):** pose de Clawd según `used_percentage`:
  `<70 %` feliz · `70–89 %` neutral · `90–95 %` mareado · `≥95 %` alerta roja.
- **Estado (tecla 8):** `activo` (archivo fresco, <15 s) · `inactivo` (💤, sin
  sesión) · `esfuerzo alto` (`xhigh/max`). Punto ● coral/gris.
- **Umbrales de color** (contexto, 5h, 7d): coral `#D97757` (<70 %), ámbar
  `#E0A343` (70–89 %), rojo cálido `#BF4D43` (≥90 %).

## Paleta
- Acento coral Anthropic `#D97757` · fondo carbón `#262624` · texto crema `#F0EEE6`.

## Entrega
- Plugin `com.claudecat.claudecode.sdPlugin` (categoría "Claude Code").
- 8 acciones fijas (una por métrica) → mapeo determinista.
- Perfil `.sdProfile` pre-armado (opcional) que coloca las 8 teclas.
- Instalación: symlink a `~/Library/Application Support/com.elgato.StreamDeck/Plugins/`
  + reiniciar la app de Elgato una vez.

## Alcance
- **Fase 1 (esta):** 8 teclas + statusLine + instalación + pruebas.
- **Fase 2 (opcional):** pantalla táctil con wordmarks (`6-claude code`, `4-Vibing`,
  `2-ultrathink`, `10-Shipping`) según actividad + diales (girar = cambiar página).

## Riesgos / mitigaciones
- *SD no lanza el CodePath ejecutable* → log a `~/.claude/streamdeck/plugin.log`;
  si falla, pivotar a plugin con campo `Nodejs` del manifest.
- *El renderer SVG de SD no incrusta raster* → fallback: `setImage(mascota)` +
  `setTitle(valor)` (overlay nativo de título).
- *`node` no está en el PATH del proceso lanzado* → el lanzador busca en nvm,
  Homebrew y rutas comunes.
- *statusLine solo actualiza con sesión activa* → la tecla Estado marca 💤.
