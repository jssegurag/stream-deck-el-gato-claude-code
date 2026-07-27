# Claude Code Dashboard para Stream Deck 🐾

Convierte tu **Stream Deck** en un panel en vivo de Claude Code: contexto, costo,
tiempo, rate limits, consumo total y launchers de tus proyectos VSCode — con la
mascota **Clawd**.

## Requisitos

- **Stream Deck** (app de Elgato **6.5 o superior**). Ideal: Stream Deck **+** (usa los diales y la pantalla táctil), pero funciona en cualquier modelo.
- **Claude Code** instalado y en uso (el plugin lee tus sesiones locales de `~/.claude`).
- **Python 3**:
  - macOS: viene con las *Command Line Tools* (`xcode-select --install` si falta).
  - Windows: instálalo desde python.org y marca **"Add python to PATH"**.
- **VSCode** (opcional): solo para los botones que abren proyectos.

## Instalar (1 clic)

1. **Doble clic** en `com.claudecat.claudecode.streamDeckPlugin`.
2. La app de Stream Deck lo instala y pregunta; acepta.
3. El plugin **se configura solo**: añade su `statusLine` a tu `~/.claude/settings.json`
   (respeta el tuyo si ya tienes uno) y empieza a calcular tu consumo en segundo plano.
4. Reinicia Claude Code una vez para que la `statusLine` tome efecto.

## Montar las teclas

En la app de Stream Deck, busca la categoría **"Claude Code"** y arrastra las
acciones a tus teclas. Sugerencia de página:

- **Sesión**: Modelo · Contexto · Costo · Sesión · Límite 5h · Límite 7d · Líneas · Estado
- **Geek**: Caché % · Coste/hora · Reset 5h · Reset 7d · Proyecto 1–4 (o Consumo: Hoy/Mes/…)
- **Stream Deck +**: arrastra `Táctil · …` a los **diales** (se ven en la pantalla táctil).
  Pulsa un botón de **Proyecto** para abrirlo en VSCode; pulsa un **dial** para recalcular el consumo.

## Notas importantes

- El **costo es una ESTIMACIÓN** (tokens × precios de API). Si usas **suscripción
  Pro/Max**, es un valor **teórico** (no un cargo real); solo cuenta las sesiones de
  este equipo.
- Los **proyectos VSCode** se actualizan solos por recencia cada ~2 min.
- Verificado en **macOS**. Windows está soportado pero probado con menos profundidad;
  si algo falla, revisa el log (abajo) y avísale a quien te lo compartió.

## Diagnóstico

- Log del plugin: `~/.claude/streamdeck/plugin.log`
- Datos actuales: `~/.claude/streamdeck/{metrics,usage,projects}.json`

## Desinstalar

En la app de Stream Deck: clic derecho sobre el plugin → *Uninstall*. Si quieres,
borra la línea `statusLine` de `~/.claude/settings.json` (hay un backup `.bak-claudecode`).
