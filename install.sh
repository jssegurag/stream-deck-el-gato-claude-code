#!/bin/bash
# Instala (symlink) el plugin en la carpeta de plugins de Stream Deck.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$HERE/plugin/com.claudecat.claudecode.sdPlugin"
PLUGINS="$HOME/Library/Application Support/com.elgato.StreamDeck/Plugins"
DEST="$PLUGINS/com.claudecat.claudecode.sdPlugin"

[ -d "$SRC" ] || { echo "No existe el plugin fuente: $SRC"; exit 1; }
mkdir -p "$PLUGINS"

# asegura permisos de ejecución del launcher
chmod +x "$SRC/claude-metrics"

# reemplaza instalación previa
if [ -L "$DEST" ] || [ -e "$DEST" ]; then rm -rf "$DEST"; fi
ln -s "$SRC" "$DEST"

echo "✓ Plugin enlazado:"
echo "   $DEST"
echo "   -> $SRC"
echo
echo "Siguiente: reinicia la app de Stream Deck para que lo cargue."
echo "  osascript -e 'quit app \"Elgato Stream Deck\"'; sleep 2; open -a 'Elgato Stream Deck'"
