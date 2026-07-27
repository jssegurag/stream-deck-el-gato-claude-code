# Stream Deck "el gato" × Claude Code 🐈🐾

Convierte tu **Elgato Stream Deck** en un panel en vivo de **Claude Code**:
contexto, costo, tiempo, rate limits, consumo total de todas tus sesiones y
launchers dinámicos de tus proyectos de VSCode — con la mascota **Clawd**.

Optimizado para el **Stream Deck +** (usa los diales y la pantalla táctil), pero
funciona en cualquier modelo.

![preview](docs/preview_keys.png)

---

## 🚀 Quickstart (instalar en 1 clic)

### Requisitos

- **App de Elgato Stream Deck 6.5+** ([descarga](https://www.elgato.com/downloads)).
- **Claude Code** instalado y en uso (el plugin lee tus sesiones locales en `~/.claude`).
- **Python 3** (para los agregadores de consumo/proyectos).
- **VSCode** *(opcional)*: solo para los botones que abren proyectos.

### macOS

1. Verifica Python 3: abre Terminal y ejecuta
   ```bash
   python3 --version    # si falta: xcode-select --install
   ```
2. **Doble clic** en [`share/com.claudecat.claudecode.streamDeckPlugin`](share/com.claudecat.claudecode.streamDeckPlugin). La app de Stream Deck lo instala.
3. Reinicia Claude Code una vez (para que tome la `statusLine` que el plugin auto-configura).

### Windows

1. Instala **Python 3** desde [python.org](https://www.python.org/downloads/) y marca **"Add python.exe to PATH"**.
   ```powershell
   python --version     # debe responder
   ```
2. **Doble clic** en `share\com.claudecat.claudecode.streamDeckPlugin`. La app de Stream Deck lo instala.
3. Reinicia Claude Code una vez.

> El plugin **se auto-configura**: añade su `statusLine` a `~/.claude/settings.json`
> (respeta el tuyo si ya tienes uno) y agrega el consumo + proyectos en segundo plano.
> Sin instaladores manuales, sin `launchd`, sin Node aparte (usa el runtime de Stream Deck).

### Montar las teclas

En la app de Stream Deck, categoría **"Claude Code"**, arrastra las acciones a tus teclas:

- **Página Sesión** → Modelo · Contexto · Costo · Sesión · Límite 5h · Límite 7d · Líneas · Estado
- **Página Geek** → Caché % · Coste/hora · Reset 5h · Reset 7d · Proyecto 1–4
- **Página Consumo** *(opcional)* → Hoy · Mes · 30 días · Histórico · top modelos
- **Stream Deck +** → arrastra las acciones `Táctil · …` a los **diales**.
  Pulsa un **Proyecto** para abrirlo en VSCode; pulsa un **dial** para recalcular el consumo.

---

## 🎛️ Qué muestra

| Función | Detalle |
|---|---|
| **Contexto** | % de la ventana de contexto + barra; Clawd cambia de humor (😺→🙀) |
| **Costo / Sesión** | Costo estimado y tiempo de la sesión actual |
| **Límites 5h / 7d** | % usado de tu plan y cuenta regresiva al reinicio |
| **Consumo total** | Hoy · Mes · 30 días · Histórico + desglose por modelo (todas las sesiones locales) |
| **Telemetría geek** | % de aciertos de caché · coste/hora |
| **Launchers VSCode** | Tus proyectos recientes; se reordenan solos por recencia |
| **Pantalla táctil (SD+)** | Tira siempre visible: Contexto · Sesión$ · Hoy$ · Mes$ |

⚠️ **El costo es una ESTIMACIÓN** (tokens × precios de API). En suscripción Pro/Max
es **teórico** (no un cargo real) y solo cuenta las sesiones de **este equipo**.

---

## 🧠 Cómo funciona

```
Claude Code ──(statusLine)──► scripts/writer.py ──► ~/.claude/streamdeck/metrics.json
transcripts  ~/.claude/projects/**  ──► scripts/usage-writer.py    ──► usage.json
VSCode workspaceStorage             ──► scripts/projects-writer.py ──► projects.json
                                                     │
plugin.js (runtime Node de Stream Deck) lee los .json y pinta teclas + táctil (SVG con Clawd)
```

Todo es **local**: no usa tokens de API ni servicios externos.

---

## 🛠️ Compilar/empaquetar desde el código

```bash
# dependencias del plugin (WebSocket)
cd plugin/com.claudecat.claudecode.sdPlugin && npm install ws && cd -

# regenerar mascotas/iconos desde los stickers (opcional)
python3 build/process-assets.py && python3 build/make-icons.py

# empaquetar el .streamDeckPlugin (versión portable)
npx @elgato/cli pack share/com.claudecat.claudecode.sdPlugin --force
```

- Render/colores/layout: `share/com.claudecat.claudecode.sdPlugin/render.js`
- Precios por modelo y agregación: `scripts/usage-writer.py`

## 🔎 Diagnóstico

- Log del plugin: `~/.claude/streamdeck/plugin.log`
- Datos actuales: `~/.claude/streamdeck/{metrics,usage,projects}.json`

## 📁 Estructura

```
.
├── share/                                  # ← paquete portable listo para repartir
│   ├── com.claudecat.claudecode.streamDeckPlugin   # doble clic para instalar
│   ├── com.claudecat.claudecode.sdPlugin/          # fuente portable (Node runtime + scripts)
│   └── LEEME-amigos.md
├── plugin/com.claudecat.claudecode.sdPlugin/  # variante de desarrollo (launcher local)
├── scripts/ · statusline/                      # writers de métricas/consumo/proyectos
├── build/                                      # procesado de stickers e iconos
└── docs/DESIGN.md                              # diseño / spec
```

## Notas

- **macOS: verificado** de punta a punta. **Windows: soportado** en el código, probado
  con menos profundidad — si algo falla, revisa `plugin.log`.
- Los stickers de **Clawd** son arte de Anthropic; este es un proyecto de comunidad/fan.

## Licencia

MIT — haz lo que quieras, sin garantías.
